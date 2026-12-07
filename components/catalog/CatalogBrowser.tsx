'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from '../Icon';
import PartnerLogo from '../PartnerLogo';
import RevealImg from '../site/RevealImg';
import { useLang } from '../site/LangProvider';
import { CATALOG_CATEGORIES, categoryBySlug, categoryText } from '../../utils/catalog';
import type { CatalogBusiness } from '../../utils/catalogData';
import { writeQuick } from '../../utils/quickCache';
import { prefetchBusinessProfile } from '../../utils/profileCache';
import { cityCoords, distanceKm } from '../../utils/bihCities';

const ALL = '__all__';

const TEXT = {
  bs: {
    filter: 'Filtriraj lokaciju:', allCities: 'Svi gradovi', soon: 'Uskoro', one: '1 firma', many: (n: number) => `${n} firmi`,
    city: 'Grad:', view: 'Pregledaj →', firms: 'Firme', inCity: (c: string) => ` u gradu ${c}`, services: 'Usluge', book: 'Zakaži →',
    search: 'Pretraži firmu ili uslugu', noResults: 'Nema firme za ovu pretragu ili filter.', categories: 'Djelatnosti', soonTitle: 'Uskoro na POSLO ONE',
    all: 'Sve', best: 'Najbolje ocijenjene', near: 'U blizini', nearAsk: 'Tražim lokaciju...', nearNo: 'Lokacija nije dostupna. Izaberite grad.', filters: 'Filteri', clear: 'Očisti', category: 'Djelatnost', allCats: 'Sve djelatnosti', sort: 'Poredaj', sortRec: 'Preporučeno', sortRating: 'Po ocjeni', sortName: 'Po nazivu', results: (n: number) => (n === 1 ? '1 firma' : `${n} firmi`), km: (n: number) => `~${n} km`, noReviews: 'Nova',
  },
  en: {
    filter: 'Filter by location:', allCities: 'All cities', soon: 'Coming soon', one: '1 business', many: (n: number) => `${n} businesses`,
    city: 'City:', view: 'View →', firms: 'Businesses', inCity: (c: string) => ` in ${c}`, services: 'Services', book: 'Book →',
    search: 'Search a business or service', noResults: 'No business matches this search or filter.', categories: 'Categories', soonTitle: 'Coming to POSLO ONE',
    all: 'All', best: 'Top rated', near: 'Nearby', nearAsk: 'Finding your location...', nearNo: 'Location unavailable. Pick a city.', filters: 'Filters', clear: 'Clear', category: 'Category', allCats: 'All categories', sort: 'Sort', sortRec: 'Recommended', sortRating: 'By rating', sortName: 'By name', results: (n: number) => (n === 1 ? '1 business' : `${n} businesses`), km: (n: number) => `~${n} km`, noReviews: 'New',
  },
};

