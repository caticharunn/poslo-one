import test from 'node:test';
import assert from 'node:assert/strict';
import { tw, color } from '../mobile/src/tw.ts';

test('boje s prozirnošću kao u Tailwindu', () => {
  assert.equal(color('blue-500/15'), 'rgba(59,130,246,0.15)');
  assert.equal(color('white/[0.05]'), 'rgba(255,255,255,0.05)');
  assert.equal(color('[#030712]/90'), 'rgba(3,7,18,0.9)');
  assert.equal(color('[#030712]'), '#030712');
});

test('razmaci, ivice i tekst', () => {
  const s = tw('flex items-center gap-1.5 rounded-2xl border border-white/10 px-3 py-1 text-xs font-medium -mt-4');
  assert.equal(s.flexDirection, 'row');
  assert.equal(s.gap, 6);
  assert.equal(s.borderRadius, 16);
  assert.equal(s.borderWidth, 1);
  assert.equal(s.paddingHorizontal, 12);
  assert.equal(s.fontSize, 12);
  assert.equal(s.fontWeight, '500');
  assert.equal(s.marginTop, -16);
});

test('prefiksi za veće ekrane se preskaču', () => {
  assert.deepEqual(tw('sm:h-14 hover:bg-white/5'), {});
  assert.equal(tw('h-[30px]').height, 30);
});

test('tw: širine u postocima i decimalni px tekst', () => {
  assert.deepEqual(tw('w-1/2'), { width: '50%' });
  assert.deepEqual(tw('w-[86%]'), { width: '86%' });
  assert.equal(tw('text-[10.5px]').fontSize, 10.5);
});

test('svijetla tema u aplikaciji je ista kao html[data-theme=light] na webu', async () => {
  const { readFileSync } = await import('node:fs');
  const { LIGHT } = await import('../mobile/src/lightTheme.ts');
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  const line = css.split('\n').find((l) => l.startsWith('html[data-theme="light"]{--color-white')) || '';
  const pairs = [...line.matchAll(/--color-([a-z]+-?\d*):(#[0-9A-Fa-f]{6})/g)];
  assert.ok(pairs.length > 50);
  for (const [, k, v] of pairs) assert.equal(LIGHT[k], v, k);
});

test('tw: boja teme vrijedi i za direktno zadane boje', async () => {
  const { mapColor } = await import('../mobile/src/tw.ts');
  const th = { id: 't', colors: { 'slate-400': '#4E5A75', white: '#0A1430' } };
  assert.equal(mapColor('#94a3b8', th), '#4E5A75');
  assert.equal(mapColor('rgba(255,255,255,0.1)', th), 'rgba(10,20,48,0.1)');
  assert.equal(mapColor('#94a3b8', null), '#94a3b8');
});
