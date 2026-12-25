import type { SupabaseClient } from '@supabase/supabase-js';
import { sarajevoToday } from './reservationFlow';
import { serviceMinutes } from './duration';
import { discountedPrice, remainingTimes } from './waitlistRules';
import { loadCrews } from './peopleData';
import { busyByPerson, freePeople } from './people';

export type PublicOffer = {
  id: string;
  service_id: string;
  service_name: string;
  discount_pct: number | null;
  price: number | null;
  new_price: number | null;
  times: string[];
  business: { name: string; slug: string; city: string; logo_url: string | null };
};

type OfferRow = { id: string; business_id: string; service_id: string; service_name: string; offer_date: string; times: string[]; discount_pct: number | null; notified_at?: string | null };

// Današnje ponude s vremenima koja su još slobodna i u budućnosti (prazne se ne vraćaju).
export async function loadOffers(admin: SupabaseClient, opts: { businessId?: string; now?: number } = {}): Promise<(PublicOffer & { business_id: string; notified: boolean })[]> {
  const now = opts.now ?? Date.now();
  const today = sarajevoToday(now);
  let q = admin.from('last_minute_offers').select('id, business_id, service_id, service_name, offer_date, times, discount_pct, notified_at').eq('offer_date', today).is('removed_at', null);
  if (opts.businessId) q = q.eq('business_id', opts.businessId);
  const { data: offers, error } = await q.limit(200);
  if (error || !offers?.length) return [];
  const rows = offers as OfferRow[];
  const bizIds = Array.from(new Set(rows.map((o) => o.business_id)));
  const svcIds = Array.from(new Set(rows.map((o) => o.service_id)));
  const [bizRes, svcRes, resRes, crews] = await Promise.all([
    admin.from('businesses').select('id, name, slug, city, logo_url, status, is_active').in('id', bizIds),
    admin.from('services').select('id, price, price_on_request, duration, employee_id, details').in('id', svcIds),
    admin.from('reservations').select('id, business_id, reservation_date, duration_minutes, status, created_at, employee_id')
      .in('business_id', bizIds).gte('reservation_date', today + 'T00:00').lte('reservation_date', today + 'T23:59:59'),
    loadCrews(admin, bizIds),
  ]);
  const biz = new Map((bizRes.data || []).filter((b) => b.status === 'active' && b.is_active !== false).map((b) => [b.id, b]));
  const svc = new Map((svcRes.data || []).map((s) => [s.id, s]));
  const out: (PublicOffer & { business_id: string; notified: boolean })[] = [];
  for (const o of rows) {
    const b = biz.get(o.business_id);
    const s = svc.get(o.service_id);
    if (!b || !s) continue;
    const taken = (resRes.data || []).filter((r) => r.business_id === o.business_id);
    const minutes = serviceMinutes(s.duration, (s as { details?: unknown }).details, 60);
    const crew = crews.get(o.business_id);
    // Kalendar po osobi: vrijeme je slobodno dok je bar jedna osoba koja radi uslugu slobodna.
    const busy = crew?.perPerson ? busyByPerson(taken, now) : null;
    const times = remainingTimes({ ...o, duration_minutes: minutes }, busy ? [] : taken, now)
      .filter((t) => !busy || freePeople(crew!, { id: String(s.id), duration: minutes, ownerEmployee: s.employee_id }, today, t, busy).length > 0);
    if (!times.length) continue;
    const price = s.price_on_request ? null : discountedPrice(s.price, null);
    out.push({
      id: o.id, business_id: o.business_id, service_id: o.service_id, service_name: o.service_name,
      discount_pct: price === null ? null : o.discount_pct, price, new_price: price === null ? null : discountedPrice(s.price, o.discount_pct),
      times, notified: !!o.notified_at,
      business: { name: b.name, slug: b.slug, city: b.city || '', logo_url: b.logo_url || null },
    });
  }
  return out;
}
