import React, { createContext, useContext, useRef } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { ThemeCtx } from './ui';

// Staklo ispod kojeg se vidi sadržaj (donja traka, dugmad preko slike):
//   iPhone sa iOS 26 i novijim: Appleovo staklo
//   ostali telefoni: zamućenje (stariji Android bez toga, da ne uspori)
//   verzija aplikacije iz trgovine koja još nema dodatak: skoro puna boja, istog oblika
// Dodaci se učitavaju tek kad postoje u aplikaciji, pa starija verzija nikad ne dođe do njih.
const liquid = Platform.OS === 'ios' && (() => {
  try {
    if (!requireOptionalNativeModule('ExpoGlassEffect')) return null;
    const g = require('expo-glass-effect') as typeof import('expo-glass-effect');
    return g.isLiquidGlassAvailable() && g.isGlassEffectAPIAvailable() ? g.GlassView : null;
  } catch { return null; }
})();
const blur = (() => {
  try {
    if (Platform.OS === 'android' && Number(Platform.Version) < 31) return null;
    if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoBlur')) return null;
    return require('expo-blur') as typeof import('expo-blur');
  } catch { return null; }
})();

const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
const TargetCtx = createContext<React.RefObject<any> | null>(null);

/** Ekran sa staklom: children je sadržaj koji se zamućuje, over ono što stoji preko njega. */
export function GlassArea({ children, over }: { children: React.ReactNode; over: React.ReactNode }) {
  const ref = useRef<any>(null);
  const Target: any = Platform.OS === 'android' && blur ? blur.BlurTargetView : View;
  return (
    <TargetCtx.Provider value={ref}>
      <Target ref={ref} style={{ flex: 1 }}>{children}</Target>
      {over}
    </TargetCtx.Provider>
  );
}

/** tone: 'auto' prati temu, 'dark' je uvijek tamno (preko slike). flat: bez Appleovog stakla (za dijelove koji blijede). dense: gušće, za velike površine s tekstom.
 *  apart: staklo u zasebnom prozoru (Modal) ili u samom sadržaju; Android tu ne može zamutiti pozadinu, pa dobije skoro punu boju. */
export function Glass({ radius = 0, tone = 'auto', flat = false, dense = false, apart = false, style, children }: { radius?: number; tone?: 'auto' | 'dark'; flat?: boolean; dense?: boolean; apart?: boolean; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const target = useContext(TargetCtx);
  const light = tone === 'auto' && !!useContext(ThemeCtx)?.light;
  const shape: ViewStyle = { borderRadius: radius, overflow: 'hidden' };
  if (liquid && !flat) {
    const Liquid = liquid;
    return <Liquid glassEffectStyle="regular" colorScheme={light ? 'light' : 'dark'} style={[shape, style]}>{dense ? <View pointerEvents="none" style={[FILL, { backgroundColor: light ? 'rgba(255,255,255,0.6)' : 'rgba(14,20,36,0.45)' }]} /> : null}{children}</Liquid>;
  }
  const edge = { borderWidth: flat ? 0 : 1, borderColor: light ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.14)' };
  if (blur && (Platform.OS !== 'android' || (target && !apart))) {
    const { BlurView } = blur;
    return (
      <View style={[shape, style]}>
        <BlurView intensity={Platform.OS === 'android' ? 60 : 40} tint={light ? 'light' : 'dark'} blurMethod="dimezisBlurViewSdk31Plus" blurTarget={target || undefined} style={[FILL, shape]} />
        <View pointerEvents="none" style={[FILL, edge, { borderRadius: radius, backgroundColor: light ? `rgba(255,255,255,${dense ? 0.88 : 0.55})` : `rgba(22,30,50,${dense ? 0.72 : 0.45})` }]} />
        {children}
      </View>
    );
  }
  return <View style={[shape, edge, { backgroundColor: light ? 'rgba(255,255,255,0.97)' : 'rgba(17,24,42,0.96)' }, style]}>{children}</View>;
}
