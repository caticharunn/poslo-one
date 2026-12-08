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
  const [shown, setShown] = useState(0);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    const start = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / DURATION);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(value * e);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    setShown(0);
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [value, entry]);
  const out = format ? format(shown) : Math.round(shown).toLocaleString('bs-BA');
  return <T cls={cls} style={style}>{out}</T>;
}

// Vrijednost 0..100 koja raste od nule pri svakom ulasku (za visinu stupca ili širinu trake).
export function useGrow(pct: number, entry: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: pct, duration: DURATION, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, entry, v]);
  return v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
}
export function GrowBar({ pct, entry, children, style }: { pct: number; entry: number; children: React.ReactNode; style?: any }) {
  const h = useGrow(pct, entry);
  return <Animated.View style={[{ height: h, width: '100%' }, style]}>{children}</Animated.View>;
}
export function GrowFill({ pct, entry, children, style }: { pct: number; entry: number; children: React.ReactNode; style?: any }) {
  const w = useGrow(pct, entry);
  return <Animated.View style={[{ width: w, height: '100%' }, style]}>{children}</Animated.View>;
}
