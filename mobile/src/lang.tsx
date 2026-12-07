import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Jezik kao na webu (BS / EN prekidač u zaglavlju), pamti se na uređaju.
export type Lang = 'bs' | 'en';
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'bs', setLang: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('bs');
  useEffect(() => {
    AsyncStorage.getItem('poslo_lang').then((v) => (v === 'en' || v === 'bs') && setLangState(v)).catch(() => {});
  }, []);
  const setLang = (l: Lang) => {
    setLangState(l);
    AsyncStorage.setItem('poslo_lang', l).catch(() => {});
  };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
export function useT<T>(text: { bs: T; en: T }): T {
  return text[useContext(Ctx).lang];
}
