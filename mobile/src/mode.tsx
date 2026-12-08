import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeCtx } from './ui';
import { LIGHT } from './lightTheme';
import type { TwTheme } from './tw';

// Svijetla / tamna / sistemska tema za cijelu aplikaciju, isto kao utils/colorMode.ts na webu (ključ poslo_mode).
export type ColorMode = 'light' | 'dark' | 'system';
export type Resolved = 'light' | 'dark';
export const MODE_KEY = 'poslo_mode';
export const THEME_BG: Record<Resolved, string> = { dark: '#030712', light: '#EEF3FF' };

type Ctx = { mode: ColorMode; resolved: Resolved; setMode: (m: ColorMode) => void };
const ModeCtx = createContext<Ctx>({ mode: 'dark', resolved: 'dark', setMode: () => {} });
export const useMode = () => useContext(ModeCtx);
export const LIGHT_THEME: TwTheme = { id: 'light', colors: LIGHT, light: true };

export function ModeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setLocal] = useState<ColorMode>('dark');
  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY).then((v) => { if (v === 'light' || v === 'system') setLocal(v); }).catch(() => {});
  }, []);
  const resolved: Resolved = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;
  const value = useMemo(() => ({
    mode, resolved,
    setMode: (m: ColorMode) => { setLocal(m); AsyncStorage.setItem(MODE_KEY, m).catch(() => {}); },
  }), [mode, resolved]);
  return (
    <ModeCtx.Provider value={value}>
      <ThemeCtx.Provider value={resolved === 'light' ? LIGHT_THEME : null}>{children}</ThemeCtx.Provider>
    </ModeCtx.Provider>
  );
}
