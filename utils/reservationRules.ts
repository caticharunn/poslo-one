import type { SupabaseClient } from '@supabase/supabase-js';

// Poslovna pravila rezervacija (čista logika, bez vanjskih importa, testabilna s `node --test`).
//
// Vrijeme termina se čuva kao tekst bez vremenske zone (npr. '2026-10-28T10:00'), a unosi ga klijent
// po lokalnom (bosanskom) vremenu. Server radi u UTC-u, pa se termin MORA tumačiti u zoni Europe/Sarajevo,
// inače pravila "2 sata" i "24 sata" odstupaju za 1-2 sata.

export const BUSINESS_TZ = 'Europe/Sarajevo';

// Dogovorena pravila (docs/PRODUCTION_RELEASE_PLAN.md):
export const CANCEL_MIN_NOTICE_MIN = 120; // klijent može otkazati najkasnije 2 sata prije termina
export const REMINDER_BEFORE_MIN = 24 * 60; // podsjetnik 24 sata prije termina
// Zahtjev koji vlasnik ne obradi ističe nakon 24 sata od kreiranja, a najkasnije kad termin počne.
export const PENDING_TTL_MIN = 24 * 60;

const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const HAS_ZONE_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

// Pomak zone (ms) u trenutku `utcMs`.
function zoneOffsetMs(utcMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

// Termin kao UTC milisekunde. Tekst bez zone = zidno vrijeme u Europe/Sarajevo; tekst sa zonom se poštuje.
export function reservationStartMs(value: unknown, timeZone: string = BUSINESS_TZ): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  if (HAS_ZONE_RE.test(text)) {
    const ms = new Date(text).getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const m = WALL_RE.exec(text);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const wallAsUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s || 0));
  if (!Number.isFinite(wallAsUtc)) return null;
  // Dvije iteracije pokrivaju prelazak na ljetno/zimsko vrijeme.
  let guess = wallAsUtc - zoneOffsetMs(wallAsUtc, timeZone);
  guess = wallAsUtc - zoneOffsetMs(guess, timeZone);
  return guess;
}

export type CancelDecision = { ok: true } | { ok: false; code: 'invalid-date' | 'already-started' | 'too-late'; message: string };

// Rok za otkazivanje firma bira sama (businesses.cancel_notice_hours); bez toga 2 sata.
export function cancelNoticeMinutes(hours: unknown): number {
  const h = Number(hours);
  return Number.isFinite(h) && h >= 0 && h <= 168 ? Math.round(h * 60) : CANCEL_MIN_NOTICE_MIN;
}
const hoursText = (min: number) => {
  const h = min / 60;
  if (h === 1) return '1 sat';
  if (h >= 2 && h <= 4) return `${h} sata`;
  return `${h} sati`;
};

// Klijent smije otkazati samo ako do početka ima najmanje noticeMin minuta (0 = do samog početka).
export function customerCancelDecision(reservationDate: unknown, nowMs: number, noticeMin: number = CANCEL_MIN_NOTICE_MIN): CancelDecision {
  const start = reservationStartMs(reservationDate);
  if (start === null) {
    return { ok: false, code: 'invalid-date', message: 'Termin nema ispravan datum, pa ga nije moguće otkazati. Kontaktirajte firmu.' };
  }
  if (start <= nowMs) {
    return { ok: false, code: 'already-started', message: 'Termin je već počeo ili je prošao i ne može se otkazati.' };
  }
  if (start - nowMs < noticeMin * 60000) {
    return {
      ok: false,
      code: 'too-late',
      message: `Termin se može otkazati najkasnije ${hoursText(noticeMin)} prije početka. Za hitne promjene kontaktirajte firmu direktno.`,
    };
  }
  return { ok: true };
}

export type LifecycleRow = {
  id: string;
  status?: unknown;
  reservation_date?: unknown;
  created_at?: unknown;
  reminder_sent_at?: unknown;
  customer_email?: unknown;
  duration_minutes?: unknown;
};

const kindOf = (status: unknown): 'pending' | 'confirmed' | 'other' => {
  const key = String(status ?? '')
    .toLowerCase()
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
  if (['potvrdjeno', 'confirmed'].includes(key)) return 'confirmed';
  if (['otkazano', 'cancelled', 'canceled', 'zavrseno', 'completed', 'finished', 'isteklo', 'expired', 'dogovor termina', 'rescheduling'].includes(key)) return 'other';
  return 'pending'; // prazan/nepoznat status je zahtjev (isto kao u reservationFlow)
};

