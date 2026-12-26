import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import Icon from '../../src/Icon';
import { P, T, V } from '../../src/ui';
import { useBusiness } from '../../src/panel/business';
import { OccupancyGrid } from '../../src/panel/homes';
import CalendarSync from '../../src/panel/CalendarSync';
import { saveClosedDates, useStayData } from '../../src/panel/stayData';
import { useAccent } from '../../src/panel/theme';
import { addDays, dayKey } from '../../src/shared/stayStats';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Kalendar zauzetosti: prepisano iz app/dashboard/kalendar/page.tsx.
const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar'];
const pretty = (k: string) => `${Number(k.slice(8, 10))}. ${MONTHS[Number(k.slice(5, 7)) - 1]}`;

export default function StayCalendarPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const { business, refresh } = useBusiness();
  const { rows, units, error } = useStayData(business.slug);
  const today = dayKey(new Date());
  const [start, setStart] = useState(today);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const days = 21;

  const doToggle = async (day: string, has: boolean) => {
    setBusy(true); setMsg(''); setBad(false);
    try {
      const next = has ? business.closed_dates.filter((d) => d !== day) : [...business.closed_dates, day].sort();
      await saveClosedDates(business.name, next);
      await refresh();
      setMsg(has ? `${pretty(day)} je otključan.` : `${pretty(day)} je zaključan.`);
    } catch (e) {
      setBad(true);
      setMsg(e instanceof Error ? e.message : 'Promjena nije sačuvana.');
    } finally {
      setBusy(false);
    }
  };
  const toggle = (day: string) => {
    if (busy || day < today) return;
    const has = business.closed_dates.includes(day);
    Alert.alert(has ? `Otključati ${pretty(day)}?` : `Zaključati ${pretty(day)}? Gosti taj dan neće moći rezervisati.`, '', [{ text: 'Ne', style: 'cancel' }, { text: 'Da', onPress: () => void doToggle(day, has) }]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }}>
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">Kalendar zauzetosti</T>
        <T cls="mt-1 text-sm text-slate-400">Koje noći su zauzete u svakoj smještajnoj jedinici. Dodirnite gosta za detalje.</T>
      </V>
      {error ? <V cls="rounded-lg border border-red-800 bg-red-950/50 p-3"><T cls="text-sm text-red-200">{error}</T></V> : null}
      <V cls="min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4">
        <V cls="mb-4 flex flex-row flex-wrap items-center justify-between gap-3">
          <T cls="text-base font-semibold text-white">{pretty(start)} – {pretty(addDays(start, days - 1))}</T>
          <V cls="flex flex-row gap-2">
            <P disabled={start <= today} onPress={() => setStart(addDays(start, -days))} accessibilityLabel="Ranije" cls={`h-10 w-10 items-center justify-center rounded-lg bg-white/[0.05] ${start <= today ? 'opacity-40' : ''}`}>
              <V style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chevron" size={16} color="#e2e8f0" /></V>
            </P>
            <P onPress={() => setStart(today)} cls="h-10 justify-center rounded-lg bg-white/[0.05] px-3"><T cls="text-sm font-semibold text-slate-200">Danas</T></P>
            <P onPress={() => setStart(addDays(start, days))} accessibilityLabel="Kasnije" cls="h-10 w-10 items-center justify-center rounded-lg bg-white/[0.05]">
              <V style={{ transform: [{ rotate: '-90deg' }] }}><Icon name="chevron" size={16} color="#e2e8f0" /></V>
            </P>
          </V>
        </V>
        {rows === null ? <V cls="h-40 rounded-xl bg-white/[0.03]" /> : <OccupancyGrid rows={rows} units={units} start={start} days={days} closed={business.closed_dates} today={today} onToggleClosed={toggle} />}
        {msg ? <T cls={`mt-3 text-sm ${bad ? 'text-red-300' : 'text-emerald-400'}`}>{msg}</T> : null}
      </V>
      <CalendarSync />
    </ScrollView>
  );
}
