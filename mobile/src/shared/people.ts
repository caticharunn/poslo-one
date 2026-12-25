import { WEEK_ORDER, blockedFor, dayKey, hoursFor, normalizeSchedule, slotAllowed, slotsFor, toMin, weekdayOf, type BreakRule, type DayBlock, type DayKey, type Schedule, type Span } from './schedule';
import { durationOf, isExpiredPending, statusKind } from './reservationFlow';
import { STAFF_PICK_CATEGORIES, offerFor, type EmployeeOffer } from './employees';
import { bookingMinutes } from './duration';

// Kalendar po osobi: vlasnik i svaki uposlenik imaju svoje radno vrijeme, pauze, odmor i svoje termine.
// Isti fajl je u mobile/src/shared/people.ts (server, web i aplikacija računaju isto).
// Termin bez uposlenika (employee_id prazno) pripada vlasniku.

export const OWNER = 'owner';
export const ANYONE = 'any';

export type PersonWeek = { work_start: string; work_end: string; work_days: string[]; hours?: Partial<Record<DayKey, Span>>; breaks?: BreakRule[] };
// week prazno = važi radno vrijeme firme. closed i blocks vrijede samo za tu osobu.
// takes: prima li vlasnik termine (prazno = po djelatnosti).
export type PersonCalendar = { week?: PersonWeek; closed?: string[]; blocks?: DayBlock[]; takes?: boolean };
export type FirmHours = { work_start?: string | null; work_end?: string | null; work_days?: string[] | null; closed_dates?: string[] | null; schedule?: unknown };
export type Person = { id: string; name: string; calendar?: PersonCalendar | null; services?: EmployeeOffer[] | null };
export type DayRules = { work_start: string | null; work_end: string | null; work_days: string[]; closed_dates: string[]; schedule: Schedule | null };
export type TakenRow = { reservation_date?: unknown; duration_minutes?: unknown; status?: unknown; created_at?: unknown; employee_id?: unknown };
export type Range = [number, number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_CLOSED = 366;
const validDate = (d: unknown): d is string => typeof d === 'string' && DATE_RE.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;
export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const uniqueDates = (list: string[]) => [...new Set(list)].sort();

export function normalizeWeek(raw: unknown): PersonWeek | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const start = String(r.work_start || '').slice(0, 5);
  const end = String(r.work_end || '').slice(0, 5);
  if (!TIME_RE.test(start) || !TIME_RE.test(end) || (toMin(end) as number) <= (toMin(start) as number)) return null;
  const keys = Array.isArray(r.work_days) ? r.work_days.map((d) => dayKey(String(d))) : [];
  const days = WEEK_ORDER.filter((d) => keys.includes(d));
  if (!days.length) return null;
  const s = normalizeSchedule({ hours: r.hours, breaks: r.breaks });
  return { work_start: start, work_end: end, work_days: days.map((d) => d.charAt(0).toUpperCase() + d.slice(1)), ...(s?.hours ? { hours: s.hours } : {}), ...(s?.breaks ? { breaks: s.breaks } : {}) };
}

export function normalizeCalendar(raw: unknown): PersonCalendar | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: PersonCalendar = {};
  const week = normalizeWeek(r.week);
  if (week) out.week = week;
  const closed = Array.isArray(r.closed) ? uniqueDates(r.closed.filter(validDate)).slice(-MAX_CLOSED) : [];
  if (closed.length) out.closed = closed;
  const blocks = normalizeSchedule({ blocks: r.blocks })?.blocks;
  if (blocks) out.blocks = blocks;
  if (typeof r.takes === 'boolean') out.takes = r.takes;
  return Object.keys(out).length ? out : null;
}

// Šta stvarno važi za osobu: njeno radno vrijeme (ili radno vrijeme firme) + odmor firme + njen odmor.
export function rulesFor(firm: FirmHours, calendar?: PersonCalendar | null): DayRules {
  const base = normalizeSchedule(firm.schedule);
  const cal = calendar || {};
  const closed_dates = uniqueDates([...(firm.closed_dates || []), ...(cal.closed || [])]);
  const blocks = [...(base?.blocks || []), ...(cal.blocks || [])];
  const week = cal.week;
  return {
    work_start: week ? week.work_start : firm.work_start ?? null,
    work_end: week ? week.work_end : firm.work_end ?? null,
    work_days: week ? week.work_days : firm.work_days || [],
    closed_dates,
    schedule: { ...(week ? { hours: week.hours, breaks: week.breaks } : { hours: base?.hours, breaks: base?.breaks }), blocks, ...(base?.step ? { step: base.step } : {}) },
  };
}

