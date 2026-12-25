import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Modal, ScrollView, View, useWindowDimensions } from 'react-native';
import Image from '../../src/CImage';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Icon from '../../src/Icon';
import { Input, P, T, V, LG, useC } from '../../src/ui';
import { AppHeader } from '../../src/chrome';
import { useLang, useT } from '../../src/lang';
import { useAuth } from '../../src/auth';
import { supabase } from '../../src/supabase';
import { book, bookStay, cancelAppointment, cachedBusiness, customerReservations, getBusiness, getTaken, lastMinuteOffers, logoOf, type BusinessData, type CustomerReservation, type LastMinuteOffer, type TakenRow } from '../../src/api';
import { BOOKING_TEXT, statusText } from '../../src/shared/bookingText';
import { categoryBySlug, categoryLabel, categoryOf } from '../../src/shared/catalog';
import { ANYONE, OWNER, busyByPerson, publicAway, publicCrew, publicOpenOn, publicTimes, wallNow } from '../../src/shared/people';
import { dayPart, normalizeSchedule, slotStep, type Schedule } from '../../src/shared/schedule';
import { CHECK_OUT_TIME, checkInTime, isStayCategory, nightsBetween, occupiedNights } from '../../src/shared/stay';
import { sarajevoToday, statusKind } from '../../src/shared/reservationFlow';
import { discountedPrice } from '../../src/shared/waitlistRules';
import { amenityList, normalizeDetails } from '../../src/shared/amenities';
import { convertDeep } from '../../src/i18n';
import { isValidName, isValidPhone, normalizePhone, profileContact } from '../../src/shared/customerContact';
import { PARTNER_LOGOS } from '../../src/shared/partnerLogos';
import Reviews from '../../src/firm/Reviews';
import Inquiry from '../../src/firm/Inquiry';
import StayPicker from '../../src/firm/StayPicker';
import ServiceList, { layoutFor, type Pkg } from '../../src/firm/ServiceList';
import { bookingMinutes, serviceMinutes } from '../../src/shared/duration';
import { offerFor, STAFF_PICK_CATEGORIES } from '../../src/shared/employees';
import EmployeePicker from '../../src/firm/EmployeePicker';
import type { PublicEmployee } from '../../src/shared/employees';
import SunSolution, { SUN_SLUG } from '../../src/firm/SunSolution';
import LastMinuteCard from '../../src/firm/LastMinuteCard';
import Waitlist from '../../src/firm/Waitlist';
import StayRateOptions from '../../src/firm/StayRateOptions';
import { FavHeart } from '../../src/favorites';
import { workDaysText } from '../../src/workDays';
import { normalizeRates, stayQuote, type RateOption } from '../../src/shared/stayRates';

// Djelatnosti s malom slikom pored svake usluge (17.12.2026). Apartmani zadržavaju veliku naslovnu sliku.
const THUMB_CATEGORIES = new Set(['beauty-saloni', 'zdravlje-i-terapije', 'sport-i-rekreacija']);

// Stranica firme i zakazivanje: prepisano iz components/BusinessBookingPage.tsx (isti koraci, tekstovi i pravila).

type Profile = { id: string; name: string; category: string; city: string; address: string; phone: string; work_start: string; work_end: string; work_days: string[]; closed_dates: string[]; schedule: Schedule | null; logo_url: string; cover_url: string; certified: boolean };

