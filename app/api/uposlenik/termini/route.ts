import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeContext } from '../../../../utils/employeeAuth';
import { applyReservationAction } from '../../../../utils/reservationAction';

// Uposlenik pomjera, otkazuje, potvrđuje i završava SAMO svoje termine (osoba je iz naloga, ne iz zahtjeva).
// Klijent dobije istu obavijest kao kad to uradi vlasnik;
// vlasnik promjenu vidi u kalendaru, bez obavijesti (dobija samo svoje termine).

export async function PATCH(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const { admin, businessId, employeeId } = result.context;
  const done = await applyReservationAction(admin, businessId, await request.json().catch(() => null), employeeId);
  // Bez reda iz baze: uposlenik ne dobija e-mail klijenta; ekran sam osvježi raspored.
  return NextResponse.json(done.after ? { success: true } : { error: done.json.error }, { status: done.status });
}
