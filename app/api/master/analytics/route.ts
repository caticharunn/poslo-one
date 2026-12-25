import type { SupabaseClient, User } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { masterAdminEmails, requireMasterAdmin } from '../../../../utils/masterAuth';
import { accessUntilMs, hasAutoRenewal, inFreePeriod } from '../../../../utils/billingAccess';
import { baseEmail, callReasons, weekly } from '../../../../utils/masterAnalytics';
import { DEMO_USER_IDS } from '../../../../utils/demoAccount';
import { HIDDEN_SLUGS } from '../../../../utils/catalogData';
import { statusKind } from '../../../../utils/reservationFlow';

const DAY = 86400000;
const PAGE = 1000;

// Svi redovi tabele, stranica po stranica (baza vraća najviše 1000 odjednom). Greška prekida: bolje poruka nego pogrešan broj.
async function all<T>(admin: SupabaseClient, table: string, columns: string, order: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.from(table).select(columns).order(order).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...((data || []) as T[]));
    if ((data || []).length < PAGE) return rows;
  }
}

async function allUsers(admin: SupabaseClient): Promise<User[]> {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`računi: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < PAGE) return users;
  }
}

type Firm = {
  id: string; name: string | null; slug: string; category: string | null; city: string | null; phone: string | null; status: string | null; created_at: string;
  plan: string | null; plan_until: string | null; billing_status: string | null; billing_provider: string | null;
};
type Reservation = { business_id: string | null; status: string | null; created_at: string };

// Master panel: brojke platforme i stanje svake firme. Samo čitanje i samo za administratora;
// podaci klijenata (imena, telefoni, e-mailovi) se ne vraćaju.
export async function GET(request: NextRequest) {
  const auth = await requireMasterAdmin(request);
  if ('response' in auth) return auth.response;
  const { admin } = auth;
  try {
    const [allFirms, reservations, inquiries, services, reviews, profiles, employees, tokens, users] = await Promise.all([
      all<Firm>(admin, 'businesses', 'id, name, slug, category, city, phone, status, created_at, plan, plan_until, billing_status, billing_provider', 'id'),
      all<Reservation>(admin, 'reservations', 'id, business_id, status, created_at', 'id'),
      all<{ business_id: string; created_at: string }>(admin, 'business_inquiries', 'id, business_id, created_at', 'id'),
      all<{ business_id: string | null }>(admin, 'services', 'id, business_id', 'id'),
      all<{ business_id: string; rating: number; status: string | null }>(admin, 'business_reviews', 'id, business_id, rating, status', 'id'),
      all<{ id: string; business_id: string | null }>(admin, 'profiles', 'id, business_id', 'id'),
      all<{ user_id: string | null }>(admin, 'employees', 'id, user_id', 'id'),
      all<{ token: string; user_id: string }>(admin, 'native_push_tokens', 'token, user_id', 'token'),
      allUsers(admin),
    ]);

    const now = Date.now();
    const since30 = now - 30 * DAY;
    const since60 = now - 60 * DAY;
    const at = (row: { created_at: string }) => Date.parse(row.created_at);
    const firms = allFirms.filter((f) => f.status === 'active' && !HIDDEN_SLUGS.has(f.slug));
    const ids = new Set(firms.map((f) => f.id));
    const res = reservations.filter((r) => r.business_id && ids.has(r.business_id));
    const inq = inquiries.filter((i) => ids.has(i.business_id));
    const byUser = new Map(users.map((u) => [u.id, u]));
    const withApp = new Set(tokens.filter((t) => t.token.startsWith('ExponentPushToken')).map((t) => t.user_id));

    const rows = firms.map((f) => {
      const mine = res.filter((r) => r.business_id === f.id);
      const month = mine.filter((r) => at(r) >= since30);
      const asked = inq.filter((i) => i.business_id === f.id);
      const asked30 = asked.filter((i) => at(i) >= since30).length;
      const rated = reviews.filter((r) => r.business_id === f.id && r.status !== 'hidden');
      const owners = profiles.filter((p) => p.business_id === f.id).map((p) => p.id);
      // Supabase osvježi updated_at računa pri svakoj obnovi prijave, pa pokazuje zadnji ulazak u panel ili aplikaciju.
      const seen = owners.flatMap((id) => [byUser.get(id)?.updated_at, byUser.get(id)?.last_sign_in_at]).map((v) => (v ? Date.parse(v) : NaN)).filter(Number.isFinite);
      const lastSeen = seen.length ? Math.max(...seen) : null;
      const access = hasAutoRenewal(f) ? Infinity : accessUntilMs(f);
      const until = Number.isFinite(access) ? access : null;
      const own = f.billing_provider === 'free';
      const app = owners.some((id) => withApp.has(id));
      const serviceCount = services.filter((s) => s.business_id === f.id).length;
      return {
        id: f.id, name: f.name || 'Bez naziva', slug: f.slug, city: f.city, phone: f.phone, own, app,
        createdAt: f.created_at,
        services: serviceCount,
        bookings: mine.length,
        bookings30: month.length,
        cancelled: mine.filter((r) => statusKind(r.status) === 'cancelled').length,
        completed: mine.filter((r) => statusKind(r.status) === 'completed').length,
        inquiries: asked.length,
        inquiries30: asked30,
        rating: rated.length ? Math.round((rated.reduce((s, r) => s + r.rating, 0) / rated.length) * 10) / 10 : null,
        reviews: rated.length,
        lastSeen: lastSeen === null ? null : new Date(lastSeen).toISOString(),
        until: until === null ? null : new Date(until).toISOString(),
        free: inFreePeriod(f),
        reasons: callReasons({ own, createdAt: at(f), services: serviceCount, recent: month.length + asked30, lastSeen, app, until }, now),
      };
    });
    rows.sort((a, b) => b.bookings30 + b.inquiries30 - (a.bookings30 + a.inquiries30) || b.bookings + b.inquiries - (a.bookings + a.inquiries) || a.name.localeCompare(b.name, 'bs'));

    // Klijenti: svi računi osim vlasnika, uposlenika, administratora (i njegovih probnih računa) i demo naloga.
    const admins = new Set(masterAdminEmails().map(baseEmail));
    const staff = new Set([...profiles.filter((p) => p.business_id).map((p) => p.id), ...employees.map((e) => e.user_id), ...DEMO_USER_IDS]);
    const clients = users.filter((u) => !staff.has(u.id) && !admins.has(baseEmail(u.email))).map(at);

    const res30 = res.filter((r) => at(r) >= since30);
    return NextResponse.json(
      {
        totals: {
          firms: rows.length,
          paying: rows.filter((r) => !r.own).length,
          newFirms30: rows.filter((r) => Date.parse(r.createdAt) >= since30).length,
          clients: clients.length,
          clients30: clients.filter((t) => t >= since30).length,
          bookings: res.length,
          bookings30: res30.length,
          bookingsPrev30: res.filter((r) => at(r) >= since60 && at(r) < since30).length,
          cancelled30: res30.filter((r) => statusKind(r.status) === 'cancelled').length,
          inquiries: inq.length,
          inquiries30: inq.filter((i) => at(i) >= since30).length,
        },
        bookingsByWeek: weekly(res.map(at), now),
        clientsByWeek: weekly(clients, now),
        firms: rows,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    console.error('Analitika nije učitana:', (e as Error).message);
    return NextResponse.json({ error: 'Analitiku trenutno nije moguće učitati. Pokušajte ponovo.' }, { status: 500 });
  }
}
