import React from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { P, T, V, useC } from '../ui';
import { AppHeader } from '../chrome';
import { useLang } from '../lang';

// Prepisano iz components/LegalPage.tsx i components/LegalBody.tsx.
export type LegalSection = { title: string; body: React.ReactNode };

export default function LegalPage({ title, updated, intro, sections, englishTitle, englishSections }: {
  title: string; updated: string; intro: React.ReactNode; sections: LegalSection[]; englishTitle: string; englishSections: LegalSection[];
}) {
  const col = useC();
  const { lang } = useLang();
  const en = lang === 'en';
  const bosnian = (
    <V>
      <T display cls="text-4xl font-bold tracking-tight text-white">{title}</T>
      <T cls="mt-3 text-sm text-slate-500">Posljednja izmjena: {updated}</T>
      <V cls="mt-6 text-[15px] leading-7 text-slate-300">{intro}</V>
      <V cls="mt-10 space-y-8">
        {sections.map((s) => (
          <V key={s.title}>
            <T display cls="text-xl font-bold text-white">{s.title}</T>
            <V cls="mt-2 space-y-3 text-[15px] leading-7 text-slate-300">{s.body}</V>
          </V>
        ))}
      </V>
    </V>
  );
  const english = (
    <V cls={en ? '' : 'mt-16 border-t border-white/10 pt-10'}>
      <T display cls={en ? 'text-3xl font-bold text-white' : 'text-2xl font-bold text-white'}>{englishTitle}</T>
      <V cls="mt-6 space-y-6">
        {englishSections.map((s) => (
          <V key={s.title}>
            <T cls="text-lg font-semibold text-white">{s.title}</T>
            <V cls="mt-1.5 space-y-2 text-sm leading-6 text-slate-400">{s.body}</V>
          </V>
        ))}
      </V>
    </V>
  );
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 32, paddingBottom: 60 }}>
        {en ? (
          <>
            <V cls="mt-2">{english}</V>
            <V cls="mt-16 border-t border-white/10 pt-10">
              <T cls="mb-6 text-xs font-semibold uppercase tracking-wider text-slate-500">Original (Bosnian). In case of any difference, this version applies.</T>
              {bosnian}
            </V>
          </>
        ) : (
          <>
            {bosnian}
            {english}
          </>
        )}
        <V cls="mt-16 flex flex-row flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6">
          <P onPress={() => router.replace('/uslovi')}><T cls="text-sm text-slate-400">{en ? 'Terms of use' : 'Uslovi korištenja'}</T></P>
          <P onPress={() => router.replace('/privatnost')}><T cls="text-sm text-slate-400">{en ? 'Privacy policy' : 'Politika privatnosti'}</T></P>
          <P onPress={() => router.replace('/povrat-novca')}><T cls="text-sm text-slate-400">{en ? 'Refunds and cancellation' : 'Povrat novca i otkazivanje'}</T></P>
        </V>
      </ScrollView>
    </View>
  );
}
