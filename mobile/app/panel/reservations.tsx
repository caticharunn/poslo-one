import OwnerQuickEntry from '../../src/panel/OwnerQuickEntry';
import DayAgenda from '../../src/panel/DayAgenda';
import { useCalendars } from '../../src/panel/calendars';
import { Tabs, TimeOff, WorkHours } from '../../src/panel/PersonSchedule';
import { OWNER, personOf } from '../../src/shared/people';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Linking, RefreshControl, ScrollView, useWindowDimensions } from 'react-native';
import { usePref } from '../../src/panel/prefs';
import { useLocalSearchParams } from 'expo-router';
import { P, T, V } from '../../src/ui';
import { DateField, TimeSelect } from '../../src/panel/pickers';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { dayMonthTime, fullDate } from '../../src/panel/dates';
import { BOARD_COLUMNS, TARGET_STATUS, allowedActions, canCompleteNow, columnOf, localToday, sortForColumn, statusKind, type BoardColumn, type ReservationAction } from '../../src/shared/reservationFlow';
import { categoryOf } from '../../src/shared/catalog';
import { isStayCategory } from '../../src/shared/stay';
import { useAccent } from '../../src/panel/theme';
import { priceLabel as priceText } from '../../src/panel/price';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Rezervacije i kalendar: prepisano iz app/dashboard/reservations/page.tsx i Board.tsx (prikaz za mobitel).

const VIEW_KEY = 'poslo-reservations-view';
type Reservation = { id: string; customer_name: string | null; customer_phone: string | null; service_name: string | null; reservation_date: string | null; price: string | number | null; status: string | null; duration_minutes?: number | null; employee_id?: string | null };

const STAY_HINT: Record<string, string> = { today: 'Gosti danas', completed: 'Završeni boravci' };
const normalizedStatus = (status: string | null) => (status || 'Aktivno').toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[̀-ͯ]/g, '');
const isCancelledKey = (k: string) => ['otkazano', 'cancelled', 'canceled', 'isteklo', 'expired'].includes(k);
const isFinishedKey = (k: string) => ['zavrseno', 'completed', 'finished'].includes(k);
const isConfirmedKey = (k: string) => ['potvrdjeno', 'confirmed'].includes(k);
const badgeTone = (k: string) =>
  k === 'dogovor termina' ? ['border-violet-500/25 bg-violet-500/10', 'text-violet-300']
    : isFinishedKey(k) ? ['border-blue-500/25 bg-blue-500/10', 'text-blue-300']
      : isCancelledKey(k) ? ['border-red-500/25 bg-red-500/10', 'text-red-300']
        : isConfirmedKey(k) ? ['border-emerald-500/25 bg-emerald-500/10', 'text-emerald-300']
          : ['border-amber-500/25 bg-amber-500/10', 'text-amber-300'];
const statusLabel = (s: string | null) => (statusKind(s) === 'pending' ? 'Zahtjev' : s || 'Zahtjev');
const priceLabel = (p: string | number | null) => priceText(p, '-');

const BTN = 'min-h-11 flex-1 items-center justify-center rounded-lg border px-3 py-2';
const COLUMN_STYLE: Record<BoardColumn, { dot: string; head: string }> = {
  pending: { dot: 'bg-amber-400', head: 'text-amber-300' },
  today: { dot: 'bg-emerald-400', head: 'text-emerald-300' },
  upcoming: { dot: 'bg-cyan-400', head: 'text-cyan-300' },
  completed: { dot: 'bg-blue-400', head: 'text-blue-300' },
  cancelled: { dot: 'bg-red-400', head: 'text-red-300' },
};
const PREVIEW = 20;


