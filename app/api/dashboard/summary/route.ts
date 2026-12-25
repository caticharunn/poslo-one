import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { statusKind } from '../../../../utils/reservationFlow';
import { categoryOf } from '../../../../utils/catalog';
import { jobsEnabled } from '../../../../utils/jobs';
import { STAY_SLUG } from '../../../../utils/panelMode';

// Kratki pregled za karticu "Tvoj biznis" na Početnoj aplikacije: današnji termini i novi upiti.
// Samo za vlasnike (ostali dobiju 401/403 pa se kartica ne prikazuje).
export async function GET(request: NextRequest) {
  // Kartica se pokazuje i kad firma čeka odobrenje ili joj je istekla pretplata (uz oznaku); suspendovanoj ne.
  const owner = await getOwnerContext(request, { allowInactive: true });
  if (owner.response) return owner.response;
  const { admin, businessId, blocked } = owner.context;
  if (blocked === 'suspended') return NextResponse.json({ error: 'Vaša firma je suspendovana.', code: 'suspended' }, { status: 403 });

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sarajevo' }).format(new Date());

  const [biz, res, inq, svc, mode] = await Promise.all([
    admin.from('businesses').select('name, logo_url, slug').eq('id', businessId).maybeSingle(),
    admin
      .from('reservations')
      .select('status, reservation_date')
      .eq('business_id', businessId)
      .gte('reservation_date', `${today}T00:00`)
      .lte('reservation_date', `${today}T23:59:59`)
      .limit(200),
    admin.from('business_inquiries').select('id', { count: 'exact', head: true }).eq('business_id', businessId).eq('status', 'new'),
    // Vrsta firme (kartica za firme na upit pokazuje upite umjesto termina); greška ovdje ne ruši karticu.
    admin.from('services').select('price_on_request').eq('business_id', businessId),
    admin.from('businesses').select('category, jobs_mode').eq('id', businessId).maybeSingle(),
  ]);
  const stay = categoryOf(mode.data?.category) === STAY_SLUG;
  const jobs = !stay && !mode.error && !svc.error && jobsEnabled(mode.data || {}, svc.data || [], categoryOf);

  const todayCount = (res.data || []).filter((r) => {
    const k = statusKind(r.status);
    return k !== 'cancelled' && k !== 'expired';
  }).length;

  return NextResponse.json(
    {
      name: biz.data?.name || '',
      logo: biz.data?.logo_url || null,
      slug: biz.data?.slug || '',
      today: todayCount,
      newInquiries: inq.count || 0,
      jobs,
      stay,
      state: blocked || 'active',
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
