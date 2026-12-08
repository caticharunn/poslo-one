import React, { createContext, useContext } from 'react';
import { Image, Pressable, Text, TextInput, View, type ImageStyle, type PressableProps, type TextInputProps, type TextProps, type ViewProps } from 'react-native';
import { tw, type TwTheme } from './tw';

// Tema panela (boja i pozadina iz "Izgled panela"); van panela je null.
export const ThemeCtx = createContext<TwTheme | null>(null);

// Mali sloj iznad React Native-a da se className s weba prepiše 1:1:
// V = div, T = tekst, P = dugme/link, Img = slika, Input = polje.
// Boja i font teksta se nasljeđuju od roditelja kao u CSS-u.

const TEXT_KEYS = ['color', 'fontSize', 'lineHeight', 'fontWeight', 'letterSpacing', 'textTransform', 'textAlign', 'fontStyle', 'textDecorationLine'];
type TextStyle = Record<string, any>;
const Inherit = createContext<TextStyle>({ color: '#ffffff', fontSize: 16, fontWeight: '400' });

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
  const th = useContext(ThemeCtx);
  const parent = useContext(Inherit);
  const { text, box } = split(tw(cls, th));
  const inner = Object.keys(text).length ? { ...parent, ...text } : parent;
  return (
    <Inherit.Provider value={inner}>
      <View style={[box, style]} {...rest}>{children}</View>
    </Inherit.Provider>
  );
}

// display = naslovi (h1, h2) u fontu Bricolage Grotesque, kao na webu.
export function T({ cls = '', style, display, children, ...rest }: TextProps & { cls?: string; display?: boolean }) {
  const th = useContext(ThemeCtx);
  const parent = useContext(Inherit);
  const own = tw(cls, th);
  const s: TextStyle = { ...parent, ...split(own).text };
  const weight = String(s.fontWeight || '400');
  const fontFamily = (display ? BRICOLAGE : MANROPE)[weight] || MANROPE['400'];
  const { box } = split(own);
  const ls = display && s.letterSpacing === undefined ? -0.035 * (s.fontSize || 16) : s.letterSpacing;
  return (
    <Text allowFontScaling={false} style={[box, { ...s, fontWeight: undefined, fontFamily, letterSpacing: ls }, style]} {...rest}>
      {children}
    </Text>
  );
}

export function P({ cls = '', style, children, pressedCls, ...rest }: PressableProps & { cls?: string; pressedCls?: string; children?: React.ReactNode }) {
  const th = useContext(ThemeCtx);
  const parent = useContext(Inherit);
  const { text, box } = split(tw(cls, th));
  const inner = Object.keys(text).length ? { ...parent, ...text } : parent;
  return (
    <Inherit.Provider value={inner}>
      <Pressable
        style={({ pressed }) => [box, pressed ? (pressedCls ? split(tw(pressedCls, th)).box : { opacity: 0.75 }) : null, style as any]}
        {...rest}
      >
        {children}
      </Pressable>
    </Inherit.Provider>
  );
}

export function Img({ cls = '', uri, style }: { cls?: string; uri: string; style?: ImageStyle }) {
  const th = useContext(ThemeCtx);
  const s = tw(cls, th);
  const { resizeMode, ...rest } = s;
  return <Image source={{ uri }} resizeMode={resizeMode || 'cover'} style={[rest as ImageStyle, style]} />;
}

export function Input({ cls = '', style, ...rest }: TextInputProps & { cls?: string }) {
  const th = useContext(ThemeCtx);
  const s = tw(cls, th);
  const weight = String(s.fontWeight || '400');
  return (
    <TextInput
      allowFontScaling={false}
      placeholderTextColor="#64748b"
      style={[{ ...s, fontWeight: undefined, fontFamily: MANROPE[weight], color: s.color || '#ffffff' }, style]}
      {...rest}
    />
  );
}
