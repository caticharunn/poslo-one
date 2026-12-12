import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildIcal } from '../../../utils/ical';
import { STATUS_LABEL, isExpiredPending } from '../../../utils/reservationFlow';

// Javni iCal jedne smještajne jedinice (link s tajnim tokenom) za Booking.com, Airbnb i slično.
// Sadrži samo zauzete dane, bez imena i telefona gostiju.
export const dynamic = 'force-dynamic';

const INACTIVE = new Set(['otkazano', 'isteklo', 'cancelled', 'expired', 'odbijeno']);
const addMinutes = (iso: string, min: number) => {
  const d = new Date(`${iso.slice(0, 16)}:00Z`);
  return new Date(d.getTime() + min * 60000).toISOString().slice(0, 10);
};

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('t') || '';
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return new NextResponse('Not found', { status: 404 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return new NextResponse('Unavailable', { status: 503 });
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const exp = await admin.from('stay_ical_exports').select('service_id, business_id').eq('token', token).maybeSingle();
  if (!exp.data) return new NextResponse('Not found', { status: 404 });
  const unit = await admin.from('services').select('name').eq('id', exp.data.service_id).eq('business_id', exp.data.business_id).maybeSingle();
  if (!unit.data) return new NextResponse('Not found', { status: 404 });
  const unitName = String(unit.data.name).trim();
  const since = new Date(Date.now() - 31 * 86400000).toISOString().slice(0, 10);
  const res = await admin.from('reservations').select('id, service_name, reservation_date, duration_minutes, status, created_at')
    .eq('business_id', exp.data.business_id).gte('reservation_date', since).limit(2000);
  if (res.error) return new NextResponse('Unavailable', { status: 503 });
  const stays = (res.data || [])
    .filter((r) => String(r.service_name || '').trim() === unitName && !isExpiredPending(r) && !INACTIVE.has(String(r.status || '').toLowerCase().trim()) && r.status !== STATUS_LABEL.cancelled)
    .map((r) => {
      const start = String(r.reservation_date || '');
      const minutes = Number(r.duration_minutes) || 0;
      return { id: String(r.id), checkIn: start.slice(0, 10), checkOut: minutes > 0 ? addMinutes(start, minutes) : '' };
    });
  return new NextResponse(buildIcal(unitName, stays), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="poslo-one.ics"' },
  });
}
