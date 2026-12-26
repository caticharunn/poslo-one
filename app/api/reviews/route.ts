import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { retryFetch } from '../../../utils/supabaseRetryFetch';
import { checkRateLimit, clientIp } from '../../../utils/rateLimit';
import { statusKind } from '../../../utils/reservationFlow';
import { reservationStartMs } from '../../../utils/reservationRules';
import { cleanText, publicAuthorName, summarize, validRating } from '../../../utils/reviews';
import { profileContact } from '../../../utils/customerContact';
import { notifyReview } from '../../../utils/reviewNotify';

// Recenzije na stranici firme. Čitanje je javno; pisanje samo klijent koji je imao termin kod te firme.
const PUBLIC_COLUMNS = 'id, author_name, rating, comment, owner_reply, replied_at, created_at';

function clients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !key) return null;
  const opts = { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } };
  return { admin: createClient(url, key, opts), auth: createClient(url, anon, opts) };
}

async function userFrom(request: NextRequest, auth: SupabaseClient) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await auth.auth.getUser(token);
  return error ? null : data.user;
}

// Termin koji je već počeo i nije otkazan/istekao daje pravo na recenziju.
async function pastReservation(admin: SupabaseClient, businessId: string, userId: string) {
  const { data } = await admin
    .from('reservations')
    .select('id, reservation_date, status')
    .eq('business_id', businessId)
    .eq('user_id', userId)
    .limit(200);
  const now = Date.now();
  return (data || []).find((r) => {
    const kind = statusKind(r.status);
    if (kind === 'cancelled' || kind === 'expired') return false;
    const start = reservationStartMs(r.reservation_date);
    return kind === 'completed' || (start !== null && start <= now);
  }) || null;
}

async function businessBySlug(admin: SupabaseClient, slug: string) {
  const { data } = await admin.from('businesses').select('id, status, is_active').eq('slug', slug).maybeSingle();
  if (!data || data.status !== 'active' || data.is_active === false) return null;
  return data as { id: string };
}

export async function GET(request: NextRequest) {
  const c = clients();
  if (!c) return NextResponse.json({ error: 'Recenzije nisu dostupne.' }, { status: 503 });
  const slug = request.nextUrl.searchParams.get('slug') || '';
  if (!slug) return NextResponse.json({ error: 'Nedostaje firma.' }, { status: 400 });
  const business = await businessBySlug(c.admin, slug);
  if (!business) return NextResponse.json({ error: 'Firma nije pronađena.' }, { status: 404 });

  const [list, ratings] = await Promise.all([
    c.admin.from('business_reviews').select(PUBLIC_COLUMNS).eq('business_id', business.id).neq('status', 'hidden').order('created_at', { ascending: false }).limit(50),
    c.admin.from('business_reviews').select('rating').eq('business_id', business.id).neq('status', 'hidden').limit(5000),
  ]);
  if (list.error) return NextResponse.json({ reviews: [], average: 0, count: 0, unavailable: true });

  let canReview = false;
  let mine: { rating: number; comment: string | null } | null = null;
  const user = await userFrom(request, c.auth);
  if (user) {
    const [own, past] = await Promise.all([
      c.admin.from('business_reviews').select('rating, comment').eq('business_id', business.id).eq('user_id', user.id).maybeSingle(),
      pastReservation(c.admin, business.id, user.id),
    ]);
    mine = own.data ? { rating: own.data.rating, comment: own.data.comment } : null;
    canReview = Boolean(past);
  }

  return NextResponse.json({
    reviews: list.data || [],
    ...summarize((ratings.data || []).map((r) => Number(r.rating))),
    signedIn: Boolean(user),
    canReview,
    mine,
  });
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit('reviews:' + clientIp(request), 10, 600000);
  if (!rl.allowed) return NextResponse.json({ error: 'Previše pokušaja. Pokušajte kasnije.' }, { status: 429 });
  const c = clients();
  if (!c) return NextResponse.json({ error: 'Recenzije nisu dostupne.' }, { status: 503 });
  const user = await userFrom(request, c.auth);
  if (!user) return NextResponse.json({ error: 'Prijavite se da ostavite recenziju.' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const rating = validRating(body?.rating);
  if (!rating) return NextResponse.json({ error: 'Odaberite ocjenu od 1 do 5.' }, { status: 400 });
  const comment = cleanText(body?.comment, 1000);
  const business = await businessBySlug(c.admin, String(body?.slug || ''));
  if (!business) return NextResponse.json({ error: 'Firma nije pronađena.' }, { status: 404 });

  // Vlasnik ne ocjenjuje svoju firmu.
  const { data: prof } = await c.admin.from('profiles').select('business_id, name').eq('id', user.id).maybeSingle();
  if (prof?.business_id === business.id) return NextResponse.json({ error: 'Ne možete ocijeniti svoju firmu.' }, { status: 403 });

  const past = await pastReservation(c.admin, business.id, user.id);
  if (!past) return NextResponse.json({ error: 'Recenziju mogu ostaviti klijenti nakon termina kod ove firme.' }, { status: 403 });

  const name = publicAuthorName(profileContact(user).name || prof?.name || '');
  // Recenzija se objavljuje jednom i više se ne mijenja (kao zaključan glas).
  const LOCKED = 'Recenziju ste već objavili. Objavljena recenzija se ne može mijenjati.';
  const { data: existing } = await c.admin.from('business_reviews').select('id').eq('business_id', business.id).eq('user_id', user.id).maybeSingle();
  if (existing) return NextResponse.json({ error: LOCKED }, { status: 409 });
  const result = await c.admin.from('business_reviews').insert({ business_id: business.id, user_id: user.id, reservation_id: past.id, author_name: name, rating, comment }).select('id').maybeSingle();
  // Dva istovremena slanja: baza (jedna recenzija po firmi i klijentu) propušta samo prvo.
  if (result.error?.code === '23505') return NextResponse.json({ error: LOCKED }, { status: 409 });
  if (result.error) {
    console.error('Recenzija nije sačuvana:', result.error);
    return NextResponse.json({ error: 'Recenzija nije sačuvana. Pokušajte ponovo.' }, { status: 500 });
  }
  await notifyReview(c.admin, business.id, { id: result.data?.id, rating, comment, author: name });
  return NextResponse.json({ success: true });
}
