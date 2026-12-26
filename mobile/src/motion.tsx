import React, { useEffect, useRef, useState } from 'react';
import { useC } from './ui';
import { Glass } from './Glass';
import { useLift } from './lift';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

// Animacije prepisane iz app/globals.css (iste brzine i krivulje kao aplikacija na webu):
//   .app-sheet      gore 0,32 s  cubic-bezier(0.2, 0.8, 0.2, 1)
//   .app-sheet-out  dole 0,24 s  cubic-bezier(0.4, 0, 1, 1)
//   .app-fade       0,25 s ease-out      .app-fade-out 0,24 s ease-in
//   .app-rise       18 px, 0,55 s        .app-item     10 px, 0,35 s (kašnjenje 0,04 s + 0,03 s po stavci)
// Sve se vrti na samom telefonu (native driver), bez posla za JavaScript po sličici.

export const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
export const EASE_IN = Easing.bezier(0.4, 0, 1, 1);
const run = (v: Animated.Value, toValue: number, duration: number, easing: (t: number) => number, delay = 0) =>
  Animated.timing(v, { toValue, duration, easing, delay, useNativeDriver: true });

function useEnter(distance: number, duration: number, delay: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { run(v, 1, duration, EASE_OUT, delay).start(); }, [v, duration, delay]);
  return {
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  };
}

/** .app-rise: dio ekrana lagano izroni odozdo. */
export function Rise({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const a = useEnter(18, 550, delay);
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** .app-item: stavka liste; i = redni broj (stavke ulaze jedna za drugom). */
export function Item({ i = 0, style, children }: { i?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const a = useEnter(10, 350, 40 + Math.min(i, 12) * 30);
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** .app-fade */
export function FadeIn({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { run(v, 1, 250, Easing.out(Easing.ease)).start(); }, [v]);
  return <Animated.View style={[style, { opacity: v }]}>{children}</Animated.View>;
}

/**
 * Otvaranje i zatvaranje donjeg prozora kao na webu: pozadina se zatamni, prozor klizne gore,
 * a pri zatvaranju klizne dole (sadržaj ostaje vidljiv dok ne nestane).
 */
export function useSheet(open: boolean) {
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(open);
  const [h, setH] = useState(height);
  const fade = useRef(new Animated.Value(0)).current;
  const pos = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (open) {
      setMounted(true);
      fade.setValue(0); pos.setValue(1);
      Animated.parallel([run(fade, 1, 250, Easing.out(Easing.ease)), run(pos, 0, 320, EASE_OUT)]).start();
    } else {
      Animated.parallel([run(fade, 0, 240, Easing.in(Easing.ease)), run(pos, 1, 240, EASE_IN)]).start(({ finished }) => { if (finished) setMounted(false); });
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    mounted,
    backdrop: { opacity: fade },
    sheet: { transform: [{ translateY: pos.interpolate({ inputRange: [0, 1], outputRange: [0, h] }) }] },
    onLayout: (e: { nativeEvent: { layout: { height: number } } }) => setH(Math.max(e.nativeEvent.layout.height, 1)),
  };
}

const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** Donji prozor u Modalu (potvrde, obrasci). Zamjena za Modal animationType="slide".
 *  max = najveća visina u odnosu na ekran. Ne stavljati je na sadržaj: tamo je postotak od samog prozora, pa ga skrati i pri dnu ostane crta. */
// Dio ispod prozora koji se oboji kao prozor: neki telefoni Modal ne puste do samog dna ekrana
// (Android traka za navigaciju, iOS prostor za kućni potez), pa se ispod vidjela stranica.
const BLEED = 160;

export function SheetModal({ visible, onClose, dim = 0.6, keyboard = false, fill = '#111827', max, glass = false, children }: { visible: boolean; onClose: () => void; dim?: number; keyboard?: boolean; fill?: string; max?: `${number}%`; glass?: boolean; children: React.ReactNode }) {
  const s = useSheet(visible);
  const lift = useLift();
  const col = useC();
  const last = useRef(children);
  if (visible) last.current = children;
  if (!s.mounted) return null;
  const Wrap: any = keyboard ? KeyboardAvoidingView : View;
  const wrapProps = keyboard ? { behavior: Platform.OS === 'ios' ? 'padding' : undefined } : {};
  const modalProps: any = { navigationBarTranslucent: true };
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent {...modalProps} onRequestClose={onClose}>
      <Wrap {...wrapProps} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[FILL, { bottom: -BLEED, backgroundColor: `rgba(0,0,0,${dim})` }, s.backdrop]}>
          <Pressable style={FILL} onPress={onClose} />
        </Animated.View>
        <Animated.View onLayout={s.onLayout} style={[s.sheet, max ? { maxHeight: max } : null, glass ? { paddingHorizontal: 10, paddingBottom: lift } : null]}>
          {/* glass: prozor lebdi iznad dna, zaobljen sa svih strana (nacrt 4, 27.12.2026). */}
          {glass ? <Glass apart dense radius={32} style={{ flexShrink: 1 }}>{visible ? children : last.current}</Glass> : <>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: -BLEED, height: BLEED + 24, backgroundColor: col(fill) }} />
          {visible ? children : last.current}
          </>}
        </Animated.View>
      </Wrap>
    </Modal>
  );
}
