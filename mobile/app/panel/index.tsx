import { count, plural } from '../../src/plural';
import NotifyCard from '../../src/NotifyCard';
import FreeSlots, { type SlotRes } from '../../src/panel/FreeSlots';
import LastMinute from '../../src/panel/LastMinute';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView } from 'react-native';
import { router } from 'expo-router';
import Icon, { type IconName } from '../../src/Icon';
import { P, T, V, LG } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { panelModeOf } from '../../src/shared/panelMode';
import { canCompleteNow } from '../../src/shared/reservationFlow';
import { categoryOf } from '../../src/shared/catalog';
import { businessLogo } from '../../src/shared/partnerLogos';
import { longToday, monthShort, shortDateTime, timeOf, weekdayShort } from '../../src/panel/dates';
import { JobsHome, StayHome } from '../../src/panel/homes';
import { BookingLinkCard, JobsSummaryCard, MonthlyGoal } from '../../src/panel/cards';
import { usePref } from '../../src/panel/prefs';
import { useLocalSearchParams } from 'expo-router';
import { useAccent } from '../../src/panel/theme';
import { parsePrice } from '../../src/panel/price';
import { CountUp, GrowBar, GrowFill, useEntry } from '../../src/panel/anim';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Kontrolna ploča (Danas): prepisano iz app/dashboard/page.tsx (TerminiHome).

type Res = { id: string; user_id?: string | null; customer_name: string | null; customer_phone: string | null; customer_email: string | null; service_name: string | null; reservation_date: string | null; status: string | null; price: string | number | null };
type NewStatus = 'Potvrđeno' | 'Završeno' | 'Otkazano';

const norm = (v: unknown) => String(v ?? '').trim().toLocaleLowerCase('bs').replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '');
const isCancelled = (v: unknown) => ['otkazano', 'cancelled', 'canceled', 'isteklo', 'expired'].includes(norm(v));
const isCompleted = (v: unknown) => ['zavrseno', 'completed', 'finished'].includes(norm(v));
const isConfirmed = (v: unknown) => ['potvrdjeno', 'confirmed'].includes(norm(v));
const isOpen = (v: unknown) => !isCancelled(v) && !isCompleted(v);
const localKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateKey = (v: string | null) => { if (!v) return ''; const d = new Date(v); return Number.isNaN(d.getTime()) ? v.slice(0, 10) : localKey(d); };
function waNumber(phone: string | null) {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `387${digits.slice(1)}`;
  return digits;
}
const money = (a: number) => `${a.toLocaleString('bs-BA', { maximumFractionDigits: 2 })} KM`;
const trendOf = (c: number, p: number) => (p >= 5 ? Math.round(((c - p) / p) * 100) : null);
const greeting = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? 'Dobro jutro' : h >= 11 && h < 18 ? 'Dobar dan' : 'Dobro veče'; };
// Verzija 2 (odobrena): mirne kartice bez sjaja, tanka crta u boji, brojevi i stupci se pune pri ulasku.
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';

function Title({ title, hint }: { title: string; hint?: React.ReactNode }) {
  return (
    <V cls="mb-3 flex flex-row items-center justify-between gap-3">
      <T cls="text-[15px] font-semibold text-white">{title}</T>
      {hint}
    </V>
  );
}
function Trend({ value }: { value: number | null }) {
  if (value === null) return null;
  const tone = value > 0 ? 'text-emerald-400' : value < 0 ? 'text-red-400' : 'text-slate-400';
  return <T cls={`mt-0.5 text-xs font-semibold ${tone}`}>{value > 0 ? '+' : value < 0 ? '−' : ''}{Math.abs(value)}% od prošlog mjeseca</T>;
}
// " · za 25 min" / " · za 2 h" kad je termin danas i uskoro; inače prazno.
function untilText(d: Date) {
  const min = Math.round((d.getTime() - Date.now()) / 60000);
  if (min < 0 || min >= 12 * 60) return '';
  if (min === 0) return ' · sada';
  return min < 60 ? ` · za ${min} min` : ` · za ${Math.floor(min / 60)} h`;
}

