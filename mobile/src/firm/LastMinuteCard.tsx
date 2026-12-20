import React from 'react';
import { P, T, V } from '../ui';
import { useT } from '../lang';
import type { LastMinuteOffer } from '../api';

// Last minute ponude firme za danas: dodir na vrijeme izabere uslugu, današnji dan i to vrijeme u koraku 2.
const TEXT = {
  bs: { title: 'Last minute · samo danas', pick: 'Dodirni vrijeme i potvrdi dolje.', onRequest: 'Cijena na upit' },
  en: { title: 'Last minute · today only', pick: 'Tap a time and confirm below.', onRequest: 'Price on request' },
};

export default function LastMinuteCard({ offers, picked, onPick }: {
  offers: LastMinuteOffer[]; picked: { serviceId: string; time: string } | null; onPick: (offer: LastMinuteOffer, time: string) => void;
}) {
  const t = useT(TEXT);
  const live = offers.filter((o) => o.times.length > 0);
  if (!live.length) return null;
  return (
    <V cls="space-y-4 rounded-3xl border border-amber-400/30 bg-amber-400/[0.06] p-5">
      <V>
        <T cls="text-xs font-bold uppercase tracking-wider text-amber-300">{t.title}</T>
        <T cls="mt-1 text-xs text-gray-400">{t.pick}</T>
      </V>
      {live.map((o) => (
        <V key={o.id} cls="space-y-2.5">
          <V cls="flex-row items-center justify-between gap-2">
            <T cls="flex-1 text-base font-bold text-white" numberOfLines={1}>{o.service_name}</T>
            {o.discount_pct ? (
              <V cls="rounded-full bg-amber-400 px-2.5 py-1"><T cls="text-xs font-black text-gray-950">-{o.discount_pct}%</T></V>
            ) : null}
          </V>
          {o.price == null ? (
            <T cls="text-xs text-gray-400">{t.onRequest}</T>
          ) : o.new_price != null && o.new_price !== o.price ? (
            <T cls="text-sm text-gray-400"><T cls="text-gray-500 line-through">{o.price} KM</T>  <T cls="font-bold text-white">{o.new_price} KM</T></T>
          ) : (
            <T cls="text-sm font-bold text-white">{o.price} KM</T>
          )}
          <V cls="flex-row flex-wrap" style={{ gap: 8 }}>
            {o.times.map((tm) => {
              const on = picked?.serviceId === o.service_id && picked.time === tm;
              return (
                <P key={tm} onPress={() => onPick(o, tm)} cls={`items-center rounded-xl border py-2 ${on ? 'border-amber-300 bg-amber-400' : 'border-amber-400/30 bg-[#030712]'}`} style={{ width: '23%' }}>
                  <T cls={`text-xs font-bold ${on ? 'text-gray-950' : 'text-amber-200'}`}>{tm}</T>
                </P>
              );
            })}
          </V>
        </V>
      ))}
    </V>
  );
}
