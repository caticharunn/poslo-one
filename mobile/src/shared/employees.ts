// Uposlenici firme: zajednička pravila za server, web i aplikaciju.
// Isti fajl je u mobile/src/shared/employees.ts (provjerava ga mobilni workflow).

export const MAX_EMPLOYEES = 20;

// Usluga koju uposlenik radi; price/duration null = osnovna cijena/trajanje usluge.
export type EmployeeOffer = { service_id: string; price: number | null; duration: string | null };
// services: lista usluga koje radi; null ili prazno = radi sve usluge po osnovnoj cijeni.
// calendar: radno vrijeme i odmor te osobe (utils/people.ts), samo kad firma ima kalendar po osobi.
export type PublicEmployee = { id: string; name: string; title: string | null; photo?: string | null; services?: EmployeeOffer[] | null; calendar?: unknown };

// Djelatnosti gdje klijent bira kod koga ide (izbor stoji iznad usluga, vlasnik je uvijek prvi).
export const STAFF_PICK_CATEGORIES = new Set(['beauty-saloni', 'dubinsko-ciscenje', 'agencije-za-ciscenje', 'zdravlje-i-terapije']);

// owner: ako je usluga uposlenikova (services.employee_id), radi je samo taj uposlenik, po cijeni usluge.
export function offerFor(employee: { id?: string; services?: EmployeeOffer[] | null } | null | undefined, serviceId: string, owner?: string | null): { ok: boolean; price: number | null; duration: string | null } {
  if (owner) return { ok: !!employee && employee.id === owner, price: null, duration: null };
  const list = employee?.services;
  if (!list || !list.length) return { ok: true, price: null, duration: null };
  const hit = list.find((o) => o.service_id === serviceId);
  if (!hit) return { ok: false, price: null, duration: null };
  const price = hit.price == null || !Number.isFinite(Number(hit.price)) ? null : Number(hit.price);
  return { ok: true, price, duration: hit.duration ? String(hit.duration) : null };
}

// Usluga koju je uposlenik sam dodao: naziv, cijena (prazno = na upit), trajanje, opis.
export function cleanOwnService(raw: unknown): { name: string; price: number | null; duration: string | null; description: string | null } | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().slice(0, 150) : '';
  if (!name) return null;
  let price: number | null = null;
  if (o.price !== null && o.price !== undefined && o.price !== '') {
    price = Number(String(o.price).replace(',', '.'));
    if (!Number.isFinite(price) || price < 0 || price > 100000) return null;
    price = Math.round(price * 100) / 100;
  }
  const duration = typeof o.duration === 'string' && o.duration.trim() ? o.duration.trim().slice(0, 20) : null;
  const description = typeof o.description === 'string' && o.description.trim() ? o.description.trim().slice(0, 1000) : null;
  return { name, price, duration, description };
}

// Ponude iz preglednika: samo usluge te firme, cijena 0–100000, trajanje do 20 znakova, bez duplikata.
export function cleanOffers(raw: unknown, serviceIds: string[]): EmployeeOffer[] | null {
  if (!Array.isArray(raw)) return null;
  const out: EmployeeOffer[] = [];
  for (const item of raw.slice(0, 500)) {
    if (!item || typeof item !== 'object') return null;
    const o = item as Record<string, unknown>;
    const id = typeof o.service_id === 'string' ? o.service_id : '';
    if (!serviceIds.includes(id) || out.some((x) => x.service_id === id)) return null;
    let price: number | null = null;
    if (o.price !== null && o.price !== undefined && o.price !== '') {
      price = Number(String(o.price).replace(',', '.'));
      if (!Number.isFinite(price) || price < 0 || price > 100000) return null;
      price = Math.round(price * 100) / 100;
    }
    const duration = typeof o.duration === 'string' && o.duration.trim() ? o.duration.trim().slice(0, 20) : null;
    out.push({ service_id: id, price, duration });
  }
  return out;
}

const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

export const cleanEmployeeName = (value: unknown) => clean(value, 60);
export const cleanEmployeeTitle = (value: unknown) => clean(value, 60) || null;

// Inicijali za krug s imenom: "Amar Hodžić" -> "AH", "Lejla" -> "LE".
export function employeeInitials(name: string) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('bs');
  return (parts[0][0] + parts[parts.length - 1][0]).toLocaleUpperCase('bs');
}

// Boja kruga po imenu (stalna za isto ime), bez potrebe da je vlasnik bira.
const COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#6366f1'];
export function employeeColor(id: string) {
  let h = 0;
  for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

// Klijent može izabrati samo aktivnog uposlenika te firme; prazno = "Bilo ko".
export function pickEmployeeId(sent: unknown, allowed: { id: string; active?: boolean | null }[]): string | null | false {
  if (sent == null || sent === '') return null;
  if (typeof sent !== 'string') return false;
  return allowed.some((e) => e.id === sent && e.active !== false) ? sent : false;
}

// Panel: uz naziv usluge se prikaže kod koga je termin ("Šišanje · Amar"), bez izmjene u bazi.
// Ako tabela uposlenika nije dostupna, rezervacije se vraćaju nepromijenjene.
type EmployeeRow = { employee_id?: string | null; service_name?: string | null };
type NamesClient = { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => PromiseLike<{ data: { id: string; name: string }[] | null; error: unknown }> } } };
export async function withEmployeeNames<T extends EmployeeRow>(admin: unknown, businessId: string, rows: T[]): Promise<(T & { employee_name?: string })[]> {
  if (!rows.some((r) => r.employee_id)) return rows;
  const { data, error } = await (admin as NamesClient).from('employees').select('id, name').eq('business_id', businessId);
  if (error || !data) return rows;
  const names = new Map(data.map((e) => [e.id, e.name]));
  return rows.map((r) => {
    const name = r.employee_id ? names.get(r.employee_id) : undefined;
    return name ? { ...r, employee_name: name, service_name: `${r.service_name || ''} · ${name}` } : r;
  });
}