function Num({ label, value, entry, loading, tone = 'text-white', format, size = 'text-2xl' }: { label: string; value: number; entry: number; loading: boolean; tone?: string; format?: (n: number) => string; size?: string }) {
  return (
    <V cls="min-w-0">
      <T cls="text-xs text-slate-500">{label}</T>
      {loading ? <V cls="mt-1 h-7 w-20 rounded-md bg-white/10" /> : <CountUp value={value} entry={entry} format={format} cls={`mt-0.5 ${size} font-bold ${tone}`} />}
    </V>
  );
}
function StatusBadge({ status }: { status: string }) {
  const [b, bg, c] = isCancelled(status) ? ['border-red-500/25', 'bg-red-500/10', 'text-red-300'] : isCompleted(status) ? ['border-blue-500/25', 'bg-blue-500/10', 'text-blue-300'] : isConfirmed(status) ? ['border-emerald-500/25', 'bg-emerald-500/10', 'text-emerald-300'] : ['border-amber-500/25', 'bg-amber-500/10', 'text-amber-300'];
  return <V cls={`shrink-0 rounded-full border px-2.5 py-1 ${b} ${bg}`}><T cls={`text-[11px] font-semibold ${c}`}>{status}</T></V>;
}
function Bars({ items, entry, height }: { items: { key: string; label: string; value: number; on: boolean; text?: string }[]; entry: number; height: number }) {
  const max = Math.max(...items.map((i) => i.value), 0);
  return (
    <V cls="flex flex-row gap-1.5" style={{ height }}>
      {items.map((d) => (
        <V key={d.key} cls="min-w-0 flex-1 items-center gap-1">
          <V cls="w-full flex-1 justify-end">
            {d.value > 0 ? (
              <GrowBar pct={Math.max((d.value / max) * 100, 6)} entry={entry}>
                <V cls={`flex-1 rounded-t-md ${d.on ? 'bg-blue-500' : 'bg-gray-800'}`} />
              </GrowBar>
            ) : <V cls="h-0.5 w-full rounded-full bg-gray-800" />}
          </V>
          <T cls={`text-[11px] ${d.on ? 'font-semibold text-white' : 'text-slate-500'}`}>{d.label}</T>
          {d.text !== undefined ? <T cls="text-[11px] text-slate-400">{d.text}</T> : null}
        </V>
      ))}
    </V>
  );
}
function Fill({ pct, entry }: { pct: number; entry: number }) {
  return (
    <V cls="h-1.5 overflow-hidden rounded-full bg-gray-800">
      <GrowFill pct={pct} entry={entry}><V cls="flex-1 rounded-full bg-blue-500" /></GrowFill>
    </V>
  );
}

const ACTION = 'min-h-10 w-[48.5%] flex-row items-center justify-center gap-1.5 rounded-lg border px-3';
function Row({ res, mode, busy, onStatus }: { res: Res; mode: 'upcoming' | 'pending'; busy: boolean; onStatus: (id: string, s: NewStatus) => void }) {
  const A = useAccent();
  const d = new Date(res.reservation_date as string);
  const wa = waNumber(res.customer_phone);
  return (
    <V cls="rounded-[10px] border border-white/[0.05] p-3">
      <V cls="flex flex-row items-center gap-3">
        <V cls="h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.04]">
          <T cls="text-base font-bold leading-none text-white">{d.getDate()}</T>
          <T cls="mt-0.5 text-[10px] text-slate-500">{monthShort(d)}</T>
        </V>
        <V cls="min-w-0 flex-1">
          <T cls="text-sm font-semibold text-white" numberOfLines={1}>{res.customer_name || 'Klijent'}</T>
          <T cls="text-xs text-slate-400" numberOfLines={1}>{timeOf(d)} · {res.service_name || 'Usluga'}</T>
        </V>
      </V>
      <V cls="mt-3 flex flex-row flex-wrap justify-between gap-y-2">
        {mode === 'upcoming' ? (
          <>
            {!isConfirmed(res.status) ? <P disabled={busy} onPress={() => onStatus(res.id, 'Potvrđeno')} cls={`${ACTION} border-emerald-500/30 bg-emerald-600/15`}><Icon name="check" size={14} color="#6ee7b7" /><T cls="text-xs font-semibold text-emerald-300">Potvrdi</T></P> : null}
            {res.customer_phone ? <P onPress={() => Linking.openURL(`tel:${res.customer_phone!.replace(/\s/g, '')}`)} cls={`${ACTION} border-white/10`}><Icon name="phone" size={14} color={A.b400} /><T cls="text-xs font-semibold text-slate-200">Nazovi</T></P> : null}
            {wa ? <P onPress={() => Linking.openURL(`https://wa.me/${wa}`)} cls={`${ACTION} border-white/10`}><Icon name="message" size={14} color="#34d399" /><T cls="text-xs font-semibold text-slate-200">WhatsApp</T></P> : null}
            {wa ? <P onPress={() => Linking.openURL(`viber://chat?number=%2B${wa}`)} cls={`${ACTION} border-white/10`}><Icon name="message" size={14} color="#a78bfa" /><T cls="text-xs font-semibold text-slate-200">Viber</T></P> : null}
          </>
        ) : (
          <P disabled={busy} onPress={() => onStatus(res.id, 'Završeno')} cls={`${ACTION} border-blue-500/30 bg-blue-600/15`}><Icon name="check" size={14} color={A.b300} /><T cls="text-xs font-semibold text-blue-300">Završi</T></P>
        )}
        <P disabled={busy} onPress={() => onStatus(res.id, 'Otkazano')} cls={`${ACTION} border-red-500/30 bg-red-600/10`}><Icon name="cancel" size={14} color="#fca5a5" /><T cls="text-xs font-semibold text-red-300">Otkaži</T></P>
      </V>
    </V>
  );
}

