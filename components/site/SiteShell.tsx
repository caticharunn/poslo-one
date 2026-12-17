'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { LangProvider } from './LangProvider';
import Navbar from '../Navbar';
import Background from '../Background';
import ContactModal from '../ContactModal';
import PrivacyModal from '../PrivacyModal';
import CookieBanner from '../CookieBanner';
import InstallNudge from '../promo/InstallNudge';

import { GENERAL_SUBJECT, SiteContext } from './siteContext';
import { THEME_BG, currentResolved, watchSystem } from '../../utils/colorMode';

// Meni, pozadina i kontakt žive ovdje, iznad stranica, pa se ne učitavaju ponovo pri svakom prelazu.

const hasChrome = (path: string) =>
  path === '/' || path === '/za-firme' || path === '/o-nama' || path === '/faq' || path === '/preuzmi' || path === '/nalog' || path.startsWith('/katalog/');

export default function SiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  // Tema: boja trake preglednika prema temi i praćenje sistemske postavke (kad je izabrano "Sistem").
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_BG[currentResolved()]);
    return watchSystem();
  }, []);
  const chrome = hasChrome(pathname);
  const [contactOpen, setContactOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [subject, setSubject] = useState(GENERAL_SUBJECT);

  const openContact = useCallback((plan: string = GENERAL_SUBJECT) => {
    setSubject(plan);
    setContactOpen(true);
  }, []);
  const openPrivacy = useCallback(() => setPrivacyOpen(true), []);

  return (
    <LangProvider>
      <SiteContext.Provider value={{ openContact, openPrivacy }}>
        {chrome && <Background />}
        {chrome && <div className="web-only"><Navbar /></div>}
        {children}
        <ContactModal isOpen={contactOpen} onClose={() => setContactOpen(false)} defaultSubject={subject} />
        <PrivacyModal isOpen={privacyOpen} onClose={() => setPrivacyOpen(false)} />
        {chrome && <CookieBanner onOpenPrivacy={openPrivacy} />}
        {chrome && <InstallNudge />}
      </SiteContext.Provider>
    </LangProvider>
  );
}
