import type { BusinessProfile, Service, TakenRow } from './api';
import { slotAllowed, slotsFor } from './shared/schedule';

// Ista pravila kao na web stranici firme (components/BusinessBookingPage.tsx).

export function durationMinutes(s: Service): number {
  const d = String(s.duration || '');
  const h = d.match(/(\d+(?:[.,]\d+)?)\s*h/i);
  const m = d.match(/(\d+(?:[.,]\d+)?)\s*(?:min|m)\b/i);
  const n = h ? Number(h[1].replace(',', '.')) * 60 : m ? Number(m[1].replace(',', '.')) : Number(d);
  return Number.isFinite(n) && n >= 30 && n <= 720 ? n : 120;
}

export function priceText(s: Service) {
  if (s.price_on_request) return 'Na upit';
  const p = Number(s.price);
  return `${Number.isFinite(p) ? p : 0} KM`;
}

const DAY_CODES = ['ned', 'pon', 'uto', 'sri', 'cet', 'pet', 'sub'];
const norm = (d: string) => d.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toLowerCase();

export function isWorkDay(date: Date, workDays: string[] | null) {
  const set = new Set((workDays || []).map(norm));
  return set.size === 0 ? date.getDay() !== 0 : set.has(DAY_CODES[date.getDay()]);
}

const cancelled = (status?: string) => {
  const k = String(status || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return ['otkazano', 'cancelled', 'canceled', 'isteklo', 'expired'].includes(k);
};

export type Busy = { start: number; end: number };

export function busyRanges(rows: TakenRow[]): Busy[] {
  return rows
    .filter((r) => r.reservation_date && !cancelled(r.status))
    .map((r) => {
      const start = new Date(String(r.reservation_date).slice(0, 19)).getTime();
      return { start, end: start + (Number(r.duration_minutes) || 120) * 60000 };
    })
    .filter((r) => Number.isFinite(r.start));
}

export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Lokalno vrijeme termina (isti zapis kao na webu: YYYY-MM-DDTHH:MM:00 bez zone).
const at = (date: string, time: string) => {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi).getTime();
};

export function freeSlots(date: string, biz: BusinessProfile, duration: number, busy: Busy[]) {
  const base = { work_start: biz.work_start, work_end: biz.work_end };
  return slotsFor(date, base, biz.schedule)
    .filter((t) => slotAllowed(date, t, duration, base, biz.schedule))
    .map((t) => {
      const start = at(date, t);
      const end = start + duration * 60000;
      return { time: t, past: start <= Date.now(), taken: busy.some((b) => start < b.end && end > b.start) };
    })
    .filter((s) => !s.past);
}

export function bookableDays(biz: BusinessProfile, duration: number, busy: Busy[], count = 30) {
  const out: { date: string; d: Date; free: number; open: boolean }[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 0; i < count; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const date = ymd(d);
    const open = isWorkDay(d, biz.work_days) && !(biz.closed_dates || []).includes(date);
    const free = open ? freeSlots(date, biz, duration, busy).filter((s) => !s.taken).length : 0;
    out.push({ date, d, free, open: open && free > 0 });
  }
  return out;
}

const DAYS = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const dayShort = (d: Date) => DAYS[d.getDay()];
export const monthShort = (d: Date) => MONTHS[d.getMonth()];

export function prettyDate(iso: string) {
  const [date, time = ''] = String(iso).split('T');
  const [y, m, d] = date.split('-');
  const wd = new Date(Number(y), Number(m) - 1, Number(d));
  return `${DAYS[wd.getDay()]}, ${d}.${m}.${y}. ${time.slice(0, 5)}`.trim();
}
