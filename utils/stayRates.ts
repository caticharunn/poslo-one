// Cijene smještaja kao na Bookingu (nacrt 1A/2A, 21.12.2026): osnovna cijena po noći (cijena usluge),
// petak i subota, periodi (sezona, praznik), popust za duži boravak i dvije opcije otkazivanja.
// Čuva se u services.details.rates. Isti kod računa cijenu u aplikaciji i na serveru (server odlučuje).
// Samostalan fajl (bez importa), da ga mogu koristiti i testovi i aplikacija (mobile/src/shared kopija).

export type RatePeriod = { from: string; to: string; price: number; label?: string };
export type LongStay = { n: number; pct: number };
export type StayRates = {
  weekend?: number; // cijena noći petak→subota i subota→nedjelja
  periods?: RatePeriod[];
  long?: LongStay[];
  flexDays?: number; // fleksibilno: besplatno otkazivanje do X dana prije prijave (0 = do dana prijave)
  nonrefPct?: number; // povoljnije bez otkazivanja: popust u %
};
export type RateOption = 'flex' | 'nonref';
export type StayQuote = {
  nights: { date: string; price: number }[];
  subtotal: number; // zbir noći prije popusta
  longPct: number;
  optionPct: number;
  total: number;
  option: RateOption;
};

export const MAX_PERIODS = 20;
export const MAX_LONG = 4;
const MAX_PRICE = 100000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const money = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.').trim()) : Number(v);
  return Number.isFinite(n) && n > 0 && n <= MAX_PRICE ? Math.round(n * 100) / 100 : null;
};
const int = (v: unknown, min: number, max: number) => {
  const n = typeof v === 'string' ? Number(v.trim()) : Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const validDate = (d: unknown): d is string => {
  if (typeof d !== 'string' || !DATE.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

/** Očisti ono što pošalje panel: pogrešno se izbaci, ništa ne može srušiti cijenu. */
export function normalizeRates(raw: unknown): StayRates {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const out: StayRates = {};
  const weekend = money(r.weekend);
  if (weekend !== null) out.weekend = weekend;
  if (Array.isArray(r.periods)) {
    const periods: RatePeriod[] = [];
    for (const p of r.periods) {
      if (!p || typeof p !== 'object') continue;
      const q = p as Record<string, unknown>;
      const price = money(q.price);
      if (!validDate(q.from) || !validDate(q.to) || price === null || q.to < q.from) continue;
      const label = typeof q.label === 'string' ? q.label.trim().replace(/\s+/g, ' ').slice(0, 30) : '';
      periods.push({ from: q.from, to: q.to, price, ...(label ? { label } : {}) });
      if (periods.length >= MAX_PERIODS) break;
    }
    if (periods.length) out.periods = periods;
  }
  if (Array.isArray(r.long)) {
    const seen = new Set<number>();
    const long: LongStay[] = [];
    for (const l of r.long) {
      if (!l || typeof l !== 'object') continue;
      const n = int((l as Record<string, unknown>).n, 2, 365);
      const pct = int((l as Record<string, unknown>).pct, 1, 90);
      if (n === null || pct === null || seen.has(n)) continue;
      seen.add(n);
      long.push({ n, pct });
      if (long.length >= MAX_LONG) break;
    }
    if (long.length) out.long = long.sort((a, b) => a.n - b.n);
  }
  const flexDays = int(r.flexDays, 0, 60);
  if (flexDays !== null) out.flexDays = flexDays;
  const nonrefPct = int(r.nonrefPct, 1, 50);
  if (nonrefPct !== null) out.nonrefPct = nonrefPct;
  return out;
}

export const hasRates = (r: StayRates) => Object.keys(r).length > 0;

const addDay = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** Cijena jedne noći (datum = dan prijave te noći). Period ima prednost pred vikendom; zadnji upisani period pobjeđuje. */
export function nightPrice(date: string, base: number, rates: StayRates) {
  const periods = rates.periods || [];
  for (let i = periods.length - 1; i >= 0; i--) {
    const p = periods[i];
    if (date >= p.from && date <= p.to) return p.price;
  }
  const wd = weekday(date);
  if (rates.weekend && (wd === 5 || wd === 6)) return rates.weekend;
  return base;
}

/** Najveći popust za duži boravak koji vrijedi za broj noći. */
export function longPctFor(nights: number, rates: StayRates) {
  let pct = 0;
  for (const l of rates.long || []) if (nights >= l.n) pct = l.pct;
  return pct;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Cijena boravka od prijave do odjave (odjava nije noć). Bez cijene (na upit) ili s pogrešnim datumima vraća null. */
export function stayQuote(baseRaw: unknown, rates: StayRates, checkIn: string, checkOut: string, option: RateOption = 'flex'): StayQuote | null {
  const base = money(baseRaw);
  if (base === null || !validDate(checkIn) || !validDate(checkOut) || checkOut <= checkIn) return null;
  const nights: { date: string; price: number }[] = [];
  for (let d = checkIn; d < checkOut && nights.length <= 366; d = addDay(d, 1)) nights.push({ date: d, price: nightPrice(d, base, rates) });
  if (!nights.length || nights.length > 366) return null;
  const subtotal = round2(nights.reduce((s, n) => s + n.price, 0));
  const longPct = longPctFor(nights.length, rates);
  const chosen: RateOption = option === 'nonref' && rates.nonrefPct ? 'nonref' : 'flex';
  const optionPct = chosen === 'nonref' ? rates.nonrefPct || 0 : 0;
  const total = round2(subtotal * (1 - longPct / 100) * (1 - optionPct / 100));
  return { nights, subtotal, longPct, optionPct, total, option: chosen };
}

/** Iznos za prikaz: "1.234 KM" ili "99,50 KM". */
export function kmText(n: number) {
  const whole = Number.isInteger(n);
  return `${n.toLocaleString('bs-BA', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })} KM`;
}

// Oznaka u cijeni rezervacije (bez cifara, da zbir prihoda ostane tačan).
export const NONREF_TAG = 'bez otkazivanja';
export const FLEX_TAG = 'fleksibilno';
export const isNonrefPrice = (price: unknown) => String(price ?? '').toLowerCase().includes(NONREF_TAG);
