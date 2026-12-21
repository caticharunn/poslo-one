import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRates, nightPrice, stayQuote, longPctFor, isNonrefPrice } from '../utils/stayRates.ts';

test('normalizeRates: čisti sve pogrešno', () => {
  assert.deepEqual(normalizeRates(null), {});
  assert.deepEqual(normalizeRates([1]), {});
  const r = normalizeRates({
    weekend: '110', flexDays: 3, nonrefPct: 10,
    periods: [{ from: '2027-07-01', to: '2027-08-31', price: 130, label: '  Sezona  ' }, { from: '2027-02-30', to: '2027-03-01', price: 5 }, { from: '2027-05-05', to: '2027-05-01', price: 5 }, { from: '2027-01-01', to: '2027-01-02', price: -1 }],
    long: [{ n: 30, pct: 20 }, { n: 7, pct: 10 }, { n: 7, pct: 15 }, { n: 1, pct: 5 }, { n: 10, pct: 95 }],
  });
  assert.deepEqual(r, { weekend: 110, flexDays: 3, nonrefPct: 10, periods: [{ from: '2027-07-01', to: '2027-08-31', price: 130, label: 'Sezona' }], long: [{ n: 7, pct: 10 }, { n: 30, pct: 20 }] });
  assert.deepEqual(normalizeRates({ weekend: 0, flexDays: 61, nonrefPct: 51 }), {});
});

test('nightPrice: period ispred vikenda, vikend ispred osnovne', () => {
  const r = normalizeRates({ weekend: 110, periods: [{ from: '2027-07-01', to: '2027-08-31', price: 130 }] });
  assert.equal(nightPrice('2027-06-04', 90, r), 110); // petak
  assert.equal(nightPrice('2027-06-05', 90, r), 110); // subota
  assert.equal(nightPrice('2027-06-06', 90, r), 90); // nedjelja
  assert.equal(nightPrice('2027-07-02', 90, r), 130); // petak u sezoni
});

test('stayQuote: noći, popust za duži boravak i bez otkazivanja', () => {
  const r = normalizeRates({ weekend: 110, nonrefPct: 10, long: [{ n: 7, pct: 10 }] });
  const q = stayQuote(90, r, '2027-06-04', '2027-06-06', 'flex')!;
  assert.equal(q.nights.length, 2);
  assert.equal(q.subtotal, 220);
  assert.equal(q.total, 220);
  const n = stayQuote(90, r, '2027-06-04', '2027-06-06', 'nonref')!;
  assert.equal(n.total, 198);
  assert.equal(n.option, 'nonref');
  const w = stayQuote(90, r, '2027-06-07', '2027-06-14', 'nonref')!; // pon-pon: 5x90 + 2x110 = 670
  assert.equal(w.subtotal, 670);
  assert.equal(w.longPct, 10);
  assert.equal(w.total, 542.7);
  // Bez opcije "bez otkazivanja" se uvijek računa fleksibilno.
  assert.equal(stayQuote(90, {}, '2027-06-07', '2027-06-08', 'nonref')!.option, 'flex');
  assert.equal(stayQuote(null, r, '2027-06-07', '2027-06-08'), null);
  assert.equal(stayQuote(90, r, '2027-06-08', '2027-06-08'), null);
  assert.equal(stayQuote(90, r, 'x', '2027-06-08'), null);
  assert.equal(longPctFor(30, normalizeRates({ long: [{ n: 7, pct: 10 }, { n: 30, pct: 20 }] })), 20);
  assert.equal(isNonrefPrice('198 KM · bez otkazivanja'), true);
  assert.equal(isNonrefPrice('198 KM'), false);
});
