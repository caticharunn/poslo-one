import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanEmployeeName, cleanEmployeeTitle, employeeInitials, employeeColor, pickEmployeeId, withEmployeeNames } from '../utils/employees.ts';

test('ime i zvanje se čiste i skraćuju', () => {
  assert.equal(cleanEmployeeName('  Amar   Hodžić '), 'Amar Hodžić');
  assert.equal(cleanEmployeeName(42), '');
  assert.equal(cleanEmployeeName('x'.repeat(80)).length, 60);
  assert.equal(cleanEmployeeTitle('   '), null);
  assert.equal(cleanEmployeeTitle('Frizer'), 'Frizer');
});

test('inicijali', () => {
  assert.equal(employeeInitials('Amar Hodžić'), 'AH');
  assert.equal(employeeInitials('lejla'), 'LE');
  assert.equal(employeeInitials('Ana Marija Kovač'), 'AK');
  assert.equal(employeeInitials(''), '?');
});

test('boja je stalna za isti id', () => {
  assert.equal(employeeColor('abc'), employeeColor('abc'));
  assert.match(employeeColor('x'), /^#[0-9a-f]{6}$/);
});

test('klijent može izabrati samo aktivnog uposlenika te firme', () => {
  const staff = [{ id: 'a', active: true }, { id: 'b', active: false }];
  assert.equal(pickEmployeeId('', staff), null);
  assert.equal(pickEmployeeId(undefined, staff), null);
  assert.equal(pickEmployeeId('a', staff), 'a');
  assert.equal(pickEmployeeId('b', staff), false);
  assert.equal(pickEmployeeId('tuđi', staff), false);
  assert.equal(pickEmployeeId(5, staff), false);
});

test('panel dobije ime uposlenika uz uslugu, bez upita kad nema uposlenika', async () => {
  let calls = 0;
  const admin = { from: () => ({ select: () => ({ eq: async () => { calls++; return { data: [{ id: 'a', name: 'Amar' }], error: null }; } }) }) };
  const none = await withEmployeeNames(admin, 'biz', [{ service_name: 'Šišanje', employee_id: null }]);
  assert.equal(calls, 0);
  assert.equal(none[0].service_name, 'Šišanje');
  const rows = await withEmployeeNames(admin, 'biz', [{ service_name: 'Šišanje', employee_id: 'a' }, { service_name: 'Brada', employee_id: 'nepoznat' }]);
  assert.equal(rows[0].service_name, 'Šišanje · Amar');
  assert.equal(rows[0].employee_name, 'Amar');
  assert.equal(rows[1].service_name, 'Brada');
});

import { offerFor, cleanOffers } from '../utils/employees.ts';

test('uposlenik bez ograničenja radi sve po osnovnoj cijeni', () => {
  assert.deepEqual(offerFor({ services: [] }, 's1'), { ok: true, price: null, duration: null });
  assert.deepEqual(offerFor({}, 's1'), { ok: true, price: null, duration: null });
});

test('ograničen uposlenik: samo svoje usluge, svoja cijena i trajanje', () => {
  const e = { services: [{ service_id: 's1', price: 15, duration: '30 min' }, { service_id: 's2', price: null, duration: null }] };
  assert.deepEqual(offerFor(e, 's1'), { ok: true, price: 15, duration: '30 min' });
  assert.deepEqual(offerFor(e, 's2'), { ok: true, price: null, duration: null });
  assert.equal(offerFor(e, 's3').ok, false);
});

test('ponude iz preglednika se provjeravaju', () => {
  const ids = ['a', 'b'];
  assert.deepEqual(cleanOffers([{ service_id: 'a', price: '12,5', duration: ' 45 min ' }, { service_id: 'b', price: '' }], ids), [
    { service_id: 'a', price: 12.5, duration: '45 min' }, { service_id: 'b', price: null, duration: null },
  ]);
  assert.equal(cleanOffers([{ service_id: 'tuđa' }], ids), null);
  assert.equal(cleanOffers([{ service_id: 'a' }, { service_id: 'a' }], ids), null);
  assert.equal(cleanOffers([{ service_id: 'a', price: -1 }], ids), null);
  assert.equal(cleanOffers([{ service_id: 'a', price: 'abc' }], ids), null);
  assert.equal(cleanOffers('x', ids), null);
});

import { cleanOwnService } from '../utils/employees.ts';

test('uposlenikovu uslugu radi samo on', () => {
  assert.equal(offerFor({ id: 'k', services: [] }, 's9', 'k').ok, true);
  assert.equal(offerFor({ id: 'a', services: [] }, 's9', 'k').ok, false);
  assert.equal(offerFor(null, 's9', 'k').ok, false);
});

test('nova usluga uposlenika se provjerava', () => {
  assert.deepEqual(cleanOwnService({ name: '  Poliranje   farova ', price: '30', duration: '45 min' }), { name: 'Poliranje farova', price: 30, duration: '45 min', description: null });
  assert.deepEqual(cleanOwnService({ name: 'X', price: '' }), { name: 'X', price: null, duration: null, description: null });
  assert.equal(cleanOwnService({ name: '' }), null);
  assert.equal(cleanOwnService({ name: 'X', price: 'abc' }), null);
  assert.equal(cleanOwnService(null), null);
});
