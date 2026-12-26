import type { SupabaseClient } from '@supabase/supabase-js';
import { statusKind } from './reservationFlow';
import { allRows } from './allRows';
import { reservationStartMs } from './reservationRules';
import { escapeHtml, safeHttpUrl } from './growthEmails';
import { sendNativeToUsers, type NativePayload } from './fcm';

// Molba za recenziju: jednom po rezervaciji, kad termin prođe ili ga vlasnik označi kao završen.
// Klijent s nalogom dobije obavijest na mobitel i e-mail s linkom na recenziju na POSLO ONE
// (i na Google, ako firma ima upisan Google link). Ko je firmu već ocijenio, ne dobija ništa.

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://poslo.one').replace(/\/$/, '');
const FROM_ADDRESS = 'info@poslo.one';
export const REVIEW_PROMPT_WINDOW_MS = 24 * 3600000; // stariji termini (npr. prije uključivanja) se preskaču
const DEFAULT_MINUTES = 60;

export type PromptRow = {
  id?: unknown;
  business_id?: unknown;
  user_id?: unknown;
  status?: unknown;
  reservation_date?: unknown;
  duration_minutes?: unknown;
  review_requested_at?: unknown;
  customer_name?: unknown;
  customer_email?: unknown;
  service_name?: unknown;
};

/** Kraj termina (početak + trajanje) u ms, ili null ako datum nije ispravan. */
export function reservationEndMs(row: PromptRow): number | null {
  const start = reservationStartMs(row.reservation_date);
  if (start === null) return null;
  const minutes = Number(row.duration_minutes);
  return start + (Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_MINUTES) * 60000;
}

/** Rezervacije kojima treba poslati molbu: potvrđene ili završene, termin je prošao u zadnjih 24 h, molba još nije poslana. */
export function selectReviewPrompts<T extends PromptRow>(rows: T[], nowMs: number): T[] {
  return rows.filter((row) => {
    if (row.review_requested_at) return false;
    const kind = statusKind(row.status);
    if (kind !== 'confirmed' && kind !== 'completed') return false;
    const end = reservationEndMs(row);
    return end !== null && end <= nowMs && end > nowMs - REVIEW_PROMPT_WINDOW_MS;
  });
}

export function reviewPageUrl(slug: string) {
  return `${SITE_URL}/katalog/${encodeURIComponent(slug)}?recenzija=1#recenzije`;
}

function button(text: string, url: string, primary: boolean) {
  const style = primary
    ? 'background:#2563eb;color:#ffffff;'
    : 'background:#ffffff;color:#2563eb;border:1px solid #2563eb;';
  return `<a href="${escapeHtml(url)}" style="display:inline-block;${style}text-decoration:none;font-weight:bold;font-size:14px;padding:12px 22px;border-radius:10px;margin:0 8px 8px 0;">${text}</a>`;
}

export function buildReviewPromptEmail(partnerName: string, row: PromptRow, posloUrl: string, googleUrl: string) {
  const name = escapeHtml(row.customer_name || '');
  const service = escapeHtml(row.service_name || 'usluga');
  const partner = escapeHtml(partnerName);
  const buttons =
    (posloUrl ? button('Ostavi recenziju', posloUrl, true) : '') +
    (googleUrl ? button(posloUrl ? 'Recenzija na Googleu' : 'Ostavi recenziju', googleUrl, !posloUrl) : '');
  const html =
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;">' +
    '<tr><td style="padding:20px 0;">' +
    '<h2 style="color:#111827;margin:0 0 12px 0;font-size:20px;">Kako je bilo?</h2>' +
    `<p style="font-size:14px;margin:0 0 12px 0;">Pozdrav${name ? ' ' + name : ''},</p>` +
    `<p style="font-size:14px;margin:0 0 12px 0;">Hvala što ste bili kod nas (${service}). Bili bismo jako zahvalni na kratkoj recenziji. Treba manje od minute, a nama puno znači.</p>` +
    `<p style="margin:22px 0 14px 0;">${buttons}</p>` +
    `<p style="font-size:13px;color:#6b7280;margin:0;">S poštovanjem,<br>${partner}</p>` +
    '</td></tr></table>';
  return { subject: `Kako je bilo? - ${partnerName}`, html };
}

async function sendEmail(to: string, partnerName: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to.includes('@')) return false;
  const { Resend } = await import('resend');
  const result = await new Resend(apiKey).emails.send({
    from: `${partnerName.replace(/[<>"]/g, '')} <${FROM_ADDRESS}>`,
    to,
    subject,
    html,
  });
  if (result.error) {
    console.error('Resend greska:', JSON.stringify(result.error));
    return false;
  }
  return true;
}

