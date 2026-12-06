import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSchedule, slotAllowed, slotsFor, hoursFor, weekdayOf } from '../utils/schedule.ts';

const base = { work_start: '08:00', work_end: '16:00' };
// 2026-12-07 je ponedjeljak, 2026-12-12 subota
test('dan u sedmici iz datuma', () => {
  assert.equal(weekdayOf('2026-12-07'), 'pon');
  assert.equal(weekdayOf('2026-12-12'), 'sub');
  assert.equal(weekdayOf('2026-12-13'), 'ned');
});

test('bez rasporeda radi kao prije', () => {
  assert.equal(slotsFor('2026-12-07', base, null).length, 16);
  assert.equal(slotAllowed('2026-12-07', '13:15', 60, base, null), true);
  assert.equal(slotAllowed('2026-12-07', '07:30', 60, base, null), false);
});

test('pauza 13–14 svaki radni dan blokira termin koji upada u nju', () => {
  const s = normalizeSchedule({ breaks: [{ days: ['Pon', 'Uto', 'Sri', 'Čet', 'Pet'], start: '13:00', end: '14:00' }] });
  assert.equal(slotAllowed('2026-12-07', '13:15', 30, base, s), false);
  assert.equal(slotAllowed('2026-12-07', '12:30', 60, base, s), false); // kraj 13:30 upada u pauzu
  assert.equal(slotAllowed('2026-12-07', '12:00', 60, base, s), true);
  assert.equal(slotAllowed('2026-12-07', '14:00', 60, base, s), true);
  assert.equal(slotAllowed('2026-12-12', '13:00', 60, base, s), true); // subota bez pauze
});

test('zaključani sati samo za jedan datum', () => {
  const s = normalizeSchedule({ blocks: [{ date: '2026-12-09', start: '09:00', end: '11:00' }] });
  assert.equal(slotAllowed('2026-12-09', '10:00', 30, base, s), false);
  assert.equal(slotAllowed('2026-12-10', '10:00', 30, base, s), true);
});

test('radno vrijeme po danima (subota kraće)', () => {
  const s = normalizeSchedule({ hours: { sub: { start: '09:00', end: '13:00' } } });
  assert.deepEqual(hoursFor('2026-12-12', base, s), { from: 540, to: 780 });
  assert.equal(slotsFor('2026-12-12', base, s).at(-1), '12:30');
  assert.equal(slotAllowed('2026-12-12', '14:00', 30, base, s), false);
  assert.equal(slotAllowed('2026-12-07', '14:00', 30, base, s), true);
});

test('loši podaci se odbacuju', () => {
  assert.equal(normalizeSchedule({ breaks: [{ days: ['xx'], start: '13:00', end: '14:00' }] }), null);
  assert.equal(normalizeSchedule({ blocks: [{ date: '10.12.2026', start: '9', end: '11' }] }), null);
  assert.equal(normalizeSchedule({ hours: { pon: { start: '16:00', end: '08:00' } } }), null);
  assert.equal(normalizeSchedule('nesto'), null);
});
