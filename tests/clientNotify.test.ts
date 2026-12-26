import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\\\\.[a-z]+$/.test(spec)) {
    try { return await next(spec + '.ts', ctx); } catch {}
  }
  return next(spec, ctx);
}`));

const { buildClientMessage, clientPush, formatReservationDate } = await import('../utils/clientNotify.ts');

test('datum se formatira dd.mm.gggg. u hh:mm', () => {
  assert.equal(formatReservationDate('2026-10-28T10:00'), '28.10.2026. u 10:00');
});

test('poruke za sve vrste obavijesti i escape HTML-a', () => {
  const row = { customer_name: '<b>Ana</b>', service_name: 'Basic', reservation_date: '2026-10-28T10:00' };
  for (const kind of ['confirmed', 'cancelled', 'declined', 'rescheduled'] as const) {
    const m = buildClientMessage(kind, 'Firma <x>', row);
    assert.ok(m.subject.includes('Firma <x>'));
    assert.ok(!m.html.includes('<b>Ana</b>'));
    assert.ok(m.html.includes('&lt;b&gt;Ana&lt;/b&gt;'));
    assert.ok(m.html.includes('28.10.2026. u 10:00'));
  }
});

test('telefon: pomjeren i otkazan termin stižu, potvrda ne', () => {
  const row = { service_name: 'Šišanje', reservation_date: '2027-04-05T13:00' };
  assert.equal(clientPush('confirmed', 'Salon', row), null);
  const m = clientPush('rescheduled', 'Salon', row, '2027-04-05T10:00')!;
  assert.equal(m.title, 'Termin pomjeren: pon, 5. apr u 13:00');
  assert.equal(m.body, 'Šišanje kod Salon. Bilo je pon, 5. apr u 10:00. Ako vam ne odgovara, javite se firmi.');
  const c = clientPush('cancelled', 'Salon', row)!;
  assert.equal(c.title, 'Termin otkazan: pon, 5. apr u 13:00');
  assert.equal(c.url, 'https://poslo.one/termini');
  assert.ok(buildClientMessage('rescheduled', 'Salon', row, '2027-04-05T10:00').html.includes('05.04.2027. u 10:00'));
});
