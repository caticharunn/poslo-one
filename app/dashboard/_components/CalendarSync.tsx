'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

// Booking.com / Airbnb: po jedinici naš link (za njih) i njihovi linkovi (za nas). Sinhronizacija svakih ~15 min.
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Feed = { id: string; label: string; url: string; last_synced_at: string | null; last_error: string | null };
type Unit = { id: string; name: string; export_url: string | null; feeds: Feed[] };

async function call(method: string, path: string, body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(path, {
    method, cache: 'no-store',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Greška.');
  return json;
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('bs-BA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'još nije');

export default function CalendarSync({ onChanged }: { onChanged?: () => void }) {
  const [units, setUnits] = useState<Unit[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    try { setUnits((await call('GET', '/api/dashboard/kalendari')).units || []); } catch (e) { setErr(e instanceof Error ? e.message : 'Greška.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key); setErr(''); setMsg('');
    try { setMsg(await fn()); await load(); onChanged?.(); } catch (e) { setErr(e instanceof Error ? e.message : 'Greška.'); } finally { setBusy(''); }
  };

  const copy = async (text: string, id: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(''), 2000); } catch { /* korisnik može ručno označiti */ }
  };

  return (
    <section className="min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Booking.com i Airbnb kalendar</h3>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">Povežite kalendare da se rezervacije ne preklapaju. Zauzetost se usklađuje svakih 15 minuta, u oba smjera.</p>
        </div>
        <button type="button" disabled={!!busy || !units?.some((u) => u.feeds.length)} onClick={() => run('sync', async () => { const r = await call('PATCH', '/api/dashboard/kalendari'); return `Usklađeno. Novo: ${r.added}, oslobođeno: ${r.removed}${r.failed ? `, s greškom: ${r.failed}` : ''}.`; })}
          className="h-10 rounded-lg bg-white/[0.05] px-4 text-sm font-semibold text-slate-200 hover:bg-white/[0.09] disabled:opacity-40">
          {busy === 'sync' ? 'Usklađujem...' : 'Uskladi sada'}
        </button>
      </div>
      {err && <p role="alert" className="mt-3 rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{err}</p>}
      {msg && <p role="status" className="mt-3 text-sm text-emerald-400">{msg}</p>}
      {units === null ? <div className="mt-4 h-24 animate-pulse rounded-xl bg-white/[0.03]" /> : units.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">Prvo dodajte smještajne jedinice u Usluge.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {units.map((u) => (
            <div key={u.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
              <p className="font-semibold text-white">{u.name}</p>
              <p className="mt-3 text-xs font-medium text-slate-300">1. Naš link: zalijepite ga u Booking.com / Airbnb (uvoz kalendara)</p>
              {u.export_url ? (
                <div className="mt-1 flex gap-2">
                  <input readOnly value={u.export_url} onFocus={(e) => e.currentTarget.select()} aria-label={`Link kalendara za ${u.name}`} className="min-w-0 flex-1 rounded-lg bg-white/[0.05] px-3 py-2 text-xs text-slate-300 outline-none" />
                  <button type="button" onClick={() => copy(u.export_url || '', u.id)} className="shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500">{copied === u.id ? 'Kopirano' : 'Kopiraj'}</button>
                </div>
              ) : <p className="mt-1 text-xs text-red-300">Link trenutno nije dostupan.</p>}
              <p className="mt-4 text-xs font-medium text-slate-300">2. Njihov link: iz Booking.com / Airbnb (izvoz kalendara) zalijepite ovdje</p>
              {u.feeds.map((f) => (
                <div key={f.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-200">{f.label}</p>
                    <p className="text-[11px] text-slate-500">Zadnje usklađeno: {when(f.last_synced_at)}</p>
                    {f.last_error && <p className="text-[11px] text-amber-300">{f.last_error}</p>}
                  </div>
                  <button type="button" disabled={!!busy} onClick={() => { if (window.confirm(`Ukloniti ${f.label} kalendar? Buduće rezervacije uvezene s njega se oslobađaju.`)) void run(`del-${f.id}`, async () => { await call('DELETE', `/api/dashboard/kalendari?id=${encodeURIComponent(f.id)}`); return 'Kalendar je uklonjen.'; }); }}
                    className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/[0.05]">Ukloni</button>
                </div>
              ))}
              <div className="mt-2 flex gap-2">
                <input value={draft[u.id] || ''} onChange={(e) => setDraft((d) => ({ ...d, [u.id]: e.target.value }))} placeholder="https://... .ics" aria-label={`Dodaj kalendar za ${u.name}`} className="min-w-0 flex-1 rounded-lg border border-transparent bg-white/[0.05] px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
                <button type="button" disabled={!!busy || !(draft[u.id] || '').trim()} onClick={() => run(`add-${u.id}`, async () => {
                  const r = await call('POST', '/api/dashboard/kalendari', { service_id: u.id, url: draft[u.id] });
                  setDraft((d) => ({ ...d, [u.id]: '' }));
                  return r.sync?.ok ? `Povezano. Uvezeno zauzetih termina: ${r.sync.added}.` : `Povezano, ali: ${r.sync?.error || 'kalendar se nije mogao pročitati.'}`;
                })} className="shrink-0 rounded-lg bg-white/[0.08] px-3 text-xs font-semibold text-white hover:bg-white/[0.12] disabled:opacity-40">{busy === `add-${u.id}` ? '...' : 'Poveži'}</button>
              </div>
            </div>
          ))}
          <p className="text-[11px] text-slate-500">Booking.com: Cijene i dostupnost, pa Sinhronizacija kalendara. Airbnb: Kalendar, pa Dostupnost, pa Poveži kalendare. Naš link sadrži samo zauzete dane, bez podataka o gostima.</p>
        </div>
      )}
    </section>
  );
}
