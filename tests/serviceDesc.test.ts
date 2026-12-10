import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitDesc } from '../utils/serviceDesc.ts';

test('jedan red ostaje uvod, bez stavki', () => {
  assert.deepEqual(splitDesc('Pranje karoserije i felgi.'), { intro: 'Pranje karoserije i felgi.', items: [] });
});

test('redovi s crticom postaju stavke, ostalo je uvod', () => {
  assert.deepEqual(splitDesc('Kompletno pranje.\n- Usisavanje\n• Sjedišta\n✓ Zaštita\n1. Mirisi'), { intro: 'Kompletno pranje.', items: ['Usisavanje', 'Sjedišta', 'Zaštita', 'Mirisi'] });
});

test('više redova bez oznaka: prvi je uvod', () => {
  assert.deepEqual(splitDesc('Uvod\nPrva\n\nDruga\r\n'), { intro: 'Uvod', items: ['Prva', 'Druga'] });
});

test('prazno i dodatne stavke bez duplikata', () => {
  assert.deepEqual(splitDesc(null), { intro: '', items: [] });
  assert.deepEqual(splitDesc('- A', ['A', 'B']), { intro: '', items: ['A', 'B'] });
});

test('crtica u sredini rečenice nije stavka', () => {
  assert.deepEqual(splitDesc('Pranje - brzo i kvalitetno'), { intro: 'Pranje - brzo i kvalitetno', items: [] });
});
