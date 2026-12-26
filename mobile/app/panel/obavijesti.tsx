import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { Input, P, T, V } from '../../src/ui';
import { count } from '../../src/plural';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { ANNOUNCEMENT_KINDS, KIND_LABELS, periodText, type AnnouncementKind } from '../../src/shared/announcements';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Obavijesti klijentima: isto kao app/dashboard/obavijesti/page.tsx (isti API).

type HistoryRow = { id: string; kind: AnnouncementKind; title: string; body: string; starts_on: string | null; ends_on: string | null; created_at: string; recipients: number; push_sent: number; email_sent: number };
type Overview = { recipients: number; reachable: number; push: number; email: number; history: HistoryRow[] };

const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const INPUT = 'w-full rounded-lg bg-white/[0.05] px-3 py-2.5 text-base text-white';
const fmt = (iso: string) => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`; };

// '24.12.2026' ili '24.12.2026.' -> '2026-12-24'; prazno -> null; neispravno -> 'x'
function toIso(v: string): string | null {
  const s = v.trim().replace(/\.$/, '');
  if (!s) return null;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (!m) return 'x';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

async function call(method: 'GET' | 'POST', body?: unknown) {
  const res = await dashFetch('/api/dashboard/announcements', { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Prijavite se ponovo.');
  if (!res.ok) throw new Error(json.error || 'Pokušajte ponovo.');
  return json;
}

export default function AnnouncementsScreen() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const [data, setData] = useState<Overview | null>(() => cachedJson<Overview>('/api/dashboard/announcements') || null);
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
    try { setData(await call('GET')); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Obavijesti nije moguće učitati.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const pick = (k: AnnouncementKind) => {
    setKind(k); setTitle(KIND_LABELS[k].title); setConfirm(false); setDone('');
    if (!KIND_LABELS[k].dates) { setStart(''); setEnd(''); }
  };

  const s = toIso(start);
  const e = toIso(end);
  const datesBad = s === 'x' || e === 'x';
  const meta = KIND_LABELS[kind];
  const period = datesBad ? '' : periodText({ starts_on: s, ends_on: e });
  const canSend = body.trim().length >= 3 && !busy && !datesBad && (data?.recipients ?? 0) > 0;

  const send = async () => {
    setBusy(true); setError('');
    try {
      const r = await call('POST', { kind, title, body, starts_on: s, ends_on: e });
      setDone(`Poslano: ${r.push_sent} na mobitel, ${r.email_sent} e-mailom (od ukupno ${count(r.recipients, 'klijenta', 'klijenta', 'klijenata')}).`);
      setBody(''); setConfirm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Slanje nije uspjelo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 16 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">Obavijesti klijentima</T>
        <T cls="mt-1 text-sm text-slate-400">{business.jobs_enabled ? 'Obavijest dobiju klijenti koji su kod vas rezervisali kroz aplikaciju. Klijentima iz upita se javite telefonom ili e-mailom.' : 'Javite svim klijentima koji su barem jednom rezervisali kod vas: godišnji odmor, zatvaranje, novo radno vrijeme i druge važne promjene.'}</T>
      </V>

      <V cls="flex flex-row gap-2">
        {[
          { l: 'Klijenti', v: data?.recipients, c: 'text-white' },
          { l: 'Na mobitel', v: data?.push, c: 'text-emerald-300' },
          { l: 'E-mailom', v: data?.email, c: 'text-blue-300' },
        ].map((x) => (
          <V key={x.l} cls={`${PANEL} flex-1`}>
            <T cls="text-xs text-slate-400">{x.l}</T>
            <T cls={`mt-1 text-2xl font-bold ${x.c}`}>{data ? String(x.v ?? 0) : '…'}</T>
          </V>
        ))}
      </V>

      <V cls={`${PANEL} gap-3`}>
        <T cls="text-sm font-semibold text-white">Šta želite javiti?</T>
        <V cls="flex flex-row flex-wrap gap-2">
          {ANNOUNCEMENT_KINDS.map((k) => (
            <P key={k} onPress={() => pick(k)} cls={`rounded-lg border px-3 py-2 ${kind === k ? 'border-blue-400 bg-blue-500/15' : 'border-white/10'}`}>
              <T cls={`text-sm ${kind === k ? 'text-white' : 'text-slate-300'}`}>{KIND_LABELS[k].label}</T>
            </P>
          ))}
        </V>

        <T cls="text-xs text-slate-400">Naslov</T>
        <Input value={title} onChangeText={setTitle} maxLength={120} cls={INPUT} />

        {meta.dates ? (
          <V cls="flex flex-row gap-2">
            <V cls="flex-1">
              <T cls="mb-1 text-xs text-slate-400">Od (npr. 24.12.2026)</T>
              <Input value={start} onChangeText={setStart} keyboardType="numbers-and-punctuation" placeholder="dd.mm.gggg" placeholderTextColor="#64748b" cls={INPUT} />
            </V>
            <V cls="flex-1">
              <T cls="mb-1 text-xs text-slate-400">Do</T>
              <Input value={end} onChangeText={setEnd} keyboardType="numbers-and-punctuation" placeholder="dd.mm.gggg" placeholderTextColor="#64748b" cls={INPUT} />
            </V>
          </V>
        ) : null}
        {datesBad ? <T cls="text-xs text-amber-300">Datum upišite kao dd.mm.gggg (npr. 24.12.2026).</T> : null}

        <T cls="text-xs text-slate-400">Tekst obavijesti</T>
        <Input value={body} onChangeText={setBody} multiline textAlignVertical="top" maxLength={1000} placeholder={meta.hint} placeholderTextColor="#64748b" cls={`${INPUT} min-h-[110px]`} />
        <T cls="text-right text-[11px] text-slate-500">{body.length}/1000</T>

        {body.trim().length >= 3 ? (
          <V cls="rounded-lg border border-white/10 bg-black/20 p-3">
            <T cls="text-[11px] uppercase tracking-wider text-slate-500">Pregled</T>
            <T cls="mt-1 font-semibold text-white">{title}{period ? ` (${period})` : ''}</T>
            <T cls="mt-1 text-sm text-slate-300">{body}</T>
          </V>
        ) : null}

        {error ? <T cls="text-sm text-red-300">{error}</T> : null}
        {done ? <T cls="text-sm text-emerald-300">{done}</T> : null}

        {!confirm ? (
          <P disabled={!canSend} onPress={() => setConfirm(true)} cls={`rounded-lg bg-blue-500 py-3 ${canSend ? '' : 'opacity-50'}`}>
            <T cls="text-center text-sm font-semibold text-white">{data && data.recipients === 0 ? 'Još nemate klijenata' : 'Pošalji obavijest'}</T>
          </P>
        ) : (
          <V cls="rounded-lg border border-amber-400/30 bg-amber-500/10 p-3">
            <T cls="text-sm text-amber-100">Obavijest će dobiti {count(data?.reachable ?? 0, 'klijent', 'klijenta', 'klijenata')} ({data?.push ?? 0} na mobitel, {data?.email ?? 0} e-mailom). Poslana obavijest se ne može povući.</T>
            <V cls="mt-3 flex flex-row gap-2">
              <P onPress={() => setConfirm(false)} cls="flex-1 rounded-lg border border-white/15 py-2.5"><T cls="text-center text-sm text-slate-200">Odustani</T></P>
              <P disabled={busy} onPress={() => void send()} cls={`flex-1 rounded-lg bg-blue-500 py-2.5 ${busy ? 'opacity-50' : ''}`}><T cls="text-center text-sm font-semibold text-white">{busy ? 'Šaljem…' : 'Da, pošalji svima'}</T></P>
            </V>
          </V>
        )}
        <T cls="text-[11px] text-slate-500">Obavijesti služe samo za važne informacije o radu firme, ne za reklame. Svaki klijent se može odjaviti od obavijesti vaše firme.</T>
      </V>

      <V cls={PANEL}>
        <T cls="text-sm font-semibold text-white">Poslane obavijesti</T>
        {!data ? <T cls="mt-2 text-sm text-slate-500">Učitavam…</T> : data.history.length === 0 ? <T cls="mt-2 text-sm text-slate-500">Još niste poslali nijednu obavijest.</T> : data.history.map((h) => (
          <V key={h.id} cls="mt-3 border-t border-white/[0.06] pt-3">
            <T cls="font-medium text-white">{h.title}{periodText(h) ? ` (${periodText(h)})` : ''}</T>
            <T cls="mt-1 text-sm text-slate-400" numberOfLines={2}>{h.body}</T>
            <T cls="mt-1 text-xs text-slate-500">{fmt(h.created_at)} · {h.push_sent} na mobitel · {h.email_sent} e-mailom</T>
          </V>
        ))}
      </V>
    </ScrollView>
  );
}