export type PromptDeps = {
  push: (admin: SupabaseClient, userIds: string[], payload: NativePayload) => Promise<{ sent: number; failed: number }>;
  email: (to: string, partnerName: string, subject: string, html: string) => Promise<boolean>;
};
const DEFAULT_DEPS: PromptDeps = { push: sendNativeToUsers as PromptDeps['push'], email: sendEmail };

export type PromptResult = 'sent' | 'skipped' | 'already' | 'failed';

/** Jedna molba za jednu rezervaciju. Nikad ne baca grešku. */
export async function sendReviewPrompt(admin: SupabaseClient, row: PromptRow, deps: PromptDeps = DEFAULT_DEPS): Promise<PromptResult> {
  try {
    if (typeof row.id !== 'string' || typeof row.business_id !== 'string') return 'skipped';
    const userId = typeof row.user_id === 'string' ? row.user_id : '';
    const { data: business } = await admin
      .from('businesses')
      .select('name, slug, google_review_url')
      .eq('id', row.business_id)
      .maybeSingle();
    if (!business) return 'skipped';

    // Oznaka prije slanja i samo ako još nije postavljena: nema duplih poruka (cron i "Završi" mogu stići zajedno).
    const { data: claimed } = await admin
      .from('reservations')
      .update({ review_requested_at: new Date().toISOString() })
      .eq('id', row.id)
      .is('review_requested_at', null)
      .select('id')
      .maybeSingle();
    if (!claimed) return 'already';

    // Ko je ovu firmu već ocijenio, ne dobija molbu (recenzija je jedna po firmi i ne mijenja se).
    if (userId) {
      const { data: own } = await admin
        .from('business_reviews')
        .select('id')
        .eq('business_id', row.business_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (own) return 'skipped';
    }

    const partner = String(business.name || 'POSLO ONE');
    const slug = typeof business.slug === 'string' ? business.slug : '';
    // Recenziju na POSLO ONE može ostaviti samo klijent s nalogom (termin vezan za user_id).
    const posloUrl = userId && slug ? reviewPageUrl(slug) : '';
    const googleUrl = safeHttpUrl(business.google_review_url);

    let attempted = false;
    let delivered = false;
    if (userId && posloUrl) {
      const r = await deps.push(admin, [userId], {
        title: 'Kako je bilo?',
        body: `Ostavite recenziju za ${partner}. Treba manje od minute.`,
        url: posloUrl,
      }).catch(() => ({ sent: 0, failed: 1 }));
      if (r.sent + r.failed > 0) attempted = true; // bez uređaja nema ni pokušaja
      if (r.sent > 0) delivered = true;
    }
    const to = typeof row.customer_email === 'string' ? row.customer_email.trim() : '';
    if (to.includes('@') && (posloUrl || googleUrl)) {
      attempted = true;
      const { subject, html } = buildReviewPromptEmail(partner, row, posloUrl, googleUrl);
      if (await deps.email(to, partner, subject, html).catch(() => false)) delivered = true;
    }
    if (!attempted) return 'skipped'; // nema kome ni čime poslati; oznaka ostaje
    if (!delivered) {
      await admin.from('reservations').update({ review_requested_at: null }).eq('id', row.id);
      return 'failed';
    }
    return 'sent';
  } catch (e) {
    console.error('Molba za recenziju nije poslana:', e);
    return 'failed';
  }
}

/** Cron: molbe za termine koji su prošli u zadnja 24 h. Najviše `limit` po pozivu. */
export async function processReviewPrompts(admin: SupabaseClient, nowMs = Date.now(), limit = 20, deps: PromptDeps = DEFAULT_DEPS) {
  // Duži boravci (apartmani) mogu početi i ranije; 60 dana unazad je dovoljno.
  const since = new Date(nowMs - 60 * 86400000).toISOString().slice(0, 10);
  const until = new Date(nowMs + 86400000).toISOString().slice(0, 10) + 'T23:59:59'; // budući termini se ne čitaju
  const rows = await allRows<PromptRow>((from, to) => admin
    .from('reservations')
    .select('id, business_id, user_id, status, reservation_date, duration_minutes, review_requested_at, customer_name, customer_email, service_name')
    .is('review_requested_at', null)
    .gte('reservation_date', since)
    .lte('reservation_date', until)
    .order('id', { ascending: true })
    .range(from, to));
  let sent = 0;
  let failed = 0;
  for (const row of selectReviewPrompts(rows, nowMs).slice(0, limit)) {
    const r = await sendReviewPrompt(admin, row, deps);
    if (r === 'sent') sent += 1;
    if (r === 'failed') failed += 1;
  }
  return { reviewPromptSent: sent, reviewPromptFailed: failed };
}
