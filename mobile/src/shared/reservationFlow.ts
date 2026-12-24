// Čista logika toka rezervacije (bez vanjskih importa, testabilna s `node --test`).
// Statusi se čuvaju kao tekst u postojećoj koloni reservations.status; ovdje se samo
// normalizuju i provjeravaju prijelazi. Prihod se i dalje računa isključivo iz 'Završeno'.

export type StatusKind = 'pending' | 'confirmed' | 'rescheduling' | 'completed' | 'cancelled' | 'expired';
export type ReservationAction = 'confirm' | 'reschedule' | 'cancel' | 'complete';

export const STATUS_LABEL = {
  confirmed: 'Potvrđeno',
  rescheduling: 'Dogovor termina',
  completed: 'Završeno',
  cancelled: 'Otkazano',
  expired: 'Isteklo',
} as const;

const norm = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

// Nepoznat/prazan status (npr. stari zapisi, 'Aktivno', 'Na čekanju') tretira se kao zahtjev.
export function statusKind(status: unknown): StatusKind {
  const key = norm(status);
  if (['otkazano', 'cancelled', 'canceled'].includes(key)) return 'cancelled';
  if (['isteklo', 'expired'].includes(key)) return 'expired';
  if (['zavrseno', 'completed', 'finished'].includes(key)) return 'completed';
  if (['potvrdjeno', 'confirmed'].includes(key)) return 'confirmed';
  if (['dogovor termina', 'rescheduling'].includes(key)) return 'rescheduling';
  return 'pending';
}

const ALLOWED: Record<StatusKind, ReservationAction[]> = {
  pending: ['confirm', 'reschedule', 'cancel', 'complete'],
  confirmed: ['reschedule', 'cancel', 'complete'],
  rescheduling: ['confirm', 'reschedule', 'cancel', 'complete'],
  completed: [],
  cancelled: [],
  expired: [],
};

export function allowedActions(status: unknown): ReservationAction[] {
  return ALLOWED[statusKind(status)];
}

export function canApply(status: unknown, action: ReservationAction) {
  return allowedActions(status).includes(action);
}

export const TARGET_STATUS: Record<ReservationAction, string> = {
  confirm: STATUS_LABEL.confirmed,
  reschedule: STATUS_LABEL.rescheduling,
  cancel: STATUS_LABEL.cancelled,
  complete: STATUS_LABEL.completed,
};

// Kompatibilnost sa starim klijentom koji šalje { status }.
export function actionFromLegacyStatus(status: unknown): ReservationAction | null {
  const kind = statusKind(status);
  if (kind === 'confirmed') return 'confirm';
  if (kind === 'completed') return 'complete';
  if (kind === 'cancelled') return 'cancel';
  if (kind === 'rescheduling') return 'reschedule';
  return null;
}

export function parseAction(value: unknown): ReservationAction | null {
  return value === 'confirm' || value === 'reschedule' || value === 'cancel' || value === 'complete' ? value : null;
}

// Tekst bez zone je zidno vrijeme firme (Europe/Sarajevo), i na serveru (UTC) i na telefonu.
const WALL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/;
function sarajevoOffset(utcMs: number) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Sarajevo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(utcMs / 1000) * 1000;
}
export function startMs(date: unknown): number | null {
  if (typeof date !== 'string' || !date) return null;
  const m = WALL.exec(date.trim());
  if (m) {
    try {
      const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      let guess = wall - sarajevoOffset(wall);
      guess = wall - sarajevoOffset(guess);
      if (Number.isFinite(guess)) return guess;
    } catch { /* bez Intl: lokalno vrijeme uređaja */ }
  }
  const ms = new Date(date).getTime();
  return Number.isFinite(ms) ? ms : null;
}

// Trajanje u minutama: obični termini do 12 h, a noćenja (apartmani) do 60 noći.
export function durationOf(minutes: unknown) {
  const n = Number(minutes);
  return Number.isFinite(n) && n >= 30 && n <= 60 * 1440 ? n : 120;
}

