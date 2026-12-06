import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, publicAuthorName, summarize, validRating } from '../utils/reviews.ts';

test('javno ime je ime i početno slovo prezimena', () => {
  assert.equal(publicAuthorName('Harun Ćatić'), 'Harun Ć.');
  assert.equal(publicAuthorName('  ensar  '), 'Ensar');
  assert.equal(publicAuthorName(''), 'Klijent');
});
test('ocjena mora biti cijeli broj 1–5', () => {
  assert.equal(validRating(5), 5);
  assert.equal(validRating('3'), 3);
  assert.equal(validRating(0), null);
  assert.equal(validRating(4.5), null);
});
test('prosjek i broj', () => {
  assert.deepEqual(summarize([5, 4, 4]), { average: 4.3, count: 3 });
  assert.deepEqual(summarize([]), { average: 0, count: 0 });
});
test('tekst se skraćuje i čisti', () => {
  assert.equal(cleanText('  a\n\n\n\nb  '), 'a\n\nb');
  assert.equal(cleanText('   '), null);
  assert.equal(cleanText('x'.repeat(2000))?.length, 1000);
});
