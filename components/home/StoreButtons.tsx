'use client';

import { useT } from '../site/LangProvider';

// Značke za Google Play i App Store u službenom izgledu (crna podloga, logo); natpis prati jezik.
const TEXT = {
  bs: { aria: 'Aplikacija POSLO ONE', play: 'Preuzmi na', apple: 'Preuzmi na' },
  en: { aria: 'POSLO ONE app', play: 'GET IT ON', apple: 'Download on the' },
};

const PlayLogo = () => (
  <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
    <path fill="#00d7fe" d="M3.6 1.8 13.4 12l-9.8 10.2c-.4-.2-.6-.6-.6-1.1V2.9c0-.5.2-.9.6-1.1z" />
    <path fill="#ffce00" d="m16.7 8.7 3.3 1.9c.9.5.9 2.3 0 2.8l-3.3 1.9L13.4 12z" />
    <path fill="#ff3a44" d="M16.7 15.3 13.4 12l-9.8 10.2c.4.2.9.2 1.4-.1z" />
    <path fill="#00f076" d="M16.7 8.7 5 1.9c-.5-.3-1-.3-1.4-.1L13.4 12z" />
  </svg>
);

const AppleLogo = () => (
  <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
    <path fill="#fff" d="M16.4 12.6c0-2.5 2-3.7 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.9-1.1-2.9-4.2zM13.9 5.2c.7-.9 1.2-2 1-3.2-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3.1 1.1.1 2.2-.6 2.9-1.4z" />
  </svg>
);

export const APP_STORE_URL = 'https://apps.apple.com/app/poslo-one/id6845128889';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=one.poslo.app';

// `light` ostaje radi starih poziva; značke su uvijek crne kao originalne.
export default function StoreButtons({ className = '', align = 'start' }: { className?: string; align?: 'start' | 'center'; light?: boolean }) {
  const t = useT(TEXT);
  const stores = [
    { top: t.play, name: 'Google Play', logo: <PlayLogo />, href: PLAY_URL },
    { top: t.apple, name: 'App Store', logo: <AppleLogo />, href: APP_STORE_URL },
  ];
  return (
    <div role="group" aria-label={t.aria} className={`store-badges flex flex-wrap gap-3 ${align === 'center' ? 'justify-center' : 'justify-center lg:justify-start'} ${className}`}>
      {stores.map((s) => (
        <a
          key={s.name}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          style={{ background: '#000', color: '#fff', borderColor: '#a6a6a6' }}
          className="flex h-[52px] min-w-[168px] items-center gap-2.5 rounded-[10px] border px-3.5 transition hover:-translate-y-0.5 hover:opacity-90"
        >
          {s.logo}
          <span className="text-left leading-none">
            <span className="block text-[10px] font-medium tracking-wide">{s.top}</span>
            <span className="mt-0.5 block text-[19px] font-semibold tracking-tight">{s.name}</span>
          </span>
        </a>
      ))}
    </div>
  );
}
