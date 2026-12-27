import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PublicEmployee } from './shared/employees';
import { JOBS_CATEGORIES, STAY_SLUG } from './shared/panelMode';
import { SITE } from './theme';
import { supabase } from './supabase';
import { warmImages } from './CImage';

// Aplikacija koristi iste API rute kao poslo.one, pa su podaci isti na webu, iOS-u i Androidu.

export type CatalogBusiness = { slug: string; name: string; city: string; category: string; logo_url: string; rating?: number; reviews?: number; certified?: boolean; sponsored?: boolean; inquiry?: boolean };

// Šta klijent radi kod firme: zakazuje termin, rezerviše noćenje ili šalje upit (sve usluge "na upit").
export const ctaOf = (b: { category: string; inquiry?: boolean }): 'book' | 'stay' | 'inquiry' =>
  b.category === STAY_SLUG ? 'stay' : b.inquiry || JOBS_CATEGORIES.includes(b.category) ? 'inquiry' : 'book';

export type Service = {
  id: string;
  name: string;
  description: string | null;
  duration: string | null;
  price: number | null;
  price_on_request: boolean | null;
  group_name?: string | null;
  employee_id?: string | null;
  details?: unknown; // sadržaji (WiFi, parking...) i podaci smještaja
  photos: string[];
};

export type BusinessProfile = {
  id: string;
  name: string;
  category: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  work_start: string | null;
  work_end: string | null;
  work_days: string[] | null;
  closed_dates: string[] | null;
  logo_url: string | null;
  cover_url: string;
  schedule: any;
  certified?: boolean;
};

export type MyReservation = {
  id: string;
  service_name: string;
  price: string | number | null;
  reservation_date: string;
  duration_minutes?: number | null;
  status: string;
  business_name: string;
  business_slug: string;
  business_logo: string;
};

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Mobilna veza zna puknuti baš u trenutku slanja (iOS: "Veza s mrežom je prekinuta"), a drugi pokušaj prođe.
// Zato se zahtjev ponovi jednom nakon kratke pauze. Server prepoznaje ponovljen termin i upit, pa nema duplog upisa.
export const NET_ERROR = 'Veza je pukla. Provjerite internet i pokušajte ponovo.';
async function net(url: string, init?: RequestInit, retry = true): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    if (!retry) throw new Error(NET_ERROR);
    await new Promise((r) => setTimeout(r, 800));
    try {
      return await fetch(url, init);
    } catch {
      throw new Error(NET_ERROR);
    }
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((body as any)?.error || 'Greška na serveru. Pokušajte ponovo.') as Error & { code?: string; status?: number };
    err.code = (body as any)?.code;
    err.status = res.status;
    throw err;
  }
  return body as T;
}

const CATALOG_KEY = 'poslo_catalog';
let catalogMemory: CatalogBusiness[] = [];
/** Zadnja lista firmi iz memorije: bez čekanja, za prvi prikaz. */
export const readyCatalog = () => catalogMemory;
/** Ocjena s liste firmi, da na stranici firme stoji odmah (inače naknadno pogura logo i ime). */
export function readyRating(slug: string): { average: number; count: number } | null {
  const b = catalogMemory.find((x) => x.slug === slug);
  return b?.reviews ? { average: Number(b.rating) || 0, count: b.reviews } : null;
}
export async function getCatalog() {
  const r = await json<{ businesses: CatalogBusiness[] }>(await net(`${SITE}/api/catalog`));
  catalogMemory = r.businesses || [];
  AsyncStorage.setItem(CATALOG_KEY, JSON.stringify(catalogMemory)).catch(() => {});
  return catalogMemory;
}

