import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../../utils/ownerAuth';
import { paypalConfigured } from '../../../../../utils/paypal';
import { createPaypalOrder } from '../../../../../utils/paypalOnce';
import { parsePeriod, parsePlan } from '../../../../../utils/billingPrices';

// Vlasnik plaća unaprijed za 1 ili 12 mjeseci; vraća se PayPal link (kartica bez naloga ili PayPal).
export async function POST(request: NextRequest) {
  const result = await getOwnerContext(request);
  if (result.response) return result.response;
  const { admin, businessId } = result.context;
  if (!paypalConfigured()) return NextResponse.json({ error: 'Online plaćanje još nije uključeno.' }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const plan = parsePlan(body?.plan);
  const period = parsePeriod(body?.period);
  if (!plan || !period) return NextResponse.json({ error: 'Izaberite paket i period.' }, { status: 400 });

  const { data: business } = await admin.from('businesses').select('billing_provider, billing_status, plan, plan_until').eq('id', businessId).maybeSingle();
  if (business?.billing_provider === 'free') return NextResponse.json({ error: 'Vaša firma ima besplatan pristup.' }, { status: 409 });
  // Dok traje plaćeni period, produžava se isti paket; drugi paket se bira nakon isteka.
  if (business?.billing_status === 'paid' && business.plan_until && Date.parse(business.plan_until) > Date.now() && business.plan !== plan) {
    return NextResponse.json({ error: 'Promjena paketa je moguća nakon isteka trenutno plaćenog perioda. Za ranije prelaske nam se javite na info@poslo.one.' }, { status: 409 });
  }

  // Zaštita od gomilanja napuštenih narudžbi.
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from('billing_payments').select('id', { count: 'exact', head: true }).eq('business_id', businessId).gte('created_at', since);
  if ((count || 0) >= 10) return NextResponse.json({ error: 'Previše pokušaja. Pokušajte ponovo za sat vremena.' }, { status: 429 });

  try {
    const { url } = await createPaypalOrder(admin, businessId, plan, period);
    return NextResponse.json({ url });
  } catch (error) {
    console.error('PayPal narudžba nije napravljena:', error);
    return NextResponse.json({ error: 'PayPal plaćanje trenutno nije dostupno. Pokušajte ponovo.' }, { status: 502 });
  }
}
