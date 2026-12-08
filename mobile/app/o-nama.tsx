import React, { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import Image from '../src/CImage';
import Svg, { Path } from 'react-native-svg';
import { AppHeader } from '../src/chrome';
import { P, T, V, useC } from '../src/ui';
import { useT } from '../src/lang';

// O nama: prepisano iz components/FounderSection.tsx.
const TEXT = {
  bs: {
    badge: 'Upoznaj osnivača', h2a: 'Iza POSLO ONE-a stoji', h2b: 'jasna vizija.', role: 'Osnivač i kreator POSLO ONE platforme',
    p1: 'Zdravo, ja sam Harun, osnivač i kreator platforme POSLO ONE. Pokrenuo sam ovaj projekat s ciljem da biznisima olakšam poslovanje kroz praktična digitalna rješenja koja im pomažu da unaprijede svoje poslovanje i budu prisutniji na internetu.',
    p2: 'POSLO ONE razvijam s vizijom da na jednom mjestu objedini korisne alate za poslovanje, od web stranica i online rezervacija do digitalnog marketinga i automatizacije. Moj cilj je graditi platformu koja će se kontinuirano razvijati i prilagođavati stvarnim potrebama biznisa.',
    quote: '„Digitalna rješenja trebaju olakšati poslovanje, a ne ga komplikovati.”',
  },
  en: {
    badge: 'Meet the founder', h2a: 'Behind POSLO ONE is a', h2b: 'clear vision.', role: 'Founder and creator of the POSLO ONE platform',
    p1: "Hi, I'm Harun, the founder and creator of POSLO ONE. I started this project to make running a business easier through practical digital tools that help businesses grow and be more present online.",
    p2: "I'm building POSLO ONE with the vision of bringing useful business tools together in one place, from websites and online booking to digital marketing and automation. My goal is a platform that keeps growing and adapting to what businesses really need.",
    quote: '“Digital tools should make business easier, not more complicated.”',
  },
};
const LINKEDIN_URL = 'https://www.linkedin.com/in/harun-%C4%87ati%C4%87-a56045397';

export default function ONama() {
  const col = useC();
  const t = useT(TEXT);
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 48 }}>
        <V cls="mb-7 items-center">
          <V cls="mb-4 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1">
            <T cls="text-xs font-bold uppercase tracking-wider text-blue-400">{t.badge}</T>
          </V>
          <T display cls="text-center text-3xl font-extrabold tracking-tight text-white">{t.h2a} <T display cls="text-indigo-400">{t.h2b}</T></T>
        </V>
        <V cls="gap-6 rounded-[28px] border border-blue-500/15 bg-[#080d1c]/80 p-5">
          <V cls="items-center">
            <View style={{ width: 150, height: 150, borderRadius: 75, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(59,130,246,0.25)', backgroundColor: '#0b1329', alignItems: 'center', justifyContent: 'center' }}>
              {failed ? <T cls="text-5xl font-extrabold text-blue-400">HĆ</T> : <Image source={require('../assets/founder.jpg')} onError={() => setFailed(true)} style={{ width: 150, height: 150 }} resizeMode="cover" />}
            </View>
          </V>
          <V>
            <T cls="text-center text-2xl font-bold tracking-wide text-white">Harun Ćatić</T>
            <T cls="mb-4 mt-1 text-center text-sm font-semibold text-blue-400">{t.role}</T>
            <V cls="space-y-4 text-sm leading-relaxed text-slate-300">
              <T>{t.p1}</T>
              <T>{t.p2}</T>
            </V>
            <V cls="mt-8 border-l-2 border-blue-500/60 pl-5">
              <T cls="text-lg font-semibold leading-snug text-white">{t.quote}</T>
            </V>
            <P onPress={() => Linking.openURL(LINKEDIN_URL)} cls="mt-8 flex flex-row items-center gap-3 self-start rounded-xl border border-blue-500/25 bg-blue-500/10 px-5 py-3">
              <Svg width={20} height={20} viewBox="0 0 24 24"><Path fill={col('#e2e8f0')} d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" /></Svg>
              <T cls="text-sm font-semibold text-slate-200">LinkedIn</T>
            </P>
          </V>
        </V>
      </ScrollView>
    </View>
  );
}
