import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeContext } from '../../../../utils/employeeAuth';
import { applyReservationAction } from '../../../../utils/reservationAction';
import { notifyBusinessPush } from '../../../../utils/pushSender';

// Uposlenik pomjera, otkazuje, potvrđuje i završava SAMO svoje termine (osoba je iz naloga, ne iz zahtjeva).
// Klijent dobije istu obavijest kao kad to uradi vlasnik; vlasnik dobije obavijest o pomjeranju i otkazivanju.
const when = (v: unknown) => { const d = String(v || ''); return `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}. u ${d.slice(11, 16)}`; };

export async function PATCH(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const { admin, businessId, employeeId, name } = result.context;
  const done = await applyReservationAction(admin, businessId, await request.json().catch(() => null), employeeId);
  if (done.before && (done.action === 'cancel' || done.action === 'reschedule')) {
    const text = done.action === 'cancel'
      ? `${name}: otkazan termin ${when(done.before.reservation_date)}`
      : `${name}: termin pomjeren sa ${when(done.before.reservation_date)} na ${when(done.after?.reservation_date)}`;
    try {
      await notifyBusinessPush(admin, businessId, { title: done.action === 'cancel' ? 'Uposlenik je otkazao termin' : 'Uposlenik je pomjerio termin', body: text.slice(0, 180), url: '/dashboard/reservations', tag: `employee-reservation-${done.before.id}` });
    } catch (error) {
      console.error('Obavijest vlasniku o terminu uposlenika:', error);
    }
  }
  // Bez reda iz baze: uposlenik ne dobija e-mail klijenta; ekran sam osvježi raspored.
  return NextResponse.json(done.after ? { success: true } : { error: done.json.error }, { status: done.status });
}
