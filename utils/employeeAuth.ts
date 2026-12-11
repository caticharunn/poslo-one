import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { retryFetch } from './supabaseRetryFetch';

// Prijavljeni uposlenik: nalog (user_id) mora biti povezan s aktivnim uposlenikom aktivne firme.
// Uposlenik vidi samo svoje termine; vlasnički panel (getOwnerContext) mu ostaje zatvoren.
export type EmployeeContext = { admin: SupabaseClient; user: User; employeeId: string; businessId: string; name: string };
export type EmployeeContextResult = { context: EmployeeContext; response?: never } | { context?: never; response: NextResponse };

export async function getEmployeeContext(request: NextRequest): Promise<EmployeeContextResult> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return { response: NextResponse.json({ error: 'Nedostaje serverska Supabase konfiguracija.' }, { status: 503 }) };
  }
  if (!token) return { response: NextResponse.json({ error: 'Prijavite se.' }, { status: 401 }) };

  const authClient = createClient(supabaseUrl, anonKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return { response: NextResponse.json({ error: 'Sesija nije važeća.' }, { status: 401 }) };

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const requested = request.nextUrl.searchParams.get('uposlenik');
  const { data, error } = await admin
    .from('employees')
    .select('id, name, business_id, active, businesses!inner(status)')
    .eq('user_id', authData.user.id)
    .eq('active', true)
    .order('created_at', { ascending: true });
  if (error) return { response: NextResponse.json({ error: 'Uposlenika nije moguće provjeriti.' }, { status: 500 }) };
  const rows = (data || []).filter((r) => (r as { businesses?: { status?: string } | { status?: string }[] }).businesses && [((r as { businesses: unknown }).businesses)].flat().some((b) => (b as { status?: string }).status === 'active'));
  const row = rows.find((r) => r.id === requested) || rows[0];
  if (!row) return { response: NextResponse.json({ error: 'Ovaj nalog nije uposlenik nijedne firme.', code: 'not-employee' }, { status: 403 }) };
  return { context: { admin, user: authData.user, employeeId: String(row.id), businessId: String(row.business_id), name: String(row.name) } };
}
