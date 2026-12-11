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
