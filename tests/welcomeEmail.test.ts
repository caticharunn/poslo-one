import test from 'node:test';
import assert from 'node:assert/strict';
import { reminderText, welcomeText } from '../utils/billingPrices.ts';
import { GUIDE_CATEGORIES, welcomeGuide } from '../utils/welcomeGuides.ts';
import { CATALOG_CATEGORIES } from '../utils/catalog.ts';

const until = Date.parse('2027-01-26T12:00:00Z');
const link = 'https://poslo.one/katalog/test-firma';

test('dobrodošlica: svaka djelatnost iz kataloga ima svoju poruku', () => {
  assert.deepEqual([...GUIDE_CATEGORIES].sort(), CATALOG_CATEGORIES.map((c) => c.slug).sort());
  for (const slug of GUIDE_CATEGORIES) {
    const g = welcomeGuide(slug);
    const { html } = welcomeText('Test', until, null, { link, guide: g });
    assert.ok(html.includes(g.title) && html.includes(g.steps[0]) && html.includes(`href="${link}"`));
    assert.ok(!html.includes('undefined'));
  }
  assert.equal(welcomeGuide('nepoznato'), welcomeGuide('ostale-usluge'));
});

test('dobrodošlica: naziv firme se ne ubacuje kao HTML, a bez linka nema savjeta', () => {
  const { html } = welcomeText('<b>X</b>', until);
  assert.ok(html.includes('&lt;b&gt;X&lt;/b&gt;'));
  assert.ok(!html.includes('Vaš link'));
});

test('dobrodošlica i podsjetnici za uplatu imaju jedan puni logo', () => {
  const mails = [welcomeText('Test', until).html, ...(['d7', 'd3', 'd1', 'd0'] as const).map((k) => reminderText(k, 'Test', until, true).html)];
  for (const html of mails) assert.equal(html.split('https://poslo.one/icons/icon-192.png').length, 2);
});
