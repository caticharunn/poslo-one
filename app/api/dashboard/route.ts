import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getOwnerContext } from '../../../utils/ownerAuth';
import { safeHttpUrl } from '../../../utils/growthEmails';
import { jobsEnabled } from '../../../utils/jobs';
import { categoryOf } from '../../../utils/catalog';
import { canEditCatalogData, PLAN_LOCK_MESSAGE, PRO_ONLY_BUSINESS_FIELDS } from '../../../utils/plan';
import { normalizeSchedule } from '../../../utils/schedule';
import { withEmployeeNames } from '../../../utils/employees';

const RESERVATION_FIELDS = 'id, business_id, user_id, customer_name, customer_phone, customer_email, service_name, reservation_date, status, created_at, price, duration_minutes, employee_id';

async function loadReservations(admin: SupabaseClient, businessId: string) {
  const reservations: Record<string, unknown>[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await admin
      .from('reservations')
      .select(RESERVATION_FIELDS)
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    reservations.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return withEmployeeNames(admin, businessId, reservations as { employee_id?: string | null; service_name?: string | null }[]);
}

export async function GET(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;

  try {
    const { admin, businessId, user } = result.context;
    // scope=business: lagan odgovor bez rezervacija (za layout i postavke).
    const lightweight = request.nextUrl.searchParams.get('scope') === 'business';
    const [businessResult, reservations, servicesResult, profileResult, scheduleResult, noticeResult] = await Promise.all([
      admin.from('businesses')
        .select('id, name, slug, category, city, address, phone, owner_email, work_start, work_end, work_days, google_review_url, rebook_weeks, closed_dates, logo_url, plan, plan_until, auto_confirm, jobs_mode, created_at')
        .eq('id', businessId)
        .single(),
      lightweight ? Promise.resolve([] as Record<string, unknown>[]) : loadReservations(admin, businessId),
      admin.from('services').select('id, price_on_request').eq('business_id', businessId),
      admin.from('profiles').select('name').eq('id', user.id).maybeSingle(),
      // Posebno: ako kolona schedule još ne postoji, panel radi kao prije.
      admin.from('businesses').select('schedule').eq('id', businessId).maybeSingle(),
      admin.from('businesses').select('cancel_notice_hours').eq('id', businessId).maybeSingle(),
    ]);

    if (businessResult.error) throw businessResult.error;
    if (servicesResult.error) throw servicesResult.error;

    const services = servicesResult.data || [];
    return NextResponse.json({
      business: { ...businessResult.data, cancel_notice_hours: noticeResult.error ? 2 : ((noticeResult.data as { cancel_notice_hours?: number } | null)?.cancel_notice_hours ?? 2), schedule: scheduleResult.error ? null : normalizeSchedule((scheduleResult.data as { schedule?: unknown } | null)?.schedule), jobs_enabled: jobsEnabled(businessResult.data || {}, services, categoryOf) },
      reservations,
      serviceCount: services.length,
      ownerName: typeof profileResult.data?.name === 'string' ? profileResult.data.name : '',
    });
  } catch (error) {
    console.error('Dashboard podaci nisu učitani:', error);
    return NextResponse.json({ error: 'Podatke nije moguće učitati.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;

  try {
    const body = await request.json();
    const allowedFields = ['name', 'category', 'city', 'address', 'phone', 'owner_email', 'work_start', 'work_end', 'work_days', 'google_review_url', 'rebook_weeks', 'closed_dates', 'auto_confirm', 'jobs_mode', 'schedule', 'cancel_notice_hours'];
    const changes = Object.fromEntries(
      Object.entries(body).filter(([key]) => allowedFields.includes(key)),
    );

    // Starter: radno vrijeme i zaključani dani su nakon prvih 30 dana zaključani.
    if (PRO_ONLY_BUSINESS_FIELDS.some((field) => field in changes)) {
      const { data: planRow } = await result.context.admin.from('businesses').select('plan, created_at').eq('id', result.context.businessId).maybeSingle();
      if (!canEditCatalogData(planRow?.plan, planRow?.created_at)) {
        for (const field of PRO_ONLY_BUSINESS_FIELDS) delete changes[field];
        if (body.require_pro_fields) return NextResponse.json({ error: PLAN_LOCK_MESSAGE, planLocked: true }, { status: 403 });
      }
    }

    const ownerName = typeof body.owner_name === 'string' ? body.owner_name.trim().slice(0, 100) : null;
    if (typeof body.owner_name !== 'undefined' && ownerName === null) {
      return NextResponse.json({ error: 'Ime vlasnika nije važeće.' }, { status: 400 });
    }

    // Pojedine postavke (potvrda, otkazivanje) stižu same; naziv se provjerava samo kad se mijenja.
    if ('name' in changes && (typeof changes.name !== 'string' || !changes.name.trim())) {
      return NextResponse.json({ error: 'Unesite naziv biznisa.' }, { status: 400 });
    }
    if (Object.keys(changes).length === 0) {
      return NextResponse.json({ error: 'Nema izmjene za spremanje.' }, { status: 400 });
    }
    if ('work_days' in changes && (!Array.isArray(changes.work_days) || changes.work_days.some((day) => typeof day !== 'string'))) {
      return NextResponse.json({ error: 'Odabrani radni dani nisu važeći.' }, { status: 400 });
    }
    for (const field of ['category', 'city', 'address', 'phone', 'owner_email', 'work_start', 'work_end'] as const) {
      if (field in changes && changes[field] !== null && typeof changes[field] !== 'string') {
        return NextResponse.json({ error: 'Podaci biznisa nisu važeći.' }, { status: 400 });
      }
    }

    if ('google_review_url' in changes && changes.google_review_url !== null) {
      const raw = typeof changes.google_review_url === 'string' ? changes.google_review_url.trim() : '';
      if (raw) {
        const safe = safeHttpUrl(raw);
        if (!safe || raw.length > 500) return NextResponse.json({ error: 'Link za Google recenzije nije ispravan.' }, { status: 400 });
        changes.google_review_url = safe;
      } else changes.google_review_url = null;
    }
    if ('rebook_weeks' in changes && changes.rebook_weeks !== null) {
      const weeks = Number(changes.rebook_weeks);
      if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return NextResponse.json({ error: 'Broj sedmica nije ispravan.' }, { status: 400 });
      changes.rebook_weeks = weeks;
    }
    if ('cancel_notice_hours' in changes) {
      const h = Number(changes.cancel_notice_hours);
      if (!Number.isInteger(h) || h < 0 || h > 168) return NextResponse.json({ error: 'Broj sati nije ispravan.' }, { status: 400 });
      changes.cancel_notice_hours = h;
    }
    if ('auto_confirm' in changes) changes.auto_confirm = changes.auto_confirm !== false;
    if ('jobs_mode' in changes && changes.jobs_mode !== null && changes.jobs_mode !== 'on' && changes.jobs_mode !== 'off') {
      return NextResponse.json({ error: 'Neispravan izbor.' }, { status: 400 });
    }
    if ('closed_dates' in changes) {
      const list = changes.closed_dates;
      if (!Array.isArray(list) || list.length > 366 || list.some((d) => typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d))) {
        return NextResponse.json({ error: 'Zaključani dani nisu ispravni.' }, { status: 400 });
      }
      changes.closed_dates = [...new Set(list as string[])].sort();
    }

    if ('schedule' in changes) {
      if (changes.schedule !== null && (typeof changes.schedule !== 'object' || JSON.stringify(changes.schedule).length > 20000)) {
        return NextResponse.json({ error: 'Raspored nije ispravan.' }, { status: 400 });
      }
      changes.schedule = normalizeSchedule(changes.schedule);
    }

    const limits: Record<string, number> = { name: 150, category: 150, city: 100, address: 200, phone: 40, owner_email: 120 };
    for (const [field, max] of Object.entries(limits)) {
      const value = changes[field];
      if (typeof value === 'string' && value.trim().length > max) {
        return NextResponse.json({ error: 'Uneseni podatak je predugačak.' }, { status: 400 });
      }
    }
    const ownerEmail = typeof changes.owner_email === 'string' ? changes.owner_email.trim() : '';
    if (ownerEmail && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(ownerEmail)) {
      return NextResponse.json({ error: 'Unesite ispravnu e-mail adresu.' }, { status: 400 });
    }
    for (const field of ['work_start', 'work_end'] as const) {
      const value = changes[field];
      if (typeof value === 'string' && value.trim() && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value.trim())) {
        return NextResponse.json({ error: 'Radno vrijeme nije u ispravnom formatu.' }, { status: 400 });
      }
    }

    const { data, error } = await result.context.admin
      .from('businesses')
      .update(Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, typeof value === 'string' ? value.trim() || null : value])))
      .eq('id', result.context.businessId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Biznis nije pronađen.' }, { status: 404 });
    if (ownerName) {
      // Uvijek vlastiti profil prijavljenog korisnika, nikad id iz zahtjeva.
      const { error: profileError } = await result.context.admin
        .from('profiles')
        .update({ name: ownerName })
        .eq('id', result.context.user.id);
      if (profileError) throw profileError;
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Podaci biznisa nisu sačuvani:', error);
    return NextResponse.json({ error: 'Promjene nije moguće sačuvati.' }, { status: 500 });
  }
}