// Zahtjevi (čekaju vlasnika) koji su istekli: 24 h od kreiranja ili početak termina, šta god bude prije.
export function selectExpired(rows: LifecycleRow[], nowMs: number): LifecycleRow[] {
  return rows.filter((row) => {
    if (kindOf(row.status) !== 'pending') return false;
    const created = typeof row.created_at === 'string' ? new Date(row.created_at).getTime() : NaN;
    const start = reservationStartMs(row.reservation_date);
    const ttlEnd = Number.isFinite(created) ? created + PENDING_TTL_MIN * 60000 : Infinity;
    const deadline = Math.min(ttlEnd, start ?? Infinity);
    return Number.isFinite(deadline) && deadline <= nowMs;
  });
}

// Termin koji stoji: potvrđen, ili ga je firma pomjerila ('Dogovor termina').
const isBooked = (status: unknown) => kindOf(status) === 'confirmed' || ['dogovor termina', 'rescheduling'].includes(norm(status));

// ---------- Podsjetnik prije isteka roka za otkazivanje ----------
// Rok bira firma. Podsjetnik ide sat prije roka, da klijent još stigne otkazati; ako bi to bilo noću (22-7), ide u 20:00 večer prije.
// NoticeOf: minute prije početka (0 = bilo kad), null = klijent ne može sam otkazati, undefined = nije poznato.
export type NoticeOf = (row: LifecycleRow) => number | null | undefined;
export const CANCEL_REMINDER_LEAD_MIN = 60;
const CANCEL_REMINDER_WINDOW_MIN = 45;

const pad = (n: number) => String(n).padStart(2, '0');
// UTC milisekunde -> 'YYYY-MM-DDTHH:MM' po vremenu firme.
export function wallText(ms: number, timeZone: string = BUSINESS_TZ): string {
  return new Date(ms + zoneOffsetMs(ms, timeZone)).toISOString().slice(0, 16);
}

export function cancelReminderAt(start: number, noticeMin: number | null | undefined): { sendAt: number; deadline: number } | null {
  if (!noticeMin || noticeMin < 0) return null; // bilo kad, ne može se otkazati ili nije poznato
  const deadline = start - noticeMin * 60000;
  let sendAt = deadline - CANCEL_REMINDER_LEAD_MIN * 60000;
  const hour = Number(wallText(sendAt).slice(11, 13));
  if (hour >= 22 || hour < 7) {
    const [y, m, d] = wallText(sendAt).slice(0, 10).split('-').map(Number);
    const eve = new Date(Date.UTC(y, m - 1, d - (hour < 7 ? 1 : 0)));
    sendAt = reservationStartMs(`${eve.getUTCFullYear()}-${pad(eve.getUTCMonth() + 1)}-${pad(eve.getUTCDate())}T20:00`) as number;
  }
  return { sendAt, deadline };
}

export function selectCancelReminders(rows: LifecycleRow[], nowMs: number, noticeOf: NoticeOf): LifecycleRow[] {
  return rows.filter((row) => {
    if (!isBooked(row.status)) return false;
    if (typeof (row as { user_id?: unknown }).user_id !== 'string') return false;
    const start = reservationStartMs(row.reservation_date);
    if (start === null) return false;
    const plan = cancelReminderAt(start, noticeOf(row));
    if (!plan) return false;
    if (nowMs < plan.sendAt || nowMs >= Math.min(plan.sendAt + CANCEL_REMINDER_WINDOW_MIN * 60000, plan.deadline - 10 * 60000)) return false;
    // Tek zakazano ili je podsjetnik (s istim rokom) stigao malo prije: ne šalji drugi.
    const created = typeof row.created_at === 'string' ? Date.parse(row.created_at) : NaN;
    if (created > plan.sendAt) return false;
    const reminded = typeof row.reminder_sent_at === 'string' ? Date.parse(row.reminder_sent_at) : NaN;
    return !(reminded >= plan.sendAt - 3 * 3600000);
  });
}

