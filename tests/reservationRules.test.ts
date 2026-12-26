import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reservationStartMs,
  customerCancelDecision,
  selectExpired,
  selectReminders,
  CANCEL_MIN_NOTICE_MIN,
  runReservationLifecycle,
} from '../utils/reservationRules.ts';
import { statusKind, findConflict, canApply } from '../utils/reservationFlow.ts';

const H = 3600000;
const MIN = 60000;

test('vrijeme bez zone se tumači kao Europe/Sarajevo (zimi UTC+1, ljeti UTC+2)', () => {
  assert.equal(reservationStartMs('2026-12-15T10:00'), Date.UTC(2026, 11, 15, 9, 0));
  assert.equal(reservationStartMs('2026-07-15T10:00'), Date.UTC(2026, 6, 15, 8, 0));
  assert.equal(reservationStartMs('2026-07-15T10:00:00Z'), Date.UTC(2026, 6, 15, 10, 0)); // zona se poštuje
  assert.equal(reservationStartMs('nije datum'), null);
  assert.equal(reservationStartMs(''), null);
  assert.equal(reservationStartMs(null), null);
});

test('prelazak na zimsko vrijeme 2026-10-25 (03:00 -> 02:00)', () => {
  assert.equal(reservationStartMs('2026-10-25T12:00'), Date.UTC(2026, 9, 25, 11, 0)); // već zimsko
  assert.equal(reservationStartMs('2026-10-24T12:00'), Date.UTC(2026, 9, 24, 10, 0)); // još ljetno
});

test('otkazivanje: tačno 2 sata je dozvoljeno, 1 sat 59 minuta nije', () => {
  const start = reservationStartMs('2026-11-10T14:00')!;
  assert.equal(CANCEL_MIN_NOTICE_MIN, 120);
  assert.deepEqual(customerCancelDecision('2026-11-10T14:00', start - 2 * H), { ok: true });
  assert.deepEqual(customerCancelDecision('2026-11-10T14:00', start - 3 * H), { ok: true });
  const late = customerCancelDecision('2026-11-10T14:00', start - 2 * H + MIN);
  assert.equal(late.ok, false);
  assert.equal(!late.ok && late.code, 'too-late');
  assert.equal((customerCancelDecision('2026-11-10T14:00', start - 5 * MIN) as any).code, 'too-late');
  assert.equal((customerCancelDecision('2026-11-10T14:00', start + MIN) as any).code, 'already-started');
  assert.equal((customerCancelDecision('smeće', start) as any).code, 'invalid-date');
});

test('otkazivanje koristi lokalno vrijeme: u 12:30 po Sarajevu termin u 14:00 se ne može otkazati (zima)', () => {
  const now = Date.UTC(2026, 10, 10, 11, 30); // 12:30 u Sarajevu
  assert.equal(customerCancelDecision('2026-11-10T14:00', now).ok, false);
  const earlier = Date.UTC(2026, 10, 10, 11, 0); // 12:00 u Sarajevu, tačno 2 h
  assert.equal(customerCancelDecision('2026-11-10T14:00', earlier).ok, true);
});

test('istek: zahtjev nakon 24 h od kreiranja ističe, svjež ne; potvrđeni i završeni nikad', () => {
  const now = Date.UTC(2026, 10, 10, 12, 0);
  const rows = [
    { id: 'staro', status: 'Na čekanju', created_at: new Date(now - 25 * H).toISOString(), reservation_date: '2026-11-20T10:00' },
    { id: 'tacno24', status: null, created_at: new Date(now - 24 * H).toISOString(), reservation_date: '2026-11-20T10:00' },
    { id: 'svjeze', status: 'Na čekanju', created_at: new Date(now - 23 * H).toISOString(), reservation_date: '2026-11-20T10:00' },
    { id: 'potvrdjeno', status: 'Potvrđeno', created_at: new Date(now - 90 * H).toISOString(), reservation_date: '2026-11-20T10:00' },
    { id: 'zavrseno', status: 'Završeno', created_at: new Date(now - 90 * H).toISOString(), reservation_date: '2026-11-01T10:00' },
    { id: 'otkazano', status: 'Otkazano', created_at: new Date(now - 90 * H).toISOString(), reservation_date: '2026-11-20T10:00' },
    { id: 'dogovor', status: 'Dogovor termina', created_at: new Date(now - 90 * H).toISOString(), reservation_date: '2026-11-20T10:00' },
  ];
  assert.deepEqual(selectExpired(rows, now).map((r) => r.id).sort(), ['staro', 'tacno24']);
});