export function worksOnWeekday(rules: DayRules, date: string) {
  const wd = weekdayOf(date);
  if (!wd) return false;
  const days = rules.work_days.map(dayKey).filter(Boolean);
  return days.length ? days.includes(wd) : wd !== 'ned';
}
export const isOpenOn = (rules: DayRules, date: string) => !rules.closed_dates.includes(date) && worksOnWeekday(rules, date);

// Osoba je na odmoru danas ili od prvog sljedećeg radnog dana: vraća zadnji dan odmora, inače null.
export function awayUntil(rules: DayRules, today: string): string | null {
  const closed = new Set(rules.closed_dates);
  let d = today;
  let last: string | null = null;
  for (let i = 0; i < 400; i++, d = addDays(d, 1)) {
    if (closed.has(d)) last = d;
    else if (worksOnWeekday(rules, d)) break;
  }
  return last;
}

// Lokalno vrijeme (YYYY-MM-DDTHH:MM) kao broj minuta, bez zone: samo za poređenje, brzo i na telefonu.
export function wallKey(local: unknown): number | null {
  const m = typeof local === 'string' ? /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(local) : null;
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : null;
}
export function wallNow(now = Date.now()): { date: string; key: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sarajevo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const g = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const date = `${g('year')}-${g('month')}-${g('day')}`;
  return { date, key: wallKey(`${date}T${g('hour')}:${g('minute')}`) as number };
}

export const personOf = (row: { employee_id?: unknown }) => (row.employee_id ? String(row.employee_id) : OWNER);
export const employeeIdOf = (person: string) => (person === OWNER ? null : person);

// Zauzeta vremena po osobi (otkazani i istekli termini ne zauzimaju).
export function busyByPerson(rows: TakenRow[], now = Date.now()): Record<string, Range[]> {
  const out: Record<string, Range[]> = {};
  for (const r of rows) {
    if (['cancelled', 'expired'].includes(statusKind(r.status)) || isExpiredPending(r, now)) continue;
    const s = wallKey(r.reservation_date);
    if (s === null) continue;
    (out[personOf(r)] ||= []).push([s, s + durationOf(r.duration_minutes)]);
  }
  return out;
}
const hits = (busy: Range[] | undefined, from: number, to: number) => (busy || []).some(([a, b]) => from < b && to > a);

// Je li osoba slobodna tačno u to vrijeme (radni dan, sati, pauza, odmor i njeni termini).
export function personFree(rules: DayRules, busy: Range[] | undefined, date: string, time: string, duration: number) {
  const s = wallKey(`${date}T${time}`);
  return s !== null && isOpenOn(rules, date) && slotAllowed(date, time, duration, rules, rules.schedule) && !hits(busy, s, s + Math.max(30, duration));
}

// Slobodni počeci za osobu tog dana.
export function personTimes(rules: DayRules, busy: Range[] | undefined, date: string, opts: { duration: number; step: number; nowKey: number }): string[] {
  if (!isOpenOn(rules, date)) return [];
  return slotsFor(date, rules, rules.schedule, { step: opts.step, duration: opts.duration })
    .filter((t) => (wallKey(`${date}T${t}`) as number) > opts.nowKey && personFree(rules, busy, date, t, opts.duration));
}

// ---------- Izbor osobe ----------

export type Service = { id: string; duration: number; ownerEmployee?: string | null };
export const ownerTakes = (category: string | null | undefined, calendar?: PersonCalendar | null) => calendar?.takes ?? STAFF_PICK_CATEGORIES.has(String(category || ''));

export function durationFor(person: Person, service: Service): number {
  const own = person.id === OWNER || !service.id ? null : offerFor(person, service.id, service.ownerEmployee).duration;
  return own ? bookingMinutes(own, service.duration) : service.duration;
}
// Ko radi uslugu. Vlasnik radi sve osim usluge koju je uposlenik dodao sam.
export function peopleFor(people: Person[], service: Service | null): Person[] {
  if (!service?.id) return people; // usluga još nije izabrana
  return people.filter((p) => (p.id === OWNER ? !service.ownerEmployee : offerFor(p, service.id, service.ownerEmployee).ok));
}

export type Crew = { firm: FirmHours; people: Person[] };

