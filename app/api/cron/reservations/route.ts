import { escapeHtml } from '../../../../utils/marketingEmail';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeCron, withCronLock } from '../../../../utils/cronAuth';
import { createClient } from '@supabase/supabase-js';
import { runReservationLifecycle, dayWord, cancelLine } from '../../../../utils/reservationRules';
import { loadCancelNotice } from '../../../../utils/cancelNotice';
import { processMorning } from '../../../../utils/morning';
import { processRebookReminders } from '../../../../utils/growthEmails';
import { processReviewPrompts } from '../../../../utils/reviewPrompt';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';
import { sendNativeToUsers } from '../../../../utils/fcm';
import { notifyWaitlist } from '../../../../utils/waitlistNotify';
import { pushWhen, sarajevoToday } from '../../../../utils/reservationFlow';

export const dynamic = 'force-dynamic';

const FROM_EMAIL = 'POSLO ONE <info@poslo.one>';

function formatDate(value: string) {
  const [date, time] = value.split('T');
  const p = (date || '').split('-');
  return (p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] + '.' : date) + (time ? ' u ' + time.slice(0, 5) : '');
}

// Pozivaju ga planer u bazi (pg_cron, svake minute) i GitHub (rezerva): ističe zahtjeve i šalje podsjetnike 24 h prije termina.
export async function GET(request: NextRequest) {

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Nedostaje serverska Supabase konfiguracija.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const auth = await authorizeCron(request, admin, '/api/cron/reservations');
  if (auth === 'missing') return NextResponse.json({ error: 'Cron nije konfigurisan.' }, { status: 503 });
  if (auth === 'denied') return NextResponse.json({ error: 'Nedozvoljeno.' }, { status: 401 });
  // Isti posao ne radi dvaput u isto vrijeme (GitHub i planer u bazi mogu stići zajedno).
  const run = await withCronLock(admin, 'reservations', 120, async () => {

    try {
      // Jutarnji pregled ide prvi (mora stići tačno 30 min prije posla); greška ovdje ne ruši ostatak.
      const morning = await processMorning(admin).catch((e) => { console.error('Jutarnji pregled nije obrađen:', e); return { morningError: true }; });
      const businessNames = new Map<string, string>();
      const summary = await runReservationLifecycle(admin, Date.now(), async (row, notice) => {
        const cancelText = cancelLine(row.reservation_date, notice, Date.now(), pushWhen);
        const apiKey = process.env.RESEND_API_KEY;
        const to = typeof row.customer_email === 'string' ? row.customer_email : '';
        let name = row.business_id ? businessNames.get(row.business_id) : undefined;
        if (!name && row.business_id) {
          const { data } = await admin.from('businesses').select('name').eq('id', row.business_id).maybeSingle();
          name = data?.name || '';
          businessNames.set(row.business_id, name || '');
        }
        const uid = typeof (row as { user_id?: unknown }).user_id === 'string' ? String((row as { user_id?: unknown }).user_id) : '';
        let nativeSent = 0;
        if (uid) {
          nativeSent = (await sendNativeToUsers(admin, [uid], {
            title: 'Podsjetnik: termin ' + (dayWord(row.reservation_date, Date.now()) || formatDate(String(row.reservation_date || '')).split(' u ')[0]),
            body: String(row.service_name || 'Termin') + (name ? ' kod ' + name : '') + ', ' + formatDate(String(row.reservation_date || '')) + '. ' + cancelText,
            url: 'https://poslo.one/termini',
          })).sent;
        }
        if (!apiKey || !to) return nativeSent > 0;
        const { Resend } = await import('resend');

        const resend = new Resend(apiKey);
        const when = formatDate(String(row.reservation_date || ''));
        const result = await resend.emails.send({
          from: FROM_EMAIL,
          to,
          subject: 'Podsjetnik na termin - ' + (name || 'POSLO ONE'),
          html:
            '<div style="font-family:Arial,sans-serif;max-width:600px;color:#1f2937">' +
            '<h2 style="color:#2563eb">Podsjetnik na termin</h2>' +
            '<p>Pozdrav' + (row.customer_name ? ' ' + escapeHtml(String(row.customer_name)) : '') + ', podsjećamo vas da imate termin kod <b>' + escapeHtml(name || 'firme') + '</b>.</p>' +
            '<p><b>Usluga:</b> ' + escapeHtml(String(row.service_name || '')) + '<br><b>Termin:</b> ' + when + '</p>' +
            '<p>' + escapeHtml(cancelText) + (cancelText.includes('otkažite') ? ' Otkazujete u aplikaciji POSLO ONE (Termini).' : '') + '</p></div>',
        });
        return !result.error || nativeSent > 0;
      }, async (row, notice) => {
        const uid = String((row as { user_id?: unknown }).user_id || '');
        let name = row.business_id ? businessNames.get(row.business_id) : undefined;
        if (name === undefined && row.business_id) {
          const { data } = await admin.from('businesses').select('name').eq('id', row.business_id).maybeSingle();
          name = data?.name || '';
          businessNames.set(row.business_id, name || '');
        }
        const time = String(row.reservation_date || '').split('T')[1]?.slice(0, 5) || '';
        const word = dayWord(row.reservation_date, Date.now());
        const result = await sendNativeToUsers(admin, [uid], {
          title: word ? 'Termin ' + word + ' u ' + time : 'Termin: ' + pushWhen(row.reservation_date),
          body: String(row.service_name || 'Termin') + (name ? ' kod ' + name : '') + '. ' + cancelLine(row.reservation_date, notice, Date.now(), pushWhen),
          url: 'https://poslo.one/termini',
        });
        return result.sent > 0 ? true : result.failed ? false : null;
      }, (row) => notifyWaitlist(admin, row.business_id, { reservation_date: row.reservation_date, duration_minutes: row.duration_minutes, service_name: row.service_name, user_id: (row as { user_id?: unknown }).user_id, employee_id: (row as { employee_id?: unknown }).employee_id }), (rows) => loadCancelNotice(admin, rows));
      // Stari upisi na listi čekanja (prošli datumi) se brišu; greška ne ruši cron.
      try {
        await admin.from('waitlist_entries').delete().lt('date_to', sarajevoToday());
      } catch (e) {
        console.error('Lista čekanja nije očišćena:', e);
      }
      // Poziv na ponovni termin: greška ovdje ne ruši ostatak crona.
      let rebook: { rebookSent: number } | { rebookError: true } = { rebookSent: 0 };
      try {
        rebook = await processRebookReminders(admin);
      } catch (e) {
        console.error('Poziv na ponovni termin nije obrađen:', e);
        rebook = { rebookError: true };
      }
      // Molba za recenziju kad termin prođe: greška ovdje ne ruši ostatak crona.
      let reviews: { reviewPromptSent: number; reviewPromptFailed: number } | { reviewPromptError: true } = { reviewPromptSent: 0, reviewPromptFailed: 0 };
      try {
        reviews = await processReviewPrompts(admin);
      } catch (e) {
        console.error('Molbe za recenziju nisu obrađene:', e);
        reviews = { reviewPromptError: true };
      }
      // Kontakt klijenata: ponovo uskladi rezervacije korisnika kod kojih automatsko usklađivanje nije uspjelo.
      let contactResync: number | null = null;
      try {
        const { data, error } = await admin.rpc('poslo_retry_contact_sync');
        if (error) throw error;
        contactResync = typeof data === 'number' ? data : null;
      } catch (e) {
        console.error('Ponovno usklađivanje kontakta nije uspjelo:', e);
      }
      return NextResponse.json({ success: true, ...morning, ...summary, ...rebook, ...reviews, contactResync });
    } catch (error) {
      console.error('Cron rezervacija nije uspio:', error);
      return NextResponse.json({ error: 'Obrada nije uspjela.' }, { status: 500 });
    }
  }, (res) => res.status < 400);
  return run.skipped ? NextResponse.json({ ok: true, skipped: 'posao već radi' }) : run.result;
}
