import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { loadOffers } from '../../../../utils/lastMinuteData';
import { notifyLastMinute } from '../../../../utils/waitlistNotify';
import { parseLastMinuteInput, remainingTimes } from '../../../../utils/waitlistRules';
import { loadCrew } from '../../../../utils/peopleData';
import { busyByPerson, freePeople } from '../../../../utils/people';
import { sarajevoToday } from '../../../../utils/reservationFlow';
import { serviceMinutes } from '../../../../utils/duration';
import { categoryOf } from '../../../../utils/catalog';
import { isStayCategory } from '../../../../utils/stay';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const offers = await loadOffers(owner.context.admin, { businessId: owner.context.businessId });
  return NextResponse.json({ offers: offers.map((o) => ({ id: o.id, service_id: o.service_id, service_name: o.service_name, discount_pct: o.discount_pct, price: o.price, new_price: o.new_price, times: o.times, notified: o.notified })) });
}

// Vlasnik objavljuje (ili mijenja) današnju ponudu za jednu uslugu.
export async function POST(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const { admin, businessId } = owner.context;
  const parsed = parseLastMinuteInput(await request.json().catch(() => ({})));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;
  const [{ data: biz }, { data: svc }] = await Promise.all([
    admin.from('businesses').select('category').eq('id', businessId).maybeSingle(),
    admin.from('services').select('id, name, duration, employee_id, details').eq('id', v.service_id).eq('business_id', businessId).maybeSingle(),
  ]);
  if (isStayCategory(categoryOf(biz?.category))) return NextResponse.json({ error: 'Last minute nije dostupan za smještaj.' }, { status: 400 });
  if (!svc) return NextResponse.json({ error: 'Usluga nije pronađena.' }, { status: 404 });
  const today = sarajevoToday();
  const { data: taken } = await admin.from('reservations').select('id, reservation_date, duration_minutes, status, created_at, employee_id')
    .eq('business_id', businessId).gte('reservation_date', today + 'T00:00').lte('reservation_date', today + 'T23:59:59');
  const minutes = serviceMinutes(svc.duration, (svc as { details?: unknown }).details, 60);
  // Kalendar po osobi: dovoljno je da je slobodna bar jedna osoba koja radi uslugu.
  const crew = await loadCrew(admin, businessId);
  const busy = crew?.perPerson ? busyByPerson(taken || []) : null;
  const times = remainingTimes({ service_name: svc.name, offer_date: today, times: v.times, duration_minutes: minutes }, busy ? [] : taken || [])
    .filter((t) => !busy || freePeople(crew!, { id: String(svc.id), duration: minutes, ownerEmployee: svc.employee_id }, today, t, busy).length > 0);
  if (!times.length) return NextResponse.json({ error: 'Ti termini su u međuvremenu zauzeti ili su prošli.' }, { status: 409 });
  const { data: saved, error } = await admin.from('last_minute_offers')
    .upsert({ business_id: businessId, service_id: svc.id, service_name: svc.name, offer_date: today, times, discount_pct: v.discount_pct, removed_at: null }, { onConflict: 'business_id,service_id,offer_date' })
    .select('id').maybeSingle();
  if (error || !saved) {
    console.error('last minute: nije sačuvano', error);
    return NextResponse.json({ error: 'Ponuda nije sačuvana. Pokušajte ponovo.' }, { status: 500 });
  }
  const notify = await notifyLastMinute(admin, saved.id);
  return NextResponse.json({ success: true, id: saved.id, times, sent: notify.sent, alreadyNotified: notify.already });
}

export async function DELETE(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const id = request.nextUrl.searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  const { error } = await owner.context.admin.from('last_minute_offers').update({ removed_at: new Date().toISOString() }).eq('id', id).eq('business_id', owner.context.businessId);
  if (error) return NextResponse.json({ error: 'Ponuda nije uklonjena.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