// Potvrđeni termini koji počinju u narednih 24 h, a podsjetnik još nije poslan (i imaju email klijenta).
// Kad je rok za otkazivanje oko 24 h, podsjetnik krene do 3 h ranije: tako stigne prije roka i jedna poruka je dovoljna.
export function selectReminders(rows: LifecycleRow[], nowMs: number, noticeOf?: NoticeOf): LifecycleRow[] {
  return rows.filter((row) => {
    if (!isBooked(row.status)) return false;
    if (row.reminder_sent_at) return false;
    const hasEmail = typeof row.customer_email === 'string' && row.customer_email.includes('@');
    const hasUser = typeof (row as { user_id?: unknown }).user_id === 'string';
    if (!hasEmail && !hasUser) return false;
    const start = reservationStartMs(row.reservation_date);
    if (start === null) return false;
    const plan = noticeOf ? cancelReminderAt(start, noticeOf(row)) : null;
    const early = plan ? start - plan.sendAt : 0;
    const lead = early > REMINDER_BEFORE_MIN * 60000 && early <= (REMINDER_BEFORE_MIN + 180) * 60000 ? early : REMINDER_BEFORE_MIN * 60000;
    const until = start - nowMs;
    return until > 0 && until <= lead;
  });
}

// Rečenica o otkazivanju u podsjetniku: uvijek tačan rok te firme.
export function cancelLine(reservationDate: unknown, noticeMin: number | null | undefined, nowMs: number, day: (wall: string) => string): string {
  if (noticeMin === undefined) return 'Ako ne možete doći, otkažite termin na vrijeme.';
  if (noticeMin === 0) return 'Ako ne možete doći, otkažite termin.';
  const start = reservationStartMs(reservationDate);
  const deadline = start === null || noticeMin === null ? null : start - noticeMin * 60000;
  if (deadline === null || deadline <= nowMs) return 'Ako ne možete doći, javite se firmi.';
  const wall = wallText(deadline);
  const word = dayWord(wall, nowMs);
  return `Ako ne možete doći, otkažite najkasnije ${word ? `${word} u ${wall.slice(11)}` : day(wall)}.`;
}

// Riječ za dan termina u odnosu na danas (po vremenu firme).
export function dayWord(value: unknown, nowMs: number, timeZone: string = BUSINESS_TZ): string {
  const date = typeof value === 'string' ? value.slice(0, 10) : '';
  const fmt = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  if (date === fmt(nowMs)) return 'danas';
  if (date === fmt(nowMs + 86400000)) return 'sutra';
  return '';
}

// Zakazani termini koji su počeli: sami prelaze u Završeno (vlasnik ne mora klikati).
// Smještaj (boravak 12 h i duže) prelazi tek kad boravak završi.
export const STAY_MIN = 12 * 60;
export function selectAutoComplete(rows: LifecycleRow[], nowMs: number): LifecycleRow[] {
  return rows.filter((row) => {
    if (!isBooked(row.status)) return false; // i termin koji je firma pomjerila
    const start = reservationStartMs(row.reservation_date);
    if (start === null) return false;
    const minutes = Number(row.duration_minutes);
    const at = Number.isFinite(minutes) && minutes >= STAY_MIN ? start + minutes * 60000 : start;
    return at <= nowMs;
  });
}

// ---------- Životni ciklus (istek i podsjetnici) ----------
type Row = LifecycleRow & { business_id?: string | null; service_name?: string | null; customer_name?: string | null };

export type ReminderSender = (row: Row, noticeMin?: number | null) => Promise<boolean>;
// true = stiglo, false = slanje nije uspjelo (pokušava se ponovo), null = klijent nema telefon s uključenim obavijestima.
export type SoonSender = (row: Row, noticeMin?: number | null) => Promise<boolean | null>;

export type LifecycleSummary = { scanned: number; expired: number; reminded: number; reminderFailed: number; completed: number; soon: number };

