import type { SupabaseClient } from '@supabase/supabase-js';
import { accessUntilMs, bankReference, BANK_KEYS, needsPaymentReminders, reminderKind, REMINDER_RANK, type ReminderKind } from './billingAccess';
import { categoryOf } from './catalog';
import { JOBS_CATEGORIES, STAY_SLUG } from './panelMode';
import { PRICES, PLAN_NAMES, type PaidPlan, type BankInfo, type WelcomeMode, fmtDate, reminderText, welcomeText, isDaytime, escHtml as esc } from './billingPrices';

export { fmtDate, reminderText, isDaytime };

// Podaci za uplatu iz master panela (bank:*).
export async function loadBank(admin: SupabaseClient): Promise<BankInfo> {
  const { data } = await admin.from('billing_config').select('key, value').like('key', 'bank:%');
  const bank: BankInfo = {};
  for (const row of data || []) {
    const k = String(row.key).slice(5) as keyof BankInfo;
    if ((BANK_KEYS as readonly string[]).includes(k) && row.value) bank[k] = String(row.value);
  }
  return bank;
}

const welcomeMode = (category: unknown): WelcomeMode => {
  const slug = categoryOf(String(category || ''));
  return slug === STAY_SLUG ? 'smjestaj' : JOBS_CATEGORIES.includes(slug) ? 'upit' : 'termin';
};

// Dobrodošlica s uputstvom za uplatu, odmah poslije registracije. Ne baca grešku (registracija ne smije pasti zbog e-maila).
export async function sendWelcomeEmail(admin: SupabaseClient, businessId: string, firm: string, to: string) {
  try {
    const [bank, { data: row }] = await Promise.all([
      loadBank(admin),
      admin.from('businesses').select('slug, category').eq('id', businessId).maybeSingle(),
    ]);
    const share = row?.slug ? { link: `https://poslo.one/katalog/${row.slug}`, mode: welcomeMode(row.category) } : null;
    const text = welcomeText(firm, Date.now() + 30 * 86400000, { ...bank, reference: bankReference(businessId) }, share);
    await sendEmail(to, text.subject, text.html);
  } catch (e) {
    console.error('E-mail dobrodošlice nije poslan', businessId, e);
  }
}
import { notifyBusinessPush } from './pushSender';

// Podsjetnici vlasniku pred istek paketa (7, 3, 1 dan prije i na dan isteka), e-mailom i pushom.
// Svaki samo jednom po datumu isteka; čim plati, datum se pomjeri pa stari podsjetnici više ne važe.

const FROM_EMAIL = 'POSLO ONE <info@poslo.one>';
async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;
  const { Resend } = await import('resend');
  const result = await new Resend(apiKey).emails.send({ from: FROM_EMAIL, to, subject, html });
  return !result.error;
}

type Firm = { id: string; name: string | null; owner_email: string | null; created_at: string | null; plan_until: string | null; billing_provider: string | null; billing_status: string | null };

export async function processBillingReminders(admin: SupabaseClient, now = Date.now()) {
  if (!isDaytime(now)) return { sent: 0, skipped: 'noć' };
  const { data: firms, error } = await admin
    .from('businesses')
    .select('id, name, owner_email, created_at, plan_until, billing_provider, billing_status')
    .eq('status', 'active') // suspendovane i neodobrene firme ne dobijaju podsjetnike za plaćanje
    .or('billing_provider.is.null,billing_provider.neq.free');
  if (error) throw error;
  let sent = 0;
  const bank = await loadBank(admin);
  for (const f of (firms || []) as Firm[]) {
    if (!needsPaymentReminders(f)) continue;
    const until = accessUntilMs(f);
    const kind = reminderKind(until, now);
    if (!kind) continue;
    const untilIso = new Date(until).toISOString();
    const { data: done } = await admin.from('billing_reminders').select('kind').eq('business_id', f.id).eq('until_at', untilIso);
    if ((done || []).some((r: { kind: ReminderKind }) => REMINDER_RANK[r.kind] >= REMINDER_RANK[kind])) continue;
    // Prvo zauzmi (primarni ključ sprječava dupli e-mail ako se planer pokrene dvaput), pa pošalji.
    const { data: claimed } = await admin
      .from('billing_reminders')
      .upsert({ business_id: f.id, until_at: untilIso, kind }, { onConflict: 'business_id,until_at,kind', ignoreDuplicates: true })
      .select('kind');
    if (!claimed?.length) continue;
    // Firma koja još ništa nije platila dobija tekst o besplatnom periodu.
    const text = reminderText(kind, f.name || 'vašu firmu', until, !f.billing_provider || f.billing_provider === 'bank' && f.billing_status !== 'active', { ...bank, reference: bankReference(f.id) });
    try {
      await sendEmail(String(f.owner_email || ''), text.subject, text.html);
      await notifyBusinessPush(admin, f.id, { title: text.push.title, body: text.push.body, url: '/dashboard/paket', tag: `paket-${kind}` });
      sent++;
    } catch (e) {
      console.error('Podsjetnik za paket nije poslan', f.id, e);
    }
  }
  return { sent };
}

// Potvrda vlasniku nakon uspješne uplate (PayPal šalje i svoj račun).
export async function sendPaymentReceipt(admin: SupabaseClient, businessId: string, payment: { plan: string; period: string }, periodEnd: string) {
  const { data: biz } = await admin.from('businesses').select('name, owner_email').eq('id', businessId).maybeSingle();
  const plan = (payment.plan === 'pro' ? 'pro' : 'starter') as PaidPlan;
  const period = payment.period === 'year' ? 'year' : 'month';
  const until = Date.parse(periodEnd);
  const label = period === 'year' ? '12 mjeseci' : '1 mjesec';
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:600px;color:#1f2937">' +
    '<h2 style="color:#16a34a">Hvala, uplata je primljena</h2>' +
    `<p>Paket <b>${PLAN_NAMES[plan]}</b> za ${esc(biz?.name || 'vašu firmu')} je plaćen (${label}, ${PRICES[plan][period].km} KM).</p>` +
    (Number.isFinite(until) ? `<p>Paket vrijedi do <b>${fmtDate(until)}</b>. Prije isteka ćemo vas podsjetiti.</p>` : '') +
    '<p style="color:#6b7280;font-size:13px">Nema automatskog obnavljanja. Račun za uplatu stiže od PayPala.</p></div>';
  await sendEmail(String(biz?.owner_email || ''), 'Uplata primljena – POSLO ONE', html);
  await notifyBusinessPush(admin, businessId, {
    title: 'Uplata primljena',
    body: Number.isFinite(until) ? `Paket ${PLAN_NAMES[plan]} vrijedi do ${fmtDate(until)}.` : `Paket ${PLAN_NAMES[plan]} je aktivan.`,
    url: '/dashboard/paket',
    tag: 'paket-uplata',
  });
}
