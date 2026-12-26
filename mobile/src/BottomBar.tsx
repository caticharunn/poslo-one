import React, { useContext, useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from './Glass';
import Icon, { type IconName } from './Icon';
import { EASE_OUT } from './motion';
import { ThemeCtx } from './ui';
import { mapColor } from './tw';
import { tapFeel } from './haptics';

// Donja traka (nacrt B, 26.12.2026): lebdi iznad sadržaja kao staklo, s natpisom ispod svake ikone.
// Ista je u aplikaciji i u panelu za firme.
export type BarItem = { key: string; label: string; icon: IconName; active: boolean; onPress: () => void };

const HEIGHT = 64;
const PAD = 4;

/** Koliko je traka podignuta od dna: iPhone prati crtu za povlačenje, Android stoji iznad svojih dugmadi. */
export function useLift() {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? Math.max(12, bottom - 8) : bottom + 10;
}
/** Prostor koji traka zauzima od dna ekrana. Ekrani ga dodaju na kraj, da zadnja stavka ostane iznad trake. */
export function useBarSpace() {
  return useLift() + HEIGHT;
}

export default function BottomBar({ items, accent = '#93c5fd' }: { items: BarItem[]; accent?: string }) {
  const th = useContext(ThemeCtx);
  const light = !!th?.light;
  const lift = useLift();
  const [width, setWidth] = useState(0);
  const [typing, setTyping] = useState(false);
  const cell = width > 0 ? (width - PAD * 2) / items.length : 0;
  const active = items.findIndex((i) => i.active);
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  useEffect(() => {
    if (!cell || active < 0) return;
    if (!placed.current) { placed.current = true; x.setValue(active * cell); return; }
    Animated.timing(x, { toValue: active * cell, duration: 280, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [active, cell, x]);
  // Android: tastatura bi podigla traku preko polja za unos, pa se dok se piše skloni.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  if (typing) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: lift, alignItems: 'center' }}>
      <Glass radius={HEIGHT / 2} style={{ width: '100%', maxWidth: 460, height: HEIGHT }}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flex: 1, flexDirection: 'row', paddingHorizontal: PAD }}>
          {cell > 0 && active >= 0 ? (
            <Animated.View pointerEvents="none" style={{ position: 'absolute', left: PAD, top: PAD, bottom: PAD, width: cell, borderRadius: HEIGHT / 2 - PAD, backgroundColor: light ? 'rgba(37,99,235,0.12)' : 'rgba(255,255,255,0.15)', transform: [{ translateX: x }] }} />
          ) : null}
          {items.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => { tapFeel(); item.onPress(); }}
              accessibilityRole="tab"
              accessibilityState={{ selected: item.active }}
              accessibilityLabel={item.label}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.65 : 1 })}
            >
              <Icon name={item.icon} size={22} color={item.active ? accent : light ? '#94a3b8' : '#e2e8f0'} />
              <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: 'Manrope_600SemiBold', fontSize: 11, color: mapColor(item.active ? '#ffffff' : light ? '#94a3b8' : '#e2e8f0', th) }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </Glass>
    </View>
  );
}
