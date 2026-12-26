import test from 'node:test';
import assert from 'node:assert/strict';
import { daysBetween, inDays, placeOf, sarajevoInstant } from '../mobile/src/when.ts';

test('termin po Mostaru je tačan trenutak zimi, ljeti i oko pomjeranja sata', () => {
  assert.equal(sarajevoInstant('2026-12-28T10:00:00')?.toISOString(), '2026-12-28T09:00:00.000Z');
  assert.equal(sarajevoInstant('2026-07-10T10:00')?.toISOString(), '2026-07-10T08:00:00.000Z');
  assert.equal(sarajevoInstant('2027-03-28T01:30')?.toISOString(), '2027-03-28T00:30:00.000Z');
  assert.equal(sarajevoInstant('2027-03-28T03:30')?.toISOString(), '2027-03-28T01:30:00.000Z');
  assert.equal(sarajevoInstant('2026-10-25T03:30')?.toISOString(), '2026-10-25T02:30:00.000Z');
  assert.equal(sarajevoInstant(''), null);
});

test('za koliko je termin', () => {
  assert.equal(daysBetween('2026-12-26', '2026-12-28T10:00:00'), 2);
  assert.equal(daysBetween('2026-12-31', '2027-01-01T08:00:00'), 1);
  assert.equal(daysBetween('2027-03-27', '2027-03-29T08:00:00'), 2);
  assert.equal(inDays(0, 'bs'), 'Danas');
  assert.equal(inDays(1, 'bs'), 'Sutra');
  assert.equal(inDays(2, 'bs'), 'Za 2 dana');
  assert.equal(inDays(11, 'bs'), 'Za 11 dana');
  assert.equal(inDays(21, 'bs'), 'Za 21 dan');
  assert.equal(inDays(3, 'en'), 'In 3 days');
});

test('grad se ne ponavlja u adresi', () => {
  assert.equal(placeOf('Mostar', 'Mostar'), 'Mostar');
  assert.equal(placeOf('Vrapčići b.b', 'Mostar'), 'Vrapčići b.b, Mostar');
  assert.equal(placeOf('', 'Mostar'), 'Mostar');
  assert.equal(placeOf('BNR, Mostar', 'Mostar'), 'BNR, Mostar');
  assert.equal(placeOf(null, null), '');
});
