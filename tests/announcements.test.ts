import { test } from 'node:test';
import assert from 'node:assert/strict';
import { announcementEmail, parseAnnouncement, periodText, pushText, splitChannels, type Recipient } from '../utils/announcements.ts';

test('parseAnnouncement: ispravan godišnji odmor', () => {
  const r = parseAnnouncement({ kind: 'vacation', body: '  Ne radimo.  ', starts_on: '2026-12-24', ends_on: '2027-01-02' });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.title, 'Godišnji odmor');
    assert.equal(r.value.body, 'Ne radimo.');
    assert.equal(periodText(r.value), '24.12.2026. – 02.01.2027.');
  }
});

test('parseAnnouncement: odbija lošu vrstu, prazan tekst i obrnute datume', () => {
  assert.equal(parseAnnouncement({ kind: 'reklama', body: 'Akcija!' }).ok, false);
  assert.equal(parseAnnouncement({ kind: 'info', body: ' ' }).ok, false);
  assert.equal(parseAnnouncement({ kind: 'closed', body: 'Zatvoreno', starts_on: '2026-12-10', ends_on: '2026-12-01' }).ok, false);
  assert.equal(parseAnnouncement({ kind: 'closed', body: 'Zatvoreno', starts_on: '2026-02-30' }).ok, false);
  assert.equal(parseAnnouncement(null).ok, false);
});

test('parseAnnouncement: skraćuje predugačak tekst i čisti kontrolne znakove', () => {
  const r = parseAnnouncement({ kind: 'info', title: 'A\u0007B', body: 'x'.repeat(5000) });
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.value.body.length, 1000); assert.equal(r.value.title, 'AB'); }
});

test('e-mail: HTML je escapovan i ima odjavu samo od te firme', () => {
  const r = parseAnnouncement({ kind: 'info', title: '<script>x</script>', body: 'Tekst <b>bold</b>\nnovi red' });
  assert.ok(r.ok);
  if (!r.ok) return;
  const m = announcementEmail({ businessName: 'Salon "A&B"', businessUrl: 'https://poslo.one/katalog/a', unsubscribeUrl: 'https://poslo.one/api/obavijesti/odjava?t=1' }, r.value);
  assert.ok(!m.html.includes('<script>'));
  assert.ok(m.html.includes('&lt;b&gt;bold&lt;/b&gt;<br>novi red'));
  assert.ok(m.html.includes('Ne želim obavijesti od ove firme'));
  assert.ok(m.text.includes('https://poslo.one/api/obavijesti/odjava?t=1'));
});

test('push: kratak tekst s periodom', () => {
  const r = parseAnnouncement({ kind: 'vacation', body: 'y'.repeat(400), starts_on: '2026-12-24' });
  assert.ok(r.ok);
  if (!r.ok) return;
  const p = pushText('Frizer Mostar', r.value);
  assert.equal(p.title, 'Frizer Mostar');
  assert.ok(p.body.startsWith('🏖️ Godišnji odmor (od 24.12.2026.)'));
  assert.ok(p.body.length <= 178);
});

test('splitChannels: push ima prednost, odjavljeni ne dobijaju ništa', () => {
  const rs: Recipient[] = [
    { user_id: 'a', email: 'a@x.ba', push_enabled: true, email_enabled: true, unsubscribe_token: 't1' },
    { user_id: 'b', email: 'b@x.ba', push_enabled: true, email_enabled: true, unsubscribe_token: 't2' },
    { user_id: 'c', email: 'c@x.ba', push_enabled: false, email_enabled: true, unsubscribe_token: 't3' },
    { user_id: 'd', email: 'd@x.ba', push_enabled: false, email_enabled: false, unsubscribe_token: 't4' },
    { user_id: 'e', email: null, push_enabled: true, email_enabled: true, unsubscribe_token: 't5' },
  ];
  const s = splitChannels(rs, new Set(['a', 'c']));
  assert.deepEqual(s.push, ['a']);
  assert.deepEqual(s.email.map((r) => r.user_id), ['b', 'c']);
});
