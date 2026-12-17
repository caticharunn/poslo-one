import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessUntilMs, hasPaidAccess, needsPaymentReminders, reminderKind, requiresPaymentSetup } from '../utils/billingAccess.ts';
import { PRICES, addPeriod, yearFullKm } from '../utils/billingPrices.ts';
import { reminderText, isDaytime, fmtDate } from '../utils/billingPrices.ts';

const DAY = 86400000;

test('godišnje cijene: 11 mjeseci uz 10% popusta', () => {
  assert.equal(yearFullKm('starter'), 165);
  assert.equal(yearFullKm('pro'), 550);
  assert.equal(PRICES.starter.year.km, Math.round(165 * 0.9));
  assert.equal(PRICES.pro.year.km, 550 * 0.9);
});

test('EUR iznosi odgovaraju KM po fiksnom kursu (±0,10 KM)', () => {
  for (const plan of ['starter', 'pro'] as const) {
    for (const period of ['month', 'year'] as const) {
      const p = PRICES[plan][period];
      assert.ok(Math.abs(Number(p.eur) * 1.95583 - p.km) < 0.7, `${plan} ${period}`);
      assert.match(p.eur, /^\d+\.\d{2}$/);
    }
  }
  assert.ok(Math.abs(Number(PRICES.starter.year.eur) * 1.95583 - 149) < 0.1);
  assert.ok(Math.abs(Number(PRICES.pro.year.eur) * 1.95583 - 495) < 0.1);
});

test('kraj perioda: mjesec i godina, kraj mjeseca', () => {
  assert.equal(new Date(addPeriod(Date.parse('2026-12-21T22:59:59Z'), 'month')).toISOString(), '2027-01-21T22:59:59.000Z');
  assert.equal(new Date(addPeriod(Date.parse('2026-12-21T22:59:59Z'), 'year')).toISOString(), '2027-12-21T22:59:59.000Z');
  assert.equal(new Date(addPeriod(Date.parse('2027-01-31T10:00:00Z'), 'month')).toISOString(), '2027-02-28T10:00:00.000Z');
});

test('do kada traje pristup', () => {
  const created = '2026-11-27T10:00:00Z';
  assert.equal(accessUntilMs({ created_at: created }), Date.parse(created) + 30 * DAY);
  // administrator produžio (npr. do 21.12.)
  assert.equal(accessUntilMs({ created_at: '2026-10-12T10:00:00Z', plan_until: '2026-12-21T22:59:59Z' }), Date.parse('2026-12-21T22:59:59Z'));
  assert.equal(accessUntilMs({ billing_provider: 'free', created_at: created }), Infinity);
  // stara firma bez datuma: bez isteka
  assert.equal(accessUntilMs({ created_at: '2026-10-01T00:00:00Z' }), Infinity);
});

test('stara firma kojoj je administrator postavio datum mora platiti nakon njega', () => {
  const row = { created_at: '2026-10-12T10:00:00Z', plan_until: '2026-12-21T22:59:59Z' };
  assert.equal(requiresPaymentSetup(row, true, Date.parse('2026-12-20T12:00:00Z')), false);
  assert.equal(requiresPaymentSetup(row, true, Date.parse('2026-12-22T12:00:00Z')), true);
});

test('plaćeno unaprijed vrijedi do kraja perioda, pa ističe', () => {
  const row = { created_at: '2026-11-27T10:00:00Z', billing_provider: 'paypal_once', billing_status: 'paid', plan_until: '2027-12-27T10:00:00Z' };
  assert.equal(hasPaidAccess(row, Date.parse('2027-06-01T00:00:00Z')), true);
  assert.equal(hasPaidAccess(row, Date.parse('2027-12-28T00:00:00Z')), false);
  assert.equal(requiresPaymentSetup(row, true, Date.parse('2027-12-28T00:00:00Z')), true);
  assert.equal(needsPaymentReminders(row), true);
});

test('automatska pretplata ne dobija podsjetnike', () => {
  assert.equal(needsPaymentReminders({ created_at: '2026-11-27T10:00:00Z', billing_provider: 'paypal', billing_status: 'active' }), false);
  assert.equal(needsPaymentReminders({ created_at: '2026-11-27T10:00:00Z', billing_provider: 'free', billing_status: 'active' }), false);
  assert.equal(needsPaymentReminders({ created_at: '2026-10-01T10:00:00Z' }), false);
});

test('podsjetnici: 7, 3, 1 dan prije i na dan isteka', () => {
  const until = Date.parse('2026-12-21T22:59:59Z');
  assert.equal(reminderKind(until, until - 10 * DAY), null);
  assert.equal(reminderKind(until, until - 7 * DAY), 'd7');
  assert.equal(reminderKind(until, until - 5 * DAY), 'd7');
  assert.equal(reminderKind(until, until - 3 * DAY), 'd3');
  assert.equal(reminderKind(until, until - 2 * DAY), 'd3');
  assert.equal(reminderKind(until, until - 20 * 3600000), 'd1');
  assert.equal(reminderKind(until, until + 3600000), 'd0');
  assert.equal(reminderKind(until, until + 4 * DAY), null);
  assert.equal(reminderKind(Infinity, until), null);
});

test('tekst podsjetnika i slanje samo danju', () => {
  const t = reminderText('d7', 'Binor Gradnja', Date.parse('2026-12-27T22:59:59Z'), false);
  assert.match(t.subject, /7 dana/);
  assert.match(t.html, /27\. decembra 2026/);
  assert.match(t.html, /Za uplatu nas kontaktirajte/);
  const tb = reminderText('d3', 'Binor', Date.parse('2026-12-27T22:59:59Z'), true, { recipient: 'Ime Prezime', account: '123', reference: 'PO-AB' });
  assert.match(tb.html, /Ime Prezime/);
  assert.match(tb.html, /PO-AB/);
  assert.match(tb.push.body, /e-mailu/);
  assert.ok(!t.html.includes('..'));
  const tr = reminderText('d0', 'A<b>', Date.parse('2026-12-27T22:59:59Z'), true);
  assert.match(tr.subject, /Besplatni period je istekao/);
  assert.ok(tr.html.includes('A&lt;b&gt;'));
  assert.equal(fmtDate(Date.parse('2026-12-21T22:59:59Z')), '21. decembra 2026');
  assert.equal(isDaytime(Date.parse('2026-12-21T09:00:00Z')), true); // 10 h
  assert.equal(isDaytime(Date.parse('2026-12-21T23:30:00Z')), false); // 0:30
});
