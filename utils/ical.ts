// iCal (Booking.com, Airbnb, VRBO, Google kalendar) za smještaj: čitanje tuđeg kalendara i pravljenje našeg.
// Čista logika bez importa, testabilna s `node --test`.

export type IcalEvent = { uid: string; checkIn: string; checkOut: string; summary: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// RFC 5545: red koji počinje razmakom ili tabom nastavak je prethodnog reda.
function unfold(text: string) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function unescape(value: string) {
  return value.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
}

// "20261220", "20261220T140000Z" ili "20261220T140000" -> "2026-12-20" (dan, bez vremena).
function toDay(value: string) {
  const m = value.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

const dayMs = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const plusDays = (d: string, n: number) => new Date(dayMs(d) + n * 86400000).toISOString().slice(0, 10);

export function parseIcal(text: string, maxEvents = 500): IcalEvent[] {
  const out: IcalEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') {
      if (cur) {
        const checkIn = toDay(cur.DTSTART || '');
        let checkOut = toDay(cur.DTEND || '');
        if (DATE_RE.test(checkIn) && (!DATE_RE.test(checkOut) || checkOut <= checkIn)) checkOut = plusDays(checkIn, 1);
        const status = (cur.STATUS || '').toUpperCase();
        if (DATE_RE.test(checkIn) && status !== 'CANCELLED') {
          out.push({ uid: (cur.UID || `${checkIn}_${checkOut}`).slice(0, 300), checkIn, checkOut, summary: unescape(cur.SUMMARY || '').slice(0, 120) });
        }
      }
      cur = null;
      if (out.length >= maxEvents) break;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx < 1) continue;
    const name = line.slice(0, idx).split(';')[0].toUpperCase();
    if (['DTSTART', 'DTEND', 'UID', 'SUMMARY', 'STATUS'].includes(name)) cur[name] = line.slice(idx + 1);
  }
  return out;
}

// Samo sigurne vanjske https adrese (bez lokalnih i IP adresa), da server ne čita interne mreže.
export function cleanFeedUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (s.startsWith('webcal://')) s = 'https://' + s.slice(9);
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || /(^|\.)(localhost|local|internal|lan)$/.test(host)) return null;
  if (s.length > 1000) return null;
  return u.toString();
}

export function platformOf(url: string) {
  const host = (() => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } })();
  if (host.includes('booking.com')) return 'booking';
  if (host.includes('airbnb')) return 'airbnb';
  if (host.includes('vrbo') || host.includes('homeaway')) return 'vrbo';
  if (host.includes('google')) return 'google';
  return 'drugo';
}

export const PLATFORM_LABEL: Record<string, string> = { booking: 'Booking.com', airbnb: 'Airbnb', vrbo: 'Vrbo', google: 'Google kalendar', drugo: 'Drugi kalendar' };

const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const compact = (d: string) => d.replace(/-/g, '');

// Naš kalendar za jednu jedinicu: samo zauzeti dani, bez imena i telefona gostiju.
export function buildIcal(unitName: string, stays: { id: string; checkIn: string; checkOut: string }[], stamp = new Date()) {
  const dt = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//POSLO ONE//Kalendar//BS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`POSLO ONE - ${unitName}`)}`,
  ];
  for (const s of stays) {
    if (!DATE_RE.test(s.checkIn) || !DATE_RE.test(s.checkOut) || s.checkOut <= s.checkIn) continue;
    lines.push('BEGIN:VEVENT', `UID:${s.id}@poslo.one`, `DTSTAMP:${dt}`, `DTSTART;VALUE=DATE:${compact(s.checkIn)}`, `DTEND;VALUE=DATE:${compact(s.checkOut)}`, 'SUMMARY:Zauzeto (POSLO ONE)', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
