import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\\\\.[a-z]+$/.test(spec)) {
    try { return await next(spec + '.ts', ctx); } catch {}
  }
  return next(spec, ctx);
}`));

const { notifyEmployee, employeeMail, employeeMessage } = await import('../utils/employeeNotify.ts');

// Mala lažna baza: filtrira po svim eq uslovima.
const db = (tables: Record<string, Record<string, unknown>[]>, accounts: Record<string, unknown> = {}) => ({
  auth: { admin: { getUserById: async (id: string) => ({ data: { user: accounts[id] || null } }) } },
  from(name: string) {
    const f: [string, unknown][] = [];
    const q = { select: () => q, eq: (k: string, v: unknown) => { f.push([k, v]); return q; }, maybeSingle: async () => ({ data: (tables[name] || []).find((r) => f.every(([k, v]) => r[k] === v)) || null }) };
    return q;
  },
});
const employees = [
  { id: 'e1', business_id: 'b1', user_id: 'u1', active: true },
  { id: 'e2', business_id: 'b1', user_id: 'u2', active: true },
  { id: 'e3', business_id: 'b1', user_id: null, active: true },
  { id: 'e4', business_id: 'b1', user_id: 'u4', active: false },
  { id: 'e5', business_id: 'b1', user_id: 'vlasnik', active: true },
];
const admin = db({ employees, profiles: [{ id: 'vlasnik', business_id: 'b1' }, { id: 'u2', business_id: 'b9' }] });
const row = { id: 'r1', employee_id: 'e1', customer_name: 'Selma Hodžić', service_name: 'Šišanje', reservation_date: '2027-01-05T10:00:00' };
const run = async (over: object, business = 'b1', reached = 1) => {
  const log: { ids: string[]; title: string }[] = [];
  const ok = await notifyEmployee(admin, business, 'new', { ...row, ...over }, undefined, async (_a: never, ids: string[], p: { title: string }) => { log.push({ ids, title: p.title }); return { sent: reached }; });
  return { ok, ids: log.flatMap((s) => s.ids) };
};

test('obavijest dobija samo uposlenik kojem termin pripada', async () => {
  assert.deepEqual(await run({}), { ok: true, ids: ['u1'] });
  assert.deepEqual(await run({ employee_id: 'e2' }), { ok: true, ids: ['u2'] });
});

test('bez uposlenika, bez naloga, neaktivan, tuđa firma ili vlasnik: ne šalje se ništa', async () => {
  for (const over of [{ employee_id: null }, { employee_id: 'e3' }, { employee_id: 'e4' }, { employee_id: 'e5' }]) assert.deepEqual(await run(over), { ok: false, ids: [] });
  assert.deepEqual(await run({}, 'b2'), { ok: false, ids: [] });
});

test('obavijesti isključene kod uposlenika: javlja se da nije stiglo, pa ide vlasniku', async () => {
  assert.equal((await run({}, 'b1', 0)).ok, false);
});

test('greška pri slanju ne ruši zakazivanje', async () => {
  assert.equal(await notifyEmployee(admin, 'b1', 'new', row, undefined, async () => { throw new Error('x'); }), false);
});

test('tekst: samo ime klijenta, usluga i vrijeme; tap otvara Moj raspored', () => {
  const n = employeeMessage('new', row), c = employeeMessage('cancelled', row), m = employeeMessage('moved', row, '2027-01-04T09:30:00');
  assert.match(n.title, /^Novi termin: Selma · /);
  assert.match(c.title, /^Otkazano: Selma · /);
  assert.match(m.title, /^Termin pomjeren: Selma · /);
  assert.match(m.body, /Šišanje\. Bilo je .*9:30\. /);
  for (const x of [n, c, m]) { assert.ok(!/Hodžić/.test(x.title + x.body)); assert.equal(x.url, 'https://poslo.one/uposlenik'); }
});

test('e-mail samo na potvrđenu adresu uposlenika, bez prezimena klijenta', async () => {
  const to = async (account: unknown) => {
    const sent: { to: string }[] = [];
    await notifyEmployee(db({ employees, profiles: [], businesses: [{ id: 'b1', name: 'Salon' }] }, { u1: account }), 'b1', 'new', row, undefined, async () => ({ sent: 1 }), async (m: { to: string }) => { sent.push(m); return true; });
    return sent.map((m) => m.to);
  };
  assert.deepEqual(await to({ email: 'amar@example.com', email_confirmed_at: '2026-12-20' }), ['amar@example.com']);
  assert.deepEqual(await to({ email: 'amar@example.com', email_confirmed_at: null }), []);
  const m = employeeMail('moved', row, 'a@example.com', 'Salon', '2027-01-04T09:30:00');
  assert.match(m.subject, /^Termin je pomjeren: uto, 5\. jan u 10:00 - Salon$/);
  assert.ok(!JSON.stringify(m).includes('Hodžić') && JSON.stringify(m).includes('Selma'));
});
