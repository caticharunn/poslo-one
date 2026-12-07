import { SITE } from './theme';
import { supabase } from './supabase';

// Aplikacija koristi iste API rute kao poslo.one, pa su podaci isti na webu, iOS-u i Androidu.

export type CatalogBusiness = { slug: string; name: string; city: string; category: string; logo_url: string; rating?: number; reviews?: number };

export type Service = {
  id: string;
  name: string;
  description: string | null;
  duration: string | null;
  price: number | null;
  price_on_request: boolean | null;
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
};

export type MyReservation = {
  id: string;
  service_name: string;
  price: string | number | null;
  reservation_date: string;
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

export async function getCatalog() {
  const r = await json<{ businesses: CatalogBusiness[] }>(await fetch(`${SITE}/api/catalog`));
  return r.businesses || [];
}

export async function getBusiness(slug: string) {
  return json<{ business: BusinessProfile; services: Service[] }>(await fetch(`${SITE}/api/business-profile?slug=${encodeURIComponent(slug)}`));
}

export type TakenRow = { reservation_date?: string; duration_minutes?: number; status?: string; service_name?: string };

export async function getTaken(slug: string) {
  const r = await json<{ data: TakenRow[] }>(await fetch(`${SITE}/api/narudzbe?business=${encodeURIComponent(slug)}`));
  return r.data || [];
}

export async function book(input: { slug: string; service: Service; date: string; time: string; durationMinutes: number }) {
  const r = await json<{ data?: { id: string; status?: string }[] }>(
    await fetch(`${SITE}/api/narudzbe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({
        business_slug: input.slug,
        service_id: input.service.id,
        service_name: input.service.name,
        reservation_date: `${input.date}T${input.time}:00`,
        duration_minutes: input.durationMinutes,
        lang: 'bs',
        status: 'Na čekanju',
      }),
    }),
  );
  return r.data?.[0];
}

export async function getMyReservations() {
  const r = await json<{ data: MyReservation[] }>(await fetch(`${SITE}/api/moje-rezervacije`, { headers: await authHeader() }));
  return r.data || [];
}

export async function cancelReservation(id: string) {
  return json(
    await fetch(`${SITE}/api/moje-rezervacije`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: JSON.stringify({ id }),
    }),
  );
}

export type Review = { id: string; rating: number; comment: string | null; author_name: string | null; owner_reply: string | null; created_at: string };

export async function getReviews(slug: string) {
  const r = await json<any>(await fetch(`${SITE}/api/reviews?slug=${encodeURIComponent(slug)}`));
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

export type OwnerSummary = { name: string; logo: string | null; slug: string; today: number; newInquiries: number };

// Kartica "Tvoj biznis" na početnoj (isti API kao na webu); null ako korisnik nema firmu.
export async function ownerSummary(): Promise<OwnerSummary | null> {
  const headers = await authHeader();
  if (!headers.Authorization) return null;
  const res = await fetch(`${SITE}/api/dashboard/summary`, { headers });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error('summary');
  return (await res.json()) as OwnerSummary;
}