// Ko može uzeti termin u to vrijeme. Prvo ko radi po osnovnoj cijeni (tu cijenu klijent vidi kod "Bilo ko"),
// pa ko tog dana ima manje termina, pa redoslijed iz panela.
export function freePeople(crew: Crew, service: Service, date: string, time: string, busy: Record<string, Range[]>): Person[] {
  const day = wallKey(`${date}T00:00`) as number;
  const load = (id: string) => (busy[id] || []).filter(([a]) => a >= day && a < day + 1440).length;
  const pricey = (p: Person) => (p.id !== OWNER && offerFor(p, service.id, service.ownerEmployee).price !== null ? 1 : 0);
  return peopleFor(crew.people, service)
    .filter((p) => personFree(rulesFor(crew.firm, p.calendar), busy[p.id], date, time, durationFor(p, service)))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => pricey(a.p) - pricey(b.p) || load(a.p.id) - load(b.p.id) || a.i - b.i)
    .map((x) => x.p);
}

// Slobodna vremena koja klijent vidi: jedna osoba, ili "Bilo ko" (vrijeme je slobodno čim je bar neko slobodan).
export function freeTimes(crew: Crew, who: string, service: Service, date: string, busy: Record<string, Range[]>, opts: { step: number; nowKey: number }): string[] {
  const all = peopleFor(crew.people, service);
  const list = who && who !== ANYONE ? all.filter((p) => p.id === who) : all;
  const times = new Set<string>();
  for (const p of list) {
    for (const t of personTimes(rulesFor(crew.firm, p.calendar), busy[p.id], date, { duration: durationFor(p, service), step: opts.step, nowKey: opts.nowKey })) times.add(t);
  }
  return [...times].sort();
}

// Stranica firme (web i aplikacija isto): podaci iz /api/business-profile.
export type PublicCrew = { on: boolean; firm: FirmHours; people: Person[]; ownerCalendar: PersonCalendar | null };
export function publicCrew(firm: FirmHours, api: { per_person?: unknown; owner_takes?: unknown; owner?: { name?: string; calendar?: unknown } | null; employees?: { id: string; name: string; calendar?: unknown; services?: EmployeeOffer[] | null }[] | null }): PublicCrew {
  const ownerCalendar = normalizeCalendar(api.owner?.calendar);
  if (api.per_person !== true) return { on: false, firm, people: [], ownerCalendar: null };
  return {
    on: true, firm, ownerCalendar,
    people: [
      ...(api.owner_takes === true ? [{ id: OWNER, name: api.owner?.name || '', calendar: ownerCalendar, services: null }] : []),
      ...(api.employees || []).map((e) => ({ id: e.id, name: e.name, calendar: normalizeCalendar(e.calendar), services: e.services })),
    ],
  };
}
// Slobodna vremena za klijenta. Bez kalendara po osobi gleda se cijela firma, kao i do sada.
export function publicTimes(crew: PublicCrew, who: string, service: Service, date: string, busy: Record<string, Range[]>, opts: { step: number; nowKey: number }): string[] {
  if (!crew.on) return personTimes(rulesFor(crew.firm, null), Object.values(busy).flat(), date, { duration: service.duration, ...opts });
  // Uslugu koju ne radi niko od onih koji primaju termine radi vlasnik (server isto).
  const people = !service.id || peopleFor(crew.people, service).length ? crew.people : [{ id: OWNER, name: '', calendar: crew.ownerCalendar, services: null }];
  return freeTimes({ firm: crew.firm, people }, who || ANYONE, service, date, busy, opts);
}
export const publicOpenOn = (crew: PublicCrew, who: string, date: string) => (crew.on
  ? crew.people.some((p) => (!who || who === ANYONE || p.id === who) && isOpenOn(rulesFor(crew.firm, p.calendar), date))
  : isOpenOn(rulesFor(crew.firm, null), date));
// Ko je sada na odmoru, i do kada (id osobe -> datum).
export function publicAway(crew: PublicCrew, today: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (crew.on) for (const p of crew.people) { const d = awayUntil(rulesFor(crew.firm, p.calendar), today); if (d) out[p.id] = d; }
  return out;
}

// ---------- Izmjene iz panela (vlasnik za bilo koga, uposlenik samo za sebe) ----------

export type CalendarChange =
  | { action: 'week'; week: PersonWeek | null }
  | { action: 'close'; dates: string[] }
  | { action: 'open'; dates: string[] }
  | { action: 'block'; block: DayBlock }
  | { action: 'unblock'; block: DayBlock }
  | { action: 'takes'; takes: boolean };