// Zadnji podaci kontrolne ploče (po firmi): ekran se otvori odmah pun, a svježi podaci stignu tiho.
type DashData = { business: Record<string, any>; reservations: Res[]; serviceCount: number };
const dashMemory: Record<string, DashData> = {};
const dashKey = (id: string) => `poslo-dash-cache:${id}`;

export function TerminiHome({ view = 'home' }: { view?: 'home' | 'stats' }) {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const entry = useEntry();
  const { business: ctxBiz, ownerName } = useBusiness();
  const cached = dashMemory[ctxBiz.id] || cachedJson<DashData>('/api/dashboard');
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [reservations, setReservations] = useState<Res[]>(cached?.reservations || []);
  const [serviceCount, setServiceCount] = useState(cached?.serviceCount || 0);
  const [biz, setBiz] = useState<Record<string, any>>(cached?.business || {});
  const apply = useCallback((d: DashData) => {
    setBiz(d.business || {});
    setReservations(d.reservations || []);
    setServiceCount(d.serviceCount || 0);
  }, []);
  const [chartMode, setChartMode] = useState<'bookings' | 'revenue'>('bookings');
  const [busyId, setBusyId] = useState('');
  const jobsEnabled = ctxBiz.jobs_enabled;
  const [jobsRevenue, setJobsRevenue] = useState(0);
  const params = useLocalSearchParams<{ dobrodoslica?: string }>();
  const [welcome, setWelcome] = useState(!!params.dobrodoslica);
  const [bookingLink, setBookingLink] = usePref(`poslo-booking-link:${ctxBiz.id}`);

  const load = useCallback(async () => {
    try {
      const res = await dashFetch('/api/dashboard');
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Podatke nije moguće učitati.');
      const fresh: DashData = { business: d.business || {}, reservations: d.reservations || [], serviceCount: d.serviceCount || 0 };
      dashMemory[ctxBiz.id] = fresh;
      AsyncStorage.setItem(dashKey(ctxBiz.id), JSON.stringify(fresh)).catch(() => {});
      apply(fresh);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Podatke nije moguće učitati.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [ctxBiz.id, apply]);
  useEffect(() => {
    // Prvo zadnji spremljeni podaci s telefona (ako ih nema u memoriji), pa odmah svježi sa servera.
    if (!dashMemory[ctxBiz.id]) {
      AsyncStorage.getItem(dashKey(ctxBiz.id)).then((raw) => {
        if (!raw || dashMemory[ctxBiz.id]) return;
        try { const d = JSON.parse(raw) as DashData; apply(d); setLoading(false); } catch {}
      }).catch(() => {});
    }
    void load();
  }, [load, ctxBiz.id, apply]);

  const doStatus = async (id: string, status: NewStatus) => {
    setBusyId(id); setError('');
    try {
      const res = await dashFetch('/api/dashboard/reservations', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) });
      const r = await res.json();
      if (!res.ok) throw new Error(r.error || 'Status nije moguće promijeniti.');
      setReservations((cur) => cur.map((x) => (x.id === id ? { ...x, status } : x)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Status nije moguće promijeniti.');
    } finally {
      setBusyId('');
    }
  };
  const updateStatus = (id: string, status: NewStatus) => {
    if (status === 'Otkazano') Alert.alert('Sigurno želite otkazati ovaj termin?', '', [{ text: 'Ne', style: 'cancel' }, { text: 'Otkaži', style: 'destructive', onPress: () => doStatus(id, status) }]);
    else void doStatus(id, status);
  };

  const data = useMemo(() => {
    const now = new Date();
    const today = localKey(now);
    const month = today.slice(0, 7);
    const pd = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}`;
    const revenueOf = (items: Res[]) => items.reduce((s, r) => s + (isCompleted(r.status) ? parsePrice(r.price) : 0), 0);
    const todayItems = reservations.filter((r) => dateKey(r.reservation_date) === today);
    // "Ovaj mjesec" ne broji otkazane; poređenje s prošlim mjesecom gleda iste dane (1. do danas).
    const monthItems = reservations.filter((r) => !isCancelled(r.status) && dateKey(r.reservation_date).slice(0, 7) === month);
    const monthToDate = monthItems.filter((r) => Number(dateKey(r.reservation_date).slice(8, 10)) <= now.getDate());
    const prevItems = reservations.filter((r) => { if (isCancelled(r.status)) return false; const k = dateKey(r.reservation_date); return k.slice(0, 7) === prevMonth && Number(k.slice(8, 10)) <= now.getDate(); });
    const people = (items: Res[]) => new Set(items.map((r) => String(r.user_id || r.customer_email || r.customer_phone || r.customer_name || '').trim().toLocaleLowerCase('bs')).filter(Boolean)).size;
    const withDate = reservations.filter((r) => Boolean(r.reservation_date) && !Number.isNaN(new Date(r.reservation_date as string).getTime()));
    const time = (r: Res) => new Date(r.reservation_date as string).getTime();
    const upcoming = withDate.filter((r) => isOpen(r.status) && time(r) >= now.getTime()).sort((a, b) => time(a) - time(b));
    const pending = withDate.filter((r) => isOpen(r.status) && time(r) < now.getTime()).sort((a, b) => time(b) - time(a));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now); d.setDate(now.getDate() - (6 - i));
      const key = localKey(d);
      const items = reservations.filter((r) => dateKey(r.reservation_date) === key);
      return { key, label: weekdayShort(d), isToday: key === today, count: items.filter((r) => !isCancelled(r.status)).length, revenue: revenueOf(items) };
    });
    const active = reservations.filter((r) => !isCancelled(r.status));
    const sm = new Map<string, { name: string; count: number; revenue: number }>();
    active.forEach((r) => { const name = r.service_name || 'Usluga'; const e = sm.get(name) || { name, count: 0, revenue: 0 }; e.count += 1; e.revenue += isCompleted(r.status) ? parsePrice(r.price) : 0; sm.set(name, e); });
    const topServices = [...sm.values()].sort((a, b) => b.count - a.count).slice(0, 5);
    const wc = Array(7).fill(0) as number[];
    const hc = new Map<number, number>();
    active.forEach((r) => {
      if (!r.reservation_date || Number.isNaN(new Date(r.reservation_date).getTime())) return;
      const d = new Date(r.reservation_date); wc[d.getDay()] += 1;
      if (r.reservation_date.includes('T')) hc.set(d.getHours(), (hc.get(d.getHours()) || 0) + 1);
    });
    const weekdays = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ label: ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'][i], count: wc[i] }));
    const bestHour = [...hc.entries()].sort((a, b) => b[1] - a[1])[0];
    const cancelled = reservations.filter((r) => isCancelled(r.status)).length;
    const revenueMonth = revenueOf(monthItems);
    return {
      today: todayItems.length,
      todayList: todayItems.filter((r) => !isCancelled(r.status) && r.reservation_date && !Number.isNaN(new Date(r.reservation_date).getTime())).sort((a, b) => time(a) - time(b)),
      month: monthItems.length, completed: reservations.filter((r) => isCompleted(r.status)).length, cancelled,
      cancelRate: reservations.length ? Math.round((cancelled / reservations.length) * 100) : 0, customers: people(reservations), customersMonth: people(monthItems),
      revenueToday: revenueOf(todayItems), revenueMonth, revenueTotal: revenueOf(reservations),
      monthTrend: trendOf(monthToDate.length, prevItems.length), revenueTrend: trendOf(revenueMonth, revenueOf(prevItems)),
      upcoming, pending, days, topServices, weekdays, bestHour, recent: reservations.slice(0, 5),
    };
  }, [reservations]);

  const name = biz.name || ctxBiz.name;
  const greetingName = ownerName && !ownerName.includes('@') ? ownerName.split(/\s+/)[0] : name;
  const next = data.upcoming[0];
  const chartValues = data.days.map((d) => (chartMode === 'bookings' ? d.count : d.revenue));
  const chartMax = Math.max(...chartValues, 0);
  const chartTotal = chartValues.reduce((a, b) => a + b, 0);
  const todayLabel = longToday();
  const topMax = Math.max(...data.topServices.map((s) => s.count), 1);
  const weekdayMax = Math.max(...data.weekdays.map((d) => d.count), 0);
  const checklist = [
    { label: 'Dodajte logo', hint: 'Prikazuje se na vašoj stranici, u katalogu i na QR posteru.', done: Boolean(businessLogo(biz.logo_url, biz.slug)), href: '/panel/settings' },
    { label: 'Dodajte usluge i cijene', hint: 'Klijenti biraju iz vašeg cjenovnika.', done: serviceCount > 0, href: '/panel/services' },
    { label: 'Postavite radno vrijeme', hint: 'Početak, kraj i radni dani.', done: Boolean(biz.work_start && biz.work_end && (biz.work_days || []).length > 0), href: '/panel/settings' },
    { label: 'Upišite telefon i adresu', hint: 'Da vas klijenti lako pronađu i nazovu.', done: Boolean(biz.phone && biz.address), href: '/panel/settings' },
    { label: 'Primite prvu rezervaciju', hint: 'Pojavit će se na ovoj ploči čim stigne.', done: reservations.length > 0, href: '/panel/reservations' },
  ];
  const doneCount = checklist.filter((i) => i.done).length;
  const quick: { href: string; label: string; icon: IconName }[] = [
    { href: '/panel/services', label: 'Usluge', icon: 'tag' },
    { href: '/panel/obavijesti', label: 'Obavijesti', icon: 'message' },
    { href: '/panel/qr-poster', label: 'QR poster', icon: 'qr' },
  ];
  const nextIndex = data.todayList.findIndex((r) => new Date(r.reservation_date as string).getTime() >= Date.now());

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 12 }} refreshControl={<RefreshControl progressViewOffset={topSpace} refreshing={refreshing} tintColor={A.b500} onRefresh={() => { setRefreshing(true); void load(); }} />}>
      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">{error}</T></V> : null}

      {jobsEnabled && view === 'stats' ? <JobsSummaryCard onRevenue={setJobsRevenue} /> : null}
      {welcome && view === 'home' ? (
        <V cls="rounded-[14px] border border-emerald-500/30 bg-emerald-500/10 p-4">
          <V cls="flex flex-row items-start justify-between gap-4">
            <V cls="flex-1">
              <T display cls="text-lg font-bold text-white">Dobro došli u POSLO ONE!</T>
              <T cls="mt-1 text-sm leading-relaxed text-emerald-100/90">Vaša stranica je već aktivna, a prvih 30 dana je besplatno. Prođite kroz korake ispod: logo, usluge s cijenama i radno vrijeme. Čim dodate prvu uslugu, pojavite se i u katalogu.</T>
            </V>
            <P onPress={() => setWelcome(false)} accessibilityLabel="Zatvori" cls="rounded-lg p-1"><Icon name="close" size={16} color="#a7f3d0" /></P>
          </V>
        </V>
      ) : null}

      {view === 'home' ? (<>
      {/* Pozdrav */}
      <V cls="px-0.5 pt-1">
        <T cls="text-xs text-slate-500">{todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)}</T>
        <T display cls="text-2xl font-bold tracking-tight text-white">{greetingName ? `${greeting()}, ${greetingName}` : greeting()}</T>
        <T cls="text-sm text-slate-400" numberOfLines={1}>{name}{biz.city ? ` · ${biz.city}` : ''}</T>
      </V>

      <NotifyCard kind="termini" />
      <FreeSlots reservations={reservations as unknown as SlotRes[]} onBooked={() => { void load(); }} />
      <LastMinute reservations={reservations as unknown as SlotRes[]} />

      {/* Sljedeći termin */}
      <V cls={PANEL} style={{ borderColor: A.b500 + '66' }}>
        <T cls="text-xs text-slate-500">{next ? `Sljedeći termin${untilText(new Date(next.reservation_date as string))}` : 'Sljedeći termin'}</T>
        {loading ? <V cls="mt-2 h-6 w-40 rounded bg-white/5" /> : next ? (
          <>
            <T cls="mt-1 text-lg font-bold text-white" numberOfLines={1}>{shortDateTime(new Date(next.reservation_date as string))} · {next.customer_name || 'Klijent'}</T>
            <T cls="text-sm text-slate-400" numberOfLines={1}>{next.service_name || 'Usluga'}</T>
          </>
        ) : <T cls="mt-1 text-sm text-slate-400">Nema zakazanih termina. Podijelite link ili QR poster.</T>}
        {next && !loading ? (
          <V cls="mt-3 flex flex-row gap-2">
            {next.customer_phone ? <P onPress={() => Linking.openURL(`tel:${next.customer_phone!.replace(/\s/g, '')}`)} cls="flex-1 items-center rounded-[10px] bg-white/[0.06] py-2.5"><T cls="text-xs font-semibold text-white">Pozovi</T></P> : null}
            {waNumber(next.customer_phone) ? <P onPress={() => Linking.openURL(`https://wa.me/${waNumber(next.customer_phone)}`)} cls="flex-1 items-center rounded-[10px] bg-white/[0.06] py-2.5"><T cls="text-xs font-semibold text-white">WhatsApp</T></P> : null}
            {canCompleteNow(next.reservation_date) ? <P disabled={busyId === next.id} onPress={() => updateStatus(next.id, 'Završeno' as NewStatus)} cls="flex-1 items-center rounded-[10px] py-2.5" style={{ backgroundColor: A.b500 }}><T cls="text-xs font-bold text-white">Završi</T></P> : null}
          </V>
        ) : null}
      </V>

      {/* Moj dan */}
      <V cls={PANEL}>
        <Title title={`Danas · ${loading ? '–' : data.todayList.length} ${plural(data.todayList.length, 'termin', 'termina', 'termina')}`} hint={<P onPress={() => router.replace('/panel/reservations')}><T cls="text-xs font-semibold" style={{ color: A.b400 }}>Kalendar ›</T></P>} />
        {loading ? <V cls="h-16 rounded-lg bg-white/5" /> : data.todayList.length === 0 ? (
          <V cls="items-center rounded-lg border border-dashed border-white/10 px-4 py-8">
            <T cls="text-center text-sm font-medium text-slate-300">Danas nema zakazanih termina</T>
            <T cls="mt-1 text-center text-xs text-slate-500">Podijelite link ili QR poster da klijenti zakažu sami.</T>
          </V>
        ) : data.todayList.map((res, index) => {
          const d = new Date(res.reservation_date as string);
          const past = d.getTime() < Date.now();
          const last = index === data.todayList.length - 1;
          const isNext = index === nextIndex;
          return (
            <V key={res.id} cls={`flex flex-row gap-3 ${last ? '' : 'pb-2.5'}`}>
              <T cls={`w-11 pt-2.5 text-right text-[13px] font-semibold ${past ? 'text-slate-500' : 'text-white'}`}>{timeOf(d)}</T>
              <V cls="items-center pt-3.5">
                <V cls={`h-2.5 w-2.5 rounded-full ${past ? 'bg-gray-700' : 'bg-blue-500'}`} />
                {!last ? <V cls="mt-1 w-px flex-1 bg-white/10" /> : null}
              </V>
              <V cls={`min-w-0 flex-1 rounded-[10px] border px-3 py-2.5 ${isNext ? 'border-blue-500/40 bg-white/[0.03]' : 'border-white/[0.05]'}`}>
                <V cls="flex flex-row items-center justify-between gap-2">
                  <T cls={`flex-1 text-sm font-semibold ${past ? 'text-slate-400' : 'text-white'}`} numberOfLines={1}>{res.customer_name || 'Klijent'}</T>
                  <StatusBadge status={res.status || 'Na čekanju'} />
                </V>
                <T cls="mt-0.5 text-xs text-slate-400" numberOfLines={1}>{isNext ? 'Sljedeći · ' : ''}{res.service_name || 'Usluga'}</T>
                {res.customer_phone ? <T cls="mt-0.5 text-xs text-blue-400" onPress={() => Linking.openURL(`tel:${res.customer_phone!.replace(/\s/g, '')}`)}>{res.customer_phone}</T> : null}
              </V>
            </V>
          );
        })}
      </V>

      {/* Brze radnje */}
      <V>
        <V cls="flex flex-row gap-2">
          {quick.map((a) => (
            <P key={a.href} onPress={() => router.replace(a.href as any)} cls="flex-1 items-center gap-1 rounded-[10px] border border-white/10 px-2 py-2.5">
              <Icon name={a.icon} size={16} color={A.b400} /><T cls="text-xs font-medium text-slate-200">{a.label}</T>
            </P>
          ))}
        </V>
      </V>

      </>) : null}
      {view === 'home' ? (<>
      {/* Lista za početak */}
      {!loading && doneCount < checklist.length ? (
        <V cls={PANEL}>
          <Title title="Pripremite biznis za prve klijente" hint={<T cls="text-sm font-bold text-blue-400">{Math.round((doneCount / checklist.length) * 100)}%</T>} />
          <T cls="-mt-2 mb-3 text-xs text-slate-500">{doneCount} od {checklist.length} koraka završeno</T>
          <Fill pct={Math.round((doneCount / checklist.length) * 100)} entry={entry} />
          <V cls="mt-3 gap-1">
            {checklist.map((item) => (
              <P key={item.label} onPress={() => router.replace(item.href as any)} cls="flex flex-row items-center gap-3 rounded-[8px] px-1 py-2">
                <V cls={`h-6 w-6 shrink-0 items-center justify-center rounded-full border ${item.done ? 'border-emerald-500/40 bg-emerald-500/15' : 'border-white/15'}`}>{item.done ? <Icon name="check" size={14} color="#34d399" /> : null}</V>
                <V cls="min-w-0 flex-1">
                  <T cls={`text-sm font-medium ${item.done ? 'text-slate-500 line-through' : 'text-white'}`}>{item.label}</T>
                  {!item.done ? <T cls="text-xs text-slate-400">{item.hint}</T> : null}
                </V>
              </P>
            ))}
          </V>
        </V>
      ) : null}

      {/* Treba zatvoriti */}
      {!loading && data.pending.length > 0 ? (
        <V cls={`${PANEL} border-amber-500/25`}>
          <Title title={`Treba zatvoriti (${data.pending.length})`} />
          <V cls="gap-2.5">{data.pending.slice(0, 6).map((r) => <Row key={r.id} res={r} mode="pending" busy={busyId === r.id} onStatus={updateStatus} />)}</V>
          {data.pending.length > 6 ? <P onPress={() => router.replace('/panel/reservations')} cls="mt-3"><T cls="text-xs font-medium text-blue-400">Još {data.pending.length - 6} u kalendaru</T></P> : null}
        </V>
      ) : null}

      </>) : null}
      {view === 'home' ? (
        <V>
          <T cls="mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Ovaj mjesec</T>
          <V cls="flex flex-row gap-2">
            {[{ l: 'Prihod', v: loading ? '–' : money(data.revenueMonth) }, { l: 'Termini', v: loading ? '–' : String(data.month) }, { l: 'Klijenti', v: loading ? '–' : String(data.customersMonth) }].map((x) => (
              <V key={x.l} cls={`${PANEL} flex-1 px-3 py-3`}><T cls="text-[11px] text-slate-500">{x.l}</T><T cls="mt-1 text-lg font-bold text-white" numberOfLines={1}>{x.v}</T></V>
            ))}
          </V>
          <P onPress={() => router.push('/panel/statistika' as any)} cls="mt-2 px-0.5 py-1"><T cls="text-xs font-semibold" style={{ color: A.b400 }}>Sva statistika ›</T></P>
        </V>
      ) : null}
      {view === 'stats' ? (<>
      {/* Prihod i rezervacije */}
      <V cls="flex flex-row gap-3">
        <V cls={`${PANEL} flex-1`}>
          <Num label="Prihod ovaj mjesec" value={data.revenueMonth} entry={entry} loading={loading} format={money} size="text-xl" />
          {!loading ? <Trend value={data.revenueTrend} /> : null}
        </V>
        <V cls={`${PANEL} flex-1`}>
          <Num label="Rezervacije ovaj mjesec" value={data.month} entry={entry} loading={loading} size="text-xl" />
          {!loading ? <Trend value={data.monthTrend} /> : null}
        </V>
      </V>

      {/* Zadnjih 7 dana */}
      <V cls={PANEL}>
        <Title title="Zadnjih 7 dana" hint={
          <V cls="flex flex-row rounded-full border border-white/10 p-0.5">
            {(['bookings', 'revenue'] as const).map((m) => (
              <P key={m} onPress={() => setChartMode(m)} cls={`rounded-full px-3 py-1 ${chartMode === m ? 'bg-blue-500' : ''}`}><T cls={`text-xs font-medium ${chartMode === m ? 'text-white' : 'text-slate-400'}`}>{m === 'bookings' ? 'Rezervacije' : 'Prihod'}</T></P>
            ))}
          </V>
        } />
        {loading ? <V cls="h-40 rounded-lg bg-white/5" /> : chartMax === 0 ? (
          <V cls="h-40 items-center justify-center rounded-lg border border-dashed border-white/10 px-4">
            <T cls="text-center text-sm font-medium text-slate-300">{chartMode === 'bookings' ? 'Još nema rezervacija u zadnjih 7 dana' : 'Još nema završenih termina s prihodom'}</T>
            <T cls="mt-1 text-center text-xs text-slate-500">Čim stigne prva rezervacija, ovdje ćete vidjeti kako posao raste.</T>
          </V>
        ) : (
          <>
            <T cls="mb-3 text-xs text-slate-500">Ukupno: <T cls="font-semibold text-white">{chartMode === 'bookings' ? chartTotal : money(chartTotal)}</T></T>
            <Bars entry={entry + (chartMode === 'bookings' ? 0 : 1000)} height={170} items={data.days.map((d, i) => ({ key: d.key, label: d.label, value: chartValues[i], on: d.isToday, text: chartValues[i] > 0 ? String(chartMode === 'bookings' ? chartValues[i] : Math.round(chartValues[i])) : '–' }))} />
          </>
        )}
      </V>

      {/* Poslovanje */}
      <V cls={PANEL}>
        <Title title="Poslovanje" />
        <V cls="flex flex-row flex-wrap gap-y-4">
          <V cls="w-1/2"><Num label="Prihod danas" value={data.revenueToday} entry={entry} loading={loading} format={money} size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Prihod ukupno" value={data.revenueTotal} entry={entry} loading={loading} format={money} size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Predstojeće" value={data.upcoming.length} entry={entry} loading={loading} size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Završene" value={data.completed} entry={entry} loading={loading} size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Otkazane" value={data.cancelled} entry={entry} loading={loading} tone="text-red-300" size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Stopa otkazivanja" value={data.cancelRate} entry={entry} loading={loading} format={(n) => `${Math.round(n)}%`} tone={data.cancelRate > 25 ? 'text-red-300' : 'text-white'} size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Klijenata" value={data.customers} entry={entry} loading={loading} size="text-lg" /></V>
          <V cls="w-1/2"><Num label="Usluga u cjenovniku" value={serviceCount} entry={entry} loading={loading} size="text-lg" /></V>
        </V>
      </V>

      {/* Najtraženije usluge */}
      <V cls={PANEL}>
        <Title title="Najtraženije usluge" />
        {loading ? <V cls="h-32 rounded-lg bg-white/5" /> : data.topServices.length === 0 ? (
          <T cls="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-xs text-slate-500">Čim stignu rezervacije, vidjet ćete šta se najviše traži.</T>
        ) : (
          <V cls="gap-3">
            {data.topServices.map((sv) => (
              <V key={sv.name}>
                <V cls="mb-1.5 flex flex-row items-baseline justify-between gap-3">
                  <T cls="flex-1 text-sm font-medium text-white" numberOfLines={1}>{sv.name}</T>
                  <T cls="text-xs text-slate-400">{sv.count}×{sv.revenue > 0 ? ` · ${money(sv.revenue)}` : ''}</T>
                </V>
                <Fill pct={(sv.count / topMax) * 100} entry={entry} />
              </V>
            ))}
          </V>
        )}
      </V>

      {/* Najjači dani */}
      <V cls={PANEL}>
        <Title title="Najjači dani" />
        {loading ? <V cls="h-32 rounded-lg bg-white/5" /> : weekdayMax === 0 ? (
          <T cls="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-xs text-slate-500">Nakon par rezervacija vidjet ćete koji su vam dani najjači.</T>
        ) : (
          <>
            <Bars entry={entry} height={110} items={data.weekdays.map((d) => ({ key: d.label, label: d.label, value: d.count, on: d.count === weekdayMax }))} />
            {data.bestHour ? <T cls="mt-3 border-t border-white/[0.06] pt-3 text-xs text-slate-400">Najtraženiji sat: <T cls="font-semibold text-white">{String(data.bestHour[0]).padStart(2, '0')}:00</T> ({count(data.bestHour[1], 'rezervacija', 'rezervacije', 'rezervacija')})</T> : null}
          </>
        )}
      </V>

      <MonthlyGoal revenue={jobsEnabled ? data.revenueMonth + jobsRevenue : data.revenueMonth} loading={loading} businessId={ctxBiz.id} />

      <BookingLinkCard link={bookingLink || (biz.slug || ctxBiz.slug ? `https://poslo.one/katalog/${biz.slug || ctxBiz.slug}` : '')} defaultLink={biz.slug || ctxBiz.slug ? `https://poslo.one/katalog/${biz.slug || ctxBiz.slug}` : ''} onSave={setBookingLink} />

      </>) : null}
    </ScrollView>
  );
}

export default function PanelHome() {
  const { business } = useBusiness();
  const mode = panelModeOf(categoryOf(business.category), business.jobs_enabled);
  if (mode === 'poslovi') return <JobsHome />;
  if (mode === 'smjestaj') return <StayHome />;
  return <TerminiHome />;
}
