import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { T } from '../ui';

// Punjenje brojeva i stupaca: svaki put kad se ekran otvori, krene od nule do prave vrijednosti (1,2 s).
const DURATION = 1200;
export function useEntry() {
  const [n, setN] = useState(0);
  useFocusEffect(useCallback(() => { setN((x) => x + 1); }, []));
  return n;
}

export function CountUp({ value, entry, format, cls, style }: { value: number; entry: number; format?: (n: number) => string; cls?: string; style?: any }) {
  const [shown, setShown] = useState(value);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (!value) { setShown(0); return; }
    // Osvježava samo ovaj broj, najviše 30 puta u sekundi (dovoljno glatko, a manje posla za telefon).
    const start = Date.now();
    let last = 0;
    const tick = () => {
      const now = Date.now();
      const p = Math.min(1, (now - start) / DURATION);
      if (now - last >= 33 || p === 1) {
        last = now;
        setShown(value * (1 - Math.pow(1 - p, 3)));
      }
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    setShown(0);
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [value, entry]);
  const out = format ? format(shown) : Math.round(shown).toLocaleString('bs-BA');
  return <T cls={cls} style={style}>{out}</T>;
}

// Stupci i trake rastu od nule pri svakom ulasku. Animaciju radi telefon sam (native), bez posla za JavaScript po sličici.
function useGrowNative(entry: number, deps: unknown) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: DURATION, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [entry, deps, v]);
  return v;
}
export function GrowBar({ pct, entry, children, style }: { pct: number; entry: number; children: React.ReactNode; style?: any }) {
  const v = useGrowNative(entry, pct);
  return <Animated.View style={[{ height: `${pct}%`, width: '100%', transformOrigin: 'bottom', transform: [{ scaleY: v }] }, style]}>{children}</Animated.View>;
}
export function GrowFill({ pct, entry, children, style }: { pct: number; entry: number; children: React.ReactNode; style?: any }) {
  const v = useGrowNative(entry, pct);
  return <Animated.View style={[{ width: `${pct}%`, height: '100%', transformOrigin: 'left', transform: [{ scaleX: v }] }, style]}>{children}</Animated.View>;
}
