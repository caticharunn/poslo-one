'use client';

import Link from 'next/link';
import StoreButtons from '../home/StoreButtons';
import Footer from '../Footer';
import { useT } from '../site/LangProvider';

// Web je samo promocija (od 17.12.2026): zakazivanje, prijava i panel su samo u aplikaciji.
type Card = { title: string; desc: string };

function Cards({ items }: { items: Card[] }) {
  return (
    <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((c) => (
        <div key={c.title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <p className="font-bold text-white">{c.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-400">{c.desc}</p>
        </div>
      ))}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#030712] font-sans text-white">
      <div className="mx-auto max-w-5xl px-5 pb-16 pt-[calc(8rem+var(--bar-h,0px))] md:pt-[calc(10rem+var(--bar-h,0px))]">{children}</div>
      <Footer />
    </main>
  );
}

const HOME = {
  bs: {
    title: 'Zakaži termin u par klikova',
    sub: 'Frizeri, saloni, majstori, apartmani i još puno toga. Sve u aplikaciji POSLO ONE.',
    owner: 'Imaš biznis? Prijavi ga, 30 dana besplatno',
    cards: [
      { title: 'Bez poziva', desc: 'Vidiš slobodne termine i odmah zakažeš.' },
      { title: 'Podsjetnici', desc: 'Aplikacija te podsjeti prije termina.' },
      { title: 'Sve na jednom mjestu', desc: 'Tvoji termini i omiljene firme u jednoj aplikaciji.' },
    ],
  },
  en: {
    title: 'Book an appointment in a few taps',
    sub: 'Barbers, salons, tradespeople, apartments and more. All in the POSLO ONE app.',
    owner: 'Own a business? List it, 30 days free',
    cards: [
      { title: 'No calls', desc: 'See free slots and book right away.' },
      { title: 'Reminders', desc: 'The app reminds you before your appointment.' },
      { title: 'All in one place', desc: 'Your bookings and favourite businesses in one app.' },
    ],
  },
};

export function PromoHome() {
  const t = useT(HOME);
  return (
    <Shell>
      <h1 className="text-4xl font-black leading-tight tracking-tight md:text-6xl">{t.title}</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-400">{t.sub}</p>
      <StoreButtons className="mt-8" />
      <Link href="/za-firme" className="mt-6 inline-block text-sm font-semibold text-blue-400 hover:text-blue-300">{t.owner} →</Link>
      <Cards items={t.cards} />
    </Shell>
  );
}

const FIRME = {
  bs: {
    badge: '30 dana besplatno',
    title: 'Prijavi svoj biznis',
    sub: 'Klijenti sami zakazuju termine, a ti sve vidiš i vodiš u aplikaciji POSLO ONE.',
    cta: 'Prijavi biznis',
    note: 'Biznis prijaviš ovdje ili u aplikaciji. Upravljaš njime u aplikaciji.',
    cards: [
      { title: 'Manje poziva i poruka', desc: 'Klijenti vide slobodne termine i sami zakažu.' },
      { title: 'Nema duplih termina', desc: 'Sistem nikad ne pusti dva klijenta u isto vrijeme.' },
      { title: 'Sve s mobitela', desc: 'Termini, usluge, klijenti i obavijesti na jednom mjestu.' },
      { title: 'Spremno za par minuta', desc: 'Upiši usluge, cijene i radno vrijeme i krećeš.' },
      { title: 'Obavijest za svaki termin', desc: 'Telefon ti javi čim klijent zakaže ili otkaže.' },
      { title: 'Podaci su zaštićeni', desc: 'Samo ti vidiš svoje termine i klijente.' },
    ],
  },
  en: {
    badge: '30 days free',
    title: 'List your business',
    sub: 'Clients book on their own, and you see and manage everything in the POSLO ONE app.',
    cta: 'List your business',
    note: 'List your business here or in the app. You manage it in the app.',
    cards: [
      { title: 'Fewer calls and messages', desc: 'Clients see free slots and book themselves.' },
      { title: 'No double bookings', desc: 'Two clients can never take the same time.' },
      { title: 'Everything from your phone', desc: 'Bookings, services, clients and notifications in one place.' },
      { title: 'Ready in minutes', desc: 'Enter services, prices and hours and you are live.' },
      { title: 'A notification for every booking', desc: 'Your phone tells you when a client books or cancels.' },
      { title: 'Your data is protected', desc: 'Only you see your bookings and clients.' },
    ],
  },
};

export function PromoZaFirme() {
  const t = useT(FIRME);
  return (
    <Shell>
      <span className="inline-block rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">{t.badge}</span>
      <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight md:text-6xl">{t.title}</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-400">{t.sub}</p>
      <Link href="/registracija" className="mt-8 inline-flex w-full items-center justify-center rounded-2xl bg-blue-600 px-8 py-4 text-base font-bold text-white transition hover:bg-blue-500 sm:w-auto">{t.cta}</Link>
      <p className="mt-3 text-sm text-slate-500">{t.note}</p>
      <StoreButtons className="mt-6" />
      <Cards items={t.cards} />
    </Shell>
  );
}

const GET = {
  bs: {
    title: 'Otvori POSLO ONE u aplikaciji',
    sub: 'Termini, profil i upravljanje biznisom su samo u aplikaciji. Prijavi se istim e-mailom ili Google nalogom.',
    done: 'Biznis je prijavljen',
    doneSub: 'Instaliraj aplikaciju POSLO ONE i prijavi se istim e-mailom i lozinkom (ili Google nalogom). Tvoj biznis te već čeka.',
    confirm: 'Prvo potvrdi e-mail: otvori link koji smo ti poslali.',
    home: 'Na početnu',
  },
  en: {
    title: 'Open POSLO ONE in the app',
    sub: 'Bookings, your profile and business management are in the app only. Sign in with the same e-mail or Google account.',
    done: 'Your business is listed',
    doneSub: 'Install the POSLO ONE app and sign in with the same e-mail and password (or Google account). Your business is waiting.',
    confirm: 'First confirm your e-mail: open the link we sent you.',
    home: 'Back to home',
  },
};

export function PromoGetApp({ registered = false, confirm = false }: { registered?: boolean; confirm?: boolean }) {
  const t = useT(GET);
  return (
    <Shell>
      <div className="mx-auto max-w-xl text-center">
        <h1 className="text-3xl font-black tracking-tight md:text-5xl">{registered ? t.done : t.title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-400">{registered ? t.doneSub : t.sub}</p>
        {confirm ? <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-300">{t.confirm}</p> : null}
        <StoreButtons className="mt-8" align="center" />
        <Link href="/" className="mt-8 inline-block text-sm text-slate-500 hover:text-white">{t.home}</Link>
      </div>
    </Shell>
  );
}