test('istek: zahtjev čiji je termin počeo ističe i prije 24 h', () => {
  const now = Date.UTC(2026, 10, 10, 12, 0);
  const row = { id: 'x', status: 'Na čekanju', created_at: new Date(now - 2 * H).toISOString(), reservation_date: '2026-11-10T12:30' }; // 11:30 UTC
  assert.equal(selectExpired([row], now).length, 1);
  assert.equal(selectExpired([{ ...row, reservation_date: '2026-11-10T14:00' }], now).length, 0); // 13:00 UTC, u budućnosti
});

test('podsjetnik: samo potvrđeni, u narednih 24 h, jednom, s emailom', () => {
  const now = Date.UTC(2026, 10, 10, 12, 0); // 13:00 u Sarajevu
  const base = { status: 'Potvrđeno', customer_email: 'a@b.ba', reminder_sent_at: null };
  const rows = [
    { ...base, id: 'za23h', reservation_date: '2026-11-11T11:00' }, // 10:00 UTC sutra = 22 h
    { ...base, id: 'tacno24', reservation_date: '2026-11-11T13:00' }, // 12:00 UTC sutra = 24 h
    { ...base, id: 'za25h', reservation_date: '2026-11-11T14:00' }, // 25 h
    { ...base, id: 'proslo', reservation_date: '2026-11-10T12:00' },
    { ...base, id: 'vecposlan', reservation_date: '2026-11-11T11:00', reminder_sent_at: '2026-11-10T08:00:00Z' },
    { ...base, id: 'bezemaila', reservation_date: '2026-11-11T11:00', customer_email: '' },
    { ...base, id: 'zahtjev', status: 'Na čekanju', reservation_date: '2026-11-11T11:00' },
    { ...base, id: 'otkazano', status: 'Otkazano', reservation_date: '2026-11-11T11:00' },
  ];
  assert.deepEqual(selectReminders(rows, now).map((r) => r.id).sort(), ['tacno24', 'za23h']);
});

test('istekli termin je slobodan: ne računa se u preklapanje, i ne može se ponovo potvrditi', () => {
  assert.equal(statusKind('Isteklo'), 'expired');
  assert.equal(canApply('Isteklo', 'confirm'), false);
  const start = reservationStartMs('2026-11-10T10:00')!;
  const busy = [{ id: '1', reservation_date: '2026-11-10T10:00', duration_minutes: 60, status: 'Isteklo' }];
  assert.equal(findConflict({ start, durationMinutes: 60 }, busy), null);
  busy[0].status = 'Potvrđeno';
  assert.ok(findConflict({ start, durationMinutes: 60 }, busy));
  busy[0].status = 'Otkazano';
  assert.equal(findConflict({ start, durationMinutes: 60 }, busy), null);
});

test('sprječavanje duplih rezervacija: preklapanje, susjedni termini, druga firma', () => {
  const t = (s: string) => reservationStartMs(s)!;
  const existing = [{ id: 'a', reservation_date: '2026-11-10T10:00', duration_minutes: 60, status: 'Potvrđeno' }];
  assert.ok(findConflict({ start: t('2026-11-10T10:30'), durationMinutes: 60 }, existing)); // preklapa
  assert.ok(findConflict({ start: t('2026-11-10T09:30'), durationMinutes: 60 }, existing));
  assert.ok(findConflict({ start: t('2026-11-10T10:00'), durationMinutes: 30 }, existing)); // isti početak
  assert.equal(findConflict({ start: t('2026-11-10T11:00'), durationMinutes: 60 }, existing), null); // odmah poslije
  assert.equal(findConflict({ start: t('2026-11-10T09:00'), durationMinutes: 60 }, existing), null); // odmah prije
});

