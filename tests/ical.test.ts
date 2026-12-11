import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcal, cleanFeedUrl, parseIcal, platformOf } from '../utils/ical.ts';

const BOOKING = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Booking.com//EN',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261220', 'DTEND;VALUE=DATE:20261223', 'UID:abc123@booking.com', 'SUMMARY:CLOSED - Not avail', ' able', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART:20270105T140000Z', 'UID:x2', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270201', 'DTEND;VALUE=DATE:20270203', 'UID:x3', 'STATUS:CANCELLED', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('čita Booking/Airbnb iCal: datumi, nastavljeni redovi, bez kraja, otkazani', () => {
  const ev = parseIcal(BOOKING);
  assert.equal(ev.length, 2);
  assert.deepEqual(ev[0], { uid: 'abc123@booking.com', checkIn: '2026-12-20', checkOut: '2026-12-23', summary: 'CLOSED - Not available' });
  assert.equal(ev[1].checkIn, '2027-01-05');
  assert.equal(ev[1].checkOut, '2027-01-06');
});

test('prihvata samo sigurne vanjske https linkove', () => {
  assert.equal(cleanFeedUrl('webcal://www.airbnb.com/calendar/ical/1.ics?s=x'), 'https://www.airbnb.com/calendar/ical/1.ics?s=x');
  assert.ok(cleanFeedUrl('https://ical.booking.com/v1/export?t=abc'));
  for (const bad of ['http://x.com/a.ics', 'https://localhost/a', 'https://127.0.0.1/a', 'https://10.0.0.1/a', 'https://a.internal/x', 'ftp://x.com', 'https://u:p@x.com/a', 'https://x.com:8080/a', 'nije link', 42]) {
    assert.equal(cleanFeedUrl(bad), null, String(bad));
  }
});

test('prepoznaje platformu', () => {
  assert.equal(platformOf('https://ical.booking.com/v1/export?t=1'), 'booking');
  assert.equal(platformOf('https://www.airbnb.ba/calendar/ical/1.ics'), 'airbnb');
  assert.equal(platformOf('https://example.com/c.ics'), 'drugo');
});

test('naš kalendar: samo zauzeti dani, bez gostiju, i čita se nazad', () => {
  const text = buildIcal('Apartman 1', [{ id: 'r1', checkIn: '2026-12-20', checkOut: '2026-12-23' }, { id: 'bad', checkIn: '2026-12-20', checkOut: '2026-12-20' }], new Date('2026-12-11T10:00:00Z'));
  assert.match(text, /DTSTART;VALUE=DATE:20261220/);
  assert.ok(!text.includes('bad@'));
  assert.deepEqual(parseIcal(text).map((e) => [e.checkIn, e.checkOut]), [['2026-12-20', '2026-12-23']]);
});
