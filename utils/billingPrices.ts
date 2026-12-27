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

// Podaci za uplatu iz master panela (billing_config bank:*) i poziv na broj firme.
export type BankInfo = { recipient?: string; address?: string; account?: string; bank?: string; iban?: string; swift?: string; reference?: string };

const box = (inner: string) => `<div style="font-family:Arial,sans-serif;max-width:600px;color:#1f2937;font-size:15px;line-height:1.5">${inner}<p style="color:#6b7280;font-size:13px;margin-top:20px">Pitanja? Odgovorite na ovaj e-mail ili nazovite 060 30 50 153.</p></div>`;

const plansHtml = () =>
  '<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:separate;border-spacing:8px 0;margin:12px 0"><tr>' +
  (['starter', 'pro'] as const).map((p) =>
    `<td style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;vertical-align:top"><b>${p === 'pro' ? 'Pro' : 'Starter'}</b><br>${PRICES[p].month.km} KM mjesečno<br><span style="color:#6b7280;font-size:13px">ili ${PRICES[p].year.km} KM godišnje</span></td>`).join('') +
  '</tr></table>';

function bankHtml(bank: BankInfo | null | undefined, amount: string) {
  if (!bank || !bank.recipient || !(bank.account || bank.iban)) return '<p>Za uplatu nas kontaktirajte i poslat ćemo vam podatke.</p>';
  const rows: [string, string | undefined][] = [
    ['Primalac', bank.recipient],
    ['Adresa', bank.address],
    ['Račun', bank.account],
    ['Banka', bank.bank],
    ['IBAN', bank.iban],
    ['SWIFT', bank.swift],
    ['Iznos', amount],
    ['Svrha', 'POSLO ONE paket'],
    ['Poziv na broj', bank.reference],
  ];
  return (
    '<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;background:#f1f5f9;border-radius:10px;padding:10px;margin:12px 0;font-size:14px">' +
    rows.filter(([, v]) => v).map(([k, v]) => `<tr><td style="color:#64748b;padding:3px 8px">${k}</td><td style="padding:3px 8px;text-align:right"><b>${escHtml(String(v))}</b></td></tr>`).join('') +
    '</table>'
  );
}

const AMOUNT = `${PRICES.starter.month.km} KM (Starter) ili ${PRICES.pro.month.km} KM (Pro)`;
const AFTER_PAY = 'Uplatite iz aplikacije svoje banke ili u poslovnici. Kad uplata stigne, aktiviramo paket i javimo vam.';

export function reminderText(kind: ReminderKind, firm: string, untilMs: number, trial: boolean, bank?: BankInfo | null) {
  const date = fmtDate(untilMs);
  const what = trial ? 'Besplatni period' : 'Paket';
  const map: Record<ReminderKind, { subject: string; badge: string; pushTitle: string; red: boolean }> = {
    d7: { subject: `${what} ističe za 7 dana`, badge: 'Još 7 dana', pushTitle: 'Još 7 dana', red: false },
    d3: { subject: `${what} ističe za 3 dana`, badge: 'Još 3 dana', pushTitle: 'Još 3 dana', red: false },
    d1: { subject: `${what} ističe za manje od 24 sata`, badge: 'Ističe sutra', pushTitle: 'Ističe sutra', red: true },
    d0: { subject: `${what} je istekao`, badge: 'Isteklo', pushTitle: `${what} je istekao`, red: true },
  };
  const t = map[kind];
  const f = escHtml(firm);
  const badge = `<span style="display:inline-block;border-radius:8px;padding:4px 10px;font-weight:bold;font-size:13px;${t.red ? 'background:#fee2e2;color:#991b1b' : 'background:#fef3c7;color:#92400e'}">${t.badge}</span>`;
  const body = kind === 'd0'
    ? `<h2 style="color:#2563eb;margin:10px 0">${what} je istekao</h2><p>${what} za <b>${f}</b> je istekao ${date}. <b>Svi podaci su sačuvani</b>: usluge, klijenti i termini.</p><p>Uplatite paket i sve nastavlja raditi kao do sada.</p>`
    : `<h2 style="color:#2563eb;margin:10px 0">${what} ističe ${date}</h2><p>Da link za zakazivanje, termini i obavijesti za <b>${f}</b> rade bez prekida, uplatite paket prije tog datuma.</p>`;
  return {
    subject: t.subject,
    push: { title: t.pushTitle, body: `${what} za ${firm} ${kind === 'd0' ? `je istekao ${date}` : `ističe ${date}`}. Uputstvo za uplatu vam je na e-mailu.` },
    html: box(badge + body + plansHtml() + bankHtml(bank, AMOUNT) + `<p style="color:#4b5563;font-size:14px">${AFTER_PAY}</p>`),
  };
}

