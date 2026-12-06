'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import Icon, { type IconName } from './Icon';
import { MODE_EVENT, getMode, resolveMode, setMode, type ColorMode } from '../utils/colorMode';

// Prekidač teme u Profilu: Svijetla / Tamna / Sistem, s pilulom koja klizi i animacijom prelaza.

const OPTIONS: { id: ColorMode; icon: IconName; bs: string; en: string }[] = [
  { id: 'light', icon: 'sun', bs: 'Svijetla', en: 'Light' },
  { id: 'dark', icon: 'moon', bs: 'Tamna', en: 'Dark' },
  { id: 'system', icon: 'monitor', bs: 'Sistem', en: 'System' },
];

export default function ThemeSwitch({ lang = 'bs', compact = false }: { lang?: 'bs' | 'en'; compact?: boolean }) {
  const [mode, setLocal] = useState<ColorMode>('dark');
  const [resolved, setResolved] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    const m = getMode();
    setLocal(m);
    setResolved(resolveMode(m));
    const on = (e: Event) => setResolved((e as CustomEvent<'light' | 'dark'>).detail);
    window.addEventListener(MODE_EVENT, on);
    return () => window.removeEventListener(MODE_EVENT, on);
  }, []);

  const pick = (m: ColorMode, e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setLocal(m);
    setMode(m, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    setResolved(resolveMode(m));
  };

  const idx = OPTIONS.findIndex((o) => o.id === mode);
  const sysLabel = lang === 'en' ? (resolved === 'dark' ? 'System · dark' : 'System · light') : resolved === 'dark' ? 'Sistem · tamna' : 'Sistem · svijetla';

  return (
    <div>
      {!compact && <div className="flex items-center justify-between">
        <span className="text-[15px] font-semibold">{lang === 'en' ? 'App appearance' : 'Izgled aplikacije'}</span>
        {mode === 'system' && <span className="text-xs text-slate-400">{sysLabel}</span>}
      </div>}
      <div role="radiogroup" aria-label={lang === 'en' ? 'App appearance' : 'Izgled aplikacije'} className={`relative ${compact ? "" : "mt-3"} grid grid-cols-3 rounded-xl border border-white/[0.07] bg-white/[0.04] p-1`}>
        <span
          aria-hidden="true"
          className="absolute bottom-1 left-1 top-1 rounded-[10px] bg-blue-600 shadow-[0_6px_16px_-6px_var(--color-blue-500)] transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ width: 'calc((100% - 0.5rem) / 3)', transform: `translateX(${Math.max(idx, 0) * 100}%)` }}
        />
        {OPTIONS.map((o) => {
          const on = o.id === mode;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={(e) => pick(o.id, e)}
              className={`relative z-10 flex ${compact ? 'h-9 text-[12px]' : 'h-10 text-[13px]'} items-center justify-center gap-1.5 rounded-[10px] font-bold transition-colors duration-300 ${on ? 'text-white' : 'text-slate-400'}`}
            >
              <span className={`transition-transform duration-500 ${on && o.id === 'light' ? 'rotate-180' : ''} ${on && o.id === 'dark' ? '-rotate-12' : ''}`}>
                <Icon name={o.icon} className="h-4 w-4" />
              </span>
              {lang === 'en' ? o.en : o.bs}
            </button>
          );
        })}
      </div>
      {!compact && <p className="mt-2 text-xs text-slate-400">{lang === 'en' ? 'System follows your phone or computer setting.' : 'Sistem prati postavku vašeg telefona ili računara.'}</p>}
    </div>
  );
}
