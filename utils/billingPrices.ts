// Cijene paketa. PayPal ne podržava KM, pa se naplaćuje u EUR (fiksni kurs 1 EUR = 1,95583 KM).
// Godišnje: 11 mjeseci (prvi mjesec je ionako besplatan) uz 10% popusta.

export type PaidPlan = 'starter' | 'pro';
export type BillingPeriod = 'month' | 'year';

export const PRICES: Record<PaidPlan, Record<BillingPeriod, { km: number; eur: string }>> = {
  starter: { month: { km: 15, eur: '7.90' }, year: { km: 149, eur: '76.20' } },
  pro: { month: { km: 50, eur: '25.90' }, year: { km: 495, eur: '253.10' } },
};

export const PLAN_NAMES: Record<PaidPlan, string> = { starter: 'Starter', pro: 'Pro' };

export const parsePlan = (v: unknown): PaidPlan | null => (v === 'starter' || v === 'pro' ? v : null);
export const parsePeriod = (v: unknown): BillingPeriod | null => (v === 'month' || v === 'year' ? v : null);

// Puna cijena 11 mjeseci, za prikaz "umjesto".
export const yearFullKm = (plan: PaidPlan) => PRICES[plan].month.km * 11;

// Kraj plaćenog perioda: isti dan u mjesecu, 1 ili 12 mjeseci kasnije (31.1. + 1 mj = 28/29.2.).
export function addPeriod(startMs: number, period: BillingPeriod) {
  const d = new Date(startMs);
  const months = period === 'year' ? 12 : 1;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

// Tekstovi podsjetnika pred istek paketa (bez importa, da se mogu testirati).
const MONTHS = ['januara', 'februara', 'marta', 'aprila', 'maja', 'juna', 'jula', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];

// Datum po bosanskom vremenu (UTC+1), bez oslanjanja na lokalizaciju servera.
export function fmtDate(ms: number) {
  const d = new Date(ms + 3600_000);
  return `${d.getUTCDate()}. ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

export type ReminderKind = 'd7' | 'd3' | 'd1' | 'd0';
const PAKET_URL = 'https://poslo.one/dashboard/paket';

export function reminderText(kind: ReminderKind, firm: string, untilMs: number, trial: boolean) {
  const date = fmtDate(untilMs);
  const map: Record<ReminderKind, { subject: string; title: string; lead: string }> = {
    d7: { subject: `${trial ? 'Besplatni period ističe' : 'Paket ističe'} za 7 dana`, title: `Još 7 dana`, lead: `${trial ? 'Besplatni period' : 'Paket'} za ${firm} ističe ${date}` },
    d3: { subject: `${trial ? 'Besplatni period ističe' : 'Paket ističe'} za 3 dana`, title: `Još 3 dana`, lead: `${trial ? 'Besplatni period' : 'Paket'} za ${firm} ističe ${date}` },
    d1: { subject: `${trial ? 'Besplatni period ističe' : 'Paket ističe'} za manje od 24 sata`, title: 'Ističe za manje od 24 sata', lead: `${trial ? 'Besplatni period' : 'Paket'} za ${firm} ističe ${date}` },
    d0: { subject: `${trial ? 'Besplatni period je istekao' : 'Paket je istekao'}`, title: `${trial ? 'Besplatni period je istekao' : 'Paket je istekao'}`, lead: `${trial ? 'Besplatni period' : 'Paket'} za ${firm} je istekao ${date}. Vaši podaci su sačuvani` },
  };
  const t = map[kind];
  const ask = kind === 'd0'
    ? 'Uplatite paket i sve nastavlja raditi kao do sada.'
    : 'Uplatite paket na vrijeme da link za zakazivanje, rezervacije i obavijesti rade bez prekida.';
  const prices = `Starter ${PRICES.starter.month.km} KM mjesečno ili ${PRICES.starter.year.km} KM godišnje, Pro ${PRICES.pro.month.km} KM mjesečno ili ${PRICES.pro.year.km} KM godišnje.`;
  return {
    subject: t.subject,
    push: { title: t.title, body: `${t.lead}. ${kind === 'd0' ? 'Uplatite da nastavite.' : 'Produžite paket na vrijeme.'}` },
    html:
      '<div style="font-family:Arial,sans-serif;max-width:600px;color:#1f2937">' +
      `<h2 style="color:#2563eb">${escHtml(t.title)}</h2>` +
      `<p>${escHtml(t.lead)}.</p>` +
      `<p>${escHtml(ask)}</p>` +
      `<p style="color:#4b5563">${escHtml(prices)}</p>` +
      '<p><b>Plaćanje karticom (Visa, Mastercard) – PayPal nalog nije potreban.</b> Može i PayPalom ili uplatnicom.</p>' +
      `<p><a href="${PAKET_URL}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Uplati paket</a></p>` +
      '<p style="color:#6b7280;font-size:13px">Pitanja? Odgovorite na ovaj e-mail ili pišite na info@poslo.one.</p></div>',
  };
}

// Šalje se samo danju (9–20 h po bosanskom vremenu), ne u ponoć.
export const isDaytime = (now: number) => {
  const h = new Date(now + 3600_000).getUTCHours();
  return h >= 9 && h < 20;
};

