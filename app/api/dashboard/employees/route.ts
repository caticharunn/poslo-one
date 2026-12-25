import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { loadCrew } from '../../../../utils/peopleData';
import { wallNow } from '../../../../utils/people';
import { statusKind } from '../../../../utils/reservationFlow';
import { cleanEmployeeName, cleanEmployeeTitle, cleanOffers, MAX_EMPLOYEES, type EmployeeOffer } from '../../../../utils/employees';

// Uposlenici firme (faza 1): vlasnik ih dodaje, uređuje, sakriva i briše.
// Klijent na stranici firme bira "Kod koga?". Svaka osoba ima svoj kalendar (utils/people.ts).
const COLUMNS = 'id, name, title, active, sort, created_at, email, user_id, can_edit_services';

export async function GET(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const { data, error } = await result.context.admin
    .from('employees')
    .select(COLUMNS)
    .eq('business_id', result.context.businessId)
    .order('sort', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) return NextResponse.json({ error: 'Uposlenike nije moguće učitati.' }, { status: 500 });
  const list = data || [];
  const offers = list.length
    ? await result.context.admin.from('employee_services').select('employee_id, service_id, price, duration').in('employee_id', list.map((e) => e.id))
    : { data: [], error: null };
  const rows = (offers.error ? [] : offers.data || []) as { employee_id: string; service_id: string; price: number | null; duration: string | null }[];
  return NextResponse.json({
    employees: list.map(({ user_id, ...e }) => ({ ...e, has_login: !!user_id, services: rows.filter((o) => o.employee_id === e.id).map(({ service_id, price, duration }) => ({ service_id, price: price == null ? null : Number(price), duration })) })),
    max: MAX_EMPLOYEES,
  });
}

export async function POST(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  try {
    const body = await request.json().catch(() => ({}));
    const name = cleanEmployeeName(body.name);
    if (!name) return NextResponse.json({ error: 'Unesite ime uposlenika.' }, { status: 400 });
    const { count, error: countError } = await result.context.admin
      .from('employees')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', result.context.businessId);
    if (countError) throw countError;
    if ((count || 0) >= MAX_EMPLOYEES) {
      return NextResponse.json({ error: `Najviše ${MAX_EMPLOYEES} uposlenika po firmi.` }, { status: 400 });
    }
    const { error } = await result.context.admin.from('employees').insert({
      business_id: result.context.businessId,
      name,
      title: cleanEmployeeTitle(body.title),
      sort: count || 0,
    });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Uposlenik nije dodan:', error);
    return NextResponse.json({ error: 'Uposlenika nije moguće sačuvati.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  try {
    const body = await request.json().catch(() => ({}));
    if (typeof body.id !== 'string' || !body.id) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 400 });
    const fields: Record<string, unknown> = {};
    if ('name' in body) {
      const name = cleanEmployeeName(body.name);
      if (!name) return NextResponse.json({ error: 'Unesite ime uposlenika.' }, { status: 400 });
      fields.name = name;
    }
    if ('title' in body) fields.title = cleanEmployeeTitle(body.title);
    if ('can_edit_services' in body) {
      if (typeof body.can_edit_services !== 'boolean') return NextResponse.json({ error: 'Neispravna dozvola.' }, { status: 400 });
      fields.can_edit_services = body.can_edit_services;
    }
    if ('active' in body) {
      if (typeof body.active !== 'boolean') return NextResponse.json({ error: 'Neispravan status.' }, { status: 400 });
      fields.active = body.active;
    }
    if ('sort' in body) {
      const sort = Number(body.sort);
      if (!Number.isInteger(sort) || sort < 0 || sort > 1000) return NextResponse.json({ error: 'Neispravan redoslijed.' }, { status: 400 });
      fields.sort = sort;
    }
    if (!Object.keys(fields).length) return NextResponse.json({ error: 'Nema izmjena.' }, { status: 400 });
    const { data, error } = await result.context.admin
      .from('employees')
      .update(fields)
      .eq('id', body.id)
      .eq('business_id', result.context.businessId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Uposlenik nije ažuriran:', error);
    return NextResponse.json({ error: 'Uposlenika nije moguće sačuvati.' }, { status: 500 });
  }
}

// Brisanje: stari termini ostaju, samo im se ukloni uposlenik (u bazi: on delete set null).
export async function DELETE(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  try {
    const body = await request.json().catch(() => ({}));
    if (typeof body.id !== 'string' || !body.id) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 400 });
    // Budući termini bi poslije brisanja prešli vlasniku i mogli se preklopiti s njegovima: prvo ih treba riješiti.
    const crew = await loadCrew(result.context.admin, result.context.businessId);
    if (crew?.perPerson) {
      const { data: next, error: nextError } = await result.context.admin.from('reservations').select('status')
        .eq('business_id', result.context.businessId).eq('employee_id', body.id).gte('reservation_date', wallNow().date);
      if (nextError) throw nextError;
      const waiting = (next || []).filter((r) => !['cancelled', 'expired', 'completed'].includes(statusKind(r.status))).length;
      if (waiting) return NextResponse.json({ error: `Ova osoba ima zakazane termine (${waiting}). Prvo ih završite ili otkažite, ili osobu sakrijte: klijenti je više ne vide, a termini ostaju.` }, { status: 409 });
    }
    const { data, error } = await result.context.admin
      .from('employees')
      .delete()
      .eq('id', body.id)
      .eq('business_id', result.context.businessId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Uposlenik nije obrisan:', error);
    return NextResponse.json({ error: 'Uposlenika nije moguće obrisati.' }, { status: 500 });
  }
}

// Usluge i cijene uposlenika: { employee_id, all: true } = radi sve po osnovnoj cijeni,
// ili { employee_id, items: [{ service_id, price, duration }] } = samo te usluge (cijena/trajanje prazno = osnovno).
export async function PUT(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  try {
    const { admin, businessId } = result.context;
    const body = await request.json().catch(() => ({}));
    const employeeId = typeof body.employee_id === 'string' ? body.employee_id : '';
    const staff = await admin.from('employees').select('id').eq('id', employeeId).eq('business_id', businessId).maybeSingle();
    if (staff.error) throw staff.error;
    if (!staff.data) return NextResponse.json({ error: 'Uposlenik nije pronađen.' }, { status: 404 });
    let offers: EmployeeOffer[] = [];
    if (body.all !== true) {
      const services = await admin.from('services').select('id').eq('business_id', businessId).is('employee_id', null);
      if (services.error) throw services.error;
      const cleaned = cleanOffers(body.items, (services.data || []).map((s) => String(s.id)));
      if (!cleaned) return NextResponse.json({ error: 'Provjerite cijene i trajanja (cijena je broj, trajanje npr. 30 min).' }, { status: 400 });
      if (!cleaned.length) return NextResponse.json({ error: 'Označite bar jednu uslugu ili izaberite "Radi sve usluge".' }, { status: 400 });
      offers = cleaned;
    }
    const removed = await admin.from('employee_services').delete().eq('employee_id', employeeId);
    if (removed.error) throw removed.error;
    if (offers.length) {
      const inserted = await admin.from('employee_services').insert(offers.map((o) => ({ ...o, employee_id: employeeId })));
      if (inserted.error) throw inserted.error;
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Usluge uposlenika nisu sačuvane:', error);
    return NextResponse.json({ error: 'Usluge uposlenika nije moguće sačuvati.' }, { status: 500 });
  }
}
