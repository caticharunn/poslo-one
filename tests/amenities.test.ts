import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amenityGroups, amenityList, descriptionParts, normalizeDetails, MAX_AMENITIES } from '../utils/amenities.ts';

test('normalizeDetails: čisti gotove i vlastite sadržaje', () => {
  const d = normalizeDetails({ a: ['wifi', 'wifi', 'Bad Key', { t: '  Sauna  ', i: 'pool' }, { t: 'sauna', i: 'x' }, { t: '', i: 'pool' }, { t: 'Kamin', i: 'nema' }], area: '45', guests: 4.4, beds: ' 1 bračni   krevet ' });
  assert.deepEqual(d, { a: ['wifi', { t: 'Sauna', i: 'pool' }, { t: 'Kamin', i: 'check' }], area: 45, guests: 4, beds: '1 bračni krevet' });
  assert.deepEqual(normalizeDetails(null), {});
  assert.deepEqual(normalizeDetails({ area: -3, guests: 0, beds: 5 }), {});
  assert.equal(normalizeDetails({ a: Array.from({ length: 60 }, (_, i) => ({ t: 'S' + i, i: 'star' })) }).a!.length, MAX_AMENITIES);
});

test('amenityList: prikaz po djelatnosti, nepoznat ključ se preskače', () => {
  const list = amenityList({ a: ['wifi', 'vac', { t: 'Sauna', i: 'pool' }] }, 'vile-apartmani');
  assert.deepEqual(list, [{ label: 'Besplatan WiFi', icon: 'wifi' }, { label: 'Sauna', icon: 'pool' }]);
  assert.equal(amenityList({ a: ['vac'] }, 'dubinsko-ciscenje', true)[0].label, 'Vacuuming');
  assert.ok(amenityGroups('nepoznato').length > 0);
});

test('descriptionParts: bez kvačica, prva rečenica istaknuta', () => {
  assert.deepEqual(descriptionParts('5 minuta hoda do Starog mosta. Udoban apartman.'), { lead: '5 minuta hoda do Starog mosta.', rest: 'Udoban apartman.' });
  assert.deepEqual(descriptionParts('Uvod\n- Usisavanje\n- Tepisi'), { lead: 'Uvod. Usisavanje.', rest: 'Tepisi.' });
  assert.deepEqual(descriptionParts('Kompletna njega unutrašnjosti vozila kroz detaljno čišćenje.'), { lead: 'Kompletna njega unutrašnjosti vozila kroz detaljno čišćenje.', rest: '' });
  assert.deepEqual(descriptionParts(''), { lead: '', rest: '' });
});