// Katalog na početnoj: djelatnosti i firme iz baze; linkovi vode na /katalog/<djelatnost> i /katalog/<firma>.
// homeLayout: djelatnosti prve, zatim `middle` (npr. video), a firme s pretragom na kraju.
export default function CatalogBrowser({
  businesses: initial,
  retry = false,
  homeLayout = false,
  middle,
}: {
  businesses: CatalogBusiness[];
  retry?: boolean;
  homeLayout?: boolean;
  middle?: React.ReactNode;
}) {
  const [businesses, setBusinesses] = useState(initial);
  // Lista firmi se zapamti, pa stranica djelatnosti odmah ima podatke.
  useEffect(() => {
    if (businesses.length) writeQuick('catalog', businesses);
  }, [businesses]);
  useEffect(() => {
    if (!retry) return;
    let stop = false;
    (async () => {
      for (let i = 0; i < 3 && !stop; i += 1) {
        const res = await fetch('/api/catalog', { cache: 'no-store' }).catch(() => null);
        const json = res?.ok ? await res.json().catch(() => null) : null;
        if (json?.businesses) {
          setBusinesses(json.businesses);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    })();
    return () => {
      stop = true;
    };
  }, [retry]);
  const { lang } = useLang();
  const t = TEXT[lang];
  const [selectedCity, setSelectedCity] = useState(ALL);
  const [query, setQuery] = useState('');
  // Brzi filteri i panel s filterima (samo na početnoj).
  const [mode, setMode] = useState<'all' | 'best' | 'near'>('all');
  const [catFilter, setCatFilter] = useState(ALL);
  const [sortBy, setSortBy] = useState<'rec' | 'rating' | 'name'>('rec');
  const [showFilters, setShowFilters] = useState(false);
  const [here, setHere] = useState<[number, number] | null>(null);
  const [nearMsg, setNearMsg] = useState('');
  const askNear = () => {
    if (here) return setMode('near');
    if (!navigator.geolocation) return setNearMsg('no');
    setNearMsg('ask');
    navigator.geolocation.getCurrentPosition(
      (p) => { setHere([p.coords.latitude, p.coords.longitude]); setMode('near'); setNearMsg(''); },
      () => setNearMsg('no'),
      { timeout: 8000, maximumAge: 600000 },
    );
  };

  const cities = useMemo(
    () => [ALL, ...Array.from(new Set(businesses.map((b) => b.city.trim()).filter(Boolean))).sort((x, y) => x.localeCompare(y, 'bs'))],
    [businesses]
  );
  const visible = useMemo(
    () => (selectedCity === ALL ? businesses : businesses.filter((b) => b.city.trim() === selectedCity)),
    [businesses, selectedCity]
  );
  // Pretraga samo filtrira prikaz (naziv, djelatnost, grad); podaci se ne mijenjaju.
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visible;
    return visible.filter((b) => {
      const c = categoryBySlug(b.category);
      const hay = [b.name, b.city, c ? categoryText(c, 'bs').title : '', c ? categoryText(c, 'en').title : ''].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [visible, query]);
  const distOf = (b: CatalogBusiness) => {
    const c = here && cityCoords(b.city);
    return here && c ? Math.round(distanceKm(here, c)) : null;
  };
  const results = useMemo(() => {
    let list = catFilter === ALL ? searched : searched.filter((b) => b.category === catFilter);
    if (mode === 'best') list = list.filter((b) => (b.reviews || 0) > 0);
    const byRating = (a: CatalogBusiness, b: CatalogBusiness) => (b.rating || 0) - (a.rating || 0) || (b.reviews || 0) - (a.reviews || 0);
    if (mode === 'near' && here) {
      list = [...list].sort((a, b) => (distOf(a) ?? 99999) - (distOf(b) ?? 99999));
    } else if (mode === 'best' || sortBy === 'rating') list = [...list].sort(byRating);
    else if (sortBy === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'bs'));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, catFilter, mode, sortBy, here]);
  const filtering = Boolean(query.trim()) || catFilter !== ALL || mode !== 'all' || sortBy !== 'rec' || selectedCity !== ALL;
  const clearAll = () => { setQuery(''); setCatFilter(ALL); setMode('all'); setSortBy('rec'); setSelectedCity(ALL); setShowFilters(false); };

  const categories = useMemo(
    () =>
      CATALOG_CATEGORIES.map((c) => ({ ...c, count: visible.filter((b) => b.category === c.slug).length }))
        .filter((c) => c.slug !== 'ostale-usluge' || c.count > 0)
        .sort((x, y) => y.count - x.count),
    [visible]
  );
  const cityLabel = (city: string) => (city === ALL ? t.allCities : city);

  const cityFilter = (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <span className="mr-2 text-xs font-medium text-slate-400">
        <Icon name="mapPin" className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />{t.filter}
      </span>
      {cities.map((city) => (
        <button
          key={city}
          onClick={() => setSelectedCity(city)}
          className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-all duration-200 ${
            selectedCity === city
              ? 'border-blue-500 bg-blue-600 font-bold text-white shadow-lg shadow-blue-600/20'
              : 'border-slate-800 bg-[#030712] text-slate-300 hover:border-slate-700 hover:bg-slate-900'
          }`}
        >
          {cityLabel(city)}
        </button>
      ))}
    </div>
  );

  // Djelatnosti bez firmi ("Uskoro") idu na kraj kao manje, prigušene kartice, da ne zauzimaju pola stranice.
  const live = categories.filter((c) => c.count > 0);
  const soon = categories.filter((c) => c.count === 0);
  const soonCards = soon.length > 0 && (
    <div className="mt-10">
      <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-slate-500">{t.soonTitle}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {soon.map((cat) => {
          const ct = categoryText(cat, lang);
          return (
            <Link
              key={cat.slug}
              href={`/katalog/${cat.slug}`}
              className="group flex items-center gap-3 rounded-2xl border border-slate-800/70 bg-gray-900/30 p-3 transition hover:border-slate-700"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-slate-400 group-hover:text-blue-300">
                <Icon name={cat.icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-200">{ct.title}</span>
                <span className="block text-[11px] text-slate-500">{t.soon}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );

  const categoryCards = (
    <>
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
      {(soon.length && live.length ? live : categories).map((cat, index) => {
        const ct = categoryText(cat, lang);
        return (
          <Link
            key={cat.slug}
            href={`/katalog/${cat.slug}${selectedCity !== ALL ? `?grad=${encodeURIComponent(selectedCity)}` : ''}`}
            className="katalog-kartica flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border border-slate-800/80 bg-gray-900/40 shadow-2xl backdrop-blur-md transition-all duration-300 hover:border-slate-700"
          >
            <div>
              <div className="relative h-48 overflow-hidden bg-[#030712]">
                <RevealImg
                  // Slika je prigušena (50%), pa manja kvaliteta ne vidi se, a učitava se 3-4x brže na mobitelu.
                  src={cat.image.replace('w=800', 'w=560').replace('q=80', 'q=55')}
                  alt={ct.title}
                  decoding="async"
                  loading={index < 2 ? 'eager' : 'lazy'}
                  fetchPriority={index < 2 ? 'high' : 'low'}
                  className="h-full w-full object-cover contrast-125 [&.is-loaded]:opacity-50"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#030712] via-[#030712]/50 to-transparent"></div>
                <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-slate-800/80 bg-[#030712]/90 px-3 py-1 text-xs font-medium text-slate-300 shadow-md">
                  <Icon name={cat.icon} className="h-4 w-4" />
                  <span>{cat.count === 0 ? t.soon : cat.count === 1 ? t.one : t.many(cat.count)}</span>
                </div>
              </div>
              <div className="relative z-10 -mt-4 space-y-2 p-6">
                <h3 className="text-lg font-bold leading-snug text-white">{ct.title}</h3>
                <p className="text-xs leading-relaxed text-slate-400">{ct.description}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-800/60 px-6 pb-6 pt-4">
              <span className="text-[11px] font-medium text-slate-400">
                {t.city} {cityLabel(selectedCity)}
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-300 transition-colors hover:text-white">{t.view}</span>
            </div>
          </Link>
        );
      })}
    </div>
    {live.length > 0 && soonCards}
    </>
  );

  const firmList = (list: CatalogBusiness[]) => (
    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((b) => (
        <Link
          key={b.slug}
          href={`/katalog/${b.slug}`}
          onPointerDown={() => prefetchBusinessProfile(b.slug)}
          className="group flex items-center gap-4 rounded-2xl border border-slate-800/80 bg-gray-900/40 p-4 transition hover:border-blue-500/50"
        >
          <PartnerLogo slug={b.slug} name={b.name} src={b.logo_url} className="h-14 w-14" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-white group-hover:text-blue-300">{b.name}</p>
            {homeLayout && (
              <p className="mt-0.5 flex items-center gap-1 text-xs">
                {b.reviews ? (
                  <><Icon name="star" className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /><span className="font-bold text-amber-300">{b.rating?.toFixed(1).replace('.', ',')}</span><span className="text-slate-500">({b.reviews})</span></>
                ) : (
                  <span className="rounded-md bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-300">{t.noReviews}</span>
                )}
                {b.city && <span className="ml-1 truncate text-slate-400">· {b.city}</span>}
                {mode === 'near' && distOf(b) !== null && <span className="ml-1 text-slate-400">· {t.km(distOf(b)!)}</span>}
              </p>
            )}
            <p className="truncate text-xs text-slate-400">
              {(() => {
                const c = categoryBySlug(b.category);
                return c ? categoryText(c, lang).short : t.services;
              })()}
              {!homeLayout && b.city ? ` · ${b.city}` : ''}
            </p>
          </div>
          <span className="text-xs font-semibold text-blue-300">{t.book}</span>
        </Link>
      ))}
    </div>
  );

  if (homeLayout) {
    const chipCls = (on: boolean) =>
      `inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${
        on ? 'border-blue-500 bg-blue-600 text-white shadow-lg shadow-blue-600/25' : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white'
      }`;
    const selCls = 'h-12 w-full appearance-none rounded-2xl border border-white/10 bg-gray-900 px-4 text-sm font-semibold text-white outline-none focus:border-blue-500';
    const activeFilters = (catFilter !== ALL ? 1 : 0) + (sortBy !== 'rec' ? 1 : 0);
    return (
      <div>
        {/* Pretraga, grad i filteri: prvo što se vidi */}
        <div className="flex items-center gap-2 sm:gap-3">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">{t.search}</span>
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.search}
              className="h-12 w-full rounded-2xl border border-white/10 bg-white/[0.05] pl-12 pr-4 text-base text-white placeholder-slate-500 transition focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:h-14"
            />
          </label>
          {cities.length > 2 && (
            <label className="relative hidden shrink-0 sm:block">
              <span className="sr-only">{t.allCities}</span>
              <Icon name="mapPin" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-300" />
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="h-14 appearance-none rounded-2xl border border-white/10 bg-white/[0.05] pl-10 pr-10 text-sm font-semibold text-white outline-none focus:border-blue-500"
              >
                {cities.map((c) => <option key={c} value={c} className="bg-gray-900">{cityLabel(c)}</option>)}
              </select>
              <Icon name="chevron" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </label>
          )}
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-label={t.filters}
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500 sm:h-14 sm:w-14"
          >
            <Icon name="sliders" className="h-5 w-5" />
            {activeFilters > 0 && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-blue-700">{activeFilters}</span>}
          </button>
        </div>

        {/* Brzi filteri */}
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <button type="button" onClick={() => setMode('all')} className={chipCls(mode === 'all')}><Icon name="grid" className="h-4 w-4" />{t.all}</button>
          <button type="button" onClick={() => setMode(mode === 'best' ? 'all' : 'best')} className={chipCls(mode === 'best')}><Icon name="star" className="h-4 w-4" />{t.best}</button>
          <button type="button" onClick={() => (mode === 'near' ? setMode('all') : askNear())} className={chipCls(mode === 'near')}><Icon name="mapPin" className="h-4 w-4" />{nearMsg === 'ask' ? t.nearAsk : t.near}</button>
          {cities.length > 2 && selectedCity !== ALL && (
            <button type="button" onClick={() => setSelectedCity(ALL)} className={`${chipCls(true)} sm:hidden`}>{selectedCity}<Icon name="close" className="h-3.5 w-3.5" /></button>
          )}
          {filtering && (
            <button type="button" onClick={clearAll} className="inline-flex h-10 shrink-0 items-center px-3 text-sm font-semibold text-slate-400 hover:text-white">{t.clear}</button>
          )}
        </div>
        {nearMsg === 'no' && <p className="mt-2 text-xs text-amber-300">{t.nearNo}</p>}

        {/* Panel s filterima */}
        {showFilters && (
          <div className="mt-3 grid grid-cols-1 gap-3 rounded-3xl border border-white/10 bg-gray-900/95 p-4 sm:grid-cols-3">
            {cities.length > 2 && (
              <label className="block sm:hidden">
                <span className="mb-1.5 block text-xs font-semibold text-slate-300">{t.allCities}</span>
                <select value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)} className={selCls}>
                  {cities.map((c) => <option key={c} value={c}>{cityLabel(c)}</option>)}
                </select>
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-300">{t.category}</span>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={selCls}>
                <option value={ALL}>{t.allCats}</option>
                {categories.filter((c) => c.count > 0).map((c) => <option key={c.slug} value={c.slug}>{categoryText(c, lang).title}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-300">{t.sort}</span>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'rec' | 'rating' | 'name')} className={selCls}>
                <option value="rec">{t.sortRec}</option>
                <option value="rating">{t.sortRating}</option>
                <option value="name">{t.sortName}</option>
              </select>
            </label>
            <div className="flex items-end">
              <button type="button" onClick={clearAll} className="h-12 w-full rounded-2xl border border-white/10 text-sm font-semibold text-slate-300 hover:bg-white/5">{t.clear}</button>
            </div>
          </div>
        )}

        {/* Prvo djelatnosti (svuda), pa firme. Dok se pretražuje ili filtrira, samo firme koje odgovaraju. */}
        <div className="mt-6 flex flex-col">
          <div id="firme" className={`scroll-mt-28 ${filtering ? 'order-1' : 'order-2 mt-12 lg:mt-16'}`}>
            <h2 className="mb-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              {t.firms}{selectedCity !== ALL ? t.inCity(selectedCity) : ''}
              <span className="ml-2 text-sm font-semibold text-slate-500">{t.results(results.length)}</span>
            </h2>
            {results.length > 0 ? firmList(results) : <p className="mt-4 text-sm text-slate-400">{t.noResults}</p>}
          </div>
          {!filtering && (
            <div className="order-1">
              <h2 id="djelatnosti" className="mb-6 scroll-mt-28 text-xl font-bold tracking-tight text-white sm:text-2xl">{t.categories}</h2>
              {categoryCards}
            </div>
          )}
        </div>

        {middle}
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto -mt-8 mb-12 max-w-3xl pt-4">{cityFilter}</div>
      {categoryCards}
      {visible.length > 0 && (
        <div className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {t.firms}{selectedCity !== ALL ? t.inCity(selectedCity) : ''}
          </h2>
          {firmList(visible)}
        </div>
      )}
    </div>
  );
}
