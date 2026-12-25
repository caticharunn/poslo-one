import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { P, T, V } from '../ui';
import { SheetModal } from '../motion';
import PeopleGrid from './PeopleGrid';
import type { Member } from './calendars';
import type { FirmHours } from '../shared/people';
import { DateField, TimeSelect } from './pickers';
import { longToday, timeOf, weekdayShort, monthShort } from './dates';
import { allowedActions, canCompleteNow, localToday, statusKind, type ReservationAction } from '../shared/reservationFlow';
import { useAccent } from './theme';
import { parsePrice as priceNum, priceLabel } from './price';
import { plural } from '../plural';

// Termini kao dnevni raspored (nacrt B): traka sa danima u sedmici, termini po vremenu,
// klik na termin otvara donji prozor sa svim akcijama. Prošli termini sami prelaze u Završeno (server, svake minute).

export type AgendaReservation = {
  id: string;
  customer_name: string | null;
  customer_phone: string | null;
  service_name: string | null;
  reservation_date: string | null;
  price: string | number | null;
  status: string | null;
  duration_minutes?: number | null;
  employee_id?: string | null;
};

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
// Dodavanje dana po kalendaru (ne po 24 h), da se dan ne ponovi kad se pomjera sat.
const plusDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const durLabel = (m?: number | null) => (!m || m <= 0 ? '' : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);
const waNumber = (phone: string) => { let d = phone.replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = `387${d.slice(1)}`; return d.length >= 8 ? d : ''; };

const TONE: Record<string, { bar: string; label: string; chip: string; text: string }> = {
  confirmed: { bar: '#d4a21c', label: 'Zakazano', chip: 'bg-amber-500/15', text: 'text-amber-300' },
  pending: { bar: '#d4a21c', label: 'Zakazano', chip: 'bg-amber-500/15', text: 'text-amber-300' },
  rescheduling: { bar: '#a78bfa', label: 'Dogovor termina', chip: 'bg-violet-500/15', text: 'text-violet-300' },
  completed: { bar: '#34d399', label: 'Završeno', chip: 'bg-emerald-500/15', text: 'text-emerald-300' },
  cancelled: { bar: '#f87171', label: 'Otkazano', chip: 'bg-red-500/15', text: 'text-red-300' },
  expired: { bar: '#64748b', label: 'Isteklo', chip: 'bg-white/[0.06]', text: 'text-slate-400' },
};

