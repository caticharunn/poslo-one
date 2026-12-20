import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { T } from '../ui';

// Brojevi i stupci se odmah pokažu s pravom vrijednošću (iz keša), bez punjenja od nule pri svakom ulasku,
// jer je to izgledalo kao ponovno učitavanje. Kad stigne nova vrijednost, broj glatko pređe sa stare na novu.
const DURATION = 600;

/** Zadržano zbog postojećih poziva; ulazak na ekran više ne pokreće animaciju od nule. */
export function useEntry() {
  return 0;
}

export function CountUp({ value, format, cls, style }: { value: number; entry?: number; format?: (n: number) => string; cls?: string; style?: any }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    const start = Date.now();
    let last = 0;
    const tick = () => {
      const now = Date.now();
      const p = Math.min(1, (now - start) / DURATION);
      if (now - last >= 33 || p === 1) {
        last = now;
        const v = from + (value - from) * (1 - Math.pow(1 - p, 3));
        shownRef.current = v;
        setShown(v);
      }
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      // Ako se vrijednost promijeni usred animacije, sljedeća kreće od onoga što se vidi.
    };
  }, [value]);
  const out = format ? format(shown) : Math.round(shown).toLocaleString('bs-BA');
  return <T cls={cls} style={style}>{out}</T>;
}

// Stupci i trake: odmah u punoj visini; promjena vrijednosti se glatko pokaže (native animacija).
function useGrowNative(pct: number) {
  const v = useRef(new Animated.Value(1)).current;
  const prev = useRef(pct);
  useEffect(() => {
    if (prev.current === pct) return;
    const ratio = pct > 0 ? Math.max(0, Math.min(1, prev.current / pct)) : 1;
    prev.current = pct;
    v.setValue(ratio);
    Animated.timing(v, { toValue: 1, duration: DURATION, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [pct, v]);
  return v;
}
export function GrowBar({ pct, children, style }: { pct: number; entry?: number; children: React.ReactNode; style?: any }) {
  const v = useGrowNative(pct);
  return <Animated.View style={[{ height: `${pct}%`, width: '100%', transformOrigin: 'bottom', transform: [{ scaleY: v }] }, style]}>{children}</Animated.View>;
}
export function GrowFill({ pct, children, style }: { pct: number; entry?: number; children: React.ReactNode; style?: any }) {
  const v = useGrowNative(pct);
  return <Animated.View style={[{ width: `${pct}%`, height: '100%', transformOrigin: 'left', transform: [{ scaleX: v }] }, style]}>{children}</Animated.View>;
}
