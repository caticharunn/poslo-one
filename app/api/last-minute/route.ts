import { NextRequest, NextResponse } from 'next/server';
import { adminClient } from '../../../utils/userAuth';
import { loadOffers } from '../../../utils/lastMinuteData';

export const dynamic = 'force-dynamic';

// Javne last minute ponude za danas (Početna i stranica firme). ?slug= za jednu firmu.
export async function GET(request: NextRequest) {
  const admin = adminClient();
  if (!admin) return NextResponse.json({ offers: [] });
  const slug = request.nextUrl.searchParams.get('slug');
  let businessId: string | undefined;
  if (slug) {
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) return NextResponse.json({ offers: [] });
    const { data } = await admin.from('businesses').select('id').eq('slug', slug).maybeSingle();
    if (!data) return NextResponse.json({ offers: [] });
    businessId = data.id;
  }
  const offers = (await loadOffers(admin, { businessId })).map((o) => ({ id: o.id, service_id: o.service_id, service_name: o.service_name, discount_pct: o.discount_pct, price: o.price, new_price: o.new_price, times: o.times, business: o.business }));
  return NextResponse.json({ offers }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=20' } });
}
