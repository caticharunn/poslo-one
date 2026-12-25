import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseEmail, callReasons, waNumber, weekKey, weekly } from '../utils/masterAnalytics.ts';

const now = Date.parse('2026-12-25T12:00:00Z');
const DAY = 86400000;
const ok = { own: false, createdAt: now - 60 * DAY, services: 3, recent: 5, lastSeen: now - DAY, app: true, until: now + 60 * DAY };

test('sedmica počinje u ponedjeljak po sarajevskom vremenu', () => {
  assert.equal(weekKey(Date.parse('2026-12-20T22:59:00Z')), '2026-12-14'); // nedjelja 23:59
  assert.equal(weekKey(Date.parse('2026-12-20T23:00:00Z')), '2026-12-21'); // ponedjeljak 00:00
  assert.equal(weekKey(Date.parse('2027-07-04T22:00:00Z')), '2027-07-05'); // ljetno vrijeme
  assert.equal(weekKey(Date.parse('2027-01-01T12:00:00Z')), '2026-12-28'); // preko Nove godine
});

test('brojanje po sedmici: uzastopne sedmice, starije se ne broje, i preko pomjeranja sata', () => {
  const w = weekly([now, now - 7 * DAY, now - 7 * DAY, now - 400 * DAY], now, 8);
  assert.equal(w.length, 8);
  assert.deepEqual(w.slice(-2), [{ week: '2026-12-14', count: 2 }, { week: '2026-12-21', count: 1 }]);
  assert.equal(w.reduce((s, r) => s + r.count, 0), 3);
  assert.deepEqual(weekly([], Date.parse('2027-04-01T12:00:00Z'), 3).map((r) => r.week), ['2027-03-15', '2027-03-22', '2027-03-29']);
});

test('koga nazvati: razlozi i redoslijed', () => {
  const list = (f: object) => callReasons({ ...ok, ...f }, now).map((r) => r.short);
  assert.deepEqual(list({}), []);
  assert.deepEqual(list({ own: true, services: 0, app: false }), []); // vlastita firma se ne zove
  assert.deepEqual(list({ services: 0, recent: 0, lastSeen: now - 8 * DAY }), ['Nema usluga', 'Dugo nije ulazio']);
  assert.deepEqual(list({ until: now + 7 * DAY }), ['Uskoro ističe']);
  assert.deepEqual(list({ until: now + 8 * DAY }), []);
  assert.deepEqual(list({ until: now - 1 }), ['Isteklo']);
  assert.deepEqual(list({ until: null, app: false }), ['Nema aplikaciju']);
  assert.deepEqual(list({ recent: 0 }), ['Nema termina']);
  assert.deepEqual(list({ recent: 0, createdAt: now - 13 * DAY }), []); // nova firma
  assert.deepEqual(list({ lastSeen: null }), ['Nije ulazio']);
});

test('broj za WhatsApp i probni računi', () => {
  assert.equal(waNumber('062 723-077'), '38762723077');
  assert.equal(waNumber('+387 62 723 077'), '38762723077');
  assert.equal(waNumber('0038762723077'), '38762723077');
  assert.equal(waNumber('123'), null);
  assert.equal(waNumber(null), null);
  assert.equal(baseEmail('Ime+Test@gmail.com'), 'ime@gmail.com');
  assert.equal(baseEmail(undefined), '');
});
