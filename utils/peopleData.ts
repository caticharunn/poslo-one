import type { SupabaseClient } from '@supabase/supabase-js';
import { categoryOf } from './catalog';
import { isStayCategory } from './stay';
import { OWNER, normalizeCalendar, ownerTakes, type Crew, type FirmHours, type Person, type PersonCalendar } from './people';
import type { EmployeeOffer } from './employees';

// Ko radi u firmi i kada (kalendar po osobi). perPerson je uključen samo kad:
//  * baza ima nove kolone (migracija 20261225_person_calendar je primijenjena), i
//  * firma ima bar jednog aktivnog uposlenika, i nije smještaj.
// U svim ostalim slučajevima firma radi kao do sada: jedan kalendar za cijelu firmu.
export type FirmCrew = Crew & {
  perPerson: boolean;
  category: string;
  ownerCalendar: PersonCalendar | null;
  staff: (Person & { active: boolean; title: string | null })[];
  // Svi koji primaju termine (za "Bilo ko" i izbor osobe).
  people: Person[];
};

const missingColumn = (e: { code?: string } | null) => e?.code === '42703' || e?.code === 'PGRST204';

type BizRow = FirmHours & { id: string; category: string | null; owner_calendar?: unknown };
const BIZ = 'id, category, work_start, work_end, work_days, closed_dates, schedule';

export async function loadCrews(admin: SupabaseClient, ids: string[]): Promise<Map<string, FirmCrew>> {
  const out = new Map<string, FirmCrew>();
  if (!ids.length) return out;
  let enabled = true;
  const read = (columns: string) => admin.from('businesses').select(columns).in('id', ids);
  let bizRes = await read(BIZ + ', owner_calendar');
  if (missingColumn(bizRes.error)) {
    enabled = false;
    bizRes = await read(BIZ);
  }
  if (bizRes.error) throw bizRes.error;
  const biz = (bizRes.data || []) as unknown as BizRow[];
  type StaffRow = { id: string; business_id: string; name: string; title: string | null; active: boolean; calendar?: unknown };
  let staff: StaffRow[] = [];
  const offers = new Map<string, EmployeeOffer[]>();
  if (enabled) {
    const staffRes = await admin.from('employees').select('id, business_id, name, title, active, calendar').in('business_id', ids).order('sort', { ascending: true }).order('created_at', { ascending: true });
    if (staffRes.error) throw staffRes.error;
    staff = (staffRes.data || []) as StaffRow[];
    if (staff.length) {
      const offerRes = await admin.from('employee_services').select('employee_id, service_id, price, duration').in('employee_id', staff.map((s) => s.id));
      if (offerRes.error) throw offerRes.error;
      for (const o of offerRes.data || []) {
        const key = String(o.employee_id);
        offers.set(key, [...(offers.get(key) || []), { service_id: String(o.service_id), price: o.price == null ? null : Number(o.price), duration: o.duration }]);
      }
    }
  }
  for (const b of biz) {
    const category = categoryOf(b.category);
    const all = staff.filter((s) => s.business_id === b.id).map((s) => ({ id: String(s.id), name: s.name, title: s.title, active: s.active !== false, calendar: normalizeCalendar(s.calendar), services: offers.get(String(s.id)) || null }));
    const active = all.filter((s) => s.active);
    const ownerCalendar = normalizeCalendar(b.owner_calendar);
    const perPerson = enabled && active.length > 0 && !isStayCategory(category);
    const people: Person[] = [...(!active.length || ownerTakes(category, ownerCalendar) ? [{ id: OWNER, name: '', calendar: ownerCalendar, services: null }] : []), ...active];
    out.set(b.id, { perPerson, category, firm: { work_start: b.work_start, work_end: b.work_end, work_days: b.work_days, closed_dates: b.closed_dates, schedule: b.schedule }, ownerCalendar, staff: all, people });
  }
  return out;
}

export async function loadCrew(admin: SupabaseClient, businessId: string): Promise<FirmCrew | null> {
  return (await loadCrews(admin, [businessId])).get(businessId) || null;
}
