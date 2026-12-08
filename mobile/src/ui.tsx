import React, { createContext, useContext } from 'react';
import { Pressable, Text, TextInput, View, type ImageStyle, type PressableProps, type TextInputProps, type TextProps, type ViewProps } from 'react-native';
import Image from './CImage';
import { LinearGradient, type LinearGradientProps } from 'expo-linear-gradient';
import { mapColor, mapStyle, tw, type TwTheme } from './tw';
import { LIGHT_SOLID_CLASSES, LIGHT_SOLID_RESTORE } from './lightTheme';

// Tema panela (boja i pozadina iz "Izgled panela"); van panela je null.
export const ThemeCtx = createContext<TwTheme | null>(null);

// U svijetloj temi, na punoj boji (dugme bg-blue-500 i sl.) bijeli tekst ostaje bijel, kao na webu.
function childTheme(cls: string, th: TwTheme | null): TwTheme | null {
  if (!th || !th.light) return th;
  if (!cls.split(/\s+/).some((c) => LIGHT_SOLID_CLASSES.has(c))) return th;
  return { id: `${th.id}~s`, colors: { ...th.colors, ...LIGHT_SOLID_RESTORE }, light: true };
}
function Themed({ th, children }: { cls: string; th: TwTheme | null; children: React.ReactNode }) {
  const parent = useContext(ThemeCtx);
  return parent === th ? <>{children}</> : <ThemeCtx.Provider value={th}>{children}</ThemeCtx.Provider>;
}

