import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit, clientIp } from '../../../../utils/rateLimit';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';

export const dynamic = 'force-dynamic';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://poslo.one').replace(/\/$/, '');
const isToken = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

// Link iz e-maila otvara stranicu s potvrdom (da skeneri linkova nikoga ne odjave slučajno).
export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t') || '';
  return NextResponse.redirect(`${SITE_URL}/obavijesti-odjava${isToken(t) ? `?t=${t}` : ''}`, 303);
}

// Odjava od e-mail obavijesti JEDNE firme (stranica ili "jedan klik" iz Gmaila).
export async function POST(request: NextRequest) {
  const rl = checkRateLimit(`obavijesti-odjava:${clientIp(request)}`, 20, 600000);
  if (!rl.allowed) return NextResponse.json({ error: 'Previše pokušaja.' }, { status: 429 });

  let token = request.nextUrl.searchParams.get('t') || '';
  if (!isToken(token)) {
    const json = await request.json().catch(() => null);
    token = typeof json?.t === 'string' ? json.t : '';
  }
  if (!isToken(token)) return NextResponse.json({ error: 'Link za odjavu nije ispravan.' }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Odjava trenutno nije dostupna.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  // Isti odgovor i za nepoznat link, da se tokeni ne mogu pogađati.
  await admin.from('business_followers').update({ email_enabled: false, updated_at: new Date().toISOString() }).eq('unsubscribe_token', token);
  return NextResponse.json({ success: true });
}
