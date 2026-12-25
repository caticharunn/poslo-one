import React, { useState } from 'react';
import { P, T, V } from '../ui';
import { useT } from '../lang';
import { count } from '../plural';
import AmenityIcon from './AmenityIcon';
import { descriptionParts, type AmenityIcon as IconName, type ServiceDetails } from '../shared/amenities';

// Opis i sadržaji usluge (nacrt 1A + 3B): opis je običan tekst (prva rečenica istaknuta, ostalo na "Prikaži više"),
// sadržaji su kartice s ikonicom, a kod smještaja su gore kvadratura, broj osoba i kreveti.
const TEXT = {
  bs: { more: 'Prikaži više', less: 'Prikaži manje', amenities: 'Sadržaji', included: 'Uključeno', guests: (n: number) => `do ${count(n, 'osobe', 'osobe', 'osoba')}` },
  en: { more: 'Show more', less: 'Show less', amenities: 'Amenities', included: 'Included', guests: (n: number) => `up to ${n} ${n === 1 ? 'guest' : 'guests'}` },
};

export function Description({ desc, small }: { desc: string; small?: boolean }) {
  const t = useT(TEXT);
  const [open, setOpen] = useState(false);
  const { lead, rest } = descriptionParts(desc);
  if (!lead) return null;
  const long = rest.length > 140;
  return (
    <V cls="gap-1">
      <T cls={small ? 'text-[13px] font-semibold leading-relaxed text-gray-200' : 'text-sm font-semibold leading-relaxed text-white'}>{lead}</T>
      {rest ? <T cls="text-xs leading-relaxed text-gray-400" numberOfLines={long && !open ? 3 : undefined}>{rest}</T> : null}
      {long ? (
        <P onPress={() => setOpen((v) => !v)} hitSlop={8} cls="self-start py-1">
          <T cls="text-xs font-bold text-blue-400">{open ? t.less : t.more}</T>
        </P>
      ) : null}
    </V>
  );
}

export function Facts({ details }: { details?: ServiceDetails | null }) {
  const t = useT(TEXT);
  const rows: { icon: IconName; text: string }[] = [];
  if (details?.area) rows.push({ icon: 'area', text: `${details.area} m²` });
  if (details?.guests) rows.push({ icon: 'people', text: t.guests(details.guests) });
  if (details?.beds) rows.push({ icon: 'bed', text: details.beds });
  if (!rows.length) return null;
  return (
    <V cls="flex flex-row flex-wrap" style={{ columnGap: 14, rowGap: 6 }}>
      {rows.map((r) => (
        <V key={r.icon} cls="flex flex-row items-center gap-1.5">
          <AmenityIcon name={r.icon} size={15} color="#9ca3af" />
          <T cls="text-xs font-medium text-gray-300">{r.text}</T>
        </V>
      ))}
    </V>
  );
}

export function Amenities({ items, stay, small }: { items: { label: string; icon: IconName }[]; stay?: boolean; small?: boolean }) {
  const t = useT(TEXT);
  if (!items.length) return null;
  return (
    <V cls={small ? 'mt-3 gap-2' : 'gap-2.5 border-t border-white/5 pt-4'}>
      {!small ? <T cls="text-[11px] font-bold text-gray-500">{stay ? t.amenities : t.included}</T> : null}
      <V cls="flex flex-row flex-wrap" style={{ gap: 7 }}>
        {items.map((it, i) => (
          <V key={`${i}-${it.label}`} cls="flex flex-row items-center gap-1.5 rounded-[10px] border border-white/15 px-2.5 py-1.5">
            <AmenityIcon name={it.icon} size={15} />
            <T cls="text-xs text-gray-200">{it.label}</T>
          </V>
        ))}
      </V>
    </V>
  );
}
