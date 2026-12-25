// Ko mora izabrati paket prije korištenja panela.
// Firme registrovane prije uvođenja obaveznog plaćanja nastavljaju kao do sada,
// osim ako im je administrator postavio datum isteka (plan_until).
export const BILLING_REQUIRED_FROM = process.env.BILLING_REQUIRED_FROM?.trim() || '2026-11-23T00:00:00Z';

export const TRIAL_DAYS = 30;
const DAY = 86400000;

export type BillingRow = {
  created_at?: string | null;
  billing_status?: string | null;
  billing_provider?: string | null;
  plan_until?: string | null;
};

// Automatske pretplate koje se same obnavljaju (podsjetnik im ne treba).
const AUTO_PROVIDERS = ['paypal', 'dodo', 'lemonsqueezy'];
export const hasAutoRenewal = (row: BillingRow) =>
  row.billing_status === 'active' && AUTO_PROVIDERS.includes(String(row.billing_provider || ''));

export const isGrandfathered = (row: BillingRow) =>
  !row.plan_until && !!row.created_at && Date.parse(row.created_at) < Date.parse(BILLING_REQUIRED_FROM);

export const trialEndMs = (row: BillingRow) => (row.created_at ? Date.parse(row.created_at) + TRIAL_DAYS * DAY : 0);

// Do kada firma ima pristup: plaćeni/postavljeni datum, inače kraj besplatnih 30 dana.
// Infinity = bez isteka (trajno besplatno ili stara firma).
export function accessUntilMs(row: BillingRow) {
  if (row.billing_provider === 'free' || isGrandfathered(row)) return Infinity;
  const until = row.plan_until ? Date.parse(row.plan_until) : NaN;
  if (Number.isFinite(until)) return Math.max(until, trialEndMs(row));
  return trialEndMs(row);
}

// Od kada teče novi plaćeni period: kraj besplatnih 30 dana ili već plaćenog, da firma ne izgubi nijedan dan.
export function paymentStartMs(row: BillingRow, now = Date.now()) {
  const until = accessUntilMs(row);
  return Number.isFinite(until) ? Math.max(now, until) : now;
}

// Traje li sada besplatni period (nije plaćeno ni produženo preko njega).
export const inFreePeriod = (row: BillingRow) =>
  !hasAutoRenewal(row) && row.billing_provider !== 'free' && !isGrandfathered(row) && !['active', 'paid'].includes(String(row.billing_status || ''));

export function hasPaidAccess(row: BillingRow, now = Date.now()) {
  if (row.billing_provider === 'free') return true; // trajno besplatno (vlasnik platforme)
  if (hasAutoRenewal(row)) return true;
  if (row.billing_status === 'active' && row.billing_provider !== 'paypal_once') return true;
  if (row.billing_provider === 'bank') return true; // izabrao uplatnicu; potvrdu uplate radi administrator
  // Plaćeno unaprijed (jednokratno) ili otkazano: vrijedi do kraja plaćenog perioda.
  if ((row.billing_status === 'paid' || row.billing_status === 'cancelled') && row.plan_until && Date.parse(row.plan_until) > now) return true;
  return false;
}

// Panel se zaključava (ostaje samo stranica Paket) tek kad istekne i besplatni i plaćeni/postavljeni period.
export function requiresPaymentSetup(row: BillingRow, enabled: boolean, now = Date.now()) {
  if (!enabled) return false;
  if (row.billing_provider === 'free' || isGrandfathered(row)) return false;
  if (hasPaidAccess(row, now)) return false;
  return accessUntilMs(row) <= now;
}

// Pretplata istekla: panel se zaključava dok administrator ne produži plan_until (uplatnica).
// Trajno besplatne, stare firme (bez datuma) i automatske pretplate se ne zaključavaju.
export function planExpired(row: BillingRow, now = Date.now()) {
  if (row.billing_provider === 'free' || isGrandfathered(row) || hasAutoRenewal(row)) return false;
  return accessUntilMs(row) <= now;
}

// Podsjetnik pred istek: 7, 3 i 1 dan prije, i na dan isteka (do 3 dana poslije).
export type ReminderKind = 'd7' | 'd3' | 'd1' | 'd0';
export const REMINDER_RANK: Record<ReminderKind, number> = { d7: 1, d3: 2, d1: 3, d0: 4 };

export function reminderKind(untilMs: number, now = Date.now()): ReminderKind | null {
  if (!Number.isFinite(untilMs) || untilMs <= 0) return null;
  const left = untilMs - now;
  if (left <= 0) return -left < 3 * DAY ? 'd0' : null;
  if (left <= DAY) return 'd1';
  if (left <= 3 * DAY) return 'd3';
  if (left <= 7 * DAY) return 'd7';
  return null;
}

// Kome se šalju podsjetnici za plaćanje.
export const needsPaymentReminders = (row: BillingRow) =>
  row.billing_provider !== 'free' && !isGrandfathered(row) && !hasAutoRenewal(row);

// Poziv na broj za uplatnicu: kratak i jedinstven po firmi.
export const bankReference = (businessId: string) => `PO-${businessId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

export const BANK_KEYS = ['recipient', 'address', 'account', 'bank', 'iban', 'swift'] as const;
export type BankDetails = Partial<Record<(typeof BANK_KEYS)[number], string>>;