export function parseCalendarChange(raw: unknown): { ok: true; change: CalendarChange } | { ok: false; error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (b.action === 'week') {
    if (b.week === null) return { ok: true, change: { action: 'week', week: null } };
    const week = normalizeWeek(b.week);
    return week ? { ok: true, change: { action: 'week', week } } : { ok: false, error: 'Radno vrijeme nije ispravno. Kraj mora biti poslije početka i bar jedan dan uključen.' };
  }
  if (b.action === 'close' || b.action === 'open') {
    if (!Array.isArray(b.dates) || !b.dates.length || b.dates.length > MAX_CLOSED || !b.dates.every(validDate)) return { ok: false, error: 'Izabrani dani nisu ispravni.' };
    return { ok: true, change: { action: b.action, dates: uniqueDates(b.dates) } };
  }
  if (b.action === 'block' || b.action === 'unblock') {
    const block = validDate((b.block as DayBlock | undefined)?.date) ? normalizeSchedule({ blocks: [b.block] })?.blocks?.[0] : undefined;
    return block ? { ok: true, change: { action: b.action, block } } : { ok: false, error: 'Izaberite datum i sate. Kraj mora biti poslije početka.' };
  }
  if (b.action === 'takes' && typeof b.takes === 'boolean') return { ok: true, change: { action: 'takes', takes: b.takes } };
  return { ok: false, error: 'Zahtjev nije važeći.' };
}

const sameBlock = (a: DayBlock, b: DayBlock) => a.date === b.date && a.start === b.start && a.end === b.end;
export function changeDates(list: string[], change: CalendarChange): string[] {
  if (change.action === 'close') return uniqueDates([...list, ...change.dates]);
  if (change.action === 'open') return list.filter((d) => !change.dates.includes(d));
  return list;
}
export function changeBlocks(list: DayBlock[], change: CalendarChange): DayBlock[] {
  if (change.action === 'block') return [...list.filter((x) => !sameBlock(x, change.block)), change.block].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  if (change.action === 'unblock') return list.filter((x) => !sameBlock(x, change.block));
  return list;
}
// Stari odmor i stari zaključani sati (prije mjesec dana) se usput izbace, da lista ne raste.
export function applyCalendarChange(current: PersonCalendar | null, change: CalendarChange, today: string): PersonCalendar | null {
  const old = addDays(today, -31);
  const cal = current || {};
  return normalizeCalendar({
    week: change.action === 'week' ? change.week : cal.week,
    closed: changeDates(cal.closed || [], change).filter((d) => d >= old),
    blocks: changeBlocks(cal.blocks || [], change).filter((x) => x.date >= old),
    takes: change.action === 'takes' ? change.takes : cal.takes,
  });
}

// Termini koji već postoje u danima ili satima koje neko zaključava (ništa se ne otkazuje samo).
export function bookingsInside<T extends TakenRow>(rows: T[], change: CalendarChange, person: string | null, now = Date.now()): T[] {
  const nowKey = wallNow(now).key;
  return rows.filter((r) => {
    if (person !== null && personOf(r) !== person) return false;
    if (['cancelled', 'expired', 'completed'].includes(statusKind(r.status)) || isExpiredPending(r, now)) return false;
    const s = wallKey(r.reservation_date);
    if (s === null || s < nowKey) return false;
    if (change.action === 'close') return change.dates.includes(String(r.reservation_date).slice(0, 10));
    if (change.action !== 'block') return false;
    const day = wallKey(`${change.block.date}T00:00`) as number;
    return s < day + (toMin(change.block.end) as number) && s + durationOf(r.duration_minutes) > day + (toMin(change.block.start) as number);
  }).sort((a, b) => String(a.reservation_date).localeCompare(String(b.reservation_date)));
}

// Uzastopni dani kao jedan red: "10.01. – 17.01.".
export function dateRanges(dates: string[]): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const d of uniqueDates(dates)) {
    const last = out[out.length - 1];
    if (last && addDays(last.to, 1) === d) last.to = d;
    else out.push({ from: d, to: d });
  }
  return out;
}

// Dan osobe za kalendar vlasnika: kada radi i šta je zatvoreno (minute od ponoći). null = taj dan ne radi.
export function dayShape(rules: DayRules, date: string): { from: number; to: number; off: Range[] } | null {
  if (!isOpenOn(rules, date)) return null;
  const { from, to } = hoursFor(date, rules, rules.schedule);
  return { from, to, off: blockedFor(date, rules.schedule).filter(([a, b]) => b > from && a < to).map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as Range) };
}
