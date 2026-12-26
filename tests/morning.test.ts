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

const { morningMessage, morningWindow } = await import('../utils/morning.ts');
const { rulesFor } = await import('../utils/people.ts');
const { mailHtml } = await import('../utils/mail.ts');
const { reviewMessage } = await import('../utils/reviewNotify.ts');

const firm = { work_start: '08:00', work_end: '17:00', work_days: ['Pon', 'Uto', 'Sri', 'Cet', 'Pet'], closed_dates: ['2027-01-15'], schedule: null };
const span = (start: string) => ({ start, end: '18:00' });
const amar = { week: { work_start: '09:00', work_end: '18:00', work_days: ['Pon', 'Uto', 'Sri', 'Cet', 'Pet'], hours: { uto: span('10:00'), cet: span('08:00'), pet: span('07:00') } }, closed: ['2027-01-13'] };
const at = (calendar: unknown, date: string, first = 12 * 60) => { const w = morningWindow(rulesFor(firm, calendar as never), date, first); return [w.from / 60, w.to / 60]; };

test('pregled ide 30 min prije početka rada te osobe, za svaki dan posebno', () => {
  assert.deepEqual(at(amar, '2027-01-11'), [8.5, 9]); // ponedjeljak u 9
  assert.deepEqual(at(amar, '2027-01-12'), [9.5, 10]); // utorak u 10
  assert.deepEqual(at(amar, '2027-01-14'), [7.5, 8]); // četvrtak u 8
  assert.deepEqual(at(amar, '2027-01-22'), [6.5, 7]); // petak u 7
  assert.deepEqual(at(null, '2027-01-12'), [7.5, 8]); // bez svog rasporeda: vrijeme firme
});

test('termin prije početka rada ili na slobodan dan: 30 min prije prvog termina', () => {
  assert.deepEqual(at(amar, '2027-01-11', 8 * 60), [7.5, 8]);
  assert.deepEqual(at(amar, '2027-01-13', 11 * 60), [10.5, 11]);
  assert.deepEqual(at(amar, '2027-01-11', 10), [0, 1 / 6]);
});

test('tekst pregleda', () => {
  const r = (min: number, customer_name: string) => ({ min, row: { customer_name, service_name: 'Šišanje' } });
  assert.deepEqual(morningMessage([r(930, 'Edin B'), r(540, 'Ana Kovač')], 'x'), { title: 'Danas imate 2 termina', body: 'Prvi u 09:00: Ana, Šišanje. Zadnji u 15:30.', url: 'x' });
  assert.deepEqual(morningMessage([r(540, 'Ana Kovač')], 'x'), { title: 'Danas imate 1 termin', body: 'U 09:00: Ana, Šišanje.', url: 'x' });
  assert.equal(morningMessage(Array.from({ length: 21 }, (_, i) => r(540 + i, 'A')), 'x').title, 'Danas imate 21 termin');
  assert.equal(morningMessage(Array.from({ length: 11 }, (_, i) => r(540 + i, 'A')), 'x').title, 'Danas imate 11 termina');
});

test('recenzija: ocjena u naslovu, komentar u tekstu, HTML se ne izvršava', () => {
  assert.deepEqual(reviewMessage(5, 'Super  usluga', 'Ana K.'), { title: 'Nova recenzija: 5 od 5', body: 'Ana: „Super usluga”', url: '/dashboard/recenzije' });
  assert.equal(reviewMessage(4, '', 'Ana K.').body, 'Ana: ocjena bez komentara.');
  assert.ok(reviewMessage(1, 'x'.repeat(900), '').body.length < 130);
  assert.ok(!mailHtml({ to: 'a@b.c', subject: 's', title: '<img src=x>', text: '<script>1</script>' }).match(/<img|<script/));
});
