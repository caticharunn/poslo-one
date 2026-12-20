import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { retryFetch } from './supabaseRetryFetch';

// Prijavljeni korisnik (klijent) iz Bearer tokena + admin klijent za bazu.
export async function getUserContext(request: NextRequest): Promise<{ admin: SupabaseClient; user: User; response?: never } | { response: NextResponse; admin?: never; user?: never }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return { response: NextResponse.json({ error: 'Nedostaje serverska konfiguracija.' }, { status: 503 }) };
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return { response: NextResponse.json({ error: 'Prijavite se.' }, { status: 401 }) };
  const opts = { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } };
  const { data, error } = await createClient(url, anon, opts).auth.getUser(token);
  if (error || !data.user) return { response: NextResponse.json({ error: 'Sesija nije važeća. Prijavite se ponovo.' }, { status: 401 }) };
  return { admin: createClient(url, service, opts), user: data.user };
}

export function adminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return null;
  return createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
}
