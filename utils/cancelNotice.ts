import type { SupabaseClient } from '@supabase/supabase-js';
import { cancelNoticeMinutes, type NoticeOf } from './reservationRules';
import { FLEX_TAG, isNonrefPrice, normalizeRates } from './stayRates';

type Row = { business_id?: string | null; service_name?: string | null; price?: unknown };

// Do kada klijent može sam otkazati, isto pravilo kao u /api/cancel-appointment:
// minute prije početka (0 = bilo kad), null = ne može sam otkazati, undefined = nije poznato.
export async function loadCancelNotice(admin: SupabaseClient, rows: Row[]): Promise<NoticeOf> {
  const ids = [...new Set(rows.map((r) => r.business_id).filter((x): x is string => !!x))];
  if (!ids.length) return () => undefined;
  const { data, error } = await admin.from('businesses').select('id, cancel_notice_hours').in('id', ids);
  if (error) { console.error('Rok za otkazivanje nije učitan:', error); return () => undefined; }
  const hours = new Map((data || []).map((b) => [String(b.id), b.cancel_notice_hours]));
  const isFlex = (r: Row) => String(r.price || '').toLowerCase().includes(FLEX_TAG);
  const flexIds = [...new Set(rows.filter(isFlex).map((r) => r.business_id).filter((x): x is string => !!x))];
  const flex = new Map<string, number>();
  let flexKnown = true;
  if (flexIds.length) {
    const services = await admin.from('services').select('business_id, name, details').in('business_id', flexIds);
    if (services.error) flexKnown = false;
    for (const s of services.data || []) flex.set(`${s.business_id}|${s.name}`, normalizeRates((s.details as Record<string, unknown> | null)?.rates).flexDays || 0);
  }
  return (raw) => {
    const r = raw as Row;
    if (isNonrefPrice(r.price)) return null;
    if (!r.business_id || !hours.has(r.business_id)) return undefined;
    const base = cancelNoticeMinutes(hours.get(r.business_id));
    if (!isFlex(r)) return base;
    return flexKnown ? Math.max(base, (flex.get(`${r.business_id}|${r.service_name}`) || 0) * 1440) : undefined;
  };
}
