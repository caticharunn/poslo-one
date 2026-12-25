// Lista čekanja ("Javi mi kad se oslobodi") i last minute ponude: čista pravila, bez baze (testirano).
// Bez uvoza drugih modula (testovi ga učitavaju direktno). Datumi i preklapanje rade isto kao u reservationFlow.ts.

export type Slot = { id?: string; reservation_date: unknown; duration_minutes?: unknown; status?: unknown; created_at?: unknown };

const norm = (v: unknown) => String(v ?? '').toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function statusKind(status: unknown) {
  const key = norm(status);
  if (['otkazano', 'cancelled', 'canceled'].includes(key)) return 'cancelled';
  if (['isteklo', 'expired'].includes(key)) return 'expired';
  if (['zavrseno', 'completed', 'finished'].includes(key)) return 'completed';
  if (['potvrdjeno', 'confirmed'].includes(key)) return 'confirmed';
  if (['dogovor termina', 'rescheduling'].includes(key)) return 'rescheduling';
  return 'pending';
}
const WALL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/;
function sarajevoOffset(utcMs: number) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Sarajevo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(utcMs / 1000) * 1000;
}
function startMs(date: unknown): number | null {
  if (typeof date !== 'string' || !date) return null;
  const m = WALL.exec(date.trim());
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  let guess = wall - sarajevoOffset(wall);
  guess = wall - sarajevoOffset(guess);
  return Number.isFinite(guess) ? guess : null;
}
export function sarajevoToday(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sarajevo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}
function durationOf(minutes: unknown) {
  const n = Number(minutes);
  return Number.isFinite(n) && n >= 30 && n <= 60 * 1440 ? n : 120;
}
// Zahtjev koji čeka vlasnika ističe 24 h od kreiranja ili kad termin počne (isto kao isExpiredPending).
function expiredPending(row: Slot, now: number) {
  if (statusKind(row.status) !== 'pending') return false;
  const created = typeof row.created_at === 'string' ? Date.parse(row.created_at) : NaN;
  if (Number.isFinite(created) && created + 24 * 3600000 <= now) return true;
  const s = startMs(row.reservation_date);
  return s !== null && s <= now;
}
function findConflict(candidate: { start: number; durationMinutes: number }, others: Slot[], now = Date.now()) {
  const end = candidate.start + candidate.durationMinutes * 60000;
  return others.some((o) => {
    if (['cancelled', 'expired'].includes(statusKind(o.status)) || expiredPending(o, now)) return false;
    const s = startMs(o.reservation_date);
    if (s === null) return false;
    return candidate.start < s + durationOf(o.duration_minutes) * 60000 && s < end;
  });
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const WAITLIST_MAX_DAYS = 62;
export const WAITLIST_MAX_PER_BUSINESS = 5;
// Isti upis ne dobija novu obavijest češće od ovoga (npr. vlasnik otkaže pa odmah vrati termin).
export const WAITLIST_COOLDOWN_MIN = 5;
const DAY = 86400000;

const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;
const validDate = (d: unknown): d is string => typeof d === 'string' && DATE_RE.test(d) && Number.isFinite(dayNum(d)) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;

export type WaitlistInput = { date_from: string; date_to: string; service_name: string | null };

export function parseWaitlistInput(raw: unknown, now = Date.now()): { ok: true; value: WaitlistInput } | { ok: false; error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!validDate(b.date_from) || !validDate(b.date_to)) return { ok: false, error: 'Izaberite datume od i do.' };
  const today = sarajevoToday(now);
  if (b.date_to < today) return { ok: false, error: 'Izabrani datumi su prošli.' };
  if (b.date_to < b.date_from) return { ok: false, error: 'Datum "do" mora biti poslije datuma "od".' };
  const from = b.date_from < today ? today : b.date_from;
  if (dayNum(b.date_to) - dayNum(from) > WAITLIST_MAX_DAYS) return { ok: false, error: 'Najviše dva mjeseca odjednom.' };
  const service = typeof b.service_name === 'string' && b.service_name.trim() ? b.service_name.trim().slice(0, 200) : null;
  return { ok: true, value: { date_from: from, date_to: b.date_to, service_name: service } };
}

