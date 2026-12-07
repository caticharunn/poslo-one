import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cityCoords, distanceKm } from '../utils/bihCities.ts';

test('gradovi i udaljenost', () => {
  assert.ok(cityCoords('Mostar'));
  assert.ok(cityCoords('Široki Brijeg'));
  assert.ok(cityCoords('Bihać'));
  assert.equal(cityCoords('Nepoznato mjesto'), null);
  const d = distanceKm(cityCoords('Mostar')!, cityCoords('Sarajevo')!);
  assert.ok(d > 70 && d < 100, String(d));
});
