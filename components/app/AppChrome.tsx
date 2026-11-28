'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import InstallButton from '../InstallButton';
import Icon, { type IconName } from '../Icon';
import { useLang, useT } from '../site/LangProvider';
import { useSite } from '../site/siteContext';

// Zaglavlje i donja traka koji se vide SAMO u aplikaciji (html.app-mode, klasa app-only).
// Na web stranici ovaj dio je skriven, a stranica izgleda kao i do sada.

const TEXT = {
  bs: {
    home: 'Početna', bookings: 'Termini', profile: 'Profil', more: 'Više', back: 'Nazad', pricing: 'Cjenovnik',
    panel: 'Moj panel', panelSub: 'Za vlasnike firmi', business: 'Za firme', about: 'O nama', faq: 'Česta pitanja',
    contact: 'Kontakt', privacy: 'Privatnost', terms: 'Uslovi korištenja', language: 'Jezik', close: 'Zatvori',
  },
  en: {
    home: 'Home', bookings: 'Bookings', profile: 'Profile', more: 'More', back: 'Back', pricing: 'Pricing',
    panel: 'My panel', panelSub: 'For business owners', business: 'For businesses', about: 'About', faq: 'FAQ',
    contact: 'Contact', privacy: 'Privacy', terms: 'Terms of use', language: 'Language', close: 'Close',
  },
};

const ROOT_TABS = ['/', '/termini', '/nalog', '/profil'];

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key',
);

// U instaliranoj aplikaciji prijava je obavezna; ove stranice su dostupne i bez nje.
const OPEN_IN_APP = ['/app', '/nalog', '/registracija', '/zaboravljena-lozinka', '/nova-lozinka', '/uslovi', '/privatnost', '/povrat-novca', '/kolacici'];

