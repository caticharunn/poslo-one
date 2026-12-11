// Raspored firme: radno vrijeme po danima, stalne pauze (npr. 13–14 svaki radni dan)
// i zaključani sati za jedan datum. Čuva se u businesses.schedule (jsonb, može biti null).
// Bez rasporeda sve radi kao prije: isto radno vrijeme (work_start–work_end) za sve radne dane.

export const DAY_KEYS = ['ned', 'pon', 'uto', 'sri', 'cet', 'pet', 'sub'] as const; // indeks = Date.getDay()
export type DayKey = (typeof DAY_KEYS)[number];
export const WEEK_ORDER: DayKey[] = ['pon', 'uto', 'sri', 'cet', 'pet', 'sub', 'ned'];
export const DAY_NAMES: Record<DayKey, string> = { pon: 'Ponedjeljak', uto: 'Utorak', sri: 'Srijeda', cet: 'Četvrtak', pet: 'Petak', sub: 'Subota', ned: 'Nedjelja' };
export const DAY_SHORT: Record<DayKey, string> = { pon: 'Pon', uto: 'Uto', sri: 'Sri', cet: 'Čet', pet: 'Pet', sub: 'Sub', ned: 'Ned' };

export type Span = { start: string; end: string };
export type BreakRule = Span & { days: DayKey[] };
export type DayBlock = Span & { date: string };
export type Schedule = {
  hours?: Partial<Record<DayKey, Span>>;
  breaks?: BreakRule[];
  blocks?: DayBlock[];
  // Razmak između početaka termina u minutama (firma bira u panelu). Bez njega vrijedi početni razmak djelatnosti.
  step?: number;
};

export const SLOT_STEPS = [5, 10, 15, 20, 30, 60] as const;
const isStep = (v: unknown): v is number => (SLOT_STEPS as readonly number[]).includes(Number(v));

// Početni razmak po djelatnosti, dok firma sama ne izabere: kratke usluge gušće, tereni i agencije na sat.
export function defaultStep(category: string | null | undefined): number {
  if (category === 'beauty-saloni' || category === 'zdravlje-i-terapije') return 15;
  if (category === 'sport-i-rekreacija' || category === 'agencije-za-ciscenje') return 60;
  return 30;
}

export function slotStep(schedule: Schedule | null | undefined, category?: string | null): number {
  return isStep(schedule?.step) ? Number(schedule?.step) : defaultStep(category);
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const dayKey = (d: string): DayKey | null => {
  const k = String(d || '').normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toLowerCase();
  return (DAY_KEYS as readonly string[]).includes(k) ? (k as DayKey) : null;
};

export const toMin = (v: string | null | undefined): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const validSpan = (s: unknown): s is Span => {
  if (!s || typeof s !== 'object') return false;
  const { start, end } = s as Span;
  return TIME_RE.test(start) && TIME_RE.test(end) && (toMin(end) as number) > (toMin(start) as number);
};

// Očisti raspored koji dolazi iz preglednika ili baze. Vraća null ako nema ničega.
export function normalizeSchedule(raw: unknown): Schedule | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: Schedule = {};

  if (r.hours && typeof r.hours === 'object') {
    const hours: Partial<Record<DayKey, Span>> = {};
    for (const [k, v] of Object.entries(r.hours as Record<string, unknown>)) {
      const key = dayKey(k);
      if (key && validSpan(v)) hours[key] = { start: v.start, end: v.end };
    }
    if (Object.keys(hours).length) out.hours = hours;
  }

  if (Array.isArray(r.breaks)) {
    const breaks: BreakRule[] = [];
    for (const b of r.breaks.slice(0, 20)) {
      if (!validSpan(b)) continue;
      const days = Array.isArray((b as BreakRule).days)
        ? [...new Set((b as BreakRule).days.map((d) => dayKey(String(d))).filter((d): d is DayKey => Boolean(d)))]
        : [];
      if (days.length) breaks.push({ days: WEEK_ORDER.filter((d) => days.includes(d)), start: b.start, end: b.end });
    }
    if (breaks.length) out.breaks = breaks;
  }

  if (Array.isArray(r.blocks)) {
    const blocks: DayBlock[] = [];
    for (const b of r.blocks.slice(0, 200)) {
      if (!validSpan(b) || !DATE_RE.test(String((b as DayBlock).date))) continue;
      blocks.push({ date: (b as DayBlock).date, start: b.start, end: b.end });
    }
    blocks.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    if (blocks.length) out.blocks = blocks;
  }

  if (isStep(r.step)) out.step = Number(r.step);

  return Object.keys(out).length ? out : null;
}

