'use client';

import { useEffect, useState } from 'react';
import { useLang } from './site/LangProvider';
import { APP_STORE_URL, PLAY_URL } from './home/StoreButtons';

// Diskretna ponuda aplikacije na stranici firme (samo mobilni preglednik; na laptopu i u instaliranoj aplikaciji nema je).
// Rezervacija na webu radi odmah i bez ovoga; aplikacija se nikad ne nameće.
// "Otvori u aplikaciji" pokuša posloone://firma/<slug>; ako se aplikacija ne otvori, vodi u Play Store / App Store.
const TEXT = {
  bs: { q: 'Imate aplikaciju POSLO ONE?', open: 'Otvori u aplikaciji', close: 'Zatvori' },
  en: { q: 'Have the POSLO ONE app?', open: 'Open in app', close: 'Close' },
};
const KEY = 'poslo_open_in_app_hidden';

export default function OpenInApp({ slug }: { slug: string }) {
  const { lang } = useLang();
  const t = TEXT[lang === 'en' ? 'en' : 'bs'];
  const [platform, setPlatform] = useState<'ios' | 'android' | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /android/.test(ua);
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    let hidden = false;
    try { hidden = localStorage.getItem(KEY) === '1'; } catch { /* bez spremanja */ }
    if (standalone || hidden || !(ios || android)) return;
    const id = window.setTimeout(() => setPlatform(ios ? 'ios' : 'android'), 0);
    return () => window.clearTimeout(id);
  }, []);

  if (!platform || !slug) return null;

  const open = () => {
    const store = platform === 'ios' ? APP_STORE_URL : PLAY_URL;
    const timer = window.setTimeout(() => { if (!document.hidden) window.location.href = store; }, 1600);
    const stop = () => { if (document.hidden) window.clearTimeout(timer); };
    document.addEventListener('visibilitychange', stop, { once: true });
    window.location.href = `posloone://firma/${encodeURIComponent(slug)}`;
  };
  const hide = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* bez spremanja */ }
    setPlatform(null);
  };

  return (
    <div className="web-only flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
      <p className="min-w-0 flex-1 text-sm text-slate-300">{t.q}</p>
      <button type="button" onClick={open} className="shrink-0 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500">
        {t.open}
      </button>
      <button type="button" onClick={hide} aria-label={t.close} className="shrink-0 rounded-lg px-2 py-1 text-lg leading-none text-slate-500 hover:text-white">×</button>
    </div>
  );
}
