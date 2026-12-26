import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeContext } from '../../../utils/employeeAuth';
import { loadCrew } from '../../../utils/peopleData';
import { sarajevoToday, statusKind } from '../../../utils/reservationFlow';
import { allRows } from '../../../utils/allRows';

// "Moj raspored" za prijavljenog uposlenika: samo njegovi termini (zadnjih 60 dana i budući),
// zarada od završenih termina i usluge koje radi s cijenama. Nema postavki ni podataka drugih uposlenika.
const amount = (price: unknown) => {
  const n = Number(String(price ?? '').replace(/[^0-9.,]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

type EmployeeRow = { id: string; customer_name: string | null; customer_phone: string | null; service_name: string | null; reservation_date: string | null; status: string | null; price: string | null; duration_minutes: number | null };

export async function GET(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const { admin, employeeId, businessId } = result.context;
  try {
    const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
    const crew = await loadCrew(admin, businessId);
    const [biz, me, res, svc, offers] = await Promise.all([
      admin.from('businesses').select('name, slug, logo_url').eq('id', businessId).maybeSingle(),
      admin.from('employees').select('id, name, title, can_edit_services, own_percent').eq('id', employeeId).maybeSingle(),
      allRows<EmployeeRow>((from, to) => admin.from('reservations')
        .select('id, customer_name, customer_phone, service_name, reservation_date, status, price, duration_minutes')
        .eq('business_id', businessId).eq('employee_id', employeeId).gte('reservation_date', since)
        .order('reservation_date', { ascending: true }).order('id', { ascending: true }).range(from, to)),
      admin.from('services').select('id, name, price, price_on_request, duration, employee_id').eq('business_id', businessId).or(`employee_id.is.null,employee_id.eq.${employeeId}`),
      admin.from('employee_services').select('service_id, price, duration').eq('employee_id', employeeId),
    ]);
    for (const r of [biz, me, svc, offers]) if (r.error) throw r.error;

    // Mjesec po vremenu u BiH (server radi po UTC, pa bi iza ponoći prvog u mjesecu bio još stari mjesec).
    const thisMonth = sarajevoToday().slice(0, 7);
    const [year, month] = thisMonth.split('-').map(Number);
    const lastMonth = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
    const done = res.filter((r) => statusKind(r.status) === 'completed');
    const sum = (key: string) => done.filter((r) => String(r.reservation_date).startsWith(key)).reduce((s, r) => s + amount(r.price), 0);

    const own = offers.data || [];
    const services = (svc.data || [])
      .map((s) => {
        const o = own.find((x) => x.service_id === s.id);
        if (!s.employee_id && own.length && !o) return null;
        return {
          name: s.name,
          price: s.price_on_request ? null : o?.price != null ? Number(o.price) : Number(s.price),
          duration: o?.duration || s.duration || '',
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      // Kalendar po osobi: njegovo radno vrijeme i odmor, i radno vrijeme firme (važi dok on ne upiše svoje).
      schedule: crew?.perPerson ? { firm: crew.firm, calendar: crew.staff.find((p) => p.id === employeeId)?.calendar || null } : null,
      business: biz.data,
      employee: me.data,
      can_edit: !!me.data?.can_edit_services,
      own_percent: me.data?.own_percent == null ? null : Number(me.data.own_percent),
      reservations: res,
      earnings: {
        thisMonth: Math.round(sum(thisMonth) * 100) / 100,
        lastMonth: Math.round(sum(lastMonth) * 100) / 100,
        completedThisMonth: done.filter((r) => String(r.reservation_date).startsWith(thisMonth)).length,
      },
      services,
    });
  } catch (error) {
    console.error('Raspored uposlenika:', error);
    return NextResponse.json({ error: 'Raspored nije moguće učitati.' }, { status: 500 });
  }
}

// Uposlenik sam upiše svoj procenat (samo za prikaz "Moj dio"; null = bez procenta).
export async function PATCH(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const body = await request.json().catch(() => ({}));
  const raw = body?.own_percent;
  const value = raw === null || raw === '' ? null : Number(String(raw).replace(',', '.'));
  if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100)) {
    return NextResponse.json({ error: 'Procenat je broj od 0 do 100.' }, { status: 400 });
  }
  const { error } = await result.context.admin.from('employees').update({ own_percent: value }).eq('id', result.context.employeeId);
  if (error) return NextResponse.json({ error: 'Procenat nije moguće sačuvati.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
