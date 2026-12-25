import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { loadCrew } from '../../../../utils/peopleData';
import { saveCalendarChange } from '../../../../utils/calendarChange';
import { OWNER } from '../../../../utils/people';

export const dynamic = 'force-dynamic';

// Kalendari svih osoba u firmi (vlasnik i uposlenici). Vlasnik mijenja svoj, uposlenikov ili kalendar cijele firme.
export async function GET(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  try {
    const crew = await loadCrew(result.context.admin, result.context.businessId);
    if (!crew?.perPerson) return NextResponse.json({ per_person: false });
    return NextResponse.json({
      per_person: true,
      firm: crew.firm,
      owner: { calendar: crew.ownerCalendar, takes: crew.people.some((p) => p.id === OWNER) },
      employees: crew.staff.map(({ id, name, title, active, calendar, services }) => ({ id, name, title, active, calendar, services })),
    });
  } catch (error) {
    console.error('Kalendari osoba nisu učitani:', error);
    return NextResponse.json({ error: 'Kalendare nije moguće učitati.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const body = await request.json().catch(() => ({}));
  const person = typeof body?.person === 'string' ? body.person : '';
  if (person !== OWNER && person !== 'firm' && !/^[0-9a-f-]{36}$/i.test(person)) return NextResponse.json({ error: 'Izaberite na koga se odnosi.' }, { status: 400 });
  const saved = await saveCalendarChange(result.context.admin, result.context.businessId, person, body);
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.status });
  return NextResponse.json({ success: true });
}
