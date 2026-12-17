import React, { useMemo, useState } from 'react';
import Icon, { type IconName } from '../Icon';
import Image from '../CImage';
import { P, T, V, LG } from '../ui';
import Photos from './Photos';
import { splitDesc } from '../shared/serviceDesc';

// Izgled liste usluga ovisi o djelatnosti, da firma s puno usluga (npr. frizer s 15 usluga) ne traži dugo listanje:
// list     = kompaktni redovi, dodir otvara detalje (frizeri i beauty, zdravlje, ostale usluge)
// courts   = isti kompaktni redovi, naslov "Izaberite teren" (sport i rekreacija)
// packages = kartice paketa sa stavkama "Uključeno" (autopraonice i dubinsko, agencije za čišćenje)
// units    = velike kartice sa slikama, cijena po noći (vile i apartmani)
// inquiry  = dugmad s nazivima usluga, bez termina (građevina, solarni sistemi, sve "na upit")
export type Layout = 'list' | 'courts' | 'packages' | 'units' | 'inquiry';
export type Pkg = { id: string; serviceId: string; name: string; price: string; duration: string; durationMinutes: number; badge?: string; desc: string; features: string[]; photos: string[]; group?: string; ownerEmployee?: string };

export function layoutFor(category: string, isStay: boolean, inquiryOnly: boolean): Layout {
  if (isStay) return 'units';
  if (inquiryOnly) return 'inquiry';
  if (category === 'sport-i-rekreacija') return 'courts';
  if (category === 'dubinsko-ciscenje' || category === 'agencije-za-ciscenje') return 'packages';
  return 'list';
}

type Props = {
  layout: Layout; packages: Pkg[]; selected: Pkg | null; onPick: (p: Pkg) => void;
  t: any; width: number; // širina kartice (ekran minus razmak sa strana)
  // Frizeri, saloni, terapije: sličica pored svake usluge; bez slike usluge logo firme, bez loga ikonica djelatnosti.
  thumbs?: { logo?: string; icon: IconName } | null;
};

export default function ServiceList({ layout, packages, selected, onPick, t, width, thumbs }: Props) {
  if (layout === 'inquiry') return <InquiryChips packages={packages} selected={selected} onPick={onPick} t={t} width={width} />;
  if (layout === 'list' || layout === 'courts') return <CompactList packages={packages} selected={selected} onPick={onPick} t={t} width={width} thumbs={thumbs} />;
  return (
    <V cls={layout === 'units' ? 'gap-6' : 'gap-4'}>
      {packages.map((pkg) => <BigCard key={pkg.id} pkg={pkg} on={selected?.id === pkg.id} onPick={onPick} t={t} width={width} stay={layout === 'units'} />)}
    </V>
  );
}

function Radio({ on }: { on: boolean }) {
  return (
    <V cls={`h-6 w-6 items-center justify-center rounded-full border ${on ? 'border-blue-500 bg-blue-500' : 'border-white/20'}`}>
      {on ? <T cls="text-xs font-bold text-white">✓</T> : null}
    </V>
  );
}

function Items({ items, t, small }: { items: string[]; t: any; small?: boolean }) {
  if (!items.length) return null;
  return (
    <V cls={small ? 'mt-3 space-y-1.5' : 'space-y-2 border-t border-white/5 pt-4'}>
      {!small ? <T cls="mb-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">{t.included}</T> : null}
      {items.map((f, i) => (
        <V key={`${i}-${f}`} cls="flex flex-row items-start gap-2">
          <T cls="text-xs font-bold text-blue-400">✓</T>
          <T cls="flex-1 text-xs leading-relaxed text-gray-300">{f}</T>
        </V>
      ))}
    </V>
  );
}