// Kako klijent stiže do firme: termin, smještaj ili upit. Po tome se mijenja poziv u e-mailu dobrodošlice.
export type WelcomeMode = 'termin' | 'smjestaj' | 'upit';
const SHARE: Record<WelcomeMode, { head: string; most: string; story: string; message: string; more: string }> = {
  termin: { head: 'Kako da vam klijenti počnu zakazivati', most: 'najviše termina dolazi', story: 'da se kod vas sada zakazuje online', message: 'od sada termin kod nas možete zakazati online, u bilo koje doba, bez poziva', more: 'termina' },
  smjestaj: { head: 'Kako da vam gosti počnu rezervisati', most: 'najviše rezervacija dolazi', story: 'da se kod vas sada rezerviše online', message: 'od sada smještaj kod nas možete rezervisati online, u bilo koje doba, bez poziva', more: 'rezervacija' },
  upit: { head: 'Kako da vam klijenti počnu slati upite', most: 'najviše upita dolazi', story: 'da vam se upit sada šalje online', message: 'od sada nam upit možete poslati online, u bilo koje doba, bez poziva', more: 'upita' },
};

function shareHtml(link: string, mode: WelcomeMode) {
  const m = SHARE[mode];
  const who = mode === 'smjestaj' ? 'gostima' : 'klijentima';
  const url = escHtml(link.replace(/^https:\/\//, ''));
  const row = (title: string, rest: string) =>
    `<tr><td style="vertical-align:top;padding:5px 10px 5px 0;color:#2563eb;font-weight:bold">✓</td><td style="padding:5px 0"><b>${title}</b> ${rest}</td></tr>`;
  return (
    `<h3 style="color:#2563eb;margin:26px 0 8px;font-size:18px">${m.head}</h3>` +
    `<p>Mi promovišemo POSLO ONE i firme na našim društvenim mrežama. Ali ${m.most} od ljudi koji vas već znaju, a njima to možete javiti samo vi. Uradite ovo već danas, treba vam 10 minuta:</p>` +
    '<table role="presentation" cellspacing="0" cellpadding="0" style="font-size:15px;line-height:1.5">' +
    row(`Pošaljite link postojećim ${who}`, 'na WhatsApp ili Viber') +
    row('Stavite link u opis', 'Instagram i Facebook profila') +
    row('Objavite story', m.story) +
    row('Odštampajte QR poster', '(Moj panel → QR poster) i stavite ga na vrata ili pult') +
    row('Zamolite', 'porodicu, prijatelje i zadovoljne klijente da podijele vašu objavu') +
    '</table>' +
    `<p style="margin:16px 0 6px"><b>Vaš link:</b> <a href="${escHtml(link)}" style="color:#2563eb">${url}</a></p>` +
    '<p style="margin:16px 0 6px"><b>Gotova poruka</b>, samo je kopirajte i pošaljite:</p>' +
    `<div style="background:#eff6ff;border-left:4px solid #2563eb;border-radius:8px;padding:12px 14px">Poštovani, ${m.message}: ${url}<br>Hvala što ste uz nas!</div>` +
    `<p style="color:#4b5563;font-size:14px">Što više ljudi vidi vaš link, to više ${m.more} dobijate.</p>`
  );
}

// E-mail odmah poslije registracije: dobrodošlica, prvi koraci, kako da firma dovede klijente i uputstvo za uplatu poslije besplatnog perioda.
export function welcomeText(firm: string, untilMs: number, bank?: BankInfo | null, share?: { link: string; mode: WelcomeMode } | null) {
  const f = escHtml(firm);
  return {
    subject: `Dobrodošli! Firma ${firm} je na POSLO ONE`,
    html: box(
      '<h2 style="color:#2563eb;margin:0 0 10px">Dobrodošli na POSLO ONE</h2>' +
      `<p>Firma <b>${f}</b> je prijavljena. Prvih <b>30 dana je besplatno</b>, do <b>${fmtDate(untilMs)}</b>.</p>` +
      '<p><b>Prvi koraci u aplikaciji POSLO ONE:</b><br>1. Moj panel → Usluge: dodajte usluge, cijene i slike<br>2. Podesite radno vrijeme<br>3. Podijelite svoj link klijentima</p>' +
      (share ? shareHtml(share.link, share.mode) : '') +
      '<h3 style="color:#2563eb;margin:26px 0 8px;font-size:18px">Kad besplatni period prođe</h3><p>Izaberete paket:</p>' +
      plansHtml() +
      '<p>Plaćanje je uplatom na račun:</p>' +
      bankHtml(bank, AMOUNT) +
      '<p style="color:#4b5563;font-size:14px">Kad uplata stigne, aktiviramo paket i javimo vam. Podsjetit ćemo vas 7, 3 i 1 dan prije isteka besplatnog perioda.</p>',
    ),
  };
}

// Šalje se samo danju (9–20 h po bosanskom vremenu), ne u ponoć.
export const isDaytime = (now: number) => {
  const h = new Date(now + 3600_000).getUTCHours();
  return h >= 9 && h < 20;
};