const LEGACY_PACKAGES = [
  { name: 'Basic Paket', duration: '2h', durationMinutes: 120, badge: 'Brzo & Efikasno', desc: 'Idealan za parcijalno čišćenje i osvježenje enterijera.', features: ['Dubinsko pranje 2 prednja sjedišta', 'Osvježavanje mirisa', 'Osnovno usisavanje'] },
  { name: 'Premium Paket', duration: '5h', durationMinutes: 300, badge: 'Najpopularnije', desc: 'Kompletno detaljno dubinsko pranje cijelog vozila.', features: ['Vađenje i pranje svih sjedišta', 'Tepisi i krovni tapacirung', 'Zaštita i sjaj svih plastika', 'Kompletno vanjsko pranje'] },
];
const balkan = (d: string) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}.${m}.${y}.`; };
const at = (date: string, time: string) => { const [y, mo, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number); return new Date(y, mo - 1, d, h, mi).getTime(); };

function isUpcomingActive(res: { status?: string; reservation_date: string; duration_minutes?: number }) {
  const kind = statusKind(res.status);
  if (kind !== 'pending' && kind !== 'confirmed' && kind !== 'rescheduling') return false;
  const start = new Date(String(res.reservation_date).slice(0, 19));
  if (isNaN(start.getTime())) return true;
  return start.getTime() + (Number(res.duration_minutes) || 60) * 60000 >= Date.now();
}

function Step({ n, title }: { n: number; title: string }) {
  return (
    <V cls="flex items-center gap-3">
      <V cls="h-8 w-8 items-center justify-center rounded-full bg-blue-600"><T cls="text-sm font-black text-white">{n}</T></V>
      <T display cls="flex-1 text-xl font-bold text-white">{title}</T>
    </V>
  );
}

// Sun Solution Mostar ima posebnu stranicu (samo upit, bez termina), kao app/katalog/sun-solution-mostar na webu.
export default function Firma() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  if (String(slug || '') === SUN_SLUG) return <SunSolution />;
  return <FirmaPage />;
}

function FirmaPage() {
  const col = useC();
  const { slug: rawSlug, recenzija, lm } = useLocalSearchParams<{ slug: string; recenzija?: string; lm?: string }>();
  const slug = String(rawSlug || '');
  const { lang, appLang } = useLang();
  const t = useT(BOOKING_TEXT) as any;
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<any>(null);
  const step2Y = useRef(0);
  // Obavijest "Kako je bilo?" otvara firmu s ?recenzija=1: kad se recenzije učitaju, pomjeri ekran na njih.
  const reviewsY = useRef(0);
  const reviewsScrolled = useRef(false);
  const onReviewsLoaded = useCallback(() => {
    if (!recenzija || reviewsScrolled.current) return;
    reviewsScrolled.current = true;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, reviewsY.current - 12), animated: true }), 400);
  }, [recenzija]);

  // Last minute ponuda s Početne (?lm=id): kad se ponude učitaju, ekran se pomjeri na njih.
  const lmY = useRef(0);
  const lmScrolled = useRef(false);
  const [lmOffers, setLmOffers] = useState<LastMinuteOffer[]>([]);
  const loadOffers = useCallback(() => { lastMinuteOffers(slug).then(setLmOffers).catch(() => {}); }, [slug]);

  const [loaded, setLoaded] = useState(false);
  const [biz, setBiz] = useState<Profile | null>(null);
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [employees, setEmployees] = useState<PublicEmployee[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [boss, setBoss] = useState<{ name: string; photo: string | null } | null>(null);
  // Kalendar po osobi: server javi da ga firma ima; tada se slobodna vremena računaju za izabranu osobu.
  const [crewApi, setCrewApi] = useState<Pick<BusinessData, 'per_person' | 'owner_takes' | 'owner' | 'employees'>>({});
  const [taken, setTaken] = useState<TakenRow[]>([]);
  const [mine, setMine] = useState<CustomerReservation[]>([]);
  const [selected, setSelected] = useState<Pkg | null>(null);
  const [resDate, setResDate] = useState('');
  const [resTime, setResTime] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [rateOpt, setRateOpt] = useState<RateOption>('flex');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState<{ service: string; price: string; date: string; checkOut?: string; status: string } | null>(null);
  const [showMine, setShowMine] = useState(false);
  const [toCancel, setToCancel] = useState<CustomerReservation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  const account = user ? profileContact(user) : null;

  const loadTaken = useCallback(() => { getTaken(slug).then(setTaken).catch(() => {}); }, [slug]);
  const loadMine = useCallback(() => {
    if (!user) { setMine([]); return; }
    customerReservations().then((rows) => {
      setMine(rows);
      const lastPhone = rows.map((r) => r.customer_phone).find((v) => isValidPhone(v));
      if (lastPhone) setClientPhone((cur) => cur || String(lastPhone));
    }).catch(() => {});
  }, [user]);

  useEffect(() => {
    let fresh = false;
    const apply = ({ business: p, services, employees: staff, owner: ownerInfo, per_person: perPerson, owner_takes: takes }: BusinessData) => {
        setCrewApi({ per_person: perPerson, owner_takes: takes, owner: ownerInfo, employees: Array.isArray(staff) ? staff.filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string') : [] });
        setBoss(ownerInfo && STAFF_PICK_CATEGORIES.has(String(p.category || '')) ? { name: ownerInfo.name || '', photo: ownerInfo.photo || null } : null);
        const activeStaff = Array.isArray(staff) ? staff.filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string') : [];
        setEmployees(activeStaff);
        setBiz({
          id: String(p.id || ''), name: p.name || '', category: p.category || '', city: p.city || '', address: p.address || '', phone: p.phone || '',
          work_start: String(p.work_start || '').slice(0, 5), work_end: String(p.work_end || '').slice(0, 5),
          work_days: Array.isArray(p.work_days) ? p.work_days : [], closed_dates: Array.isArray(p.closed_dates) ? p.closed_dates : [],
          schedule: normalizeSchedule(p.schedule), logo_url: p.logo_url || '', cover_url: p.cover_url || '', certified: p.certified === true,
        });
        // Usluga uposlenika (employee_id) vidi se samo dok je on aktivan, s oznakom "Samo kod: Ime".
        const visible = (services || []).filter((s) => !s.employee_id || activeStaff.some((e) => e.id === s.employee_id));
        setPackages(visible.map((s) => {
          const owner = s.employee_id ? activeStaff.find((e) => e.id === s.employee_id) : undefined;
          const legacy = slug === 'dubinsko-catic' ? LEGACY_PACKAGES.find((l) => l.name.toLowerCase() === String(s.name || '').trim().toLowerCase()) : undefined;
          const duration = String(s.duration || legacy?.duration || '');
          const price = Number(s.price);
          return {
            id: s.id, serviceId: s.id, name: s.name,
            price: s.price_on_request ? 'Na upit' : `${Number.isFinite(price) ? price.toLocaleString('bs-BA') : '0'} KM`,
            duration,
            durationMinutes: serviceMinutes(duration, s.details, legacy?.durationMinutes || 120),
            // Stare stavke s kvačicama (LEGACY_PACKAGES.features) se više ne prikazuju: firma bira sadržaje u panelu.
            desc: s.description || legacy?.desc || '', features: [], details: normalizeDetails(s.details), rates: normalizeRates((s.details as { rates?: unknown } | null)?.rates), base: s.price_on_request ? null : Number(s.price), badge: owner ? `${t.onlyWith}: ${owner.name.split(' ')[0]}` : legacy?.badge,
            ownerEmployee: owner?.id,
            photos: (s.photos || []).filter((u) => typeof u === 'string' && u.startsWith('https://')),
            group: String(s.group_name || '').trim(),
          };
        }));
    };
    // Prvo zadnji spremljeni profil (odmah), pa svjež sa servera.
    cachedBusiness(slug).then((c) => { if (c && !fresh) { apply(c); setLoaded(true); } }).catch(() => {});
    getBusiness(slug)
      .then((d) => { fresh = true; apply(d); })
      .catch(() => { if (!fresh) cachedBusiness(slug).then((c) => { if (!c) setBiz(null); }); })
      .finally(() => setLoaded(true));
    loadTaken();
    loadOffers();
  }, [slug, loadTaken, loadOffers]);
  useEffect(() => {
    loadMine();
    if (account) { setClientName((c) => account.name || c); setClientPhone((c) => account.phone || c); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const category = categoryOf(biz?.category);
  const isStay = isStayCategory(category);
  const inquiryOnly = !isStay && (['gradjevina-i-radovi', 'solarni-sistemi'].includes(category) || (packages.length > 0 && packages.every((p) => p.price === 'Na upit')));
  const layout = layoutFor(category, isStay, inquiryOnly);
  // Sadržaji na jeziku aplikacije (mijenja se i kad korisnik promijeni jezik na ovom ekranu).
  const shownPackages = useMemo(() => packages.map((p) => {
    const items = amenityList(p.details, biz?.category, appLang === 'en');
    return { ...p, amenities: appLang === 'hr' || appLang === 'sr' ? convertDeep(items, appLang) : items };
  }), [packages, biz?.category, appLang]);
  const stayCheckInAt = checkInTime(biz?.work_start);
  // Cijena boravka po noćima, popustima i izabranoj opciji (server računa isto i odlučuje).
  const stayTotal = useMemo(() => (isStay && selected && resDate && checkOut ? stayQuote(selected.base ?? null, selected.rates || {}, resDate, checkOut, rateOpt)?.total ?? null : null), [isStay, selected, resDate, checkOut, rateOpt]);
  const occupied = useMemo(() => (selected ? occupiedNights(taken, selected.name) : new Set<string>()), [taken, selected]);
  const busy = useMemo(() => busyByPerson(taken), [taken]);
  const crew = useMemo(() => publicCrew(biz || {}, crewApi), [biz, crewApi]);
  const activeMine = useMemo(() => mine.filter((r) => isUpcomingActive(r) && (!r.business_id || !biz?.id || r.business_id === biz.id)), [mine, biz]);
  // Izabrani uposlenik može imati svoju cijenu i trajanje za ovu uslugu (vlasnik ih postavlja u panelu).
  const chosen = employees.find((e) => e.id === employeeId);
  const offer = selected && chosen ? offerFor(chosen, selected.serviceId, selected.ownerEmployee) : null;
  const basePrice = selected ? (offer?.price != null && selected.price !== 'Na upit' ? `${offer.price.toLocaleString('bs-BA')} KM` : selected.price) : '';
  // Last minute popust važi samo za tu uslugu, danas i ponuđena vremena (server ga isto računa pri zakazivanju).
  const lmDay = sarajevoToday();
  const lmOffer = selected && resDate === lmDay && resTime ? lmOffers.find((o) => o.service_id === selected.serviceId && o.times.includes(resTime)) : undefined;
  const lmPrice = lmOffer?.discount_pct && selected && selected.price !== 'Na upit'
    ? (offer?.price != null ? discountedPrice(offer.price, lmOffer.discount_pct) : lmOffer.new_price)
    : null;
  const shownPrice = lmPrice !== null ? `${lmPrice.toLocaleString('bs-BA')} KM` : basePrice;
  const shownDuration = selected ? offer?.duration || selected.duration : '';
  useEffect(() => {
    // Uposlenikovu uslugu radi samo on: odmah se izabere; inače se poništi osoba koja ne radi izabranu uslugu.
    if (selected?.ownerEmployee) { if (employeeId !== selected.ownerEmployee) setEmployeeId(selected.ownerEmployee); }
    else if (selected && chosen && !offerFor(chosen, selected.serviceId).ok) setEmployeeId('');
  }, [selected, chosen, employeeId]);
  const dur = selected ? (offer?.duration ? bookingMinutes(offer.duration, selected.durationMinutes) : selected.durationMinutes) : 30;

  // Termini uživo: dok je ekran otvoren i aplikacija u prvom planu, zauzeti termini se osvježavaju svake 4 sekunde,
  // pa termin koji neko drugi upravo uzme postane siv i ovdje (baza svakako odbije dupli upis).
  useFocusEffect(useCallback(() => {
    let active = AppState.currentState === 'active';
    const tick = setInterval(() => { if (active) loadTaken(); }, 4000);
    const sub = AppState.addEventListener('change', (st) => { active = st === 'active'; if (active) loadTaken(); });
    return () => { clearInterval(tick); sub.remove(); };
  }, [loadTaken]));
  // Slobodna vremena: kod izabrane osobe, ili kod bilo koga ako je bar jedna osoba slobodna.
  // Razmak bira firma u panelu (inače početni za djelatnost); nudi se samo početak u kojem cijela usluga stane.
  const step = slotStep(biz?.schedule, category);
  const freeOn = (date: string, pkg: Pkg | null = selected, who = employeeId): string[] => publicTimes(crew, who,
    { id: pkg?.serviceId || '', duration: !crew.on && pkg === selected ? dur : pkg?.durationMinutes || 30, ownerEmployee: pkg?.ownerEmployee || null }, date, busy, { step, nowKey: wallNow().key });
  const away = useMemo(() => Object.fromEntries(Object.entries(publicAway(crew, wallNow().date)).map(([id, d]) => [id, `${t.awayUntil} ${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`])), [crew, t]);

  // Ako je termin koji je korisnik izabrao u međuvremenu zauzet (ili ta osoba tada ne radi), poništi izbor.
  useEffect(() => {
    if (resDate && resTime && !isStay && !freeOn(resDate).includes(resTime)) setResTime('');
  }, [busy, resDate, resTime, dur, employeeId, crew, selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const lmVisible = useMemo(() => lmOffers.map((o) => {
    const pkg = packages.find((p) => p.serviceId === o.service_id);
    if (!pkg) return { ...o, times: [] };
    return { ...o, times: o.times.filter((tm) => freeOn(lmDay, pkg, '').includes(tm)) };
  }).filter((o) => o.times.length > 0), [lmOffers, packages, busy, lmDay, crew]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!lm || lmScrolled.current || !lmVisible.length) return;
    lmScrolled.current = true;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, lmY.current - 12), animated: true }), 400);
  }, [lm, lmVisible.length]);
  const pickLastMinute = (o: LastMinuteOffer, tm: string) => {
    const pkg = packages.find((p) => p.serviceId === o.service_id);
    if (!pkg) return;
    setSelected(pkg);
    // Ponuda važi kod bilo koga: ako izabrana osoba tada nije slobodna, vrati izbor na "Bilo ko".
    if (employeeId && !freeOn(lmDay, pkg).includes(tm)) setEmployeeId('');
    setResDate(lmDay);
    setResTime(tm);
    setCalYear(Number(lmDay.slice(0, 4)));
    setCalMonth(Number(lmDay.slice(5, 7)) - 1);
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, step2Y.current - 12), animated: true }), 50);
  };

  const pickPackage = (pkg: Pkg) => {
    setSelected(pkg);
    setResTime('');
    if (isStay && selected?.id !== pkg.id) { setResDate(''); setCheckOut(''); setRateOpt('flex'); }
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, step2Y.current - 12), animated: true }), 50);
  };

  const submit = async () => {
    if (!selected || !resDate || (isStay ? !checkOut : !resTime)) {
      Alert.alert(isStay ? t.alertMissingStay : t.alertMissing);
      return;
    }
    if (!user) {
      router.push('/prijava');
      return;
    }
    setSending(true);
    try {
      let contact = profileContact(user);
      const fill: Record<string, string> = {};
      if (!isValidName(contact.name)) { if (!isValidName(clientName)) { Alert.alert(t.badName); return; } fill.poslo_name = clientName.trim(); }
      if (!isValidPhone(contact.phone)) { if (!isValidPhone(clientPhone)) { Alert.alert(t.badPhone); return; } fill.phone = normalizePhone(clientPhone); }
      if (Object.keys(fill).length) {
        const { data: saved, error } = await supabase.auth.updateUser({ data: fill });
        if (error || !saved.user) { Alert.alert(t.profileSaveError); return; }
        contact = profileContact(saved.user);
      }
      const shown = isStay
        ? (stayTotal !== null ? `${stayTotal.toLocaleString('bs-BA')} KM` : selected.price)
        : shownPrice;
      const row = isStay
        ? await bookStay({ slug, serviceId: selected.serviceId, serviceName: selected.name, checkIn: resDate, checkOut, checkInAt: stayCheckInAt, rate: rateOpt, lang })
        : await book({ slug, service: { id: selected.serviceId, name: selected.name } as any, date: resDate, time: resTime, durationMinutes: selected.durationMinutes, employeeId: employees.some((e) => e.id === employeeId) || (crew.on && employeeId === OWNER) ? employeeId : crew.on ? ANYONE : undefined, lang });
      setSuccess({
        service: selected.name,
        price: shown === 'Na upit' ? t.priceOnRequest : shown,
        date: isStay ? `${resDate}T${stayCheckInAt}` : `${resDate}T${resTime}`,
        checkOut: isStay ? checkOut : undefined,
        status: row?.status || 'Na čekanju',
      });
      setSelected(null); setResDate(''); setResTime(''); setCheckOut('');
      loadTaken(); loadMine(); loadOffers();
    } catch (e: any) {
      Alert.alert(t.bookingError + (e?.message || ''));
      loadTaken();
    } finally {
      setSending(false);
    }
  };

  const confirmCancel = async () => {
    if (!toCancel) return;
    setDeleting(true);
    try {
      await cancelAppointment(String(toCancel.id)).catch((e) => { if (e?.status !== 404) throw e; });
      setMine((m) => m.filter((r) => r.id !== toCancel.id));
      loadTaken();
      setToCancel(null);
    } catch (e: any) {
      Alert.alert(t.cancelError + (e?.message || ''));
    } finally {
      setDeleting(false);
    }
  };

  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: col('#030712') }}>
        <AppHeader back />
        <V cls="space-y-10 px-4 pt-6">
          <V cls="h-56 rounded-3xl border border-white/10 bg-[#0b0f19]" />
          <V cls="h-80 rounded-3xl border border-white/10 bg-[#0b0f19]" />
        </V>
      </View>
    );
  }
  if (!biz) {
    return (
      <View style={{ flex: 1, backgroundColor: col('#030712') }}>
        <AppHeader back />
        <V cls="flex-1 items-center justify-center p-6"><T cls="text-center text-sm text-gray-400">{t.serverError}</T></V>
      </View>
    );
  }

  const logo = logoOf(biz.logo_url, slug) || (PARTNER_LOGOS[slug] ? logoOf(PARTNER_LOGOS[slug]) : '');
  const cardW = width - 32 - 48;
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const lead = firstDay === 0 ? 6 : firstDay - 1;
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: new Date(calYear, calMonth + 1, 0).getDate() }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <V cls="space-y-10">
          {/* "Moji zakazani termini" je uklonjeno s firme (17.12.2026): svi termini i otkazivanje su u donjoj traci Termini. */}
          {packages.length > 0 && !inquiryOnly ? <V cls="flex flex-wrap items-center gap-2">
            <V cls="flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-2">
              <V cls="h-2 w-2 rounded-full bg-emerald-400" />
              <T cls="text-xs font-semibold text-emerald-400">{t.slotsAvailable}</T>
            </V>
          </V> : null}

          {/* Kartica firme */}
          <V cls="overflow-hidden rounded-3xl border border-white/10">
            <LG colors={['#0e172a', '#0b0f19']} style={{ padding: 24 }}>
              {biz.cover_url ? (
                <Image source={{ uri: biz.cover_url }} onError={() => setBiz({ ...biz, cover_url: '' })} style={{ marginHorizontal: -24, marginTop: -24, marginBottom: 20, height: 200 }} resizeMode="cover" />
              ) : null}
              <V cls="space-y-3">
                {biz.certified ? (
                  <V cls="self-start rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1">
                    <T cls="text-xs font-bold uppercase tracking-wider text-blue-400">{t.certified}</T>
                  </V>
                ) : null}
                <V cls="flex items-center gap-4">
                  {logo ? <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 64, height: 64, borderRadius: 16 }} /> : null}
                  <V cls="min-w-0 flex-1">
                    <T display cls="text-3xl font-black tracking-tight text-white">{biz.name}</T>
                    {biz.category ? <T cls="mt-1 text-sm font-medium text-blue-300/90">{categoryLabel(biz.category, lang)}</T> : null}
                  </V>
                  <FavHeart size={20} fav={{ slug: String(slug), name: biz.name, city: biz.city || '', category: biz.category || '', logo_url: biz.logo_url || '' }} />
                </V>
                <V cls="flex flex-wrap items-center gap-2 pt-1">
                  {biz.address || biz.city ? (
                    <P onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([biz.name, biz.address, biz.city].filter(Boolean).join(', '))}`)} cls="flex items-center gap-1.5 rounded-lg border border-white/5 bg-white/5 px-3 py-1.5">
                      <Icon name="mapPin" size={14} color="#60a5fa" />
                      <T cls="text-xs font-medium text-gray-300">{[biz.address, biz.city].filter(Boolean).join(', ')}</T>
                      <T cls="text-[10px] font-semibold text-blue-300">{t.map}</T>
                    </P>
                  ) : null}
                  {biz.phone ? (
                    <P onPress={() => Linking.openURL(`tel:${biz.phone.replace(/[^\d+]/g, '')}`)} cls="flex items-center gap-1.5 rounded-lg border border-white/5 bg-white/5 px-3 py-1.5">
                      <Icon name="phone" size={14} color="#60a5fa" />
                      <T cls="text-xs font-medium text-gray-300">{biz.phone}</T>
                      <T cls="text-[10px] font-semibold text-blue-300">{t.call}</T>
                    </P>
                  ) : null}
                  {biz.work_start && biz.work_end ? (
                    <V cls="flex items-center gap-1.5 rounded-lg border border-white/5 bg-white/5 px-3 py-1.5">
                      <Icon name="clock" size={14} color="#60a5fa" />
                      <T cls="text-xs font-medium text-blue-400">{isStay ? `${t.checkIn}: ${t.checkInFrom} ${stayCheckInAt} · ${t.checkOut}: ${t.checkOutUntil} ${CHECK_OUT_TIME}` : `${biz.work_days.length > 0 ? `${workDaysText(biz.work_days, lang === 'en')}: ` : ''}${biz.work_start} – ${biz.work_end}`}</T>
                    </V>
                  ) : null}
                </V>
              </V>
            </LG>
          </V>

          {!isStay && !inquiryOnly && lmVisible.length ? (
            <View onLayout={(e) => { lmY.current = e.nativeEvent.layout.y; }}>
              <LastMinuteCard offers={lmVisible} picked={selected && resDate === lmDay && resTime ? { serviceId: selected.serviceId, time: resTime } : null} onPick={pickLastMinute} />
            </View>
          ) : null}

          {/* 1. Paketi */}
          <V cls="space-y-4">
            <Step n={1} title={layout === 'units' ? t.step1Stay : layout === 'courts' ? t.step1Court : layout === 'inquiry' ? t.step1Inquiry : layout === 'list' ? t.step1List : t.step1} />
            {packages.length === 0 ? (
              <V cls="rounded-2xl border border-white/10 bg-[#0b0f19] p-4"><T cls="text-center text-sm text-gray-400">{t.noServices}</T></V>
            ) : null}
            {boss && (!crew.on || crewApi.owner_takes) ? <EmployeePicker employees={employees} value={employeeId} onChange={setEmployeeId} t={t} serviceId={selected?.serviceId || ''} basePrice={selected?.price || ''} owner={selected?.ownerEmployee} boss={boss} crew={crew.on} away={away} /> : null}
            <ServiceList layout={layout} packages={shownPackages} selected={selected} onPick={pickPackage} t={t} width={cardW + 48} thumbs={THUMB_CATEGORIES.has(biz.category) ? { logo: logo || undefined, icon: categoryBySlug(biz.category)?.icon || 'scissors' } : null} />
          </V>

          {/* 2. Upit ili datum */}
          <View onLayout={(e) => { step2Y.current = e.nativeEvent.layout.y; }}>
            {inquiryOnly ? (
              <V cls="space-y-4 pt-4">
                <Step n={2} title={t.step2Inquiry} />
                <V cls="space-y-4 rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
                  <T cls="text-sm text-gray-400">{t.inquiryHint}</T>
                  {selected ? <T cls="font-semibold text-blue-300">{selected.name}</T> : null}
                  <Inquiry businessSlug={slug} t={t} service={selected?.name} services={packages.map((p) => p.name)} messagePlaceholder={t.inquiryMessage} />
                </V>
              </V>
            ) : (
              <V cls="space-y-10">
                <V cls="space-y-4 pt-4">
                  <Step n={2} title={isStay ? t.step2Stay : t.step2} />
                  {!selected ? (
                    <V cls="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3">
                      <T cls="text-center text-xs font-semibold text-amber-400">{isStay ? t.pickUnitFirst : t.pickPackageFirst}</T>
                    </V>
                  ) : null}
                  {isStay ? (
                    <StayPicker
                      t={t} occupied={occupied} closed={biz.closed_dates} checkIn={resDate} checkOut={checkOut}
                      onChange={(ci, co) => { setResDate(ci); setCheckOut(co); setResTime(ci ? stayCheckInAt : ''); }}
                      disabled={!selected} checkInAt={stayCheckInAt} checkOutAt={CHECK_OUT_TIME}
                      pricePerNight={selected && selected.price !== 'Na upit' ? selected.base ?? null : null}
                      priceOnRequest={selected?.price === 'Na upit'}
                      total={stayTotal}
                    />
                  ) : (
                    <V cls="space-y-4">
                    {boss && (!crew.on || crewApi.owner_takes) ? null : <EmployeePicker employees={employees} value={employeeId} onChange={setEmployeeId} t={t} serviceId={selected?.serviceId || ''} basePrice={selected?.price || ''} owner={selected?.ownerEmployee} boss={crew.on && crewApi.owner_takes ? crewApi.owner : null} crew={crew.on} away={away} />}
                    <V cls="space-y-6 rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
                      <V cls="flex items-center justify-between">
                        <V>
                          <T cls="text-xs font-medium text-gray-400">{t.selectedDate}</T>
                          <T cls="text-sm font-bold text-blue-400">{resDate ? balkan(resDate) : t.noDate}</T>
                        </V>
                        <V cls="flex items-center gap-2 rounded-xl border border-white/10 bg-[#030712] p-1.5">
                          <P onPress={() => { if (calMonth === 0) { setCalMonth(11); setCalYear(calYear - 1); } else setCalMonth(calMonth - 1); }} cls="rounded-lg bg-[#0b0f19] px-2.5 py-1"><T cls="text-xs font-bold text-white">◀</T></P>
                          <T cls="px-2 text-xs font-bold text-white">{t.months[calMonth]} {calYear}</T>
                          <P onPress={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(calYear + 1); } else setCalMonth(calMonth + 1); }} cls="rounded-lg bg-[#0b0f19] px-2.5 py-1"><T cls="text-xs font-bold text-white">▶</T></P>
                        </V>
                      </V>
                      <V cls="space-y-2">
                        <V cls="flex flex-row">
                          {t.days.map((d: string) => <T key={d} cls="flex-1 text-center text-[11px] font-bold uppercase text-gray-500">{d}</T>)}
                        </V>
                        {Array.from({ length: cells.length / 7 }, (_, r) => (
                          <V key={r} cls="flex flex-row gap-1.5">
                            {cells.slice(r * 7, r * 7 + 7).map((dayNum, i) => {
                              if (!dayNum) return <V key={`e${r}${i}`} cls="flex-1" />;
                              const dObj = new Date(calYear, calMonth, dayNum);
                              const full = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                              const isPast = dObj < today0;
                              const offDay = !publicOpenOn(crew, employeeId, full);
                              const free = isPast || offDay ? 0 : freeOn(full).length;
                              const fullyBooked = free === 0;
                              const closed = biz.closed_dates.includes(full);
                              const disabled = isPast || offDay || fullyBooked || closed;
                              const on = resDate === full;
                              return (
                                <P key={full} disabled={disabled} onPress={() => { setResDate(full); setResTime(''); }} cls={`flex-1 items-center rounded-xl border py-2.5 ${disabled ? 'border-transparent bg-gray-900 opacity-30' : on ? 'border-blue-400 bg-blue-600' : 'border-white/10 bg-[#030712]'}`}>
                                  <T cls={`text-xs font-bold ${disabled ? 'text-gray-600' : on ? 'text-white' : 'text-gray-300'}`}>{dayNum}</T>
                                  {fullyBooked && !isPast && !offDay ? <V cls="absolute bottom-1 h-1 w-1 rounded-full bg-red-500" /> : null}
                                </P>
                              );
                            })}
                          </V>
                        ))}
                      </V>
                      {resDate ? (
                        <V cls="border-t border-white/10 pt-4">
                          <T cls="mb-3 text-xs font-bold uppercase tracking-wider text-gray-400">
                            {t.freeSlotsFor} <T cls="text-blue-400">{balkan(resDate)}</T>
                            {selected && shownDuration ? <T cls="text-gray-500"> ({t.durationLower}: {shownDuration})</T> : null}:
                          </T>
                          {(() => {
                            // Samo slobodni termini (zauzeti se ne prikazuju), grupisani po dijelu dana.
                            const free = freeOn(resDate);
                            if (!free.length) return <V cls="rounded-xl border border-white/5 bg-[#030712] p-3"><T cls="text-center text-xs text-gray-400">{t.noFreeSlots}</T></V>;
                            const parts = [['morning', t.partMorning], ['afternoon', t.partAfternoon], ['evening', t.partEvening]] as const;
                            return (
                              <V cls="gap-4">
                                {parts.map(([key, label]) => {
                                  const times = free.filter((tm) => dayPart(tm) === key);
                                  if (!times.length) return null;
                                  return (
                                    <V key={key}>
                                      <T cls="mb-2 text-[11px] font-semibold text-gray-500">{label}</T>
                                      <V cls="flex flex-row flex-wrap gap-2">
                                        {times.map((tm) => {
                                          const on = resTime === tm;
                                          return (
                                            <P key={tm} onPress={() => setResTime(tm)} cls={`items-center rounded-xl border py-2 ${on ? 'border-blue-400 bg-blue-600' : 'border-white/10 bg-[#030712]'}`} style={{ width: '23%', transform: on ? [{ scale: 1.05 }] : undefined }}>
                                              <T cls={`text-xs font-bold ${on ? 'text-white' : 'text-gray-300'}`}>{tm}</T>
                                            </P>
                                          );
                                        })}
                                      </V>
                                    </V>
                                  );
                                })}
                              </V>
                            );
                          })()}
                        </V>
                      ) : (
                        <V cls="rounded-xl border border-white/5 bg-[#030712] p-3"><T cls="text-center text-xs italic text-gray-500">{t.pickDayHint}</T></V>
                      )}
                    </V>
                    </V>
                  )}
                  {isStay && selected && resDate && checkOut ? (
                    <StayRateOptions base={selected.base ?? null} rates={selected.rates || {}} checkIn={resDate} checkOut={checkOut} option={rateOpt} onOption={setRateOpt} />
                  ) : null}
                  {packages.length ? (
                    <Waitlist slug={slug} services={[...new Set(packages.map((p) => p.name))]} selected={selected?.name} stay={isStay} loggedIn={Boolean(user)} />
                  ) : null}
                </V>

                {/* 3. Pregled i potvrda */}
                <V cls="space-y-4">
                  <Step n={3} title={t.reviewTitle} />
                  <V cls="overflow-hidden rounded-3xl border border-blue-500/25">
                    <LG colors={['rgba(30,58,138,0.25)', '#0b0f19', '#0b0f19']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 24, gap: 24 }}>
                      <V>
                        <T cls="mb-1 text-xs font-bold uppercase tracking-widest text-blue-400">{t.summary}</T>
                        <T cls="text-base font-extrabold text-white">
                          {selected
                            ? isStay
                              ? `${selected.name}${resDate && checkOut ? ` — ${t.nights(nightsBetween(resDate, checkOut))}` : ''}`
                              : `${selected.name} — ${shownPrice === 'Na upit' ? t.priceOnRequest : shownPrice}${shownDuration ? ` (${shownDuration})` : ''}`
                            : isStay ? t.noUnit : t.noPackage}
                        </T>
                        <T cls="mt-1 text-xs text-gray-400">
                          {isStay
                            ? resDate && checkOut ? `${t.checkIn}: ${balkan(resDate)} (${t.checkInFrom} ${stayCheckInAt}) · ${t.checkOut}: ${balkan(checkOut)} (${t.checkOutUntil} ${CHECK_OUT_TIME})` : t.pickDates
                            : resDate && resTime ? `${t.appointment}: ${balkan(resDate)} ${t.at} ${resTime}` : t.pickDateTime}
                        </T>
                        {!isStay && employeeId && employees.some((e) => e.id === employeeId) ? (
                          <T cls="mt-1 text-xs font-semibold text-blue-300">{t.withEmployee}: {employees.find((e) => e.id === employeeId)?.name}</T>
                        ) : !isStay && crew.on && employeeId === OWNER ? (
                          <T cls="mt-1 text-xs font-semibold text-blue-300">{t.withEmployee}: {crewApi.owner?.name || t.owner}</T>
                        ) : null}
                      </V>
                      <V cls="border-t border-white/10 pt-5">
                        {!account ? (
                          <T cls="text-sm text-gray-300">{t.loginHint}</T>
                        ) : (
                          <V cls="space-y-3">
                            <V cls="flex items-center justify-between gap-3">
                              <T cls="text-xs font-bold uppercase tracking-wider text-gray-400">{t.yourDetails}</T>
                              <P onPress={() => router.navigate('/profil')}><T cls="text-xs font-semibold text-blue-300">{t.editProfile}</T></P>
                            </V>
                            <V cls="gap-2">
                              {[
                                { k: t.namePlain, v: account.name, ok: isValidName(account.name) },
                                { k: t.phonePlain, v: account.phone, ok: isValidPhone(account.phone) },
                                { k: t.emailPlain, v: account.email, ok: Boolean(account.email) },
                              ].map((row) => (
                                <V key={row.k} cls="rounded-2xl border border-white/5 bg-[#030712]/70 px-4 py-3">
                                  <T cls="text-[11px] text-gray-500">{row.k}</T>
                                  <T cls={`text-sm font-semibold ${row.ok ? 'text-white' : 'text-amber-300'}`} numberOfLines={1}>{row.ok ? row.v : '—'}</T>
                                </V>
                              ))}
                            </V>
                            {!isValidName(account.name) || !isValidPhone(account.phone) ? (
                              <V cls="space-y-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-4">
                                <T cls="text-sm font-bold text-amber-200">{t.completeProfile}</T>
                                {!isValidName(account.name) ? <Input placeholder={t.fullNamePh} value={clientName} onChangeText={setClientName} autoComplete="name" cls="w-full rounded-2xl border border-white/10 bg-[#030712] px-4 py-3 text-sm text-white" /> : null}
                                {!isValidPhone(account.phone) ? <Input placeholder="061 123 456" value={clientPhone} onChangeText={setClientPhone} keyboardType="phone-pad" autoComplete="tel" cls="w-full rounded-2xl border border-white/10 bg-[#030712] px-4 py-3 text-sm text-white" /> : null}
                                <T cls="text-xs text-amber-100/70">{t.completeHint}</T>
                              </V>
                            ) : (
                              <T cls="text-[11px] text-gray-500">{t.fromProfile}</T>
                            )}
                          </V>
                        )}
                      </V>
                      {(() => {
                        const off = sending || !selected || !resDate || (isStay ? !checkOut : !resTime);
                        return (
                          <P onPress={submit} disabled={off} cls={`w-full flex-row items-center justify-center gap-2 rounded-2xl bg-blue-600 px-8 py-4 ${off ? 'opacity-40' : ''}`}>
                            {sending ? <ActivityIndicator color={col('#fff')} /> : null}
                            <T cls="text-sm font-extrabold uppercase tracking-wider text-white">{sending ? t.saving : !account ? t.loginToConfirm : isStay ? t.confirmStay : t.confirmBooking}</T>
                          </P>
                        );
                      })()}
                    </LG>
                  </V>
                </V>
              </V>
            )}
          </View>

          {!inquiryOnly ? (
            <V cls="rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
              <T display cls="mb-1 text-xl font-bold text-white">{t.questionTitle}</T>
              <T cls="mb-4 text-sm text-gray-400">{t.questionText}</T>
              <Inquiry businessSlug={slug} t={t} />
            </V>
          ) : null}

          <View onLayout={(e) => { reviewsY.current = e.nativeEvent.layout.y; }}>
            <Reviews slug={slug} lang={lang} onLoaded={onReviewsLoaded} />
          </View>
        </V>
      </ScrollView>

      {/* Uspješno zakazano */}
      <Modal visible={success !== null} transparent animationType="fade" onRequestClose={() => setSuccess(null)}>
        <V cls="flex-1 items-center justify-center bg-black/80 p-4">
          {success ? (
            <V cls="w-full space-y-5 rounded-3xl border border-emerald-500/40 bg-[#0b0f19] p-6">
              <V cls="h-14 w-14 items-center justify-center self-center rounded-full border border-emerald-500/30 bg-emerald-500/10"><Icon name="check" size={28} color="#34d399" /></V>
              <V cls="space-y-2">
                {/^potvr/i.test(success.status) ? (
                  <>
                    <T cls="text-center text-xl font-black text-white">{isStay ? t.confirmedTitleStay : t.confirmedTitle}</T>
                    <T cls="text-center text-xs text-gray-300">{t.confirmedText(biz.name)[0]}<T cls="font-bold text-blue-400">{biz.name}</T>{t.confirmedText(biz.name)[2]}</T>
                  </>
                ) : (
                  <>
                    <T cls="text-center text-xl font-black text-white">{isStay ? t.requestTitleStay : t.requestTitle}</T>
                    <T cls="text-center text-xs text-gray-300"><T cls="font-bold text-blue-400">{biz.name}</T>{t.requestText(biz.name)[2]}</T>
                  </>
                )}
              </V>
              <V cls="space-y-2 rounded-2xl border border-white/10 bg-[#030712] p-4">
                <V cls="flex flex-row justify-between gap-2"><T cls="text-xs text-gray-400">{t.service}</T><T cls="flex-1 text-right text-xs font-bold text-white">{success.service}{success.price ? ` (${success.price})` : ''}</T></V>
                <V cls="flex flex-row justify-between gap-2">
                  <T cls="text-xs text-gray-400">{success.checkOut ? `${t.checkIn} / ${t.checkOut}:` : `${t.appointment}:`}</T>
                  <T cls="flex-1 text-right text-xs font-bold text-blue-400">
                    {success.checkOut ? `${balkan(success.date.split('T')[0])} – ${balkan(success.checkOut)}` : `${balkan(success.date.split('T')[0])} ${t.at} ${success.date.split('T')[1]?.slice(0, 5)}`}
                  </T>
                </V>
                <V cls="flex flex-row justify-between gap-2"><T cls="text-xs text-gray-400">{t.status}</T><T cls="text-xs font-bold text-amber-400">{statusText(success.status, lang)}</T></V>
              </V>
              <P onPress={() => setSuccess(null)} cls="w-full items-center rounded-xl bg-blue-600 py-3.5">
                <T cls="text-xs font-bold uppercase tracking-wider text-white">{t.gotIt}</T>
              </P>
            </V>
          ) : null}
        </V>
      </Modal>

      {/* Moji termini kod ove firme */}
      <Modal visible={showMine} transparent animationType="fade" onRequestClose={() => setShowMine(false)}>
        <V cls="flex-1 items-center justify-center bg-black/80 p-4">
          <V cls="w-full space-y-4 rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
            <P onPress={() => setShowMine(false)} cls="absolute right-4 top-4 z-10 p-1"><T cls="text-lg font-bold text-gray-400">✕</T></P>
            <T cls="text-xl font-black text-white">{t.myBookingsTitle}</T>
            <T cls="text-xs text-gray-400">{t.myBookingsText}</T>
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 12 }}>
              {activeMine.length === 0 ? (
                <T cls="p-4 text-center text-xs text-gray-500">{t.noBookings}</T>
              ) : activeMine.map((res) => {
                const [d, tm = ''] = String(res.reservation_date).split('T');
                return (
                  <V key={res.id} cls="space-y-2 rounded-2xl border border-white/10 bg-[#030712] p-4">
                    <V cls="flex flex-row items-start justify-between">
                      <V>
                        <T cls="text-xs font-bold text-white">{res.service_name}</T>
                        <T cls="text-[10px] font-bold text-blue-400">{String(res.price ?? '')}</T>
                      </V>
                      <V cls="rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-0.5"><T cls="text-[10px] font-bold text-amber-400">{statusText(res.status, lang)}</T></V>
                    </V>
                    <T cls="text-xs text-gray-300">{balkan(d)} {tm ? `${t.at} ${tm.slice(0, 5)}` : ''}</T>
                    <V cls="flex flex-row justify-end border-t border-white/5 pt-2">
                      <P onPress={() => setToCancel(res)} cls="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5"><T cls="text-[11px] font-bold text-red-400">{t.cancelBooking}</T></P>
                    </V>
                  </V>
                );
              })}
            </ScrollView>
          </V>
        </V>
      </Modal>

      {/* Potvrda otkazivanja */}
      <Modal visible={toCancel !== null} transparent animationType="fade" onRequestClose={() => setToCancel(null)}>
        <V cls="flex-1 items-center justify-center bg-black/80 p-4">
          <V cls="w-full space-y-5 rounded-3xl border border-white/10 bg-[#0b0f19] p-6">
            <V cls="h-12 w-12 items-center justify-center self-center rounded-full border border-red-500/20 bg-red-500/10"><Icon name="alert" size={24} color="#f87171" /></V>
            <V cls="space-y-1">
              <T cls="text-center text-lg font-bold text-white">{t.cancelTitle}</T>
              <T cls="text-center text-xs text-gray-400">{t.cancelText} <T cls="font-semibold text-white">{toCancel?.service_name}</T>?</T>
            </V>
            <V cls="flex flex-row gap-3 pt-2">
              <P onPress={() => setToCancel(null)} cls="flex-1 items-center rounded-xl border border-white/10 bg-[#030712] py-3"><T cls="text-xs font-bold text-gray-300">{t.keep}</T></P>
              <P onPress={confirmCancel} disabled={deleting} cls={`flex-1 items-center rounded-xl bg-red-600 py-3 ${deleting ? 'opacity-50' : ''}`}><T cls="text-xs font-bold text-white">{deleting ? t.deleting : t.yesCancel}</T></P>
            </V>
          </V>
        </V>
      </Modal>
    </View>
  );
}
