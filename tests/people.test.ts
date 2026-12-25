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

const P = await import('../utils/people.ts');
const { OWNER } = P;
// 2027-01-08 je petak, 2027-01-10 nedjelja, 2027-01-11 ponedjeljak.
const NOW = Date.parse('2027-01-07T08:00:00Z');
const key = P.wallNow(NOW).key;
const firm = { work_start: '08:00', work_end: '16:00', work_days: ['Pon', 'Uto', 'Sri', 'Cet', 'Pet'], closed_dates: [] as string[], schedule: { step: 60, breaks: [{ days: ['pet'], start: '12:00', end: '13:00' }] } };
const person = (id: string, calendar: unknown = null, services: unknown = null) => ({ id, name: id, calendar: P.normalizeCalendar(calendar), services: services as never });
const svc = { id: 's1', duration: 60 };
const res = (who: string | null, at: string, minutes = 60, status = 'Potvrđeno') => ({ employee_id: who, reservation_date: at + ':00', duration_minutes: minutes, status });
const opts = { step: 60, nowKey: key };

test('vlasnik zauzet u 10, uposlenik slobodan u 10', () => {
  const crew = { firm, people: [person(OWNER), person('amar')] };
  const busy = P.busyByPerson([res(null, '2027-01-08T10:00')], NOW);
  assert.ok(!P.freeTimes(crew, OWNER, svc, '2027-01-08', busy, opts).includes('10:00'));
  assert.ok(P.freeTimes(crew, 'amar', svc, '2027-01-08', busy, opts).includes('10:00'));
  assert.ok(P.freeTimes(crew, 'any', svc, '2027-01-08', busy, opts).includes('10:00'));
  assert.deepEqual(P.freePeople(crew, svc, '2027-01-08', '10:00', busy).map((p) => p.id), ['amar']);
});

test('bilo ko: nije slobodno kad su svi zauzeti, otkazani ne smetaju', () => {
  const crew = { firm, people: [person(OWNER), person('amar')] };
  const full = P.busyByPerson([res(null, '2027-01-08T10:00'), res('amar', '2027-01-08T09:30')], NOW);
  assert.deepEqual(P.freePeople(crew, svc, '2027-01-08', '10:00', full), []);
  const cancelled = P.busyByPerson([res(null, '2027-01-08T10:00', 60, 'Otkazano')], NOW);
  assert.equal(P.freePeople(crew, svc, '2027-01-08', '10:00', cancelled).length, 2);
});

test('bilo ko: ide onome ko ima manje termina, a po osnovnoj cijeni prije skuplje osobe', () => {
  const crew = { firm, people: [person(OWNER), person('amar'), person('lejla')] };
  const busy = P.busyByPerson([res(null, '2027-01-08T08:00'), res('amar', '2027-01-08T08:00')], NOW);
  assert.equal(P.freePeople(crew, svc, '2027-01-08', '10:00', busy)[0].id, 'lejla');
  const priced = { firm, people: [person('amar', null, [{ service_id: 's1', price: 40, duration: null }]), person('lejla')] };
  assert.equal(P.freePeople(priced, svc, '2027-01-08', '10:00', P.busyByPerson([res('lejla', '2027-01-08T08:00')], NOW))[0].id, 'lejla');
});

