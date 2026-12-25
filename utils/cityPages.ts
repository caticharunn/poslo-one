import { createClient } from '@supabase/supabase-js';
import { getCatalogBusinesses } from './catalogData';
import { categoryOf } from './catalog';
import { citySlug, firstFreeSlots, type FirstFree } from './freeSlots';
import { loadCrews } from './peopleData';
import { personOf, rulesFor } from './people';
import { bookingMinutes } from './duration';
import { isStayCategory } from './stay';
import { retryFetch } from './supabaseRetryFetch';
import { PARTNER_LOGOS } from './partnerLogos';

// Stranice "djelatnost u gradu" (npr. /katalog/dubinsko-ciscenje/mostar) za Google.
// Postoje samo tamo gdje je bar jedna stvarna firma iz javnog kataloga (bez demo i skrivenih firmi).

export type CityPage = { category: string; city: string; citySlug: string; count: number };

export async function getCityPages(): Promise<CityPage[]> {
  const list = (await getCatalogBusinesses()) || [];
  const pages = new Map<string, CityPage>();
  for (const b of list) {
    const city = b.city.trim();
    const cs = citySlug(city);
    if (!city || !cs) continue;
    const key = `${b.category}/${cs}`;
    const cur = pages.get(key) || { category: b.category, city, citySlug: cs, count: 0 };
    cur.count += 1;
    pages.set(key, cur);
  }
  return [...pages.values()].sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

export type CityFirm = {
  slug: string;
  name: string;
  logo: string;
  address: string;
  rating?: number;
  reviews?: number;
  fromPrice: number | null;
  mode: 'slots' | 'stay' | 'inquiry';
  free: FirstFree;
};

export async function getCityFirms(category: string, cs: string): Promise<{ city: string; firms: CityFirm[] } | null> {
  const catalog = ((await getCatalogBusinesses()) || []).filter((b) => b.category === category && citySlug(b.city) === cs);
  if (!catalog.length) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const slugs = catalog.map((b) => b.slug);
  const { data: rows } = await admin
    .from('businesses')
    .select('id, slug, address, category, work_start, work_end, work_days, closed_dates, schedule')
    .in('slug', slugs);
  const biz = rows || [];
  const ids = biz.map((b) => b.id);
  const since = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const [{ data: services }, { data: taken }, crews] = await Promise.all([
    admin.from('services').select('business_id, duration, price, price_on_request').in('business_id', ids),
    // Samo ono što treba za zauzetost (bez imena i kontakata klijenata).
    admin.from('reservations').select('business_id, reservation_date, duration_minutes, status, created_at, employee_id').in('business_id', ids).gte('reservation_date', since),
    loadCrews(admin, ids).catch(() => null),
  ]);
  const firms: CityFirm[] = catalog.map((c) => {
    const b = biz.find((x) => x.slug === c.slug);
    const svc = (services || []).filter((s) => s.business_id === b?.id);
    const prices = svc.filter((s) => !s.price_on_request && Number(s.price) > 0).map((s) => Number(s.price));
    const durations = svc.map((s) => bookingMinutes(s.duration, 30));
    const cat = categoryOf(b?.category);
    const inquiry = ['gradjevina-i-radovi', 'solarni-sistemi'].includes(cat) || (svc.length > 0 && svc.every((s) => s.price_on_request));
    const mode: CityFirm['mode'] = isStayCategory(cat) ? 'stay' : inquiry ? 'inquiry' : 'slots';
    // Kalendar po osobi: prvi slobodan termin kod bilo koga.
    function firstFree(minutes: number): FirstFree {
      const rows = (taken || []).filter((t) => t.business_id === b!.id);
      const crew = crews?.get(b!.id);
      if (!crew?.perPerson) return firstFreeSlots({ ...b!, category: cat }, rows, minutes);
      const all = crew.people.map((p) => firstFreeSlots({ ...rulesFor(crew.firm, p.calendar), category: cat }, rows.filter((r) => personOf(r) === p.id), minutes)).filter((x): x is NonNullable<FirstFree> => !!x);
      const date = all.map((x) => x.date).sort()[0];
      return date ? { date, times: [...new Set(all.filter((x) => x.date === date).flatMap((x) => x.times))].sort().slice(0, 3) } : null;
    }
    const free = mode === 'slots' && b
      ? firstFree(durations.length ? Math.min(...durations) : 30)
      : null;
    return {
      slug: c.slug,
      name: c.name,
      logo: c.logo_url || PARTNER_LOGOS[c.slug] || '',
      address: (b?.address || '').trim(),
      rating: c.rating,
      reviews: c.reviews,
      fromPrice: prices.length ? Math.min(...prices) : null,
      mode,
      free,
    };
  });
  // Prvo firme sa slobodnim terminom danas, pa po ocjeni.
  firms.sort((a, b) => Number(!!b.free) - Number(!!a.free) || (a.free?.date || '').localeCompare(b.free?.date || '') || (b.rating || 0) - (a.rating || 0));
  return { city: catalog[0].city.trim(), firms };
}