export default function DayAgenda({ reservations, busyId, onAction, highlightId, highlightDay, people }: {
  reservations: AgendaReservation[];
  busyId: string;
  onAction: (id: string, action: ReservationAction, reservationDate?: string) => Promise<void> | void;
  highlightId?: string;
  highlightDay?: string;
  people?: { firm: FirmHours; members: Member[]; onPerson: (id: string) => void }; // "Svi": kolona za svaku osobu
}) {
  const A = useAccent();
  const today = localToday();
  const [day, setDay] = useState(highlightDay && /^\d{4}-\d{2}-\d{2}$/.test(highlightDay) ? highlightDay : today);
  const [openId, setOpenId] = useState(highlightId || '');
  const [moving, setMoving] = useState(false);
  const [moveDate, setMoveDate] = useState('');
  const [moveTime, setMoveTime] = useState('');
  // Iz obavijesti: kad stigne rezervacija, skoči na njen dan i otvori je (jednom po rezervaciji).
  const jumped = useRef('');
  useEffect(() => {
    if (!highlightId || jumped.current === highlightId) return;
    const r = reservations.find((x) => x.id === highlightId);
    const k = (r?.reservation_date || '').slice(0, 10);
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
    jumped.current = highlightId;
    setDay(k);
    setOpenId(highlightId);
  }, [highlightId, reservations]);

  const byDay = useMemo(() => {
    const map: Record<string, AgendaReservation[]> = {};
    for (const r of reservations) {
      const k = (r.reservation_date || '').slice(0, 10);
      if (!k) continue;
      (map[k] ||= []).push(r);
    }
    for (const k of Object.keys(map)) map[k].sort((a, b) => String(a.reservation_date).localeCompare(String(b.reservation_date)));
    return map;
  }, [reservations]);

  const selected = fromKey(day);
  const week = Array.from({ length: 7 }, (_, i) => plusDays(mondayOf(selected), i));
  const rows = byDay[day] || [];
  const live = rows.filter((r) => !['cancelled', 'expired'].includes(statusKind(r.status)));
  const total = live.reduce((s, r) => s + priceNum(r.price), 0);
  const cancelled = rows.length - live.length;
  const shift = (days: number) => setDay(keyOf(plusDays(selected, days)));
  const open = reservations.find((r) => r.id === openId) || null;
  const close = () => { setOpenId(''); setMoving(false); setMoveDate(''); setMoveTime(''); };

  const act = (action: ReservationAction) => {
    if (!open) return;
    if (action === 'cancel') {
      Alert.alert('Otkazati ovaj termin?', 'Klijent će dobiti obavijest.', [
        { text: 'Ne', style: 'cancel' },
        { text: 'Otkaži', style: 'destructive', onPress: () => { void onAction(open.id, 'cancel'); close(); } },
      ]);
      return;
    }
    void onAction(open.id, action);
    close();
  };

  return (
    <V cls="gap-3">
      {/* Sedmica */}
      <V cls="flex flex-row items-center justify-between">
        <P onPress={() => shift(-7)} cls="h-9 w-9 items-center justify-center rounded-full border border-white/10"><T cls="text-base text-slate-300">‹</T></P>
        <T cls="text-sm font-semibold text-slate-300">{`${week[0].getDate()}. ${monthShort(week[0])} – ${week[6].getDate()}. ${monthShort(week[6])}`}</T>
        <V cls="flex flex-row gap-2">
          {day !== today ? <P onPress={() => setDay(today)} cls="h-9 justify-center rounded-full border border-white/10 px-3"><T cls="text-xs font-semibold text-slate-300">Danas</T></P> : null}
          <P onPress={() => shift(7)} cls="h-9 w-9 items-center justify-center rounded-full border border-white/10"><T cls="text-base text-slate-300">›</T></P>
        </V>
      </V>
      <V cls="flex flex-row gap-1">
        {week.map((d) => {
          const k = keyOf(d);
          const on = k === day;
          const has = (byDay[k] || []).some((r) => !['cancelled', 'expired'].includes(statusKind(r.status)));
          return (
            <P key={k} onPress={() => setDay(k)} cls="flex-1 items-center rounded-xl py-2" style={on ? { backgroundColor: A.b500 } : undefined}>
              <T cls={`text-[11px] ${on ? 'font-semibold text-white' : k === today ? 'font-semibold text-white' : 'text-slate-400'}`}>{weekdayShort(d)}</T>
              <T cls={`mt-0.5 text-base font-bold ${on ? 'text-white' : 'text-slate-200'}`}>{d.getDate()}</T>
              <V cls="mt-1 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: has ? (on ? '#ffffff' : A.b500) : 'transparent' }} />
            </P>
          );
        })}
      </V>

      {/* Sažetak dana */}
      <V cls="flex flex-row gap-2">
        <V cls="flex-1 items-center rounded-xl border border-white/[0.07] bg-gray-900 py-2.5"><T cls="text-lg font-bold text-white">{live.length}</T><T cls="text-[11px] text-slate-500">{plural(live.length, 'termin', 'termina', 'termina')}</T></V>
        <V cls="flex-1 items-center rounded-xl border border-white/[0.07] bg-gray-900 py-2.5"><T cls="text-lg font-bold text-white">{cancelled}</T><T cls="text-[11px] text-slate-500">otkazano</T></V>
        <V cls="flex-1 items-center rounded-xl border border-white/[0.07] bg-gray-900 py-2.5"><T cls="text-lg font-bold text-white">{Math.round(total)} KM</T><T cls="text-[11px] text-slate-500">{day === today ? 'danas' : 'taj dan'}</T></V>
      </V>
      <T cls="text-xs font-semibold uppercase tracking-wider text-slate-500">{longToday(selected)}</T>

      {/* Termini */}
      {people ? <PeopleGrid date={day} firm={people.firm} members={people.members} rows={rows} onOpen={setOpenId} onPerson={people.onPerson} /> : rows.length === 0 ? (
        <T cls="rounded-xl border border-dashed border-white/[0.08] px-3 py-10 text-center text-sm text-slate-500">Nema termina za ovaj dan.</T>
      ) : rows.map((r) => {
        const kind = statusKind(r.status);
        const tone = TONE[kind] || TONE.confirmed;
        const off = kind === 'cancelled' || kind === 'expired';
        const d = r.reservation_date ? new Date(r.reservation_date) : null;
        return (
          <P key={r.id} onPress={() => setOpenId(r.id)} cls={`flex flex-row items-center gap-3 rounded-[14px] border bg-gray-900 p-3 ${highlightId === r.id ? 'border-blue-500' : 'border-white/[0.07]'} ${busyId === r.id ? 'opacity-60' : ''}`} style={off ? { opacity: 0.55 } : undefined}>
            <V cls="w-12">
              <T cls="text-sm font-bold text-white">{d ? timeOf(d) : '--:--'}</T>
              {r.duration_minutes ? <T cls="text-[11px] text-slate-500">{durLabel(r.duration_minutes)}</T> : null}
            </V>
            <V style={{ width: 3, alignSelf: 'stretch', borderRadius: 3, backgroundColor: tone.bar }} />
            <V cls="min-w-0 flex-1">
              <T cls="text-sm font-semibold text-white" numberOfLines={1} style={off ? { textDecorationLine: 'line-through' } : undefined}>{r.customer_name || 'Klijent'}</T>
              <T cls="mt-0.5 text-xs text-slate-400" numberOfLines={1}>{r.service_name || 'Usluga'}</T>
            </V>
            <V cls="items-end gap-1">
              {priceLabel(r.price) ? <T cls="text-sm font-bold text-white">{priceLabel(r.price)}</T> : null}
              {kind !== 'confirmed' && kind !== 'pending' ? <V cls={`rounded-full px-2 py-0.5 ${tone.chip}`}><T cls={`text-[10px] font-semibold ${tone.text}`}>{tone.label}</T></V> : null}
            </V>
          </P>
        );
      })}

      {/* Donji prozor */}
      <SheetModal visible={!!open} onClose={close} keyboard>
        {open ? (() => {
          const kind = statusKind(open.status);
          const tone = TONE[kind] || TONE.confirmed;
          const allowed = allowedActions(open.status);
          const d = open.reservation_date ? new Date(open.reservation_date) : null;
          const end = d && open.duration_minutes ? new Date(d.getTime() + open.duration_minutes * 60000) : null;
          const wa = open.customer_phone ? waNumber(open.customer_phone) : '';
          const busy = busyId === open.id;
          const moveValue = moveDate && moveTime ? `${moveDate}T${moveTime}` : '';
          return (
            <V cls="gap-3 rounded-t-[22px] border-t border-white/10 bg-gray-900 px-5 pb-10 pt-4">
              <V cls="mb-1 h-1 w-10 self-center rounded-full bg-white/20" />
              <V cls="flex flex-row items-start justify-between gap-3">
                <T cls="flex-1 text-lg font-bold text-white">{open.customer_name || 'Klijent'}</T>
                <V cls={`rounded-full px-2.5 py-1 ${tone.chip}`}><T cls={`text-[11px] font-semibold ${tone.text}`}>{tone.label}</T></V>
              </V>
              <T cls="text-sm text-slate-300">{[open.service_name || 'Usluga', priceLabel(open.price)].filter(Boolean).join(' · ')}</T>
              <T cls="text-sm text-slate-400">{d ? `${longToday(d)} · ${timeOf(d)}${end ? ` – ${timeOf(end)}` : ''}` : 'Bez datuma'}{open.customer_phone ? ` · ${open.customer_phone}` : ''}</T>

              {open.customer_phone ? (
                <V cls="flex flex-row gap-2">
                  <P onPress={() => Linking.openURL(`tel:${open.customer_phone!.replace(/[^\d+]/g, '')}`)} cls="min-h-11 flex-1 items-center justify-center rounded-xl border border-white/10"><T cls="text-sm font-semibold text-white">Pozovi</T></P>
                  {wa ? <P onPress={() => Linking.openURL(`https://wa.me/${wa}`)} cls="min-h-11 flex-1 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10"><T cls="text-sm font-semibold text-emerald-300">WhatsApp</T></P> : null}
                </V>
              ) : null}

              {moving ? (
                <V cls="gap-2 rounded-xl border border-white/10 p-3">
                  <T cls="text-xs font-semibold text-slate-400">Novi datum i vrijeme</T>
                  <V cls="flex flex-row items-center gap-2">
                    <V cls="flex-1"><DateField value={moveDate} min={today} onChange={setMoveDate} cls="rounded-lg bg-white/[0.05] px-3" /></V>
                    <TimeSelect label="Vrijeme" value={moveTime} onChange={setMoveTime} />
                  </V>
                  <V cls="flex flex-row gap-2">
                    <P disabled={busy || !moveValue} onPress={() => { void onAction(open.id, 'reschedule', moveValue); close(); }} cls={`min-h-11 flex-1 items-center justify-center rounded-xl bg-violet-600 ${!moveValue ? 'opacity-50' : ''}`}><T cls="text-sm font-bold text-white">Sačuvaj</T></P>
                    <P onPress={() => setMoving(false)} cls="min-h-11 flex-1 items-center justify-center rounded-xl border border-white/10"><T cls="text-sm font-semibold text-slate-300">Odustani</T></P>
                  </V>
                </V>
              ) : null}

              {!moving && allowed.length ? (
                <V cls="gap-2">
                  <V cls="flex flex-row gap-2">
                    {allowed.includes('confirm') ? <P disabled={busy} onPress={() => act('confirm')} cls="min-h-11 flex-1 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10"><T cls="text-sm font-semibold text-emerald-300">Potvrdi</T></P> : null}
                    {allowed.includes('reschedule') ? <P disabled={busy} onPress={() => { setMoving(true); setMoveDate(open.reservation_date ? open.reservation_date.slice(0, 10) : today); }} cls="min-h-11 flex-1 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/10"><T cls="text-sm font-semibold text-violet-300">Pomjeri</T></P> : null}
                  </V>
                  <V cls="flex flex-row gap-2">
                    {allowed.includes('complete') && canCompleteNow(open.reservation_date) ? <P disabled={busy} onPress={() => act('complete')} cls="min-h-11 flex-1 items-center justify-center rounded-xl" style={{ backgroundColor: A.b500 }}><T cls="text-sm font-bold text-white">Završi</T></P> : null}
                    {allowed.includes('cancel') ? <P disabled={busy} onPress={() => act('cancel')} cls="min-h-11 flex-1 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10"><T cls="text-sm font-semibold text-red-300">Otkaži</T></P> : null}
                  </V>
                </V>
              ) : null}
              <P onPress={close} cls="items-center py-2"><T cls="text-sm text-slate-500">Zatvori</T></P>
            </V>
          );
        })() : null}
      </SheetModal>
    </V>
  );
}
