import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../Icon';
import { P, T, V } from '../ui';
import { useAccent } from './theme';

// Izbori iz panela (zamjena za <select> i polje za datum na webu).

export function Select<Vv extends string | number>({ value, options, onChange, label, cls = '', textCls = 'text-sm text-white', disabled, placeholder }: {
  value: Vv; options: { value: Vv; label: string }[]; onChange: (v: Vv) => void; label: string; cls?: string; textCls?: string; disabled?: boolean; placeholder?: string;
}) {
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const list = useRef<FlatList>(null);
  const current = options.find((o) => o.value === value);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <>
      <P disabled={disabled} onPress={() => setOpen(true)} accessibilityLabel={label} cls={`flex flex-row items-center justify-between gap-2 ${cls} ${disabled ? 'opacity-60' : ''}`}>
        <T cls={current ? textCls : 'text-sm text-slate-500'} numberOfLines={1}>{current?.label ?? placeholder ?? ''}</T>
        <Icon name="chevron" size={14} color="#64748b" />
      </P>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable onPress={() => setOpen(false)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <V cls="rounded-t-3xl border border-white/10 bg-gray-900" style={{ maxHeight: '70%', paddingBottom: insets.bottom }}>
            <T cls="border-b border-white/[0.06] px-5 py-4 text-base font-semibold text-white">{label}</T>
            <FlatList ref={list} data={options} keyExtractor={(o) => String(o.value)} initialScrollIndex={index > 4 ? index - 3 : 0}
              getItemLayout={(_, i) => ({ length: 48, offset: 48 * i, index: i })}
              renderItem={({ item }) => {
                const on = item.value === value;
                return (
                  <P onPress={() => { onChange(item.value); setOpen(false); }} cls={`h-12 flex-row items-center justify-between px-5 ${on ? 'bg-blue-500/15' : ''}`}>
                    <T cls={`text-[15px] ${on ? 'font-semibold text-blue-300' : 'text-slate-200'}`}>{item.label}</T>
                    {on ? <Icon name="check" size={16} color={A.b300} /> : null}
                  </P>
                );
              }} />
          </V>
        </View>
      </Modal>
    </>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
// Kratak izbor vremena (svakih 15 min), kao TimeSelect na webu.
export function TimeSelect({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  const v = value.slice(0, 5);
  const list = v && !TIMES.includes(v) ? [...TIMES, v].sort() : TIMES;
  return <Select value={v} onChange={onChange} label={label} disabled={disabled} options={list.map((t) => ({ value: t, label: t }))}
    cls="h-9 w-[78px] justify-center rounded-lg bg-white/[0.06] px-2" textCls="text-[13px] font-semibold text-white" />;
}

const MONTHS = ['Januar', 'Februar', 'Mart', 'April', 'Maj', 'Juni', 'Juli', 'August', 'Septembar', 'Oktobar', 'Novembar', 'Decembar'];
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Polje za datum: kalendar mjeseca u donjem prozoru. Vrijednost je 'YYYY-MM-DD' kao na webu.
export function DateField({ value, onChange, min, cls }: { value: string; onChange: (v: string) => void; min?: string; cls: string }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const base = value || min || keyOf(new Date());
  const [month, setMonth] = useState(() => new Date(`${base.slice(0, 7)}-01T12:00:00`));
  useEffect(() => { if (open) setMonth(new Date(`${(value || min || keyOf(new Date())).slice(0, 7)}-01T12:00:00`)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = value ? value.split('-').reverse().join('.') + '.' : '';
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => keyOf(new Date(month.getFullYear(), month.getMonth(), i + 1, 12)))];
  }, [month]);
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1, 12));
  return (
    <>
      <P onPress={() => setOpen(true)} cls={`flex min-h-11 flex-row items-center justify-between ${cls}`}>
        <T cls={value ? 'text-base text-white' : 'text-base text-slate-500'}>{shown || 'Izaberite datum'}</T>
        <Icon name="calendar" size={16} color="#94a3b8" />
      </P>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable onPress={() => setOpen(false)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <V cls="rounded-t-3xl border border-white/10 bg-gray-900 p-5" style={{ paddingBottom: Math.max(20, insets.bottom) }}>
            <V cls="mb-3 flex flex-row items-center justify-between">
              <P onPress={() => shift(-1)} accessibilityLabel="Prethodni mjesec" cls="h-10 w-10 items-center justify-center rounded-full bg-white/[0.06]"><T cls="text-lg text-white">‹</T></P>
              <T cls="text-base font-semibold text-white">{MONTHS[month.getMonth()]} {month.getFullYear()}</T>
              <P onPress={() => shift(1)} accessibilityLabel="Sljedeći mjesec" cls="h-10 w-10 items-center justify-center rounded-full bg-white/[0.06]"><T cls="text-lg text-white">›</T></P>
            </V>
            <V cls="flex flex-row">
              {['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'].map((d) => <T key={d} cls="py-1 text-center text-[11px] font-semibold text-slate-500" style={{ width: `${100 / 7}%` }}>{d}</T>)}
            </V>
            <V cls="flex flex-row flex-wrap">
              {cells.map((k, i) => {
                if (!k) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, height: 44 }} />;
                const off = !!min && k < min;
                const on = k === value;
                return (
                  <View key={k} style={{ width: `${100 / 7}%`, height: 44, padding: 2 }}>
                    <P disabled={off} onPress={() => { onChange(k); setOpen(false); }} cls={`flex-1 items-center justify-center rounded-lg ${on ? 'bg-blue-500' : ''} ${off ? 'opacity-30' : ''}`}>
                      <T cls={`text-sm ${on ? 'font-bold text-white' : 'text-slate-200'}`}>{Number(k.slice(8))}</T>
                    </P>
                  </View>
                );
              })}
            </V>
          </V>
        </View>
      </Modal>
    </>
  );
}
