import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { cleanFeedUrl, platformOf, PLATFORM_LABEL } from '../../../../utils/ical';
import { exportUrl, releaseFeed, syncFeed } from '../../../../utils/icalSync';

// Vlasnik smještaja: povezivanje kalendara po jedinici (Booking.com, Airbnb...).
// GET: jedinice s našim linkom za izvoz i povezanim kalendarima. POST: dodaj link. DELETE: ukloni. PATCH: sinhronizuj sada.
const MAX_FEEDS_PER_UNIT = 5;

async function load(admin: Parameters<typeof exportUrl>[0], businessId: string) {
  const [units, feeds] = await Promise.all([
    admin.from('services').select('id, name').eq('business_id', businessId).order('created_at', { ascending: true }),
    admin.from('stay_ical_feeds').select('id, service_id, platform, url, last_synced_at, last_error').eq('business_id', businessId).order('created_at', { ascending: true }),
  ]);
  if (units.error || feeds.error) return null;
  const list = [];
  for (const u of units.data || []) {
    list.push({
      id: u.id, name: u.name, export_url: await exportUrl(admin, businessId, String(u.id)),
      feeds: (feeds.data || []).filter((f) => f.service_id === u.id).map((f) => ({ ...f, label: PLATFORM_LABEL[f.platform] || PLATFORM_LABEL.drugo })),
    });
  }
  return list;
}

export async function GET(request: NextRequest) {
  const r = await getOwnerContext(request);
  if (r.response) return r.response;
  const units = await load(r.context.admin, r.context.businessId);
  if (!units) return NextResponse.json({ error: 'Kalendare nije moguće učitati.' }, { status: 500 });
  return NextResponse.json({ units });
}

export async function POST(request: NextRequest) {
  const r = await getOwnerContext(request);
  if (r.response) return r.response;
  const { admin, businessId } = r.context;
  const body = await request.json().catch(() => ({}));
  const url = cleanFeedUrl(body?.url);
  if (!url) return NextResponse.json({ error: 'Zalijepite ispravan iCal link (počinje s https://).' }, { status: 400 });
  // Samo Booking.com (Airbnb sinhronizuje presporo, pa bi dupli termini bili česti).
  if (platformOf(url) !== 'booking') return NextResponse.json({ error: 'Zalijepite link kalendara iz Booking.com-a (Cijene i dostupnost → Sinhronizacija kalendara).' }, { status: 400 });
  const unit = await admin.from('services').select('id').eq('id', String(body?.service_id || '')).eq('business_id', businessId).maybeSingle();
  if (!unit.data) return NextResponse.json({ error: 'Jedinica nije pronađena.' }, { status: 400 });
  const count = await admin.from('stay_ical_feeds').select('id', { count: 'exact', head: true }).eq('service_id', unit.data.id);
  if ((count.count || 0) >= MAX_FEEDS_PER_UNIT) return NextResponse.json({ error: `Najviše ${MAX_FEEDS_PER_UNIT} kalendara po jedinici.` }, { status: 400 });
  const ins = await admin.from('stay_ical_feeds').insert({ business_id: businessId, service_id: unit.data.id, platform: platformOf(url), url })
    .select('id, business_id, service_id, platform, url').single();
  if (ins.error) {
    const dup = (ins.error as { code?: string }).code === '23505';
    return NextResponse.json({ error: dup ? 'Taj kalendar je već povezan.' : 'Kalendar nije sačuvan.' }, { status: dup ? 409 : 500 });
  }
  const sync = await syncFeed(admin, ins.data);
  return NextResponse.json({ success: true, sync });
}

export async function PATCH(request: NextRequest) {
  const r = await getOwnerContext(request);
  if (r.response) return r.response;
  const { admin, businessId } = r.context;
  const feeds = await admin.from('stay_ical_feeds').select('id, business_id, service_id, platform, url').eq('business_id', businessId);
  if (feeds.error) return NextResponse.json({ error: 'Kalendare nije moguće učitati.' }, { status: 500 });
  const results = [];
  for (const f of feeds.data || []) results.push(await syncFeed(admin, f));
  return NextResponse.json({ success: true, added: results.reduce((s, x) => s + x.added, 0), removed: results.reduce((s, x) => s + x.removed, 0), failed: results.filter((x) => !x.ok).length });
}

export async function DELETE(request: NextRequest) {
  const r = await getOwnerContext(request);
  if (r.response) return r.response;
  const { admin, businessId } = r.context;
  const id = request.nextUrl.searchParams.get('id') || '';
  const feed = await admin.from('stay_ical_feeds').select('id').eq('id', id).eq('business_id', businessId).maybeSingle();
  if (!feed.data) return NextResponse.json({ error: 'Kalendar nije pronađen.' }, { status: 404 });
  await releaseFeed(admin, feed.data.id, businessId);
  const del = await admin.from('stay_ical_feeds').delete().eq('id', feed.data.id).eq('business_id', businessId);
  if (del.error) return NextResponse.json({ error: 'Kalendar nije uklonjen.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
