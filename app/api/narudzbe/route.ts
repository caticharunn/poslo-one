import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, clientIp } from '../../../utils/rateLimit';
import { createClient } from '@supabase/supabase-js';
import { buildReservationPayload, durationOf, effectiveStatus, findConflict, startMs, statusKind, STATUS_LABEL } from '../../../utils/reservationFlow';
import { escapeHtml } from '../../../utils/marketingEmail';
import { notifyBusinessPush } from '../../../utils/pushSender';
import { reservationStartMs } from '../../../utils/reservationRules';
import { categoryOf } from '../../../utils/catalog';
import { CHECK_OUT_TIME, isStayCategory, nightsOf, planStay } from '../../../utils/stay';
import { FLEX_TAG, NONREF_TAG, normalizeRates, stayQuote } from '../../../utils/stayRates';
import { retryFetch } from '../../../utils/supabaseRetryFetch';
import { isDemoBlocked, DEMO_BLOCK_MESSAGE } from '../../../utils/demoAccount';
import { sendNativeToUsers } from '../../../utils/fcm';
import { notifyEmployee } from '../../../utils/employeeNotify';
import { discountedPrice, offerApplies, serviceMatches } from '../../../utils/waitlistRules';
import { isValidName, isValidPhone, normalizePhone, profileContact } from '../../../utils/customerContact';
import { normalizeSchedule, slotAllowed } from '../../../utils/schedule';
import { offerFor, pickEmployeeId, STAFF_PICK_CATEGORIES } from '../../../utils/employees';
import { ANYONE, OWNER, busyByPerson, durationFor, freePeople, peopleFor, personFree, rulesFor } from '../../../utils/people';
import { loadCrew } from '../../../utils/peopleData';
import { bookingMinutes, serviceMinutes } from '../../../utils/duration';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'missing-service-role-key';
const supabase = createClient(supabaseUrl, supabaseKey, { global: { fetch: retryFetch } });
const authSupabase = createClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '');

// Posiljalac mora biti na domeni koja je VERIFIKOVANA u Resendu (resend.com -> Domains).
const FROM_ADDRESS = 'info@poslo.one';

function formatToBalkanDate(dateStr: string) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return parts[2] + '.' + parts[1] + '.' + parts[0] + '.';
}

function getErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Došlo je do greške.';
}

