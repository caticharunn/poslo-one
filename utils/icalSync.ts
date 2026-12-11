import type { SupabaseClient } from '@supabase/supabase-js';
import { randomBytes } from 'crypto';
import { cleanFeedUrl, parseIcal, PLATFORM_LABEL } from './ical';
import { STATUS_LABEL } from './reservationFlow';
import { CHECK_OUT_TIME, checkInTime } from './stay';

// Uvoz zauzetosti s Booking/Airbnb kalendara u POSLO ONE (kao potvrđene rezervacije bez gosta)
// i izvoz našeg kalendara po jedinici. Zaštita termina u bazi i dalje sprečava preklapanja.

const MAX_NIGHTS = 366;
const MAX_BYTES = 2_000_000;
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://poslo.one').replace(/\/$/, '');

const dayMs = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
export const todayKey = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10); // BiH (UTC+1) je dovoljno tačno za dane

// Ista pravila kao planStay (prijava u vrijeme firme, odjava 10:00), ali bez granice od 60 noći,
// jer vlasnici na Airbnbu znaju zatvoriti i cijele mjesece.
export function stayWindow(checkIn: string, checkOut: string, workStart: unknown) {
  const nights = Math.round((dayMs(checkOut) - dayMs(checkIn)) / 86400000);
  if (nights < 1 || nights > MAX_NIGHTS) return null;
  const inTime = checkInTime(workStart);
  const [ih, im] = inTime.split(':').map(Number);
  const [oh, om] = CHECK_OUT_TIME.split(':').map(Number);
  return { reservationDate: `${checkIn}T${inTime}:00`, durationMinutes: nights * 1440 - (ih * 60 + im) + (oh * 60 + om) };
}

async function fetchFeed(url: string): Promise<string> {
  let current = url;
  for (let hop = 0; hop < 4; hop += 1) {
    const res = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'POSLO ONE kalendar (poslo.one)' } });
    if (res.status >= 300 && res.status < 400) {
      const next = cleanFeedUrl(new URL(res.headers.get('location') || '', current).toString());
      if (!next) throw new Error('Kalendar preusmjerava na nedozvoljenu adresu.');
      current = next;
      continue;
    }
    if (!res.ok) throw new Error(`Kalendar nije dostupan (HTTP ${res.status}).`);
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('Kalendar je prevelik.');
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Na tom linku nije iCal kalendar.');
    return text;
  }
  throw new Error('Previše preusmjeravanja.');
}

type Feed = { id: string; business_id: string; service_id: string; platform: string; url: string };

export async function syncFeed(admin: SupabaseClient, feed: Feed) {
  const result = { added: 0, updated: 0, removed: 0, conflicts: [] as string[] };
  try {
    const [unit, biz] = await Promise.all([
      admin.from('services').select('name').eq('id', feed.service_id).maybeSingle(),
      admin.from('businesses').select('work_start').eq('id', feed.business_id).maybeSingle(),
    ]);
    if (!unit.data) throw new Error('Jedinica više ne postoji.');
    const unitName = String(unit.data.name);
    const today = todayKey();
    const events = parseIcal(await fetchFeed(feed.url)).filter((e) => e.checkOut > today);
    const known = await admin.from('stay_ical_events').select('uid, reservation_id, check_in, check_out').eq('feed_id', feed.id);
    if (known.error) throw new Error('Baza nije dostupna.');
    const byUid = new Map((known.data || []).map((r) => [String(r.uid), r]));
    const seen = new Set<string>();
    const label = PLATFORM_LABEL[feed.platform] || PLATFORM_LABEL.drugo;

    for (const ev of events) {
      seen.add(ev.uid);
      const win = stayWindow(ev.checkIn, ev.checkOut, biz.data?.work_start);
      if (!win) continue;
      const prev = byUid.get(ev.uid);
      if (prev && prev.check_in === ev.checkIn && prev.check_out === ev.checkOut) continue;
      if (prev?.reservation_id) {
        const up = await admin.from('reservations').update({ reservation_date: win.reservationDate, duration_minutes: win.durationMinutes })
          .eq('id', prev.reservation_id).eq('business_id', feed.business_id);
        if (up.error) { result.conflicts.push(`${ev.checkIn} – ${ev.checkOut}`); continue; }
        await admin.from('stay_ical_events').update({ check_in: ev.checkIn, check_out: ev.checkOut }).eq('feed_id', feed.id).eq('uid', ev.uid);
        result.updated += 1;
        continue;
      }
      if (prev) continue; // vlasnik je obrisao uvezenu rezervaciju: ne vraćamo je
      const ins = await admin.from('reservations').insert({
        business_id: feed.business_id, user_id: null, customer_name: label, customer_phone: null,
        service_name: unitName, reservation_date: win.reservationDate, duration_minutes: win.durationMinutes,
        status: STATUS_LABEL.confirmed, price: null,
      }).select('id').single();
      if (ins.error) { result.conflicts.push(`${ev.checkIn} – ${ev.checkOut}`); continue; }
      await admin.from('stay_ical_events').insert({ feed_id: feed.id, uid: ev.uid, reservation_id: ins.data.id, check_in: ev.checkIn, check_out: ev.checkOut });
      result.added += 1;
    }

    // Otkazano na Bookingu/Airbnbu: oslobodi termin (samo buduće, prošle ostaju u historiji).
    for (const [uid, row] of byUid) {
      if (seen.has(uid) || String(row.check_out) <= today) continue;
      if (row.reservation_id) await admin.from('reservations').update({ status: STATUS_LABEL.cancelled }).eq('id', row.reservation_id).eq('business_id', feed.business_id);
      await admin.from('stay_ical_events').delete().eq('feed_id', feed.id).eq('uid', uid);
      result.removed += 1;
    }

    const err = result.conflicts.length ? `Preklapanje s postojećom rezervacijom: ${result.conflicts.slice(0, 3).join(', ')}` : null;
    await admin.from('stay_ical_feeds').update({ last_synced_at: new Date().toISOString(), last_error: err }).eq('id', feed.id);
    return { ok: true as const, ...result };
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 200) : 'Kalendar nije moguće pročitati.';
    await admin.from('stay_ical_feeds').update({ last_synced_at: new Date().toISOString(), last_error: msg }).eq('id', feed.id);
    return { ok: false as const, error: msg, ...result };
  }
}

// Kad vlasnik ukloni link: buduće uvezene rezervacije tog kalendara se oslobađaju.
export async function releaseFeed(admin: SupabaseClient, feedId: string, businessId: string) {
  const today = todayKey();
  const rows = await admin.from('stay_ical_events').select('reservation_id, check_out').eq('feed_id', feedId);
  const ids = (rows.data || []).filter((r) => r.reservation_id && String(r.check_out) > today).map((r) => String(r.reservation_id));
  if (ids.length) await admin.from('reservations').update({ status: STATUS_LABEL.cancelled }).in('id', ids).eq('business_id', businessId);
}

export async function exportUrl(admin: SupabaseClient, businessId: string, serviceId: string) {
  const found = await admin.from('stay_ical_exports').select('token').eq('service_id', serviceId).maybeSingle();
  let token = found.data?.token as string | undefined;
  if (!token) {
    token = randomBytes(18).toString('base64url');
    const ins = await admin.from('stay_ical_exports').insert({ service_id: serviceId, business_id: businessId, token });
    if (ins.error) {
      const again = await admin.from('stay_ical_exports').select('token').eq('service_id', serviceId).maybeSingle();
      token = again.data?.token as string | undefined;
    }
  }
  return token ? `${SITE}/api/ical?t=${token}` : null;
}
