import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { buildReservationPayload, statusKind } from '../../../utils/reservationFlow';
import { cancelNoticeMinutes, customerCancelDecision } from '../../../utils/reservationRules';
import { FLEX_TAG, isNonrefPrice, normalizeRates } from '../../../utils/stayRates';
import { notifyBusinessPush } from '../../../utils/pushSender';
import { notifyEmployee } from '../../../utils/employeeNotify';
import { retryFetch } from '../../../utils/supabaseRetryFetch';
import { notifyWaitlist } from '../../../utils/waitlistNotify';
import { escapeHtml } from '../../../utils/marketingEmail';

// Posiljalac mora biti na domeni koja je verifikovana u Resendu
const FROM_EMAIL = 'POSLO ONE <info@poslo.one>';

function formatToBalkanDate(dateStr: string) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return parts[2] + '.' + parts[1] + '.' + parts[0] + '.';
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const id = body.id;

        if (!id) {
            return NextResponse.json({ success: false, error: "ID rezervacije je obavezan." }, { status: 400 });
        }

        let reservation: any = null;
        // true = uposlenik je dobio obavijest o svom terminu; tada vlasniku ne ide ni obavijest ni e-mail.
        let employeeTold = false;

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (supabaseUrl && serviceRoleKey) {
            const supabase = createClient(supabaseUrl, serviceRoleKey, { global: { fetch: retryFetch } });

            // Otkazivanje smije samo prijavljeni klijent koji je napravio rezervaciju.
            const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
            const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
            if (!token || !anonKey) {
                return NextResponse.json({ success: false, error: "Prijavite se za otkazivanje termina." }, { status: 401 });
            }
            const authClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
            const authResult = await authClient.auth.getUser(token);
            if (authResult.error || !authResult.data.user) {
                return NextResponse.json({ success: false, error: "Sesija nije važeća. Prijavite se ponovo." }, { status: 401 });
            }

            const selectResult = await supabase.from('reservations').select('*').eq('id', id).eq('user_id', authResult.data.user.id).maybeSingle();
            const data = selectResult.data;

            if (data) {
                // Samo aktivne rezervacije se mogu otkazati; završeno/otkazano/isteklo se ne dira (prihod i historija ostaju).
                const kind = statusKind(data.status);
                if (kind === 'cancelled' || kind === 'expired') {
                    return NextResponse.json({ success: false, error: 'Termin je već otkazan ili istekao.' }, { status: 409 });
                }
                if (kind === 'completed') {
                    return NextResponse.json({ success: false, error: 'Završen termin se ne može otkazati.' }, { status: 409 });
                }
                // Pravilo: najkasnije X sati prije početka (vrijeme se tumači u zoni Europe/Sarajevo).
                // Rok bira firma (Moj panel → Postavke); ako kolona još ne postoji ili je prazna, vrijede 2 sata.
                let noticeHours: unknown = null;
                if (data.business_id) {
                    const { data: rule } = await supabase.from('businesses').select('cancel_notice_hours').eq('id', data.business_id).maybeSingle();
                    noticeHours = (rule as { cancel_notice_hours?: unknown } | null)?.cancel_notice_hours ?? null;
                }
                // Smještaj s cijenom "bez otkazivanja" klijent ne može sam otkazati (dogovor s firmom).
                if (isNonrefPrice(data.price)) {
                    return NextResponse.json({ success: false, error: 'Ova rezervacija je bila povoljnija, bez mogućnosti otkazivanja. Za promjene kontaktirajte firmu.', code: 'non-refundable' }, { status: 409 });
                }
                let noticeMin = cancelNoticeMinutes(noticeHours);
                // Fleksibilna cijena smještaja: besplatno otkazivanje do X dana prije prijave (iz cijena usluge).
                if (String(data.price || '').toLowerCase().includes(FLEX_TAG) && data.business_id && data.service_name) {
                    const svc = await supabase.from('services').select('details').eq('business_id', data.business_id).eq('name', data.service_name).limit(1).maybeSingle();
                    const flexDays = normalizeRates(svc.error ? null : (svc.data?.details as Record<string, unknown> | null)?.rates).flexDays;
                    if (flexDays) noticeMin = Math.max(noticeMin, flexDays * 1440);
                }
                const decision = customerCancelDecision(data.reservation_date, Date.now(), noticeMin);
                if (!decision.ok) {
                    return NextResponse.json({ success: false, error: decision.message, code: decision.code }, { status: 409 });
                }

                let businessName = 'POSLO ONE';
                let ownerEmail = '';
                let telegramChatId = null;

                if (data.business_id) {
                    const businessResult = await supabase
                        .from('businesses')
                        .select('name, owner_email, telegram_chat_id')
                        .eq('id', data.business_id)
                        .maybeSingle();

                    if (businessResult.data) {
                        businessName = businessResult.data.name;
                        ownerEmail = businessResult.data.owner_email || '';
                        telegramChatId = businessResult.data.telegram_chat_id;
                    }
                }

                const dateSplit = data.reservation_date ? data.reservation_date.split('T') : ['', ''];
                reservation = {
                    partnerName: businessName,
                    ownerEmail: ownerEmail,
                    employeeId: data.employee_id,
                    telegramChatId: telegramChatId,
                    packageName: data.service_name,
                    price: data.price,
                    date: dateSplit[0] || '',
                    time: dateSplit[1] ? dateSplit[1].slice(0, 5) : '',
                    clientName: data.customer_name,
                    clientPhone: data.customer_phone,
                    clientEmail: data.customer_email || ''
                };
                // Termin se NE briše nego dobija status 'Otkazano': slobodan je za druge (otkazani se ne računaju u preklapanje),
                // a firma zadržava historiju. Atomarno: mijenja se samo ako je još u statusu koji smo pročitali.
                let cancelQuery = supabase.from('reservations').update({ status: 'Otkazano' }).eq('id', id).eq('user_id', authResult.data.user.id);
                cancelQuery = data.status === null ? cancelQuery.is('status', null) : cancelQuery.eq('status', data.status);
                const cancelResult = await cancelQuery.select('id').maybeSingle();
                if (cancelResult.error) throw cancelResult.error;
                if (!cancelResult.data) {
                    return NextResponse.json({ success: false, error: 'Termin je u međuvremenu promijenjen. Osvježite prikaz.' }, { status: 409 });
                }
                // Oslobođen termin: javi onima na listi čekanja (ne i klijentu koji je otkazao).
                await notifyWaitlist(supabase, data.business_id, { reservation_date: data.reservation_date, duration_minutes: data.duration_minutes, service_name: data.service_name, user_id: data.user_id, employee_id: data.employee_id });
                if (data.business_id) {
                    employeeTold = await notifyEmployee(supabase, data.business_id, 'cancelled', data);
                    if (!employeeTold) await notifyBusinessPush(supabase, data.business_id, buildReservationPayload({
                        reservationId: String(data.id),
                        kind: 'cancelled-reservation',
                        service: data.service_name,
                        when: data.reservation_date ? String(data.reservation_date).replace('T', ' ').slice(0, 16) : '',
                        date: data.reservation_date ? String(data.reservation_date) : '',
                        name: data.customer_name || '',
                    }));
                }
            }
        }

        if (!reservation) {
            return NextResponse.json({ success: false, error: "Rezervacija nije pronađena." }, { status: 404 });
        }

        const displayDate = formatToBalkanDate(reservation.date) || reservation.date;

        // Telegram je samo za administratora (nove firme i kontakt forma), ne za rezervacije.

        // ---------- EMAIL (Resend) ----------
        try {
            const resendApiKey = process.env.RESEND_API_KEY;

            if (!resendApiKey) {
                console.error("RESEND_API_KEY nije postavljen u okruzenju!");
            } else {
                const resend = new Resend(resendApiKey);
                const h = (v: unknown) => escapeHtml(String(v ?? ''));
                const priceText = reservation.price ? ' (' + h(reservation.price) + ')' : '';

                const ownerHtml =
                    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;">' +
                    '<tr><td style="padding:20px 0;">' +
                    '<h2 style="color:#dc2626;margin:0 0 10px 0;font-size:20px;">Rezervacija je otkazana</h2>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;">Klijent je otkazao termin.</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Firma:</b> ' + h(reservation.partnerName) + '</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Usluga:</b> ' + h(reservation.packageName) + priceText + '</p>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;"><b>Otkazani termin:</b> ' + h(displayDate) + (reservation.time ? ' u ' + h(reservation.time) : '') + '</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Ime klijenta:</b> ' + h(reservation.clientName) + '</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Telefon:</b> ' + h(reservation.clientPhone) + '</p>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;"><b>E-mail:</b> ' + h(reservation.clientEmail || 'Nije naveden') + '</p>' +
                    '<p style="font-size:13px;color:#6b7280;margin:0;">' + h(reservation.partnerName) + ' &amp; POSLO ONE</p>' +
                    '</td></tr></table>';

                const clientHtml =
                    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;">' +
                    '<tr><td style="padding:20px 0;">' +
                    '<h2 style="color:#dc2626;margin:0 0 10px 0;font-size:20px;">Termin je otkazan</h2>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;">Pozdrav ' + h(reservation.clientName) + ', vaš termin je uspješno otkazan.</p>' +
                    '<p style="font-size:14px;margin:0 0 4px 0;"><b>Usluga:</b> ' + h(reservation.partnerName) + ' - ' + h(reservation.packageName) + priceText + '</p>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;"><b>Otkazani termin:</b> ' + h(displayDate) + (reservation.time ? ' u ' + h(reservation.time) : '') + '</p>' +
                    '<p style="font-size:14px;margin:0 0 16px 0;">Novi termin možete zakazati bilo kada u aplikaciji POSLO ONE.</p>' +
                    '<p style="font-size:13px;color:#6b7280;margin:0;">S poštovanjem,<br>' + h(reservation.partnerName) + ' &amp; POSLO ONE</p>' +
                    '</td></tr></table>';

                // Mail vlasniku
                if (employeeTold) {
                    // Uposlenikov termin: vlasnik ga vidi u kalendaru.
                } else if (reservation.ownerEmail) {
                if (reservation.employeeId) await new Promise((resolve) => setTimeout(resolve, 600)); // uposleniku je upravo otišao e-mail
                const ownerResult = await resend.emails.send({
                    from: FROM_EMAIL,
                    to: reservation.ownerEmail,
                    subject: 'OTKAZAN TERMIN: ' + reservation.partnerName + ' - ' + displayDate + ' u ' + reservation.time,
                    html: ownerHtml
                });

                if (ownerResult.error) {
                    console.error("Resend greska (vlasnik):", JSON.stringify(ownerResult.error));
                } else {
                    console.log("Mail vlasniku poslan:", ownerResult.data?.id);
                }
                } else {
                    console.error("Firma nema owner_email; obavijest vlasniku nije poslana.");
                }

                // Mail klijentu (samo ako je upisao email)
                if (reservation.clientEmail) {
                    // mali razmak zbog Resend rate limita (2 zahtjeva u sekundi)
                    await new Promise((resolve) => setTimeout(resolve, 600));

                    const clientResult = await resend.emails.send({
                        from: FROM_EMAIL,
                        to: reservation.clientEmail,
                        ...(reservation.ownerEmail ? { replyTo: reservation.ownerEmail } : {}),
                        subject: 'Otkazan termin - ' + reservation.partnerName,
                        html: clientHtml
                    });

                    if (clientResult.error) {
                        console.error("Resend greska (klijent):", JSON.stringify(clientResult.error));
                    } else {
                        console.log("Mail klijentu poslan:", clientResult.data?.id);
                    }
                }
            }
        } catch (emailErr) {
            console.error("E-mail za otkazivanje nije poslan:", emailErr);
        }

        return NextResponse.json({ success: true, message: "Rezervacija je uspješno otkazana i obavijesti su poslane." });
    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}