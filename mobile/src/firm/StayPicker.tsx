import React, { useMemo, useState } from 'react';
import { P, T, V } from '../ui';
import { nightsBetween, stayIsFree } from '../shared/stay';
import type { BookingText } from '../shared/bookingText';

// Kalendar boravka: prepisano iz components/StayPicker.tsx (prvi dodir dolazak, drugi odlazak).
export default function StayPicker({ t, occupied, closed, checkIn, checkOut, onChange, disabled, checkInAt, checkOutAt, pricePerNight, priceOnRequest, total }: {
  t: BookingText; occupied: Set<string>; closed: string[]; checkIn: string; checkOut: string; onChange: (ci: string, co: string) => void;
  disabled: boolean; checkInAt: string; checkOutAt: string; pricePerNight: number | null; priceOnRequest: boolean; total?: number | null;
}) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const closedSet = useMemo(() => new Set(closed), [closed]);
  const shift = (d: number) => { const m = month + d; setYear(year + Math.floor(m / 12)); setMonth(((m % 12) + 12) % 12); };
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const fmt = (d: string) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}.` : '—');
  const nightFree = (d: string) => !occupied.has(d) && !closedSet.has(d);
  const pick = (d: string) => {
    if (disabled || d < today) return;
    if (!checkIn || checkOut || d <= checkIn) { if (nightFree(d)) onChange(d, ''); return; }
    if (stayIsFree(checkIn, d, occupied, closed)) onChange(checkIn, d);
    else if (nightFree(d)) onChange(d, '');
  };
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const canPrev = year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth());
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);

  return (
    <V cls={`space-y-5 rounded-3xl border border-white/10 bg-[#0b0f19] p-6 ${disabled ? 'opacity-50' : ''}`} pointerEvents={disabled ? 'none' : 'auto'}>
      <V cls="flex flex-row gap-3">
        <V cls={`flex-1 rounded-2xl border p-3 bg-[#030712] ${checkIn && !checkOut ? 'border-blue-500/60' : 'border-white/10'}`}>
          <T cls="text-[10px] font-bold uppercase tracking-wider text-gray-400">{t.checkIn}</T>
          <T cls="text-sm font-bold text-white">{fmt(checkIn)}</T>
          <T cls="text-[10px] text-gray-500">{t.checkInFrom} {checkInAt}</T>
        </V>
        <V cls={`flex-1 rounded-2xl border p-3 bg-[#030712] ${checkIn && !checkOut ? 'border-blue-500' : 'border-white/10'}`}>
          <T cls="text-[10px] font-bold uppercase tracking-wider text-gray-400">{t.checkOut}</T>
          <T cls="text-sm font-bold text-white">{fmt(checkOut)}</T>
          <T cls="text-[10px] text-gray-500">{t.checkOutUntil} {checkOutAt}</T>
        </V>
      </V>
      <V cls="flex items-center justify-between">
        <P onPress={() => shift(-1)} disabled={!canPrev} cls={`rounded-lg bg-[#030712] px-3 py-1.5 ${!canPrev ? 'opacity-30' : ''}`}><T cls="text-xs font-bold text-white">◀</T></P>
        <T cls="text-sm font-bold text-white">{t.months[month]} {year}</T>
        <P onPress={() => shift(1)} cls="rounded-lg bg-[#030712] px-3 py-1.5"><T cls="text-xs font-bold text-white">▶</T></P>
      </V>
      <V cls="space-y-2">
        <V cls="flex flex-row">
          {t.days.map((d) => <T key={d} cls="flex-1 text-center text-[11px] font-bold uppercase text-gray-500">{d}</T>)}
        </V>
        {Array.from({ length: cells.length / 7 }, (_, r) => (
          <V key={r} cls="flex flex-row gap-1">
            {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
              if (!d) return <V key={`e${r}-${i}`} cls="flex-1" />;
              const past = d < today;
              const inRange = Boolean(checkIn && checkOut && d > checkIn && d < checkOut);
              const isEdge = d === checkIn || d === checkOut;
              const asCheckout = !!checkIn && !checkOut && d > checkIn && stayIsFree(checkIn, d, occupied, closed);
              const blocked = past || (!nightFree(d) && !asCheckout);
              return (
                <P key={d} disabled={blocked} onPress={() => pick(d)} cls={`h-10 flex-1 items-center justify-center rounded-xl ${isEdge ? 'bg-blue-600' : inRange ? 'bg-blue-500/20' : blocked ? 'opacity-40' : 'border border-white/10 bg-[#030712]'}`}>
                  <T cls={`text-xs font-bold ${isEdge ? 'text-white' : inRange ? 'text-blue-100' : blocked ? 'text-gray-600 line-through' : 'text-gray-300'}`}>{Number(d.slice(8))}</T>
                </P>
              );
            })}
          </V>
        ))}
      </V>
      <V cls="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
        <T cls="text-xs text-gray-400">{!checkIn ? t.pickCheckIn : !checkOut ? t.pickCheckOut : t.nights(nights)}</T>
        {nights > 0 ? (
          <T cls="text-xs font-bold text-white">{t.stayTotal}: <T cls="text-blue-400">{priceOnRequest || pricePerNight === null ? t.priceOnRequest : `${(total ?? pricePerNight * nights).toLocaleString('bs-BA')} KM`}</T></T>
        ) : null}
        {checkIn ? <P onPress={() => onChange('', '')}><T cls="text-[11px] font-semibold text-gray-400 underline">{t.clearDates}</T></P> : null}
      </V>
    </V>
  );
}
