import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Icon, { type IconName } from '../../src/Icon';
import { P, T, V } from '../../src/ui';
import { dashFetch, useBusiness } from '../../src/panel/business';
import { panelModeOf } from '../../src/shared/panelMode';
import { categoryOf } from '../../src/shared/catalog';
import { businessLogo } from '../../src/shared/partnerLogos';
import { fullDate, longToday, monthShort, shortDateTime, timeOf, weekdayShort } from '../../src/panel/dates';
import { JobsHome, StayHome } from '../../src/panel/homes';
import { BookingLinkCard, JobsSummaryCard, MonthlyGoal } from '../../src/panel/cards';
import { usePref } from '../../src/panel/prefs';
import { useLocalSearchParams } from 'expo-router';
import { useAccent } from '../../src/panel/theme';
import { hexA } from '../../src/tw';

// Kontrolna ploča (Danas): prepisano iz app/dashboard/page.tsx (TerminiHome).

type Res = { id: string; user_id?: string | null; customer_name: string | null; customer_phone: string | null; customer_email: string | null; service_name: string | null; reservation_date: string | null; status: string | null; price: string | number | null };
type NewStatus = 'Potvrđeno' | 'Završeno' | 'Otkazano';

function parsePrice(value: unknown) {
  let n = String(value ?? '').replace(/[^\d,.-]/g, '');
  if (n.includes(',')) n = n.replace(/\./g, '').replace(',', '.');
  else n = n.replace(/\.(?=\d{3}$)/, '');
  const p = Number.parseFloat(n);
  return Number.isFinite(p) ? p : 0;
}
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
const trendOf = (c: number, p: number) => (p > 0 ? Math.round(((c - p) / p) * 100) : null);
const greeting = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? 'Dobro jutro' : h >= 11 && h < 18 ? 'Dobar dan' : 'Dobro veče'; };
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.07] bg-gray-900/70 p-[22px]';