export default function Reservations() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const { business, refresh: refreshBusiness } = useBusiness();
  // Kalendar po osobi: '' = svi, 'owner' = vlasnik, inače uposlenik.
  const { perPerson, firm, members, save, reload: reloadCalendars } = useCalendars();
  const [person, setPerson] = useState('');
  const [part, setPart] = useState<'termini' | 'radno' | 'odmor'>('termini');
  const params = useLocalSearchParams<{ id?: string; dan?: string }>();
  const highlightId = typeof params.id === 'string' ? params.id : '';
  const highlightDay = typeof params.dan === 'string' ? params.dan : '';
  const { width } = useWindowDimensions();
  const cachedRes = cachedJson<{ reservations?: Reservation[] }>('/api/dashboard/reservations');
  const [reservations, setReservations] = useState<Reservation[]>(cachedRes?.reservations || []);
  const [loading, setLoading] = useState(!cachedRes);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState('Sve');
  const [busyId, setBusyId] = useState('');
  const [rescheduleId, setRescheduleId] = useState('');
  const [rescheduleValue, setRescheduleValue] = useState('');
  const [savedView, saveView] = usePref(VIEW_KEY);
  const stayMode = isStayCategory(categoryOf(business.category));
  // Smještaj zadržava tablu; ostali imaju dnevni kalendar (nacrt B).
  // Iz obavijesti ide kalendar (dan termina), dok vlasnik sam ne izabere prikaz.
  const [fromPush, setFromPush] = useState(!!highlightId);
  const view: 'board' | 'list' | 'calendar' = fromPush && !stayMode ? 'calendar' : savedView === 'list' ? 'list' : stayMode ? 'board' : 'calendar';
  const [mobileCol, setMobileCol] = useState<BoardColumn>('pending');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const scroller = useRef<any>(null);
  const stay = isStayCategory(categoryOf(business.category));

  const pickView = (v: 'board' | 'list' | 'calendar') => { setFromPush(false); saveView(v); };

  const fetchReservations = useCallback(async (silent = false) => {
    try {
      if (!silent && !cachedJson('/api/dashboard/reservations')) setLoading(true);
      const response = await dashFetch('/api/dashboard/reservations');
      const result = await response.json();
      if (response.status === 401) throw new Error('Prijavite se ponovo za pregled rezervacija.');
      if (!response.ok) throw new Error(result.error || 'Rezervacije nije moguće učitati.');
      setReservations(result.reservations || []);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rezervacije nije moguće učitati.');
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchReservations();
    const interval = setInterval(() => { if (AppState.currentState === 'active') void fetchReservations(true); }, 30000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void fetchReservations(true); });
    return () => { clearInterval(interval); sub.remove(); };
  }, [fetchReservations]);

  const doUpdate = async (id: string, action: ReservationAction, reservationDate?: string) => {
    setBusyId(id);
    if (action !== 'reschedule') setReservations((list) => list.map((r) => (r.id === id ? { ...r, status: TARGET_STATUS[action] } : r)));
    try {
      const response = await dashFetch('/api/dashboard/reservations', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, reservation_date: reservationDate }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) await fetchReservations(true);
        throw new Error(result.error || 'Status nije moguće promijeniti.');
      }
      setErrorMsg(''); setRescheduleId(''); setRescheduleValue('');
      await fetchReservations(true);
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Pokušajte ponovo.';
      setErrorMsg(text);
      if (part === 'odmor') Alert.alert('Termin nije promijenjen', text); // prozor s terminima prekriva poruku na ekranu
      await fetchReservations(true);
    } finally {
      setBusyId('');
    }
  };
  const updateStatus = (id: string, action: ReservationAction, reservationDate?: string) => {
    if (action === 'cancel') Alert.alert('Sigurno želite otkazati ovu rezervaciju?', '', [{ text: 'Ne', style: 'cancel' }, { text: 'Otkaži', style: 'destructive', onPress: () => void doUpdate(id, action) }]);
    else void doUpdate(id, action, reservationDate);
  };

  const actions = (res: Reservation) => {
    const allowed = allowedActions(res.status);
    const busy = busyId === res.id;
    if (rescheduleId === res.id) {
      const [d, t] = rescheduleValue.split('T');
      const value = d && t ? `${d}T${t}` : '';
      return (
        <V cls="w-full gap-2">
          <V cls="flex flex-row items-center gap-2">
            <V cls="flex-1"><DateField value={d || ''} min={localToday()} onChange={(v) => setRescheduleValue(`${v}T${t || ''}`)} cls="rounded-lg bg-white/[0.05] px-3" /></V>
            <TimeSelect label={stay ? 'Vrijeme dolaska' : 'Novi termin'} value={t || ''} onChange={(v) => setRescheduleValue(`${d || ''}T${v}`)} />
          </V>
          <V cls="flex flex-row gap-2">
            <P disabled={busy || !value} onPress={() => updateStatus(res.id, 'reschedule', value)} cls={`${BTN} border-emerald-500/30 bg-emerald-600/15 ${busy || !value ? 'opacity-50' : ''}`}><T cls="text-xs font-semibold text-emerald-300">Sačuvaj termin</T></P>
            <P disabled={busy} onPress={() => setRescheduleId('')} cls={`${BTN} border-white/10`}><T cls="text-xs font-semibold text-slate-300">Odustani</T></P>
          </V>
        </V>
      );
    }
    return (
      <>
        {allowed.includes('confirm') ? <P disabled={busy} onPress={() => updateStatus(res.id, 'confirm')} cls={`${BTN} border-emerald-500/30 bg-emerald-600/15`}><T cls="text-xs font-semibold text-emerald-300">Potvrdi</T></P> : null}
        {allowed.includes('reschedule') ? <P disabled={busy} onPress={() => { setRescheduleId(res.id); setRescheduleValue(''); }} cls={`${BTN} border-violet-500/30 bg-violet-600/15`}><T cls="text-xs font-semibold text-violet-300">{stay ? 'Pomjeri dolazak' : 'Dogovori termin'}</T></P> : null}
        {allowed.includes('complete') && canCompleteNow(res.reservation_date) ? <P disabled={busy} onPress={() => updateStatus(res.id, 'complete')} cls={`${BTN} border-blue-500/30 bg-blue-600/15`}><T cls="text-xs font-semibold text-blue-300">Završi</T></P> : null}
        {allowed.includes('cancel') ? <P disabled={busy} onPress={() => updateStatus(res.id, 'cancel')} cls={`${BTN} border-red-500/30 bg-red-600/15`}><T cls="text-xs font-semibold text-red-300">Otkaži</T></P> : null}
      </>
    );
  };

  // Tabla
  const today = localToday();
  const columns = useMemo(() => {
    const map: Record<BoardColumn, Reservation[]> = { pending: [], today: [], upcoming: [], completed: [], cancelled: [] };
    for (const r of reservations) map[columnOf(r.status, r.reservation_date, today)].push(r);
    for (const c of BOARD_COLUMNS) map[c.id] = sortForColumn(map[c.id], c.id);
    return map;
  }, [reservations, today]);
  const visible = BOARD_COLUMNS.filter((c) => c.id !== 'pending' || !business.auto_confirm || columns.pending.length > 0);
  const activeMobile = visible.some((c) => c.id === mobileCol) ? mobileCol : visible[0].id;
  const colWidth = Math.min(width * 0.86, 384);
  const step = colWidth + 12;
  // Tabovi gore prate listanje kolona prstom (isto kao na webu): aktivni tab se mijenja odmah i ostaje vidljiv.
  const tabsRef = useRef<any>(null);
  const chipX = useRef<Record<string, number>>({});
  const mobileRef = useRef<BoardColumn>(activeMobile);
  useEffect(() => {
    const x = chipX.current[activeMobile];
    if (x !== undefined) tabsRef.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
  }, [activeMobile]);
  const goTo = (id: BoardColumn) => {
    setMobileCol(id);
    mobileRef.current = id;
    const i = visible.findIndex((c) => c.id === id);
    scroller.current?.scrollTo({ x: i * step, animated: true });
  };

  const card = (r: Reservation, column: BoardColumn) => {
    const date = r.reservation_date ? new Date(r.reservation_date) : null;
    const resched = statusKind(r.status) === 'rescheduling';
    const expired = statusKind(r.status) === 'expired';
    const past = date && (column === 'today' || column === 'pending') && date.getTime() < Date.now();
    return (
      <V key={r.id} cls={`rounded-[11px] border bg-gray-950/70 p-3.5 ${highlightId === r.id ? 'border-blue-500' : 'border-white/[0.07]'} ${busyId === r.id ? 'opacity-60' : ''}`}>
        <V cls="flex flex-row items-start justify-between gap-3">
          <V cls="min-w-0 flex-1">
            <T cls="text-sm font-semibold text-white" numberOfLines={1}>{r.customer_name || 'Klijent'}</T>
            <T cls="mt-0.5 text-xs text-slate-400" numberOfLines={1}>{r.service_name || 'Usluga'}</T>
          </V>
          {r.price != null && r.price !== '' ? <T cls="text-xs font-bold text-white">{priceLabel(r.price)}</T> : null}
        </V>
        <V cls="mt-3 flex flex-row flex-wrap items-center gap-x-3 gap-y-1">
          {date ? <T cls={`text-[11px] ${past ? 'font-semibold text-amber-300' : 'text-slate-300'}`}>{dayMonthTime(date)}</T> : null}
          {r.customer_phone ? <T cls="text-[11px] text-blue-300" onPress={() => Linking.openURL(`tel:${r.customer_phone!.replace(/[^\d+]/g, '')}`)}>{r.customer_phone}</T> : null}
          {resched ? <V cls="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5"><T cls="text-[11px] font-semibold text-violet-300">Dogovor termina</T></V> : null}
          {expired ? <V cls="rounded-full border border-white/10 px-2 py-0.5"><T cls="text-[11px] font-semibold text-slate-400">Isteklo</T></V> : null}
        </V>
        {column === 'pending' || column === 'today' || column === 'upcoming' ? (
          <V cls="mt-3 flex flex-row flex-wrap gap-2 border-t border-white/[0.06] pt-3">{actions(r)}</V>
        ) : null}
      </V>
    );
  };

  const filtered = reservations.filter((res) => {
    const key = normalizedStatus(res.status);
    if (filter === 'Aktivno') return !isFinishedKey(key) && !isCancelledKey(key);
    if (filter === 'Završeno') return isFinishedKey(key);
    if (filter === 'Otkazano') return isCancelledKey(key);
    return true;
  });

  const error = errorMsg ? <V cls="rounded-xl border border-red-800 bg-red-950/50 p-4"><T cls="text-sm text-red-200">{errorMsg}</T></V> : null;

  // Lista može imati stotine termina: crta se samo ono što je na ekranu (FlatList).
  const renderRes = ({ item: res }: { item: Reservation }) => {
              const status = res.status || 'Aktivno';
    const [tone, text] = badgeTone(normalizedStatus(status));
    return (
      <V cls={`gap-3 rounded-[14px] border bg-gray-900 p-4 ${highlightId === res.id ? 'border-blue-500' : 'border-white/[0.06]'}`}>
        <V cls="flex flex-row items-start justify-between gap-3">
          <V cls="min-w-0 flex-1">
            <T cls="font-semibold text-white">{res.customer_name || 'Klijent'}</T>
            <T cls="mt-1 text-xs text-blue-300">{res.customer_phone || 'Telefon nije naveden'}</T>
          </V>
          <V cls={`rounded-full border px-2.5 py-1 ${tone}`}><T cls={`text-[11px] font-semibold ${text}`}>{statusLabel(status)}</T></V>
        </V>
        <V cls="flex flex-row flex-wrap gap-y-2 border-t border-white/[0.06] pt-3">
          <V cls="w-full"><T cls="text-xs text-slate-500">{stay ? 'Smještaj' : 'Usluga'}</T><T cls="mt-0.5 text-xs text-slate-200">{res.service_name || (stay ? 'Smještaj' : 'Usluga')}</T></V>
          <V cls="w-1/2"><T cls="text-xs text-slate-500">{stay ? 'Dolazak' : 'Datum i vrijeme'}</T><T cls="mt-0.5 text-xs text-slate-200">{res.reservation_date ? fullDate(new Date(res.reservation_date)) : '-'}</T></V>
          <V cls="w-1/2"><T cls="text-xs text-slate-500">Cijena</T><T cls="mt-0.5 text-xs font-semibold text-white">{priceLabel(res.price)}</T></V>
        </V>
        <V cls="flex flex-row flex-wrap gap-2 border-t border-white/[0.06] pt-3">{actions(res)}</V>
      </V>
    );
  };

  const byPerson = perPerson && !stay && view === 'calendar';
  const current = byPerson ? members.find((m) => m.id === person) || null : null;
  const shownPart = current || part !== 'radno' ? part : 'termini';
  const saveCalendar: typeof save = async (id, change) => {
    const failed = await save(id, change);
    if (!failed && id === 'firm') await refreshBusiness();
    return failed;
  };

  return (
    <FlatList
      data={view === 'list' && !loading ? filtered : []}
      keyExtractor={(r) => r.id}
      renderItem={renderRes}
      initialNumToRender={8}
      windowSize={7}
      ItemSeparatorComponent={() => <V cls="h-3" />}
      contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      refreshControl={<RefreshControl progressViewOffset={topSpace} refreshing={refreshing} tintColor={A.b500} onRefresh={() => { setRefreshing(true); void reloadCalendars(); void fetchReservations(true); }} />}
      ListHeaderComponent={
        <V cls="gap-6 pb-3">
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">{stay ? 'Boravci' : 'Termini'}</T>
        <T cls="mt-1 text-sm text-slate-400">{stay ? 'Sve rezervacije smještaja i njihov status. Zauzete noći vidite u "Kalendar zauzetosti".' : 'Izaberite dan i dodirnite termin za pozivanje, pomjeranje, završavanje ili otkazivanje. Prošli termini sami prelaze u Završeno.'}</T>
      </V>
      <OwnerQuickEntry onDone={() => { void fetchReservations(true); }} />

      <V cls="flex flex-row items-center justify-between gap-3">
        <V cls="flex flex-row rounded-full border border-white/10 bg-gray-900 p-1">
          {(stay ? ([['board', 'Tabla'], ['list', 'Lista']] as const) : ([['calendar', 'Kalendar'], ['list', 'Lista']] as const)).map(([id, label]) => (
            <P key={id} onPress={() => pickView(id)} cls={`min-h-9 justify-center rounded-full px-4 ${view === id ? 'bg-blue-500' : ''}`}>
              <T cls={`text-xs font-semibold ${view === id ? 'text-white' : 'text-slate-400'}`}>{label}</T>
            </P>
          ))}
        </V>
        <T cls="text-xs text-slate-500">{reservations.length} ukupno</T>
      </V>

      {byPerson ? (
        <V cls="gap-3">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
            {[{ id: '', name: 'Svi' }, ...members.filter((m) => m.active)].map((m) => {
              const on = (current?.id || '') === m.id;
              return (
                <P key={m.id || 'svi'} onPress={() => { setPerson(m.id); if (!m.id && part === 'radno') setPart('termini'); }} accessibilityRole="tab" accessibilityState={{ selected: on }} cls={`min-h-10 justify-center rounded-full border px-4 ${on ? 'border-blue-500 bg-blue-500' : 'border-white/10 bg-gray-900'}`}>
                  <T cls={`text-[13px] font-semibold ${on ? 'text-white' : 'text-slate-300'}`}>{m.name.split(' ')[0]}</T>
                </P>
              );
            })}
          </ScrollView>
          <Tabs value={shownPart} onChange={setPart} options={current ? ([['termini', 'Termini'], ['radno', 'Radno vrijeme'], ['odmor', 'Odmor']] as const) : ([['termini', 'Termini'], ['odmor', 'Odmor']] as const)} />
        </V>
      ) : null}

      {byPerson && shownPart === 'radno' && current ? (
        <WorkHours person={current.id} who={current.id === OWNER ? '' : current.name} firm={firm || {}} calendar={current.calendar || null} takes={current.id === OWNER ? current.takes : undefined} save={saveCalendar} />
      ) : byPerson && shownPart === 'odmor' ? (
        <V cls="gap-3">
          {error}
          <TimeOff key={current?.id || 'svi'} person={current?.id || ''} targets={members.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name, calendar: m.calendar || null }))} firm={firm || {}} rows={reservations} save={saveCalendar} onAction={(id, action, date) => doUpdate(id, action, date)} />
        </V>
      ) : view === 'calendar' ? (
        <V cls="gap-3">
          {error}
          {loading ? <T cls="py-10 text-center text-sm text-slate-500">{stay ? 'Učitavanje boravaka...' : 'Učitavanje termina...'}</T> : (
            <DayAgenda key={current ? current.id : 'svi'} people={byPerson && !current ? { firm: firm || {}, members, onPerson: setPerson } : undefined}
              reservations={current ? reservations.filter((r) => personOf(r) === current.id) : reservations} busyId={busyId} highlightId={highlightId} highlightDay={highlightDay} onAction={(id, action, date) => doUpdate(id, action, date)} />
          )}
        </V>
      ) : view === 'board' ? (
        <V cls="gap-3">
          {error}
          {loading ? <T cls="py-10 text-center text-sm text-slate-500">Učitavanje rezervacija...</T> : (
            <>
              <ScrollView ref={tabsRef} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
                {visible.map((c) => {
                  const on = activeMobile === c.id;
                  return (
                    <P key={c.id} onLayout={(e) => { chipX.current[c.id] = e.nativeEvent.layout.x; }} onPress={() => goTo(c.id)} cls={`flex min-h-10 flex-row items-center gap-2 rounded-full border px-4 ${on ? 'border-blue-500 bg-blue-500' : 'border-white/10 bg-gray-900'}`}>
                      <T cls={`text-xs font-semibold ${on ? 'text-white' : 'text-slate-400'}`}>{c.label}</T>
                      <V cls={`rounded-full px-1.5 ${on ? 'bg-white/20' : 'bg-white/[0.06]'}`}><T cls={`text-[10px] font-semibold ${on ? 'text-white' : 'text-slate-400'}`}>{columns[c.id].length}</T></V>
                    </P>
                  );
                })}
              </ScrollView>
              <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} snapToInterval={step} decelerationRate="fast" style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 12 }}
                scrollEventThrottle={16} onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / step); const id = visible[Math.max(0, Math.min(visible.length - 1, i))].id; if (id !== mobileRef.current) { mobileRef.current = id; setMobileCol(id); } }}>
                {visible.map((c) => {
                  const rows = columns[c.id];
                  const limited = (c.id === 'completed' || c.id === 'cancelled') && !expanded[c.id] ? rows.slice(0, PREVIEW) : rows;
                  const style = COLUMN_STYLE[c.id];
                  return (
                    <V key={c.id} cls="rounded-[14px] border border-white/[0.07] bg-gray-900/60" style={{ width: colWidth }}>
                      <V cls="flex flex-row items-center justify-between gap-2 px-4 pb-2 pt-4">
                        <V cls="flex flex-row items-center gap-2">
                          <V cls={`h-2 w-2 rounded-full ${style.dot}`} />
                          <T cls={`text-sm font-semibold ${style.head}`}>{c.label}</T>
                          <V cls="rounded-full bg-white/[0.06] px-2 py-0.5"><T cls="text-[11px] font-semibold text-slate-300">{rows.length}</T></V>
                        </V>
                        <T cls="text-[11px] text-slate-500">{stay ? STAY_HINT[c.id] || c.hint : c.hint}</T>
                      </V>
                      <V cls="gap-2.5 px-3 pb-3">
                        {rows.length === 0 ? <T cls="rounded-xl border border-dashed border-white/[0.08] px-3 py-8 text-center text-xs text-slate-500">{stay ? 'Nema boravaka' : 'Nema termina'}</T> : limited.map((r) => card(r, c.id))}
                        {limited.length < rows.length ? (
                          <P onPress={() => setExpanded((p) => ({ ...p, [c.id]: true }))} cls="items-center rounded-lg py-2"><T cls="text-xs font-medium text-slate-400">Prikaži još {rows.length - limited.length}</T></P>
                        ) : null}
                      </V>
                    </V>
                  );
                })}
              </ScrollView>
            </>
          )}
        </V>
      ) : (
        <>
          <V cls="flex flex-row flex-wrap gap-2 border-b border-white/[0.06] pb-3">
            {['Sve', 'Aktivno', 'Završeno', 'Otkazano'].map((tab) => (
              <P key={tab} onPress={() => setFilter(tab)} cls={`min-h-11 w-[48%] items-center justify-center rounded-full border px-4 py-2 ${filter === tab ? 'border-blue-500 bg-blue-500' : 'border-white/10 bg-gray-900'}`}>
                <T cls={`text-xs font-semibold ${filter === tab ? 'text-white' : 'text-slate-400'}`}>{({ Sve: 'Sve rezervacije', Aktivno: 'Aktivne', 'Završeno': 'Završene', Otkazano: 'Otkazane' } as Record<string, string>)[tab]}</T>
              </P>
            ))}
          </V>
          {error}
          <V>
            {loading ? <T cls="py-10 text-center text-sm text-slate-500">Učitavanje rezervacija...</T> : filtered.length === 0 ? (
              <T cls="rounded-xl border border-white/[0.07] bg-gray-900/60 px-4 py-10 text-center text-sm text-slate-500">Nema rezervacija u ovoj grupi.</T>
            ) : null}
          </V>
        </>
      )}
        </V>
      }
    />
  );
}
