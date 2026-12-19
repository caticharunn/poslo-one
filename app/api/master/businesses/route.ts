import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';

// Administratori POSLO ONE-a. MASTER_ADMIN_EMAILS (zarezom odvojeno) ima prednost;
// bez nje ostaje postojeći admin iz master-panela da pristup ne bude izgubljen.
const FALLBACK_ADMINS = ['caticharun126@gmail.com'];

function adminEmails() {
  const fromEnv = (process.env.MASTER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : FALLBACK_ADMINS;
}

async function requireAdmin(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !serviceKey) {
    return { response: NextResponse.json({ error: 'Nedostaje serverska konfiguracija.' }, { status: 503 }) };
  }
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return { response: NextResponse.json({ error: 'Prijavite se.' }, { status: 401 }) };

  const authClient = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const { data, error } = await authClient.auth.getUser(token);
  const email = data.user?.email?.toLowerCase();
  if (error || !email) return { response: NextResponse.json({ error: 'Sesija nije važeća.' }, { status: 401 }) };
  if (!adminEmails().includes(email)) {
    return { response: NextResponse.json({ error: 'Nemate pristup.' }, { status: 403 }) };
  }
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  return { admin };
}

export async function GET(request: NextRequest) {
  const result = await requireAdmin(request);
  if (!result.admin) return result.response;
  const { data, error } = await result.admin
    .from('businesses')
    .select('id, name, slug, category, city, phone, owner_email, status, created_at')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Biznise nije moguće učitati.' }, { status: 500 });
  return NextResponse.json({ businesses: data || [] });
}

export async function PATCH(request: NextRequest) {
  const result = await requireAdmin(request);
  if (!result.admin) return result.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== 'string' || !['active', 'pending', 'suspended'].includes(body.status)) {
    return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  }
  const { data, error } = await result.admin
    .from('businesses')
    .update({ status: body.status })
    .eq('id', body.id)
    .select('id')
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Status nije moguće promijeniti.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Biznis nije pronađen.' }, { status: 404 });
  return NextResponse.json({ success: true });
}

// Trajno brisanje firme (samo administrator). Druga potvrda: tačno ime firme mora stići u `confirm`.
// Redoslijed je takav da se brisanje može ponoviti ako jedan korak padne. Vlasnikov račun ostaje,
// samo više nije vezan za firmu (postaje običan korisnik). Recenzije, uposlenici, plaćanja,
// obavijesti, pratioci i Booking veze brišu se same (ON DELETE CASCADE).
export async function DELETE(request: NextRequest) {
  const result = await requireAdmin(request);
  if (!result.admin) return result.response;
  const admin = result.admin;
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== 'string' || typeof body.confirm !== 'string') {
    return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  }
  const { data: business, error: readError } = await admin.from('businesses').select('id, name').eq('id', body.id).maybeSingle();
  if (readError) return NextResponse.json({ error: 'Biznis nije moguće učitati.' }, { status: 500 });
  if (!business) return NextResponse.json({ error: 'Biznis nije pronađen.' }, { status: 404 });
  if (body.confirm.trim() !== String(business.name || '').trim()) {
    return NextResponse.json({ error: 'Ime firme se ne poklapa.' }, { status: 400 });
  }

  const steps: [string, () => PromiseLike<{ error: unknown }>][] = [
    ['profili', () => admin.from('profiles').update({ business_id: null }).eq('business_id', business.id)],
    ['marketing', () => admin.from('marketing_contacts').update({ business_id: null }).eq('business_id', business.id)],
    ['bilješke', () => admin.from('customer_notes').delete().eq('business_id', business.id)],
    ['termini', () => admin.from('reservations').delete().eq('business_id', business.id)],
    ['usluge', () => admin.from('services').delete().eq('business_id', business.id)],
    ['firma', () => admin.from('businesses').delete().eq('id', business.id)],
  ];
  for (const [label, run] of steps) {
    const { error } = await run();
    if (error) {
      console.error('master delete business', label, error);
      return NextResponse.json({ error: `Brisanje je stalo kod: ${label}. Pokušaj ponovo.` }, { status: 500 });
    }
  }
  return NextResponse.json({ success: true });
}
