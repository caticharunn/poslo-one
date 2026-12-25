// Slanje obavijesti za listu čekanja i last minute ponude. Greške se samo zapisuju:
// otkazivanje ili rezervacija nikad ne padne zbog obavijesti.
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendNativeToUsers } from './fcm';
import { categoryOf } from './catalog';
import { isStayCategory } from './stay';
import { sarajevoToday } from './reservationFlow';
import { loadCrew } from './peopleData';
import { OWNER, personFree, rulesFor } from './people';
import {
  WAITLIST_COOLDOWN_MIN, freedDays, lastMinuteMessage, matchWaitlist, serviceMatches, slotStillFree, waitlistMessage,
  type FreedSlot, type WaitlistEntry,
} from './waitlistRules';

const FROM = 'POSLO ONE <info@poslo.one>';
const DAY = 86400000;
const shift = (d: string, days: number) => new Date(Date.parse(d + 'T12:00:00Z') + days * DAY).toISOString().slice(0, 10);
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

type Biz = { id: string; name: string; slug: string; category: string | null; status: string | null; owner_email?: string | null };

async function loadBusiness(admin: SupabaseClient, businessId: string): Promise<Biz | null> {
  const { data } = await admin.from('businesses').select('id, name, slug, category, status, owner_email').eq('id', businessId).maybeSingle();
  return data && data.status === 'active' ? (data as Biz) : null;
}

async function usersWithToken(admin: SupabaseClient, ids: string[]) {
  const set = new Set<string>();
  if (!ids.length) return set;
  const { data } = await admin.from('native_push_tokens').select('user_id').in('user_id', ids);
  for (const r of (data || []) as { user_id: string }[]) set.add(r.user_id);
  return set;
}

// Bez aplikacijskih obavijesti (nema tokena): kratak e-mail, bez linkova (samo naziv aplikacije).
async function emailFallback(to: string[], biz: Biz, subject: string, text: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to.length) return 0;
  try {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);
    let sent = 0;
    for (const email of to) {
      const html = '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;color:#1f2937;"><tr><td style="padding:20px 0;">'
        + `<h2 style="margin:0 0 10px 0;font-size:20px;">${esc(subject)}</h2>`
        + `<p style="font-size:14px;margin:0 0 16px 0;">${esc(text)}</p>`
        + `<p style="font-size:14px;margin:0 0 16px 0;">Otvorite aplikaciju POSLO ONE i zakažite kod firme ${esc(biz.name)}.</p>`
        + '<p style="font-size:12px;color:#6b7280;margin:0;">Ovu poruku dobijate jer ste na listi čekanja. Upis možete ukloniti na stranici firme u aplikaciji.</p>'
        + '</td></tr></table>';
      const r = await resend.emails.send({ from: FROM, to: email, ...(biz.owner_email ? { replyTo: biz.owner_email } : {}), subject, html });
      if (!r.error) sent++;
    }
    return sent;
  } catch (e) {
    console.error('waitlist: e-mail nije poslan', e);
    return 0;
  }
}

