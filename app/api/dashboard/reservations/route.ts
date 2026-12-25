import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { applyReservationAction, reservationFields } from '../../../../utils/reservationAction';
import { withEmployeeNames } from '../../../../utils/employees';
import { createManualEntry } from '../../../../utils/manualEntry';

export async function GET(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;

  try {
    const reservations: Record<string, unknown>[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await result.context.admin
        .from('reservations')
        .select(reservationFields)
        .eq('business_id', result.context.businessId)
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      reservations.push(...(data || []));
      if (!data || data.length < pageSize) break;
    }
    return NextResponse.json({ reservations: await withEmployeeNames(result.context.admin, result.context.businessId, reservations as { employee_id?: string | null; service_name?: string | null }[]) });
  } catch (error) {
    console.error('Rezervacije biznisa nisu učitane:', error);
    return NextResponse.json({ error: 'Rezervacije nije moguće učitati.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const done = await applyReservationAction(result.context.admin, result.context.businessId, await request.json().catch(() => null));
  return NextResponse.json(done.json, { status: done.status });
}

// Brzi unos vlasnika: termin dogovoren telefonom ili zauzetost (npr. gost upao kasno).
export async function POST(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const body = await request.json().catch(() => ({}));
  const created = await createManualEntry(result.context.admin, result.context.businessId, body && typeof body === 'object' ? body : {});
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: created.status });
  return NextResponse.json({ success: true, id: created.id });
}