export type Slot = { id?: string; reservation_date: unknown; duration_minutes?: unknown; status?: unknown; created_at?: unknown };

// Zahtjev (čeka vlasnika) ističe 24 h od kreiranja ili kad termin počne. Takav zahtjev odmah oslobađa termin,
// i prije nego što ga planer upiše kao 'Isteklo' (isto pravilo kao poslo_pending_expired u bazi).
export const PENDING_TTL_MS = 24 * 3600000;
export function isExpiredPending(row: { status?: unknown; created_at?: unknown; reservation_date?: unknown }, now = Date.now()) {
  if (statusKind(row.status) !== 'pending') return false;
  const created = typeof row.created_at === 'string' ? Date.parse(row.created_at) : NaN;
  if (Number.isFinite(created) && created + PENDING_TTL_MS <= now) return true;
  const s = startMs(row.reservation_date);
  return s !== null && s <= now;
}

// Status kakav vide klijenti i kalendar: istekli zahtjev se prikazuje kao 'Isteklo'.
export function effectiveStatus(row: { status?: unknown; created_at?: unknown; reservation_date?: unknown }, now = Date.now()) {
  return isExpiredPending(row, now) ? STATUS_LABEL.expired : row.status;
}

// Preklapanje s drugim rezervacijama iste firme. Otkazane i istekle se ne računaju (kao i na javnoj stranici): njihov termin je slobodan.
export function findConflict(candidate: { id?: string; start: number; durationMinutes: number }, others: Slot[]) {
  const end = candidate.start + candidate.durationMinutes * 60000;
  for (const other of others) {
    if (candidate.id && other.id === candidate.id) continue;
    if (['cancelled', 'expired'].includes(statusKind(other.status))) continue;
    if (isExpiredPending(other)) continue;
    const s = startMs(other.reservation_date);
    if (s === null) continue;
    const e = s + durationOf(other.duration_minutes) * 60000;
    if (candidate.start < e && s < end) return other;
  }
  return null;
}

export type PushKind = 'new-reservation' | 'cancelled-reservation';

// Obavijest vlasniku (nacrt B, 24.12.2026): datum u naslovu, uz samo ime klijenta (bez prezimena i telefona,
// jer se vidi na zaključanom ekranu). Klik vodi na tu rezervaciju, na njen dan u kalendaru.
const WD = ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'];
const MON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** "2027-01-22T08:00" -> "pet, 22. jan u 08:00" (lokalno vrijeme firme, kako je spremljeno). */
export function pushWhen(date: unknown): string {
  const m = typeof date === 'string' ? /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(date) : null;
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[3])) return '';
  const day = `${WD[d.getUTCDay()]}, ${Number(m[3])}. ${MON[Number(m[2]) - 1]}`;
  return m[4] ? `${day} u ${m[4]}:${m[5]}` : day;
}

/** Samo ime: prva riječ, bez telefona ili e-maila. */
export function firstNameOf(name: unknown): string {
  const w = String(name ?? '').replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().split(/\s+/)[0] || '';
  if (!w || /[@\d]/.test(w)) return '';
  return w.slice(0, 30);
}

export function buildReservationPayload(input: { reservationId: string; kind: PushKind; service?: string; when?: string; date?: string; name?: string; price?: string }) {
  const clean = (v?: string, max = 80) => (v || '').replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, max);
  const service = clean(input.service);
  const when = pushWhen(input.date) || clean(input.when, 40);
  const name = firstNameOf(input.name);
  const price = /\d/.test(input.price || '') ? clean(input.price, 30) : '';
  const isNew = input.kind === 'new-reservation';
  const head = [name, when].filter(Boolean).join(' · ');
  const title = isNew ? (head ? `Novi termin: ${head}` : 'Novi termin') : (head ? `Otkazano: ${head}` : 'Termin otkazan');
  const what = [service, isNew ? price : ''].filter(Boolean).join(' · ');
  const body = isNew
    ? (what ? `${what}. Dodirnite za detalje.` : 'Dodirnite za detalje.')
    : (what ? `${what}. Termin je ponovo slobodan.` : 'Termin je ponovo slobodan.');
  const day = typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input.date) ? input.date.slice(0, 10) : '';
  return {
    title,
    body,
    url: `/dashboard/reservations?id=${encodeURIComponent(input.reservationId)}${day ? `&dan=${day}` : ''}`,
    tag: `reservation-${input.reservationId}-${input.kind}`,
  };
}



