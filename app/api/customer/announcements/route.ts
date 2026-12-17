import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function auth(request: NextRequest): Promise<{ admin: SupabaseClient; userId: string } | NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!url || !anon || !service) return NextResponse.json({ error: 'Nedostaje serverska Supabase konfiguracija.' }, { status: 503 });
  if (!token) return NextResponse.json({ error: 'Prijavite se.' }, { status: 401 });
  const authClient = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: 'Sesija nije važeća.' }, { status: 401 });
  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  return { admin, userId: data.user.id };
}

// Firme kod kojih je klijent barem jednom rezervisao (samo njegove).
async function bookedBusinessIds(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from('reservations').select('business_id').eq('user_id', userId).not('business_id', 'is', null).limit(5000);
  return Array.from(new Set((data || []).map((r: { business_id: string }) => r.business_id)));
}

// Obavijesti firmi kod kojih je klijent rezervisao + njegov izbor (push / e-mail) po firmi.
export async function GET(request: NextRequest) {
  const a = await auth(request);
  if (a instanceof NextResponse) return a;
  const { admin, userId } = a;
  const ids = await bookedBusinessIds(admin, userId);
  if (!ids.length) return NextResponse.json({ announcements: [], businesses: [] });

  const [{ data: anns }, { data: biz }, { data: follows }] = await Promise.all([
    admin.from('business_announcements').select('id, business_id, kind, title, body, starts_on, ends_on, created_at')
      .in('business_id', ids).order('created_at', { ascending: false }).limit(100),
    admin.from('businesses').select('id, name, slug, logo_url').in('id', ids),
    admin.from('business_followers').select('business_id, push_enabled, email_enabled').eq('user_id', userId),
  ]);
  const pref = new Map((follows || []).map((f: { business_id: string; push_enabled: boolean; email_enabled: boolean }) => [f.business_id, f]));
  const businesses = (biz || []).map((b: { id: string; name: string; slug: string; logo_url: string | null }) => ({
    id: b.id, name: b.name, slug: b.slug, logo_url: b.logo_url,
    push_enabled: pref.get(b.id)?.push_enabled ?? true,
    email_enabled: pref.get(b.id)?.email_enabled ?? true,
  }));
  const names = new Map(businesses.map((b) => [b.id, b]));
  const announcements = (anns || []).map((x: { business_id: string }) => ({ ...x, business_name: names.get(x.business_id)?.name || '', business_slug: names.get(x.business_id)?.slug || '' }));
  return NextResponse.json({ announcements, businesses });
}

// Klijent uključuje/isključuje obavijesti jedne firme.
export async function PATCH(request: NextRequest) {
  const a = await auth(request);
  if (a instanceof NextResponse) return a;
  const { admin, userId } = a;
  const body = await request.json().catch(() => null);
  const businessId = typeof body?.business_id === 'string' ? body.business_id : '';
  if (!UUID_RE.test(businessId)) return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.push_enabled === 'boolean') patch.push_enabled = body.push_enabled;
  if (typeof body?.email_enabled === 'boolean') patch.email_enabled = body.email_enabled;
  if (Object.keys(patch).length === 1) return NextResponse.json({ error: 'Nema promjene.' }, { status: 400 });
  const { count } = await admin.from('reservations').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('business_id', businessId);
  if (!count) return NextResponse.json({ error: 'Niste klijent ove firme.' }, { status: 403 });
  const { error } = await admin.from('business_followers').upsert({ business_id: businessId, user_id: userId, ...patch }, { onConflict: 'business_id,user_id' });
  if (error) return NextResponse.json({ error: 'Promjena nije spremljena.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
