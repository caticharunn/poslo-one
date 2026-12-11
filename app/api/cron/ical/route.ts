import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';
import { syncFeed } from '../../../../utils/icalSync';

// Svakih ~15 min (GitHub planer): povuci Booking/Airbnb kalendare, najduže nesinhronizovane prvo.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return 'missing' as const;
  const a = Buffer.from(request.headers.get('authorization') || '');
  const b = Buffer.from('Bearer ' + secret);
  return a.length === b.length && timingSafeEqual(a, b) ? ('ok' as const) : ('denied' as const);
}

export async function GET(request: NextRequest) {
  const auth = authorized(request);
  if (auth === 'missing') return NextResponse.json({ error: 'Cron nije konfigurisan.' }, { status: 503 });
  if (auth === 'denied') return NextResponse.json({ error: 'Nedozvoljeno.' }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: 'Nedostaje konfiguracija.' }, { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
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
}