test('svoje radno vrijeme i pauza osobe zamjenjuju firmine; bez njih važi firma', () => {
  const week = { work_start: '14:00', work_end: '20:00', work_days: ['Pet', 'Sub'], breaks: [{ days: ['pet'], start: '16:00', end: '17:00' }] };
  const crew = { firm, people: [person('amar'), person('lejla', { week })] };
  assert.deepEqual(P.freeTimes(crew, 'amar', svc, '2027-01-08', {}, opts), ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00']);
  assert.deepEqual(P.freeTimes(crew, 'lejla', svc, '2027-01-08', {}, opts), ['14:00', '15:00', '17:00', '18:00', '19:00']);
  assert.deepEqual(P.freeTimes(crew, 'amar', svc, '2027-01-09', {}, opts), []); // subota: firma ne radi
  assert.equal(P.freeTimes(crew, 'lejla', svc, '2027-01-09', {}, opts).length, 6);
  assert.equal(P.freeTimes(crew, 'lejla', svc, '2027-01-11', {}, opts).length, 0);
});

test('odmor osobe zatvara samo nju, odmor firme zatvara sve', () => {
  const crew = { firm, people: [person(OWNER, { closed: ['2027-01-08'] }), person('amar')] };
  assert.equal(P.freeTimes(crew, OWNER, svc, '2027-01-08', {}, opts).length, 0);
  assert.ok(P.freeTimes(crew, 'amar', svc, '2027-01-08', {}, opts).length > 0);
  const closed = { ...crew, firm: { ...firm, closed_dates: ['2027-01-08'] } };
  assert.equal(P.freeTimes(closed, 'any', svc, '2027-01-08', {}, opts).length, 0);
});

test('zaključani sati: osobe samo njoj, firme svima (i kad osoba ima svoje radno vrijeme)', () => {
  const block = { date: '2027-01-08', start: '09:00', end: '11:00' };
  const own = { firm, people: [person('amar', { blocks: [block] }), person('lejla')] };
  assert.ok(!P.freeTimes(own, 'amar', svc, '2027-01-08', {}, opts).includes('10:00'));
  assert.ok(P.freeTimes(own, 'lejla', svc, '2027-01-08', {}, opts).includes('10:00'));
  const week = { work_start: '08:00', work_end: '12:00', work_days: ['Pet'] };
  const all = { firm: { ...firm, schedule: { ...firm.schedule, blocks: [block] } }, people: [person('amar', { week })] };
  assert.deepEqual(P.freeTimes(all, 'amar', svc, '2027-01-08', {}, opts), ['08:00', '11:00']);
});

test('uslugu radi samo onaj ko je nudi, s njegovim trajanjem; uposlenikovu uslugu samo on', () => {
  const amar = person('amar', null, [{ service_id: 's1', price: null, duration: '2h' }]);
  const lejla = person('lejla', null, [{ service_id: 's2', price: null, duration: null }]);
  const crew = { firm, people: [person(OWNER), amar, lejla] };
  assert.deepEqual(P.peopleFor(crew.people, svc).map((p) => p.id), [OWNER, 'amar']);
  assert.equal(P.durationFor(amar, svc), 120);
  assert.ok(!P.freeTimes(crew, 'amar', svc, '2027-01-08', {}, opts).includes('11:00')); // 2 h bi upalo u pauzu
  assert.deepEqual(P.peopleFor(crew.people, { ...svc, ownerEmployee: 'lejla' }).map((p) => p.id), ['lejla']);
});

test('na odmoru do: preskače vikend, null kad radi', () => {
  const rules = P.rulesFor(firm, P.normalizeCalendar({ closed: ['2027-01-08', '2027-01-11', '2027-01-12', '2027-01-20'] }));
  assert.equal(P.awayUntil(rules, '2027-01-08'), '2027-01-12');
  assert.equal(P.awayUntil(rules, '2027-01-07'), null);
  assert.equal(P.awayUntil(rules, '2027-01-09'), '2027-01-12');
  assert.equal(P.awayUntil(P.rulesFor(firm, null), '2027-01-10'), null);
});

test('izmjene kalendara: dodavanje, uklanjanje, stari dani se brišu, neispravno se odbija', () => {
  const ch = (raw: unknown) => { const r = P.parseCalendarChange(raw); assert.ok(r.ok); return r.change; };
  let cal = P.applyCalendarChange(null, ch({ action: 'close', dates: ['2027-01-12', '2027-01-11'] }), '2027-01-08');
  assert.deepEqual(cal, { closed: ['2027-01-11', '2027-01-12'] });
  cal = P.applyCalendarChange(cal, ch({ action: 'block', block: { date: '2027-01-15', start: '09:00', end: '10:00' } }), '2027-01-08');
  cal = P.applyCalendarChange(cal, ch({ action: 'open', dates: ['2027-01-11'] }), '2027-01-08');
  assert.deepEqual(cal, { closed: ['2027-01-12'], blocks: [{ date: '2027-01-15', start: '09:00', end: '10:00' }] });
  assert.equal(P.applyCalendarChange({ closed: ['2026-01-01'] }, ch({ action: 'week', week: null }), '2027-01-08'), null);
  for (const bad of [null, {}, { action: 'close', dates: [] }, { action: 'close', dates: ['2027-02-30'] }, { action: 'block', block: { date: '2027-01-15', start: '10:00', end: '09:00' } },
    { action: 'week', week: { work_start: '10:00', work_end: '09:00', work_days: ['Pon'] } }, { action: 'week', week: { work_start: '08:00', work_end: '09:00', work_days: [] } }, { action: 'takes' }]) {
    assert.equal(P.parseCalendarChange(bad).ok, false);
  }
});

test('postojeći termini u zaključanom vremenu: samo ta osoba, samo budući i neotkazani', () => {
  const rows = [res(null, '2027-01-08T10:00'), res('amar', '2027-01-08T10:00'), res(null, '2027-01-08T12:00', 60, 'Otkazano'), res(null, '2027-01-06T10:00')];
  const close = { action: 'close', dates: ['2027-01-06', '2027-01-08'] } as const;
  assert.equal(P.bookingsInside(rows, close as never, OWNER, NOW).length, 1);
  assert.equal(P.bookingsInside(rows, close as never, null, NOW).length, 2);
  assert.equal(P.bookingsInside(rows, { action: 'block', block: { date: '2027-01-08', start: '10:30', end: '11:30' } }, 'amar', NOW).length, 1);
  assert.equal(P.bookingsInside(rows, { action: 'block', block: { date: '2027-01-08', start: '11:00', end: '12:00' } }, 'amar', NOW).length, 0);
  assert.deepEqual(P.dateRanges(['2027-01-31', '2027-02-01', '2027-02-05']), [{ from: '2027-01-31', to: '2027-02-01' }, { from: '2027-02-05', to: '2027-02-05' }]);
});

test('vlasnik prima termine po djelatnosti, dok sam ne odluči drugačije', () => {
  assert.equal(P.ownerTakes('beauty-saloni'), true);
  assert.equal(P.ownerTakes('auto-servis'), false);
  assert.equal(P.ownerTakes('beauty-saloni', { takes: false }), false);
  assert.equal(P.ownerTakes('auto-servis', { takes: true }), true);
});
