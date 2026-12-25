import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWaitlistInput, matchWaitlist, freedDays, serviceMatches, slotStillFree, waitlistMessage,
  parseLastMinuteInput, discountedPrice, remainingTimes, offerApplies, lastMinuteMessage,
} from '../utils/waitlistRules.ts';

// 20.12.2026 10:00 u Sarajevu (UTC+1).
const NOW = Date.parse('2026-12-20T09:00:00Z');
const entry = (o: Partial<Parameters<typeof matchWaitlist>[0][number]>) => ({ id: 'e' + Math.random(), user_id: 'u1', service_name: null, date_from: '2027-01-05', date_to: '2027-01-10', last_notified_at: null, ...o });

test('upis: ispravni datumi, prošli i predugi se odbijaju', () => {
  assert.deepEqual(parseWaitlistInput({ date_from: '2027-01-05', date_to: '2027-01-10', service_name: ' Pranje ' }, NOW), { ok: true, value: { date_from: '2027-01-05', date_to: '2027-01-10', service_name: 'Pranje' } });
  assert.equal(parseWaitlistInput({ date_from: '2026-12-01', date_to: '2026-12-10' }, NOW).ok, false);
  assert.equal(parseWaitlistInput({ date_from: '2027-01-10', date_to: '2027-01-05' }, NOW).ok, false);
  assert.equal(parseWaitlistInput({ date_from: '2027-01-01', date_to: '2027-04-01' }, NOW).ok, false);
  assert.equal(parseWaitlistInput({ date_from: '2027-02-30', date_to: '2027-03-01' }, NOW).ok, false);
  // "od" u prošlosti se pomjeri na danas
  const r = parseWaitlistInput({ date_from: '2026-12-18', date_to: '2026-12-22' }, NOW);
  assert.ok(r.ok && r.value.date_from === '2026-12-20');
  // prazna usluga = bilo koja
  const any = parseWaitlistInput({ date_from: '2027-01-05', date_to: '2027-01-05', service_name: '' }, NOW);
  assert.ok(any.ok && any.value.service_name === null);
});

test('obavijest dobija samo onaj čiji period pokriva oslobođeni dan', () => {
  const slot = { reservation_date: '2027-01-07T10:00', duration_minutes: 60, service_name: 'Pranje', user_id: 'x' };
  const list = [
    entry({ id: 'a', user_id: 'u1' }),
    entry({ id: 'b', user_id: 'u2', date_from: '2027-01-08', date_to: '2027-01-12' }),
    entry({ id: 'c', user_id: 'u3', date_from: '2027-01-01', date_to: '2027-01-07' }),
    entry({ id: 'd', user_id: 'u4', date_from: '2027-01-07', date_to: '2027-01-07' }),
  ];
  assert.deepEqual(matchWaitlist(list, slot, NOW).map((e) => e.id), ['a', 'c', 'd']);
});

test('ne dobija: onaj ko je otkazao, druga usluga, prošli termin, nedavno obaviješten, dupli korisnik', () => {
  const slot = { reservation_date: '2027-01-07T10:00', duration_minutes: 60, service_name: 'Pranje - Vozilo: Golf', user_id: 'u1' };
  assert.equal(matchWaitlist([entry({ user_id: 'u1' })], slot, NOW).length, 0);
  assert.equal(matchWaitlist([entry({ user_id: 'u2', service_name: 'Poliranje' })], slot, NOW).length, 0);
  assert.equal(matchWaitlist([entry({ user_id: 'u2', service_name: 'Pranje' })], slot, NOW).length, 1);
  assert.equal(matchWaitlist([entry({ user_id: 'u2', last_notified_at: new Date(NOW - 60000).toISOString() })], slot, NOW).length, 0);
  assert.equal(matchWaitlist([entry({ user_id: 'u2', last_notified_at: new Date(NOW - 10 * 60000).toISOString() })], slot, NOW).length, 1);
  assert.equal(matchWaitlist([entry({ id: 'a', user_id: 'u2' }), entry({ id: 'b', user_id: 'u2', service_name: 'Pranje' })], slot, NOW).length, 1);
  const past = { ...slot, reservation_date: '2026-12-20T09:30', user_id: 'z' };
  assert.equal(matchWaitlist([entry({ user_id: 'u2', date_from: '2026-12-20', date_to: '2026-12-21' })], past, NOW).length, 0);
  // isti dan, ali kasnije: dobija
  const later = { ...slot, reservation_date: '2026-12-20T15:00', user_id: 'z' };
  assert.equal(matchWaitlist([entry({ user_id: 'u2', date_from: '2026-12-20', date_to: '2026-12-21' })], later, NOW).length, 1);
});

test('apartman: oslobođene su noći boravka, dan odjave nije', () => {
  // 3 noći: prijava 5.1. u 14:00, odjava 8.1. u 10:00 (kao planStay)
  const slot = { reservation_date: '2027-01-05T14:00', duration_minutes: 3 * 1440 - 14 * 60 + 10 * 60, service_name: 'Apartman 1' };
  assert.deepEqual(freedDays(slot, true), { first: '2027-01-05', last: '2027-01-07' });
  assert.deepEqual(freedDays({ reservation_date: '2027-01-05T10:00', duration_minutes: 60 }), { first: '2027-01-05', last: '2027-01-05' });
  assert.equal(matchWaitlist([entry({ user_id: 'u2', date_from: '2027-01-07', date_to: '2027-01-09' })], slot, NOW, true).length, 1);
  assert.equal(matchWaitlist([entry({ user_id: 'u2', date_from: '2027-01-08', date_to: '2027-01-12' })], slot, NOW, true).length, 0);
  assert.equal(waitlistMessage('Vila Sunce', slot, true).body, 'Zakažite prije drugih: Apartman 1, 5.1. – 8.1.');
});

