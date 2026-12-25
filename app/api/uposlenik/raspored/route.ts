import { NextRequest, NextResponse } from 'next/server';
import { getEmployeeContext } from '../../../../utils/employeeAuth';
import { saveCalendarChange } from '../../../../utils/calendarChange';
import { dateRanges } from '../../../../utils/people';
import { notifyBusinessPush } from '../../../../utils/pushSender';

// Uposlenik mijenja SAMO svoj kalendar: osoba se uzima iz naloga (token), a ne iz zahtjeva.
// Cijelu firmu i druge osobe ne može zaključati. Vlasnik dobije obavijest.
const short = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;

export async function PATCH(request: NextRequest) {
  const result = await getEmployeeContext(request);
  if (result.response) return result.response;
  const { admin, businessId, employeeId, name } = result.context;
  const saved = await saveCalendarChange(admin, businessId, employeeId, await request.json().catch(() => ({})));
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.status });
  const c = saved.change;
  const days = (list: string[]) => dateRanges(list).slice(0, 3).map((r) => (r.from === r.to ? short(r.from) : `${short(r.from)} – ${short(r.to)}`)).join(', ');
  const text = c.action === 'week' ? 'promijenjeno radno vrijeme'
    : c.action === 'close' ? `odmor ${days(c.dates)}`
    : c.action === 'open' ? `ponovo radi ${days(c.dates)}`
    : c.action === 'block' ? `zaključano ${short(c.block.date)} ${c.block.start}–${c.block.end}`
    : c.action === 'unblock' ? `otključano ${short(c.block.date)} ${c.block.start}–${c.block.end}` : '';
  try {
    await notifyBusinessPush(admin, businessId, { title: 'Uposlenik je promijenio raspored', body: `${name}: ${text}`.slice(0, 180), url: '/dashboard/reservations', tag: `employee-calendar-${employeeId}` });
  } catch (error) {
    console.error('Obavijest vlasniku o rasporedu uposlenika:', error);
  }
  return NextResponse.json({ success: true });
}
