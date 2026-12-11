import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingMinutes, parseDurationMinutes } from '../utils/duration.ts';

test('čita uobičajene zapise trajanja', () => {
  const cases: [string, number | null][] = [
    ['45 min', 45], ['30min', 30], ['1h', 60], ['2h', 120], ['1h 30min', 90], ['1h30', 90], ['1,5h', 90], ['1.5 h', 90],
    ['1:30', 90], ['90', 90], ['2 sata', 120], ['20 minuta', 20], ['', null], ['po dogovoru', null],
  ];
  for (const [text, want] of cases) assert.equal(parseDurationMinutes(text), want, text);
});

test('kratke usluge zauzimaju 30 min, a ne 2 sata', () => {
  assert.equal(bookingMinutes('20 min'), 30);
  assert.equal(bookingMinutes('15 min'), 30);
  assert.equal(bookingMinutes('45 min'), 45);
  assert.equal(bookingMinutes('1h 30min'), 90);
  assert.equal(bookingMinutes(''), 120);
  assert.equal(bookingMinutes('13h'), 120);
  assert.equal(bookingMinutes('nepoznato', 300), 300);
});