// ---------- runReservationLifecycle s lažnom bazom ----------
function fakeAdmin(initial: Record<string, any>[]) {
  const rows = initial.map((r) => ({ ...r }));
  const log: string[] = [];
  const builder = (patch: any | null) => {
    const filters: Array<(r: any) => boolean> = [];
    const q: any = {
      eq(c: string, v: any) { filters.push((r) => r[c] === v); return q; },
      is(c: string, v: any) { filters.push((r) => (r[c] ?? null) === v); return q; },
      select() { return q; },
      order() { return q; },
      range() { return Promise.resolve({ data: rows.map((r) => ({ ...r })), error: null }); },
      maybeSingle() {
        const hit = rows.filter((r) => filters.every((f) => f(r)));
        if (patch && hit[0]) { Object.assign(hit[0], patch); log.push('update:' + hit[0].id + ':' + JSON.stringify(patch)); }
        return Promise.resolve({ data: hit[0] ? { id: hit[0].id } : null, error: null });
      },
      then(res: any) { // update bez maybeSingle
        const hit = rows.filter((r) => filters.every((f) => f(r)));
        if (patch) hit.forEach((r) => Object.assign(r, patch));
        return Promise.resolve({ data: null, error: null }).then(res);
      },
    };
    return q;
  };
  const admin: any = { from: () => ({ select: () => builder(null), update: (patch: any) => builder(patch) }) };
  return { admin, rows, log };
}

test('lifecycle: ističe stare zahtjeve, šalje podsjetnik jednom, drugi prolaz ne radi ništa', async () => {
  const now = Date.UTC(2026, 10, 10, 12, 0);
  const { admin, rows } = fakeAdmin([
    { id: 'staro', status: 'Na čekanju', created_at: new Date(now - 30 * H).toISOString(), reservation_date: '2026-11-20T10:00', reminder_sent_at: null },
    { id: 'conf', status: 'Potvrđeno', created_at: new Date(now - 30 * H).toISOString(), reservation_date: '2026-11-11T11:00', customer_email: 'k@x.ba', reminder_sent_at: null },
  ]);
  const sent: string[] = [];
  const send = async (r: any) => { sent.push(r.id); return true; };
  const first = await runReservationLifecycle(admin, now, send);
  assert.deepEqual({ e: first.expired, r: first.reminded }, { e: 1, r: 1 });
  assert.equal(rows.find((r) => r.id === 'staro')!.status, 'Isteklo');
  assert.ok(rows.find((r) => r.id === 'conf')!.reminder_sent_at);
  const second = await runReservationLifecycle(admin, now + 5 * MIN, send);
  assert.deepEqual({ e: second.expired, r: second.reminded }, { e: 0, r: 0 });
  assert.deepEqual(sent, ['conf']); // tačno jedan podsjetnik
});

test('lifecycle: neuspjelo slanje vraća oznaku pa se pokušava ponovo', async () => {
  const now = Date.UTC(2026, 10, 10, 12, 0);
  const { admin, rows } = fakeAdmin([
    { id: 'c', status: 'Potvrđeno', created_at: new Date(now - H).toISOString(), reservation_date: '2026-11-11T11:00', customer_email: 'k@x.ba', reminder_sent_at: null },
  ]);
  const failed = await runReservationLifecycle(admin, now, async () => false);
  assert.equal(failed.reminderFailed, 1);
  assert.equal(rows[0].reminder_sent_at, null);
  const retry = await runReservationLifecycle(admin, now + 10 * MIN, async () => true);
  assert.equal(retry.reminded, 1);
});

test('lifecycle: ne dira otkazane, završene ni tuđe statuse', async () => {
  const now = Date.UTC(2026, 10, 10, 12, 0);
  const old = new Date(now - 99 * H).toISOString();
  const { admin, rows } = fakeAdmin([
    { id: 'o', status: 'Otkazano', created_at: old, reservation_date: '2026-11-01T10:00' },
    { id: 'z', status: 'Završeno', created_at: old, reservation_date: '2026-11-01T10:00' },
  ]);
  const s = await runReservationLifecycle(admin, now, async () => true);
  assert.deepEqual({ e: s.expired, r: s.reminded, scanned: s.scanned }, { e: 0, r: 0, scanned: 0 });
  assert.deepEqual(rows.map((r) => r.status), ['Otkazano', 'Završeno']);
});

import { selectAutoComplete, cancelNoticeMinutes } from '../utils/reservationRules.ts';

test('auto-zavrsavanje: termin prelazi u Završeno kad počne, smještaj kad završi', () => {
  const now = reservationStartMs('2026-12-18T11:00:00')!;
  const rows = [
    { id: 'a', status: 'Potvrđeno', reservation_date: '2026-12-18T11:00:00', duration_minutes: 30 },
    { id: 'b', status: 'Potvrđeno', reservation_date: '2026-12-18T11:30:00', duration_minutes: 30 },
    { id: 'c', status: 'Otkazano', reservation_date: '2026-12-18T09:00:00', duration_minutes: 30 },
    { id: 'd', status: 'Potvrđeno', reservation_date: '2026-12-18T09:00:00', duration_minutes: 1440 },
  ];
  assert.deepEqual(selectAutoComplete(rows, now).map((r) => r.id), ['a']);
});

