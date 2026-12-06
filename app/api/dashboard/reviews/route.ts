import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';
import { cleanText, summarize } from '../../../../utils/reviews';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Recenzije vlasnikove firme: pregled, javni odgovor i prijava neprimjerene recenzije administratoru.
export async function GET(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const { admin, businessId } = owner.context;
  const { data, error } = await admin
    .from('business_reviews')
    .select('id, author_name, rating, comment, owner_reply, replied_at, status, report_reason, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) return NextResponse.json({ error: 'Recenzije nije moguće učitati.', reviews: [] }, { status: 500 });
  const visible = (data || []).filter((r) => r.status !== 'hidden');
  return NextResponse.json({ reviews: data || [], ...summarize(visible.map((r) => Number(r.rating))) });
}

export async function PATCH(request: NextRequest) {
  const owner = await getOwnerContext(request);
  if (owner.response) return owner.response;
  const { admin, businessId } = owner.context;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === 'string' ? body.id : '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (body?.action === 'reply') {
    const reply = cleanText(body.reply, 1000);
    update.owner_reply = reply;
    update.replied_at = reply ? new Date().toISOString() : null;
  } else if (body?.action === 'report') {
    const reason = cleanText(body.reason, 500);
    if (!reason) return NextResponse.json({ error: 'Napišite zašto prijavljujete recenziju.' }, { status: 400 });
    update.status = 'reported';
    update.report_reason = reason;
  } else {
    return NextResponse.json({ error: 'Neispravan zahtjev.' }, { status: 400 });
  }

  const { data, error } = await admin
    .from('business_reviews')
    .update(update)
    .eq('id', id)
    .eq('business_id', businessId)
    .neq('status', 'hidden')
    .select('id')
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Promjena nije sačuvana.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Recenzija nije pronađena.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
