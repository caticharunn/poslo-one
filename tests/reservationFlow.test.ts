import test from 'node:test';
import assert from 'node:assert/strict';
import {
  statusKind,
  allowedActions,
  canApply,
  actionFromLegacyStatus,
  findConflict,
  buildReservationPayload,
  TARGET_STATUS,
  startMs,
} from '../utils/reservationFlow.ts';

test('statusi: zahtjev, potvrđeno, dogovor, završeno, otkazano; stari zapisi su zahtjev', () => {
  for (const s of ['Na čekanju', 'Na cekanju', 'Aktivno', '', null, undefined, 'nešto drugo']) {
    assert.equal(statusKind(s), 'pending');
  }
  assert.equal(statusKind('Potvrđeno'), 'confirmed');
  assert.equal(statusKind('Dogovor termina'), 'rescheduling');
  assert.equal(statusKind('Završeno'), 'completed');
  assert.equal(statusKind('Otkazano'), 'cancelled');
});

test('dvostruka potvrda i promjena završenih/otkazanih nije moguća', () => {
  assert.ok(canApply('Na čekanju', 'confirm'));
  assert.ok(!canApply('Potvrđeno', 'confirm'));
  assert.deepEqual(allowedActions('Otkazano'), []);
  assert.deepEqual(allowedActions('Završeno'), []); // prihod se ne može poništiti otkazivanjem
  assert.ok(!canApply('Otkazano', 'confirm'));
  assert.ok(canApply('Potvrđeno', 'reschedule'));
});

test('ciljni statusi odgovaraju postojećim vrijednostima (prihod samo za Završeno)', () => {
  assert.equal(TARGET_STATUS.confirm, 'Potvrđeno');
  assert.equal(TARGET_STATUS.complete, 'Završeno');
  assert.equal(TARGET_STATUS.cancel, 'Otkazano');
  assert.equal(statusKind(TARGET_STATUS.reschedule), 'rescheduling');
  assert.notEqual(statusKind(TARGET_STATUS.reschedule), 'completed');
});

test('kompatibilnost: stari klijent šalje status', () => {
  assert.equal(actionFromLegacyStatus('Potvrđeno'), 'confirm');
  assert.equal(actionFromLegacyStatus('Završeno'), 'complete');
  assert.equal(actionFromLegacyStatus('Otkazano'), 'cancel');
  assert.equal(actionFromLegacyStatus('Na čekanju'), null);
});

const slot = (date: string, minutes: number, status = 'Potvrđeno', id = 'x') => ({
  id,
  reservation_date: date,
  duration_minutes: minutes,
  status,
});

test('preklapanje termina se otkriva, otkazani i susjedni termini ne smetaju', () => {
  const others = [slot('2026-10-20T10:00', 120, 'Potvrđeno', 'a'), slot('2026-10-20T14:00', 60, 'Otkazano', 'b')];
  const t = (iso: string) => startMs(iso)!;
  assert.ok(findConflict({ start: t('2026-10-20T11:00'), durationMinutes: 60 }, others));
  assert.equal(findConflict({ start: t('2026-10-20T12:00'), durationMinutes: 60 }, others), null); // odmah nakon
  assert.equal(findConflict({ start: t('2026-10-20T14:30'), durationMinutes: 60 }, others), null); // otkazani
  assert.equal(findConflict({ id: 'a', start: t('2026-10-20T10:30'), durationMinutes: 30 }, others), null); // isti zapis
});

test('push o rezervaciji: vodi na rezervaciju i ne sadrži ime/telefon klijenta', () => {
  const p = buildReservationPayload({ reservationId: 'r-1', kind: 'new-reservation', service: 'Pranje\r\nauta', when: '20.10.2026. 10:00' });
  assert.equal(p.url, '/dashboard/reservations?id=r-1');
  assert.ok(!/[\r\n]/.test(p.body));
  assert.notEqual(p.tag, buildReservationPayload({ reservationId: 'r-1', kind: 'cancelled-reservation' }).tag);
});