export type BusinessData = { business: BusinessProfile; services: Service[]; employees?: PublicEmployee[]; owner?: { name: string; photo: string | null; calendar?: unknown } | null; per_person?: boolean; owner_takes?: boolean };
// Zadnji učitani profil firme (memorija + telefon): stranica firme se otvori odmah, pa se osvježi sa servera.
const profileMemory = new Map<string, BusinessData>();
const profileKey = (slug: string) => `poslo_profile:${slug}`;
const freshProfiles = new Set<string>(); // već osvježeni sa servera od pokretanja aplikacije
// Ono što se vidi čim se stranica firme otvori: naslovna, logo, lica i prva slika prvih usluga.
function warmFirm(slug: string, d: BusinessData) {
  const b = d.business;
  if (!b) return;
  warmImages([
    b.cover_url, logoOf(b.logo_url, slug), d.owner?.photo, ...(d.employees || []).map((e) => e?.photo),
    ...(d.services || []).slice(0, 4).map((s) => (Array.isArray(s.photos) ? s.photos[0] : '')),
  ]);
}
/** Pri pokretanju: zadnja lista i profili firmi s telefona u memoriju, prije nego se pokaže prvi ekran. */
export async function warmFirms() {
  try {
    const raw = await AsyncStorage.getItem(CATALOG_KEY);
    const list = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(list)) return;
    if (!catalogMemory.length) catalogMemory = list;
    const rows = await AsyncStorage.multiGet(list.slice(0, 40).map((b: CatalogBusiness) => profileKey(b.slug)));
    rows.forEach(([, v], i) => {
      const slug = list[i].slug;
      if (!v || profileMemory.has(slug)) return;
      try {
        const d = JSON.parse(v) as BusinessData;
        if (!d?.business) return;
        profileMemory.set(slug, d);
        if (i < 8) warmFirm(slug, d);
      } catch {}
    });
  } catch {}
}
export async function getBusiness(slug: string) {
  const data = await json<BusinessData>(await net(`${SITE}/api/business-profile?slug=${encodeURIComponent(slug)}`));
  profileMemory.set(slug, data);
  freshProfiles.add(slug);
  warmFirm(slug, data);
  AsyncStorage.setItem(profileKey(slug), JSON.stringify(data)).catch(() => {});
  return data;
}
/** Profil koji je već u memoriji (učitan s liste): bez čekanja, za prvi prikaz. */
export const readyBusiness = (slug: string): BusinessData | null => profileMemory.get(slug) || null;
export async function cachedBusiness(slug: string): Promise<BusinessData | null> {
  const mem = profileMemory.get(slug);
  if (mem) return mem;
  try {
    const raw = await AsyncStorage.getItem(profileKey(slug));
    if (!raw) return null;
    const data = JSON.parse(raw) as BusinessData;
    if (!data?.business) return null;
    profileMemory.set(slug, data);
    return data;
  } catch { return null; }
}
// Unaprijed učita profile firmi s liste (bez greške ako ne uspije).
export function prefetchBusinesses(slugs: string[]) {
  for (const slug of slugs.slice(0, 8)) if (slug && !freshProfiles.has(slug)) getBusiness(slug).catch(() => {});
}

export type TakenRow = { reservation_date?: string; duration_minutes?: number; status?: string; service_name?: string; employee_id?: string | null };

export async function getTaken(slug: string) {
  const r = await json<{ data: TakenRow[] }>(await net(`${SITE}/api/narudzbe?business=${encodeURIComponent(slug)}`));
  return r.data || [];
}

export async function book(input: { slug: string; service: Service; date: string; time: string; durationMinutes: number; employeeId?: string; lang?: 'bs' | 'en' }) {
  const r = await json<{ data?: { id: string; status?: string; price?: string | number | null }[] }>(
    await net(`${SITE}/api/narudzbe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({
        business_slug: input.slug,
        service_id: input.service.id,
        service_name: input.service.name,
        reservation_date: `${input.date}T${input.time}:00`,
        duration_minutes: input.durationMinutes,
        ...(input.employeeId ? { employee_id: input.employeeId } : {}),
        lang: input.lang || 'bs',
        status: 'Na čekanju',
      }),
    }),
  );
  return r.data?.[0];
}

export async function getMyReservations() {
  const r = await json<{ data: MyReservation[] }>(await net(`${SITE}/api/moje-rezervacije`, { headers: await authHeader() }));
  return r.data || [];
}

export async function cancelReservation(id: string) {
  return json(
    await net(`${SITE}/api/moje-rezervacije`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ id }),
    }, false),
  );
}

export type Review = { id: string; rating: number; comment: string | null; author_name: string | null; owner_reply: string | null; created_at: string };

export async function getReviews(slug: string) {
  const r = await json<any>(await net(`${SITE}/api/reviews?slug=${encodeURIComponent(slug)}`));
  return { reviews: (r.reviews || []) as Review[], average: Number(r.average) || 0, count: Number(r.count) || 0 };
}

// Logotipi: relativne putanje su na poslo.one; dvije partnerske firme imaju ugrađen logo (isto kao web).
const PARTNER_LOGOS: Record<string, string> = {
  'dubinsko-catic': '/partners/dubinsko-catic.jpg',
  'sun-solution-mostar': '/partners/sun-solution.jpg',
};

export function logoOf(url: string | null | undefined, slug?: string | null): string {
  const u = url || (slug ? PARTNER_LOGOS[slug] : '') || '';
  if (!u) return '';
  return u.startsWith('/') ? `${SITE}${u}` : u;
}

export type OwnerSummary = { name: string; logo: string | null; slug: string; today: number; newInquiries: number; jobs?: boolean; stay?: boolean; state?: 'active' | 'pending' | 'expired' };

// Kartica "Tvoj biznis" na početnoj (isti API kao na webu); null ako korisnik nema firmu.
export async function ownerSummary(): Promise<OwnerSummary | null> {
  const headers = await authHeader();
  if (!headers.Authorization) return null;
  const res = await net(`${SITE}/api/dashboard/summary`, { headers });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error('summary');
  return (await res.json()) as OwnerSummary;
}

// Termini prijavljenog korisnika (za "Moji termini" na stranici firme), isto kao na webu.
export type CustomerReservation = { id: string; business_id?: string; service_name: string; price: number; reservation_date: string; duration_minutes?: number; status: string; customer_phone?: string };
export async function customerReservations(): Promise<CustomerReservation[]> {
  const headers = await authHeader();
  if (!headers.Authorization) return [];
  const r = await json<{ reservations: CustomerReservation[] }>(await net(`${SITE}/api/customer/reservations`, { headers }));
  return r.reservations || [];
}

export async function cancelAppointment(id: string) {
  return json(await net(`${SITE}/api/cancel-appointment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ id }),
  }, false));
}

