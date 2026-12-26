import { count } from '../plural';
import React, { useMemo, useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import { router } from 'expo-router';
import Icon from '../Icon';
import NotifyCard from '../NotifyCard';
import { P, T, V, LG } from '../ui';
import { hexA } from '../tw';
import { cachedJson, dashFetch, useBusiness } from './business';
import { usePref } from './prefs';
import { useAccent } from './theme';
import { useStayData } from './stayData';
import { BookingLinkCard } from './cards';
import { STAGE_LABEL, num, stageOf, summarizeJobs, type JobRow, type JobStage } from '../shared/jobs';
import { addDays, dayKey, occupancyMap, stayRange, stayStats, type StayRes } from '../shared/stayStats';
import { CHECK_OUT_TIME, checkInTime } from '../shared/stay';
import { useBarSpace } from '../BottomBar';
import { useTopSpace } from '../lift';

// Kontrolne ploče za Poslove i Smještaj + kalendar zauzetosti:
// prepisano iz app/dashboard/_components/JobsHome.tsx, StayHome.tsx i OccupancyGrid.tsx.

const km = (n: number) => `${n.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';
const greeting = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? 'Dobro jutro' : h >= 11 && h < 18 ? 'Dobar dan' : 'Dobro veče'; };

function Hero({ title, sub, action, stats, loading }: { title: string; sub: string; action: React.ReactNode; stats: { label: string; value: string; hint: string; tone?: string }[]; loading: boolean }) {
  // Verzija 2: pozdrav bez kartice, ispod mirne kartice s brojevima.
  return (
    <V cls="gap-3">
      <V cls="px-0.5 pt-1">
        <T display cls="text-2xl font-bold tracking-tight text-white">{title}</T>
        <T cls="text-sm text-slate-400" numberOfLines={1}>{sub}</T>
      </V>
      {action}
      <V cls="flex flex-row flex-wrap justify-between gap-y-3">
        {stats.map((s) => (
          <V key={s.label} cls="w-[48.5%] rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
            <T cls="text-xs text-slate-500">{s.label}</T>
            <T cls={`mt-0.5 text-xl font-bold ${s.tone || 'text-white'}`} numberOfLines={1} adjustsFontSizeToFit>{loading ? '–' : s.value}</T>
            <T cls="mt-0.5 text-[11px] text-slate-400" numberOfLines={1}>{loading ? '' : s.hint}</T>
          </V>
        ))}
      </V>
    </V>
  );
}
function HeroButton({ icon, label, href }: { icon: 'briefcase' | 'calendar'; label: string; href: string }) {
  return (
    <P onPress={() => router.replace(href as any)} cls="min-h-11 flex-row items-center justify-center gap-2 rounded-[10px] bg-blue-500 px-5">
      <Icon name={icon} size={16} color="#fff" /><T cls="text-sm font-semibold text-white">{label}</T>
    </P>
  );
}
function LinkCard() {
  const { business } = useBusiness();
  const [link, setLink] = usePref(`poslo-booking-link:${business.id}`);
  const defaultLink = business.slug ? `https://poslo.one/katalog/${business.slug}` : '';
  return <BookingLinkCard link={link || defaultLink} defaultLink={defaultLink} onSave={setLink} />;
}

type Job = JobRow & { id: string; name?: string | null; phone?: string | null; service?: string | null; message?: string | null };
const PIPE: JobStage[] = ['new', 'contacted', 'offer', 'agreed', 'done'];
function ago(iso?: string | null) {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `prije ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `prije ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'jučer' : `prije ${count(d, 'dan', 'dana', 'dana')}`;
}