test('poruka: firma, usluga, datum i vrijeme', () => {
  const m = waitlistMessage('AutoSjaj Mostar', { reservation_date: '2027-01-07T10:30', duration_minutes: 60, service_name: 'Pranje - Vozilo: Golf' }, false);
  assert.equal(m.title, 'Oslobodio se termin: AutoSjaj Mostar');
  assert.equal(m.body, 'Zakažite prije drugih: Pranje, 7.1. u 10:30');
});

test('usluga: tačno ime ili s dodatkom', () => {
  assert.equal(serviceMatches(null, 'Bilo šta'), true);
  assert.equal(serviceMatches('Pranje', 'pranje'), true);
  assert.equal(serviceMatches('Pranje', 'Pranje - Vozilo: Golf'), true);
  assert.equal(serviceMatches('Pranje', 'Pranje motora'), false);
});

test('termin koji je u međuvremenu zauzet ne šalje obavijest', () => {
  const slot = { reservation_date: '2027-01-07T10:00', duration_minutes: 60, service_name: 'Pranje' };
  assert.equal(slotStillFree(slot, []), true);
  assert.equal(slotStillFree(slot, [{ id: 'r', reservation_date: '2027-01-07T10:30', duration_minutes: 60, status: 'Potvrđeno' }]), false);
  assert.equal(slotStillFree(slot, [{ id: 'r', reservation_date: '2027-01-07T10:30', duration_minutes: 60, status: 'Otkazano' }]), true);
  // drugi uposlenik zauzet u isto vrijeme: termin ovog uposlenika je i dalje slobodan
  const ana = { ...slot, employee_id: 'ana' };
  assert.equal(slotStillFree(ana, [{ id: 'r', reservation_date: '2027-01-07T10:00', duration_minutes: 60, status: 'Potvrđeno', employee_id: 'mia' } as never]), true);
  assert.equal(slotStillFree(ana, [{ id: 'r', reservation_date: '2027-01-07T10:00', duration_minutes: 60, status: 'Potvrđeno', employee_id: 'ana' } as never]), false);
  // apartman: drugi apartman ne smeta
  assert.equal(slotStillFree({ reservation_date: '2027-01-07T14:00', duration_minutes: 1200, service_name: 'Apartman 1' }, [{ id: 'r', reservation_date: '2027-01-07T14:00', duration_minutes: 1200, status: 'Potvrđeno', service_name: 'Apartman 2' } as never], true), true);
  // istekao zahtjev (24 h bez odgovora) ne zauzima termin
  assert.equal(slotStillFree(slot, [{ id: 'r', reservation_date: '2027-01-07T10:00', duration_minutes: 60, status: 'Na čekanju', created_at: '2026-12-18T09:00:00Z' }], false, NOW), true);
});

test('last minute: unos, popust je neobavezan', () => {
  const id = '11111111-1111-1111-1111-111111111111';
  assert.deepEqual(parseLastMinuteInput({ service_id: id, times: ['15:30', '14:00', '14:00', 'x'], discount_pct: '' }), { ok: true, value: { service_id: id, times: ['14:00', '15:30'], discount_pct: null } });
  assert.deepEqual(parseLastMinuteInput({ service_id: id, times: ['14:00'], discount_pct: 20 }), { ok: true, value: { service_id: id, times: ['14:00'], discount_pct: 20 } });
  assert.equal(parseLastMinuteInput({ service_id: id, times: ['14:00'], discount_pct: 95 }).ok, false);
  assert.equal(parseLastMinuteInput({ service_id: id, times: ['14:00'], discount_pct: 12.5 }).ok, false);
  assert.equal(parseLastMinuteInput({ service_id: id, times: [] }).ok, false);
  assert.equal(parseLastMinuteInput({ service_id: 'nije', times: ['14:00'] }).ok, false);
});

test('last minute: cijena, preostala vremena i važenje', () => {
  assert.equal(discountedPrice(40, 20), 32);
  assert.equal(discountedPrice(45, 15), 38.25);
  assert.equal(discountedPrice(40, null), 40);
  assert.equal(discountedPrice('x', 20), null);
  const offer = { service_name: 'Pranje', offer_date: '2026-12-20', times: ['09:30', '11:00', '14:00'], duration_minutes: 60 };
  assert.deepEqual(remainingTimes(offer, [{ id: 'r', reservation_date: '2026-12-20T13:30', duration_minutes: 60, status: 'Potvrđeno' }], NOW), ['11:00']);
  assert.deepEqual(remainingTimes({ ...offer, offer_date: '2026-12-19' }, [], NOW), []);
  const o = { service_id: 's1', offer_date: '2026-12-20', times: ['11:00'], discount_pct: 20 };
  assert.equal(offerApplies(o, 's1', '2026-12-20', '11:00', NOW), true);
  assert.equal(offerApplies(o, 's1', '2026-12-20', '12:00', NOW), false);
  assert.equal(offerApplies(o, 's2', '2026-12-20', '11:00', NOW), false);
  assert.equal(offerApplies(o, 's1', '2026-12-20', '11:00', Date.parse('2026-12-21T09:00:00Z')), false);
  assert.equal(lastMinuteMessage('AutoSjaj', { service_name: 'Pranje', times: ['11:00', '14:00'], discount_pct: 20 }).body, 'Danas Pranje -20%: 11:00, 14:00. Zakažite dok je slobodno.');
  assert.equal(lastMinuteMessage('AutoSjaj', { service_name: 'Pranje', times: ['11:00'], discount_pct: null }).body, 'Danas Pranje: 11:00. Zakažite dok je slobodno.');
});
