import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panelModeOf } from '../utils/panelMode.ts';
import { occupancyMap, stayRange, stayStats } from '../utils/stayStats.ts';

test('panel po djelatnosti', () => {
  assert.equal(panelModeOf('vile-apartmani', false), 'smjestaj');
  assert.equal(panelModeOf('gradjevina-i-radovi', true), 'poslovi');
  assert.equal(panelModeOf('dubinsko-ciscenje', false), 'termini');
  assert.equal(panelModeOf('ostale-usluge', true), 'poslovi');
});

// 3 noći od 10.12. (prijava 14:00, odjava 10:00): trajanje = 3*1440 - 840 + 600
const stay = { reservation_date: '2026-12-10T14:00:00', duration_minutes: 3 * 1440 - 840 + 600, status: 'Potvrđeno', service_name: 'Apartman 1', price: '180 KM' };

test('dolazak, odlazak i noći', () => {
  assert.deepEqual(stayRange(stay), { checkIn: '2026-12-10', checkOut: '2026-12-13', nights: 3 });
  const occ = occupancyMap([stay]).get('Apartman 1')!;
  assert.deepEqual([...occ.keys()], ['2026-12-10', '2026-12-11', '2026-12-12']);
});

test('statistika smještaja', () => {
  const rows = [stay, { ...stay, status: 'Otkazano', service_name: 'Vila' }];
  const s = stayStats(rows, ['Apartman 1', 'Vila'], '2026-12-10');
  assert.equal(s.arrivals.length, 1);
  assert.equal(s.departures.length, 0);
  assert.equal(s.inHouse, 1);
  assert.equal(s.revenueMonth, 180);
  assert.equal(s.occupancy, Math.round((3 / 62) * 100));
  assert.equal(stayStats(rows, ['Apartman 1'], '2026-12-13').departures.length, 1);
});