const TERMINAL = ['otkazano', 'cancelled', 'canceled', 'zavrseno', 'completed', 'finished', 'isteklo', 'expired'];
const norm = (v: unknown) => String(v ?? '').toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// Jedan prolaz: (1) zahtjevi koji su istekli dobijaju status 'Isteklo' (termin se oslobađa),
// (2) potvrđenim terminima u narednih 24 h šalje se podsjetnik tačno jednom.
// Sve izmjene su atomarne (uvjet na stari status / reminder_sent_at), pa istovremeni prolazi ne dupliraju posao.
export async function runReservationLifecycle(admin: SupabaseClient, nowMs: number, sendReminder: ReminderSender, sendSoon?: SoonSender, onFreed?: (row: Row) => Promise<unknown>, loadNotice?: (rows: Row[]) => Promise<NoticeOf>): Promise<LifecycleSummary> {
  const summary: LifecycleSummary = { scanned: 0, expired: 0, reminded: 0, reminderFailed: 0, completed: 0, soon: 0 };
  const rows: Row[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await admin
      .from('reservations')
      .select('id, business_id, user_id, status, reservation_date, created_at, reminder_sent_at, customer_email, customer_name, service_name, duration_minutes, employee_id, price')
      .order('created_at', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...((data || []) as Row[]));
    if (!data || data.length < pageSize) break;
  }
  const active = rows.filter((r) => !TERMINAL.includes(norm(r.status)));
  summary.scanned = active.length;

  for (const row of selectExpired(active, nowMs)) {
    let q = admin.from('reservations').update({ status: 'Isteklo' }).eq('id', row.id);
    q = row.status === null || row.status === undefined ? q.is('status', null) : q.eq('status', row.status as string);
    const { data, error } = await q.select('id').maybeSingle();
    if (error) throw error;
    if (data) {
      summary.expired += 1;
      // Istekao zahtjev oslobađa termin: lista čekanja (greška ne ruši ostatak prolaza).
      if (onFreed) await onFreed(row).catch(() => {});
    }
  }

  // Počeli termini -> Završeno (uslov na stari status, i datum, pa ručna izmjena ili pomjeranje u istom trenutku ne bude pregaženo).
  // Molba za recenziju ide posebno, tek kad termin završi (processReviewPrompts).
  for (const row of selectAutoComplete(active, nowMs)) {
    const { data, error } = await admin.from('reservations').update({ status: 'Završeno' }).eq('id', row.id).eq('status', row.status as string).eq('reservation_date', row.reservation_date as string).select('id').maybeSingle();
    if (error) throw error;
    if (data) summary.completed += 1;
  }

  const noticeOf: NoticeOf = loadNotice ? await loadNotice(active.filter((r) => isBooked(r.status))) : () => undefined;

  for (const row of selectReminders(active, nowMs, noticeOf)) {
    // Rezervacija se "zauzima" prije slanja: ko prvi upiše reminder_sent_at, taj šalje.
    const claimedAt = new Date(nowMs).toISOString();
    const { data: claimed, error: claimError } = await admin
      .from('reservations')
      .update({ reminder_sent_at: claimedAt })
      .eq('id', row.id)
      .eq('status', row.status as string)
      .is('reminder_sent_at', null)
      .select('id')
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) continue;
    let sent = false;
    try {
      sent = await sendReminder(row, noticeOf(row));
    } catch (e) {
      console.error('Podsjetnik nije poslan:', e);
    }
    if (sent) {
      summary.reminded += 1;
      row.reminder_sent_at = claimedAt; // da u istom prolazu ne ode i podsjetnik prije roka
    } else {
      summary.reminderFailed += 1;
      // Vrati oznaku da sljedeći prolaz pokuša ponovo.
      await admin.from('reservations').update({ reminder_sent_at: null }).eq('id', row.id);
    }
  }

  // Push prije isteka roka za otkazivanje. Status se provjerava i pri upisu: termin otkazan u međuvremenu ne dobija podsjetnik.
  if (sendSoon) {
    for (const row of selectCancelReminders(active, nowMs, noticeOf)) {
      const { data: claimed, error } = await admin.from('reservations')
        .update({ soon_reminder_sent_at: new Date(nowMs).toISOString() })
        .eq('id', row.id).eq('status', row.status as string).is('soon_reminder_sent_at', null).select('id').maybeSingle();
      if (error) break;
      if (!claimed) continue;
      try {
        const sent = await sendSoon(row, noticeOf(row));
        if (sent) summary.soon += 1;
        else if (sent === false) await admin.from('reservations').update({ soon_reminder_sent_at: null }).eq('id', row.id);
      } catch (e) {
        console.error('Podsjetnik prije roka za otkazivanje nije poslan:', e);
      }
    }
  }
  return summary;
}
