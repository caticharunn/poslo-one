import { sendNativeToUsers, type NativePayload } from './fcm';
import { sendMail, type Mail } from './mail';
import { buildReservationPayload, firstNameOf, pushWhen } from './reservationFlow';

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

export function employeeMail(event: EmployeeEvent, row: Row, to: string, firm: string, from?: unknown): Mail {
  const title = event === 'new' ? 'Novi termin' : event === 'cancelled' ? 'Termin je otkazan' : 'Termin je pomjeren';
  const when = pushWhen(String(row.reservation_date || ''));
  return {
    to, title, subject: `${title}: ${when} - ${firm}`,
    // Bez prezimena i telefona klijenta: puni podaci su u aplikaciji, iza prijave.
    rows: [['Firma', firm], ['Usluga', String(row.service_name || '')], ['Klijent', firstNameOf(row.customer_name)], ...(event === 'moved' ? [['Bilo je', pushWhen(String(from || ''))] as [string, string]] : []), [event === 'moved' ? 'Novo vrijeme' : 'Termin', when]],
    link: { url: SCHEDULE_URL, label: 'Otvori moj raspored' },
  };
}

// true = obavijest je stvarno otišla na telefon uposlenika. false = nije (nema naloga, obavijesti isključene, greška,
// ili je to sam vlasnik): tada je pozivalac šalje vlasniku, da termin ne prođe a da niko ne zna.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function notifyEmployee(admin: any, businessId: string, event: EmployeeEvent, row: Row, from?: unknown, push: Push = sendNativeToUsers as Push, mail: (m: Mail) => Promise<boolean> = sendMail): Promise<boolean> {
  if (!businessId || typeof row.employee_id !== 'string' || !row.employee_id) return false;
  try {
    const { data } = await admin.from('employees').select('user_id').eq('id', row.employee_id).eq('business_id', businessId).eq('active', true).maybeSingle();
    const userId = data?.user_id;
    if (!userId) return false; // uposlenik još nije prihvatio pozivnicu
    // Vlasnik koji je i sam uposlenik dobija vlasničku obavijest, ne i ovu.
    const { data: owner } = await admin.from('profiles').select('id').eq('id', userId).eq('business_id', businessId).maybeSingle();
    if (owner) return false;
    const [pushed] = await Promise.allSettled([
      push(admin as never, [String(userId)], employeeMessage(event, row, from)),
      emailEmployee(admin, businessId, String(userId), (to, firm) => mail(employeeMail(event, row, to, firm, from))),
    ]);
    if (pushed.status === 'rejected') throw pushed.reason;
    return pushed.value.sent > 0;
  } catch (error) {
    console.error('Obavijest uposleniku nije poslana:', error);
    return false;
  }
}

// E-mail ide samo na adresu koju je uposlenik potvrdio (prihvatio pozivnicu ili već ima nalog):
// ako je vlasnik pogriješio slovo u adresi, podaci o terminu ne odu nepoznatoj osobi.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function emailEmployee(admin: any, businessId: string, userId: string, send: (to: string, firm: string) => Promise<boolean>) {
  try {
    const [{ data: account }, { data: firm }] = await Promise.all([
      admin.auth.admin.getUserById(userId),
      admin.from('businesses').select('name').eq('id', businessId).maybeSingle(),
    ]);
    const user = account?.user;
    if (user?.email && user.email_confirmed_at) await send(String(user.email), String(firm?.name || 'POSLO ONE'));
  } catch (error) {
    console.error('E-mail uposleniku nije poslan:', error);
  }
}
