import React, { useEffect, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';
import Icon, { type IconName } from './Icon';
import { P, T, V } from './ui';
import { useMode, type ColorMode } from './mode';

// Prekidač teme: prepisano iz components/ThemeSwitch.tsx (Svijetla / Tamna / Sistem, pilula koja klizi).
const OPTIONS: { id: ColorMode; icon: IconName; bs: string; en: string }[] = [
  { id: 'light', icon: 'sun', bs: 'Svijetla', en: 'Light' },
  { id: 'dark', icon: 'moon', bs: 'Tamna', en: 'Dark' },
  { id: 'system', icon: 'monitor', bs: 'Sistem', en: 'System' },
];

export default function ThemeSwitch({ lang = 'bs', compact = false }: { lang?: 'bs' | 'en'; compact?: boolean }) {
  const { mode, resolved, setMode } = useMode();
  const [w, setW] = useState(0);
  const idx = Math.max(0, OPTIONS.findIndex((o) => o.id === mode));
  const x = useRef(new Animated.Value(idx)).current;
  useEffect(() => { Animated.timing(x, { toValue: idx, duration: 500, useNativeDriver: true }).start(); }, [idx, x]);
  const sysLabel = lang === 'en' ? (resolved === 'dark' ? 'System · dark' : 'System · light') : resolved === 'dark' ? 'Sistem · tamna' : 'Sistem · svijetla';
  const seg = (w - 8) / 3;
  return (
    <V>
      {!compact ? (
        <V cls="flex flex-row items-center justify-between">
          <T cls="text-[15px] font-semibold">{lang === 'en' ? 'App appearance' : 'Izgled aplikacije'}</T>
          {mode === 'system' ? <T cls="text-xs text-slate-400">{sysLabel}</T> : null}
        </V>
      ) : null}
      <V cls={`${compact ? '' : 'mt-3'} flex flex-row rounded-xl border border-white/[0.07] bg-white/[0.04] p-1`} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 4, bottom: 4, left: 4, width: seg, transform: [{ translateX: x.interpolate({ inputRange: [0, 2], outputRange: [0, seg * 2] }) }] }}>
            <V cls="flex-1 rounded-[10px] bg-blue-600" />
          </Animated.View>
        ) : null}
        {OPTIONS.map((o) => {
          const on = o.id === mode;
          return (
            <P key={o.id} onPress={() => setMode(o.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} cls={`flex-1 flex-row ${compact ? 'h-9' : 'h-10'} items-center justify-center gap-1.5 rounded-[10px]`} pressedCls="opacity-80">
              <Icon name={o.icon} size={16} color={on ? '#ffffff' : '#94a3b8'} />
              <T cls={`${compact ? 'text-[12px]' : 'text-[13px]'} font-bold ${on ? 'text-white' : 'text-slate-400'}`}>{lang === 'en' ? o.en : o.bs}</T>
            </P>
          );
        })}
      </V>
      {!compact ? <T cls="mt-2 text-xs text-slate-400">{lang === 'en' ? 'System follows your phone or computer setting.' : 'Sistem prati postavku vašeg telefona ili računara.'}</T> : null}
    </V>
  );
}
