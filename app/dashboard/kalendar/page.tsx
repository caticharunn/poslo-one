'use client';

import { useState } from 'react';
import Icon from '../_components/icons';
import OccupancyGrid from '../_components/OccupancyGrid';
import CalendarSync from '../_components/CalendarSync';
import { useBusiness } from '../_lib/business-context';
import { saveClosedDates, useStayData } from '../_lib/useStayData';
import { addDays, dayKey } from '../../../utils/stayStats';

const MONTHS = ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar'];
const pretty = (k: string) => `${Number(k.slice(8, 10))}. ${MONTHS[Number(k.slice(5, 7)) - 1]}`;

// Kalendar zauzetosti za vile i apartmane: 3 sedmice po ekranu, klik na datum zaključava cijeli dan.
export default function StayCalendarPage() {
  const { business, refresh } = useBusiness();
  const { rows, units, error } = useStayData(business.slug);
  const today = dayKey(new Date());
  const [start, setStart] = useState(today);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const days = 21;

  const toggle = async (day: string) => {
    if (busy || day < today) return;
    const has = business.closed_dates.includes(day);
    if (!window.confirm(has ? `Otključati ${pretty(day)}?` : `Zaključati ${pretty(day)}? Gosti taj dan neće moći rezervisati.`)) return;
    setBusy(true);
    setMsg('');
    try {
      const next = has ? business.closed_dates.filter((d) => d !== day) : [...business.closed_dates, day].sort();
      await saveClosedDates(business.name, next);
      await refresh();
      setMsg(has ? `${pretty(day)} je otključan.` : `${pretty(day)} je zaključan.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Promjena nije sačuvana.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-5 pb-12">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-white">Kalendar zauzetosti</h2>
        <p className="mt-1 text-sm text-slate-400">Koje noći su zauzete u svakoj smještajnoj jedinici. Klik na gosta pokaže detalje.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-800 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
      <section className="min-w-0 rounded-[var(--po-radius)] border border-white/[0.07] bg-gray-900/70 p-[var(--po-pad)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-base font-semibold text-white">{pretty(start)} – {pretty(addDays(start, days - 1))}</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setStart(addDays(start, -days))} disabled={start <= today} aria-label="Ranije" className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.05] text-slate-200 hover:bg-white/[0.09] disabled:opacity-40">
              <Icon name="chevron" className="h-4 w-4 rotate-90" />
            </button>
            <button type="button" onClick={() => setStart(today)} className="h-10 rounded-lg bg-white/[0.05] px-3 text-sm font-semibold text-slate-200 hover:bg-white/[0.09]">Danas</button>
            <button type="button" onClick={() => setStart(addDays(start, days))} aria-label="Kasnije" className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.05] text-slate-200 hover:bg-white/[0.09]">
              <Icon name="chevron" className="h-4 w-4 -rotate-90" />
            </button>
          </div>
        </div>
        {rows === null ? <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" /> : (
          <OccupancyGrid rows={rows} units={units} start={start} days={days} closed={business.closed_dates} today={today} onToggleClosed={(d) => void toggle(d)} />
        )}
        {msg && <p role="status" className="mt-3 text-sm text-emerald-400">{msg}</p>}
      </section>
      <CalendarSync onChanged={() => void refresh()} />
    </div>
  );
}
