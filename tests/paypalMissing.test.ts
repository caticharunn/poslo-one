import { test } from 'node:test';
import assert from 'node:assert/strict';

import { register } from 'node:module';

// utils uvoze module bez nastavka (".ts"), kao u Next.js; ovdje ih razriješimo za node --test.
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\\.[a-z]+$/.test(spec)) {
    try { return await next(spec + '.ts', ctx); } catch {}
  }
  return next(spec, ctx);
}`));

process.env.PAYPAL_SANDBOX_CLIENT_ID = 'test-id';
process.env.PAYPAL_SANDBOX_CLIENT_SECRET = 'test-secret';
delete process.env.PAYPAL_MODE;

const { settlePendingPayments } = await import('../utils/paypalOnce.ts');
const { isMissingPaypalOrder, PaypalApiError } = await import('../utils/paypal.ts');

const NOW = Date.parse('2026-12-12T13:00:00Z');
const NOT_FOUND = { name: 'RESOURCE_NOT_FOUND', details: [{ issue: 'INVALID_RESOURCE_ID' }], message: 'The specified resource does not exist.' };

// Lažni PayPal: odgovori po broju narudžbe.
function mockPaypal(orders: Record<string, { status: number; body: unknown }>, captures: Record<string, { status: number; body: unknown }> = {}) {
  globalThis.fetch = (async (url: string) => {
    const u = String(url);
    if (u.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    const cap = u.match(/orders\/([A-Z0-9]+)\/capture$/);
    if (cap) { const r = captures[cap[1]]; return new Response(JSON.stringify(r.body), { status: r.status }); }
    const m = u.match(/orders\/([A-Z0-9]+)$/);
    const r = orders[m![1]];
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as typeof fetch;
}

// Lažna baza: bilježi koje su uplate označene kao neuspjele.
function fakeAdmin(rows: Record<string, unknown>[]) {
  const failed: string[] = [];
  const admin = {
    from() {
      const q: Record<string, unknown> & { _upd?: Record<string, unknown>; _eq: Record<string, unknown> } = { _eq: {} } as never;
      const chain = {
        select: () => chain, lt: () => chain, order: () => chain,
        limit: async () => ({ data: rows }),
        eq: (k: string, v: unknown) => { q._eq[k] = v; return chain.__upd ? chain.__maybeDone() : chain; },
        update: (v: Record<string, unknown>) => { q._upd = v; chain.__upd = true; return chain; },
        __upd: false,
        __maybeDone() {
          const done = Promise.resolve({ error: null });
          if (q._upd && q._eq.order_id && q._eq.status && q._eq.mode && q._upd.status === 'failed') failed.push(String(q._eq.order_id));
          return Object.assign(done, chain);
        },
      };
      return chain;
    },
    rpc: async () => ({ data: null, error: null }),
  };
  return { admin: admin as never, failed };
}

const row = (order_id: string, ageMs: number) => ({ order_id, business_id: 'b1', plan: 'starter', period: 'month', amount: 4.04, currency: 'EUR', status: 'pending', mode: 'sandbox', created_at: new Date(NOW - ageMs).toISOString() });

test('prepoznaje samo 404 RESOURCE_NOT_FOUND + INVALID_RESOURCE_ID', () => {
  assert.equal(isMissingPaypalOrder(new PaypalApiError(404, 'RESOURCE_NOT_FOUND', ['INVALID_RESOURCE_ID'])), true);
  assert.equal(isMissingPaypalOrder(new PaypalApiError(404, 'NOT_FOUND', [])), false);
  assert.equal(isMissingPaypalOrder(new PaypalApiError(401, 'AUTHENTICATION_FAILURE', [])), false);
  assert.equal(isMissingPaypalOrder(new PaypalApiError(500, 'INTERNAL_SERVER_ERROR', [])), false);
  assert.equal(isMissingPaypalOrder(new Error('mreža')), false);
});

test('nepostojeća narudžba starija od 1 h se zatvara', async () => {
  mockPaypal({ AAAAAAAAAA1: { status: 404, body: NOT_FOUND } });
  const { admin, failed } = fakeAdmin([row('AAAAAAAAAA1', 2 * 3600000)]);
  const r = await settlePendingPayments(admin, undefined, NOW);
  assert.deepEqual(failed, ['AAAAAAAAAA1']);
  assert.equal(r.closed, 1);
});

test('nepostojeća narudžba mlađa od 1 h se NE zatvara', async () => {
  mockPaypal({ AAAAAAAAAA2: { status: 404, body: NOT_FOUND } });
  const { admin, failed } = fakeAdmin([row('AAAAAAAAAA2', 10 * 60000)]);
  await settlePendingPayments(admin, undefined, NOW);
  assert.deepEqual(failed, []);
});

test('PayPal greška 500 ili prijava ne zatvara uplatu', async () => {
  mockPaypal({ AAAAAAAAAA3: { status: 500, body: { name: 'INTERNAL_SERVER_ERROR' } } });
  const a = fakeAdmin([row('AAAAAAAAAA3', 2 * 3600000)]);
  await settlePendingPayments(a.admin, undefined, NOW);
  assert.deepEqual(a.failed, []);
});

test('odobrena narudžba kojoj naplata vrati 404 se NE zatvara', async () => {
  mockPaypal({ AAAAAAAAAA4: { status: 200, body: { id: 'AAAAAAAAAA4', status: 'APPROVED' } } }, { AAAAAAAAAA4: { status: 404, body: NOT_FOUND } });
  const a = fakeAdmin([row('AAAAAAAAAA4', 2 * 3600000)]);
  await settlePendingPayments(a.admin, undefined, NOW);
  assert.deepEqual(a.failed, []);
});

test('narudžba koja čeka kupca (CREATED) se ne zatvara prije 3 dana', async () => {
  mockPaypal({ AAAAAAAAAA5: { status: 200, body: { id: 'AAAAAAAAAA5', status: 'CREATED' } } });
  const a = fakeAdmin([row('AAAAAAAAAA5', 2 * 3600000)]);
  await settlePendingPayments(a.admin, undefined, NOW);
  assert.deepEqual(a.failed, []);
});
