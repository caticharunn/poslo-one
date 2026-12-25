import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getCover, listServicePhotos } from '../../../utils/gallery';
import { retryFetch } from '../../../utils/supabaseRetryFetch';
import { loadCrew } from '../../../utils/peopleData';
import { OWNER } from '../../../utils/people';
import { normalizeSchedule } from '../../../utils/schedule';
import { applyServiceOrder, SERVICE_ORDER_KEY } from '../../../utils/serviceOrder';

export async function GET(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const slug = request.nextUrl.searchParams.get('slug');
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: 'Biznis nije dostupan.' }, { status: 503 });
  }
  if (!slug) return NextResponse.json({ error: 'Slug biznisa nije naveden.' }, { status: 400 });

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const { data: business, error } = await admin
    .from('businesses')
    .select('id, name, category, city, address, phone, work_start, work_end, work_days, closed_dates, logo_url, status, is_active')
    .eq('slug', slug)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Profil biznisa nije moguće učitati.' }, { status: 500 });
  if (!business || business.status !== 'active' || business.is_active === false) {
    return NextResponse.json({ error: 'Biznis nije pronađen.' }, { status: 404 });
  }

  const { data: services, error: servicesError } = await admin
    .from('services')
    .select('id, name, description, duration, price, price_on_request, group_name, employee_id')
    .eq('business_id', business.id)
    .order('created_at', { ascending: true });
  if (servicesError) return NextResponse.json({ error: 'Usluge nije moguće učitati.' }, { status: 500 });

  // Slike usluga i naslovna slika: dva poziva storageu, paralelno.
  // Raspored (pauze, sati po danima) se čita posebno: ako kolona još ne postoji, stranica radi kao prije.
  const [photos, cover, sched, certRow, staff, extra, prefs, crew] = await Promise.all([
    listServicePhotos(admin, business.id),
    getCover(admin, business.id),
    admin.from('businesses').select('schedule').eq('id', business.id).maybeSingle(),
    admin.from('businesses').select('certified').eq('id', business.id).maybeSingle(),
    // Uposlenici (samo aktivni, samo ime i zvanje); ako tabela nije dostupna, stranica radi bez izbora uposlenika.
    admin.from('employees').select('id, name, title, user_id').eq('business_id', business.id).eq('active', true).order('sort', { ascending: true }).order('created_at', { ascending: true }),
    // Sadržaji usluga (WiFi, parking...): ako kolona još ne postoji, stranica radi bez njih.
    admin.from('services').select('id, details').eq('business_id', business.id),
    // Vlasnikov redoslijed usluga (iz postavki se čita samo on, ništa drugo ne ide van).
    admin.from('businesses').select('dashboard_prefs').eq('id', business.id).maybeSingle(),
    // Kalendar po osobi (radno vrijeme i odmor svake osobe). Ako čitanje ne uspije, stranica radi kao prije.
    loadCrew(admin, business.id).catch((e) => { console.error('Kalendar osoba nije učitan:', e); return null; }),
  ]);
  const serviceOrder = prefs.error ? '' : ((prefs.data?.dashboard_prefs as Record<string, string> | null) || {})[SERVICE_ORDER_KEY];
  const details = new Map((extra.error ? [] : extra.data || []).map((r) => [String(r.id), r.details || {}]));
  // Vlasnik i slike (iz "Uredi profil"): greška ovdje ne ruši stranicu, samo nema slike.
  const staffRows = (staff.error ? [] : staff.data || []) as { id: string; name: string; title: string | null; user_id?: string | null }[];
  const ownerRow = await admin.from('profiles').select('id, name').eq('business_id', business.id).order('created_at', { ascending: true }).limit(1).maybeSingle();
  const photoOf = async (uid?: string | null) => {
    if (!uid) return '';
    try {
      const { data } = await admin.auth.admin.getUserById(uid);
      const m = (data?.user?.user_metadata || {}) as Record<string, unknown>;
      const url = String(m.poslo_avatar || m.avatar_url || m.picture || '');
      return url.startsWith('https://') ? url : '';
    } catch { return ''; }
  };
  const [ownerPhoto, ...staffPhotos] = await Promise.all([photoOf(ownerRow.data?.id), ...staffRows.map((e) => photoOf(e.user_id))]);
  const publicStaff = staffRows.map((e, i) => ({ id: e.id, name: e.name, title: e.title, photo: staffPhotos[i] || null, ...(crew?.perPerson ? { calendar: crew.staff.find((p) => p.id === e.id)?.calendar || null } : {}) }));
  const owner = ownerRow.data ? { name: String(ownerRow.data.name || ''), photo: ownerPhoto || null, ...(crew?.perPerson ? { calendar: crew.ownerCalendar } : {}) } : null;
  const schedule = sched.error ? null : normalizeSchedule((sched.data as { schedule?: unknown } | null)?.schedule);
  return NextResponse.json({
    business: { ...business, cover_url: cover?.url || '', schedule, certified: !certRow.error && (certRow.data as { certified?: boolean } | null)?.certified === true },
    services: applyServiceOrder(services || [], serviceOrder).map((s) => ({ ...s, details: details.get(String(s.id)) || {}, photos: (photos[s.id] || []).map((p) => p.url) })),
    employees: await attachOffers(admin, publicStaff),
    owner,
    per_person: !!crew?.perPerson,
    owner_takes: !!crew?.perPerson && crew.people.some((p) => p.id === OWNER),
  });
}
// Uz svakog uposlenika: usluge koje radi i njegova cijena/trajanje (prazno = sve usluge po osnovnoj cijeni).
async function attachOffers(admin: SupabaseClient, staff: { id: string; name: string; title: string | null; photo?: string | null }[]) {
  if (!staff.length) return staff;
  const { data, error } = await admin.from('employee_services').select('employee_id, service_id, price, duration').in('employee_id', staff.map((e) => e.id));
  if (error || !data) return staff;
  return staff.map((e) => ({
    ...e,
    services: (data as { employee_id: string; service_id: string; price: number | null; duration: string | null }[])
      .filter((o) => o.employee_id === e.id)
      .map(({ service_id, price, duration }) => ({ service_id, price: price == null ? null : Number(price), duration })),
  }));
}
