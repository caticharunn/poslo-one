import type { SupabaseClient } from '@supabase/supabase-js';
import { paypalApi, paypalMode, cancelPaypalSubscription, isMissingPaypalOrder } from './paypal';
import { PRICES, PLAN_NAMES, type BillingPeriod, type PaidPlan } from './billingPrices';

// Jednokratna uplata za 1 ili 12 mjeseci (PayPal Orders API).
// Kupac može platiti karticom bez PayPal naloga (landing_page GUEST_CHECKOUT) ili PayPalom.
// Iznos određuje samo server; potvrda se uvijek čita direktno sa PayPala.

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://poslo.one').replace(/\/$/, '');
export const ORDER_ID_RE = /^[A-Z0-9]{10,30}$/;

type Link = { rel: string; href: string };
type Capture = { id: string; status: string; amount?: { value: string; currency_code: string } };
type Order = {
  id: string;
  status: string;
  links?: Link[];
  purchase_units?: { custom_id?: string; amount?: { value: string; currency_code: string }; payments?: { captures?: Capture[] } }[];
};

export async function createPaypalOrder(admin: SupabaseClient, businessId: string, plan: PaidPlan, period: BillingPeriod) {
  const price = PRICES[plan][period];
  const label = period === 'year' ? '12 mjeseci' : '1 mjesec';
  const order = await paypalApi<Order>('/v2/checkout/orders', {
    method: 'POST',
    requestId: `po-${businessId}-${Date.now()}`,
    body: {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: businessId,
          custom_id: `${businessId}:${plan}:${period}`,
          description: `POSLO ONE ${PLAN_NAMES[plan]} - ${label} (${price.km} KM)`,
          soft_descriptor: 'POSLO ONE',
          amount: { currency_code: 'EUR', value: price.eur },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: 'POSLO ONE',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            landing_page: 'GUEST_CHECKOUT',
            return_url: `${SITE_URL}/dashboard/paket?paypal=placeno`,
            cancel_url: `${SITE_URL}/dashboard/paket?paypal=odustao`,
          },
        },
      },
    },
  });
  const url = order.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
  if (!order.id || !url) throw new Error('PayPal nije vratio link za plaćanje.');
  const { error } = await admin.from('billing_payments').insert({
    business_id: businessId,
    provider: 'paypal',
    mode: paypalMode(),
    order_id: order.id,
    plan,
    period,
    amount: Number(price.eur),
    currency: 'EUR',
    amount_km: price.km,
  });
  if (error) throw error;
  return { orderId: order.id, url };
}

export class PaypalOrderMissing extends Error {
  orderId: string;
  constructor(orderId: string) {
    super('PayPal narudžba ne postoji.');
    this.name = 'PaypalOrderMissing';
    this.orderId = orderId;
  }
}

export type SettleResult =
  | { state: 'paid'; plan: string; periodEnd: string; applied: boolean }
  | { state: 'pending' | 'not_approved' | 'failed'; message: string };

export type PaymentRow = { order_id: string; business_id: string; plan: string; period: string; amount: number | string; currency: string; status: string; mode: string };

const sameAmount = (a: unknown, b: unknown) => Math.abs(Number(a) - Number(b)) < 0.005;