export type WaitlistEntry = {
  id: string;
  user_id: string;
  email?: string | null;
  service_name?: string | null;
  date_from: string;
  date_to: string;
  last_notified_at?: string | null;
};

export type FreedSlot = {
  reservation_date: unknown;
  duration_minutes?: unknown;
  service_name?: unknown;
  user_id?: unknown; // ko je oslobodio termin (ne dobija obavijest o svom terminu)
  employee_id?: unknown; // uposlenik termina: zauzetost drugih uposlenika ne smeta
};

// Dani koje oslobođeni termin pokriva. Kod apartmana su to noći: od prijave do dana prije odjave.
export function freedDays(slot: FreedSlot, stay = false): { first: string; last: string } | null {
  const raw = typeof slot.reservation_date === 'string' ? slot.reservation_date : '';
  if (!DATE_RE.test(raw.slice(0, 10))) return null;
  const first = raw.slice(0, 10);
  const start = startMs(raw);
  if (start === null) return { first, last: first };
  const end = start + durationOf(slot.duration_minutes) * 60000;
  let last = sarajevoToday(end - 1); // termin koji završi tačno u ponoć ne zauzima sljedeći dan
  if (stay) {
    const checkout = sarajevoToday(end);
    last = new Date(Date.parse(checkout + 'T12:00:00Z') - DAY).toISOString().slice(0, 10);
  }
  return { first, last: last < first ? first : last };
}

// Ime usluge u rezervaciji može imati dodatak (npr. " - Vozilo: Golf"), pa se poredi početak.
export function serviceMatches(entryService: string | null | undefined, reservedService: unknown) {
  if (!entryService) return true;
  const want = entryService.trim().toLowerCase();
  const got = String(reservedService || '').trim().toLowerCase();
  return got === want || got.startsWith(want + ' - ') || got.startsWith(want + ' (');
}

// Ko treba dobiti obavijest za oslobođeni termin. Bez onoga ko je otkazao, bez prošlih upisa,
// i najviše jedna obavijest po upisu u WAITLIST_COOLDOWN_MIN.
export function matchWaitlist(entries: WaitlistEntry[], slot: FreedSlot, now = Date.now(), stay = false): WaitlistEntry[] {
  const days = freedDays(slot, stay);
  const start = startMs(slot.reservation_date);
  if (!days || start === null || start <= now) return [];
  const today = sarajevoToday(now);
  const seen = new Set<string>();
  return entries.filter((e) => {
    if (!e.user_id || e.user_id === slot.user_id) return false;
    if (e.date_to < today) return false;
    if (e.date_from > days.last || e.date_to < days.first) return false;
    if (!serviceMatches(e.service_name, slot.service_name)) return false;
    const last = e.last_notified_at ? Date.parse(e.last_notified_at) : NaN;
    if (Number.isFinite(last) && now - last < WAITLIST_COOLDOWN_MIN * 60000) return false;
    if (seen.has(e.user_id)) return false; // jedan korisnik, jedna obavijest po oslobođenom terminu
    seen.add(e.user_id);
    return true;
  });
}

// Je li oslobođeni termin stvarno slobodan (niko ga nije u međuvremenu zauzeo).
export function slotStillFree(slot: FreedSlot, others: Slot[], sameUnitOnly = false, now = Date.now(), perPerson = false): boolean {
  const start = startMs(slot.reservation_date);
  if (start === null) return false;
  const emp = typeof slot.employee_id === 'string' && slot.employee_id ? slot.employee_id : '';
  const pool = others.filter((o) => {
    const row = o as { service_name?: unknown; employee_id?: unknown };
    if (sameUnitOnly) return String(row.service_name || '').trim() === String(slot.service_name || '').trim();
    if (perPerson) return (row.employee_id || '') === emp; // prazno = vlasnik
    return !emp || !row.employee_id || row.employee_id === emp;
  });
  return !findConflict({ start, durationMinutes: durationOf(slot.duration_minutes) }, pool, now);
}