// Svijetla tema: dugmad bg-blue-500/600 dobiju prelaz #2F5BFF → #6D4CFF, kao na webu (globals.css).
function lightButton(cls: string, th: TwTheme | null) {
  return !!th?.light && /(^|\s)bg-blue-(500|600)(\s|$)/.test(cls);
}
function ButtonFill({ box }: { box: Record<string, any> }) {
  const r = { borderRadius: box.borderRadius, borderTopLeftRadius: box.borderTopLeftRadius, borderTopRightRadius: box.borderTopRightRadius, borderBottomLeftRadius: box.borderBottomLeftRadius, borderBottomRightRadius: box.borderBottomRightRadius };
  return <LinearGradient pointerEvents="none" colors={['#2F5BFF', '#6D4CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, r]} />;
}

// Prelaz bojama prati temu (boje se mijenjaju isto kao u className).
export function LG({ colors, ...rest }: LinearGradientProps) {
  const th = useContext(ThemeCtx);
  return <LinearGradient colors={(th ? colors.map((c) => mapColor(c as string, th)) : colors) as any} {...rest} />;
}

// Mali sloj iznad React Native-a da se className s weba prepiše 1:1:
// V = div, T = tekst, P = dugme/link, Img = slika, Input = polje.
// Boja i font teksta se nasljeđuju od roditelja kao u CSS-u.

const TEXT_KEYS = ['color', 'fontSize', 'lineHeight', 'fontWeight', 'letterSpacing', 'textTransform', 'textAlign', 'fontStyle', 'textDecorationLine'];
type TextStyle = Record<string, any>;
// _root: boja teksta nije nigdje zadana (kao boja body-ja na webu), pa prati temu.
const Inherit = createContext<TextStyle>({ color: '#ffffff', fontSize: 16, fontWeight: '400', _root: true });

const MANROPE: Record<string, string> = {
  '400': 'Manrope_400Regular', '500': 'Manrope_500Medium', '600': 'Manrope_600SemiBold', '700': 'Manrope_700Bold', '800': 'Manrope_800ExtraBold', '900': 'Manrope_800ExtraBold',
};
const BRICOLAGE: Record<string, string> = {
  '400': 'BricolageGrotesque_400Regular', '500': 'BricolageGrotesque_500Medium', '600': 'BricolageGrotesque_600SemiBold', '700': 'BricolageGrotesque_700Bold', '800': 'BricolageGrotesque_800ExtraBold', '900': 'BricolageGrotesque_800ExtraBold',
};

function split(style: Record<string, any>) {
  const text: TextStyle = {};
  const box: Record<string, any> = {};
  for (const [k, v] of Object.entries(style)) (TEXT_KEYS.includes(k) ? text : box)[k] = v;
  return { text, box };
}

export function V({ cls = '', style, children, ...rest }: ViewProps & { cls?: string }) {
  const th = childTheme(cls, useContext(ThemeCtx));
  const parent = useContext(Inherit);
  const { text, box } = split(tw(cls, th));
  const inner = Object.keys(text).length ? { ...parent, ...text, _root: parent._root && !text.color } : parent;
  return (
    <Inherit.Provider value={inner}>
      <View style={[box, mapStyle(style, th)]} {...rest}>{lightButton(cls, th) ? <ButtonFill box={box} /> : null}<Themed cls={cls} th={th}>{children}</Themed></View>
    </Inherit.Provider>
  );
}

// display = naslovi (h1, h2) u fontu Bricolage Grotesque, kao na webu.
export function T({ cls = '', style, display, children, ...rest }: TextProps & { cls?: string; display?: boolean }) {
  const th = childTheme(cls, useContext(ThemeCtx));
  const parent = useContext(Inherit);
  const own = tw(cls, th);
  const ownText = split(own).text;
  const s: TextStyle = { ...parent, ...ownText, _root: parent._root && !ownText.color };
  if (s._root) s.color = mapColor('#ffffff', th);
  const weight = String(s.fontWeight || '400');
  const fontFamily = (display ? BRICOLAGE : MANROPE)[weight] || MANROPE['400'];
  const { box } = split(own);
  const ls = display && s.letterSpacing === undefined ? -0.035 * (s.fontSize || 16) : s.letterSpacing;
  return (
    <Text allowFontScaling={false} style={[box, { ...s, _root: undefined, fontWeight: undefined, fontFamily, letterSpacing: ls }, mapStyle(style, th)]} {...rest}>
      <Inherit.Provider value={s}>{children}</Inherit.Provider>
    </Text>
  );
}

// Pritisak kao na webu (html.app-ui button:active): dugme lagano utone, scale 0.97.
const PRESSED = { transform: [{ scale: 0.97 }] };
export function P({ cls = '', style, children, pressedCls, ...rest }: PressableProps & { cls?: string; pressedCls?: string; children?: React.ReactNode }) {
  const th = childTheme(cls, useContext(ThemeCtx));
  const parent = useContext(Inherit);
  const { text, box } = split(tw(cls, th));
  const inner = Object.keys(text).length ? { ...parent, ...text, _root: parent._root && !text.color } : parent;
  return (
    <Inherit.Provider value={inner}>
      <Pressable
        style={({ pressed }) => [box, pressed ? (pressedCls ? split(tw(pressedCls, th)).box : PRESSED) : null, typeof style === 'function' ? style : mapStyle(style as any, th)]}
        {...rest}
      >
        {lightButton(cls, th) ? <ButtonFill box={box} /> : null}
        <Themed cls={cls} th={th}>{children}</Themed>
      </Pressable>
    </Inherit.Provider>
  );
}

export function Img({ cls = '', uri, style }: { cls?: string; uri: string; style?: ImageStyle }) {
  const th = useContext(ThemeCtx);
  const s = tw(cls, th);
  const { resizeMode, ...rest } = s;
  return <Image source={{ uri }} resizeMode={(resizeMode || 'cover') as any} style={[rest as ImageStyle, style]} />;
}

export function Input({ cls = '', style, ...rest }: TextInputProps & { cls?: string }) {
  const th = useContext(ThemeCtx);
  const s = tw(cls, th);
  const weight = String(s.fontWeight || '400');
  return (
    <TextInput
      allowFontScaling={false}
      placeholderTextColor={mapColor('#64748b', th)}
      style={[{ ...s, fontWeight: undefined, fontFamily: MANROPE[weight], color: s.color || '#ffffff' }, style]}
      {...rest}
    />
  );
}

// Boja zadana direktno (pozadina ekrana, indikator): prati temu.
export function useC() {
  const th = useContext(ThemeCtx);
  return (c: string) => mapColor(c, th);
}
