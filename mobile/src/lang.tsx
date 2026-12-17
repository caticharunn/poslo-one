import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { convertDeep, deviceLang, type AppLang } from './i18n';

// Jezik aplikacije: bs, hr, sr (latinica), en. Prvi put se uzima jezik uređaja, kasnije izbor iz Profila (pamti se).
// `lang` ostaje 'bs' | 'en' (osnova tekstova); `appLang` je stvarni izbor.
export type Lang = 'bs' | 'en';
type Value = { lang: Lang; appLang: AppLang; setLang: (l: AppLang) => void };
const Ctx = createContext<Value>({ lang: 'bs', appLang: 'bs', setLang: () => {} });
const KEY = 'poslo_lang';
const isLang = (v: unknown): v is AppLang => v === 'bs' || v === 'hr' || v === 'sr' || v === 'en';

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [appLang, setAppLang] = useState<AppLang>(deviceLang);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (isLang(v)) setAppLang(v); }).catch(() => {});
  }, []);
  const value = useMemo<Value>(() => ({
    appLang,
    lang: appLang === 'en' ? 'en' : 'bs',
    setLang: (l) => {
      setAppLang(l);
      AsyncStorage.setItem(KEY, l).catch(() => {});
    },
  }), [appLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

// Pretvoreni tekstovi se pamte da se ne računaju pri svakom crtanju.
const cache = new WeakMap<object, Partial<Record<'hr' | 'sr', unknown>>>();
export function useT<T>(text: { bs: T; en: T; hr?: T; sr?: T }): T {
  const { appLang } = useContext(Ctx);
  if (appLang === 'bs' || appLang === 'en') return text[appLang];
  if (text[appLang]) return text[appLang] as T;
  const hit = cache.get(text) || {};
  if (!(appLang in hit)) { hit[appLang] = convertDeep(text.bs, appLang); cache.set(text, hit); }
  return hit[appLang] as T;
}
