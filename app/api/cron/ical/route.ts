import { NextRequest, NextResponse } from 'next/server';
import { authorizeCron, withCronLock } from '../../../../utils/cronAuth';
import { createClient } from '@supabase/supabase-js';
import { syncFeed } from '../../../../utils/icalSync';

// Svakih ~15 min (GitHub planer): povuci Booking/Airbnb kalendare, najduže nesinhronizovane prvo.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Nedostaje konfiguracija.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const auth = await authorizeCron(request, admin, '/api/cron/ical');
  if (auth === 'missing') return NextResponse.json({ error: 'Cron nije konfigurisan.' }, { status: 503 });
  if (auth === 'denied') return NextResponse.json({ error: 'Nedozvoljeno.' }, { status: 401 });
  // Isti posao ne radi dvaput u isto vrijeme (GitHub i planer u bazi mogu stići zajedno).
  const run = await withCronLock(admin, 'ical', 120, async () => {
    const feeds = await admin.from('stay_ical_feeds').select('id, business_id, service_id, platform, url')
      .order('last_synced_at', { ascending: true, nullsFirst: true }).limit(40);
    if (feeds.error) return NextResponse.json({ error: 'Baza nije dostupna.' }, { status: 503 });
    const started = Date.now();
    let done = 0, failed = 0;
    for (const feed of feeds.data || []) {
      if (Date.now() - started > 45000) break;
      const r = await syncFeed(admin, feed);
      if (r.ok) done += 1; else failed += 1;
    }
    return NextResponse.json({ ok: true, synced: done, failed });
  }, (res) => res.status < 400);
  return run.skipped ? NextResponse.json({ ok: true, skipped: 'posao već radi' }) : run.result;
}
