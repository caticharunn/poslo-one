'use client';

import Link from 'next/link';
import StoreButtons from '../home/StoreButtons';
import Footer from '../Footer';
import { useT } from '../site/LangProvider';

// Web je samo promocija (od 17.12.2026): zakazivanje, prijava i panel su samo u aplikaciji.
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
    title: 'Zakaži termin',
    title2: 'za 30 sekundi',
    sub: 'Frizeri, kozmetičari, majstori, čišćenje, apartmani i još mnogo toga. Bez poziva, bez čekanja. Sve u jednoj aplikaciji.',
    stats: [
      { v: '24/7', l: 'zakazivanje' },
      { v: '0 KM', l: 'za klijente' },
      { v: '1 klik', l: 'podsjetnik' },
    ],
    how: 'Kako radi',
    steps: [
      { title: 'Preuzmi aplikaciju', desc: 'Besplatno na Google Play i App Store.' },
      { title: 'Izaberi firmu i uslugu', desc: 'Vidiš cijene, slike i slobodne termine.' },
      { title: 'Potvrdi termin', desc: 'Dobiješ obavijest i podsjetnik prije termina.' },
    ],
    catsTitle: 'Kategorije',
    catsMore: 'I još mnogo toga. Čime god da se baviš, slobodno prijavi svoj biznis.',
    cats: ['Beauty saloni', 'Dubinsko čišćenje', 'Apartmani', 'Sport i rekreacija'],
    bizTitle: 'Imaš biznis?',
    bizSub: 'Prijavi firmu i prvih 30 dana koristi besplatno. Termini, uposlenici i obavijesti klijentima na jednom mjestu.',
    bizCta: 'Prijavi biznis',
  },
  en: {
    title: 'Book an appointment',
    title2: 'in 30 seconds',
    sub: 'Barbers, beauticians, tradespeople, cleaning, apartments and much more. No calls, no waiting. All in one app.',
    stats: [
      { v: '24/7', l: 'booking' },
      { v: 'Free', l: 'for clients' },
      { v: '1 tap', l: 'reminder' },
    ],
    how: 'How it works',
    steps: [
      { title: 'Get the app', desc: 'Free on Google Play and the App Store.' },
      { title: 'Pick a business and a service', desc: 'See prices, photos and free slots.' },
      { title: 'Confirm your booking', desc: 'You get a notification and a reminder before it.' },
    ],
    catsTitle: 'Categories',
    catsMore: 'And much more. Whatever you do, you can list your business.',
    cats: ['Beauty salons', 'Deep cleaning', 'Apartments', 'Sport and recreation'],
    bizTitle: 'Own a business?',
    bizSub: 'List it and use it free for the first 30 days. Bookings, staff and client notifications in one place.',
    bizCta: 'List your business',
  },
};

const CAT_COLORS = ['from-pink-600 to-rose-800', 'from-cyan-600 to-sky-800', 'from-indigo-500 to-violet-800', 'from-emerald-600 to-green-800'];

