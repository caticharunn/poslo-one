'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ANNOUNCEMENT_KINDS, KIND_LABELS, periodText, type AnnouncementKind } from '../../../utils/announcements';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type HistoryRow = {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string;
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
  recipients: number;
  push_sent: number;
  email_sent: number;
};
type Overview = { recipients: number; reachable: number; push: number; email: number; history: HistoryRow[] };

const panel = 'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]';
const input = 'w-full rounded-xl border border-white/10 bg-gray-950/60 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-400';
const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

async function call(method: 'GET' | 'POST', body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Prijavite se ponovo.');
  const res = await fetch('/api/dashboard/announcements', {
    method,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Pokušajte ponovo.');
  return json;
}

export default function AnnouncementsPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<AnnouncementKind>('vacation');
  const [title, setTitle] = useState(KIND_LABELS.vacation.title);
  const [body, setBody] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await call('GET'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Obavijesti nije moguće učitati.');
    }
  }, []);
  useEffect(() => {
    let active = true;
    call('GET')
      .then((d) => { if (active) setData(d); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Obavijesti nije moguće učitati.'); });
    return () => { active = false; };
  }, []);

  const pick = (k: AnnouncementKind) => {
    setKind(k);
    setTitle(KIND_LABELS[k].title);
    if (!KIND_LABELS[k].dates) { setStart(''); setEnd(''); }
    setConfirm(false);
    setDone('');
  };

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await call('POST', { kind, title, body, starts_on: start || null, ends_on: end || null });
      setDone(`Poslano: ${r.push_sent} na mobitel, ${r.email_sent} e-mailom (od ukupno ${r.recipients} klijenata).`);
      setBody('');
      setConfirm(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Slanje nije uspjelo.');
    } finally {
      setBusy(false);
    }
  };

  const meta = KIND_LABELS[kind];
  const period = periodText({ starts_on: start || null, ends_on: end || null });
  const canSend = body.trim().length >= 3 && !busy && (data?.recipients ?? 0) > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold text-white">Obavijesti klijentima</h1>
        <p className="mt-1 text-sm text-slate-400">
          Javite svim klijentima koji su barem jednom rezervisali kod vas: godišnji odmor, zatvaranje, novo radno vrijeme i druge važne promjene.
        </p>
      </header>

      <section className="grid grid-cols-3 gap-3">
        <div className={panel}>
          <p className="text-xs text-slate-400">Klijenti</p>
          <p className="mt-1 text-2xl font-bold text-white">{data ? data.recipients : '…'}</p>
        </div>
        <div className={panel}>
          <p className="text-xs text-slate-400">Na mobitel (aplikacija)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300">{data ? data.push : '…'}</p>
        </div>
        <div className={panel}>
          <p className="text-xs text-slate-400">E-mailom</p>
          <p className="mt-1 text-2xl font-bold text-blue-300">{data ? data.email : '…'}</p>
        </div>
      </section>

      <section className={`${panel} space-y-4`}>
        <div>
          <p className="mb-2 text-sm font-semibold text-white">Šta želite javiti?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ANNOUNCEMENT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => pick(k)}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${kind === k ? 'border-blue-400 bg-blue-500/15 text-white' : 'border-white/10 bg-gray-950/40 text-slate-300 hover:border-white/25'}`}
              >
                <span className="mr-1.5">{KIND_LABELS[k].icon}</span>{KIND_LABELS[k].label}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-400">Naslov</span>
          <input className={input} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>

        {meta.dates && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Od</span>
              <input type="date" className={input} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Do</span>
              <input type="date" className={input} value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
        )}

        <label className="block">
          <span className="mb-1 block text-xs text-slate-400">Tekst obavijesti</span>
          <textarea className={`${input} min-h-[110px]`} value={body} maxLength={1000} placeholder={meta.hint} onChange={(e) => setBody(e.target.value)} />
          <span className="mt-1 block text-right text-[11px] text-slate-500">{body.length}/1000</span>
        </label>

        {body.trim().length >= 3 && (
          <div className="rounded-xl border border-white/10 bg-gray-950/60 p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-500">Pregled</p>
            <p className="mt-2 font-semibold text-white">{meta.icon} {title}{period ? ` (${period})` : ''}</p>
            <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{body}</p>
          </div>
        )}

        {error && <p className="text-sm text-red-300">{error}</p>}
        {done && <p className="text-sm text-emerald-300">{done}</p>}

        {!confirm ? (
          <button
            type="button"
            disabled={!canSend}
            onClick={() => setConfirm(true)}
            className="w-full rounded-xl bg-blue-500 py-3 text-sm font-semibold text-white transition hover:bg-blue-400 disabled:opacity-50"
          >
            {data && data.recipients === 0 ? 'Još nemate klijenata' : 'Pošalji obavijest'}
          </button>
        ) : (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
            <p className="text-sm text-amber-100">
              Obavijest će dobiti <b>{data?.reachable ?? 0}</b> klijenata ({data?.push ?? 0} na mobitel, {data?.email ?? 0} e-mailom). Poslana obavijest se ne može povući.
            </p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setConfirm(false)} className="flex-1 rounded-xl border border-white/15 py-2.5 text-sm text-slate-200">Odustani</button>
              <button type="button" disabled={busy} onClick={send} className="flex-1 rounded-xl bg-blue-500 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? 'Šaljem…' : 'Da, pošalji svima'}
              </button>
            </div>
          </div>
        )}
        <p className="text-[11px] leading-relaxed text-slate-500">
          Obavijesti služe samo za važne informacije o radu firme, ne za reklame. Svaki klijent se može odjaviti od obavijesti vaše firme.
        </p>
      </section>

      <section className={panel}>
        <h2 className="text-sm font-semibold text-white">Poslane obavijesti</h2>
        {!data ? (
          <p className="mt-3 text-sm text-slate-500">Učitavam…</p>
        ) : data.history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Još niste poslali nijednu obavijest.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/[0.06]">
            {data.history.map((h) => (
              <li key={h.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-white">{KIND_LABELS[h.kind]?.icon} {h.title}{periodText(h) ? ` (${periodText(h)})` : ''}</p>
                  <span className="shrink-0 text-xs text-slate-500">{fmt(h.created_at)}</span>
                </div>
                <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-slate-400">{h.body}</p>
                <p className="mt-1 text-xs text-slate-500">{h.push_sent} na mobitel · {h.email_sent} e-mailom · {h.recipients} klijenata</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
