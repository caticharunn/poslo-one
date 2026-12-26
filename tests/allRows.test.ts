import test from 'node:test';
import assert from 'node:assert/strict';
import { allRows } from '../utils/allRows.ts';

const db = (n: number) => {
  const calls: number[] = [];
  return { calls, page: async (from: number, to: number) => { calls.push(from); return { data: Array.from({ length: n }, (_, i) => i).slice(from, to + 1), error: null }; } };
};

test('čita sve redove i preko granice od 1000, svaki jednom', async () => {
  for (const n of [0, 1, 999, 1000, 1001, 2500]) {
    const d = db(n);
    const rows = await allRows<number>(d.page);
    assert.equal(rows.length, n);
    assert.equal(new Set(rows).size, n);
  }
  const small = db(44);
  await allRows(small.page);
  assert.deepEqual(small.calls, [0]); // mala firma: i dalje jedan upit
});

test('greška baze se ne proguta (termin se ne smije smatrati slobodnim)', async () => {
  await assert.rejects(allRows(async () => ({ data: null, error: new Error('pad') })), /pad/);
});