export default function AppChrome() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const t = useT(TEXT);
  const { lang, setLang } = useLang();
  const { openContact } = useSite();
  const [sheet, setSheetRaw] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Zatvaranje ide kroz animaciju (klizi dolje), pa se tek onda skloni.
  const setSheet = (next: boolean | ((v: boolean) => boolean)) => {
    const want = typeof next === 'function' ? next(sheet && !closing) : next;
    if (want) {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      setClosing(false);
      setSheetRaw(true);
    } else if (sheet && !closing) {
      setClosing(true);
      closeTimer.current = setTimeout(() => { setClosing(false); setSheetRaw(false); }, 240);
    }
  };


  useEffect(() => { setClosing(false); setSheetRaw(false); }, [pathname]);

  // Instalirana aplikacija: bez prijave samo početni ekran i stranice za prijavu, i bez donje trake
  // (tabovi bi ionako vraćali na prijavu). Cjenovnik se u aplikaciji ne prikazuje (pravila Google Playa).
  const [lockedOut, setLockedOut] = useState(false);
  // "Moj panel" u meniju Više samo za vlasnike (i za neprijavljene, da vlasnik može doći do prijave za panel).
  const [notOwner, setNotOwner] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return setNotOwner(false);
      const { data } = await supabase.from('profiles').select('business_id').eq('id', session.user.id).maybeSingle();
      setNotOwner(!data?.business_id);
    }).catch(() => {});
  }, [pathname]);
  useEffect(() => {
    if (!document.documentElement.classList.contains('app-mode')) return;
    if (pathname === '/cjenovnik') {
      router.replace('/registracija');
      return;
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      setLockedOut(!session);
      if (session) return;
      if (OPEN_IN_APP.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
      router.replace('/app');
    });
  }, [pathname, router]);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (document.documentElement.classList.contains('app-mode')) setLockedOut(!session);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  // Široki ekran (Windows/Mac aplikacija): bočni meni umjesto donje trake (CSS klasa has-rail na <html>).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('has-rail', !lockedOut);
    return () => root.classList.remove('has-rail');
  }, [lockedOut]);

  const isRoot = ROOT_TABS.includes(pathname);
  const goBack = () => (window.history.length > 1 ? router.back() : router.push('/'));

  // Kao u pravim aplikacijama: dodir na tab/logo stranice na kojoj već jesi vraća na vrh.
  const toTopIfHere = (href: string) => (e: { preventDefault: () => void }) => {
    if (sheet) setSheet(false);
    if (href === pathname) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const tabs: { key: string; href?: string; label: string; icon: IconName; active: boolean; onClick?: () => void }[] = [
    { key: 'home', href: '/', label: t.home, icon: 'home', active: pathname === '/' || pathname.startsWith('/katalog') },
    { key: 'bookings', href: '/termini', label: t.bookings, icon: 'calendar', active: pathname === '/termini' },
    { key: 'profile', href: '/profil', label: t.profile, icon: 'user', active: pathname === '/profil' },
    { key: 'more', label: t.more, icon: 'grid', active: sheet && !closing, onClick: () => setSheet((v) => !v) },
  ];

  const links: { href: string; label: string; icon: IconName; sub?: string; storeHidden?: boolean }[] = [
    ...(notOwner ? [] : [{ href: '/dashboard', label: t.panel, sub: t.panelSub, icon: 'dashboard' as IconName }]),
    { href: '/za-firme', label: t.business, icon: 'building' },
    { href: '/cjenovnik', label: t.pricing, icon: 'tag', storeHidden: true },
    { href: '/o-nama', label: t.about, icon: 'users' },
    { href: '/faq', label: t.faq, icon: 'message' },
    { href: '/privatnost', label: t.privacy, icon: 'shield' },
    { href: '/uslovi', label: t.terms, icon: 'check' },
  ];

  return (
    <div className="app-only">
      {/* Zaglavlje */}
      <header className="app-header fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-[#030712]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="flex h-14 items-center gap-2 px-3">
          {isRoot ? (
            <Link href="/" onClick={toTopIfHere('/')} className="app-header-brand flex items-center gap-2 pl-1">
              <Image src="/poslo.one.png" alt="" width={30} height={30} className="h-[30px] w-[30px]" priority />
              <span className="text-[17px] font-extrabold tracking-tight text-white">POSLO ONE</span>
            </Link>
          ) : (
            <>
              <button onClick={goBack} aria-label={t.back} className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/5">
                <Icon name="back" className="h-6 w-6" />
              </button>
              <span className="app-header-brand flex items-center gap-2">
                <Image src="/poslo.one.png" alt="" width={26} height={26} className="h-[26px] w-[26px]" priority />
                <span className="text-[16px] font-extrabold tracking-tight text-white">POSLO ONE</span>
              </span>
            </>
          )}

          <div className="ml-auto flex rounded-xl border border-white/10 bg-white/[0.04] p-1 text-[11px] font-bold">
            {(['bs', 'en'] as const).map((l) => (
              <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={`h-7 w-9 rounded-lg transition-colors ${lang === l ? 'bg-blue-600 text-white' : 'text-slate-400'}`}>{l.toUpperCase()}</button>
            ))}
          </div>
        </div>
      </header>

      {!lockedOut && (
      <>
      {/* Prostor da donja traka ne prekrije kraj stranice */}
      <div aria-hidden className="app-tabbar-space h-[calc(4.5rem+env(safe-area-inset-bottom))]" />

      {/* Donja traka */}
      <nav aria-label="Aplikacija" className="app-tabbar fixed inset-x-0 bottom-0 z-50 border-t border-white/[0.07] bg-[#060a16]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <div className="grid h-16 grid-cols-4">
          {tabs.map((tab) => {
            const inner = (
              <>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${tab.active ? 'bg-blue-500/15 text-blue-300' : 'text-slate-400'}`}>
                  <Icon name={tab.icon} className="h-[22px] w-[22px]" />
                </span>
                <span className={`text-[11px] font-semibold ${tab.active ? 'text-white' : 'text-slate-400'}`}>{tab.label}</span>
              </>
            );
            const cls = 'app-press flex flex-col items-center justify-center gap-0.5';
            return tab.href ? (
              <Link key={tab.key} href={tab.href} onClick={toTopIfHere(tab.href)} className={cls} aria-current={tab.active ? 'page' : undefined}>{inner}</Link>
            ) : (
              <button key={tab.key} onClick={tab.onClick} className={cls} aria-expanded={sheet}>{inner}</button>
            );
          })}
        </div>
      </nav>

      {/* Bočni meni za široki ekran: sve stavke odjednom, bez menija "Više" */}
      <aside aria-label="Meni" className="app-rail fixed inset-y-0 left-0 z-50 w-64 flex-col border-r border-white/[0.07] bg-[#060a16] px-3 pb-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <Link href="/" onClick={toTopIfHere('/')} className="mb-5 flex items-center gap-2.5 px-3 py-2">
          <Image src="/poslo.one.png" alt="" width={32} height={32} className="h-8 w-8" />
          <span className="text-[18px] font-extrabold tracking-tight text-white">POSLO ONE</span>
        </Link>
        <nav className="space-y-1">
          {[...tabs.filter((tab) => tab.href), ...(notOwner ? [] : [{ key: 'panel', href: '/dashboard', label: t.panel, icon: 'dashboard' as IconName, active: false }])].map((tab) => (
            <Link
              key={tab.key}
              href={tab.href as string}
              onClick={toTopIfHere(tab.href as string)}
              aria-current={tab.active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors ${tab.active ? 'bg-blue-500/15 text-white' : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'}`}
            >
              <Icon name={tab.icon} className={`h-5 w-5 ${tab.active ? 'text-blue-300' : 'text-slate-400'}`} />
              {tab.label}
            </Link>
          ))}
        </nav>
        <div className="my-4 border-t border-white/[0.07]" />
        <nav className="space-y-0.5">
          {links.filter((l) => l.href !== '/dashboard').map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? 'page' : undefined}
              className={`${l.storeHidden ? 'store-hidden' : ''} flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${pathname === l.href ? 'bg-white/[0.06] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'}`}
            >
              <Icon name={l.icon} className="h-4 w-4" />
              {l.label}
            </Link>
          ))}
          <button onClick={() => openContact()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-white">
            <Icon name="mail" className="h-4 w-4" />
            {t.contact}
          </button>
        </nav>
      </aside>
      </>
      )}

      {/* Meni "Više" odozdo */}
      {sheet && !lockedOut && (
        <div className="app-more fixed inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40" role="dialog" aria-modal="true" aria-label={t.more}>
          <button aria-label={t.close} onClick={() => setSheet(false)} className={`${closing ? 'app-fade-out' : 'app-fade'} absolute inset-0 bg-black/60 backdrop-blur-sm`} />
          <div className={`${closing ? 'app-sheet-out' : 'app-sheet'} absolute inset-x-0 bottom-0 max-h-[calc(100%-0.75rem)] overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-white/10 bg-[#0a0f1e] px-4 pb-4 pt-3`}>
            <div className="mb-3 flex items-center justify-between pl-2">
              <span className="text-lg font-extrabold text-white">{t.more}</span>
              <button onClick={() => setSheet(false)} aria-label={t.close} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 hover:bg-white/10">
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1.5">
              {links.map((l, i) => (
                <Link style={{ animationDelay: `${0.04 + i * 0.03}s` }} key={l.href} href={l.href} className={`app-item app-press flex items-center gap-3 ${l.storeHidden ? 'store-hidden' : ''} rounded-2xl px-3 py-3 hover:bg-white/[0.04]`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-blue-300"><Icon name={l.icon} className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-white">{l.label}</span>
                    {l.sub && <span className="block text-xs text-slate-400">{l.sub}</span>}
                  </span>
                </Link>
              ))}
              <button onClick={() => { setSheet(false); openContact(); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-white/[0.04]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-blue-300"><Icon name="mail" className="h-5 w-5" /></span>
                <span className="text-[15px] font-semibold text-white">{t.contact}</span>
              </button>
            </div>
            <div className="mt-3"><InstallButton /></div>
          </div>
        </div>
      )}
    </div>
  );
}
