import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { parseServicePrice } from '../../../../utils/servicePrice';
import type { SupabaseClient } from '@supabase/supabase-js';
import { canEditCatalogData, PLAN_LOCK_MESSAGE } from '../../../../utils/plan';
import { MEDIA_BUCKET, listServicePhotos, servicesFolder } from '../../../../utils/gallery';
import { normalizeDetails } from '../../../../utils/amenities';

// Starter paket ne mijenja usluge i cijene (to radi POSLO ONE za njih).
async function planLocked(admin: SupabaseClient, businessId: string) {
  const { data } = await admin.from('businesses').select('plan, created_at').eq('id', businessId).maybeSingle();
  return !canEditCatalogData(data?.plan, data?.created_at);
}

function serviceFields(body: Record<string, unknown>) {
  if (typeof body.name !== 'string' || !body.name.trim()) return null;
  const priceFields = parseServicePrice(body);
  if (!priceFields) return null;
  if (body.duration != null && typeof body.duration !== 'string' && typeof body.duration !== 'number') return null;
  if (body.description != null && typeof body.description !== 'string') return null;
  if (body.group_name != null && typeof body.group_name !== 'string') return null;
  return {
    name: body.name.trim(),
    description: typeof body.description === 'string' ? body.description.trim() || null : null,
    duration: body.duration == null ? null : String(body.duration),
    ...priceFields,
    // Grupa (npr. "Šišanje") se mijenja samo ako je poslana, da stariji klijenti ne obrišu grupu.
    ...('group_name' in body ? { group_name: typeof body.group_name === 'string' ? body.group_name.trim().replace(/\s+/g, ' ').slice(0, 40) || null : null } : {}),
    // Sadržaji (WiFi, parking...) i za smještaj kvadratura, osobe i kreveti; mijenjaju se samo ako su poslani.
    ...('details' in body ? { details: normalizeDetails(body.details) } : {}),
  };
}

export async function GET(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const { data, error } = await result.context.admin
    .from('services')
    .select('id, name, description, duration, price, price_on_request, group_name, employee_id, created_at')
    .eq('business_id', result.context.businessId)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Usluge nije moguće učitati.' }, { status: 500 });
  // Sadržaji se čitaju posebno: ako kolona još ne postoji, usluge rade kao prije.
  const extra = await result.context.admin.from('services').select('id, details').eq('business_id', result.context.businessId);
  const details = new Map((extra.error ? [] : extra.data || []).map((r) => [String(r.id), r.details || {}]));
  // Usluge koje su uposlenici sami dodali dobiju ime uposlenika (vlasnik ih vidi i može urediti ili obrisati).
  const list = (data || []).map((s) => ({ ...s, details: details.get(String(s.id)) || {} }));
  if (!list.some((s) => s.employee_id)) return NextResponse.json({ services: list });
  const staff = await result.context.admin.from('employees').select('id, name').eq('business_id', result.context.businessId);
  const names = new Map((staff.data || []).map((e) => [String(e.id), String(e.name)]));
  return NextResponse.json({ services: list.map((s) => ({ ...s, employee_name: s.employee_id ? names.get(String(s.employee_id)) || null : null })) });
}

export async function POST(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  if (await planLocked(result.context.admin, result.context.businessId)) {
    return NextResponse.json({ error: PLAN_LOCK_MESSAGE, planLocked: true }, { status: 403 });
  }
  try {
    const body = await request.json();
    const fields = serviceFields(body);
    if (!fields) return NextResponse.json({ error: 'Provjerite naziv, trajanje i cijenu usluge.' }, { status: 400 });
    const { error } = await result.context.admin.from('services').insert({
      ...fields,
      business_id: result.context.businessId,
      user_id: result.context.user.id,
    });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Usluga nije kreirana:', error);
    return NextResponse.json({ error: 'Uslugu nije moguće sačuvati.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  if (await planLocked(result.context.admin, result.context.businessId)) {
    return NextResponse.json({ error: PLAN_LOCK_MESSAGE, planLocked: true }, { status: 403 });
  }
  try {
    const body = await request.json();
    const fields = serviceFields(body);
    if (typeof body.id !== 'string' || !fields) {
      return NextResponse.json({ error: 'Provjerite podatke usluge.' }, { status: 400 });
    }
    const { data, error } = await result.context.admin.from('services')
      .update(fields)
      .eq('id', body.id)
      .eq('business_id', result.context.businessId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Usluga nije pronađena.' }, { status: 404 });
    // Uređivanje ne dira slike usluge (brišu se samo kad se obriše usluga, u DELETE ispod).
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Usluga nije ažurirana:', error);
    return NextResponse.json({ error: 'Uslugu nije moguće sačuvati.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  if (await planLocked(result.context.admin, result.context.businessId)) {
    return NextResponse.json({ error: PLAN_LOCK_MESSAGE, planLocked: true }, { status: 403 });
  }
  try {
    const body = await request.json();
    if (typeof body.id !== 'string') return NextResponse.json({ error: 'ID usluge nije važeći.' }, { status: 400 });
    const { data, error } = await result.context.admin.from('services')
      .delete()
      .eq('id', body.id)
      .eq('business_id', result.context.businessId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Usluga nije pronađena.' }, { status: 404 });
    // Slike obrisane usluge se uklanjaju iz storagea (greška ovdje ne vraća uslugu).
    const photos = (await listServicePhotos(result.context.admin, result.context.businessId))[data.id] || [];
    if (photos.length) {
      await result.context.admin.storage.from(MEDIA_BUCKET)
        .remove(photos.map((p) => `${servicesFolder(result.context.businessId)}/${p.name}`))
        .catch(() => null);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Usluga nije obrisana:', error);
    return NextResponse.json({ error: 'Uslugu nije moguće obrisati.' }, { status: 500 });
  }
}