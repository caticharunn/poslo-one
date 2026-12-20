import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Input, P, T, V } from '../ui';
import { cachedJson, dashFetch } from './business';
import { useAccent } from './theme';

// Booking.com → POSLO ONE: po jedinici njihov link (izvoz). Naš link za Booking se namjerno ne nudi (Booking ga čita presporo). Prepisano iz app/dashboard/_components/CalendarSync.tsx.
type Feed = { id: string; label: string; last_synced_at: string | null; last_error: string | null };
type Unit = { id: string; name: string; export_url: string | null; feeds: Feed[] };

async function call(method: string, path: string, body?: unknown) {
  const res = await dashFetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Greška.');
  return json;
}
const when = (iso: string | null) => {
  if (!iso) return 'još nije';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}. u ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function CalendarSync({ onChanged }: { onChanged?: () => void }) {
  const A = useAccent();
  const [units, setUnits] = useState<Unit[] | null>(() => cachedJson('/api/dashboard/kalendari')?.units ?? null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try { setUnits((await call('GET', '/api/dashboard/kalendari')).units || []); } catch (e) { setErr(e instanceof Error ? e.message : 'Greška.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key); setErr(''); setMsg('');
    try { setMsg(await fn()); await load(); onChanged?.(); } catch (e) { setErr(e instanceof Error ? e.message : 'Greška.'); } finally { setBusy(''); }
  };

  return (
    <V cls="rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
      <T cls="text-base font-semibold text-white">Booking.com kalendar</T>
      <T cls="mt-1 text-sm text-slate-400">Rezervacije sa Bookinga se same zatvore u POSLO ONE, svake 2 minute.</T>
      {err ? <T cls="mt-3 text-sm text-red-300">{err}</T> : null}
      {msg ? <T cls="mt-3 text-sm text-emerald-400">{msg}</T> : null}
      {units === null ? <V cls="mt-4 h-20 rounded-xl bg-white/[0.03]" /> : units.length === 0 ? (
        <T cls="mt-4 text-sm text-slate-400">Prvo dodajte smještajne jedinice u Usluge.</T>
      ) : (
        <V cls="mt-4 gap-4">
          {units.map((u) => (
            <V key={u.id} cls="rounded-xl border border-white/[0.07] p-3.5">
              <T cls="font-semibold text-white">{u.name}</T>
              {u.feeds.map((f) => (
                <V key={f.id} cls="mt-2 flex flex-row items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                  <V cls="min-w-0 flex-1">
                    <T cls="text-sm font-semibold text-slate-200">{f.label}</T>
                    <T cls="text-[11px] text-slate-500">Zadnje usklađeno: {when(f.last_synced_at)}</T>
                    {f.last_error ? <T cls="text-[11px] text-amber-300">{f.last_error}</T> : null}
                  </V>
                  <P disabled={!!busy} onPress={() => Alert.alert(`Ukloniti ${f.label} kalendar?`, 'Buduće rezervacije uvezene s njega se oslobađaju.', [{ text: 'Ne', style: 'cancel' }, { text: 'Ukloni', style: 'destructive', onPress: () => void run(`del-${f.id}`, async () => { await call('DELETE', `/api/dashboard/kalendari?id=${encodeURIComponent(f.id)}`); return 'Kalendar je uklonjen.'; }) }])} cls="rounded-md border border-white/10 px-3 py-1.5">
                    <T cls="text-xs text-slate-300">Ukloni</T>
                  </P>
                </V>
              ))}
              <V cls="mt-2 flex flex-row gap-2">
                <Input value={draft[u.id] || ''} onChangeText={(v) => setDraft((d) => ({ ...d, [u.id]: v }))} placeholder="Zalijepite link iz Bookinga (.ics)" autoCapitalize="none" autoCorrect={false} keyboardType="url" cls="min-w-0 flex-1 rounded-lg bg-white/[0.05] px-3 py-2 text-sm text-white" />
                <P disabled={!!busy || !(draft[u.id] || '').trim()} onPress={() => run(`add-${u.id}`, async () => {
                  const r = await call('POST', '/api/dashboard/kalendari', { service_id: u.id, url: (draft[u.id] || '').trim() });
                  setDraft((d) => ({ ...d, [u.id]: '' }));
                  return r.sync?.ok ? `Povezano. Uvezeno zauzetih termina: ${r.sync.added}.` : `Povezano, ali: ${r.sync?.error || 'kalendar se nije mogao pročitati.'}`;
                })} cls={`items-center justify-center rounded-lg px-4 ${!(draft[u.id] || '').trim() ? 'opacity-40' : ''}`} style={{ backgroundColor: A.b500 }}>
                  <T cls="text-xs font-semibold text-white">{busy === `add-${u.id}` ? '...' : 'Poveži'}</T>
                </P>
              </V>
            </V>
          ))}
          {units.some((u) => u.feeds.length) ? (
            <P disabled={!!busy} onPress={() => run('sync', async () => { const r = await call('PATCH', '/api/dashboard/kalendari'); return `Usklađeno. Novo: ${r.added}, oslobođeno: ${r.removed}${r.failed ? `, s greškom: ${r.failed}` : ''}.`; })} cls="items-center rounded-lg bg-white/[0.06] py-2.5">
              <T cls="text-sm font-semibold text-slate-200">{busy === 'sync' ? 'Usklađujem...' : 'Uskladi sada'}</T>
            </P>
          ) : null}
          <Guide title="Kako povezati (jednom, na računaru)" items={[
            '1. Otvorite admin.booking.com i prijavite se.',
            '2. Cijene i dostupnost → Sinhronizacija kalendara.',
            '3. Izaberite apartman i kopirajte link za izvoz kalendara (završava na .ics).',
            '4. Zalijepite ga ovdje kod tog apartmana i stisnite Poveži.',
          ]} />
          <Guide title="Šta radi, a šta ne" items={[
            '• Rezervacija sa Bookinga se ovdje zatvori za oko 2 minute.',
            '• Prenose se samo zauzeti dani, bez imena gosta i cijene.',
            '• Otkazano na Bookingu se ovdje samo oslobodi.',
            '• Rezervacija preko POSLO ONE ne ide sama na Booking.',
          ]} />
          <V cls="rounded-xl border border-red-500/30 bg-red-500/10 p-3">
            <T cls="text-xs leading-relaxed text-red-200"><T cls="text-xs font-bold text-red-300">Važno: </T>kad dobijete rezervaciju preko POSLO ONE, odmah zatvorite te dane i na Bookingu (Booking aplikacija → Kalendar). Inače vas neko može rezervisati i tamo za iste dane.</T>
          </V>
        </V>
      )}
    </V>
  );
}

function Guide({ title, items }: { title: string; items: string[] }) {
  return (
    <V cls="rounded-xl border p-3" style={{ borderColor: 'rgba(212,162,28,0.35)', backgroundColor: 'rgba(212,162,28,0.08)' }}>
      <T cls="mb-1.5 text-xs font-bold" style={{ color: '#f5d27a' }}>{title}</T>
      {items.map((x) => <T key={x} cls="mb-1 text-xs leading-relaxed text-slate-300">{x}</T>)}
    </V>
  );
}
