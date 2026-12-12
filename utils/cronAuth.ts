import type { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';

// Ko smije pokrenuti planer: GitHub (Bearer CRON_SECRET, kao do sada) ili planer u bazi (pg_cron)
// s jednokratnim tokenom koji baza upiše i ruta odmah potroši. Dijeljena tajna u bazi nije potrebna.
export type CronAuth = 'ok' | 'denied' | 'missing';

export async function authorizeCron(request: NextRequest, admin: SupabaseClient, path: string): Promise<CronAuth> {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get('authorization') || '';
  if (secret && header) {
    const a = Buffer.from(header);
    const b = Buffer.from('Bearer ' + secret);
    if (a.length === b.length && timingSafeEqual(a, b)) return 'ok';
  }
  const token = request.headers.get('x-poslo-cron-token') || '';
  if (/^[a-f0-9]{48}$/.test(token)) {
    const { data, error } = await admin.rpc('poslo_cron_consume_token', { p_token: token, p_path: path });
    if (!error && data === true) return 'ok';
  }
  return secret ? 'denied' : 'missing';
}

// Isti posao nikad ne radi dvaput u isto vrijeme (GitHub i pg_cron mogu stići zajedno).
// Ako baza još nema fazu 1 (funkcija ne postoji), posao radi kao i prije, bez zaključavanja.
export async function withCronLock<T>(admin: SupabaseClient, job: string, leaseSeconds: number, run: () => Promise<T>, isOk: (result: T) => boolean = () => true): Promise<{ skipped: true } | { skipped: false; result: T }> {
  const lock = await admin.rpc('poslo_cron_try_lock', { p_job: job, p_lease_seconds: leaseSeconds });
  const lockAvailable = !lock.error;
  if (lockAvailable && lock.data !== true) return { skipped: true };
  try {
    const result = await run();
    if (lockAvailable) { const ok = isOk(result); await admin.rpc('poslo_cron_unlock', { p_job: job, p_ok: ok, p_error: ok ? null : 'Ruta je vratila grešku.' }); }
    return { skipped: false, result };
  } catch (e) {
    if (lockAvailable) await admin.rpc('poslo_cron_unlock', { p_job: job, p_ok: false, p_error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}