/** Termin je oslobođen (otkazan, odbijen, pomjeren ili istekao): javi onima na listi čekanja. */
export async function notifyWaitlist(admin: SupabaseClient, businessId: unknown, slot: FreedSlot, now = Date.now()): Promise<number> {
  try {
    if (typeof businessId !== 'string' || !businessId) return 0;
    const biz = await loadBusiness(admin, businessId);
    if (!biz) return 0;
    const stay = isStayCategory(categoryOf(biz.category));
    const days = freedDays(slot, stay);
    if (!days) return 0;
    const today = sarajevoToday(now);
    const { data: rows, error } = await admin
      .from('waitlist_entries')
      .select('id, user_id, email, service_name, date_from, date_to, last_notified_at')
      .eq('business_id', businessId)
      .gte('date_to', today < days.first ? days.first : today)
      .lte('date_from', days.last);
    if (error || !rows?.length) return 0;
    const matched = matchWaitlist(rows as WaitlistEntry[], slot, now, stay);
    if (!matched.length) return 0;

    // Osoba (ili firma) je u to vrijeme na odmoru ili ne radi: termin nije stvarno slobodan, pa se nikome ne javlja.
    const crew = stay ? null : await loadCrew(admin, businessId);
    if (crew) {
      const emp = slot.employee_id ? String(slot.employee_id) : '';
      const person = emp ? crew.staff.find((p) => p.id === emp) : crew.people.find((p) => p.id === OWNER);
      if (crew.perPerson && (!person || !crew.people.some((p) => p.id === person.id))) return 0;
      const raw = String(slot.reservation_date || '');
      if (!personFree(rulesFor(crew.firm, crew.perPerson ? person?.calendar : null), [], raw.slice(0, 10), raw.slice(11, 16), Number(slot.duration_minutes) || 60)) return 0;
    }

    // Termin mora i dalje biti slobodan (npr. vlasnik ga je odmah dao drugome).
    const { data: others } = await admin
      .from('reservations')
      .select('id, reservation_date, duration_minutes, status, created_at, service_name, employee_id')
      .eq('business_id', businessId)
      .gte('reservation_date', shift(days.first, -62))
      .lte('reservation_date', days.last + 'T23:59:59');
    if (!slotStillFree(slot, (others || []) as never[], stay, now, !!crew?.perPerson)) return 0;

    // Atomarno označi ko je obaviješten (dva istovremena otkazivanja ne šalju istu obavijest dvaput).
    const cutoff = new Date(now - WAITLIST_COOLDOWN_MIN * 60000).toISOString();
    const { data: claimed } = await admin
      .from('waitlist_entries')
      .update({ last_notified_at: new Date(now).toISOString() })
      .in('id', matched.map((m) => m.id))
      .or(`last_notified_at.is.null,last_notified_at.lt.${cutoff}`)
      .select('id, user_id, email');
    const got = (claimed || []) as { id: string; user_id: string; email: string | null }[];
    if (!got.length) return 0;

    const msg = waitlistMessage(biz.name, slot, stay);
    const ids = Array.from(new Set(got.map((g) => g.user_id)));
    const withToken = await usersWithToken(admin, ids);
    const pushIds = ids.filter((id) => withToken.has(id));
    if (pushIds.length) await sendNativeToUsers(admin, pushIds, { ...msg, url: `https://poslo.one/katalog/${biz.slug}` });
    const mails = Array.from(new Set(got.filter((g) => !withToken.has(g.user_id) && g.email && g.email.includes('@')).map((g) => String(g.email))));
    await emailFallback(mails, biz, msg.title, msg.body);
    return ids.length;
  } catch (e) {
    console.error('waitlist: obavijest nije poslana', e);
    return 0;
  }
}

/**
 * Nova last minute ponuda: obavijest pratiocima firme (uključene obavijesti) i onima na listi čekanja za danas.
 * Najviše jednom dnevno po firmi, da pratioci ne dobiju više poruka.
 */
export async function notifyLastMinute(admin: SupabaseClient, offerId: string, now = Date.now()): Promise<{ sent: number; already: boolean }> {
  try {
    const { data: offer } = await admin.from('last_minute_offers').select('id, business_id, service_name, offer_date, times, discount_pct, notified_at').eq('id', offerId).maybeSingle();
    if (!offer) return { sent: 0, already: false };
    const { data: earlier } = await admin
      .from('last_minute_offers').select('id').eq('business_id', offer.business_id).eq('offer_date', offer.offer_date).not('notified_at', 'is', null).neq('id', offer.id).limit(1);
    if (offer.notified_at || (earlier && earlier.length)) return { sent: 0, already: true };
    const { data: claim } = await admin.from('last_minute_offers').update({ notified_at: new Date(now).toISOString() }).eq('id', offer.id).is('notified_at', null).select('id').maybeSingle();
    if (!claim) return { sent: 0, already: true };
    const biz = await loadBusiness(admin, String(offer.business_id));
    if (!biz) return { sent: 0, already: false };

    const ids = new Set<string>();
    const { data: followers } = await admin.from('business_followers').select('user_id').eq('business_id', biz.id).eq('push_enabled', true);
    for (const f of (followers || []) as { user_id: string }[]) ids.add(f.user_id);
    const { data: waiting } = await admin.from('waitlist_entries').select('user_id, service_name')
      .eq('business_id', biz.id).lte('date_from', offer.offer_date).gte('date_to', offer.offer_date);
    for (const w of (waiting || []) as { user_id: string; service_name: string | null }[]) if (serviceMatches(w.service_name, offer.service_name)) ids.add(w.user_id);
    // Vlasnik i uposlenici firme ne dobijaju svoju ponudu.
    const { data: staff } = await admin.from('profiles').select('id').eq('business_id', biz.id);
    for (const s of (staff || []) as { id: string }[]) ids.delete(s.id);
    if (!ids.size) return { sent: 0, already: false };
    const r = await sendNativeToUsers(admin, Array.from(ids), { ...lastMinuteMessage(biz.name, offer as never), url: `https://poslo.one/katalog/${biz.slug}` });
    return { sent: r.sent, already: false };
  } catch (e) {
    console.error('last minute: obavijest nije poslana', e);
    return { sent: 0, already: false };
  }
}
