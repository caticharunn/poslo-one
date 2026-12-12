import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Footer from '../../../../components/Footer';
import PartnerLogo from '../../../../components/PartnerLogo';
import Icon from '../../../../components/Icon';
import { categoryBySlug } from '../../../../utils/catalog';
import { getCityFirms, getCityPages, type CityFirm } from '../../../../utils/cityPages';
import { freeLabel, sarajevoNow } from '../../../../utils/freeSlots';

// "Djelatnost u gradu" za Google, npr. /katalog/dubinsko-ciscenje/mostar.
// Stranica postoji samo ako u tom gradu ima bar jedna stvarna firma te djelatnosti.
// Slobodni termini se računaju na serveru i osvježavaju svake 2 minute.
export const revalidate = 120;

const SITE = 'https://poslo.one';
type Params = { params: Promise<{ slug: string; grad: string }> };

// Naslov ide kao "Djelatnost, Mostar" (bez padeža, da radi za svaki grad).

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, grad } = await params;
  const cat = categoryBySlug(slug);
  const data = cat ? await getCityFirms(slug, grad) : null;
  if (!cat || !data) return { title: 'POSLO ONE', robots: { index: false } };
  const title = `${cat.title}, ${data.city}: slobodni termini | POSLO ONE`;
  const description = `${data.firms.length} ${data.firms.length === 1 ? 'firma' : 'firmi'} u gradu ${data.city} (${cat.short.toLowerCase()}). Pogledajte slobodne termine i zakažite online za par sekundi, bez poziva.`;
  const url = `${SITE}/katalog/${slug}/${grad}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'POSLO ONE', type: 'website', locale: 'bs_BA', images: [{ url: cat.image }] },
  };
}

function FirmCard({ f }: { f: CityFirm }) {
  const now = Date.now();
  return (
    <Link
      href={`/katalog/${f.slug}`}
      className="block rounded-3xl border border-white/10 bg-[#0b0f19] p-5 transition hover:border-blue-500/70"
    >
      <div className="flex items-center gap-4">
        <PartnerLogo slug={f.slug} name={f.name} src={f.logo} className="h-14 w-14 shrink-0" />
        <div className="min-w-0">
          <h3 className="truncate text-lg font-extrabold text-white">{f.name}</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {f.rating ? <span className="font-bold text-amber-400">{f.rating.toFixed(1).replace('.', ',')} ({f.reviews} recenz.)</span> : <span>Nova firma</span>}
            {f.address ? <> · {f.address}</> : null}
            {f.fromPrice ? <> · od {f.fromPrice} KM</> : null}
          </p>
        </div>
      </div>
      {f.mode === 'slots' && f.free ? (
        <>
          <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-extrabold text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Prvi slobodan: {freeLabel(f.free, now)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {f.free.times.map((t) => (
              <span key={t} className="rounded-xl border border-blue-400/40 px-3 py-1.5 text-sm font-bold text-blue-200">{t}</span>
            ))}
          </div>
        </>
      ) : f.mode === 'slots' ? (
        <p className="mt-4 inline-block rounded-lg bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-400">Nema slobodnih termina u naredne 2 sedmice</p>
      ) : f.mode === 'stay' ? (
        <p className="mt-4 inline-block rounded-lg bg-blue-500/10 px-2.5 py-1 text-xs font-extrabold text-blue-300">Pogledaj slobodne datume</p>
      ) : (
        <p className="mt-4 inline-block rounded-lg bg-blue-500/10 px-2.5 py-1 text-xs font-extrabold text-blue-300">Pošalji upit za ponudu</p>
      )}
    </Link>
  );
}

export default async function CityCategoryPage({ params }: Params) {
  const { slug, grad } = await params;
  const cat = categoryBySlug(slug);
  if (!cat) notFound();
  const data = await getCityFirms(slug, grad);
  if (!data) notFound();
  const { city, firms } = data;
  const today = sarajevoNow().date;
  const freeToday = firms.filter((f) => f.free?.date === today).length;
  const rated = firms.filter((f) => f.rating);
  const avg = rated.length ? rated.reduce((s, f) => s + (f.rating || 0), 0) / rated.length : null;
  const prices = firms.map((f) => f.fromPrice).filter((p): p is number => p !== null);
  const slotsMode = firms.some((f) => f.mode === 'slots');

  const pages = await getCityPages();
  const otherCities = pages.filter((p) => p.category === slug && p.citySlug !== grad);
  const otherCats = pages.filter((p) => p.citySlug === grad && p.category !== slug);

  const faq = [
    {
      q: `Koliko košta ${cat.short.toLowerCase()} u gradu ${city}?`,
      a: prices.length
        ? `Kod firmi na POSLO ONE u gradu ${city} cijene počinju od ${Math.min(...prices)} KM. Tačnu cijenu svake usluge vidite na stranici firme prije zakazivanja.`
        : `Cijene zavise od usluge. Firme ih navode na svojoj stranici ili šalju ponudu na upit.`,
    },
    ...(slotsMode
      ? [{ q: `Ima li slobodan termin danas?`, a: freeToday ? `Da. Trenutno ${freeToday === 1 ? 'jedna firma ima' : `${freeToday} firme imaju`} slobodan termin danas. Termini na ovoj stranici su stvarno slobodni i osvježavaju se svake 2 minute.` : `Danas su termini popunjeni. Prvi slobodni termini u narednim danima prikazani su uz svaku firmu.` }]
      : []),
    { q: 'Treba li plaćati unaprijed?', a: 'Ne. Zakazivanje je besplatno, a uslugu plaćate direktno firmi.' },
    { q: 'Kako zakazati?', a: 'Otvorite firmu, izaberite uslugu i slobodan termin i potvrdite. Potvrda stiže odmah, a podsjetnik prije termina.' },
  ];

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${cat.title}, ${city}`,
      itemListElement: firms.map((f, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'LocalBusiness',
          name: f.name,
          url: `${SITE}/katalog/${f.slug}`,
          address: { '@type': 'PostalAddress', addressLocality: city, addressCountry: 'BA', ...(f.address ? { streetAddress: f.address } : {}) },
          ...(f.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: f.rating, reviewCount: f.reviews } } : {}),
        },
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
    },
  ];

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#030712] font-sans text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-28">
        <nav className="text-xs text-slate-500">
          <Link href="/" className="hover:text-blue-400">Početna</Link> / <Link href={`/katalog/${slug}`} className="hover:text-blue-400">{cat.title}</Link> / <span className="text-slate-300">{city}</span>
        </nav>
        <h1 className="mt-3 text-3xl font-black leading-tight tracking-tight md:text-5xl">
          {cat.title}, {city}: <span className="bg-gradient-to-r from-blue-500 to-violet-500 bg-clip-text text-transparent">{slotsMode ? 'slobodni termini' : 'online zakazivanje'}</span>
        </h1>

        <div className="mt-6 grid grid-cols-3 rounded-3xl border border-white/10 bg-[#0b0f19] py-4 text-center">
          <div><p className="text-2xl font-black">{firms.length}</p><p className="text-xs text-slate-400">{firms.length === 1 ? 'firma' : 'firmi'}</p></div>
          <div><p className={`text-2xl font-black ${freeToday ? 'text-emerald-400' : ''}`}>{slotsMode ? freeToday : '–'}</p><p className="text-xs text-slate-400">slobodno danas</p></div>
          <div><p className="text-2xl font-black">{avg ? avg.toFixed(1).replace('.', ',') : '–'}</p><p className="text-xs text-slate-400">prosj. ocjena</p></div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-slate-400">
          {firms.length === 1 ? 'Firma' : `${firms.length} firmi`} u gradu {city}. {slotsMode ? 'Pogledajte slobodne termine i zakažite za par sekundi, bez poziva.' : 'Pogledajte ponudu i zakažite ili pošaljite upit online.'} Za klijente besplatno.
        </p>

        <div className="mt-6 space-y-4">
          {firms.map((f) => <FirmCard key={f.slug} f={f} />)}
        </div>

        <h2 className="mt-12 text-xl font-black">Česta pitanja</h2>
        <div className="mt-3 divide-y divide-white/10 border-t border-white/10">
          {faq.map((x) => (
            <details key={x.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                {x.q}
                <Icon name="chevron" className="h-4 w-4 shrink-0 text-slate-500 transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{x.a}</p>
            </details>
          ))}
        </div>

        {otherCities.length > 0 && (
          <>
            <h2 className="mt-10 text-lg font-black">{cat.title} u drugim gradovima</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherCities.map((p) => (
                <Link key={p.citySlug} href={`/katalog/${slug}/${p.citySlug}`} className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-blue-300 hover:border-blue-500/60">{p.city}</Link>
              ))}
            </div>
          </>
        )}
        {otherCats.length > 0 && (
          <>
            <h2 className="mt-10 text-lg font-black">Još u gradu {city}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherCats.map((p) => (
                <Link key={p.category} href={`/katalog/${p.category}/${grad}`} className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-blue-300 hover:border-blue-500/60">{categoryBySlug(p.category)?.title || p.category}</Link>
              ))}
            </div>
          </>
        )}

        <div className="mt-12 rounded-3xl border border-blue-400/25 bg-gradient-to-br from-blue-600/25 to-violet-600/20 p-6">
          <h2 className="text-xl font-black">Imate firmu u gradu {city}?</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-200">Budite na ovoj listi. Klijenti zakazuju sami, a vi dobijete obavijest za svaki termin. Prvih 30 dana besplatno.</p>
          <Link href="/za-firme" className="mt-4 inline-block rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-500">Dodaj svoju firmu</Link>
        </div>
      </div>
      <Footer />
    </main>
  );
}
