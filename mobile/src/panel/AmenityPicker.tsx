import React, { useState } from 'react';
import { Input, P, T, V } from '../ui';
import { useAccent } from './theme';
import AmenityIcon from '../firm/AmenityIcon';
import { AMENITY_ICONS, MAX_AMENITIES, amenityGroups, type AmenityIcon as IconName, type CustomAmenity, type ServiceDetails } from '../shared/amenities';

// Sadržaji usluge u panelu (nacrt 2A): pločice po grupama, dodir uključi ili isključi.
// "Dodaj svoj": firma upiše naziv i izabere ikonicu za sadržaj kojeg nema na listi.
// Smještaj ima i kvadraturu, broj osoba i krevete.
const INPUT = 'mt-1.5 w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white';
const TILE_W = '31.5%';

export default function AmenityPicker({ category, stay, value, onChange }: { category: string; stay: boolean; value: ServiceDetails; onChange: (v: ServiceDetails) => void }) {
  const A = useAccent();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconName>('check');
  const list = value.a || [];
  const keys = new Set(list.filter((x): x is string => typeof x === 'string'));
  const custom = list.filter((x): x is CustomAmenity => typeof x !== 'string');
  const full = list.length >= MAX_AMENITIES;

  const toggle = (key: string) => {
    if (keys.has(key)) onChange({ ...value, a: list.filter((x) => x !== key) });
    else if (!full) onChange({ ...value, a: [...list, key] });
  };
  const removeCustom = (c: CustomAmenity) => onChange({ ...value, a: list.filter((x) => x !== c) });
  const addCustom = () => {
    const t = name.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!t || full) return;
    if (!custom.some((c) => c.t.toLocaleLowerCase('bs') === t.toLocaleLowerCase('bs'))) onChange({ ...value, a: [...list, { t, i: icon }] });
    setName(''); setIcon('check'); setAdding(false);
  };
  const num = (k: 'area' | 'guests') => (v: string) => {
    const n = Number(v.replace(/[^0-9]/g, '').slice(0, 6));
    const next = { ...value };
    if (n > 0) next[k] = n; else delete next[k];
    onChange(next);
  };

  const tile = (key: string, label: string, ic: IconName, on: boolean, onPress: () => void) => (
    <P key={key} onPress={onPress} cls="items-center gap-1 rounded-xl border px-1 py-2.5"
      style={{ width: TILE_W, borderColor: on ? A.b500 : 'transparent', backgroundColor: on ? hexA(A.b500, 0.14) : 'rgba(255,255,255,0.05)' }}
      accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
      <AmenityIcon name={ic} size={18} color={on ? A.b400 : '#94a3b8'} />
      <T cls={`text-center text-[11px] leading-tight ${on ? 'font-semibold text-white' : 'text-slate-400'}`} numberOfLines={2}>{label}</T>
    </P>
  );

  return (
    <V cls="gap-3">
      {stay ? (
        <V cls="gap-2">
          <T cls="text-xs font-medium text-slate-300">Osnovno o smještaju</T>
          <V cls="flex flex-row gap-2">
            <V cls="flex-1"><T cls="text-[11px] text-slate-500">Kvadratura (m²)</T><Input cls={INPUT} keyboardType="number-pad" value={value.area ? String(value.area) : ''} onChangeText={num('area')} placeholder="45" /></V>
            <V cls="flex-1"><T cls="text-[11px] text-slate-500">Najviše osoba</T><Input cls={INPUT} keyboardType="number-pad" value={value.guests ? String(value.guests) : ''} onChangeText={num('guests')} placeholder="4" /></V>
          </V>
          <V><T cls="text-[11px] text-slate-500">Kreveti</T><Input cls={INPUT} maxLength={80} value={value.beds || ''} onChangeText={(v) => onChange({ ...value, beds: v })} placeholder="npr. 1 bračni krevet + kauč" /></V>
        </V>
      ) : null}

      <V>
        <T cls="text-xs font-medium text-slate-300">{stay ? 'Sadržaji' : 'Šta je uključeno'}</T>
        <T cls="mt-0.5 text-[11px] text-slate-500">Dodirnite šta imate. Klijenti to vide kao kartice s ikonicom.</T>
      </V>
      {amenityGroups(category).map((g) => (
        <V key={g.label} cls="gap-2">
          <T cls="text-[11px] font-bold text-slate-500">{g.label}</T>
          <V cls="flex flex-row flex-wrap" style={{ gap: 6 }}>
            {g.items.map((it) => tile(it.key, it.label, it.icon, keys.has(it.key), () => toggle(it.key)))}
          </V>
        </V>
      ))}

      <V cls="gap-2">
        <T cls="text-[11px] font-bold text-slate-500">Vaši sadržaji</T>
        {custom.length ? (
          <V cls="flex flex-row flex-wrap" style={{ gap: 6 }}>
            {custom.map((c) => (
              <V key={c.t} cls="flex flex-row items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5" style={{ borderColor: A.b500, backgroundColor: hexA(A.b500, 0.14) }}>
                <AmenityIcon name={c.i} size={15} color={A.b400} />
                <T cls="text-xs font-semibold text-white">{c.t}</T>
                <P onPress={() => removeCustom(c)} hitSlop={10} accessibilityLabel={`Ukloni ${c.t}`}><T cls="pl-1 text-sm font-bold text-slate-400">×</T></P>
              </V>
            ))}
          </V>
        ) : null}
        {adding ? (
          <V cls="gap-2 rounded-xl border border-white/10 p-3">
            <Input cls="w-full rounded-[8px] bg-white/[0.05] px-3 py-2.5 text-base text-white" maxLength={40} autoFocus value={name} onChangeText={setName} placeholder="Naziv, npr. Sauna" onSubmitEditing={addCustom} />
            <T cls="text-[11px] text-slate-500">Izaberite ikonicu:</T>
            <V cls="flex flex-row flex-wrap" style={{ gap: 6 }}>
              {AMENITY_ICONS.map((ic) => (
                <P key={ic} onPress={() => setIcon(ic)} cls="h-10 w-10 items-center justify-center rounded-lg border"
                  style={{ borderColor: icon === ic ? A.b500 : 'rgba(255,255,255,0.08)', backgroundColor: icon === ic ? hexA(A.b500, 0.14) : 'transparent' }}
                  accessibilityRole="radio" accessibilityState={{ selected: icon === ic }}>
                  <AmenityIcon name={ic} size={18} color={icon === ic ? A.b400 : '#94a3b8'} />
                </P>
              ))}
            </V>
            <V cls="flex flex-row gap-2">
              <P disabled={!name.trim()} onPress={addCustom} cls={`flex-1 items-center rounded-[10px] py-2.5 ${name.trim() ? '' : 'opacity-50'}`} style={{ backgroundColor: A.b500 }}><T cls="text-sm font-bold text-white">Dodaj</T></P>
              <P onPress={() => { setAdding(false); setName(''); }} cls="items-center rounded-[10px] border border-white/10 px-4 py-2.5"><T cls="text-sm text-slate-200">Odustani</T></P>
            </V>
          </V>
        ) : (
          <P disabled={full} onPress={() => setAdding(true)} cls={`items-center rounded-[10px] border border-dashed border-white/20 py-2.5 ${full ? 'opacity-50' : ''}`}>
            <T cls="text-sm font-semibold text-slate-200">+ Dodaj svoj sadržaj</T>
          </P>
        )}
        {full ? <T cls="text-[11px] text-amber-300">Najviše {MAX_AMENITIES} sadržaja po usluzi.</T> : null}
      </V>
    </V>
  );
}

function hexA(hex: string, a: number) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return `rgba(59,130,246,${a})`;
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
}
