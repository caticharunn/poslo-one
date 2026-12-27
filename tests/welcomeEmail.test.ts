import test from 'node:test';
import assert from 'node:assert/strict';
import { welcomeText } from '../utils/billingPrices.ts';

const until = Date.parse('2027-01-26T12:00:00Z');
const link = 'https://poslo.one/katalog/test-firma';

test('dobrodošlica: link firme i poziv prema načinu rada', () => {
  const html = (mode: 'termin' | 'smjestaj' | 'upit') => welcomeText('Test', until, null, { link, mode }).html;
  assert.match(html('termin'), /klijenti počnu zakazivati/);
  assert.match(html('smjestaj'), /gosti počnu rezervisati/);
  assert.match(html('smjestaj'), /postojećim gostima/);
  assert.match(html('upit'), /klijenti počnu slati upite/);
  for (const m of ['termin', 'smjestaj', 'upit'] as const) assert.ok(html(m).includes(`href="${link}"`));
});

test('dobrodošlica: naziv firme se ne ubacuje kao HTML, a bez linka nema dijela o dijeljenju', () => {
  const { html } = welcomeText('<b>X</b>', until);
  assert.ok(html.includes('&lt;b&gt;X&lt;/b&gt;'));
  assert.ok(!html.includes('Vaš link'));
});
