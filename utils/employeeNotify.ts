import { sendNativeToUsers, type NativePayload } from './fcm';
import { buildReservationPayload, pushWhen } from './reservationFlow';

// Obavijest uposleniku o NJEGOVOM terminu (vlasnik dobija samo svoje).
// Ide samo osobi kojoj termin pripada; tap otvara "Moj raspored". Greška nikad ne ruši zakazivanje.
export type EmployeeEvent = 'new' | 'cancelled' | 'moved';
type Row = { id?: unknown; employee_id?: unknown; customer_name?: unknown; service_name?: unknown; reservation_date?: unknown };
type Push = (admin: never, userIds: string[], payload: NativePayload) => Promise<{ sent: number }>;

const SCHEDULE_URL = 'https://poslo.one/uposlenik';

export function employeeMessage(event: EmployeeEvent, row: Row, from?: unknown): NativePayload {
  const date = String(row.reservation_date || '');
  const base = { reservationId: String(row.id || ''), service: String(row.service_name || ''), date, name: String(row.customer_name || '') };
  if (event === 'moved') {
    const plain = buildReservationPayload({ ...base, kind: 'new-reservation' });
    const service = base.service.slice(0, 80);
    const old = pushWhen(String(from || ''));
    return { title: plain.title.replace('Novi termin', 'Termin pomjeren'), body: `${service ? `${service}. ` : ''}${old ? `Bilo je ${old}. ` : ''}Dodirnite za detalje.`, url: SCHEDULE_URL };
  }
  const { title, body } = buildReservationPayload({ ...base, kind: event === 'new' ? 'new-reservation' : 'cancelled-reservation' });
  return { title, body, url: SCHEDULE_URL };
}

// true = obavijest je stvarno otišla na telefon uposlenika. false = nije (nema naloga, obavijesti isključene, greška,
// ili je to sam vlasnik): tada je pozivalac šalje vlasniku, da termin ne prođe a da niko ne zna.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function notifyEmployee(admin: any, businessId: string, event: EmployeeEvent, row: Row, from?: unknown, push: Push = sendNativeToUsers as Push): Promise<boolean> {
  if (!businessId || typeof row.employee_id !== 'string' || !row.employee_id) return false;
  try {
    const { data } = await admin.from('employees').select('user_id').eq('id', row.employee_id).eq('business_id', businessId).eq('active', true).maybeSingle();
    const userId = data?.user_id;
    if (!userId) return false; // uposlenik još nije prihvatio pozivnicu
    // Vlasnik koji je i sam uposlenik dobija vlasničku obavijest, ne i ovu.
    const { data: owner } = await admin.from('profiles').select('id').eq('id', userId).eq('business_id', businessId).maybeSingle();
    if (owner) return false;
    const result = await push(admin as never, [String(userId)], employeeMessage(event, row, from));
    return result.sent > 0;
  } catch (error) {
    console.error('Obavijest uposleniku nije poslana:', error);
    return false;
  }
}
