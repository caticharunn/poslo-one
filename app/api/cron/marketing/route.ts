import { NextRequest, NextResponse } from 'next/server';
import { authorizeCron, withCronLock } from '../../../../utils/cronAuth';
import { createClient } from '@supabase/supabase-js';
import { runMarketing } from '../../../../utils/marketingRunner';
import { retryFetch } from '../../../../utils/supabaseRetryFetch';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Marketing planer (odvojen od planera rezervacija). Šalje samo odobrene nizove, uz dnevni limit.
export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Nedostaje konfiguracija.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: retryFetch } });
  const auth = await authorizeCron(request, admin, '/api/cron/marketing');
  if (auth === 'missing') return NextResponse.json({ error: 'Cron nije konfigurisan.' }, { status: 503 });
  if (auth === 'denied') return NextResponse.json({ error: 'Nije dozvoljeno.' }, { status: 401 });
  // Isti posao ne radi dvaput u isto vrijeme (GitHub i planer u bazi mogu stići zajedno).
  const run = await withCronLock(admin, 'marketing', 120, async () => {
    try {
      const result = await runMarketing(admin, { actor: 'planer' });
      if (result.sent || result.simulated || result.failed) {
        await admin.from('marketing_activity_log').insert({ actor: 'planer', action: 'run.auto', details: result });
      }
      return NextResponse.json({ ok: true, ...result });
    } catch (e) {
      console.error('Marketing planer greška', (e as Error).message);
      return NextResponse.json({ error: 'Marketing planer nije uspio.' }, { status: 500 });
    }
  }, (res) => res.status < 400);
  return run.skipped ? NextResponse.json({ ok: true, skipped: 'posao već radi' }) : run.result;
}
