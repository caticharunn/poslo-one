import { NextRequest, NextResponse } from 'next/server';
import { getUserContext } from '../../../utils/userAuth';
import { sarajevoToday } from '../../../utils/reservationFlow';
import { WAITLIST_MAX_PER_BUSINESS, parseWaitlistInput } from '../../../utils/waitlistRules';
import { checkRateLimit, clientIp } from '../../../utils/rateLimit';

export const dynamic = 'force-dynamic';
const FIELDS = 'id, business_id, service_name, date_from, date_to, created_at';

async function businessBySlug(admin: NonNullable<Awaited<ReturnType<typeof getUserContext>>['admin']>, slug: unknown) {
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const { data } = await admin.from('businesses').select('id, status').eq('slug', slug).maybeSingle();
  return data && data.status === 'active' ? data : null;
}

// Moji upisi na listu čekanja (za jednu firmu ako je dat ?slug).
export async function GET(request: NextRequest) {
  const ctx = await getUserContext(request);
  if (ctx.response) return ctx.response;
  let q = ctx.admin.from('waitlist_entries').select(FIELDS).eq('user_id', ctx.user.id).gte('date_to', sarajevoToday()).order('date_from');
  const slug = request.nextUrl.searchParams.get('slug');
  if (slug) {
    const biz = await businessBySlug(ctx.admin, slug);
    if (!biz) return NextResponse.json({ entries: [] });
    q = q.eq('business_id', biz.id);
  }
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'Lista čekanja nije učitana.' }, { status: 500 });
  return NextResponse.json({ entries: data || [] });
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit('waitlist:' + clientIp(request), 20, 600000);
  if (!rl.allowed) return NextResponse.json({ error: 'Previše pokušaja. Pokušajte za nekoliko minuta.' }, { status: 429 });
  const ctx = await getUserContext(request);
  if (ctx.response) return ctx.response;
  const body = await request.json().catch(() => ({}));
  const parsed = parseWaitlistInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const biz = await businessBySlug(ctx.admin, body?.business_slug);
  if (!biz) return NextResponse.json({ error: 'Firma nije pronađena.' }, { status: 404 });
  const v = parsed.value;
  if (v.service_name) {
    const { data: svc } = await ctx.admin.from('services').select('id').eq('business_id', biz.id).eq('name', v.service_name).limit(1);
    if (!svc?.length) return NextResponse.json({ error: 'Usluga više ne postoji.' }, { status: 400 });
  }
  const { data: mine } = await ctx.admin.from('waitlist_entries').select('id, service_name, date_from, date_to').eq('user_id', ctx.user.id).eq('business_id', biz.id).gte('date_to', sarajevoToday());
  const same = (mine || []).find((e) => (e.service_name || null) === v.service_name && e.date_from === v.date_from && e.date_to === v.date_to);
  if (same) return NextResponse.json({ success: true, entry: same, repeated: true });
  if ((mine || []).length >= WAITLIST_MAX_PER_BUSINESS) return NextResponse.json({ error: 'Već imate 5 upisa kod ove firme. Uklonite jedan pa dodajte novi.' }, { status: 409 });
  const { data, error } = await ctx.admin.from('waitlist_entries')
    .insert({ business_id: biz.id, user_id: ctx.user.id, email: ctx.user.email || null, service_name: v.service_name, date_from: v.date_from, date_to: v.date_to })
    .select(FIELDS).maybeSingle();
  if (error?.code === '23505') return NextResponse.json({ success: true, repeated: true });
  if (error) return NextResponse.json({ error: 'Upis nije sačuvan. Pokušajte ponovo.' }, { status: 500 });
  return NextResponse.json({ success: true, entry: data });
}

export async function DELETE(request: NextRequest) {
  const ctx = await getUserContext(request);
  if (ctx.response) return ctx.response;
  const id = request.nextUrl.searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  const { error } = await ctx.admin.from('waitlist_entries').delete().eq('id', id).eq('user_id', ctx.user.id);
  if (error) return NextResponse.json({ error: 'Upis nije uklonjen.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
