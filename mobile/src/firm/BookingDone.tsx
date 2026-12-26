import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Linking, Modal, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Image from '../CImage';
import Icon from '../Icon';
import { addToCalendar, hasCalendar } from '../deviceCalendar';
import { Rise } from '../motion';
import { useT } from '../lang';
import { statusText } from '../shared/bookingText';
import { CHECK_OUT_TIME } from '../shared/stay';
import { LG, P, T, V, useC } from '../ui';

// Uspješno zakazano (nacrt 4, 26.12.2026): cijeli ekran, kvačica se iscrta, pa podaci o terminu, kalendar i mapa.
export type Done = { service: string; price: string; date: string; checkOut?: string; minutes?: number; status: string };

const TEXT = {
  bs: { calendar: 'U kalendar', map: 'Mapa', done: 'Gotovo', calError: 'Kalendar se nije otvorio. Pokušajte ponovo.' },
  en: { calendar: 'Add to calendar', map: 'Map', done: 'Done', calError: 'The calendar did not open. Please try again.' },
};
const balkan = (d: string) => { const [y, m, dd] = d.split('-'); return `${dd}.${m}.${y}.`; };
const Line = Animated.createAnimatedComponent(Path);
const LENGTH = 24;

function Tick({ sure }: { sure: boolean }) {
  const pop = useRef(new Animated.Value(0)).current;
  const draw = useRef(new Animated.Value(LENGTH)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
    // Crtanje linije telefon ne može voditi sam (nije pomjeranje ni providnost), pa ide bez native drivera.
    Animated.timing(draw, { toValue: 0, delay: 220, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pop, draw]);
  const color = sure ? '16,185,129' : '245,158,11';
  return (
    <Animated.View style={{ alignSelf: 'center', transform: [{ scale: pop }] }}>
      <View style={{ width: 164, height: 164, borderRadius: 82, alignItems: 'center', justifyContent: 'center', backgroundColor: `rgba(${color},0.08)` }}>
        <View style={{ width: 132, height: 132, borderRadius: 66, alignItems: 'center', justifyContent: 'center', backgroundColor: `rgba(${color},0.16)` }}>
          <View style={{ width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: `rgb(${color})` }}>
            {sure ? (
              <Svg width={56} height={56} viewBox="0 0 24 24" fill="none">
                <Line d="M5 12.5l4.5 4.5L19 7.5" stroke="#fffffe" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[LENGTH, LENGTH]} strokeDashoffset={draw} />
              </Svg>
            ) : <Icon name="clock" size={50} color="#fffffe" />}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

export default function BookingDone({ done, onClose, name, logo, place, mapUrl, stay, t, lang }: { done: Done | null; onClose: () => void; name: string; logo: string; place: string; mapUrl: string; stay: boolean; t: any; lang: 'bs' | 'en' }) {
  const x = useT(TEXT);
  const col = useC();
  const insets = useSafeAreaInsets();
  const last = useRef(done);
  if (done) last.current = done; // dok ekran blijedi, podaci ostaju
  const d = last.current;
  const sure = !!d && /^potvr/i.test(d.status);
  const when = d ? (d.checkOut ? `${balkan(d.date.split('T')[0])} – ${balkan(d.checkOut)}` : `${balkan(d.date.split('T')[0])} ${t.at} ${d.date.split('T')[1]?.slice(0, 5)}`) : '';
  return (
    <Modal visible={done !== null} transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: col('#030712') }}>
        <LG colors={[sure ? 'rgba(16,185,129,0.22)' : 'rgba(245,158,11,0.18)', 'rgba(16,185,129,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 420 }} />
        {d ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
            <Tick sure={sure} />
            <Rise delay={200}>
              <T display cls="mt-6 text-center text-[27px] font-extrabold text-white">{sure ? (stay ? t.confirmedTitleStay : t.confirmedTitle) : (stay ? t.requestTitleStay : t.requestTitle)}</T>
              <T cls="mt-2 text-center text-sm leading-relaxed text-gray-300">{(sure ? t.confirmedText(name) : t.requestText(name)).join('')}</T>
              <V cls="mt-7 rounded-3xl border border-white/10 bg-[#0b0f19] p-5">
                <V cls="flex flex-row items-center gap-3">
                  {logo ? <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 50, height: 50, borderRadius: 15 }} /> : null}
                  <V cls="min-w-0 flex-1">
                    <T cls="text-base font-bold text-white" numberOfLines={1}>{name}</T>
                    <T cls="mt-0.5 text-[13px] text-gray-400">{[d.service, d.price].filter(Boolean).join(' · ')}</T>
                  </V>
                </V>
                <V cls="my-4 h-px bg-white/10" />
                <T display cls="text-xl font-extrabold text-white">{when}</T>
                {place ? <T cls="mt-1 text-[13px] text-gray-400">{place}</T> : null}
                <T cls={`mt-2 text-xs font-bold ${sure ? 'text-emerald-400' : 'text-amber-400'}`}>{statusText(d.status, lang)}</T>
              </V>
              {(sure && hasCalendar) || mapUrl ? (
                <V cls="mt-3 flex flex-row gap-2">
                  {sure && hasCalendar ? (
                    <P onPress={() => { void addToCalendar({ title: `${d.service} · ${name}`, start: d.date, end: d.checkOut ? `${d.checkOut}T${CHECK_OUT_TIME}` : undefined, minutes: d.minutes, place, error: x.calError }); }} cls="h-[52px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-white/10">
                      <Icon name="calendar" size={18} color="#ffffff" /><T cls="text-sm font-bold text-white">{x.calendar}</T>
                    </P>
                  ) : null}
                  {mapUrl ? (
                    <P onPress={() => { Linking.openURL(mapUrl).catch(() => {}); }} cls="h-[52px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-white/10">
                      <Icon name="mapPin" size={18} color="#ffffff" /><T cls="text-sm font-bold text-white">{x.map}</T>
                    </P>
                  ) : null}
                </V>
              ) : null}
              <P onPress={onClose} cls="mt-3 h-[54px] items-center justify-center overflow-hidden rounded-2xl bg-blue-600"><T cls="text-base font-bold text-white">{x.done}</T></P>
            </Rise>
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}
