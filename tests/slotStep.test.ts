import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultStep, dayPart, normalizeSchedule, slotAllowed, slotStep, slotsFor } from '../utils/schedule.ts';

const base = { work_start: '08:00', work_end: '16:00' };
const MON = '2027-01-18';

test('bez opcija termini su svakih 30 min, kao ranije', () => {
  const s = slotsFor(MON, base, null);
  assert.equal(s[0], '08:00'); assert.equal(s[1], '08:30'); assert.equal(s.at(-1), '15:30'); assert.equal(s.length, 16);
});

test('razmak 5 min i usluga od 45 min: zadnji početak 15:15', () => {
  const s = slotsFor(MON, base, null, { step: 5, duration: 45 });
  assert.equal(s[1], '08:05'); assert.equal(s.at(-1), '15:15');
});

test('teren 90 min na sat: zadnji početak 14:00', () => {
  assert.equal(slotsFor(MON, base, null, { step: 60, duration: 90 }).at(-1), '14:00');
});

test('razmak se čuva u rasporedu samo ako je dozvoljen', () => {
  assert.equal(normalizeSchedule({ step: 5 })?.step, 5);
  assert.equal(normalizeSchedule({ step: 7 }), null);
  assert.equal(normalizeSchedule({ step: '15', breaks: [] })?.step, 15);
});

test('početni razmak po djelatnosti', () => {
  assert.equal(defaultStep('beauty-saloni'), 15);
  assert.equal(defaultStep('sport-i-rekreacija'), 60);
  assert.equal(defaultStep('dubinsko-ciscenje'), 30);
  assert.equal(slotStep({ step: 10 }, 'sport-i-rekreacija'), 10);
  assert.equal(slotStep(null, 'zdravlje-i-terapije'), 15);
});

test('server dozvoljava kasni početak kod malog razmaka, pauza i dalje važi', () => {
  assert.equal(slotAllowed(MON, '15:55', 5, base, { step: 5 }), true);
  assert.equal(slotAllowed(MON, '15:55', 5, base, null), false);
  assert.equal(slotAllowed(MON, '12:50', 30, base, { step: 5, breaks: [{ days: ['pon'], start: '13:00', end: '14:00' }] }), false);
});

test('dio dana', () => {
  assert.equal(dayPart('11:55'), 'morning'); assert.equal(dayPart('12:00'), 'afternoon'); assert.equal(dayPart('17:00'), 'evening');
});
