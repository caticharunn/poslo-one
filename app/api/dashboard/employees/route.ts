import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { cleanEmployeeName, cleanEmployeeTitle, MAX_EMPLOYEES } from '../../../../utils/employees';

// Uposlenici firme (faza 1): vlasnik ih dodaje, uređuje, sakriva i briše.
// Klijent na stranici firme bira "Kod koga?". Zaštita termina u bazi ostaje ista (cijela firma).
const COLUMNS = 'id, name, title, active, sort, created_at';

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
  return NextResponse.json({ employees: data || [], max: MAX_EMPLOYEES });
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