// Naplata odobrene narudžbe i produženje paketa. Sigurno za ponavljanje (povratak, dugme "Provjeri", planer).
export async function settlePaypalOrder(admin: SupabaseClient, payment: PaymentRow): Promise<SettleResult> {
  if (payment.mode !== paypalMode()) return { state: 'failed', message: 'Uplata je iz drugog načina rada (test/live).' };
  if (payment.status === 'paid') {
    const { data } = await admin.from('billing_payments').select('plan, period_end').eq('order_id', payment.order_id).maybeSingle();
    return { state: 'paid', plan: String(data?.plan || payment.plan), periodEnd: String(data?.period_end || ''), applied: false };
  }

  let order: Order;
  try {
    order = await paypalApi<Order>(`/v2/checkout/orders/${payment.order_id}`);
  } catch (e) {
    // Samo čitanje narudžbe može reći "ne postoji"; greška kod naplate (capture) se nikad ne tumači tako.
    if (isMissingPaypalOrder(e)) throw new PaypalOrderMissing(payment.order_id);
    throw e;
  }
  if (order.status === 'APPROVED') {
    order = await paypalApi<Order>(`/v2/checkout/orders/${payment.order_id}/capture`, {
      method: 'POST',
      body: {},
      requestId: `po-capture-${payment.order_id}`,
    });
  }
  if (order.status !== 'COMPLETED') {
    return { state: 'not_approved', message: 'Plaćanje još nije završeno na PayPalu.' };
  }

  const unit = order.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  if (!capture) return { state: 'pending', message: 'PayPal još obrađuje uplatu.' };
  if (capture.status === 'PENDING') return { state: 'pending', message: 'PayPal još provjerava uplatu. Paket se uključuje čim je odobri.' };
  if (capture.status !== 'COMPLETED') {
    await admin.from('billing_payments').update({ status: 'failed' }).eq('order_id', payment.order_id).eq('status', 'pending');
    return { state: 'failed', message: 'Uplata nije prošla.' };
  }
  // Provjera da je plaćeno tačno ono što smo naplatili, i za pravu firmu.
  const amount = capture.amount || unit?.amount;
  const expectedCustom = `${payment.business_id}:${payment.plan}:${payment.period}`;
  if (unit?.custom_id !== expectedCustom || !amount || amount.currency_code !== payment.currency || !sameAmount(amount.value, payment.amount)) {
    console.error('PayPal uplata se ne poklapa', payment.order_id);
    return { state: 'failed', message: 'Uplata se ne poklapa s narudžbom. Javite nam se.' };
  }

  const { data, error } = await admin.rpc('poslo_apply_payment', { p_order_id: payment.order_id, p_capture_id: capture.id });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;

  // Ako je firma imala automatsku mjesečnu pretplatu, gasi se (plaćeno je unaprijed).
  if (row?.applied) {
    const { data: biz } = await admin.from('businesses').select('paypal_subscription_id').eq('id', payment.business_id).maybeSingle();
    if (biz?.paypal_subscription_id) {
      await cancelPaypalSubscription(biz.paypal_subscription_id).catch((e) => console.error('Stara pretplata nije otkazana:', e));
    }
  }
  return { state: 'paid', plan: String(row?.plan || payment.plan), periodEnd: String(row?.period_end || ''), applied: Boolean(row?.applied) };
}

// Planer: dovrši uplate koje su odobrene, a kupac se nije vratio na stranicu; stare neuspjele zatvori.
export async function settlePendingPayments(admin: SupabaseClient, onPaid?: (p: PaymentRow, periodEnd: string) => Promise<unknown>, now = Date.now()) {
  const { data } = await admin
    .from('billing_payments')
    .select('order_id, business_id, plan, period, amount, currency, status, mode, created_at')
    .eq('status', 'pending')
    .eq('mode', paypalMode())
    .lt('created_at', new Date(now - 5 * 60000).toISOString())
    .order('created_at', { ascending: true })
    .limit(20);
  let paid = 0;
  let closed = 0;
  for (const p of data || []) {
    try {
      const r = await settlePaypalOrder(admin, p);
      if (r.state === 'paid' && r.applied) {
        paid++;
        if (onPaid) await onPaid(p, r.periodEnd).catch((e) => console.error('Potvrda uplate nije poslana:', e));
      }
      if (r.state !== 'paid' && Date.parse(p.created_at) < now - 3 * 86400000) {
        await admin.from('billing_payments').update({ status: 'failed' }).eq('order_id', p.order_id).eq('status', 'pending');
        closed++;
      }
    } catch (e) {
      // Narudžba ne postoji na PayPalu (npr. stara test-narudžba): zatvara se odmah i više se ne provjerava.
      // Samo kad je PayPal izričito rekao "ne postoji" za tu narudžbu, a uplata je i dalje "na čekanju" i starija od 1 h.
      if (e instanceof PaypalOrderMissing && Date.parse(p.created_at) < now - 3600000) {
        await admin.from('billing_payments').update({ status: 'failed' }).eq('order_id', p.order_id).eq('status', 'pending').eq('mode', p.mode);
        console.warn('PayPal narudžba ne postoji, uplata zatvorena:', p.order_id);
        closed++;
        continue;
      }
      console.error('Provjera uplate nije uspjela', p.order_id, e);
      // Narudžba koju PayPal više ne prepoznaje (istekla, napuštena) zatvara se nakon 3 dana.
      if (Date.parse(p.created_at) < now - 3 * 86400000) {
        await admin.from('billing_payments').update({ status: 'failed' }).eq('order_id', p.order_id).eq('status', 'pending');
        closed++;
      }
    }
  }
  return { paid, closed };
}