const shortDate = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;

export function waitlistMessage(businessName: string, slot: FreedSlot, stay: boolean) {
  const days = freedDays(slot, stay);
  const raw = String(slot.reservation_date || '');
  const service = String(slot.service_name || 'Termin').split(' - Vozilo:')[0].trim();
  let when = days ? shortDate(days.first) : '';
  if (stay && days) {
    const checkout = new Date(Date.parse(days.last + 'T12:00:00Z') + DAY).toISOString().slice(0, 10);
    when = `${shortDate(days.first)} – ${shortDate(checkout)}`;
  } else if (TIME_RE.test(raw.slice(11, 16))) {
    when += ' u ' + raw.slice(11, 16);
  }
  return {
    title: `Oslobodio se termin: ${businessName}`.slice(0, 120),
    body: `Zakažite prije drugih: ${service}, ${when}`.slice(0, 200),
  };
}

// ---------- Last minute ----------

export type LastMinuteInput = { service_id: string; times: string[]; discount_pct: number | null };

export function parseLastMinuteInput(raw: unknown): { ok: true; value: LastMinuteInput } | { ok: false; error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (typeof b.service_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.service_id)) return { ok: false, error: 'Izaberite uslugu.' };
  const times = Array.isArray(b.times) ? Array.from(new Set(b.times.filter((t): t is string => typeof t === 'string' && TIME_RE.test(t)))).sort() : [];
  if (!times.length) return { ok: false, error: 'Danas nema slobodnih termina za ovu uslugu.' };
  if (times.length > 48) return { ok: false, error: 'Previše termina.' };
  let discount: number | null = null;
  if (b.discount_pct !== null && b.discount_pct !== undefined && b.discount_pct !== '') {
    const n = Number(b.discount_pct);
    if (!Number.isInteger(n) || n < 1 || n > 90) return { ok: false, error: 'Popust mora biti od 1 do 90 %, ili prazno.' };
    discount = n;
  }
  return { ok: true, value: { service_id: b.service_id, times, discount_pct: discount } };
}

export function discountedPrice(price: unknown, discount: number | null | undefined): number | null {
  const n = Number(price);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (!discount) return n;
  return Math.round(n * (100 - discount) / 100 * 100) / 100;
}

export type LastMinuteOffer = { service_name: string; offer_date: string; times: string[]; discount_pct?: number | null; duration_minutes?: number };

// Vremena iz ponude koja su još u budućnosti i nisu zauzeta.
export function remainingTimes(offer: LastMinuteOffer, reservations: Slot[], now = Date.now()): string[] {
  if (offer.offer_date !== sarajevoToday(now)) return [];
  const minutes = offer.duration_minutes || 60;
  return offer.times.filter((t) => {
    const s = startMs(`${offer.offer_date}T${t}:00`);
    if (s === null || s <= now) return false;
    return !findConflict({ start: s, durationMinutes: minutes }, reservations, now);
  });
}

// Važi li ponuda za ovaj termin (ista usluga, danas, vrijeme iz ponude). Vraća popust ili null.
export function offerApplies(offer: { service_id: string; offer_date: string; times: string[]; discount_pct?: number | null } | null | undefined, serviceId: string, date: string, time: string, now = Date.now()) {
  if (!offer || offer.service_id !== serviceId || offer.offer_date !== date || date !== sarajevoToday(now)) return false;
  return offer.times.includes(time);
}

export function lastMinuteMessage(businessName: string, offer: { service_name: string; times: string[]; discount_pct?: number | null }) {
  const times = offer.times.slice(0, 4).join(', ') + (offer.times.length > 4 ? ' ...' : '');
  return {
    title: `Last minute: ${businessName}`.slice(0, 120),
    body: `Danas ${offer.service_name}${offer.discount_pct ? ` -${offer.discount_pct}%` : ''}: ${times}. Zakažite dok je slobodno.`.slice(0, 200),
  };
}

export const isActiveStatus = (s: unknown) => !['cancelled', 'expired'].includes(statusKind(s));
