'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import Icon from '../_components/icons';
import { useBusiness } from '../_lib/business-context';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

type Review = {
  id: string;
  author_name: string;
  rating: number;
  comment: string | null;
  owner_reply: string | null;
  status: 'visible' | 'reported' | 'hidden';
  report_reason: string | null;
  created_at: string;
};

const panel = 'min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]';
const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`; };

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} od 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" className={`h-4 w-4 ${i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-gray-600'}`} />
      ))}
    </span>
  );
}

async function call(method: 'GET' | 'PATCH', body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Prijavite se ponovo.');
  const res = await fetch('/api/dashboard/reviews', {
    method,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Pokušajte ponovo.');
  return json;
}

export default function ReviewsPage() {
  const { business } = useBusiness();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [avg, setAvg] = useState({ average: 0, count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const json = await call('GET');
      setReviews(json.reviews || []);
      setAvg({ average: json.average || 0, count: json.count || 0 });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Recenzije nije moguće učitati.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      await call('PATCH', body);
      setReplyFor(null);
      setReportFor(null);
      setText('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Pokušajte ponovo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-5 pb-12">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white">Recenzije</h2>
        <p className="mt-1 text-sm text-slate-400">
          Ocjene klijenata koji su imali termin. Vide se na dnu vaše stranice{business.slug ? <> (<a className="text-blue-300 underline" href={`/katalog/${business.slug}`} target="_blank" rel="noreferrer">otvori</a>)</> : null}.
        </p>
      </div>

      <section className={`${panel} flex flex-wrap items-center gap-5`}>
        <div>
          <p className="text-4xl font-extrabold text-white">{avg.count ? avg.average.toFixed(1).replace('.', ',') : '–'}</p>
          <Stars value={avg.average} />
        </div>
        <p className="text-sm text-slate-400">
          {avg.count ? `${avg.count} ${avg.count === 1 ? 'recenzija' : 'recenzija'} na vašoj stranici.` : 'Još nema recenzija.'}
          <span className="mt-1 block text-xs text-slate-500">Nakon termina klijent na vašoj stranici dobije mogućnost da vas ocijeni. Lošu recenziju ne možete obrisati, ali možete javno odgovoriti ili je prijaviti ako je neprimjerena ili lažna.</span>
        </p>
      </section>

      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
      {loading && <p className="text-sm text-slate-500">Učitavanje...</p>}

      {reviews.map((r) => (
        <article key={r.id} className={`${panel} ${r.status === 'hidden' ? 'opacity-50' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-white">{r.author_name}</p>
              <p className="text-xs text-slate-500">{fmt(r.created_at)}</p>
            </div>
            <Stars value={r.rating} />
          </div>
          {r.comment && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-300">{r.comment}</p>}
          {r.status === 'reported' && <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">Prijavljeno administratoru: {r.report_reason}</p>}
          {r.status === 'hidden' && <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs text-slate-400">Administrator je sakrio ovu recenziju.</p>}
          {r.owner_reply && replyFor !== r.id && (
            <div className="mt-3 rounded-lg border-l-2 border-blue-500/50 bg-white/[0.03] px-3 py-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">Vaš odgovor</p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-300">{r.owner_reply}</p>
            </div>
          )}

          {r.status !== 'hidden' && (replyFor === r.id || reportFor === r.id ? (
            <div className="mt-3 space-y-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                maxLength={replyFor ? 1000 : 500}
                placeholder={replyFor ? 'Vaš javni odgovor (vidi se ispod recenzije)' : 'Zašto je recenzija neprimjerena ili lažna?'}
                className="w-full rounded-lg border border-transparent bg-white/[0.05] px-3 py-2.5 text-base text-white outline-none focus:border-blue-500 sm:text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || (!replyFor && !text.trim())}
                  onClick={() => void save(replyFor ? { id: r.id, action: 'reply', reply: text } : { id: r.id, action: 'report', reason: text })}
                  className="rounded-lg bg-blue-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busy ? 'Čuvanje...' : replyFor ? (text.trim() ? 'Objavi odgovor' : 'Ukloni odgovor') : 'Pošalji prijavu'}
                </button>
                <button type="button" onClick={() => { setReplyFor(null); setReportFor(null); setText(''); }} className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300">
                  Odustani
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => { setReplyFor(r.id); setReportFor(null); setText(r.owner_reply || ''); }} className="rounded-lg border border-blue-500/40 px-3 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-500/10">
                {r.owner_reply ? 'Izmijeni odgovor' : 'Odgovori'}
              </button>
              {r.status !== 'reported' && (
                <button type="button" onClick={() => { setReportFor(r.id); setReplyFor(null); setText(''); }} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-amber-300">
                  Prijavi
                </button>
              )}
            </div>
          ))}
        </article>
      ))}
    </div>
  );
}
