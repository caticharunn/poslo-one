import React, { useEffect, useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Icon from '../../src/Icon';
import { P, T, V } from '../../src/ui';
import { cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { useAccent } from '../../src/panel/theme';
import { SITE } from '../../src/theme';
import { categoryOf } from '../../src/shared/catalog';
import { panelModeOf } from '../../src/shared/panelMode';
import { useBarSpace } from '../../src/BottomBar';
import { useTopSpace } from '../../src/lift';

// Preporuči i zaradi: prepisano iz app/dashboard/preporuke/page.tsx.
const MSG = {
  termini: 'Ja koristim POSLO ONE za online zakazivanje. Klijenti sami zakažu termin, a ja dobijem obavijest.',
  smjestaj: 'Ja koristim POSLO ONE za rezervacije smještaja. Gosti sami rezervišu slobodne datume, a ja dobijem obavijest.',
  poslovi: 'Ja koristim POSLO ONE za upite klijenata. Upiti, ponude i naplata su mi na jednom mjestu.',
};
const PANEL = 'min-w-0 rounded-[14px] border border-white/[0.06] bg-gray-900 p-4';

export default function ReferralsPage() {
  const barSpace = useBarSpace();
  const topSpace = useTopSpace();
  const A = useAccent();
  const { business } = useBusiness();
  const [stats, setStats] = useState<{ total: number; active: number } | null>(() => {
    const c = cachedJson<{ total?: number; active?: number }>('/api/dashboard/referrals');
    return c ? { total: Number(c.total) || 0, active: Number(c.active) || 0 } : null;
  });
  const [copied, setCopied] = useState<'link' | 'msg' | ''>('');
  useEffect(() => {
    (async () => {
      const res = await dashFetch('/api/dashboard/referrals');
      if (res.ok) { const json = await res.json(); setStats({ total: Number(json.total) || 0, active: Number(json.active) || 0 }); }
    })().catch(() => undefined);
  }, []);
  const link = business.slug ? `${SITE}/registracija?ref=${business.slug}` : '';
  const message = `${MSG[panelModeOf(categoryOf(business.category), business.jobs_enabled)]} Prvih 30 dana je besplatno. Registruj firmu preko mog linka: ${link}`;
  const copy = async (text: string, what: 'link' | 'msg') => {
    try { await Clipboard.setStringAsync(text); setCopied(what); setTimeout(() => setCopied(''), 2000); } catch { /* nedostupno */ }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingTop: topSpace + 14, paddingBottom: barSpace + 24, gap: 20 }}>
      <V>
        <T display cls="text-3xl font-bold tracking-tight text-white">Preporuči i zaradi</T>
        <T cls="mt-1 text-sm text-slate-400">Za svaku firmu koja se registruje preko vašeg linka i počne koristiti POSLO ONE, dobijate mjesec korištenja besplatno.</T>
      </V>
      <V cls={`${PANEL} gap-4`}>
        {[{ label: 'Registrovano preko vas', value: stats ? stats.total : '–' }, { label: 'Aktivne firme', value: stats ? stats.active : '–' }, { label: 'Besplatnih mjeseci', value: stats ? stats.active : '–' }].map((item) => (
          <V key={item.label} cls="rounded-[10px] bg-white/[0.03] p-4">
            <T cls="text-xs text-slate-400">{item.label}</T>
            <T display cls="mt-1 text-3xl font-bold text-white">{item.value}</T>
          </V>
        ))}
      </V>
      <V cls={`${PANEL} gap-4`}>
        <V cls="flex flex-row items-center gap-2.5">
          <V cls="h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10"><Icon name="link" size={16} color={A.b400} /></V>
          <T display cls="text-[15px] font-semibold tracking-tight text-white">Vaš link za preporuku</T>
        </V>
        <V cls="gap-2">
          <V cls="rounded-[8px] bg-white/[0.05] px-3 py-2.5"><T cls="text-sm text-slate-200" numberOfLines={1}>{link || 'Link se učitava...'}</T></V>
          <P disabled={!link} onPress={() => copy(link, 'link')} cls={`min-h-11 flex-row items-center justify-center gap-2 rounded-[8px] bg-blue-500 px-4 ${link ? '' : 'opacity-50'}`}>
            <Icon name="copy" size={16} color="#fff" /><T cls="text-sm font-semibold text-white">{copied === 'link' ? 'Kopirano' : 'Kopiraj link'}</T>
          </P>
        </V>
        <V cls="rounded-[10px] bg-white/[0.03] p-4">
          <T cls="text-xs font-medium text-slate-300">Gotova poruka za WhatsApp ili Viber</T>
          <T cls="mt-2 text-sm leading-relaxed text-slate-300">{message}</T>
          <V cls="mt-3 flex flex-row flex-wrap gap-2">
            <P disabled={!link} onPress={() => copy(message, 'msg')} cls="min-h-10 flex-row items-center gap-2 rounded-lg border border-white/10 px-3">
              <Icon name="copy" size={14} color={A.b400} /><T cls="text-xs font-semibold text-slate-200">{copied === 'msg' ? 'Kopirano' : 'Kopiraj poruku'}</T>
            </P>
            {link ? (
              <P onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`)} cls="min-h-10 flex-row items-center gap-2 rounded-lg border border-white/10 px-3">
                <Icon name="message" size={14} color="#34d399" /><T cls="text-xs font-semibold text-slate-200">Pošalji na WhatsApp</T>
              </P>
            ) : null}
          </V>
        </V>
        <T cls="text-[11px] text-slate-500">Besplatni mjesec se dodaje kad preporučena firma bude odobrena i aktivna. Za pitanja nam pišite na info@poslo.one.</T>
      </V>
    </ScrollView>
  );
}
