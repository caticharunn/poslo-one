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