// Kompaktni redovi: naziv, trajanje i cijena u jednom redu. Odabrani red se raširi i pokaže opis, stavke i slike.
// Grupe (npr. Šišanje, Brada): kad postoje bar dvije, gore su dugmad grupa i prikazuju se samo usluge izabrane grupe.
// Usluge bez grupe idu u "Ostalo". Sa jednom ili bez grupa lista je ista kao prije.
function CompactList({ packages, selected, onPick, t, width, thumbs }: { packages: Pkg[]; selected: Pkg | null; onPick: (p: Pkg) => void; t: any; width: number; thumbs?: Props['thumbs'] }) {
  const thumb = thumbs ? 68 : 56;
  const groups = useMemo(() => {
    const names: string[] = [];
    for (const p of packages) { const g = p.group || t.otherGroup; if (!names.includes(g)) names.push(g); }
    const other = names.indexOf(t.otherGroup);
    if (other >= 0 && other < names.length - 1) { names.splice(other, 1); names.push(t.otherGroup); }
    return names;
  }, [packages, t.otherGroup]);
  const grouped = groups.length >= 2;
  const [group, setGroup] = useState('');
  const active = grouped ? (groups.includes(group) ? group : groups[0]) : '';
  const shown = grouped ? packages.filter((p) => (p.group || t.otherGroup) === active) : packages;
  return (
    <V cls="gap-3">
    {grouped ? (
      <V cls="flex flex-row flex-wrap gap-2">
        {groups.map((g) => {
          const on = g === active;
          const count = packages.filter((p) => (p.group || t.otherGroup) === g).length;
          return (
            <P key={g} onPress={() => setGroup(g)} cls={`rounded-xl border px-3.5 py-2 ${on ? 'border-blue-500 bg-blue-500/15' : 'border-white/10 bg-[#0b0f19]'}`} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <T cls={`text-sm font-bold ${on ? 'text-blue-200' : 'text-gray-300'}`}>{g} <T cls="text-xs font-semibold text-gray-500">{count}</T></T>
            </P>
          );
        })}
      </V>
    ) : null}
    <V cls="overflow-hidden rounded-3xl border border-white/10 bg-[#0b0f19]">
      {shown.map((pkg, i) => {
        const on = selected?.id === pkg.id;
        const { intro, items } = splitDesc(pkg.desc, pkg.features);
        const hasMore = !!intro || items.length > 0;
        return (
          <P key={pkg.id} onPress={() => onPick(pkg)} pressedCls="opacity-90" cls={`px-4 py-4 ${i > 0 ? 'border-t border-white/10' : ''} ${on ? 'bg-blue-500/10' : ''}`} accessibilityRole="radio" accessibilityState={{ selected: on }}>
            <V cls="flex flex-row items-center gap-3">
              {pkg.photos.length ? (
                <Photos photos={pkg.photos} width={thumb} compact still={!!thumbs} />
              ) : thumbs ? (
                <Fallback logo={thumbs.logo} icon={thumbs.icon} size={thumb} />
              ) : null}
              <V cls="flex-1">
                {pkg.badge ? <T cls="mb-0.5 text-[10px] font-bold uppercase tracking-widest text-blue-400">{pkg.badge}</T> : null}
                <T cls="text-base font-bold text-white" numberOfLines={on ? undefined : 2}>{pkg.name}</T>
                <V cls="mt-0.5 flex flex-row items-center gap-1">
                  <Icon name="clock" size={12} color="#9ca3af" />
                  <T cls="text-[11px] font-semibold text-gray-400">{pkg.duration}</T>
                  {!on && hasMore ? <T cls="text-[11px] text-gray-500"> · {t.moreInfo}</T> : null}
                </V>
              </V>
              <V cls="items-end gap-1.5">
                <T cls="text-base font-black text-blue-400">{pkg.price === 'Na upit' ? t.priceOnRequest : pkg.price}</T>
                <Radio on={on} />
              </V>
            </V>
            {on && hasMore ? (
              <V cls="mt-3">
                {intro ? <T cls="text-xs leading-relaxed text-gray-400">{intro}</T> : null}
                <Items items={items} t={t} small />
              </V>
            ) : null}
          </P>
        );
      })}
    </V>
    </V>
  );
}

