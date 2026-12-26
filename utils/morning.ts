import type { SupabaseClient } from '@supabase/supabase-js';
import { sendNativeToUsers, type NativePayload } from './fcm';
import { loadCrews } from './peopleData';
import { OWNER, isOpenOn, personOf, rulesFor, wallKey, wallNow, type DayRules } from './people';
import { firstNameOf, statusKind } from './reservationFlow';
import { hoursFor } from './schedule';
import { isStayCategory } from './stay';

// Jutarnji pregled: 30 minuta prije početka radnog vremena te osobe za taj dan (vlasnik i svaki uposlenik
// imaju svoje sate), samo kad tog dana ima termine. Najviše jednom dnevno po osobi.
export const MORNING_BEFORE_MIN = 30;
export type MorningRow = { id?: unknown; business_id?: unknown; employee_id?: unknown; customer_name?: unknown; service_name?: unknown; reservation_date?: unknown; status?: unknown };

const time = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const counted = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'termin' : 'termina'}`;

// Minute od ponoći kad pregled ide i kad mu ističe smisao (početak rada). Ako je prvi termin prije početka
// radnog vremena, ili osoba taj dan inače ne radi, gleda se prvi termin.
export function morningWindow(rules: DayRules, date: string, firstMin: number): { from: number; to: number } {
  const open = isOpenOn(rules, date) ? hoursFor(date, rules, rules.schedule).from : Infinity;
  const to = Math.min(open, firstMin);
  return { from: Math.max(0, to - MORNING_BEFORE_MIN), to };
}

export function morningMessage(rows: { min: number; row: MorningRow }[], url: string): NativePayload {
  const list = [...rows].sort((a, b) => a.min - b.min);
  const { min, row } = list[0];
  const who = [firstNameOf(row.customer_name), String(row.service_name || '').slice(0, 60)].filter(Boolean).join(', ');
  const last = list[list.length - 1];
  return {
    title: `Danas imate ${counted(list.length)}`,
    body: list.length === 1 ? `U ${time(min)}: ${who}.` : `Prvi u ${time(min)}: ${who}. Zadnji u ${time(last.min)}.`,
    url,
  };
}

type Push = (admin: SupabaseClient, userIds: string[], payload: NativePayload) => Promise<{ sent: number; failed: number }>;

export async function processMorning(admin: SupabaseClient, now = Date.now(), push: Push = sendNativeToUsers as Push): Promise<{ morningSent: number }> {
  const { date, key } = wallNow(now);
  const midnight = wallKey(`${date}T00:00`) as number;
  const nowMin = key - midnight;
  const rows: MorningRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.from('reservations')
      .select('id, business_id, employee_id, customer_name, service_name, reservation_date, status')
      .gte('reservation_date', `${date}T00:00`).lte('reservation_date', `${date}T23:59:59`)
      .order('id', { ascending: true }).range(offset, offset + 999);
    if (error) throw error;
    rows.push(...((data || []) as MorningRow[]));
    if (!data || data.length < 1000) break;
  }
  // 'Zauzeto' je zaključano vrijeme iz brzog unosa, nije klijent.
  const booked = rows.filter((r) => ['confirmed', 'rescheduling'].includes(statusKind(r.status)) && r.service_name !== 'Zauzeto' && r.business_id);
  if (!booked.length) return { morningSent: 0 };

  const ids = [...new Set(booked.map((r) => String(r.business_id)))];
  const { data: live, error: liveError } = await admin.from('businesses').select('id').in('id', ids).eq('status', 'active');
  if (liveError) throw liveError;
  const crews = await loadCrews(admin, (live || []).map((b) => String(b.id)));

  let morningSent = 0;
  for (const [businessId, crew] of crews) {
    if (isStayCategory(crew.category)) continue; // smještaj radi po noćenjima
    const groups = new Map<string, { min: number; row: MorningRow }[]>();
    for (const row of booked) {
      if (String(row.business_id) !== businessId) continue;
      const at = wallKey(row.reservation_date);
      if (at === null) continue;
      const person = crew.perPerson ? personOf(row) : OWNER;
      groups.set(person, [...(groups.get(person) || []), { min: at - midnight, row }]);
    }
    for (const [person, list] of groups) {
      const calendar = !crew.perPerson ? null : person === OWNER ? crew.ownerCalendar : crew.staff.find((s) => s.id === person)?.calendar;
      const win = morningWindow(rulesFor(crew.firm, calendar), date, Math.min(...list.map((x) => x.min)));
      if (nowMin < win.from || nowMin >= win.to) continue;
      try {
        const owners = ((await admin.from('profiles').select('id').eq('business_id', businessId)).data || []).map((p) => String(p.id));
        let users = owners;
        if (person !== OWNER) {
          const { data: staff } = await admin.from('employees').select('user_id').eq('id', person).eq('business_id', businessId).eq('active', true).maybeSingle();
          users = staff?.user_id ? [String(staff.user_id)] : [];
        }
        if (!users.length) continue;
        // Zauzmi do ponoći: ista osoba danas ne može dobiti pregled dvaput, ni kad dva planera stignu zajedno.
        const job = `jutro:${person === OWNER ? `firma:${businessId}` : `uposlenik:${person}`}`;
        const lock = await admin.rpc('poslo_cron_try_lock', { p_job: job, p_lease_seconds: (1440 - nowMin) * 60 });
        if (lock.error || lock.data !== true) continue;
        const r = await push(admin, users, morningMessage(list, person === OWNER ? 'https://poslo.one/dashboard/reservations' : 'https://poslo.one/uposlenik')).catch(() => ({ sent: 0, failed: 1 }));
        if (r.sent) morningSent += 1;
        // Slanje nije uspjelo: otključaj, sljedeća minuta pokušava ponovo (najkasnije do početka rada).
        else if (r.failed) await admin.rpc('poslo_cron_unlock', { p_job: job, p_ok: false, p_error: 'Jutarnji pregled nije poslan.' });
      } catch (error) {
        console.error('Jutarnji pregled nije poslan:', error);
      }
    }
  }
  return { morningSent };
}