// Tabla rezervacija (kanban). Potvrđeni termini se dijele na "Danas" (danas i ranije, a nisu završeni)
// i "Predstojeći"; "Zahtjevi" postoje samo kod firmi s ručnom potvrdom (ili starih zahtjeva).
export type BoardColumn = 'pending' | 'today' | 'upcoming' | 'completed' | 'cancelled';

export const BOARD_COLUMNS: { id: BoardColumn; label: string; hint: string; action: ReservationAction | null }[] = [
  { id: 'pending', label: 'Zahtjevi', hint: 'Čekaju potvrdu', action: 'confirm' },
  { id: 'today', label: 'Danas', hint: 'Termini za danas', action: 'confirm' },
  { id: 'upcoming', label: 'Predstojeći', hint: 'Narednih dana', action: 'confirm' },
  { id: 'completed', label: 'Završeno', hint: 'Odrađeni termini', action: 'complete' },
  { id: 'cancelled', label: 'Otkazano', hint: 'Otkazano ili isteklo', action: 'cancel' },
];

// "2026-11-11T14:00" -> "2026-11-11" (datum termina se čuva kao lokalno vrijeme firme).
const dayOf = (date: unknown) => (typeof date === 'string' ? date.slice(0, 10) : '');

export function columnOf(status: unknown, date: unknown, today: string): BoardColumn {
  const kind = statusKind(status);
  if (kind === 'completed') return 'completed';
  if (kind === 'cancelled' || kind === 'expired') return 'cancelled';
  if (kind === 'pending') return 'pending';
  const day = dayOf(date);
  return day && day > today ? 'upcoming' : 'today';
}

// Radnja kad se kartica spusti u kolonu (null = prelaz nije dozvoljen).
// Danas/Predstojeći određuje datum termina, pa se tamo može spustiti samo zahtjev (= potvrda).
export function dropAction(status: unknown, date: unknown, target: BoardColumn, today: string): ReservationAction | null {
  const from = columnOf(status, date, today);
  if (from === target || target === 'pending') return null;
  if (target === 'today' || target === 'upcoming') {
    if (from !== 'pending') return null;
    const lands = (dayOf(date) && dayOf(date) > today) ? 'upcoming' : 'today';
    return lands === target && canApply(status, 'confirm') ? 'confirm' : null;
  }
  const action = target === 'completed' ? 'complete' : 'cancel';
  return canApply(status, action) ? action : null;
}

// Aktivne kolone po vremenu termina (najbliži prvi), završene i otkazane od najnovijeg.
export function sortForColumn<T extends { reservation_date: string | null }>(rows: T[], column: BoardColumn): T[] {
  const t = (r: T) => (r.reservation_date ? Date.parse(r.reservation_date) : 0) || 0;
  const asc = column === 'pending' || column === 'today' || column === 'upcoming';
  return [...rows].sort((a, b) => (asc ? t(a) - t(b) : t(b) - t(a)));
}

// Lokalni datum "YYYY-MM-DD" (preglednik).
export function localToday(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// "Završi" ima smisla tek na dan termina ili poslije (unaprijed završen termin kvari prihod i statistiku).
export function sarajevoToday(now = Date.now()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sarajevo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
  } catch {
    return localToday(new Date(now));
  }
}
export function canCompleteNow(date: unknown, now = Date.now()): boolean {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) return true;
  return date.slice(0, 10) <= sarajevoToday(now);
}
