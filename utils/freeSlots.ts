import { normalizeSchedule, slotAllowed, slotStep, slotsFor, type Schedule } from './schedule';
import { durationOf, isExpiredPending, statusKind } from './reservationFlow';

// Prvi slobodni termini firme za javnu listu (npr. "Frizeri u Mostaru"), po vremenu u BiH.
// Ista pravila kao kalendar na stranici firme: radni dani, zatvoreni datumi, radno vrijeme, pauze,
// razmak termina i zauzeti termini. Istekli zahtjevi ne zauzimaju termin.

export type SlotBusiness = {
  work_start?: string | null;
  work_end?: string | null;
  work_days?: string[] | null;
  closed_dates?: string[] | null;
  schedule?: unknown;
  category?: string | null;
};
export type TakenRow = { reservation_date?: unknown; duration_minutes?: unknown; status?: unknown; created_at?: unknown };
export type FirstFree = { date: string; times: string[] } | null;

const DAY_CODES = ['ned', 'pon', 'uto', 'sri', 'cet', 'pet', 'sub'];
const normalizeDay = (d: string) => d.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toLowerCase();

// "Sada" u Sarajevu kao lokalni zapis (YYYY-MM-DDTHH:MM), jer termini u bazi su lokalno vrijeme bez zone.
export function sarajevoNow(now = Date.now()): { date: string; minuteKey: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Sarajevo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(now));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  return { date, minuteKey: localKey(`${date}T${get('hour')}:${get('minute')}`)! };
}

// Lokalni datum i vrijeme kao broj minuta (bez zone), samo za poređenje.
function localKey(local: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function firstFreeSlots(biz: SlotBusiness, taken: TakenRow[], durationMinutes: number, opts: { now?: number; days?: number; max?: number } = {}): FirstFree {
  const now = opts.now ?? Date.now();
  const { date: today, minuteKey: nowKey } = sarajevoNow(now);
  const schedule: Schedule | null = normalizeSchedule(biz.schedule);
  const base = { work_start: biz.work_start ?? null, work_end: biz.work_end ?? null };
  const step = slotStep(schedule, biz.category);
  const workDays = new Set((biz.work_days || []).map(normalizeDay));
  const closed = new Set(biz.closed_dates || []);
  const duration = Math.max(1, Math.round(durationMinutes));

  const busy: [number, number][] = [];
  for (const r of taken) {
    const kind = statusKind(r.status);
    if (kind === 'cancelled' || kind === 'expired' || isExpiredPending(r, now)) continue;
    const start = typeof r.reservation_date === 'string' ? localKey(r.reservation_date) : null;
    if (start === null) continue;
    busy.push([start, start + durationOf(r.duration_minutes)]);
  }

  for (let i = 0; i < (opts.days ?? 14); i++) {
    const date = addDays(today, i);
    if (closed.has(date)) continue;
    const dow = DAY_CODES[new Date(`${date}T12:00:00Z`).getUTCDay()];
    if (workDays.size === 0 ? dow === 'ned' : !workDays.has(dow)) continue;
    const times = slotsFor(date, base, schedule, { step, duration })
      .filter((t) => slotAllowed(date, t, duration, base, schedule))
      .filter((t) => {
        const s = localKey(`${date}T${t}`)!;
        return s > nowKey && !busy.some(([bs, be]) => s < be && s + duration > bs);
      });
    if (times.length) return { date, times: times.slice(0, opts.max ?? 3) };
  }
  return null;
}

// "Danas 14:30", "Sutra 09:00", "Pet 18. 12. u 10:00".
export function freeLabel(free: NonNullable<FirstFree>, now = Date.now()) {
  const { date: today } = sarajevoNow(now);
  const day = free.date === today ? 'Danas' : free.date === addDays(today, 1) ? 'Sutra' : (() => {
    const names = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
    const d = new Date(`${free.date}T12:00:00Z`);
    return `${names[d.getUTCDay()]} ${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`;
  })();
  return `${day} ${free.times[0]}`;
}

// Grad u adresi: "Široki Brijeg" -> "siroki-brijeg".
export function citySlug(city: string) {
  return city.trim().toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
