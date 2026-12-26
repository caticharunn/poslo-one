import React, { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, Platform, View } from 'react-native';
import { useLift } from '../BottomBar';
import { Glass } from '../Glass';
import { EASE_OUT } from '../motion';
import { useT } from '../lang';
import { P, T } from '../ui';

// Traka na dnu stranice firme: izabrana usluga, cijena i sljedeći korak. Dodir samo pomjeri ekran na taj korak;
// zakazivanje se i dalje potvrđuje dugmetom u pregledu.
const TEXT = {
  bs: { day: 'Izaberi dan', time: 'Izaberi vrijeme', stay: 'Izaberi datume', review: 'Nastavi', inquiry: 'Pošalji upit' },
  en: { day: 'Choose a day', time: 'Choose a time', stay: 'Choose dates', review: 'Continue', inquiry: 'Send inquiry' },
};
const HEIGHT = 68;

export function useBookBarSpace() {
  return useLift() + HEIGHT;
}

export default function BookBar({ show, title, price, step, onPress }: { show: boolean; title: string; price: string; step: keyof typeof TEXT['bs']; onPress: () => void }) {
  const t = useT(TEXT);
  const lift = useLift();
  const hidden = HEIGHT + lift + 20;
  const [typing, setTyping] = useState(false);
  const up = show && !typing;
  const y = useRef(new Animated.Value(hidden)).current;
  useEffect(() => {
    Animated.timing(y, { toValue: up ? 0 : hidden, duration: up ? 320 : 220, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [up, hidden, y]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  // Dok traka silazi, ostaje zadnji tekst (ne isprazni se pred očima).
  const last = useRef({ title, price, step });
  if (show) last.current = { title, price, step };
  const v = last.current;
  return (
    <Animated.View pointerEvents={up ? 'box-none' : 'none'} accessibilityElementsHidden={!up} importantForAccessibility={up ? 'auto' : 'no-hide-descendants'} style={{ position: 'absolute', left: 14, right: 14, bottom: lift, alignItems: 'center', transform: [{ translateY: y }] }}>
      <Glass radius={26} style={{ width: '100%', maxWidth: 460, height: HEIGHT }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 18, paddingRight: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T cls="text-xs font-semibold text-slate-300" numberOfLines={1}>{v.title}</T>
            <T cls="text-lg font-extrabold text-white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{v.price}</T>
          </View>
          <P onPress={onPress} accessibilityRole="button" cls="h-[52px] items-center justify-center overflow-hidden rounded-[19px] bg-blue-600 px-5">
            <T cls="text-[15px] font-bold text-white" numberOfLines={1}>{t[v.step]}</T>
          </P>
        </View>
      </Glass>
    </Animated.View>
  );
}