test('rok otkazivanja: 0-168 sati, inače 2 sata', () => {
  assert.equal(cancelNoticeMinutes(0), 0);
  assert.equal(cancelNoticeMinutes(24), 1440);
  assert.equal(cancelNoticeMinutes(500), 120);
  assert.equal(cancelNoticeMinutes(undefined), 120);
});

import { cancelLine, cancelReminderAt, dayWord, selectCancelReminders, wallText } from '../utils/reservationRules.ts';

test('riječ danas/sutra', () => {
  const now = reservationStartMs('2026-12-18T10:00:00')!;
  assert.equal(dayWord('2026-12-18T11:30:00', now), 'danas');
  assert.equal(dayWord('2026-12-19T11:30:00', now), 'sutra');
});

test('podsjetnik ide sat prije roka firme, a nikad noću', () => {
  const at = (date: string, h: number) => { const p = cancelReminderAt(reservationStartMs(date)!, h * 60); return p && [wallText(p.sendAt), wallText(p.deadline)]; };
  assert.deepEqual(at('2027-01-15T14:00', 2), ['2027-01-15T11:00', '2027-01-15T12:00']);
  assert.deepEqual(at('2027-01-15T14:00', 1), ['2027-01-15T12:00', '2027-01-15T13:00']);
  assert.deepEqual(at('2027-01-15T14:00', 24), ['2027-01-14T13:00', '2027-01-14T14:00']);
  assert.deepEqual(at('2027-01-15T14:00', 48), ['2027-01-13T13:00', '2027-01-13T14:00']);
  assert.deepEqual(at('2027-01-15T08:00', 2), ['2027-01-14T20:00', '2027-01-15T06:00']); // bilo bi u 5 ujutro
  assert.deepEqual(at('2027-01-15T11:30', 12), ['2027-01-14T20:00', '2027-01-14T23:30']); // bilo bi u 22:30
  assert.deepEqual(at('2027-03-28T10:00', 2), ['2027-03-28T07:00', '2027-03-28T08:00']); // ljetno računanje
  assert.equal(at('2027-01-15T14:00', 0), null); // bilo kad
  assert.equal(cancelReminderAt(0, null), null);
  assert.equal(cancelReminderAt(0, undefined), null);
});

test('podsjetnik prije roka: samo stojeći termini s nalogom, jednom, u svoje vrijeme', () => {
  const at = (t: string) => reservationStartMs(`2027-01-15T${t}`)!;
  const base = { status: 'Potvrđeno', reservation_date: '2027-01-15T14:00', user_id: 'u', created_at: '2027-01-10T10:00:00Z', reminder_sent_at: '2027-01-14T13:00:00Z' };
  const rows = [
    { ...base, id: 'ok' }, { ...base, id: 'pomjeren', status: 'Dogovor termina' },
    { ...base, id: 'otkazan', status: 'Otkazano' }, { ...base, id: 'bezNaloga', user_id: null },
    { ...base, id: 'tekZakazan', created_at: new Date(at('11:05')).toISOString() },
    { ...base, id: 'vecPodsjetnik', reminder_sent_at: new Date(at('10:00')).toISOString() },
  ];
  const ids = (t: string, h: number | null | undefined = 120) => selectCancelReminders(rows, at(t), () => h).map((r) => r.id);
  assert.deepEqual(ids('10:59'), []);
  assert.deepEqual(ids('11:00'), ['ok', 'pomjeren']);
  assert.deepEqual(ids('11:44'), ['ok', 'pomjeren']);
  assert.deepEqual(ids('11:50'), []);
  assert.deepEqual(ids('12:30'), []); // rok je prošao
  for (const h of [0, null]) assert.deepEqual(ids('11:00', h), []);
  assert.deepEqual(selectCancelReminders(rows, at('11:00'), () => undefined), []);
});

