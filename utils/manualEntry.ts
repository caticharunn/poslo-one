import type { SupabaseClient } from '@supabase/supabase-js';
import { categoryOf } from './catalog';
import { bookingMinutes, serviceMinutes } from './duration';
import { offerFor, pickEmployeeId } from './employees';
import { STATUS_LABEL } from './reservationFlow';
import { isStayCategory, planStay } from './stay';

// Brzi unos: termin dogovoren telefonom ili gost koji je upao kasno. Odmah je potvrđen, zauzme kalendar
// (zaštita u bazi i dalje sprečava preklapanje) i ulazi u promet. Klijentu se ništa ne šalje.
// employeeId: kad unosi uposlenik, termin je uvijek njegov.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export type ManualResult = { ok: true; id: string } | { ok: false; status: number; error: string };

export async function createManualEntry(admin: SupabaseClient, businessId: string, body: Record<string, unknown>, opts: { employeeId?: string | null } = {}): Promise<ManualResult> {
  const biz = await admin.from('businesses').select('category, work_start').eq('id', businessId).maybeSingle();
  if (biz.error || !biz.data) return { ok: false, status: 404, error: 'Firma nije pronađena.' };
  const stay = isStayCategory(categoryOf(biz.data.category));

  type ServiceRow = { id: string; name: string; price: number | null; price_on_request: boolean | null; duration: string | null; employee_id: string | null };
  let service: ServiceRow | null = null;
  if (typeof body.service_id === 'string' && body.service_id) {
    const s = await admin.from('services').select('id, name, price, price_on_request, duration, employee_id, details').eq('id', body.service_id).eq('business_id', businessId).maybeSingle();
    if (s.error) return { ok: false, status: 500, error: 'Uslugu nije moguće provjeriti.' };
    if (!s.data) return { ok: false, status: 400, error: 'Usluga nije pronađena.' };
    service = s.data as ServiceRow;
  }

  // Uposlenik: uposlenik upisuje sebi; vlasnik može izabrati aktivnog uposlenika ili niko.
  let employeeId: string | null = opts.employeeId || null;
  if (!opts.employeeId && body.employee_id) {
    const staff = await admin.from('employees').select('id, active').eq('business_id', businessId);
    const picked = pickEmployeeId(body.employee_id, staff.data || []);
    if (picked === false) return { ok: false, status: 400, error: 'Izabrani uposlenik nije dostupan.' };
    employeeId = picked;
  }
  if (service?.employee_id && employeeId && service.employee_id !== employeeId) {
    return { ok: false, status: 400, error: 'Ovu uslugu radi samo jedan uposlenik.' };
  }
  if (service?.employee_id && !employeeId) employeeId = service.employee_id;

  const customerName = text(body.customer_name, 100) || 'Ručni unos';
  const customerPhone = text(body.customer_phone, 30) || null;
  let reservationDate = '';
  let durationMinutes = 60;
  let price: string | null = null;
  let serviceName = '';

  if (stay) {
    if (!service) return { ok: false, status: 400, error: 'Izaberite smještaj (jedinicu).' };
    const plan = planStay(body.check_in, body.check_out, biz.data.work_start);
    if ('error' in plan) return { ok: false, status: 400, error: plan.error };
    reservationDate = plan.reservationDate;
    durationMinutes = plan.durationMinutes;
    serviceName = service.name; // jedinica se prepoznaje po nazivu (kao kod online rezervacije)
    price = service.price_on_request || service.price == null ? null : `${Number(service.price) * plan.nights} KM`;
  } else {
    const date = typeof body.date === 'string' ? body.date : '';
    const time = typeof body.time === 'string' ? body.time : '';
    if (!DATE_RE.test(date) || !TIME_RE.test(time)) return { ok: false, status: 400, error: 'Izaberite datum i vrijeme.' };
    reservationDate = `${date}T${time}:00`;
    let offerPrice: number | null = null;
    let offerDuration: string | null = null;
    if (service && employeeId && !service.employee_id) {
      const offers = await admin.from('employee_services').select('service_id, price, duration').eq('employee_id', employeeId);
      const o = offerFor({ id: employeeId, services: (offers.data || []).map((x) => ({ service_id: String(x.service_id), price: x.price == null ? null : Number(x.price), duration: x.duration })) }, service.id);
      offerPrice = o.price;
      offerDuration = o.duration;
    }
    const custom = Number(body.duration_minutes);
    durationMinutes = Number.isInteger(custom) && custom >= 5 && custom <= 720
      ? Math.max(30, custom) // baza ne prima kraće od 30 min
      : service ? (offerDuration ? bookingMinutes(offerDuration, 60) : serviceMinutes(service.duration, (service as { details?: unknown }).details, 60)) : 60;
    serviceName = service?.name || text(body.label, 150) || 'Zauzeto';
    const amount = service && !service.price_on_request ? (offerPrice ?? (service.price == null ? null : Number(service.price))) : null;
    price = amount == null ? null : `${amount} KM`;
  }

  const inserted = await admin.from('reservations').insert({
    business_id: businessId,
    user_id: null,
    customer_name: customerName,
    customer_phone: customerPhone,
    service_name: serviceName,
    reservation_date: reservationDate,
    status: STATUS_LABEL.confirmed,
    price,
    duration_minutes: durationMinutes,
    ...(employeeId ? { employee_id: employeeId } : {}),
  }).select('id').single();
  if (inserted.error) {
    if ((inserted.error as { code?: string }).code === '23P01' || /POSLO_SLOT_TAKEN/.test(inserted.error.message || '')) {
      return { ok: false, status: 409, error: stay ? 'Ta jedinica je već zauzeta u tim danima.' : 'U to vrijeme već postoji termin.' };
    }
    console.error('Brzi unos nije sačuvan:', inserted.error);
    return { ok: false, status: 500, error: 'Unos nije moguće sačuvati.' };
  }
  return { ok: true, id: String(inserted.data.id) };
}
