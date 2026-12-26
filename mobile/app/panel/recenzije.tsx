import { count } from '../../src/plural';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import Icon from '../../src/Icon';
import { Input, P, T, V } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Recenzije: prepisano iz app/dashboard/recenzije/page.tsx.

type Review = { id: string; author_name: string; rating: number; comment: string | null; owner_reply: string | null; status: 'visible' | 'reported' | 'hidden'; report_reason: string | null; created_at: string };
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`; };

function Stars({ value }: { value: number }) {
  return (
    <V cls="flex flex-row gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" size={16} color={i <= Math.round(value) ? '#fbbf24' : '#4b5563'} fill={i <= Math.round(value) ? '#fbbf24' : 'none'} />)}
    </V>
  );
}

async function call(method: 'GET' | 'PATCH', body?: unknown) {
  const res = await dashFetch('/api/dashboard/reviews', { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Prijavite se ponovo.');
  if (!res.ok) throw new Error(json.error || 'Pokušajte ponovo.');
  return json;
}

export default function ReviewsPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const cachedRev = cachedJson<{ reviews?: Review[]; average?: number; count?: number }>('/api/dashboard/reviews');
  const [reviews, setReviews] = useState<Review[]>(cachedRev?.reviews || []);
  const [avg, setAvg] = useState({ average: cachedRev?.average || 0, count: cachedRev?.count || 0 });
  const [loading, setLoading] = useState(!cachedRev);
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
      setReplyFor(null); setReportFor(null); setText('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Pokušajte ponovo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">Recenzije</T>
        <T cls="mt-1 text-sm text-slate-400">
          Ocjene klijenata koji su imali termin. Vide se na dnu vaše stranice{business.slug ? <T> (<T cls="text-blue-300 underline" onPress={() => router.push(`/firma/${business.slug}` as any)}>otvori</T>)</T> : null}.
        </T>
      </V>

      <V cls={`${PANEL} flex flex-row flex-wrap items-center gap-5`}>
        <V>
          <T cls="text-4xl font-extrabold text-white">{avg.count ? avg.average.toFixed(1).replace('.', ',') : '–'}</T>
          <Stars value={avg.average} />
        </V>
        <V cls="min-w-0 flex-1" style={{ minWidth: 200 }}>
          <T cls="text-sm text-slate-400">{avg.count ? `${count(avg.count, 'recenzija', 'recenzije', 'recenzija')} na vašoj stranici.` : 'Još nema recenzija.'}</T>
          <T cls="mt-1 text-xs text-slate-500">Nakon termina klijent na vašoj stranici dobije mogućnost da vas ocijeni. Lošu recenziju ne možete obrisati, ali možete javno odgovoriti ili je prijaviti ako je neprimjerena ili lažna.</T>
        </V>
      </V>

      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-3"><T cls="text-sm text-red-200">{error}</T></V> : null}
      {loading ? <T cls="text-sm text-slate-500">Učitavanje...</T> : null}

      {reviews.map((r) => (
        <V key={r.id} cls={`${PANEL} ${r.status === 'hidden' ? 'opacity-50' : ''}`}>
          <V cls="flex flex-row flex-wrap items-center justify-between gap-2">
            <V>
              <T cls="text-sm font-semibold text-white">{r.author_name}</T>
              <T cls="text-xs text-slate-500">{fmt(r.created_at)}</T>
            </V>
            <Stars value={r.rating} />
          </V>
          {r.comment ? <T cls="mt-3 text-sm leading-relaxed text-slate-300">{r.comment}</T> : null}
          {r.status === 'reported' ? <V cls="mt-3 rounded-lg bg-amber-500/10 px-3 py-2"><T cls="text-xs text-amber-200">Prijavljeno administratoru: {r.report_reason}</T></V> : null}
          {r.status === 'hidden' ? <V cls="mt-3 rounded-lg bg-white/5 px-3 py-2"><T cls="text-xs text-slate-400">Administrator je sakrio ovu recenziju.</T></V> : null}
          {r.owner_reply && replyFor !== r.id ? (
            <V cls="mt-3 rounded-lg border-l-2 border-blue-500/50 bg-white/[0.03] px-3 py-2">
              <T cls="text-[11px] font-bold uppercase tracking-wider text-blue-300">Vaš odgovor</T>
              <T cls="mt-1 text-sm text-slate-300">{r.owner_reply}</T>
            </V>
          ) : null}

          {r.status !== 'hidden' ? (replyFor === r.id || reportFor === r.id ? (
            <V cls="mt-3 gap-2">
              <Input value={text} onChangeText={setText} multiline textAlignVertical="top" maxLength={replyFor ? 1000 : 500}
                placeholder={replyFor ? 'Vaš javni odgovor (vidi se ispod recenzije)' : 'Zašto je recenzija neprimjerena ili lažna?'}
                cls="min-h-[80px] w-full rounded-lg bg-white/[0.05] px-3 py-2.5 text-base text-white" />
              <V cls="flex flex-row gap-2">
                <P disabled={busy || (!replyFor && !text.trim())} onPress={() => void save(replyFor ? { id: r.id, action: 'reply', reply: text } : { id: r.id, action: 'report', reason: text })}
                  cls={`rounded-lg bg-blue-500 px-4 py-2 ${busy || (!replyFor && !text.trim()) ? 'opacity-50' : ''}`}>
                  <T cls="text-xs font-semibold text-white">{busy ? 'Čuvanje...' : replyFor ? (text.trim() ? 'Objavi odgovor' : 'Ukloni odgovor') : 'Pošalji prijavu'}</T>
                </P>
                <P onPress={() => { setReplyFor(null); setReportFor(null); setText(''); }} cls="rounded-lg border border-white/10 px-4 py-2"><T cls="text-xs font-semibold text-slate-300">Odustani</T></P>
              </V>
            </V>
          ) : (
            <V cls="mt-3 flex flex-row flex-wrap gap-2">
              <P onPress={() => { setReplyFor(r.id); setReportFor(null); setText(r.owner_reply || ''); }} cls="rounded-lg border border-blue-500/40 px-3 py-1.5"><T cls="text-xs font-semibold text-blue-300">{r.owner_reply ? 'Izmijeni odgovor' : 'Odgovori'}</T></P>
              {r.status !== 'reported' ? <P onPress={() => { setReportFor(r.id); setReplyFor(null); setText(''); }} cls="rounded-lg border border-white/10 px-3 py-1.5"><T cls="text-xs font-semibold text-slate-400">Prijavi</T></P> : null}
            </V>
          )) : null}
        </V>
      ))}
    </ScrollView>
  );
}
