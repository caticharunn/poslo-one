// Uposlenici firme: zajednička pravila za server, web i aplikaciju.
// Isti fajl je u mobile/src/shared/employees.ts (provjerava ga mobilni workflow).

export const MAX_EMPLOYEES = 20;

export type PublicEmployee = { id: string; name: string; title: string | null };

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