test('push vlasniku (nacrt B): datum u naslovu, samo ime, klik na dan termina', () => {
  const p = buildReservationPayload({ reservationId: 'r-2', kind: 'new-reservation', service: 'PREMIUM PAKET', date: '2027-01-22T08:00', name: 'Bakir Brajević 061222333', price: '120 KM' });
  assert.equal(p.title, 'Novi termin: Bakir · pet, 22. jan u 08:00');
  assert.equal(p.body, 'PREMIUM PAKET · 120 KM. Dodirnite za detalje.');
  assert.equal(p.url, '/dashboard/reservations?id=r-2&dan=2027-01-22');
  assert.ok(!p.title.includes('Brajević') && !p.body.includes('061'));
  const c = buildReservationPayload({ reservationId: 'r-2', kind: 'cancelled-reservation', service: 'PREMIUM PAKET', date: '2027-01-22T08:00', name: 'Bakir' });
  assert.equal(c.title, 'Otkazano: Bakir · pet, 22. jan u 08:00');
  assert.equal(c.body, 'PREMIUM PAKET. Termin je ponovo slobodan.');
  // Bez imena (ili e-mail/telefon umjesto imena) i bez datuma: i dalje uredno.
  const e = buildReservationPayload({ reservationId: 'r-3', kind: 'new-reservation', name: 'mail@x.ba', price: 'Na upit' });
  assert.equal(e.title, 'Novi termin');
  assert.equal(e.body, 'Dodirnite za detalje.');
  assert.equal(e.url, '/dashboard/reservations?id=r-3');
});

// Simulacija atomarne potvrde: dva istovremena klika, samo jedan uspije.
test('uvjetno ažuriranje (status mora biti nepromijenjen) puštaju samo jednu potvrdu', () => {
  const row = { status: 'Na čekanju' };
  const confirm = () => {
    const seen = row.status;
    if (!canApply(seen, 'confirm')) return false;
    // "UPDATE ... WHERE status = seen"
    if (row.status !== seen) return false;
    row.status = TARGET_STATUS.confirm;
    return true;
  };
  assert.equal(confirm(), true);
  assert.equal(confirm(), false);
});

test('tabla: kolone po statusu i datumu', async () => {
  const { columnOf } = await import('../utils/reservationFlow.ts');
  const today = '2026-11-11';
  assert.equal(columnOf(null, '2026-11-12T10:00', today), 'pending');
  assert.equal(columnOf('Na cekanju', '2026-11-11T10:00', today), 'pending');
  assert.equal(columnOf('Potvrđeno', '2026-11-11T18:00', today), 'today');
  assert.equal(columnOf('Potvrđeno', '2026-11-10T18:00', today), 'today'); // prošao, a nije završen
  assert.equal(columnOf('Potvrđeno', '2026-11-12T09:00', today), 'upcoming');
  assert.equal(columnOf('Dogovor termina', '2026-11-20T09:00', today), 'upcoming');
  assert.equal(columnOf('Završeno', '2026-11-12T09:00', today), 'completed');
  assert.equal(columnOf('Otkazano', null, today), 'cancelled');
  assert.equal(columnOf('Isteklo', null, today), 'cancelled');
});

test('tabla: prevlačenje radi samo dozvoljene prelaze', async () => {
  const { dropAction } = await import('../utils/reservationFlow.ts');
  const t = '2026-11-11';
  assert.equal(dropAction(null, '2026-11-11T10:00', 'today', t), 'confirm');
  assert.equal(dropAction(null, '2026-11-14T10:00', 'upcoming', t), 'confirm');
  assert.equal(dropAction(null, '2026-11-14T10:00', 'today', t), null); // datum određuje kolonu
  assert.equal(dropAction('Potvrđeno', '2026-11-14T10:00', 'today', t), null);
  assert.equal(dropAction('Potvrđeno', '2026-11-11T10:00', 'completed', t), 'complete');
  assert.equal(dropAction('Potvrđeno', '2026-11-11T10:00', 'cancelled', t), 'cancel');
  assert.equal(dropAction('Potvrđeno', '2026-11-11T10:00', 'pending', t), null);
  assert.equal(dropAction('Završeno', '2026-11-11T10:00', 'today', t), null);
  assert.equal(dropAction('Otkazano', '2026-11-11T10:00', 'completed', t), null);
  assert.equal(dropAction('Isteklo', '2026-11-11T10:00', 'completed', t), null);
});

test('tabla: redoslijed u kolonama i lokalni datum', async () => {
  const { sortForColumn, localToday } = await import('../utils/reservationFlow.ts');
  const rows = [{ reservation_date: '2026-11-12T10:00' }, { reservation_date: '2026-11-11T10:00' }, { reservation_date: null }];
  assert.deepEqual(sortForColumn(rows, 'today').map((r) => r.reservation_date), [null, '2026-11-11T10:00', '2026-11-12T10:00']);
  assert.deepEqual(sortForColumn(rows, 'completed').map((r) => r.reservation_date), ['2026-11-12T10:00', '2026-11-11T10:00', null]);
  assert.equal(localToday(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
});
