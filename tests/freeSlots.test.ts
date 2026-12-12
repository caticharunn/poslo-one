import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\\\\.[a-z]+$/.test(spec)) {
    try { return await next(spec + '.ts', ctx); } catch {}
  }
  return next(spec, ctx);
}`));

const { firstFreeSlots, freeLabel, citySlug, sarajevoNow } = await import('../utils/freeSlots.ts');

// Subota 12. 12. 2026. u 13:05 po Sarajevu (12:05 UTC).
const NOW = Date.parse('2026-12-12T12:05:00Z');
const biz = { work_start: '08:00', work_end: '16:00', work_days: ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'], closed_dates: [], schedule: null, category: 'dubinsko-ciscenje' };

test('sarajevsko vrijeme', () => {
  assert.equal(sarajevoNow(NOW).date, '2026-12-12');
});

test('danas: samo termini poslije sada, razmak 30 min', () => {
  const f = firstFreeSlots(biz, [], 30, { now: NOW });
  assert.deepEqual(f, { date: '2026-12-12', times: ['13:30', '14:00', '14:30'] });
  assert.equal(freeLabel(f!, NOW), 'Danas 13:30');
});

test('zauzet termin se preskače, istekli zahtjev ne zauzima', () => {
  const taken = [
    { reservation_date: '2026-12-12T13:30:00', duration_minutes: 60, status: 'Potvrđeno' },
    { reservation_date: '2026-12-12T14:30', duration_minutes: 30, status: 'Na čekanju', created_at: '2026-12-10T08:00:00Z' },
    { reservation_date: '2026-12-12T15:00', duration_minutes: 30, status: 'Otkazano' },
  ];
  assert.deepEqual(firstFreeSlots(biz, taken, 30, { now: NOW })?.times, ['14:30', '15:00', '15:30']);
});

test('nedjelja i zatvoren datum se preskaču', () => {
  const late = Date.parse('2026-12-12T15:50:00Z'); // subota 16:50, radno vrijeme gotovo
  const f = firstFreeSlots({ ...biz, closed_dates: ['2026-12-14'] }, [], 30, { now: late });
  assert.equal(f?.date, '2026-12-15'); // nedjelja ne radi, ponedjeljak zatvoren
  assert.equal(freeLabel(f!, late), 'Uto 15. 12. 08:00');
});

test('usluga mora stati do kraja radnog vremena', () => {
  // 14:40 po Sarajevu, usluga 2 h, radi se do 16:00: danas ništa ne stane, prvi je ponedjeljak u 08:00.
  const f = firstFreeSlots(biz, [], 120, { now: Date.parse('2026-12-12T13:40:00Z') });
  assert.equal(f?.date, '2026-12-14');
  assert.equal(f?.times[0], '08:00');
});

test('grad u adresi', () => {
  assert.equal(citySlug('Široki Brijeg'), 'siroki-brijeg');
  assert.equal(citySlug(' Banja Luka '), 'banja-luka');
  assert.equal(citySlug('Đakovo'), 'djakovo');
});
