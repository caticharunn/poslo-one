'use client';

import { useEffect, useState } from 'react';
import { APP_STORE_URL, PLAY_URL } from '../home/StoreButtons';
import { useT } from '../site/LangProvider';

// Samo na mobitelu: Android dobije traku "Instaliraj" na vrhu (iPhone ima Appleovu traku iz Safarija),
// a nakon 25 sekundi na stranici izađe poruka odozdo. Obje se mogu zatvoriti i ne vraćaju se 7 dana.
const KEY_BAR = 'poslo_install_bar_hidden';
const KEY_SHEET = 'poslo_install_sheet_hidden';
const WEEK = 7 * 24 * 60 * 60 * 1000;

const TEXT = {
  bs: { name: 'POSLO ONE', store: 'Besplatno na Google Playu', install: 'Instaliraj', close: 'Zatvori', title: 'POSLO ONE je u aplikaciji', sub: 'Zakazivanje termina, podsjetnici i obavijesti su u aplikaciji POSLO ONE.', cta: 'Instaliraj aplikaciju', later: 'Nastavi na webu' },
  en: { name: 'POSLO ONE', store: 'Free on Google Play', install: 'Install', close: 'Close', title: 'POSLO ONE lives in the app', sub: 'Booking, reminders and notifications are in the POSLO ONE app.', cta: 'Install the app', later: 'Stay on the web' },
};

const hiddenRecently = (key: string) => {
  try { return Date.now() - Number(localStorage.getItem(key) || 0) < WEEK; } catch { return false; }
};
const hide = (key: string) => { try { localStorage.setItem(key, String(Date.now())); } catch {} };

export default function InstallNudge() {
  const t = useT(TEXT);
  const [os, setOs] = useState<'android' | 'ios' | null>(null);
  const [bar, setBar] = useState(false);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const detected = /Android/i.test(ua) ? 'android' : /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : null;
    if (!detected) return;
    const first = setTimeout(() => {
      setOs(detected);
      if (detected === 'android' && !hiddenRecently(KEY_BAR)) setBar(true);
    }, 0);
    const later = hiddenRecently(KEY_SHEET) ? undefined : setTimeout(() => setSheet(true), 25_000);
    return () => { clearTimeout(first); if (later) clearTimeout(later); };
  }, []);

  // Meni na vrhu se spusti ispod trake dok je traka prikazana.
  useEffect(() => {
    if (!bar) document.documentElement.style.removeProperty('--bar-h');
  }, [bar]);
  const measure = (el: HTMLDivElement | null) => {
    if (el) document.documentElement.style.setProperty('--bar-h', `${el.offsetHeight}px`);
  };

  if (!os) return null;
  const href = os === 'android' ? PLAY_URL : APP_STORE_URL;

  return (
    <>
      {bar ? (
        <div ref={measure} style={{ backgroundColor: '#0b1020', color: '#ffffff' }} className="theme-dark fixed inset-x-0 top-0 z-[60] flex items-center gap-3 border-b border-white/10 px-3 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-white">
          <button type="button" aria-label={t.close} onClick={() => { hide(KEY_BAR); setBar(false); }} className="px-1 text-lg leading-none text-slate-400">×</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="h-9 w-9 rounded-xl" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-bold">{t.name}</p>
            <p className="truncate text-xs text-slate-400">{t.store}</p>
          </div>
          <a href={href} target="_blank" rel="noopener noreferrer" className="rounded-full bg-blue-600 px-4 py-1.5 text-sm font-bold text-white">{t.install}</a>
        </div>
      ) : null}
      {sheet ? (
        <div role="dialog" aria-modal="false" style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="theme-dark fixed inset-x-0 bottom-0 z-[60] rounded-t-3xl border-t border-white/15 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 text-white shadow-[0_-12px_40px_rgba(0,0,0,0.5)]">
          <button type="button" aria-label={t.close} onClick={() => { hide(KEY_SHEET); setSheet(false); }} className="absolute right-4 top-3 px-2 text-xl text-slate-400">×</button>
          <p className="pr-8 text-lg font-bold">{t.title}</p>
          <p className="mt-1.5 text-sm text-slate-400">{t.sub}</p>
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => hide(KEY_SHEET)} className="mt-4 flex h-12 items-center justify-center rounded-xl bg-blue-600 font-bold text-white">{t.cta}</a>
          <button type="button" onClick={() => { hide(KEY_SHEET); setSheet(false); }} className="mt-2 h-10 w-full text-sm text-slate-400">{t.later}</button>
        </div>
      ) : null}
    </>
  );
}
