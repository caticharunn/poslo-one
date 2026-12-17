'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { initialLang, saveLang, type Lang } from '../../utils/bookingText';
import { convertDeep, type UiLang } from '../../utils/langConvert';

// Jezik javnog dijela stranice: BS, HR, SR, EN.
// `lang` je ključ rječnika (bs/en); HR i SR koriste bosanski tekst kroz pretvarač (isto kao u aplikaciji).
type LangState = { lang: Lang; ui: UiLang; setLang: (lang: UiLang) => void };

const LangContext = createContext<LangState>({ lang: 'bs', ui: 'bs', setLang: () => {} });
const UI_KEY = 'poslo_one_ui_lang';

function initialUi(): UiLang {
  try {
    const saved = localStorage.getItem(UI_KEY);
    if (saved === 'bs' || saved === 'hr' || saved === 'sr' || saved === 'en') return saved;
  } catch {
    // bez spremanja
  }
  const base = initialLang();
  if (base === 'en') return 'en';
  const nav = typeof navigator !== 'undefined' ? (navigator.languages?.[0] || navigator.language || '').toLowerCase() : '';
  if (/^hr\b/.test(nav)) return 'hr';
  if (/^sr\b/.test(nav)) return 'sr';
  return 'bs';
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [ui, setUi] = useState<UiLang>('bs');

  useEffect(() => {
    const detected = initialUi();
    // Odgođeno da React ne prijavljuje setState direktno u efektu.
    setTimeout(() => setUi(detected), 0);
    document.documentElement.lang = detected;
    // Skripta u <head> sakrije sadržaj dok se ne odredi engleski, da ne bljesne bosanski.
    requestAnimationFrame(() => document.documentElement.classList.remove('lang-pending'));
  }, []);

  const setLang = useCallback((next: UiLang) => {
    setUi(next);
    saveLang(next === 'en' ? 'en' : 'bs');
    try {
      localStorage.setItem(UI_KEY, next);
    } catch {
      // bez spremanja
    }
    document.documentElement.lang = next;
  }, []);

  const value = useMemo(() => ({ lang: (ui === 'en' ? 'en' : 'bs') as Lang, ui, setLang }), [ui, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

// Vrati tekstove za trenutni jezik: const t = useT({ bs: {...}, en: {...} }).
export function useT<T>(dict: { bs: T; en: T }): T {
  const { ui } = useContext(LangContext);
  return useMemo(() => (ui === 'en' ? dict.en : ui === 'bs' ? dict.bs : convertDeep(dict.bs, ui)), [dict, ui]);
}