test('rok 24 h: jedna poruka, i to prije roka', () => {
  const day = (d: string, t: string) => reservationStartMs(`2027-01-${d}T${t}`)!;
  const row: any = { id: 'a', status: 'Potvrđeno', reservation_date: '2027-01-15T14:00', user_id: 'u', created_at: '2027-01-10T10:00:00Z', reminder_sent_at: null };
  assert.equal(selectReminders([row], day('14', '12:59'), () => 1440).length, 0);
  assert.equal(selectReminders([row], day('14', '13:00'), () => 1440).length, 1);
  assert.equal(selectReminders([row], day('14', '13:00'), () => 120).length, 0); // inače 24 h prije
  row.reminder_sent_at = new Date(day('14', '13:00')).toISOString();
  assert.equal(selectCancelReminders([row], day('14', '13:01'), () => 1440).length, 0);
  row.reminder_sent_at = null; // rok 48 h: posebna poruka dva dana prije, pa podsjetnik dan prije
  assert.equal(selectCancelReminders([row], day('13', '13:00'), () => 2880).length, 1);
  assert.equal(selectReminders([row], day('13', '13:00'), () => 2880).length, 0);
});

test('rečenica o otkazivanju daje tačan rok', () => {
  const now = reservationStartMs('2027-01-15T11:00')!;
  const line = (n: number | null | undefined) => cancelLine('2027-01-15T14:00', n, now, (w) => w);
  assert.equal(line(120), 'Ako ne možete doći, otkažite najkasnije danas u 12:00.');
  assert.equal(line(0), 'Ako ne možete doći, otkažite termin.');
  assert.equal(line(1440), 'Ako ne možete doći, javite se firmi.');
  assert.equal(line(null), 'Ako ne možete doći, javite se firmi.');
  assert.equal(line(undefined), 'Ako ne možete doći, otkažite termin na vrijeme.');
});

test('lifecycle: podsjetnik prije roka jednom; neuspjelo slanje se ponavlja', async () => {
  const now = reservationStartMs('2027-01-15T11:00')!;
  const { admin, rows } = fakeAdmin([{ id: 'x', user_id: 'u', status: 'Potvrđeno', created_at: '2027-01-10T10:00:00Z', reservation_date: '2027-01-15T14:00', reminder_sent_at: '2027-01-14T13:00:00Z', soon_reminder_sent_at: null }]);
  const out: (boolean | null)[] = [false, true, true];
  let calls = 0;
  const run = (ms: number) => runReservationLifecycle(admin, ms, async () => true, async () => out[calls++], undefined, async () => () => 120);
  assert.equal((await run(now)).soon, 0);
  assert.equal(rows[0].soon_reminder_sent_at, null);
  assert.equal((await run(now + MIN)).soon, 1);
  assert.equal((await run(now + 2 * MIN)).soon, 0);
  assert.equal(calls, 2);
});

test('lifecycle: kod roka 24 h u istom prolazu ide samo jedna poruka', async () => {
  const now = reservationStartMs('2027-01-14T13:00')!;
  const { admin } = fakeAdmin([{ id: 'x', user_id: 'u', status: 'Potvrđeno', created_at: '2027-01-10T10:00:00Z', reservation_date: '2027-01-15T14:00', reminder_sent_at: null, soon_reminder_sent_at: null }]);
  const run = (ms: number) => runReservationLifecycle(admin, ms, async () => true, async () => true, undefined, async () => () => 1440);
  const first = await run(now), second = await run(now + MIN);
  assert.deepEqual([first.reminded, first.soon, second.reminded, second.soon], [1, 0, 0, 0]);
});

test('pomjeren termin sam prelazi u Završeno kad dođe novo vrijeme, ne prije, i samo jednom', async () => {
  const now = reservationStartMs('2027-01-15T14:00')!;
  const { admin, rows } = fakeAdmin([
    { id: 'p', status: 'Dogovor termina', created_at: '2027-01-10T10:00:00Z', reservation_date: '2027-01-15T14:00', duration_minutes: 30 },
    { id: 'boravak', status: 'Dogovor termina', created_at: '2027-01-10T10:00:00Z', reservation_date: '2027-01-15T10:00', duration_minutes: 1440 },
    { id: 'zahtjev', status: 'Na čekanju', created_at: '2027-01-15T10:00:00Z', reservation_date: '2027-01-15T18:00', duration_minutes: 30 },
  ]);
  const run = async (ms: number) => (await runReservationLifecycle(admin, ms, async () => true)).completed;
  assert.equal(await run(now - MIN), 0);
  assert.equal(await run(now), 1);
  assert.equal(await run(now + MIN), 0);
  assert.deepEqual(rows.map((r) => r.status), ['Završeno', 'Dogovor termina', 'Na čekanju']);
});
