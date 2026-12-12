import test from 'node:test';
import assert from 'node:assert/strict';
import { isExpiredPending, effectiveStatus, findConflict, STATUS_LABEL } from '../utils/reservationFlow.ts';

const NOW = Date.parse('2026-12-12T12:00:00Z');
const future = '2026-12-20T10:00';

test('zahtjev stariji od 24 h je istekao, mlađi nije', () => {
  assert.equal(isExpiredPending({ status: 'Na čekanju', created_at: '2026-12-11T11:59:00Z', reservation_date: future }, NOW), true);
  assert.equal(isExpiredPending({ status: 'Na cekanju', created_at: '2026-12-11T12:01:00Z', reservation_date: future }, NOW), false);
});

test('zahtjev kojem je termin počeo je istekao', () => {
  assert.equal(isExpiredPending({ status: 'Na čekanju', created_at: '2026-12-12T08:00:00Z', reservation_date: '2026-12-12T09:00' }, NOW), true);
});

test('potvrđeni, otkazani, završeni i dogovor termina nikad ne "ističu"', () => {
  for (const status of ['Potvrđeno', 'Otkazano', 'Završeno', 'Isteklo', 'Dogovor termina']) {
    assert.equal(isExpiredPending({ status, created_at: '2026-01-01T00:00:00Z', reservation_date: future }, NOW), false, status);
  }
});

test('effectiveStatus prikazuje istekli zahtjev kao Isteklo, ostalo ne mijenja', () => {
  assert.equal(effectiveStatus({ status: 'Na čekanju', created_at: '2026-12-10T00:00:00Z', reservation_date: future }, NOW), STATUS_LABEL.expired);
  assert.equal(effectiveStatus({ status: 'Potvrđeno', created_at: '2026-12-10T00:00:00Z', reservation_date: future }, NOW), 'Potvrđeno');
});

test('istekli zahtjev ne blokira termin, aktivni zahtjev i potvrđeni blokiraju', () => {
  const start = Date.parse('2026-12-20T10:00:00Z');
  const cand = { start, durationMinutes: 60 };
  const old = { id: 'a', status: 'Na čekanju', created_at: '2020-01-01T00:00:00Z', reservation_date: '2026-12-20T10:00:00Z', duration_minutes: 60 };
  assert.equal(findConflict(cand, [old]), null);
  const fresh = { ...old, created_at: new Date().toISOString() };
  assert.equal(findConflict(cand, [fresh])?.id, 'a');
  const conf = { ...old, status: 'Potvrđeno' };
  assert.equal(findConflict(cand, [conf])?.id, 'a');
});