export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const businessSlug = searchParams.get('business');

        if (!businessSlug) {
            return NextResponse.json({ success: false, error: 'Biznis nije naveden.' }, { status: 400 });
        }

        const businessResult = await supabase
            .from('businesses')
            .select('id')
            .eq('slug', businessSlug)
            .maybeSingle();
        if (businessResult.error) throw businessResult.error;
        if (!businessResult.data) {
            return NextResponse.json({ success: false, error: 'Biznis nije pronađen.' }, { status: 404 });
        }

        const result = await supabase.from('reservations')
            .select('reservation_date, duration_minutes, status, service_name, created_at, employee_id')
            .eq('business_id', businessResult.data.id);
        if (result.error) throw result.error;
        // Istekli zahtjevi se odmah prikazuju kao 'Isteklo' (slobodan termin), bez čekanja planera.
        const now = Date.now();
        const data = (result.data || []).map((r) => ({ reservation_date: r.reservation_date, duration_minutes: r.duration_minutes, service_name: r.service_name, status: effectiveStatus(r, now), employee_id: r.employee_id || null }));
        return NextResponse.json({ success: true, data });
    } catch (error: unknown) {
        return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {

  {
    const rl = checkRateLimit('narudzbe:' + clientIp(request), 20, 600000);
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'Previše pokušaja. Pokušajte ponovo za nekoliko minuta.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } });
    }
  }    try {
        const body = await request.json().catch(function () { return {}; });
        const accessToken = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
        if (!accessToken) {
            return NextResponse.json({ success: false, error: 'Prijavite se prije rezervacije.' }, { status: 401 });
        }
        const { data: authData, error: authError } = await authSupabase.auth.getUser(accessToken);
        if (authError || !authData.user) {
            return NextResponse.json({ success: false, error: 'Sesija nije važeća. Prijavite se ponovo.' }, { status: 401 });
        }

        const businessSlug = body.business_slug || 'dubinsko-catic';
        if (isDemoBlocked(authData.user.id, businessSlug)) {
            return NextResponse.json({ success: false, error: DEMO_BLOCK_MESSAGE }, { status: 403 });
        }

        const businessResult = await supabase
            .from('businesses')
            .select('id, name, owner_email, telegram_chat_id, status, closed_dates, auto_confirm, category, work_start')
            .eq('slug', businessSlug)
            .maybeSingle();

        if (!businessResult.data) {
            return NextResponse.json({ success: false, error: "Firma nije pronađena." }, { status: 404 });
        }

        const business = businessResult.data;
        if (business.status !== 'active') {
            return NextResponse.json({ success: false, error: 'Rezervacije za ovaj biznis trenutno nisu dostupne.' }, { status: 403 });
        }

        if ((typeof body.service_id !== 'string' || !body.service_id) && (typeof body.service_name !== 'string' || !body.service_name)) {
            return NextResponse.json({ success: false, error: 'Odabrana usluga nije važeća.' }, { status: 400 });
        }
        let serviceQuery = supabase
            .from('services')
            .select('id, name, price, price_on_request, duration, employee_id, details')
            .eq('business_id', business.id);
        serviceQuery = typeof body.service_id === 'string' && body.service_id
            ? serviceQuery.eq('id', body.service_id)
            : serviceQuery.eq('name', body.service_name);
        const serviceResult = await serviceQuery.maybeSingle();
        if (serviceResult.error) throw serviceResult.error;
        if (!serviceResult.data) {
            return NextResponse.json({ success: false, error: 'Odabrana usluga više nije dostupna.' }, { status: 400 });
        }

        // Vile i apartmani: boravak od datuma do datuma (prijava/odjava), cijena po noći.
        const stayMode = isStayCategory(categoryOf((business as { category?: string | null }).category));
        let stayPlan: { reservationDate: string; durationMinutes: number; nights: number } | null = null;
        if (stayMode) {
            const plan = planStay(body.stay?.check_in, body.stay?.check_out, (business as { work_start?: string | null }).work_start);
            if ('error' in plan) {
                return NextResponse.json({ success: false, error: plan.error }, { status: 400 });
            }
            stayPlan = plan;
        }
        const reservationDate = stayPlan ? stayPlan.reservationDate : (body.reservation_date || '');
        const dateSplit = reservationDate.split('T');
        const datePart = dateSplit[0] || '';
        const timePartRaw = dateSplit[1] || '';
        const time = timePartRaw ? timePartRaw.slice(0, 5) : '';

        const partnerName = business.name;
        const autoConfirm = (business as { auto_confirm?: boolean | null }).auto_confirm !== false;
        const packageName = serviceResult.data.name;
        let price = serviceResult.data.price_on_request
            ? 'Na upit'
            : (stayPlan ? Number(serviceResult.data.price) * stayPlan.nights : Number(serviceResult.data.price)) + ' KM';
        // Smještaj: cijena po noćima (vikend, sezona), popust za duži boravak i izabrana opcija otkazivanja.
        // Računa server iz spremljenih cijena; ako ih nema ili nisu čitljive, ostaje osnovna cijena x noći.
        if (stayPlan && !serviceResult.data.price_on_request && body.stay) {
            const extra = await supabase.from('services').select('details').eq('id', serviceResult.data.id).maybeSingle();
            const rates = normalizeRates(extra.error ? null : (extra.data?.details as Record<string, unknown> | null)?.rates);
            const quote = stayQuote(serviceResult.data.price, rates, String(body.stay.check_in), String(body.stay.check_out), body.stay.rate === 'nonref' ? 'nonref' : 'flex');
            if (quote) {
                const tag = quote.option === 'nonref' ? NONREF_TAG : rates.nonrefPct ? FLEX_TAG : '';
                price = quote.total + ' KM' + (tag ? ' · ' + tag : '');
            }
        }
        const vehicle = body.vehicle || body.vozilo || body.car || '';
        // Trajanje iz usluge ("45 min", "1h 30min"...); kratke usluge zauzimaju 30 min (ranije greškom 2 sata).
        let durationMinutes = stayPlan ? stayPlan.durationMinutes : serviceMinutes(serviceResult.data.duration, (serviceResult.data as { details?: unknown }).details);

        // Uposlenik ("Kod koga?"): samo aktivni uposlenik ove firme; prazno = bilo ko. Kod smještaja se ne koristi.
        let employeeId: string | null = null;
        let employeeName = '';
        // Uposlenikovu uslugu radi samo on: ako klijent nije izabrao osobu, dodijeli se on.
        const serviceOwner = serviceResult.data.employee_id ? String(serviceResult.data.employee_id) : '';
        // Kalendar po osobi: 'owner' = vlasnik, 'any' = bilo ko. Stare aplikacije ne šalju ništa: kod djelatnosti gdje je
        // vlasnik bio prvi u izboru to znači vlasnik, inače bilo ko.
        const crew = stayPlan ? null : await loadCrew(supabase, business.id);
        const perPerson = !!crew?.perPerson;
        const sentPerson = typeof body.employee_id === 'string' ? body.employee_id : '';
        const ownerWorks = !!crew?.people.some((p) => p.id === OWNER);
        const wantsOwner = perPerson && !serviceOwner && (sentPerson === OWNER || (!sentPerson && ownerWorks && STAFF_PICK_CATEGORIES.has(crew!.category)));
        if (perPerson && sentPerson === OWNER && !ownerWorks) {
            return NextResponse.json({ success: false, error: 'Vlasnik ne prima termine. Izaberite drugu osobu.' }, { status: 400 });
        }
        const requestedEmployee = (sentPerson === OWNER || sentPerson === ANYONE ? '' : body.employee_id) || serviceOwner;
        if (serviceOwner && requestedEmployee !== serviceOwner) {
            return NextResponse.json({ success: false, error: 'Ovu uslugu radi samo jedan uposlenik. Izaberite njega.' }, { status: 400 });
        }
        if (!stayPlan && requestedEmployee) {
            const staff = await supabase.from('employees').select('id, name, active').eq('business_id', business.id);
            if (staff.error) throw staff.error;
            const picked = pickEmployeeId(requestedEmployee, staff.data || []);
            if (picked === false) {
                return NextResponse.json({ success: false, error: 'Izabrani uposlenik nije dostupan. Izaberite drugog ili "Bilo ko".' }, { status: 400 });
            }
            employeeId = picked;
            employeeName = String((staff.data || []).find((e) => e.id === picked)?.name || '');
            // Usluge i cijene tog uposlenika: ako ih vlasnik ograničio, mora raditi ovu uslugu; njegova cijena/trajanje imaju prednost.
            if (picked) {
                const offers = await supabase.from('employee_services').select('service_id, price, duration').eq('employee_id', picked);
                if (offers.error) throw offers.error;
                const offer = serviceOwner ? { ok: true, price: null, duration: null } : offerFor({ services: (offers.data || []).map((o) => ({ service_id: String(o.service_id), price: o.price == null ? null : Number(o.price), duration: o.duration })) }, String(serviceResult.data.id));
                if (!offer.ok) {
                    return NextResponse.json({ success: false, error: employeeName + ' ne radi ovu uslugu. Izaberite drugu osobu ili "Bilo ko".' }, { status: 400 });
                }
                if (offer.price !== null && !serviceResult.data.price_on_request) price = offer.price + ' KM';
                if (offer.duration) durationMinutes = bookingMinutes(offer.duration, durationMinutes);
            }
        }

        // Last minute: termin iz današnje ponude firme dobija popust (server računa, ne aplikacija).
        if (!stayPlan && !serviceResult.data.price_on_request) {
            const lm = await supabase.from('last_minute_offers')
                .select('service_id, offer_date, times, discount_pct, removed_at')
                .eq('business_id', business.id).eq('service_id', serviceResult.data.id).eq('offer_date', datePart).maybeSingle();
            const offer = lm.data && !lm.data.removed_at ? { ...lm.data, service_id: String(lm.data.service_id) } : null;
            if (offer && offer.discount_pct && offerApplies(offer, String(serviceResult.data.id), datePart, time)) {
                const base = Number(String(price).replace(/[^0-9.,]/g, '').replace(',', '.'));
                const cut = discountedPrice(base, offer.discount_pct);
                if (cut !== null) price = cut + ' KM';
            }
        }

        // Kontakt se uzima ISKLJUČIVO iz profila prijavljenog korisnika (user_id iz tokena), ne iz onoga što pošalje preglednik.
        // Prijelaz: stara otvorena stranica još šalje ime/telefon; ako ih profil nema, prvo se spreme u profil pa koriste.
        const profile = profileContact(authData.user);
        const sentName = String(body.customer_name || body.clientName || body.name || '').trim().slice(0, 160);
        const sentPhone = normalizePhone(body.customer_phone || body.clientPhone || body.phone || '');
        const fill: Record<string, string> = {};
        if (!isValidName(profile.name) && isValidName(sentName)) fill.poslo_name = sentName;
        if (!isValidPhone(profile.phone) && isValidPhone(sentPhone)) fill.phone = sentPhone;
        if (Object.keys(fill).length) {
            const { data: saved, error: saveError } = await supabase.auth.admin.updateUserById(authData.user.id, {
                user_metadata: { ...(authData.user.user_metadata || {}), ...fill },
            });
            if (saveError || !saved?.user) {
                console.error('Profil nije dopunjen:', saveError);
                return NextResponse.json({ success: false, error: 'Podaci profila nisu sačuvani. Pokušajte ponovo.' }, { status: 500 });
            }
            Object.assign(profile, profileContact(saved.user));
        }
        const clientName = profile.name;
        const clientPhone = profile.phone;
        const clientEmail = profile.email;
        const h = (v: unknown) => escapeHtml(String(v ?? ''));

        if (!isValidName(clientName) || !isValidPhone(clientPhone)) {
            return NextResponse.json({ success: false, code: 'PROFILE_INCOMPLETE', error: 'Dopunite ime i broj telefona u profilu prije rezervacije.' }, { status: 400 });
        }
        if (!reservationDate) {
            return NextResponse.json({ success: false, error: "Datum i vrijeme termina su obavezni!" }, { status: 400 });
        }

        // Zaključani dani (pauza, godišnji odmor) se ne mogu zakazati.
        if (Array.isArray(business.closed_dates) && business.closed_dates.includes(datePart)) {
            return NextResponse.json({ success: false, error: 'Firma taj dan ne radi. Odaberite drugi datum.' }, { status: 409 });
        }
        if (stayPlan && Array.isArray(business.closed_dates)
            && nightsOf(body.stay.check_in, body.stay.check_out).some((d) => business.closed_dates.includes(d))) {
            return NextResponse.json({ success: false, error: 'Neki od odabranih dana nisu dostupni. Odaberite druge datume.' }, { status: 409 });
        }

        // Pauze, zaključani sati i radno vrijeme po danima (ne za apartmane). Ako čitanje rasporeda
        // ne uspije, rezervacija ide kao do sada (bez dodatne provjere), da klijenti nisu blokirani.
        // Kod kalendara po osobi to se provjerava niže, za osobu kod koje je termin.
        if (!stayPlan && !perPerson) {
            const sched = await supabase.from('businesses').select('work_start, work_end, schedule').eq('id', business.id).maybeSingle();
            if (!sched.error && sched.data) {
                const row = sched.data as { work_start?: string | null; work_end?: string | null; schedule?: unknown };
                if (!slotAllowed(datePart, time, durationMinutes, row, normalizeSchedule(row.schedule))) {
                    return NextResponse.json({ success: false, error: 'Firma u to vrijeme ne prima termine (pauza ili van radnog vremena). Odaberite drugo vrijeme.' }, { status: 409 });
                }
            }
        }

        const displayDate = formatToBalkanDate(datePart) || datePart;
        const checkOutDisplay = stayPlan ? formatToBalkanDate(String(body.stay.check_out)) : '';
        const stayText = stayPlan ? (displayDate + ' (prijava od ' + time + ') - ' + checkOutDisplay + ' (odjava do ' + CHECK_OUT_TIME + '), noćenja: ' + stayPlan.nights) : '';
        const vehicleSuffix = vehicle ? (' - Vozilo: ' + vehicle) : '';
        const vehicleInfo = () => (vehicle ? (' | Vozilo: ' + h(vehicle)) : '') + (employeeName ? (' | Kod: ' + h(employeeName)) : '');

        // Server provjerava preklapanje (ne samo javna stranica): otkazani termini se ne računaju.
        const startTime = startMs(reservationDate);
        if (startTime === null) {
            return NextResponse.json({ success: false, error: 'Datum i vrijeme termina nisu ispravni.' }, { status: 400 });
        }
        // Termin u prošlosti se ne može zakazati (vrijeme se tumači u zoni Europe/Sarajevo).
        const realStart = reservationStartMs(reservationDate);
        if (realStart === null || realStart <= Date.now()) {
            return NextResponse.json({ success: false, error: 'Odaberite termin u budućnosti.' }, { status: 400 });
        }
        // Ponovljeno slanje (npr. aplikacija ponovi kad mobilna veza pukne): ako je isti klijent upravo
        // upisao isti termin za istu uslugu, vraća se postojeći zapis umjesto greške ili duplog termina.
        {
            const since = new Date(Date.now() - 10 * 60000).toISOString();
            const { data: same } = await supabase
                .from('reservations')
                .select('*')
                .eq('business_id', business.id)
                .eq('user_id', authData.user.id)
                .eq('reservation_date', reservationDate)
                .eq('service_name', stayPlan ? packageName : packageName + vehicleSuffix)
                .gte('created_at', since)
                .order('created_at', { ascending: false })
                .limit(10);
            // Kalendar po osobi: isto vrijeme kod druge osobe (npr. otac i sin) je novi termin, ne ponavljanje.
            const samePerson = (r: { employee_id?: string | null }) => !perPerson || (!employeeId && !wantsOwner) || (r.employee_id || null) === employeeId;
            const prior = (same || []).find((r) => samePerson(r) && !['cancelled', 'expired'].includes(statusKind(r.status)));
            if (prior) return NextResponse.json({ success: true, data: [prior], repeated: true });
        }
        const existingResult = await supabase
            .from('reservations')
            .select('id, reservation_date, duration_minutes, status, created_at, service_name, employee_id')
            .eq('business_id', business.id);
        if (existingResult.error) throw existingResult.error;
        // Kalendar po osobi: ko od traženih osoba radi i slobodan je u to vrijeme. Kod "Bilo ko" ih može biti više.
        const TAKEN_TEXT = stayPlan ? 'Odabrani datumi su upravo zauzeti. Odaberite druge datume.' : 'Odabrani termin je upravo zauzet. Odaberite drugo vrijeme.';
        let candidates: { id: string | null; name: string; minutes: number }[] = [{ id: employeeId, name: employeeName, minutes: durationMinutes }];
        if (perPerson && crew) {
            const service = { id: String(serviceResult.data.id), duration: serviceMinutes(serviceResult.data.duration, (serviceResult.data as { details?: unknown }).details), ownerEmployee: serviceOwner || null };
            const wanted = employeeId || (wantsOwner ? OWNER : '');
            // Ako uslugu ne radi niko od onih koji primaju termine, radi je vlasnik.
            const anyoneList = peopleFor(crew.people, service).length ? crew.people : [{ id: OWNER, name: '', calendar: crew.ownerCalendar, services: null }];
            const pool = { firm: crew.firm, people: wanted ? crew.people.filter((p) => p.id === wanted) : anyoneList };
            const free = freePeople(pool, service, datePart, time, busyByPerson(existingResult.data || []));
            if (!free.length) {
                const one = wanted ? pool.people[0] : null;
                const rules = one ? rulesFor(crew.firm, one.calendar) : null;
                const who = wanted === OWNER ? 'Vlasnik' : employeeName;
                const away = rules && rules.closed_dates.includes(datePart);
                const working = !rules || personFree(rules, [], datePart, time, one ? durationFor(one, service) : durationMinutes);
                return NextResponse.json({ success: false, error: away ? who + ' je taj dan na odmoru. Izaberite drugu osobu ili drugi datum.' : working ? TAKEN_TEXT : who + ' u to vrijeme ne radi. Izaberite drugo vrijeme ili drugu osobu.' }, { status: 409 });
            }
            candidates = free.map((p) => ({ id: p.id === OWNER ? null : p.id, name: p.id === OWNER ? '' : p.name, minutes: durationFor(p, service) }));
        }
        // Kod apartmana je svaka usluga posebna jedinica: preklapanje se gleda samo za isti apartman.
        const sameUnit = <T extends { service_name?: string | null }>(rows: T[]) =>
            stayPlan ? rows.filter((r) => String(r.service_name || '').trim() === String(packageName).trim())
                : perPerson ? rows.filter((r) => ((r as { employee_id?: string | null }).employee_id || null) === employeeId) : rows;
        if (!perPerson && findConflict({ start: startTime, durationMinutes: durationMinutes }, sameUnit(existingResult.data || []))) {
            return NextResponse.json({ success: false, error: TAKEN_TEXT }, { status: 409 });
        }

        const insertFor = (person: { id: string | null; minutes: number }) => supabase.from('reservations').insert([
            {
                business_id: business.id,
                user_id: authData.user.id,
                customer_name: clientName,
                customer_phone: clientPhone,
                customer_email: clientEmail,
                service_name: stayPlan ? packageName : packageName + vehicleSuffix,
                price: price,
                reservation_date: reservationDate,
                duration_minutes: person.minutes,
                ...(person.id ? { employee_id: person.id } : {}),
                // Automatska potvrda (zadano): termin je odmah potvrđen. Ručna potvrda: čeka vlasnika.
                status: autoConfirm ? STATUS_LABEL.confirmed : 'Na cekanju'
            }
        ]).select();
        // "Bilo ko": ako je osobu neko u istom trenutku uzeo, baza odbije upis i proba se sljedeća slobodna osoba.
        let insertResult = await insertFor(candidates[0]);
        let taker = candidates[0];
        for (const next of candidates.slice(1)) {
            if (insertResult.error?.code !== '23P01') break;
            taker = next;
            insertResult = await insertFor(next);
        }
        employeeId = taker.id;
        employeeName = taker.name;
        durationMinutes = taker.minutes;

        if (insertResult.error) {
            // Baza (trigger poslo_reservation_guard) odbija preklapanje i kod istovremenih zahtjeva.
            if (insertResult.error.code === '23P01') {
                return NextResponse.json({ success: false, error: TAKEN_TEXT }, { status: 409 });
            }
            console.error("Greska pri upisu u Supabase:", insertResult.error);
            return NextResponse.json({ success: false, error: insertResult.error.message }, { status: 500 });
        }

        // Zaštita od istovremenih zahtjeva: ako se nakon upisa pojavi stariji preklapajući zapis, ovaj se povlači.
        const created = insertResult.data && insertResult.data[0];
        // true = uposlenik je dobio obavijest o svom terminu; tada vlasniku ne ide ni obavijest ni e-mail.
        let employeeTold = false;
        if (created) {
            const afterResult = await supabase
                .from('reservations')
                .select('id, reservation_date, duration_minutes, status, created_at, service_name, employee_id')
                .eq('business_id', business.id)
                .neq('id', created.id);
            const earlier = sameUnit(afterResult.data || []).filter(function (o: { created_at?: string }) {
                return !o.created_at || !created.created_at || o.created_at <= created.created_at;
            });
            if (findConflict({ start: startTime, durationMinutes: durationOf(durationMinutes) }, earlier)) {
                await supabase.from('reservations').delete().eq('id', created.id).eq('business_id', business.id);
                return NextResponse.json({ success: false, error: 'Odabrani termin je upravo zauzet. Odaberite drugo vrijeme.' }, { status: 409 });
            }

            // Push obavijest vlasniku ove firme (business_id), bez podataka klijenta.
            // Uposlenikov termin ide samo uposleniku; ako do njega ne može stići, dobija ga vlasnik.
            employeeTold = await notifyEmployee(supabase, business.id, 'new', created);
            if (!employeeTold) await notifyBusinessPush(supabase, business.id, buildReservationPayload({
                reservationId: String(created.id),
                kind: 'new-reservation',
                service: packageName + (employeeName ? ' (' + employeeName + ')' : ''),
                when: displayDate + ' ' + time,
                date: datePart + (time ? 'T' + time : ''),
                name: clientName,
                price: String(price || ''),
            }));
        }

        // Klijent je zakazao: njegovi upisi na listi čekanja za taj dan (i tu uslugu) više ne trebaju.
        try {
            const { data: waits } = await supabase.from('waitlist_entries').select('id, service_name, date_from, date_to')
                .eq('business_id', business.id).eq('user_id', authData.user.id).lte('date_from', datePart).gte('date_to', datePart);
            const done = (waits || []).filter((w) => serviceMatches(w.service_name, packageName)).map((w) => w.id);
            if (done.length) await supabase.from('waitlist_entries').delete().in('id', done);
        } catch (e) { console.error('waitlist: upis nije uklonjen', e); }

        // Prava obavijest klijentu u aplikaciji (uz e-mail).
        await sendNativeToUsers(supabase, [authData.user.id], {
            title: autoConfirm ? 'Termin je zakazan' : 'Zahtjev za termin je poslan',
            body: packageName + (employeeName ? ' (' + employeeName + ')' : '') + ' kod ' + partnerName + ', ' + displayDate + (time ? ' u ' + time : ''),
            url: 'https://poslo.one/termini',
        });

        // Telegram je samo za administratora (nove firme i kontakt forma), ne za rezervacije.

        // ---------- EMAIL (Resend) ----------
        try {
            const resendApiKey = process.env.RESEND_API_KEY;

            if (!resendApiKey) {
                console.error("RESEND_API_KEY nije postavljen u okruzenju!");
            } else {
                const resendModule = await import('resend');
                const Resend = resendModule.Resend;
                const resend = new Resend(resendApiKey);

                const fromHeader = partnerName + ' <' + FROM_ADDRESS + '>';

                const ownerEmailHtml =
                    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;">' +
                    '<tr><td style="padding:20px 0;">' +
                    '<h2 style="color:#2563eb;margin:0 0 10px 0;font-size:20px;">' + (autoConfirm ? 'Nova rezervacija (potvrđena)' : 'Novi zahtjev za termin') + '</h2>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;">' + (autoConfirm ? 'Termin je automatski potvrđen i klijent je dobio potvrdu.' : 'Potvrdite ga u panelu u roku od 24 sata, inače ističe.') + '</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Usluga:</b> ' + h(packageName) + ' (' + h(price) + ')</p>' +
                    (stayPlan
                        ? '<p style="font-size:14px;margin:0 0 16px 0;"><b>Boravak:</b> ' + h(stayText) + '</p>'
                        : '<p style="font-size:14px;margin:0 0 4px 0;"><b>Datum:</b> ' + h(displayDate) + '</p>' +
                          '<p style="font-size:14px;margin:0 0 16px 0;"><b>Vrijeme:</b> ' + h(time) + vehicleInfo() + '</p>') +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Klijent:</b> ' + h(clientName) + '</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Telefon:</b> ' + h(clientPhone) + '</p>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;"><b>E-mail:</b> ' + h(clientEmail || 'Nije naveden') + '</p>' +
                    '<p style="font-size:13px;color:#6b7280;margin:0;">' + h(partnerName) + ' & POSLO ONE</p>' +
                    '</td></tr></table>';

                // Obavijest ide samo vlasniku TE firme; bez owner_email se ne šalje nikome drugom.
                if (employeeTold) {
                    // Uposlenikov termin: vlasnik ga vidi u kalendaru.
                } else if (business.owner_email) {
                    if (created?.employee_id) await new Promise((resolve) => setTimeout(resolve, 600)); // uposleniku je upravo otišao e-mail
                    const ownerResult = await resend.emails.send({
                        from: fromHeader,
                        to: business.owner_email,
                        subject: 'Nova rezervacija: ' + clientName + ' - ' + (stayPlan ? displayDate + ' - ' + checkOutDisplay : displayDate + ' u ' + time),
                        html: ownerEmailHtml
                    });

                    if (ownerResult.error) {
                        console.error("Resend greska (vlasnik):", JSON.stringify(ownerResult.error));
                    } else {
                        console.log("Mail vlasniku poslan:", ownerResult.data?.id);
                    }
                } else {
                    console.error("Firma nema owner_email; obavijest vlasniku nije poslana:", business.id);
                }

                if (clientEmail) {
                    // mali razmak zbog Resend rate limita (2 zahtjeva u sekundi)
                    await new Promise((resolve) => setTimeout(resolve, 600));

                    // Gost dobija e-mail na jeziku na kojem je zakazao (bosanski ili engleski).
                    const en = body.lang === 'en';
                    const whenHtml = stayPlan
                        ? '<p style="font-size:14px;margin:0 0 16px 0;"><b>' + (en ? 'Stay' : 'Boravak') + ':</b> ' + h(en
                            ? displayDate + ' (check-in from ' + time + ') - ' + checkOutDisplay + ' (check-out until ' + CHECK_OUT_TIME + '), nights: ' + stayPlan.nights
                            : stayText) + '</p>'
                        : '<p style="font-size:14px;margin:0 0 4px 0;"><b>' + (en ? 'Date' : 'Datum') + ':</b> ' + h(displayDate) + '</p>' +
                          '<p style="font-size:14px;margin:0 0 16px 0;"><b>' + (en ? 'Time' : 'Vrijeme') + ':</b> ' + h(time) + vehicleInfo() + '</p>';
                    const clientEmailHtml =
                        '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;">' +
                        '<tr><td style="padding:20px 0;">' +
                        '<h2 style="color:#2563eb;margin:0 0 10px 0;font-size:20px;">' + (en ? 'Hello ' : 'Pozdrav ') + h(clientName) + '</h2>' +
                        '<p style="font-size:14px;margin:0 0 16px 0;">' + (en
                            ? (autoConfirm ? 'Thank you! Your booking is confirmed.' : 'Thank you! Your request has been sent and ' + h(partnerName) + ' will confirm it shortly. We will let you know by email.')
                            : (autoConfirm ? 'Hvala na povjerenju! Termin je potvrđen.' : 'Hvala! Zahtjev za termin je poslan, a ' + h(partnerName) + ' će ga uskoro potvrditi. Javit ćemo vam e-mailom.')) + '</p>' +
                        '<p style="font-size:14px;margin:0 0 4px 0;"><b>' + (en ? 'Service' : 'Usluga') + ':</b> ' + h(partnerName) + ' - ' + h(packageName) + ' (' + h(en && price === 'Na upit' ? 'On request' : price) + ')</p>' +
                        whenHtml +
                        '<p style="font-size:14px;margin:0 0 16px 0;">' + (en
                            ? 'See you soon! If you cannot come, you can cancel in the POSLO ONE app (Bookings). You can also reply to this e-mail, it goes straight to the business.'
                            : 'Vidimo se u dogovoreno vrijeme! Ako ne možete doći, termin možete otkazati u aplikaciji POSLO ONE (Termini). Na ovaj e-mail možete i odgovoriti, poruka ide direktno firmi.') + '</p>' +
                        '<p style="font-size:13px;color:#6b7280;margin:0;">' + (en ? 'Kind regards,' : 'S poštovanjem,') + '<br>' + h(partnerName) + ' & POSLO ONE</p>' +
                        '</td></tr></table>';

                    const clientResult = await resend.emails.send({
                        from: fromHeader,
                        to: clientEmail,
                        // Odgovor klijenta ide vlasniku firme, ne na info@poslo.one.
                        ...(business.owner_email ? { replyTo: String(business.owner_email) } : {}),
                        subject: en
                            ? (autoConfirm ? 'Booking confirmed - ' : 'Booking request sent - ') + partnerName
                            : (autoConfirm ? 'Termin potvrđen - ' : 'Zahtjev za termin poslan - ') + partnerName,
                        html: clientEmailHtml
                    });

                    if (clientResult.error) {
                        console.error("Resend greska (klijent):", JSON.stringify(clientResult.error));
                    } else {
                        console.log("Mail klijentu poslan:", clientResult.data?.id);
                    }
                }
            }
        } catch (emailErr) {
            console.error("Resend greska:", emailErr);
        }

        return NextResponse.json({ success: true, data: insertResult.data, message: "Uspješno spremljeno i obavijesti poslane!" });
    } catch (error: unknown) {
        console.error("Glavna API greska:", error);
        return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
    }
}