// Velika kartica: paketi (autopraonice, čišćenje) i smještaj (slike na vrhu, cijena po noći).
function BigCard({ pkg, on, onPick, t, width, stay }: { pkg: Pkg; on: boolean; onPick: (p: Pkg) => void; t: any; width: number; stay: boolean }) {
  const { intro, items } = splitDesc(pkg.desc, pkg.features);
  const pad = stay ? 24 : 20;
  return (
    <P onPress={() => onPick(pkg)} pressedCls="opacity-90" cls={`overflow-hidden rounded-3xl border ${on ? 'border-blue-500' : 'border-white/10'}`} accessibilityRole="radio" accessibilityState={{ selected: on }}>
      <LG colors={on ? ['rgba(30,58,138,0.2)', '#0b0f19'] : ['#0b0f19', '#0b0f19']} style={{ padding: pad }}>
        <Photos photos={pkg.photos} width={width - pad * 2} />
        <V cls="mb-3 flex flex-row items-start justify-between gap-3">
          <V cls="flex-1">
            {pkg.badge ? (
              <V cls="mb-2 self-start rounded-md border border-blue-500/20 bg-blue-500/10 px-2.5 py-1">
                <T cls="text-[10px] font-bold uppercase tracking-widest text-blue-400">{pkg.badge}</T>
              </V>
            ) : null}
            <T cls={`${stay ? 'text-2xl' : 'text-xl'} font-extrabold text-white`}>{pkg.name}</T>
            {!stay ? (
              <V cls="mt-1 flex flex-row items-center gap-1">
                <Icon name="clock" size={14} color="#9ca3af" />
                <T cls="text-[11px] font-semibold text-gray-400">{t.duration}: </T>
                <T cls="text-[11px] font-semibold text-blue-400">{pkg.duration}</T>
              </V>
            ) : null}
          </V>
          <V cls="items-end">
            <T cls={`${stay ? 'text-2xl' : 'text-xl'} font-black text-blue-400`}>{pkg.price === 'Na upit' ? t.priceOnRequest : pkg.price}</T>
            {stay && pkg.price !== 'Na upit' ? <T cls="text-[11px] font-semibold text-gray-400">{t.perNight}</T> : null}
          </V>
        </V>
        {intro ? <T cls="mb-4 text-xs leading-relaxed text-gray-400">{intro}</T> : null}
        <Items items={items} t={t} />
        <V cls="mt-5 flex flex-row items-center justify-between border-t border-white/5 pt-4">
          <T cls="text-xs font-semibold text-gray-400">{on ? t.selected : t.clickToSelect}</T>
          <Radio on={on} />
        </V>
      </LG>
    </P>
  );
}

// Upit: usluge kao dugmad u redovima (bez dugih kartica), ispod opis odabrane usluge.
function InquiryChips({ packages, selected, onPick, t, width }: { packages: Pkg[]; selected: Pkg | null; onPick: (p: Pkg) => void; t: any; width: number }) {
  const sel = selected ? splitDesc(selected.desc, selected.features) : null;
  return (
    <V cls="rounded-3xl border border-white/10 bg-[#0b0f19] p-5">
      <V cls="flex flex-row flex-wrap gap-2">
        {packages.map((pkg) => {
          const on = selected?.id === pkg.id;
          return (
            <P key={pkg.id} onPress={() => onPick(pkg)} cls={`rounded-xl border px-3.5 py-2.5 ${on ? 'border-blue-500 bg-blue-500/15' : 'border-white/10 bg-[#030712]'}`} accessibilityRole="radio" accessibilityState={{ selected: on }}>
              <T cls={`text-sm font-bold ${on ? 'text-blue-200' : 'text-gray-200'}`}>{pkg.name}</T>
              {pkg.price !== 'Na upit' ? <T cls="text-[11px] font-semibold text-blue-400">{pkg.price}</T> : null}
            </P>
          );
        })}
      </V>
      {selected && sel && (sel.intro || sel.items.length) ? (
        <V cls="mt-4 border-t border-white/10 pt-4">
          {selected.photos.length ? <Photos photos={selected.photos} width={width - 40} /> : null}
          {sel.intro ? <T cls="text-xs leading-relaxed text-gray-400">{sel.intro}</T> : null}
          <Items items={sel.items} t={t} small />
        </V>
      ) : null}
    </V>
  );
}

// Usluga bez slike: logo firme, a ako ga nema (ili se ne učita), ikonica djelatnosti. Ne otvara se na dodir.
function Fallback({ logo, icon, size }: { logo?: string; icon: IconName; size: number }) {
  const [failed, setFailed] = useState(false);
  if (logo && !failed) {
    return (
      <V cls="items-center justify-center overflow-hidden bg-white" style={{ width: size, height: size, borderRadius: 14 }}>
        <Image source={{ uri: logo }} onError={() => setFailed(true)} style={{ width: size - 12, height: size - 12 }} resizeMode="contain" />
      </V>
    );
  }
  return (
    <V cls="items-center justify-center border border-blue-500/30 bg-blue-500/10" style={{ width: size, height: size, borderRadius: 14 }}>
      <Icon name={icon} size={Math.round(size * 0.4)} color="#60a5fa" />
    </V>
  );
}
