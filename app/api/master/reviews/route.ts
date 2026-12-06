import { NextRequest, NextResponse } from 'next/server';
import { requireMasterAdmin } from '../../../../utils/masterAuth';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Master panel: sve recenzije (prijavljene prve); administrator sakrije ili vrati recenziju.
export async function GET(request: NextRequest) {
  const auth = await requireMasterAdmin(request);
  if ('response' in auth) return auth.response;
  const { data, error } = await auth.admin
    .from('business_reviews')
    .select('id, business_id, author_name, rating, comment, owner_reply, status, report_reason, created_at, businesses(name, slug)')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) return NextResponse.json({ error: 'Recenzije nije moguće učitati.', reviews: [] }, { status: 500 });
  const rank = (s: string) => (s === 'reported' ? 0 : 1);
  const reviews = (data || []).sort((a, b) => rank(a.status) - rank(b.status));
  return NextResponse.json({ reviews });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireMasterAdmin(request);
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || !UUID_RE.test(String(body.id)) || !['visible', 'hidden'].includes(body.status)) {
    return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  }
  const update: Record<string, unknown> = { status: body.status };
  if (body.status === 'visible') update.report_reason = null;
  const { data, error } = await auth.admin.from('business_reviews').update(update).eq('id', body.id).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: 'Promjena nije sačuvana.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Recenzija nije pronađena.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
