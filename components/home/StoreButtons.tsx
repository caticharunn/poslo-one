'use client';

import { useT } from '../site/LangProvider';

// Dugmad za aplikacije na web stranici (i u pregledniku na mobitelu; u instaliranoj aplikaciji skrivena).
// App Store je objavljen 11.12.2026, Google Play 15.12.2026: oba dugmeta su aktivna s linkom.
// Namjerno nisu službene Google/Apple značke (one se ne smiju mijenjati ni posivljivati); kad aplikacije izađu, stavljamo prave.
const TEXT = {
  bs: { soon: 'Uskoro na', get: 'Preuzmi na', aria: 'Aplikacija POSLO ONE' },
  en: { soon: 'Coming soon on', get: 'Download on the', aria: 'POSLO ONE app' },
};

const PlayMark = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
    <path d="M5 3.5v17a.8.8 0 0 0 1.2.7l14.6-8.5a.8.8 0 0 0 0-1.4L6.2 2.8A.8.8 0 0 0 5 3.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M5.5 3l9 9-9 9" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const StoreMark = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
    <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12.6 6.8L8.2 15.2M11.4 6.8l4.4 8.4M7.2 13.2h9.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const APP_STORE_URL = 'https://apps.apple.com/app/poslo-one/id6845128889';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=one.poslo.app';

export default function StoreButtons({ className = '', align = 'start', light = false }: { className?: string; align?: 'start' | 'center'; light?: boolean }) {
  const t = useT(TEXT);
  const stores = [
    { name: 'Google Play', mark: <PlayMark />, href: PLAY_URL },
    { name: 'App Store', mark: <StoreMark />, href: APP_STORE_URL },
  ];
  return (
    <div role="group" aria-label={t.aria} className={`store-badges flex flex-wrap gap-3 ${align === 'center' ? 'justify-center' : 'justify-center lg:justify-start'} ${className}`}>
      {stores.map((s) => s.href ? (
        <a
          key={s.name}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex items-center gap-3 rounded-2xl border px-4 py-2.5 transition hover:-translate-y-0.5 ${light ? 'border-white bg-white text-[#0b1020] hover:bg-blue-50' : 'border-white/25 bg-white text-[#0b1020] shadow-lg shadow-blue-500/20 hover:bg-blue-50'}`}
        >
          {s.mark}
          <span className="text-left leading-tight">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-600">{t.get}</span>
            <span className="block text-[17px] font-bold">{s.name}</span>
          </span>
        </a>
      ) : (
        <div
          key={s.name}
          aria-disabled="true"
          title={`${t.soon} ${s.name}`}
          className={`flex cursor-default select-none items-center gap-3 rounded-2xl border px-4 py-2.5 ${light ? 'border-white/30 bg-white/10 text-white/80' : 'border-white/15 bg-white/[0.04] text-slate-400 opacity-70'}`}
        >
          {s.mark}
          <span className="text-left leading-tight">
            <span className={`block text-[10px] font-semibold uppercase tracking-wider ${light ? 'text-blue-100' : 'text-slate-500'}`}>{t.soon}</span>
            <span className={`block text-[17px] font-bold ${light ? 'text-white' : 'text-slate-300'}`}>{s.name}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
