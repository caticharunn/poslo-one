import test from 'node:test';
import assert from 'node:assert/strict';
import { contentForCategory, FOLLOWUP_CATEGORIES, FOLLOWUP_DAYS } from '../utils/followupGuides.ts';
import { DEFAULT_SEQUENCES } from '../utils/marketingSequences.ts';
import { CATALOG_CATEGORIES } from '../utils/catalog.ts';

const steps = DEFAULT_SEQUENCES.find((s) => s.audience === 'trial')!.steps;
const step = (day: number) => steps.find((s) => s.delay_days === day)!;

test('podsjetnici: svaka djelatnost ima svoja tri e-maila', () => {
  assert.deepEqual([...FOLLOWUP_CATEGORIES].sort(), CATALOG_CATEGORIES.map((c) => c.slug).sort());
  for (const day of FOLLOWUP_DAYS) {
    const bodies = FOLLOWUP_CATEGORIES.map((c) => contentForCategory('trial', step(day), c, DEFAULT_SEQUENCES).body);
    assert.equal(new Set(bodies).size, bodies.length);
    for (const b of bodies) assert.notEqual(b, step(day).body);
  }
});

test('podsjetnici: firme na upit ne dobijaju tekst o terminima', () => {
  for (const c of ['gradjevina-i-radovi', 'solarni-sistemi'])
    for (const day of FOLLOWUP_DAYS) {
      const x = contentForCategory('trial', step(day), c, DEFAULT_SEQUENCES);
      assert.doesNotMatch(`${x.subject} ${x.preheader} ${x.heading} ${x.body}`, /termin|zakaž/i);
    }
});

test('podsjetnici: ručna izmjena, ostali koraci i upiti ostaju kakvi jesu', () => {
  const edited = { ...step(2), body: 'Moj tekst' };
  assert.equal(contentForCategory('trial', edited, 'beauty-saloni', DEFAULT_SEQUENCES), edited);
  assert.equal(contentForCategory('trial', step(0), 'beauty-saloni', DEFAULT_SEQUENCES), step(0));
  assert.equal(contentForCategory('trial', step(25), 'beauty-saloni', DEFAULT_SEQUENCES), step(25));
  const lead = DEFAULT_SEQUENCES.find((s) => s.audience === 'lead')!.steps[0];
  assert.equal(contentForCategory('lead', lead, 'beauty-saloni', DEFAULT_SEQUENCES), lead);
});
