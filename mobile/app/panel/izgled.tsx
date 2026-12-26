import React from 'react';
import { ScrollView, View } from 'react-native';
import Icon from '../../src/Icon';
import { P, T, V, ThemeCtx } from '../../src/ui';
import { usePref } from '../../src/panel/prefs';
import { ACCENTS } from '../../src/panel/theme';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Izgled panela: prepisano iz app/dashboard/izgled/page.tsx. Ista postavka kao na webu (sinhronizuje se s nalogom).
type Surface = 'midnight' | 'graphite';
type Theme = { accent: string; surface: Surface; radius: string; density: string };
const DEFAULT: Theme = { accent: '#3b82f6', surface: 'midnight', radius: 'soft', density: 'comfortable' };
const SURFACES: { value: Surface; label: string; text: string; bg: string; card: string }[] = [
  { value: 'midnight', label: 'Ponoćna', text: 'Tamnoplava, kao POSLO ONE', bg: '#04060c', card: '#0a0e18' },
  { value: 'graphite', label: 'Grafit', text: 'Neutralna, skoro crna', bg: '#09090b', card: '#131316' },
];
const PANEL = 'rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';

export default function AppearancePage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const [raw, setRaw] = usePref('poslo-theme');
  let theme = DEFAULT;
  try { if (raw) theme = { ...DEFAULT, ...JSON.parse(raw) }; } catch { /* zadano */ }
  const update = (partial: Partial<Theme>) => setRaw(JSON.stringify({ ...theme, ...partial }));
  const current = ACCENTS.find((a) => a.hex.toLowerCase() === theme.accent.toLowerCase());

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }}>
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">Izgled panela</T>
        <T cls="mt-1 text-sm text-slate-400">Izaberite boju i pozadinu. Panel se mijenja odmah, samo za vas, i pamti se uz vaš nalog.</T>
      </V>
      <V cls={PANEL}>
        <V cls="flex flex-row items-center justify-between gap-3">
          <T cls="text-base font-semibold text-white">Boja</T>
          <T cls="text-xs text-slate-400">{current ? current.name : 'Vlastita boja'}</T>
        </V>
        <V cls="mt-4 flex flex-row flex-wrap gap-y-4">
          {ACCENTS.map((accent) => {
            const selected = theme.accent.toLowerCase() === accent.hex.toLowerCase();
            return (
              <P key={accent.hex} onPress={() => update({ accent: accent.hex })} accessibilityLabel={accent.name} cls="w-1/4 items-center gap-2">
                <View style={{ height: 56, width: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: accent.hex, borderWidth: selected ? 2 : 0, borderColor: '#ffffff' }}>
                  {selected ? <ThemeCtx.Provider value={null}><Icon name="check" size={20} color="#fff" /></ThemeCtx.Provider> : null}
                </View>
                <T cls={`text-[11px] ${selected ? 'font-semibold text-white' : 'text-slate-400'}`}>{accent.name}</T>
              </P>
            );
          })}
          {!current ? (
            <V cls="w-1/4 items-center gap-2">
              <View style={{ height: 56, width: 56, borderRadius: 16, borderWidth: 2, borderColor: '#ffffff', backgroundColor: theme.accent }} />
              <T cls="text-[11px] text-slate-400">Vlastita</T>
            </V>
          ) : null}
        </V>
      </V>
      <V cls={PANEL}>
        <T cls="text-base font-semibold text-white">Pozadina</T>
        <V cls="mt-4 gap-3">
          {SURFACES.map((s) => {
            const selected = theme.surface === s.value;
            return (
              <P key={s.value} onPress={() => update({ surface: s.value })} cls={`flex flex-row items-center gap-4 rounded-[11px] border p-3 ${selected ? 'border-blue-500/70 bg-blue-500/10' : 'border-white/[0.08]'}`}>
                <V cls="h-14 w-20 justify-end gap-1 rounded-xl border border-white/[0.08] p-2" style={{ backgroundColor: s.bg }}>
                  <V cls="h-2 w-10 rounded-full bg-blue-500" />
                  <V cls="h-4 rounded-md" style={{ backgroundColor: s.card }} />
                </V>
                <V>
                  <T cls="text-sm font-semibold text-white">{s.label}</T>
                  <T cls="text-xs text-slate-400">{s.text}</T>
                </V>
              </P>
            );
          })}
        </V>
      </V>
      <P onPress={() => update({ ...DEFAULT })} cls="self-start"><T cls="text-xs font-medium text-slate-400">Vrati početni izgled</T></P>
    </ScrollView>
  );
}
