import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_CLOSED, OWNER, applyCalendarChange, changeBlocks, changeDates, normalizeCalendar, parseCalendarChange, wallNow, type CalendarChange } from './people';
import { normalizeSchedule } from './schedule';
import { canEditCatalogData, PLAN_LOCK_MESSAGE } from './plan';

export type ChangeResult = { ok: true; change: CalendarChange; name: string } | { ok: false; status: number; error: string };

// Jedna izmjena kalendara: osoba ('owner' ili uposlenik te firme) ili cijela firma ('firm', samo zaključavanje).
// person dolazi od pozivaoca: vlasnik smije sve u svojoj firmi, a kod uposlenika ga određuje server iz naloga.
export async function saveCalendarChange(admin: SupabaseClient, businessId: string, person: string, raw: unknown): Promise<ChangeResult> {
  const parsed = parseCalendarChange(raw);
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
  const change = parsed.change;
  const biz = await admin.from('businesses').select('plan, created_at, closed_dates, schedule, owner_calendar').eq('id', businessId).maybeSingle();
  if (biz.error?.code === '42703') return { ok: false, status: 409, error: 'Kalendar po osobi još nije uključen.' };
  if (biz.error || !biz.data) return { ok: false, status: 500, error: 'Kalendar nije moguće sačuvati.' };
  if (!canEditCatalogData(biz.data.plan, biz.data.created_at)) return { ok: false, status: 403, error: PLAN_LOCK_MESSAGE };
  const today = wallNow().date;
  const fail = (error: unknown): ChangeResult => {
    console.error('Kalendar nije sačuvan:', error);
    return { ok: false, status: 500, error: 'Kalendar nije moguće sačuvati. Pokušajte ponovo.' };
  };

  if (person === 'firm') {
    const update: Record<string, unknown> = {};
    if (change.action === 'close' || change.action === 'open') {
      const dates = changeDates((biz.data.closed_dates as string[] | null) || [], change);
      if (dates.length > MAX_CLOSED) return { ok: false, status: 400, error: 'Previše zaključanih dana. Prvo otključajte stare.' };
      update.closed_dates = dates;
    } else if (change.action === 'block' || change.action === 'unblock') {
      const s = normalizeSchedule(biz.data.schedule) || {};
      update.schedule = normalizeSchedule({ ...s, blocks: changeBlocks(s.blocks || [], change) });
    } else return { ok: false, status: 400, error: 'Radno vrijeme firme mijenja se u Podacima o firmi.' };
    const { error } = await admin.from('businesses').update(update).eq('id', businessId);
    return error ? fail(error) : { ok: true, change, name: '' };
  }

  if (person === OWNER) {
    const next = applyCalendarChange(normalizeCalendar(biz.data.owner_calendar), change, today);
    const { error } = await admin.from('businesses').update({ owner_calendar: next }).eq('id', businessId);
    return error ? fail(error) : { ok: true, change, name: '' };
  }

  if (change.action === 'takes') return { ok: false, status: 400, error: 'Uposlenika sakrijte u "Uposlenici".' };
  const row = await admin.from('employees').select('id, name, calendar').eq('id', person).eq('business_id', businessId).maybeSingle();
  if (row.error) return fail(row.error);
  if (!row.data) return { ok: false, status: 404, error: 'Uposlenik nije pronađen.' };
  const next = applyCalendarChange(normalizeCalendar(row.data.calendar), change, today);
  const { error } = await admin.from('employees').update({ calendar: next }).eq('id', person).eq('business_id', businessId);
  return error ? fail(error) : { ok: true, change, name: String(row.data.name || '') };
}
