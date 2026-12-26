import type { SupabaseClient } from '@supabase/supabase-js';
import {
  TARGET_STATUS,
  actionFromLegacyStatus,
  canApply,
  isExpiredPending,
  durationOf,
  findConflict,
  canCompleteNow,
  parseAction,
  startMs,
  statusKind,
  type ReservationAction,
} from './reservationFlow';
import { reservationStartMs } from './reservationRules';
import { allRows } from './allRows';
import { notifyClientStatus, type ClientNotifyKind } from './clientNotify';
import { sendReviewPrompt } from './reviewPrompt';
import { notifyWaitlist } from './waitlistNotify';
import { loadCrew } from './peopleData';

export const reservationFields = 'id, business_id, user_id, customer_name, customer_phone, customer_email, service_name, reservation_date, status, created_at, price, duration_minutes, employee_id';

type Row = { id: string; employee_id?: string | null; customer_name: string | null; service_name: string | null; reservation_date: string | null };
export type ActionResult = { status: number; json: Record<string, unknown>; action?: ReservationAction; before?: Row; after?: Row };
const reply = (json: Record<string, unknown>, init?: { status: number }): ActionResult => ({ status: init?.status || 200, json });

// Isto za vlasnika i uposlenika. onlyEmployeeId: uposlenik smije mijenjati samo svoje termine.
// Akcije: confirm (POTVRDI), reschedule (DOGOVORI TERMIN), cancel (OTKAŽI), complete (ZAVRŠI).
// Stari klijent šalje { status }; mapira se na akciju. Prihod se računa samo iz 'Završeno' (nepromijenjeno).
export async function applyReservationAction(admin: SupabaseClient, businessId: string, body: { id?: unknown; action?: unknown; status?: unknown; reservation_date?: unknown } | null, onlyEmployeeId?: string): Promise<ActionResult> {
  try {
    const id = typeof body?.id === 'string' ? body.id : '';
    const action = parseAction(body?.action) || (body?.status !== undefined ? actionFromLegacyStatus(body.status) : null);
    if (!id || !action) {
      return reply({ error: 'Zahtjev nije važeći.' }, { status: 400 });
    }

    // Rezervacija se uvijek čita unutar firme iz tokena: tuđi id daje 404.
    let read = admin.from('reservations').select(reservationFields).eq('id', id).eq('business_id', businessId);
    if (onlyEmployeeId) read = read.eq('employee_id', onlyEmployeeId); // uposlenik: tuđi termin kao da ne postoji
    const { data: current, error: readError } = await read.maybeSingle();
    if (readError) throw readError;
    if (!current) return reply({ error: 'Rezervacija nije pronađena.' }, { status: 404 });

    if (!canApply(current.status, action)) {
      return reply(
        { error: 'Ova promjena nije moguća: rezervacija je već ' + String(current.status || 'obrađena').toLowerCase() + '.', reservation: current },
        { status: 409 }
      );
    }

    // Istekli zahtjev (24 h bez odgovora ili je termin počeo) se ne može potvrditi: termin je možda već dat drugome.
    if (action === 'confirm' && isExpiredPending(current)) {
      return reply(
        { error: 'Ovaj zahtjev je istekao (24 sata bez odgovora ili je termin već počeo). Termin je slobodan za druge; dogovorite novi termin s klijentom.', reservation: current },
        { status: 409 }
      );
    }

    if (action === 'complete' && !canCompleteNow(current.reservation_date)) {
      return reply({ error: 'Termin još nije došao. Sam prelazi u Završeno kad počne.', reservation: current }, { status: 409 });
    }

    const update: Record<string, unknown> = { status: TARGET_STATUS[action] };

    if (action === 'confirm' || action === 'reschedule') {
      let start = startMs(current.reservation_date);
      if (action === 'reschedule') {
        start = startMs(body?.reservation_date);
        if (start === null) return reply({ error: 'Unesite ispravan novi datum i vrijeme.' }, { status: 400 });
        // Vrijeme je lokalno (Europe/Sarajevo), ne UTC: bez ovoga je provjera "u budućnosti" kasnila 1-2 sata.
        const realStart = reservationStartMs(body?.reservation_date);
        if (realStart === null || realStart < Date.now() - 5 * 60000) return reply({ error: 'Novi termin mora biti u budućnosti.' }, { status: 400 });
        update.reservation_date = body?.reservation_date;
        // Podsjetnici se računaju za novo vrijeme. Ako je termin već za manje od 24 h, klijent ga upravo dobija u ovoj obavijesti.
        update.reminder_sent_at = realStart - Date.now() > 24 * 3600000 ? null : new Date().toISOString();
        update.soon_reminder_sent_at = null;
      }
      if (start !== null) {
        const others = await allRows<{ id: string; reservation_date: string | null; duration_minutes: number | null; status: string | null; created_at: string; employee_id: string | null }>((from, to) => admin
          .from('reservations')
          .select('id, reservation_date, duration_minutes, status, created_at, employee_id')
          .eq('business_id', businessId)
          .neq('id', id)
          .order('id', { ascending: true })
          .range(from, to));
        // Potvrda se sudara samo s već potvrđenim/dogovorenim terminima; novi termin sa svim neotkazanim.
        // Kalendar po osobi: smetaju samo termini iste osobe (isto pravilo kao u bazi).
        const perPerson = (await loadCrew(admin, businessId))?.perPerson;
        const pool = others.filter((o) => !perPerson || (o.employee_id || null) === (current.employee_id || null)).filter((o) => action === 'reschedule' || ['confirmed', 'rescheduling'].includes(statusKind(o.status)));
        const conflict = findConflict({ id, start, durationMinutes: durationOf(current.duration_minutes) }, pool);
        if (conflict) {
          return reply({ error: 'Termin se preklapa s drugom rezervacijom.' }, { status: 409 });
        }
      }
    }

    // Atomarno: mijenja se samo ako je status još onakav kakvog smo ga pročitali (sprječava dvostruku potvrdu).
    let query = admin.from('reservations').update(update).eq('id', id).eq('business_id', businessId);
    if (onlyEmployeeId) query = query.eq('employee_id', onlyEmployeeId);
    query = current.status === null ? query.is('status', null) : query.eq('status', current.status);
    const { data: updated, error } = await query.select(reservationFields).maybeSingle();
    // Baza (trigger poslo_reservation_guard) odbija novi termin koji se preklapa, i kod istovremenih promjena.
    if (error?.code === '23P01') return reply({ error: 'Termin se preklapa s drugom rezervacijom.' }, { status: 409 });
    if (error) throw error;
    if (!updated) {
      return reply({ error: 'Rezervacija je u međuvremenu promijenjena. Osvježite prikaz.' }, { status: 409 });
    }
    // Klijent dobija mail o potvrdi, otkazivanju/odbijanju i novom terminu (završavanje ne šalje ništa).
    // Greška pri slanju ne poništava promjenu statusa.
    let notified = false;
    const notifyKind: ClientNotifyKind | null =
      action === 'confirm' ? 'confirmed'
      : action === 'reschedule' ? 'rescheduled'
      : action === 'cancel' ? (statusKind(current.status) === 'pending' ? 'declined' : 'cancelled')
      : null;
    if (notifyKind) notified = await notifyClientStatus(admin, notifyKind, updated, action === 'reschedule' ? current.reservation_date : undefined);
    // Otkazan, odbijen ili pomjeren termin oslobađa staro vrijeme: javi onima na listi čekanja.
    if (action === 'cancel' || (action === 'reschedule' && current.reservation_date !== updated.reservation_date)) {
      await notifyWaitlist(admin, businessId, { reservation_date: current.reservation_date, duration_minutes: current.duration_minutes, service_name: current.service_name, user_id: current.user_id, employee_id: current.employee_id });
    }
    // Završen termin: klijent odmah dobije molbu za recenziju (jednom po rezervaciji; inače je šalje cron kad termin prođe).
    const reviewRequested = action === 'complete' ? (await sendReviewPrompt(admin, updated)) === 'sent' : false;
    return { status: 200, json: { success: true, reservation: updated, clientNotified: notified, reviewRequested }, action, before: current as Row, after: updated as Row };
  } catch (error) {
    console.error('Status rezervacije nije promijenjen:', error);
    return reply({ error: 'Status rezervacije nije moguće promijeniti.' }, { status: 500 });
  }
}