export function JobsHome() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const { business, ownerName } = useBusiness();
  const [jobs, setJobs] = useState<Job[] | null>(() => {
    const c = cachedJson<{ inquiries?: Job[] }>('/api/dashboard/inquiries');
    return Array.isArray(c?.inquiries) ? c!.inquiries! : null;
  });
  const [error, setError] = useState('');
  React.useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const res = await dashFetch('/api/dashboard/inquiries');
        const json = await res.json().catch(() => ({}));
        if (res.status === 401) throw new Error('Prijavite se ponovo.');
        if (!res.ok) throw new Error(json.error || 'Poslove nije moguće učitati.');
        if (!stop) setJobs(Array.isArray(json.inquiries) ? json.inquiries : []);
      } catch (e) {
        if (!stop) { setError(e instanceof Error ? e.message : 'Greška'); setJobs([]); }
      }
    })();
    return () => { stop = true; };
  }, []);
  const sum = useMemo(() => summarizeJobs(jobs || []), [jobs]);
  const byStage = useMemo(() => {
    const out: Record<string, Job[]> = {};
    for (const j of jobs || []) (out[stageOf(j)] ||= []).push(j);
    return out;
  }, [jobs]);
  const waiting = (byStage.new || []).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const loading = jobs === null;
  const first = (ownerName || '').trim().split(/\s+/)[0];
  const offerValue = (byStage.offer || []).reduce((s, j) => s + num(j.quote), 0);
  const stats = [
    { label: 'Novi upiti', value: String(byStage.new?.length || 0), hint: 'čekaju vaš odgovor', tone: (byStage.new?.length || 0) > 0 ? 'text-amber-300' : 'text-white' },
    { label: 'Ponude čekaju', value: String(byStage.offer?.length || 0), hint: offerValue ? `vrijednost ${km(offerValue)}` : 'poslane ponude' },
    { label: 'Dogovoreni poslovi', value: String(byStage.agreed?.length || 0), hint: sum.owed ? `klijenti duguju ${km(sum.owed)}` : 'u toku' },
    { label: 'Naplaćeno ovaj mjesec', value: km(sum.monthRevenue), hint: `čista zarada ${km(sum.monthProfit)}` },
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 12 }}>
      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">{error}</T></V> : null}
      <Hero title={first ? `${greeting()}, ${first}` : greeting()} sub={`${business.name}${business.city ? ` · ${business.city}` : ''}`} loading={loading} stats={stats}
        action={<HeroButton icon="briefcase" label="Otvori poslove" href="/panel/inquiries" />} />
      <V cls={PANEL}>
        <V cls="mb-3 flex flex-row items-center justify-between gap-3">
          <T cls="text-base font-semibold text-white">Čeka odgovor</T>
          <P onPress={() => router.replace('/panel/inquiries')}><T cls="text-xs font-semibold text-blue-300">Svi poslovi</T></P>
        </V>
        {loading ? <V cls="h-24 rounded-xl bg-white/[0.03]" /> : waiting.length === 0 ? (
          <V cls="rounded-xl bg-white/[0.03] p-4"><T cls="text-sm text-slate-400">Nema novih upita. Podijelite link firme da vam klijenti šalju upite.</T></V>
        ) : waiting.slice(0, 6).map((j, i) => (
          <V key={j.id} cls={`flex flex-row items-center gap-3 py-3 ${i > 0 ? 'border-t border-white/[0.06]' : ''}`}>
            <V cls="h-2 w-2 rounded-full bg-amber-400" />
            <V cls="min-w-0 flex-1">
              <T cls="text-sm font-semibold text-white" numberOfLines={1}>{j.name || 'Klijent'}{j.service ? ` · ${j.service}` : ''}</T>
              <T cls="text-xs text-slate-400" numberOfLines={1}>{ago(j.created_at)}{j.message ? ` · ${j.message}` : ''}</T>
            </V>
            {j.phone ? (
              <P onPress={() => Linking.openURL(`tel:${String(j.phone).replace(/[^\d+]/g, '')}`)} cls="min-h-9 flex-row items-center gap-1.5 rounded-lg bg-blue-500/15 px-3">
                <Icon name="phone" size={14} color={A.b300} /><T cls="text-xs font-semibold text-blue-300">Nazovi</T>
              </P>
            ) : null}
          </V>
        ))}
      </V>
      <V cls={PANEL}>
        <T cls="mb-3 text-base font-semibold text-white">Poslovi po fazama</T>
        <V cls="gap-1.5">
          {PIPE.map((st) => {
            const list = byStage[st] || [];
            const total = Math.max(1, (jobs || []).length);
            return (
              <P key={st} onPress={() => router.replace('/panel/inquiries')} cls="rounded-xl px-3 py-2.5">
                <V cls="flex flex-row items-center justify-between">
                  <T cls="text-sm font-medium text-slate-200">{STAGE_LABEL[st]}</T>
                  <T cls="text-sm font-bold text-white">{loading ? '–' : list.length}</T>
                </V>
                <V cls="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05]"><V cls="h-full rounded-full bg-blue-500" style={{ width: `${loading ? 0 : Math.round((list.length / total) * 100)}%` }} /></V>
              </P>
            );
          })}
        </V>
        <T cls="mt-3 text-xs text-slate-400">Ove godine: {count(sum.yearDone, 'završen posao', 'završena posla', 'završenih poslova')} · {km(sum.yearRevenue)} naplaćeno</T>
      </V>
      <LinkCard />
    </ScrollView>
  );
}