// Dan u sedmici za datum YYYY-MM-DD (bez vremenske zone).
export const weekdayOf = (date: string): DayKey | null => {
  if (!DATE_RE.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  return DAY_KEYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};

export type BaseHours = { work_start?: string | null; work_end?: string | null };

// Radno vrijeme za taj dan u minutama: posebno za dan ako je upisano, inače opšte.
export function hoursFor(date: string, base: BaseHours, schedule: Schedule | null | undefined): { from: number; to: number } {
  const wd = weekdayOf(date);
  const own = wd ? schedule?.hours?.[wd] : undefined;
  const from = toMin(own?.start) ?? toMin(base.work_start) ?? 8 * 60;
  let to = toMin(own?.end) ?? toMin(base.work_end) ?? 17 * 60;
  if (to <= from) to = from + 9 * 60;
  return { from, to };
}

// Zauzeti dijelovi dana (pauze i zaključani sati) u minutama.
export function blockedFor(date: string, schedule: Schedule | null | undefined): [number, number][] {
  const wd = weekdayOf(date);
  const out: [number, number][] = [];
  for (const b of schedule?.breaks || []) {
    if (wd && b.days.includes(wd)) out.push([toMin(b.start) as number, toMin(b.end) as number]);
  }
  for (const b of schedule?.blocks || []) {
    if (b.date === date) out.push([toMin(b.start) as number, toMin(b.end) as number]);
  }
  return out;
}

// Smije li termin početi u `time` i trajati `duration` minuta: mora početi u radnom vremenu
// i ne smije upasti u pauzu ni zaključane sate. (Kraj smije preći radno vrijeme, kao i do sada.)
export function slotAllowed(date: string, time: string, duration: number, base: BaseHours, schedule: Schedule | null | undefined): boolean {
  const start = toMin(time);
  if (start === null) return false;
  const { from, to } = hoursFor(date, base, schedule);
  if (start < from || start + Math.min(30, isStep(schedule?.step) ? Number(schedule?.step) : 30) > to) return false;
  const end = start + Math.max(30, duration || 30);
  return !blockedFor(date, schedule).some(([a, b]) => start < b && end > a);
}

// Svi početni termini za taj datum, prije provjere zauzetosti.
// Bez opcija: svakih 30 min, kao ranije. Sa opcijama: zadani razmak, a uz trajanje usluge
// nudi se samo početak u kojem cijela usluga stane do kraja radnog vremena.
export function slotsFor(date: string, base: BaseHours, schedule: Schedule | null | undefined, opts?: { step?: number; duration?: number }): string[] {
  const { from, to } = hoursFor(date, base, schedule);
  const step = opts?.step && opts.step > 0 ? opts.step : 30;
  const need = opts?.duration && opts.duration > 0 ? opts.duration : opts?.step ? step : 30;
  const slots: string[] = [];
  for (let t = from; t + need <= to; t += step) slots.push(fromMin(t));
  return slots;
}

// Dio dana za grupisanje slobodnih termina: prije podne, poslije podne, uveče.
export function dayPart(time: string): 'morning' | 'afternoon' | 'evening' {
  const m = toMin(time) ?? 0;
  return m < 12 * 60 ? 'morning' : m < 17 * 60 ? 'afternoon' : 'evening';
}