export function PromoHome() {
  const t = useT(HOME);
  return (
    <Shell>
      <section className="text-center lg:text-left">
        <div>
          <h1 className="text-4xl font-black leading-tight tracking-tight md:text-6xl">
            {t.title}
            <br />
            <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{t.title2}</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-slate-400 lg:mx-0">{t.sub}</p>
          <StoreButtons className="mt-8" />
        </div>
      </section>

      <div className="mt-12 grid grid-cols-3 rounded-2xl border border-white/10 bg-white/[0.03] px-2 py-5 text-center">
        {t.stats.map((s) => (
          <div key={s.l}>
            <p className="text-xl font-black text-white md:text-3xl">{s.v}</p>
            <p className="mt-1 text-xs text-slate-400 md:text-sm">{s.l}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-14 text-2xl font-black text-white">{t.how}</h2>
      <ol className="mt-5 grid gap-4 md:grid-cols-3">
        {t.steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-blue-700 text-sm font-black text-white">{i + 1}</span>
            <span>
              <span className="block font-bold text-white">{s.title}</span>
              <span className="mt-1 block text-sm text-slate-400">{s.desc}</span>
            </span>
          </li>
        ))}
      </ol>

      <h2 className="mt-14 text-2xl font-black text-white">{t.catsTitle}</h2>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {t.cats.map((c, i) => (
          <div key={c} style={{ color: '#fff' }} className={`flex h-24 items-end rounded-2xl bg-gradient-to-br p-3 text-sm font-bold text-white ${CAT_COLORS[i % CAT_COLORS.length]}`}>{c}</div>
        ))}
      </div>
      <p className="mt-4 text-slate-400">
        {t.catsMore}{' '}
        <Link href="/za-firme" className="font-semibold text-blue-400 hover:text-blue-300">→</Link>
      </p>

      <section style={{ background: 'linear-gradient(135deg,#1e3a8a,#4c1d95)' }} className="mt-14 rounded-3xl p-6 md:p-10">
        <h2 style={{ color: '#fff' }} className="text-2xl font-black md:text-3xl">{t.bizTitle}</h2>
        <p style={{ color: '#c7d2fe' }} className="mt-2 max-w-xl">{t.bizSub}</p>
        <Link href="/za-firme" style={{ background: '#fff', color: '#0b1020' }} className="mt-5 inline-block rounded-xl px-5 py-3 font-bold transition hover:bg-blue-50">{t.bizCta}</Link>
      </section>
    </Shell>
  );
}

const FIRME = {
  bs: {
    badge: '30 dana besplatno',
    title: 'Prijavi svoj biznis',
    title2: 'i pusti klijente da sami zakazuju',
    sub: 'Frizeri, saloni, majstori, čišćenje, apartmani, treneri i još mnogo toga. Čime god da se baviš, POSLO ONE ti vodi termine.',
    cta: 'Prijavi biznis',
    note: 'Biznis prijaviš ovdje ili u aplikaciji. Upravljaš njime u aplikaciji.',
    stats: [
      { v: '30 dana', l: 'besplatno' },
      { v: '5 min', l: 'do prvog termina' },
      { v: '24/7', l: 'klijenti zakazuju' },
    ],
    stepsTitle: 'Kako krenuti',
    steps: [
      { title: 'Prijavi biznis', desc: 'Upiši naziv, grad i djelatnost. Traje minutu.' },
      { title: 'Preuzmi aplikaciju', desc: 'Prijavi se istim e-mailom ili Google nalogom.' },
      { title: 'Dodaj usluge i radno vrijeme', desc: 'Klijenti odmah mogu zakazati.' },
    ],
    whyTitle: 'Šta dobiješ',
    cards: [
      { title: 'Manje poziva i poruka', desc: 'Klijenti vide slobodne termine i sami zakažu.' },
      { title: 'Nema duplih termina', desc: 'Sistem nikad ne pusti dva klijenta u isto vrijeme.' },
      { title: 'Sve s mobitela', desc: 'Termini, usluge, klijenti i obavijesti na jednom mjestu.' },
      { title: 'Uposlenici', desc: 'Svaki uposlenik ima svoj raspored i svoje termine.' },
      { title: 'Obavijest za svaki termin', desc: 'Telefon ti javi čim klijent zakaže ili otkaže.' },
      { title: 'Podaci su zaštićeni', desc: 'Samo ti vidiš svoje termine i klijente.' },
    ],
    plansTitle: 'Paketi',
    plansSub: 'Prvih 30 dana besplatno za oba paketa. Plaćaš unaprijed, bez automatske naplate. Uputstvo za uplatu dobiješ na e-mail čim prijaviš biznis.',
    perMonth: 'KM mjesečno',
    perYear: 'ili {y} KM godišnje (10% popusta)',
    popular: 'Preporučeno',
    plans: [
      { name: 'Starter', km: 15, year: 149, items: ['Online zakazivanje', 'Obavijesti za svaki termin', 'Panel za termine u aplikaciji'] },
      { name: 'Pro', km: 50, year: 495, items: ['Sve iz Startera', 'Sam uređuješ usluge i cijene', 'Radno vrijeme i godišnji odmor'] },
    ],
    endTitle: 'Kreni danas, 30 dana besplatno',
    endSub: 'Bez ugovora i bez kartice. Ako ti ne odgovara, jednostavno prestaneš.',
  },
  en: {
    badge: '30 days free',
    title: 'List your business',
    title2: 'and let clients book themselves',
    sub: 'Barbers, salons, tradespeople, cleaning, apartments, trainers and much more. Whatever you do, POSLO ONE manages your bookings.',
    cta: 'List your business',
    note: 'List your business here or in the app. You manage it in the app.',
    stats: [
      { v: '30 days', l: 'free' },
      { v: '5 min', l: 'to your first booking' },
      { v: '24/7', l: 'clients book' },
    ],
    stepsTitle: 'How to start',
    steps: [
      { title: 'List your business', desc: 'Enter the name, city and type. Takes a minute.' },
      { title: 'Get the app', desc: 'Sign in with the same e-mail or Google account.' },
      { title: 'Add services and hours', desc: 'Clients can book right away.' },
    ],
    whyTitle: 'What you get',
    cards: [
      { title: 'Fewer calls and messages', desc: 'Clients see free slots and book themselves.' },
      { title: 'No double bookings', desc: 'Two clients can never take the same time.' },
      { title: 'Everything from your phone', desc: 'Bookings, services, clients and notifications in one place.' },
      { title: 'Staff', desc: 'Each staff member has their own schedule and bookings.' },
      { title: 'A notification for every booking', desc: 'Your phone tells you when a client books or cancels.' },
      { title: 'Your data is protected', desc: 'Only you see your bookings and clients.' },
    ],
    plansTitle: 'Plans',
    plansSub: 'The first 30 days are free on both plans. You pay upfront, with no automatic charges. You get payment instructions by e-mail as soon as you list your business.',
    perMonth: 'KM per month',
    perYear: 'or {y} KM per year (10% off)',
    popular: 'Recommended',
    plans: [
      { name: 'Starter', km: 15, year: 149, items: ['Online booking', 'A notification for every booking', 'Bookings panel in the app'] },
      { name: 'Pro', km: 50, year: 495, items: ['Everything in Starter', 'Edit services and prices yourself', 'Working hours and holidays'] },
    ],
    endTitle: 'Start today, 30 days free',
    endSub: 'No contract and no card. If it is not for you, simply stop.',
  },
};

export function PromoZaFirme() {
  const t = useT(FIRME);
  return (
    <Shell>
      <section className="text-center lg:text-left">
        <span className="inline-block rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400">{t.badge}</span>
        <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight md:text-6xl">
          {t.title}
          <br />
          <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">{t.title2}</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-slate-400 lg:mx-0">{t.sub}</p>
        <Link href="/registracija" className="mt-8 inline-flex w-full items-center justify-center rounded-2xl bg-blue-600 px-8 py-4 text-base font-bold text-white transition hover:bg-blue-500 sm:w-auto">{t.cta}</Link>
        <p className="mt-3 text-sm text-slate-500">{t.note}</p>
        <StoreButtons className="mt-6" />
      </section>

      <div className="mt-12 grid grid-cols-3 rounded-2xl border border-white/10 bg-white/[0.03] px-2 py-5 text-center">
        {t.stats.map((s) => (
          <div key={s.l}>
            <p className="text-xl font-black text-white md:text-3xl">{s.v}</p>
            <p className="mt-1 text-xs text-slate-400 md:text-sm">{s.l}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-14 text-2xl font-black text-white">{t.stepsTitle}</h2>
      <ol className="mt-5 grid gap-4 md:grid-cols-3">
        {t.steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-blue-700 text-sm font-black text-white">{i + 1}</span>
            <span>
              <span className="block font-bold text-white">{s.title}</span>
              <span className="mt-1 block text-sm text-slate-400">{s.desc}</span>
            </span>
          </li>
        ))}
      </ol>

      <h2 className="mt-14 text-2xl font-black text-white">{t.whyTitle}</h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {t.cards.map((c) => (
          <div key={c.title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="font-bold text-white">{c.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-400">{c.desc}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-14 text-2xl font-black text-white">{t.plansTitle}</h2>
      <p className="mt-2 max-w-2xl text-slate-400">{t.plansSub}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {t.plans.map((p, i) => (
          <div key={p.name} className={`rounded-3xl border p-6 ${i === 1 ? 'border-blue-500/60 bg-blue-500/[0.06]' : 'border-white/10 bg-white/[0.04]'}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xl font-black text-white">{p.name}</p>
              {i === 1 ? <span className="rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">{t.popular}</span> : null}
            </div>
            <p className="mt-4">
              <span className="text-4xl font-black text-white">{p.km}</span> <span className="text-slate-400">{t.perMonth}</span>
            </p>
            <p className="mt-1 text-sm text-slate-500">{t.perYear.replace('{y}', String(p.year))}</p>
            <ul className="mt-5 space-y-2">
              {p.items.map((it) => (
                <li key={it} className="flex gap-2 text-sm text-slate-300">
                  <span className="text-emerald-400">✓</span>
                  {it}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <section style={{ background: 'linear-gradient(135deg,#1e3a8a,#4c1d95)' }} className="mt-14 rounded-3xl p-6 md:p-10">
        <h2 style={{ color: '#fff' }} className="text-2xl font-black md:text-3xl">{t.endTitle}</h2>
        <p style={{ color: '#c7d2fe' }} className="mt-2 max-w-xl">{t.endSub}</p>
        <Link href="/registracija" style={{ background: '#fff', color: '#0b1020' }} className="mt-5 inline-block rounded-xl px-5 py-3 font-bold">{t.cta}</Link>
      </section>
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
    confirmedTitle: 'E-mail je potvrđen',
    confirmedSub: 'Vrati se u aplikaciju POSLO ONE i prijavi se. Ako je još nemaš, preuzmi je ovdje.',
    expiredTitle: 'Link više ne važi',
    expiredSub: 'Možda je e-mail već potvrđen: probaj se prijaviti u aplikaciji POSLO ONE. Ako ne uspije, zatraži novi e-mail u aplikaciji.',
    home: 'Na početnu',
  },
  en: {
    title: 'Open POSLO ONE in the app',
    sub: 'Bookings, your profile and business management are in the app only. Sign in with the same e-mail or Google account.',
    done: 'Your business is listed',
    doneSub: 'Install the POSLO ONE app and sign in with the same e-mail and password (or Google account). Your business is waiting.',
    confirm: 'First confirm your e-mail: open the link we sent you.',
    confirmedTitle: 'Your e-mail is confirmed',
    confirmedSub: 'Go back to the POSLO ONE app and sign in. If you do not have it yet, get it here.',
    expiredTitle: 'This link is no longer valid',
    expiredSub: 'Your e-mail may already be confirmed: try signing in to the POSLO ONE app. If that fails, request a new e-mail in the app.',
    home: 'Back to home',
  },
};

export function PromoGetApp({ registered = false, confirm = false, link }: { registered?: boolean; confirm?: boolean; link?: 'confirmed' | 'expired' }) {
  const t = useT(GET);
  return (
    <Shell>
      <div className="mx-auto max-w-xl text-center">
        <h1 className="text-3xl font-black tracking-tight md:text-5xl">{link === 'confirmed' ? t.confirmedTitle : link === 'expired' ? t.expiredTitle : registered ? t.done : t.title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-400">{link === 'confirmed' ? t.confirmedSub : link === 'expired' ? t.expiredSub : registered ? t.doneSub : t.sub}</p>
        {confirm ? <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-300">{t.confirm}</p> : null}
        <StoreButtons className="mt-8" align="center" />
        <Link href="/" className="mt-8 inline-block text-sm text-slate-500 hover:text-white">{t.home}</Link>
      </div>
    </Shell>
  );
}