const DOW = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
const COLORS = ['bg-blue-500', 'bg-violet-500', 'bg-emerald-500', 'bg-pink-500', 'bg-cyan-500']; // bez narandžaste: ona znači "zaključano"
const weekday = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

export function OccupancyGrid({ rows, units, start, days, closed, today, onToggleClosed }: { rows: StayRes[]; units: string[]; start: string; days: number; closed: string[]; today: string; onToggleClosed?: (day: string) => void }) {
  const [picked, setPicked] = useState<StayRes | null>(null);
  const occ = useMemo(() => occupancyMap(rows), [rows]);
  const list = units.length ? units : [...occ.keys()];
  const keys = Array.from({ length: days }, (_, i) => addDays(start, i));
  const colorOf = useMemo(() => { const ids = new Map<StayRes, string>(); let n = 0; for (const r of rows) ids.set(r, COLORS[n++ % COLORS.length]); return ids; }, [rows]);
  const closedSet = new Set(closed);
  const range = picked ? stayRange(picked) : null;
  const COL = 30;
  const NAME = 112;
  return (
    <V>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <V cls="gap-y-1.5">
          <V cls="flex flex-row">
            <V style={{ width: NAME }} />
            {keys.map((k) => {
              const wd = weekday(k);
              return (
                <P key={k} disabled={!onToggleClosed} onPress={() => onToggleClosed?.(k)} cls={`items-center rounded-md py-1 ${k === today ? 'bg-blue-500/15' : ''}`} style={{ width: COL }}>
                  <T cls={`text-[11px] ${k === today ? 'text-blue-200' : wd === 0 || wd === 6 ? 'text-slate-300' : 'text-slate-400'}`}>{DOW[wd]}</T>
                  <T cls={`text-[11px] font-bold ${k === today ? 'text-blue-200' : wd === 0 || wd === 6 ? 'text-slate-300' : 'text-slate-400'}`}>{Number(k.slice(8, 10))}</T>
                </P>
              );
            })}
          </V>
          {list.length === 0 ? <T cls="py-6 text-center text-sm text-slate-400">Dodajte smještajne jedinice u "Smještajne jedinice".</T> : null}
          {list.map((unit) => {
            const nights = occ.get(unit);
            return (
              <V key={unit} cls="flex flex-row items-center">
                <T cls="pr-2 text-xs font-semibold text-slate-200" numberOfLines={1} style={{ width: NAME }}>{unit}</T>
                {keys.map((k) => {
                  const r = nights?.get(k);
                  const prev = nights?.get(addDays(k, -1));
                  const next = nights?.get(addDays(k, 1));
                  if (r) {
                    return <P key={k} onPress={() => setPicked(r)} cls={`h-7 ${colorOf.get(r) || 'bg-blue-500'} ${prev === r ? '' : 'ml-0.5 rounded-l-md'} ${next === r ? '' : 'mr-0.5 rounded-r-md'} opacity-90`} style={{ width: COL - (prev === r ? 0 : 2) - (next === r ? 0 : 2) }} />;
                  }
                  return <V key={k} cls={`mx-0.5 h-7 rounded-md ${closedSet.has(k) ? 'bg-amber-500/30' : 'bg-white/[0.04]'}`} style={{ width: COL - 4 }} />;
                })}
              </V>
            );
          })}
        </V>
      </ScrollView>
      <T cls="mt-3 text-[11px] text-slate-400">Obojeno: gosti (dodirnite za detalje) · Narandžasto: zaključano{onToggleClosed ? ' · Dodir na datum gore zaključava ili otključava cijeli dan' : ''}</T>
      {picked && range ? (
        <V cls="mt-3 flex flex-row flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white/[0.04] p-3">
          <T cls="text-sm font-semibold text-white">{picked.customer_name || 'Gost'}</T>
          <T cls="text-sm text-slate-300">{picked.service_name}</T>
          <T cls="text-sm text-slate-300">{range.checkIn.split('-').reverse().join('.')}. – {range.checkOut.split('-').reverse().join('.')}. · {count(range.nights, 'noć', 'noći', 'noći')}</T>
          {picked.price ? <T cls="text-sm text-blue-300">{String(picked.price)}</T> : null}
          {picked.customer_phone ? <T cls="text-sm font-semibold text-blue-300" onPress={() => Linking.openURL(`tel:${picked.customer_phone}`)}>{picked.customer_phone}</T> : null}
          <P onPress={() => setPicked(null)} cls="ml-auto"><T cls="text-xs text-slate-400">Zatvori</T></P>
        </V>
      ) : null}
    </V>
  );
}

