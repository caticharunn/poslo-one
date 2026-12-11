import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeContext, type EmployeeContext } from '../../../../utils/employeeAuth';
import { cleanOffers, cleanOwnService } from '../../../../utils/employees';
import { notifyBusinessPush } from '../../../../utils/pushSender';

// Uposlenik s dozvolom (employees.can_edit_services) sam bira usluge firme koje radi, svoju cijenu/trajanje
// i dodaje svoje usluge (services.employee_id = on). Vlasnik dobije obavijest o svakoj izmjeni.

async function canEdit(ctx: EmployeeContext) {
  const { data } = await ctx.admin.from('employees').select('can_edit_services').eq('id', ctx.employeeId).maybeSingle();
  return !!data?.can_edit_services;
}

const forbidden = () => NextResponse.json({ error: 'Vlasnik vam nije dozvolio da sami uređujete usluge.' }, { status: 403 });

async function tellOwner(ctx: EmployeeContext, body: string) {
  try {
    await notifyBusinessPush(ctx.admin, ctx.businessId, { title: 'Uposlenik je promijenio usluge', body: `${ctx.name}: ${body}`.slice(0, 180), url: '/dashboard/uposlenici', tag: `employee-services-${ctx.employeeId}` });
  } catch (error) {
    console.error('Obavijest vlasniku o uslugama uposlenika:', error);
  }
}

const km = (n: number | null) => (n == null ? 'na upit' : `${n} KM`);

export async function GET(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const ctx = result.context;
  const [svc, offers] = await Promise.all([
    ctx.admin.from('services').select('id, name, price, price_on_request, duration, description, employee_id').eq('business_id', ctx.businessId).order('created_at', { ascending: true }),
    ctx.admin.from('employee_services').select('service_id, price, duration').eq('employee_id', ctx.employeeId),
  ]);
  if (svc.error || offers.error) return NextResponse.json({ error: 'Usluge nije moguće učitati.' }, { status: 500 });
  const all = svc.data || [];
  return NextResponse.json({
    can_edit: await canEdit(ctx),
    services: all.filter((s) => !s.employee_id).map(({ employee_id: _e, ...s }) => s),
    own: all.filter((s) => s.employee_id === ctx.employeeId).map(({ employee_id: _e, ...s }) => s),
    offers: (offers.data || []).map((o) => ({ service_id: o.service_id, price: o.price == null ? null : Number(o.price), duration: o.duration })),
  });
}

// Usluge firme koje radi: { all: true } ili { items: [{ service_id, price, duration }] }.
export async function PUT(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const ctx = result.context;
  if (!(await canEdit(ctx))) return forbidden();
  try {
    const body = await request.json().catch(() => ({}));
    let offers: { service_id: string; price: number | null; duration: string | null }[] = [];
    const services = await ctx.admin.from('services').select('id, name').eq('business_id', ctx.businessId).is('employee_id', null);
    if (services.error) throw services.error;
    if (body.all !== true) {
      const cleaned = cleanOffers(body.items, (services.data || []).map((s) => String(s.id)));
      if (!cleaned) return NextResponse.json({ error: 'Provjerite cijene i trajanja (cijena je broj, trajanje npr. 30 min).' }, { status: 400 });
      if (!cleaned.length) return NextResponse.json({ error: 'Označite bar jednu uslugu ili izaberite "Radim sve usluge".' }, { status: 400 });
      offers = cleaned;
    }
    const removed = await ctx.admin.from('employee_services').delete().eq('employee_id', ctx.employeeId);
    if (removed.error) throw removed.error;
    if (offers.length) {
      const inserted = await ctx.admin.from('employee_services').insert(offers.map((o) => ({ ...o, employee_id: ctx.employeeId })));
      if (inserted.error) throw inserted.error;
    }
    const names = new Map((services.data || []).map((s) => [String(s.id), String(s.name)]));
    await tellOwner(ctx, offers.length
      ? `radi ${offers.length} usluga` + (offers.some((o) => o.price != null) ? ', svoje cijene: ' + offers.filter((o) => o.price != null).map((o) => `${names.get(o.service_id)} ${km(o.price)}`).join(', ') : '')
      : 'radi sve usluge po osnovnoj cijeni');
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Uposlenik: usluge nisu sačuvane:', error);
    return NextResponse.json({ error: 'Usluge nije moguće sačuvati.' }, { status: 500 });
  }
}

// Nova usluga uposlenika (vidi se samo kod njega).
export async function POST(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const ctx = result.context;
  if (!(await canEdit(ctx))) return forbidden();
  try {
    const fields = cleanOwnService(await request.json().catch(() => null));
    if (!fields) return NextResponse.json({ error: 'Unesite naziv usluge (cijena je broj, može ostati prazna).' }, { status: 400 });
    const count = await ctx.admin.from('services').select('id', { count: 'exact', head: true }).eq('employee_id', ctx.employeeId);
    if ((count.count || 0) >= 30) return NextResponse.json({ error: 'Najviše 30 vlastitih usluga.' }, { status: 400 });
    // services.user_id je vlasnik firme (kao kod usluga koje dodaje vlasnik).
    const owner = await ctx.admin.from('profiles').select('id').eq('business_id', ctx.businessId).limit(1).maybeSingle();
    if (owner.error || !owner.data) throw owner.error || new Error('Vlasnik firme nije pronađen.');
    const { error } = await ctx.admin.from('services').insert({
      business_id: ctx.businessId,
      user_id: owner.data.id,
      employee_id: ctx.employeeId,
      name: fields.name,
      description: fields.description,
      duration: fields.duration,
      price: fields.price,
      price_on_request: fields.price == null,
    });
    if (error) throw error;
    await tellOwner(ctx, `dodao/la je uslugu ${fields.name}, ${km(fields.price)}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Uposlenik: usluga nije dodana:', error);
    return NextResponse.json({ error: 'Uslugu nije moguće sačuvati.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const ctx = result.context;
  if (!(await canEdit(ctx))) return forbidden();
  try {
    const body = await request.json().catch(() => ({}));
    const fields = cleanOwnService(body);
    if (typeof body.id !== 'string' || !fields) return NextResponse.json({ error: 'Provjerite naziv i cijenu usluge.' }, { status: 400 });
    const { data, error } = await ctx.admin.from('services')
      .update({ name: fields.name, description: fields.description, duration: fields.duration, price: fields.price, price_on_request: fields.price == null })
      .eq('id', body.id).eq('employee_id', ctx.employeeId).eq('business_id', ctx.businessId).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Usluga nije pronađena.' }, { status: 404 });
    await tellOwner(ctx, `promijenio/la je uslugu ${fields.name}, ${km(fields.price)}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Uposlenik: usluga nije promijenjena:', error);
    return NextResponse.json({ error: 'Uslugu nije moguće sačuvati.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const ctx = result.context;
  if (!(await canEdit(ctx))) return forbidden();
  const body = await request.json().catch(() => ({}));
  const { data, error } = await ctx.admin.from('services').delete()
    .eq('id', typeof body.id === 'string' ? body.id : '').eq('employee_id', ctx.employeeId).eq('business_id', ctx.businessId).select('name').maybeSingle();
  if (error) return NextResponse.json({ error: 'Uslugu nije moguće obrisati.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Usluga nije pronađena.' }, { status: 404 });
  await tellOwner(ctx, `obrisao/la je uslugu ${data.name}`);
  return NextResponse.json({ success: true });
}
