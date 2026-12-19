import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { retryFetch } from './supabaseRetryFetch';
import { planExpired } from './billingAccess';

export type OwnerContext = {
  admin: SupabaseClient;
  user: User;
  businessId: string;
  // Samo uz allowInactive: zašto panel nije dostupan (null = aktivan).
  blocked?: 'pending' | 'suspended' | 'expired' | null;
};

export type OwnerContextResult =
  | { context: OwnerContext; response?: never }
  | { context?: never; response: NextResponse };

// Stanje firme za vlasnika: čeka odobrenje, suspendovana (administrator) ili istekla pretplata.
const BLOCKED_TEXT = {
  pending: 'Vaša firma čeka odobrenje.',
  suspended: 'Vaša firma je suspendovana.',
  expired: 'Vaša pretplata je istekla.',
} as const;

export async function getOwnerContext(request: NextRequest, opts?: { allowInactive?: boolean }): Promise<OwnerContextResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return { response: NextResponse.json({ error: 'Nedostaje serverska Supabase konfiguracija.' }, { status: 503 }) };
  }

  if (!token) {
    return { response: NextResponse.json({ error: 'Prijavite se za pristup panelu.' }, { status: 401 }) };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: retryFetch },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) {
    return { response: NextResponse.json({ error: 'Sesija nije važeća.' }, { status: 401 }) };
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: retryFetch },
  });
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('business_id')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (profileError) {
    return { response: NextResponse.json({ error: 'Profil vlasnika nije moguće provjeriti.' }, { status: 500 }) };
  }
  if (!profile?.business_id) {
    return { response: NextResponse.json({ error: 'Ovaj nalog nije povezan s biznisom.', code: 'no-business' }, { status: 403 }) };
  }

  const { data: business, error: businessError } = await admin
    .from('businesses')
    .select('id, status, created_at, plan_until, billing_provider, billing_status')
    .eq('id', profile.business_id)
    .maybeSingle();

  if (businessError) {
    return { response: NextResponse.json({ error: 'Vlasnički biznis nije moguće provjeriti.' }, { status: 500 }) };
  }
  if (!business) {
    return { response: NextResponse.json({ error: 'Povezani biznis ne postoji.', code: 'no-business' }, { status: 403 }) };
  }
  const blocked = business.status === 'suspended' ? 'suspended' : business.status !== 'active' ? 'pending' : planExpired(business) ? 'expired' : null;
  if (blocked && !opts?.allowInactive) {
    return { response: NextResponse.json({ error: BLOCKED_TEXT[blocked], code: blocked }, { status: 403 }) };
  }

  return { context: { admin, user: authData.user, businessId: business.id, blocked } };
}