function PanelTitle({ icon, title, hint }: { icon: IconName; title: string; hint?: React.ReactNode }) {
  const A = useAccent();
  return (
    <V cls="mb-5 flex flex-row items-center justify-between gap-3">
      <V cls="flex flex-row items-center gap-2.5">
        <V cls="h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10"><Icon name={icon} size={16} color={A.b400} /></V>
        <T cls="text-[15px] font-semibold tracking-tight text-white">{title}</T>
      </V>
      {hint}
    </V>
  );
}
function Trend({ value }: { value: number | null }) {
  if (value === null) return null;
  const tone = value > 0 ? 'text-emerald-400' : value < 0 ? 'text-red-400' : 'text-slate-400';
  return <T cls={`text-xs font-semibold ${tone}`}>{'  '}{value > 0 ? '▲' : value < 0 ? '▼' : '•'} {Math.abs(value)}%</T>;
}
function Stat({ label, value, loading, tone = 'text-white', trend }: { label: string; value: string | number; loading: boolean; tone?: string; trend?: number | null }) {
  return (
    <V cls="min-w-0">
      <T cls="text-xs text-slate-400">{label}</T>
      {loading ? <V cls="mt-1 h-7 w-20 rounded-md bg-white/10" /> : (
        <T cls={`mt-1 text-2xl font-bold ${tone}`}>{value}{trend !== undefined ? <Trend value={trend} /> : null}</T>
      )}
    </V>
  );
}
function StatusBadge({ status }: { status: string }) {
  const [b, bg, c] = isCancelled(status) ? ['border-red-500/25', 'bg-red-500/10', 'text-red-300'] : isCompleted(status) ? ['border-blue-500/25', 'bg-blue-500/10', 'text-blue-300'] : isConfirmed(status) ? ['border-emerald-500/25', 'bg-emerald-500/10', 'text-emerald-300'] : ['border-amber-500/25', 'bg-amber-500/10', 'text-amber-300'];
  return <V cls={`shrink-0 rounded-full border px-2.5 py-1 ${b} ${bg}`}><T cls={`text-[11px] font-semibold ${c}`}>{status}</T></V>;
}
const ACTION = 'min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg border px-3';
function Row({ res, mode, busy, onStatus }: { res: Res; mode: 'upcoming' | 'pending'; busy: boolean; onStatus: (id: string, s: NewStatus) => void }) {
  const A = useAccent();
  const d = new Date(res.reservation_date as string);
  const wa = waNumber(res.customer_phone);
  return (
    <V cls="rounded-[10px] bg-white/[0.03] p-3">
      <V cls="flex flex-row items-center gap-3">
        <V cls="h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
          <T cls="text-base font-bold leading-none text-blue-300">{d.getDate()}</T>
          <T cls="mt-0.5 text-[10px] text-blue-300">{monthShort(d)}</T>
        </V>
        <V cls="min-w-0 flex-1">
          <T cls="text-sm font-semibold text-white" numberOfLines={1}>{res.customer_name || 'Klijent'}</T>
          <T cls="text-xs text-slate-400" numberOfLines={1}>{timeOf(d)} · {res.service_name || 'Usluga'}</T>
        </V>
      </V>
      <V cls="mt-3 flex flex-row flex-wrap gap-2">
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

function TerminiHome() {
  const A = useAccent();
  const { business: ctxBiz, ownerName } = useBusiness();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [reservations, setReservations] = useState<Res[]>([]);
  const [serviceCount, setServiceCount] = useState(0);
  const [biz, setBiz] = useState<Record<string, any>>({});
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
      if (!res.ok) throw new Error(d.error || 'Dashboard nije moguće učitati.');
      setBiz(d.business || {});
      setReservations(d.reservations || []);
      setServiceCount(d.serviceCount || 0);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Podatke nije moguće učitati.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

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
    const monthItems = reservations.filter((r) => dateKey(r.reservation_date).slice(0, 7) === month);
    const prevItems = reservations.filter((r) => { const k = dateKey(r.reservation_date); return k.slice(0, 7) === prevMonth && Number(k.slice(8, 10)) <= now.getDate(); });
    const customers = new Set(reservations.map((r) => String(r.user_id || r.customer_email || r.customer_phone || r.customer_name || '').trim().toLocaleLowerCase('bs')).filter(Boolean));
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
      cancelRate: reservations.length ? Math.round((cancelled / reservations.length) * 100) : 0, customers: customers.size,
      revenueToday: revenueOf(todayItems), revenueMonth, revenueTotal: revenueOf(reservations),
      monthTrend: trendOf(monthItems.length, prevItems.length), revenueTrend: trendOf(revenueMonth, revenueOf(prevItems)),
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
    { href: '/panel/customers', label: 'Klijenti', icon: 'users' },
    { href: '/panel/qr-poster', label: 'QR poster', icon: 'qr' },
  ];
  const nextIndex = data.todayList.findIndex((r) => new Date(r.reservation_date as string).getTime() >= Date.now());

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 48, gap: 20 }} refreshControl={<RefreshControl refreshing={refreshing} tintColor={A.b500} onRefresh={() => { setRefreshing(true); void load(); }} />}>
      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">{error}</T></V> : null}

      {jobsEnabled ? <JobsSummaryCard onRevenue={setJobsRevenue} /> : null}

      {welcome ? (
        <V cls="rounded-[14px] border border-emerald-500/30 bg-emerald-500/10 p-[22px]">
          <V cls="flex flex-row items-start justify-between gap-4">
            <V cls="flex-1">
              <T display cls="text-lg font-bold text-white">Dobro došli u POSLO ONE!</T>
              <T cls="mt-1 text-sm leading-relaxed text-emerald-100/90">Vaša stranica je već aktivna, a prvih 30 dana je besplatno. Prođite kroz korake ispod: logo, usluge s cijenama i radno vrijeme. Čim dodate prvu uslugu, pojavite se i u katalogu.</T>
            </V>
            <P onPress={() => setWelcome(false)} accessibilityLabel="Zatvori" cls="rounded-lg p-1"><Icon name="close" size={16} color="#a7f3d0" /></P>
          </V>
        </V>
      ) : null}

      {/* Pozdrav i sljedeći termin */}
      <V cls="overflow-hidden rounded-[14px] border border-blue-500/20">
        <LinearGradient colors={[hexA(A.b500, 0.24), A.g900]} start={{ x: 0, y: 0 }} end={{ x: 0.62, y: 0.62 }} style={{ padding: 22, gap: 24 }}>
          <V>
            <T cls="text-sm text-blue-300/80">{todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)}</T>
            <T display cls="mt-1 text-3xl font-bold tracking-tight text-white">{greetingName ? `${greeting()}, ${greetingName}` : greeting()}</T>
            <T cls="mt-1 text-sm text-slate-400">{loading ? '' : name}{biz.city ? ` · ${biz.city}` : ''}</T>
            <V cls="mt-6 flex flex-row flex-wrap items-end gap-x-8 gap-y-4">
              <V>
                <T cls="text-xs text-slate-400">Rezervacija danas</T>
                <T cls="mt-1 text-5xl font-bold text-white">{loading ? '–' : data.today}</T>
              </V>
              <V cls="min-w-0 flex-1 border-l border-white/10 pl-6">
                <T cls="text-xs text-slate-400">Sljedeći termin</T>
                {loading ? null : next ? (
                  <>
                    <T cls="mt-1 text-base font-semibold text-white" numberOfLines={1}>{shortDateTime(new Date(next.reservation_date as string))}</T>
                    <T cls="text-sm text-slate-400" numberOfLines={1}>{next.customer_name || 'Klijent'} · {next.service_name || 'Usluga'}</T>
                  </>
                ) : <T cls="mt-1 text-sm text-slate-400">Nema zakazanih termina. Podijelite link za rezervacije s klijentima.</T>}
              </V>
            </V>
          </V>
          <V cls="gap-2.5">
            <P onPress={() => router.replace('/panel/reservations')} cls="flex flex-row items-center justify-center gap-2 rounded-[11px] bg-blue-500 px-4 py-3">
              <Icon name="plus" size={16} color="#fff" /><T cls="text-sm font-semibold text-white">Upravljaj terminima</T>
            </P>
            <V cls="flex flex-row gap-2.5">
              {quick.map((a) => (
                <P key={a.href} onPress={() => router.replace(a.href as any)} cls="flex-1 items-center gap-1.5 rounded-[11px] border border-white/10 bg-white/[0.04] px-2 py-3">
                  <Icon name={a.icon} size={16} color={A.b400} /><T cls="text-xs font-medium text-slate-200">{a.label}</T>
                </P>
              ))}
            </V>
          </V>
        </LinearGradient>
      </V>

      {/* Moj dan */}
      <V cls={PANEL}>
        <PanelTitle icon="clock" title="Moj dan" hint={<T cls="text-xs text-slate-400">{todayLabel}</T>} />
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
            <V key={res.id}>
              {isNext && index > 0 ? (
                <V cls="mb-3 flex flex-row items-center gap-4">
                  <T cls="w-12 text-right text-[10px] font-bold uppercase tracking-wider text-blue-400">Sada</T>
                  <V cls="h-px flex-1 bg-blue-400/60" />
                </V>
              ) : null}
              <V cls={`flex flex-row gap-4 ${last ? '' : 'pb-4'}`}>
                <T cls="w-12 pt-0.5 text-right text-sm font-semibold text-white">{timeOf(d)}</T>
                <V cls="items-center">
                  <V cls={`mt-1.5 h-2.5 w-2.5 rounded-full ${past ? 'bg-slate-600' : 'bg-blue-400'}`} />
                  {!last ? <V cls="mt-1 w-px flex-1 bg-white/10" /> : null}
                </V>
                <V cls={`min-w-0 flex-1 rounded-[10px] px-3 py-2.5 ${isNext ? 'border border-blue-500/40 bg-blue-500/10' : 'bg-white/[0.03]'} ${past ? 'opacity-60' : ''}`}>
                  <V cls="flex flex-row items-center justify-between gap-3">
                    <T cls="flex-1 text-sm font-semibold text-white" numberOfLines={1}>{res.customer_name || 'Klijent'}{isNext ? <T cls="text-[10px] font-bold uppercase tracking-wide text-blue-300">{'  '}Sljedeći</T> : null}</T>
                    <StatusBadge status={res.status || 'Na čekanju'} />
                  </V>
                  <T cls="mt-0.5 text-xs text-slate-400" numberOfLines={1}>
                    {res.service_name || 'Usluga'}
                    {res.customer_phone ? <T> · <T cls="text-blue-400" onPress={() => Linking.openURL(`tel:${res.customer_phone!.replace(/\s/g, '')}`)}>{res.customer_phone}</T></T> : null}
                  </T>
                </V>
              </V>
            </V>
          );
        })}
      </V>

      {/* Lista za početak */}
      {!loading && doneCount < checklist.length ? (
        <V cls="rounded-[14px] border border-blue-500/20 bg-gray-900/70 p-[22px]">
          <V cls="mb-4 flex flex-row items-start justify-between gap-3">
            <V cls="flex flex-1 flex-row items-start gap-3">
              <V cls="h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10"><Icon name="star" size={16} color={A.b400} /></V>
              <V cls="flex-1">
                <T cls="text-sm font-semibold text-white">Pripremite biznis za prve klijente</T>
                <T cls="mt-0.5 text-xs text-slate-400">{doneCount} od {checklist.length} koraka završeno</T>
              </V>
            </V>
            <T cls="text-sm font-bold text-blue-400">{Math.round((doneCount / checklist.length) * 100)}%</T>
          </V>
          <V cls="mb-4 h-1.5 overflow-hidden rounded-full bg-white/10"><V cls="h-full rounded-full bg-blue-500" style={{ width: `${Math.round((doneCount / checklist.length) * 100)}%` }} /></V>
          <V cls="space-y-1.5">
            {checklist.map((item) => (
              <P key={item.label} onPress={() => router.replace(item.href as any)} cls="flex flex-row items-center gap-3 rounded-[8px] px-2 py-2">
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

      <BookingLinkCard link={bookingLink || (biz.slug || ctxBiz.slug ? `https://poslo.one/katalog/${biz.slug || ctxBiz.slug}` : '')} defaultLink={biz.slug || ctxBiz.slug ? `https://poslo.one/katalog/${biz.slug || ctxBiz.slug}` : ''} onSave={setBookingLink} />

      {/* Treba zatvoriti */}
      {!loading && data.pending.length > 0 ? (
        <V cls={`${PANEL} border-amber-500/25`}>
          <PanelTitle icon="alert" title={`Treba zatvoriti (${data.pending.length})`} />
          <V cls="gap-2.5">{data.pending.slice(0, 6).map((r) => <Row key={r.id} res={r} mode="pending" busy={busyId === r.id} onStatus={updateStatus} />)}</V>
          {data.pending.length > 6 ? <P onPress={() => router.replace('/panel/reservations')} cls="mt-4"><T cls="text-xs font-medium text-blue-400">Još {data.pending.length - 6} u kalendaru</T></P> : null}
        </V>
      ) : null}

      {/* Zadnjih 7 dana */}
      <V cls={PANEL}>
        <PanelTitle icon="trending" title="Zadnjih 7 dana" hint={
          <V cls="flex flex-row rounded-full border border-white/10 p-0.5">
            {(['bookings', 'revenue'] as const).map((m) => (
              <P key={m} onPress={() => setChartMode(m)} cls={`rounded-full px-3 py-1 ${chartMode === m ? 'bg-blue-500' : ''}`}><T cls={`text-xs font-medium ${chartMode === m ? 'text-white' : 'text-slate-400'}`}>{m === 'bookings' ? 'Rezervacije' : 'Prihod'}</T></P>
            ))}
          </V>
        } />
        {loading ? <V cls="h-48 rounded-lg bg-white/5" /> : chartMax === 0 ? (
          <V cls="h-48 items-center justify-center rounded-lg border border-dashed border-white/10 px-4">
            <T cls="text-center text-sm font-medium text-slate-300">{chartMode === 'bookings' ? 'Još nema rezervacija u zadnjih 7 dana' : 'Još nema završenih termina s prihodom'}</T>
            <T cls="mt-1 text-center text-xs text-slate-500">Čim stigne prva rezervacija, ovdje ćete vidjeti kako posao raste.</T>
          </V>
        ) : (
          <>
            <T cls="mb-3 text-xs text-slate-400">Ukupno: <T cls="font-semibold text-white">{chartMode === 'bookings' ? chartTotal : money(chartTotal)}</T></T>
            <V cls="flex h-48 flex-row gap-2">
              {data.days.map((day, i) => {
                const v = chartValues[i];
                const pct = chartMax > 0 ? (v / chartMax) * 100 : 0;
                return (
                  <V key={day.key} cls="min-w-0 flex-1 items-center gap-1.5">
                    <V cls="w-full flex-1 items-center justify-end rounded-lg bg-white/[0.025]">
                      {day.isToday ? (
                        <LinearGradient colors={[A.b400, A.b600]} style={{ width: '100%', maxWidth: 48, height: v > 0 ? `${Math.max(pct, 8)}%` : 2, borderTopLeftRadius: 6, borderTopRightRadius: 6 }} />
                      ) : <V cls="w-full rounded-t-md bg-blue-500/40" style={{ maxWidth: 48, height: v > 0 ? `${Math.max(pct, 8)}%` : 2 }} />}
                    </V>
                    <T cls={`text-xs ${day.isToday ? 'font-semibold text-white' : 'text-slate-500'}`}>{day.label}</T>
                    <T cls="text-[11px] font-medium text-slate-300">{v > 0 ? (chartMode === 'bookings' ? v : Math.round(v)) : '–'}</T>
                  </V>
                );
              })}
            </V>
          </>
        )}
      </V>

      {/* Nadolazeći termini */}
      <V cls={PANEL}>
        <PanelTitle icon="clock" title="Nadolazeći termini" hint={<P onPress={() => router.replace('/panel/reservations')}><T cls="text-xs font-medium text-blue-400">Kalendar</T></P>} />
        {loading ? <V cls="h-24 rounded-lg bg-white/5" /> : data.upcoming.length === 0 ? (
          <V cls="h-48 items-center justify-center rounded-lg border border-dashed border-white/10 px-4">
            <T cls="text-center text-sm font-medium text-slate-300">Nema nadolazećih termina</T>
            <T cls="mt-1 text-center text-xs text-slate-500">Novi termini pojavit će se ovdje čim ih klijenti zakažu.</T>
          </V>
        ) : <V cls="space-y-2.5">{data.upcoming.slice(0, 4).map((r) => <Row key={r.id} res={r} mode="upcoming" busy={busyId === r.id} onStatus={updateStatus} />)}</V>}
      </V>

      {/* Prihod, rezervacije, poslovanje */}
      <V cls={PANEL}>
        <PanelTitle icon="wallet" title="Prihod" />
        <V cls="space-y-5">
          <Stat label="Ovaj mjesec" value={money(data.revenueMonth)} loading={loading} tone="text-emerald-400" trend={data.revenueTrend} />
          <V cls="flex flex-row gap-4 border-t border-white/[0.06] pt-4">
            <V cls="flex-1"><Stat label="Danas" value={money(data.revenueToday)} loading={loading} tone="text-emerald-300" /></V>
            <V cls="flex-1"><Stat label="Ukupno" value={money(data.revenueTotal)} loading={loading} tone="text-emerald-300" /></V>
          </V>
        </V>
      </V>
      <V cls={PANEL}>
        <PanelTitle icon="calendar" title="Rezervacije" />
        <V cls="flex flex-row flex-wrap gap-y-5">
          <V cls="w-1/2"><Stat label="Ovaj mjesec" value={data.month} loading={loading} trend={data.monthTrend} /></V>
          <V cls="w-1/2"><Stat label="Predstojeće" value={data.upcoming.length} loading={loading} tone="text-amber-400" /></V>
          <V cls="w-1/2"><Stat label="Završene" value={data.completed} loading={loading} tone="text-blue-400" /></V>
          <V cls="w-1/2"><Stat label="Otkazane" value={data.cancelled} loading={loading} tone="text-red-400" /></V>
        </V>
      </V>
      <V cls={PANEL}>
        <PanelTitle icon="building" title="Poslovanje" />
        <V cls="flex flex-row flex-wrap gap-y-5">
          <V cls="w-1/2"><Stat label="Klijenata" value={data.customers} loading={loading} /></V>
          <V cls="w-1/2"><Stat label="Usluga u cjenovniku" value={serviceCount} loading={loading} tone="text-blue-400" /></V>
          <V cls="w-full border-t border-white/[0.06] pt-4"><Stat label="Stopa otkazivanja" value={`${data.cancelRate}%`} loading={loading} tone={data.cancelRate > 25 ? 'text-red-400' : 'text-white'} /></V>
        </V>
      </V>

      {/* Najtraženije usluge */}
      <V cls={PANEL}>
        <PanelTitle icon="tag" title="Najtraženije usluge" />
        {loading ? <V cls="h-40 rounded-lg bg-white/5" /> : data.topServices.length === 0 ? (
          <T cls="rounded-lg border border-dashed border-white/10 px-4 py-10 text-center text-xs text-slate-500">Čim stignu rezervacije, vidjet ćete šta se najviše traži.</T>
        ) : (
          <V cls="space-y-3.5">
            {data.topServices.map((s) => (
              <V key={s.name}>
                <V cls="flex flex-row items-baseline justify-between gap-3">
                  <T cls="flex-1 text-sm font-medium text-white" numberOfLines={1}>{s.name}</T>
                  <T cls="text-xs text-slate-400">{s.count}× {s.revenue > 0 ? `· ${money(s.revenue)}` : ''}</T>
                </V>
                <V cls="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><LinearGradient colors={[A.b600, A.b400]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', width: `${(s.count / topMax) * 100}%`, borderRadius: 999 }} /></V>
              </V>
            ))}
          </V>
        )}
      </V>

      {/* Najjači dani */}
      <V cls={PANEL}>
        <PanelTitle icon="chart" title="Najjači dani" />
        {loading ? <V cls="h-40 rounded-lg bg-white/5" /> : weekdayMax === 0 ? (
          <T cls="rounded-lg border border-dashed border-white/10 px-4 py-10 text-center text-xs text-slate-500">Nakon par rezervacija vidjet ćete koji su vam dani najjači.</T>
        ) : (
          <>
            <V cls="flex h-28 flex-row items-end gap-2">
              {data.weekdays.map((day) => (
                <V key={day.label} cls="min-w-0 flex-1 items-center gap-1.5" style={{ height: '100%' }}>
                  <V cls="w-full flex-1 justify-end">
                    <V cls={`w-full rounded-t-md ${day.count === weekdayMax ? 'bg-blue-500' : 'bg-blue-500/30'}`} style={{ height: day.count > 0 ? `${Math.max((day.count / weekdayMax) * 100, 10)}%` : 2 }} />
                  </V>
                  <T cls={`text-[11px] ${day.count === weekdayMax ? 'font-semibold text-white' : 'text-slate-500'}`}>{day.label}</T>
                </V>
              ))}
            </V>
            {data.bestHour ? <T cls="mt-4 border-t border-white/[0.06] pt-3 text-xs text-slate-400">Najtraženiji sat: <T cls="font-semibold text-white">{String(data.bestHour[0]).padStart(2, '0')}:00</T> ({data.bestHour[1]} rezervacija)</T> : null}
          </>
        )}
      </V>

      <MonthlyGoal revenue={jobsEnabled ? data.revenueMonth + jobsRevenue : data.revenueMonth} loading={loading} businessId={ctxBiz.id} />

      {/* Nedavne rezervacije */}
      <V cls={PANEL}>
        <PanelTitle icon="users" title="Nedavne rezervacije" hint={<P onPress={() => router.replace('/panel/reservations')}><T cls="text-xs font-medium text-blue-400">Vidi sve u kalendaru</T></P>} />
        {loading ? <V cls="h-14 rounded-lg bg-white/5" /> : data.recent.length === 0 ? (
          <V cls="items-center rounded-lg border border-dashed border-white/10 px-4 py-10">
            <T cls="text-center text-sm font-medium text-slate-300">Još uvijek nema zabilježenih rezervacija</T>
            <T cls="mt-1 text-center text-xs text-slate-500">Kad klijent zakaže termin, pojavit će se na ovoj listi.</T>
          </V>
        ) : data.recent.map((b, i) => {
          const nm = b.customer_name || 'Klijent';
          const price = b.price != null && b.price !== '' ? (String(b.price).includes('KM') ? String(b.price) : `${b.price} KM`) : '-';
          return (
            <V key={b.id} cls={`flex flex-row flex-wrap items-center gap-x-4 gap-y-2 py-3.5 ${i > 0 ? 'border-t border-white/[0.06]' : 'pt-0'}`}>
              <V cls="h-10 w-10 items-center justify-center rounded-full bg-blue-500/15"><T cls="text-sm font-bold text-blue-300">{nm.slice(0, 1).toUpperCase()}</T></V>
              <V cls="min-w-0 flex-1">
                <T cls="text-sm font-semibold text-white" numberOfLines={1}>{nm}</T>
                <T cls="text-xs text-slate-400" numberOfLines={1}>{b.customer_phone || 'Telefon nije naveden'}</T>
              </V>
              <StatusBadge status={b.status || 'Na čekanju'} />
              <V cls="w-full flex-row justify-between">
                <T cls="flex-1 text-sm text-slate-300" numberOfLines={1}>{b.service_name || 'Usluga'}</T>
                <T cls="text-sm font-semibold text-white">{price}</T>
              </V>
              <T cls="text-xs text-slate-400">{b.reservation_date ? fullDate(new Date(b.reservation_date)) : '-'}</T>
            </V>
          );
        })}
      </V>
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
