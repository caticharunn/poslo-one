import React from 'react';
import { ScrollView, useWindowDimensions } from 'react-native';
import { P, T, V } from '../ui';
import { useAccent } from './theme';
import { employeeColor } from '../shared/employees';
import { durationOf, statusKind } from '../shared/reservationFlow';
import { OWNER, dayShape, personOf, rulesFor, type FirmHours, type TakenRow } from '../shared/people';
import type { Member } from './calendars';

// "Svi": kolona za svaku osobu, pa vlasnik odmah vidi ko je slobodan, ko radi i ko je na odmoru.
type Row = TakenRow & { id: string; customer_name: string | null; service_name: string | null; reservation_date: string | null };
const PX = 1.15; // visina jedne minute
const LEFT = 40;
const ON_COLOR = '#fffffe'; // bijelo i u svijetloj temi (tekst je na boji osobe; '#ffffff' bi se tamo pretvorilo u tamno)
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const minOf = (r: Row) => { const d = String(r.reservation_date || ''); return Number(d.slice(11, 13)) * 60 + Number(d.slice(14, 16)); };

export default function PeopleGrid({ date, firm, members, rows, onOpen, onPerson }: { date: string; firm: FirmHours; members: Member[]; rows: Row[]; onOpen: (id: string) => void; onPerson: (id: string) => void }) {
  const A = useAccent();
  const { width } = useWindowDimensions();
  const live = rows.filter((r) => !['cancelled', 'expired'].includes(statusKind(r.status)) && Number.isFinite(minOf(r)));
  const cols = members.filter((m) => m.takes || live.some((r) => personOf(r) === m.id)).map((m) => {
    const rules = rulesFor(firm, m.calendar);
    return { m, shape: m.takes ? dayShape(rules, date) : null, away: rules.closed_dates.includes(date), rows: live.filter((r) => personOf(r) === m.id) };
  });
  const starts = [...cols.map((c) => c.shape?.from), ...live.map(minOf)].filter((x): x is number => x !== undefined);
  const ends = [...cols.map((c) => c.shape?.to), ...live.map((r) => minOf(r) + durationOf(r.duration_minutes))].filter((x): x is number => x !== undefined);
  const from = Math.floor((starts.length ? Math.min(...starts) : 480) / 60) * 60;
  const to = Math.min(1440, Math.ceil((ends.length ? Math.max(...ends) : 1020) / 60) * 60);
  const height = (to - from) * PX;
  const colW = Math.max(98, (width - 24 - LEFT - (cols.length - 1) * 6) / Math.max(1, cols.length));
  const y = (m: number) => (m - from) * PX;
  const closed = (key: string, a: number, b: number, label: string) => (b <= a ? null : (
    <V key={key} cls="absolute items-center justify-center rounded-lg bg-white/[0.05]" style={{ top: y(a) + 1, height: (b - a) * PX - 2, left: 0, right: 0 }}>
      {(b - a) * PX >= 18 ? <T cls="text-[11px] text-slate-500">{label}</T> : null}
    </V>
  ));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <V>
        <V cls="flex-row" style={{ gap: 6, paddingLeft: LEFT }}>
          {cols.map(({ m }) => (
            <P key={m.id} onPress={() => onPerson(m.id)} accessibilityLabel={`Kalendar: ${m.name}`} cls="items-center py-2" style={{ width: colW }}>
              <T cls="text-[13px] font-bold text-white" numberOfLines={1}>{m.id === OWNER ? 'Ja' : m.name.split(' ')[0]}</T>
            </P>
          ))}
        </V>
        <V cls="flex-row" style={{ gap: 6 }}>
          <V style={{ width: LEFT - 6, height }}>
            {Array.from({ length: (to - from) / 60 }, (_, i) => <T key={i} cls="absolute text-[11px] text-slate-500" style={{ top: i * 60 * PX - 1 }}>{hm(from + i * 60)}</T>)}
          </V>
          {cols.map(({ m, shape, away, rows: own }) => (
            <V key={m.id} cls="overflow-hidden rounded-xl border border-white/[0.07] bg-gray-900" style={{ width: colW, height }}>
              {Array.from({ length: (to - from) / 60 - 1 }, (_, i) => <V key={i} cls="absolute bg-white/[0.05]" style={{ top: (i + 1) * 60 * PX, left: 0, right: 0, height: 1 }} />)}
              {shape ? (
                <>
                  {closed('a', from, shape.from, 'ne radi')}
                  {shape.off.map(([a, b]) => closed(`p${a}`, a, b, b - a <= 90 ? 'Pauza' : 'Zaključano'))}
                  {closed('b', shape.to, to, 'ne radi')}
                </>
              ) : closed('x', from, to, away ? 'na odmoru' : 'ne radi')}
              {own.map((r) => {
                const s = minOf(r);
                const h = Math.max(30, Math.min(durationOf(r.duration_minutes), to - s)) * PX - 2;
                return (
                  <P key={r.id} onPress={() => onOpen(r.id)} accessibilityLabel={`${hm(s)} ${r.customer_name || 'Klijent'}`} cls="absolute overflow-hidden rounded-lg px-1.5 py-1" style={{ top: y(s) + 1, height: h, left: 2, right: 2, backgroundColor: m.id === OWNER ? A.b600 : employeeColor(m.id), opacity: statusKind(r.status) === 'completed' ? 0.6 : 1 }}>
                    <T cls="text-[12px] font-bold" style={{ color: ON_COLOR }} numberOfLines={1}>{r.customer_name || 'Klijent'}</T>
                    {h >= 46 ? <T cls="text-[10px]" style={{ color: ON_COLOR }} numberOfLines={1}>{hm(s)} · {String(r.service_name || '').split(' · ')[0]}</T> : null}
                  </P>
                );
              })}
            </V>
          ))}
        </V>
      </V>
    </ScrollView>
  );
}
