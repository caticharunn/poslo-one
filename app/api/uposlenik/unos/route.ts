import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeContext } from '../../../../utils/employeeAuth';
import { createManualEntry } from '../../../../utils/manualEntry';

// Brzi unos uposlenika: termin uvijek ide njemu (npr. klijent ga nazvao direktno).
export async function POST(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const body = await request.json().catch(() => ({}));
  const created = await createManualEntry(result.context.admin, result.context.businessId, body && typeof body === 'object' ? body : {}, { employeeId: result.context.employeeId });
  if (!created.ok) return NextResponse.json({ error: created.error }, { status: created.status });
  return NextResponse.json({ success: true, id: created.id });
}
