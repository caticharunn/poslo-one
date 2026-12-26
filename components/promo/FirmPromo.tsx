'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import PartnerLogo from '../PartnerLogo';
import StoreButtons from '../home/StoreButtons';
import Footer from '../Footer';
import { loadBusinessProfile } from '../../utils/profileCache';
import { categoryLabel } from '../../utils/catalog';
import { useT } from '../site/LangProvider';

// Stranica firme na webu (QR kodovi i stari linkovi): samo naziv firme i linkovi za aplikaciju, bez zakazivanja.
const TEXT = {
  bs: { book: 'Termine zakaži u aplikaciji POSLO ONE.', open: 'Imaš aplikaciju? Otvori firmu direktno', home: 'Na početnu' },
  en: { book: 'Book appointments in the POSLO ONE app.', open: 'Have the app? Open this business directly', home: 'Back to home' },
};

type Biz = { name: string; city?: string | null; category?: string | null; logo_url?: string | null };

export default function FirmPromo({ slug }: { slug: string }) {
  const t = useT(TEXT);
  const router = useRouter();
  const [biz, setBiz] = useState<Biz | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Loša veza (npr. skeniran QR kod na ulici): pokušaj još dva puta prije povratka na početnu.
    const load = (left: number) => loadBusinessProfile(slug).then((p) => {
      if (cancelled) return;
      if (p?.business?.name) setBiz(p.business as Biz);
      else if (left > 0) timer = setTimeout(() => load(left - 1), 1500);
      else router.replace('/');
    });
    load(2);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [slug, router]);

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#030712] font-sans text-white">
      <div className="mx-auto max-w-xl px-5 pb-16 pt-[calc(8rem+var(--bar-h,0px))] text-center">
        {biz ? (
          <>
            <div className="flex justify-center"><PartnerLogo slug={slug} name={biz.name} src={biz.logo_url || undefined} className="h-20 w-20" /></div>
            <h1 className="mt-5 text-3xl font-black tracking-tight md:text-4xl">{biz.name}</h1>
            <p className="mt-2 text-slate-400">{[biz.city, biz.category ? categoryLabel(biz.category) : null].filter(Boolean).join(' · ')}</p>
            <p className="mt-6 text-lg text-slate-300">{t.book}</p>
            <StoreButtons className="mt-6" align="center" />
            <a href={`posloone://firma/${encodeURIComponent(slug)}`} className="mt-6 inline-block text-sm font-semibold text-blue-400 hover:text-blue-300">{t.open} →</a>
          </>
        ) : (
          <div className="mx-auto h-64 animate-pulse rounded-3xl border border-white/10 bg-white/[0.03]" />
        )}
        <div><Link href="/" className="mt-10 inline-block text-sm text-slate-500 hover:text-white">{t.home}</Link></div>
      </div>
      <Footer />
    </main>
  );
}
