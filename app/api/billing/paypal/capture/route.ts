import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../../utils/ownerAuth';
import { paypalConfigured } from '../../../../../utils/paypal';
import { ORDER_ID_RE, settlePaypalOrder } from '../../../../../utils/paypalOnce';
import { sendPaymentReceipt } from '../../../../../utils/billingReminders';

// Povratak sa PayPala ili dugme "Provjeri uplatu": naplata i produženje paketa.
export async function POST(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const { admin, businessId } = result.context;
  if (!paypalConfigured()) return NextResponse.json({ error: 'Online plaćanje još nije uključeno.' }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
  if (orderId && !ORDER_ID_RE.test(orderId)) return NextResponse.json({ error: 'Neispravan broj uplate.' }, { status: 400 });

  // Uplata mora pripadati ovoj firmi; bez broja se uzima zadnja nezavršena.
  let query = admin
    .from('billing_payments')
    .select('order_id, business_id, plan, period, amount, currency, status, mode')
    .eq('business_id', businessId);
  query = orderId ? query.eq('order_id', orderId) : query.eq('status', 'pending').order('created_at', { ascending: false }).limit(1);
  const { data: rows } = await query;
  const payment = rows?.[0];
  if (!payment) return NextResponse.json({ error: orderId ? 'Uplata nije pronađena.' : 'Nema uplate na čekanju.' }, { status: 404 });

  try {
    const settled = await settlePaypalOrder(admin, payment);
    if (settled.state === 'paid') {
      if (settled.applied) await sendPaymentReceipt(admin, businessId, payment, settled.periodEnd).catch((e) => console.error('Potvrda uplate nije poslana:', e));
      return NextResponse.json({ success: true, plan: settled.plan, planUntil: settled.periodEnd });
    }
    return NextResponse.json({ success: false, state: settled.state, error: settled.message }, { status: settled.state === 'failed' ? 400 : 202 });
  } catch (error) {
    console.error('Naplata nije uspjela:', error);
    return NextResponse.json({ error: 'Uplatu trenutno nije moguće potvrditi. Pokušajte za minut.' }, { status: 502 });
  }
}