export async function sendInquiry(body: Record<string, string>) {
  return json<{ success?: boolean; error?: string }>(await net(`${SITE}/api/business-inquiry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify(body),
  }));
}

export type ReviewsData = { reviews: Review[]; average: number; count: number; signedIn?: boolean; canReview?: boolean; mine?: { rating: number; comment: string | null } | null; unavailable?: boolean };
export async function reviewsFor(slug: string): Promise<ReviewsData> {
  return json<ReviewsData>(await net(`${SITE}/api/reviews?slug=${encodeURIComponent(slug)}`, { headers: await authHeader() }));
}
export async function postReview(slug: string, rating: number, comment: string) {
  return json(await net(`${SITE}/api/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ slug, rating, comment }),
  }));
}

export async function bookStay(input: { slug: string; serviceId: string; serviceName: string; checkIn: string; checkOut: string; checkInAt: string; rate?: 'flex' | 'nonref'; lang?: 'bs' | 'en' }) {
  const r = await json<{ data?: { id: string; status?: string; price?: string | number | null }[] }>(await net(`${SITE}/api/narudzbe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({
      business_slug: input.slug, service_id: input.serviceId, service_name: input.serviceName,
      reservation_date: `${input.checkIn}T${input.checkInAt}:00`, stay: { check_in: input.checkIn, check_out: input.checkOut, rate: input.rate || 'flex' }, lang: input.lang || 'bs', status: 'Na čekanju',
    }),
  }));
  return r.data?.[0];
}

// Obavijesti firmi kod kojih je korisnik barem jednom rezervisao (godišnji odmor, radno vrijeme...).
export type ClientAnnouncement = { id: string; business_id: string; business_name: string; business_slug: string; kind: string; title: string; body: string; starts_on: string | null; ends_on: string | null; created_at: string };
export type FollowedBusiness = { id: string; name: string; slug: string; logo_url: string | null; push_enabled: boolean; email_enabled: boolean };
export async function clientAnnouncements(): Promise<{ announcements: ClientAnnouncement[]; businesses: FollowedBusiness[] }> {
  const headers = await authHeader();
  if (!headers.Authorization) return { announcements: [], businesses: [] };
  const r = await json<{ announcements: ClientAnnouncement[]; businesses: FollowedBusiness[] }>(await net(`${SITE}/api/customer/announcements`, { headers }));
  return { announcements: r.announcements || [], businesses: r.businesses || [] };
}
export async function setAnnouncementPrefs(businessId: string, prefs: { push_enabled?: boolean; email_enabled?: boolean }) {
  return json<{ success?: boolean; error?: string }>(await net(`${SITE}/api/customer/announcements`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ business_id: businessId, ...prefs }),
  }, false));
}

// Last minute ponude za danas (Početna i stranica firme).
export type LastMinuteOffer = {
  id: string; service_id: string; service_name: string; discount_pct: number | null; price: number | null; new_price: number | null; times: string[];
  business: { name: string; slug: string; city: string; logo_url: string | null };
};
let offersMemory: LastMinuteOffer[] = [];
/** Ponude ove firme koje je Početna već učitala: kartica stoji od prvog trenutka i ne gura stranicu. */
export const readyOffers = (slug: string) => offersMemory.filter((o) => o.business?.slug === slug);
export async function lastMinuteOffers(slug?: string): Promise<LastMinuteOffer[]> {
  const r = await json<{ offers: LastMinuteOffer[] }>(await net(`${SITE}/api/last-minute${slug ? `?slug=${encodeURIComponent(slug)}` : ''}`));
  const offers = Array.isArray(r.offers) ? r.offers : [];
  if (!slug) offersMemory = offers;
  return offers;
}

// Lista čekanja ("Javi mi kad se oslobodi").
export type WaitlistEntry = { id: string; service_name: string | null; date_from: string; date_to: string };
export async function myWaitlist(slug: string): Promise<WaitlistEntry[]> {
  const headers = await authHeader();
  if (!headers.Authorization) return [];
  const r = await json<{ entries: WaitlistEntry[] }>(await net(`${SITE}/api/waitlist?slug=${encodeURIComponent(slug)}`, { headers }));
  return Array.isArray(r.entries) ? r.entries : [];
}
export async function joinWaitlist(input: { slug: string; serviceName: string | null; from: string; to: string }) {
  return json<{ success: boolean; entry?: WaitlistEntry }>(await net(`${SITE}/api/waitlist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ business_slug: input.slug, service_name: input.serviceName, date_from: input.from, date_to: input.to }),
  }, false));
}
export async function leaveWaitlist(id: string) {
  return json<{ success: boolean }>(await net(`${SITE}/api/waitlist?id=${encodeURIComponent(id)}`, { method: 'DELETE', headers: await authHeader() }, false));
}
