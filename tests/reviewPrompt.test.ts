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

const { selectReviewPrompts, reservationEndMs, buildReviewPromptEmail, sendReviewPrompt } = await import('../utils/reviewPrompt.ts');

// Nedjelja 13. 12. 2026. u 22:00 po Sarajevu (21:00 UTC).
const NOW = Date.parse('2026-12-13T21:00:00Z');
const base = { id: 'r1', business_id: 'b1', user_id: 'u1', status: 'Potvrđeno', duration_minutes: 60, review_requested_at: null };

test('kraj termina je početak + trajanje (vrijeme u Sarajevu)', () => {
  assert.equal(reservationEndMs({ reservation_date: '2026-12-13T20:00:00', duration_minutes: 60 }), Date.parse('2026-12-13T20:00:00Z'));
  assert.equal(reservationEndMs({ reservation_date: 'loše' }), null);
});

test('molba ide tek kad termin prođe, samo za potvrđene i završene, u zadnja 24 h', () => {
  const rows = [
    { ...base, id: 'prosao', reservation_date: '2026-12-13T20:00:00' }, // završio u 21:00 = sada
    { ...base, id: 'u_toku', reservation_date: '2026-12-13T21:30:00' }, // još traje
    { ...base, id: 'zavrseno', status: 'Završeno', reservation_date: '2026-12-13T10:00:00' },
    { ...base, id: 'otkazano', status: 'Otkazano', reservation_date: '2026-12-13T10:00:00' },
    { ...base, id: 'zahtjev', status: 'Na čekanju', reservation_date: '2026-12-13T10:00:00' },
    { ...base, id: 'poslano', review_requested_at: '2026-12-13T12:00:00Z', reservation_date: '2026-12-13T10:00:00' },
    { ...base, id: 'staro', reservation_date: '2026-12-10T10:00:00' }, // prije uključivanja: ne šalje se
    { ...base, id: 'boravak', duration_minutes: 3 * 24 * 60, reservation_date: '2026-12-10T21:00:00' }, // odjava danas u 21:00
  ];
  assert.deepEqual(selectReviewPrompts(rows, NOW).map((r) => r.id), ['prosao', 'zavrseno', 'boravak']);
});

test('e-mail ima oba linka kad firma ima Google, i escapuje tekst', () => {
  const { subject, html } = buildReviewPromptEmail('Studio <x>', { customer_name: 'Ana <b>', service_name: 'Šišanje' }, 'https://poslo.one/katalog/studio?recenzija=1#recenzije', 'https://g.page/r/abc');
  assert.equal(subject, 'Kako je bilo? - Studio <x>');
  assert.ok(html.includes('Studio &lt;x&gt;') && html.includes('Ana &lt;b&gt;'));
  assert.ok(html.includes('poslo.one/katalog/studio') && html.includes('g.page/r/abc'));
  const onlyGoogle = buildReviewPromptEmail('S', {}, '', 'https://g.page/r/abc').html;
  assert.ok(onlyGoogle.includes('Ostavi recenziju') && !onlyGoogle.includes('poslo.one/katalog'));
});

// Mala zamjena za Supabase: dovoljno za upite koje sendReviewPrompt koristi.
function fakeAdmin(state: { business: any; reviewed: boolean; claimed: boolean }) {
  const log: string[] = [];
  const from = (table: string) => {
    let op = 'select';
    let payload: any = null;
    const q: any = {
      select: () => q,
      update: (p: any) => { op = 'update'; payload = p; return q; },
      eq: () => q,
      is: () => q,
      maybeSingle: async () => {
        if (table === 'businesses') return { data: state.business };
        if (table === 'business_reviews') return { data: state.reviewed ? { id: 'x' } : null };
        if (table === 'reservations' && op === 'update') {
          if (payload.review_requested_at === null) { state.claimed = false; log.push('unclaim'); return { data: null }; }
          if (state.claimed) return { data: null };
          state.claimed = true; log.push('claim'); return { data: { id: 'r1' } };
        }
        return { data: null };
      },
      then: (res: any) => { if (table === 'reservations' && op === 'update' && payload.review_requested_at === null) { state.claimed = false; log.push('unclaim'); } res({ data: null }); },
    };
    return q;
  };
  return { admin: { from } as any, log };
}

const row = { id: 'r1', business_id: 'b1', user_id: 'u1', customer_email: 'ana@example.com', customer_name: 'Ana', service_name: 'Šišanje' };
const biz = { name: 'Studio', slug: 'studio', google_review_url: 'https://g.page/r/abc' };

test('šalje obavijest i e-mail jednom; drugi poziv ne šalje ništa', async () => {
  const state = { business: biz, reviewed: false, claimed: false };
  const { admin } = fakeAdmin(state);
  const sent: string[] = [];
  const deps = {
    push: async (_a: any, ids: string[], p: any) => { sent.push('push:' + ids[0] + ':' + p.url); return { sent: 1, failed: 0 }; },
    email: async (to: string) => { sent.push('mail:' + to); return true; },
  };
  assert.equal(await sendReviewPrompt(admin, row, deps), 'sent');
  assert.equal(await sendReviewPrompt(admin, row, deps), 'already');
  assert.deepEqual(sent, ['push:u1:https://poslo.one/katalog/studio?recenzija=1#recenzije', 'mail:ana@example.com']);
});

test('ko je firmu već ocijenio ne dobija molbu', async () => {
  const state = { business: biz, reviewed: true, claimed: false };
  const { admin } = fakeAdmin(state);
  let calls = 0;
  const deps = { push: async () => { calls++; return { sent: 1, failed: 0 }; }, email: async () => { calls++; return true; } };
  assert.equal(await sendReviewPrompt(admin, row, deps), 'skipped');
  assert.equal(calls, 0);
});

test('klijent bez naloga dobija samo Google link (ako postoji), bez obavijesti', async () => {
  const state = { business: biz, reviewed: false, claimed: false };
  const { admin } = fakeAdmin(state);
  const html: string[] = [];
  const deps = { push: async () => { throw new Error('ne smije'); }, email: async (_t: string, _p: string, _s: string, h: string) => { html.push(h); return true; } };
  assert.equal(await sendReviewPrompt(admin, { ...row, user_id: null }, deps), 'sent');
  assert.ok(html[0].includes('g.page/r/abc') && !html[0].includes('poslo.one/katalog'));
});

test('neuspjelo slanje vraća oznaku da cron pokuša ponovo', async () => {
  const state = { business: biz, reviewed: false, claimed: false };
  const { admin, log } = fakeAdmin(state);
  const deps = { push: async () => ({ sent: 0, failed: 1 }), email: async () => false };
  assert.equal(await sendReviewPrompt(admin, row, deps), 'failed');
  assert.deepEqual(log, ['claim', 'unclaim']);
});