const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar'];
const pretty = (k: string) => `${Number(k.slice(8, 10))}.${Number(k.slice(5, 7))}.`;

function GuestRow({ r, tag, tone, text, first }: { r: StayRes; tag: string; tone: string; text: string; first: boolean }) {
  const A = useAccent();
  const range = stayRange(r);
  return (
    <V cls={`flex flex-row items-center gap-3 py-2.5 ${first ? '' : 'border-t border-white/[0.06]'}`}>
      <V cls={`rounded-md px-2 py-0.5 ${tone}`}><T cls={`text-[11px] font-bold ${text}`}>{tag}</T></V>
      <V cls="min-w-0 flex-1">
        <T cls="text-sm font-semibold text-white" numberOfLines={1}>{r.customer_name || 'Gost'}</T>
        <T cls="text-xs text-slate-400" numberOfLines={1}>{r.service_name}{range ? ` · ${count(range.nights, 'noć', 'noći', 'noći')}` : ''}</T>
      </V>
      {r.customer_phone ? <P onPress={() => Linking.openURL(`tel:${r.customer_phone}`)} accessibilityLabel="Nazovi" cls="h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05]"><Icon name="phone" size={16} color={A.b300} /></P> : null}
    </V>
  );
}

export function StayHome() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const { business, ownerName } = useBusiness();
  const { rows, units, error } = useStayData(business.slug);
  const today = dayKey(new Date());
  const s = useMemo(() => stayStats(rows || [], units, today), [rows, units, today]);
  const loading = rows === null;
  const first = (ownerName || '').trim().split(/\s+/)[0];
  const month = MONTHS[Number(today.slice(5, 7)) - 1];
  const stats = [
    { label: 'Dolasci danas', value: String(s.arrivals.length), hint: s.arrivalsTomorrow.length ? `sutra ${s.arrivalsTomorrow.length}` : 'sutra nema' },
    { label: 'Odlasci danas', value: String(s.departures.length), hint: `odjava do ${CHECK_OUT_TIME}` },
    { label: `Popunjenost (${month})`, value: `${s.occupancy} %`, hint: `trenutno gostiju: ${s.inHouse}` },
    { label: `Zarada (${month})`, value: km(s.revenueMonth), hint: 'boravci s dolaskom ovaj mjesec' },
  ];
  const guests = [
    ...s.arrivals.map((r) => ({ r, tag: 'Dolazak', tone: 'bg-emerald-500/15', text: 'text-emerald-300' })),
    ...s.departures.map((r) => ({ r, tag: 'Odlazak', tone: 'bg-amber-500/15', text: 'text-amber-300' })),
    ...s.arrivalsTomorrow.map((r) => ({ r, tag: 'Sutra', tone: 'bg-blue-500/15', text: 'text-blue-300' })),
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 12 }}>
      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">{error}</T></V> : null}
      <NotifyCard kind="smjestaj" />
      <Hero title={first ? `${greeting()}, ${first}` : greeting()} sub={`${business.name}${business.city ? ` · ${business.city}` : ''}`} loading={loading} stats={stats}
        action={<HeroButton icon="calendar" label="Kalendar zauzetosti" href="/panel/kalendar" />} />
      <V cls={PANEL}>
        <V cls="mb-3 flex flex-row items-center justify-between gap-3">
          <T cls="text-base font-semibold text-white">Narednih 14 dana</T>
          <P onPress={() => router.replace('/panel/kalendar')}><T cls="text-xs font-semibold text-blue-300">Cijeli kalendar</T></P>
        </V>
        {loading ? <V cls="h-32 rounded-xl bg-white/[0.03]" /> : <OccupancyGrid rows={rows || []} units={s.units} start={today} days={14} closed={business.closed_dates} today={today} />}
      </V>
      <V cls={PANEL}>
        <T cls="mb-1 text-base font-semibold text-white">Danas i sutra</T>
        {loading ? <V cls="h-24 rounded-xl bg-white/[0.03]" /> : guests.length === 0 ? (
          <V cls="mt-2 rounded-xl bg-white/[0.03] p-4"><T cls="text-sm text-slate-400">Danas i sutra nema dolazaka ni odlazaka.</T></V>
        ) : guests.map((g, i) => <GuestRow key={i} r={g.r} tag={g.tag} tone={g.tone} text={g.text} first={i === 0} />)}
        {s.upcoming.length > 0 ? (
          <>
            <T cls="mt-4 text-xs font-semibold text-slate-400">Sljedeći gosti</T>
            {s.upcoming.slice(0, 4).map((r, i) => (
              <V key={i} cls={`flex flex-row items-center justify-between gap-3 py-2 ${i > 0 ? 'border-t border-white/[0.06]' : ''}`}>
                <T cls="flex-1 text-sm text-slate-200" numberOfLines={1}>{r.customer_name || 'Gost'} · {r.service_name}</T>
                <T cls="text-sm text-slate-400">{pretty(r.checkIn)} – {pretty(r.checkOut)}</T>
              </V>
            ))}
          </>
        ) : null}
      </V>
      <V cls={PANEL}>
        <T cls="mb-3 text-base font-semibold text-white">Prijava i odjava</T>
        {[['Prijava od', checkInTime(business.work_start)], ['Odjava do', CHECK_OUT_TIME], ['Smještajnih jedinica', String(s.units.length)]].map(([a, b], i) => (
          <V key={a} cls={`flex flex-row justify-between py-2.5 ${i > 0 ? 'border-t border-white/[0.06]' : ''}`}><T cls="text-sm text-slate-300">{a}</T><T cls="text-sm font-semibold text-white">{b}</T></V>
        ))}
        <P onPress={() => router.replace('/panel/settings')} cls="mt-3 self-start"><T cls="text-xs font-semibold text-blue-300">Promijeni vrijeme prijave</T></P>
      </V>
      <LinkCard />
    </ScrollView>
  );
}
