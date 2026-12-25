import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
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
} from '../../../../utils/reservationFlow';
import { reservationStartMs } from '../../../../utils/reservationRules';
import { notifyClientStatus, type ClientNotifyKind } from '../../../../utils/clientNotify';
import { sendReviewPrompt } from '../../../../utils/reviewPrompt';
import { withEmployeeNames } from '../../../../utils/employees';
import { createManualEntry } from '../../../../utils/manualEntry';
import { notifyWaitlist } from '../../../../utils/waitlistNotify';
import { loadCrew } from '../../../../utils/peopleData';

const reservationFields = 'id, business_id, user_id, customer_name, customer_phone, customer_email, service_name, reservation_date, status, created_at, price, duration_minutes, employee_id';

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

// Akcije: confirm (POTVRDI), reschedule (DOGOVORI TERMIN), cancel (OTKAŽI), complete (ZAVRŠI).
// Stari klijent šalje { status }; mapira se na akciju. Prihod se računa samo iz 'Završeno' (nepromijenjeno).
export async function PATCH(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const { admin, businessId } = result.context;

  try {
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id : '';
    const action = parseAction(body?.action) || (body?.status !== undefined ? actionFromLegacyStatus(body.status) : null);
    if (!id || !action) {
      return NextResponse.json({ error: 'Zahtjev nije važeći.' }, { status: 400 });
    }

    // Rezervacija se uvijek čita unutar firme iz tokena: tuđi id daje 404.
    const { data: current, error: readError } = await admin
      .from('reservations')
      .select(reservationFields)
      .eq('id', id)
      .eq('business_id', businessId)
      .maybeSingle();
    if (readError) throw readError;
    if (!current) return NextResponse.json({ error: 'Rezervacija nije pronađena.' }, { status: 404 });

    if (!canApply(current.status, action)) {
      return NextResponse.json(
        { error: 'Ova promjena nije moguća: rezervacija je već ' + String(current.status || 'obrađena').toLowerCase() + '.', reservation: current },
        { status: 409 }
      );
    }

    // Istekli zahtjev (24 h bez odgovora ili je termin počeo) se ne može potvrditi: termin je možda već dat drugome.
    if (action === 'confirm' && isExpiredPending(current)) {
      return NextResponse.json(
        { error: 'Ovaj zahtjev je istekao (24 sata bez odgovora ili je termin već počeo). Termin je slobodan za druge; dogovorite novi termin s klijentom.', reservation: current },
        { status: 409 }
      );
    }

    if (action === 'complete' && !canCompleteNow(current.reservation_date)) {
      return NextResponse.json({ error: 'Termin još nije došao. Sam prelazi u Završeno kad počne.', reservation: current }, { status: 409 });
    }

    const update: Record<string, unknown> = { status: TARGET_STATUS[action] };

    if (action === 'confirm' || action === 'reschedule') {
      let start = startMs(current.reservation_date);
      if (action === 'reschedule') {
        start = startMs(body?.reservation_date);
        if (start === null) return NextResponse.json({ error: 'Unesite ispravan novi datum i vrijeme.' }, { status: 400 });
        // Vrijeme je lokalno (Europe/Sarajevo), ne UTC: bez ovoga je provjera "u budućnosti" kasnila 1-2 sata.
        const realStart = reservationStartMs(body?.reservation_date);
        if (realStart === null || realStart < Date.now() - 5 * 60000) return NextResponse.json({ error: 'Novi termin mora biti u budućnosti.' }, { status: 400 });
        update.reservation_date = body.reservation_date;
      }
      if (start !== null) {
        const { data: others, error: othersError } = await admin
          .from('reservations')
          .select('id, reservation_date, duration_minutes, status, created_at, employee_id')
          .eq('business_id', businessId)
          .neq('id', id);
        if (othersError) throw othersError;
        // Potvrda se sudara samo s već potvrđenim/dogovorenim terminima; novi termin sa svim neotkazanim.
        // Kalendar po osobi: smetaju samo termini iste osobe (isto pravilo kao u bazi).
        const perPerson = (await loadCrew(admin, businessId))?.perPerson;
        const pool = (others || []).filter((o) => !perPerson || (o.employee_id || null) === (current.employee_id || null)).filter((o) => action === 'reschedule' || ['confirmed', 'rescheduling'].includes(statusKind(o.status)));
        const conflict = findConflict({ id, start, durationMinutes: durationOf(current.duration_minutes) }, pool);
        if (conflict) {
          return NextResponse.json({ error: 'Termin se preklapa s drugom rezervacijom.' }, { status: 409 });
        }
      }
    }

    // Atomarno: mijenja se samo ako je status još onakav kakvog smo ga pročitali (sprječava dvostruku potvrdu).
    let query = admin.from('reservations').update(update).eq('id', id).eq('business_id', businessId);
    query = current.status === null ? query.is('status', null) : query.eq('status', current.status);
    const { data: updated, error } = await query.select(reservationFields).maybeSingle();
    // Baza (trigger poslo_reservation_guard) odbija novi termin koji se preklapa, i kod istovremenih promjena.
    if (error?.code === '23P01') return NextResponse.json({ error: 'Termin se preklapa s drugom rezervacijom.' }, { status: 409 });
    if (error) throw error;
    if (!updated) {
      return NextResponse.json({ error: 'Rezervacija je u međuvremenu promijenjena. Osvježite prikaz.' }, { status: 409 });
    }
    // Klijent dobija mail o potvrdi, otkazivanju/odbijanju i novom terminu (završavanje ne šalje ništa).
    // Greška pri slanju ne poništava promjenu statusa.
    let notified = false;
    const notifyKind: ClientNotifyKind | null =
      action === 'confirm' ? 'confirmed'
      : action === 'reschedule' ? 'rescheduled'
      : action === 'cancel' ? (statusKind(current.status) === 'pending' ? 'declined' : 'cancelled')
      : null;
    if (notifyKind) notified = await notifyClientStatus(admin, notifyKind, updated);
    // Otkazan, odbijen ili pomjeren termin oslobađa staro vrijeme: javi onima na listi čekanja.
    if (action === 'cancel' || (action === 'reschedule' && current.reservation_date !== updated.reservation_date)) {
      await notifyWaitlist(admin, businessId, { reservation_date: current.reservation_date, duration_minutes: current.duration_minutes, service_name: current.service_name, user_id: current.user_id, employee_id: current.employee_id });
    }
    // Završen termin: klijent odmah dobije molbu za recenziju (jednom po rezervaciji; inače je šalje cron kad termin prođe).
    const reviewRequested = action === 'complete' ? (await sendReviewPrompt(admin, updated)) === 'sent' : false;
    return NextResponse.json({ success: true, reservation: updated, clientNotified: notified, reviewRequested });
  } catch (error) {
    console.error('Status rezervacije nije promijenjen:', error);
    return NextResponse.json({ error: 'Status rezervacije nije moguće promijeniti.' }, { status: 500 });
  }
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
