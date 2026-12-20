import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyServiceOrder, parseServiceOrder, MAX_ORDERED } from '../utils/serviceOrder.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const D = '44444444-4444-4444-8444-444444444444';

test('parseServiceOrder: samo ispravni id-evi, bez duplikata', () => {
  assert.deepEqual(parseServiceOrder(`${B}, ${A},${B},nije-id,`), [B, A]);
  assert.deepEqual(parseServiceOrder([C.toUpperCase(), 5, null]), [C]);
  assert.deepEqual(parseServiceOrder(null), []);
  const many = Array.from({ length: 150 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`);
  assert.equal(parseServiceOrder(many).length, MAX_ORDERED);
});

test('applyServiceOrder: vlasnikov redoslijed, nove usluge na kraj', () => {
  const list = [{ id: A }, { id: B }, { id: C }, { id: D }];
  assert.deepEqual(applyServiceOrder(list, `${C},${A}`).map((s) => s.id), [C, A, B, D]);
  assert.deepEqual(applyServiceOrder(list, '').map((s) => s.id), [A, B, C, D]);
  // Obrisana usluga u nizu ne smeta.
  assert.deepEqual(applyServiceOrder(list, `${'55555555-5555-4555-8555-555555555555'},${D}`).map((s) => s.id), [D, A, B, C]);
});
