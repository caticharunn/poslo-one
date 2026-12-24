import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { retryFetch } from '../../../utils/supabaseRetryFetch';

// Omiljene firme prijavljenog klijenta (24.12.2026). Spremaju se uz račun (user_id), pa ostaju i na novom telefonu.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'missing-service-role-key';
const supabase = createClient(supabaseUrl, serviceKey, { global: { fetch: retryFetch } });
const authSupabase = createClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '');
const MAX = 200;
const SLUG = /^[a-z0-9-]{1,80}$/;

async function getUser(request: NextRequest) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await authSupabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

async function list(userId: string) {
  const fav = await supabase.from('favorites').select('business_id, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(MAX);
  if (fav.error) throw fav.error;
  const ids = (fav.data || []).map((f) => f.business_id);
  if (!ids.length) return [];
  const biz = await supabase.from('businesses').select('id, slug, name, city, category, logo_url, status').in('id', ids);
  if (biz.error) throw biz.error;
  const byId = new Map((biz.data || []).map((b) => [b.id, b]));
  return ids.map((id) => byId.get(id)).filter((b): b is NonNullable<typeof b> => !!b && b.status === 'active')
    .map((b) => ({ slug: b.slug, name: b.name, city: b.city || '', category: b.category || '', logo_url: b.logo_url || '' }));
}

export async function GET(request: NextRequest) {
  try {
    const user = await getUser(request);
    if (!user) return NextResponse.json({ success: false, error: 'Prijavite se da vidite omiljene firme.' }, { status: 401 });
    return NextResponse.json({ success: true, data: await list(user.id) });
  } catch (e) {
    console.error('favorites GET', e);
    return NextResponse.json({ success: false, error: 'Omiljene firme trenutno nisu dostupne.' }, { status: 500 });
  }
}

// { slug, on: true|false } dodaje ili uklanja firmu; vraća novu listu.
export async function POST(request: NextRequest) {
  try {
    const user = await getUser(request);
    if (!user) return NextResponse.json({ success: false, error: 'Prijavite se da sačuvate omiljenu firmu.' }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const slug = typeof body?.slug === 'string' ? body.slug : '';
    if (!SLUG.test(slug) || typeof body?.on !== 'boolean') return NextResponse.json({ success: false, error: 'Neispravan zahtjev.' }, { status: 400 });
    const biz = await supabase.from('businesses').select('id, status').eq('slug', slug).maybeSingle();
    if (biz.error) throw biz.error;
    if (!biz.data) return NextResponse.json({ success: false, error: 'Firma nije pronađena.' }, { status: 404 });
    if (body.on) {
      const count = await supabase.from('favorites').select('business_id', { count: 'exact', head: true }).eq('user_id', user.id);
      if ((count.count || 0) >= MAX) return NextResponse.json({ success: false, error: `Najviše ${MAX} omiljenih firmi.` }, { status: 400 });
      const ins = await supabase.from('favorites').upsert({ user_id: user.id, business_id: biz.data.id }, { onConflict: 'user_id,business_id', ignoreDuplicates: true });
      if (ins.error) throw ins.error;
    } else {
      const del = await supabase.from('favorites').delete().eq('user_id', user.id).eq('business_id', biz.data.id);
      if (del.error) throw del.error;
    }
    return NextResponse.json({ success: true, data: await list(user.id) });
  } catch (e) {
    console.error('favorites POST', e);
    return NextResponse.json({ success: false, error: 'Nije sačuvano. Pokušajte ponovo.' }, { status: 500 });
  }
}
