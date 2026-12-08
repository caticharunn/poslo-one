// Smještaj (vile i apartmani): brojke za kontrolnu ploču i kalendar zauzetosti. Bez baze, da se može testirati.

export type StayRes = {
  id?: string;
  reservation_date?: string | null;
  duration_minutes?: number | string | null;
  status?: string | null;
  service_name?: string | null;
  price?: string | number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const INACTIVE = ['otkazano', 'cancelled', 'canceled', 'isteklo', 'expired'];
const norm = (v: unknown) => String(v ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

export const isActiveStay = (r: StayRes) => !INACTIVE.includes(norm(r.status));

export function parseKm(value: unknown) {
  let s = String(value ?? '').replace(/[^\d,.-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

// Dolazak, odlazak (dan) i broj noći jednog boravka.
export function stayRange(r: StayRes): { checkIn: string; checkOut: string; nights: number } | null {
  const raw = String(r.reservation_date ?? '');
  const checkIn = raw.slice(0, 10);
  if (!DATE_RE.test(checkIn)) return null;
  const minutes = Number(r.duration_minutes);
  const startMin = Number(raw.slice(11, 13) || 0) * 60 + Number(raw.slice(14, 16) || 0);
  const nights = Number.isFinite(minutes) && minutes > 0 ? Math.max(1, Math.floor((startMin + minutes - 1) / 1440)) : 1;
  return { checkIn, checkOut: addDays(checkIn, nights), nights };
}

// Za svaku jedinicu: koje noći su zauzete i kojim boravkom (za kalendar).
export function occupancyMap(rows: StayRes[]) {
  const map = new Map<string, Map<string, StayRes>>();
  for (const r of rows) {
    if (!isActiveStay(r)) continue;
    const range = stayRange(r);
    if (!range) continue;
    const unit = String(r.service_name ?? '').trim() || 'Smještaj';
    if (!map.has(unit)) map.set(unit, new Map());
    for (let i = 0; i < range.nights; i += 1) map.get(unit)!.set(addDays(range.checkIn, i), r);
  }
  return map;
}

export function stayStats(rows: StayRes[], units: string[], today: string) {
  const active = rows.filter(isActiveStay);
  const ranges = active.map((r) => ({ r, range: stayRange(r) })).filter((x): x is { r: StayRes; range: NonNullable<ReturnType<typeof stayRange>> } => Boolean(x.range));
  const month = today.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const unitList = units.length ? units : [...new Set(ranges.map((x) => String(x.r.service_name ?? '').trim() || 'Smještaj'))];
  const occ = occupancyMap(active);
  let busyNights = 0;
  for (const unit of unitList) {
    const nights = occ.get(unit);
    if (!nights) continue;
    for (const k of nights.keys()) if (k.startsWith(month)) busyNights += 1;
  }
  const capacity = unitList.length * daysInMonth;
  const revenueMonth = ranges.filter((x) => x.range.checkIn.startsWith(month)).reduce((s, x) => s + parseKm(x.r.price), 0);
  const arrivals = ranges.filter((x) => x.range.checkIn === today).map((x) => x.r);
  const departures = ranges.filter((x) => x.range.checkOut === today).map((x) => x.r);
  const tomorrow = addDays(today, 1);
  const arrivalsTomorrow = ranges.filter((x) => x.range.checkIn === tomorrow).map((x) => x.r);
  const upcoming = ranges
    .filter((x) => x.range.checkIn > today)
    .sort((a, b) => a.range.checkIn.localeCompare(b.range.checkIn))
    .slice(0, 6)
    .map((x) => ({ ...x.r, ...x.range }));
  const inHouse = ranges.filter((x) => x.range.checkIn <= today && x.range.checkOut > today).length;
  return {
    arrivals,
    departures,
    arrivalsTomorrow,
    upcoming,
    inHouse,
    occupancy: capacity ? Math.round((busyNights / capacity) * 100) : 0,
    revenueMonth,
    units: unitList,
  };
}
