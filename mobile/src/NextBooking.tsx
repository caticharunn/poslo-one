import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Image from './CImage';
import Icon, { type IconName } from './Icon';
import { cachedBusiness, getBusiness, logoOf, readyBusiness, type BusinessProfile, type MyReservation } from './api';
import { addToCalendar, hasCalendar } from './deviceCalendar';
import { useLang, useT } from './lang';
import { Rise } from './motion';
import { P, T } from './ui';
import { statusText } from './shared/bookingText';
import { wallNow } from './shared/people';
import { statusKind } from './shared/reservationFlow';
import { daysBetween, inDays, placeOf } from './when';

// Sljedeći termin (nacrt 3, 26.12.2026): za koliko je, gdje je i šta može na jedan dodir.
// Plava kartica je ista u obje teme, zato su boje teksta zadane direktno.
const TEXT = {
  bs: { next: 'Sljedeći', running: 'U toku', map: 'Mapa', call: 'Pozovi', calendar: 'U kalendar', cancel: 'Otkaži termin', again: 'Zakaži ponovo', calError: 'Kalendar se nije otvorio. Pokušajte ponovo.' },
  en: { next: 'Next', running: 'In progress', map: 'Map', call: 'Call', calendar: 'Calendar', cancel: 'Cancel booking', again: 'Book again', calError: 'The calendar did not open. Please try again.' },
};
const WHITE = '#fffffe';
const SOFT = '#dbeaff';

export default function NextBooking({ b, when, running, onCancel }: { b: MyReservation; when: string; running: boolean; onCancel: () => void }) {
  const { lang } = useLang();
  const t = useT(TEXT);
  const [firm, setFirm] = useState<Pick<BusinessProfile, 'phone' | 'address' | 'city'> | null>(() => (b.business_slug ? readyBusiness(b.business_slug)?.business || null : null));
  const slug = b.business_slug;
  // Telefon i adresa su isti javni podaci kao na stranici firme: prvo zapamćeni, pa svježi.
  useEffect(() => {
    let on = true, fresh = false;
    setFirm(slug ? readyBusiness(slug)?.business || null : null);
    if (!slug) return;
    cachedBusiness(slug).then((c) => { if (on && !fresh && c) setFirm(c.business); }).catch(() => {});
    getBusiness(slug).then((d) => { fresh = true; if (on) setFirm(d.business); }).catch(() => {});
    return () => { on = false; };
  }, [slug]);

  const logo = logoOf(b.business_logo, slug);
  const place = placeOf(firm?.address, firm?.city);
  const phone = String(firm?.phone || '').replace(/[^\d+]/g, '');
  const open = (url: string) => { Linking.openURL(url).catch(() => {}); };
  const buttons: { icon: IconName; label: string; go: () => void }[] = [
    ...(place ? [{ icon: 'mapPin' as const, label: t.map, go: () => open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.business_name}, ${place}`)}`) }] : []),
    ...(phone ? [{ icon: 'phone' as const, label: t.call, go: () => open(`tel:${phone}`) }] : []),
    ...(hasCalendar && !running && statusKind(b.status) === 'confirmed' ? [{ icon: 'calendar' as const, label: t.calendar, go: () => { void addToCalendar({ title: `${b.service_name} · ${b.business_name}`, start: b.reservation_date, minutes: b.duration_minutes, place, error: t.calError }); } }] : []),
  ];
  return (
    <Rise>
      <LinearGradient colors={['#1d4ed8', '#4338ca']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 26, padding: 18, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ borderRadius: 12, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.18)' }}>
            <T cls="text-xs font-bold" style={{ color: WHITE }}>{running ? t.running : `${t.next} · ${inDays(daysBetween(wallNow().date, b.reservation_date), lang).toLowerCase()}`}</T>
          </View>
          {b.status && !running ? <T cls="text-xs font-semibold" style={{ color: SOFT }}>{statusText(b.status, lang)}</T> : null}
        </View>
        <P disabled={!slug} onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug } })} pressedCls="opacity-80" cls="mt-4 flex-row items-center gap-3">
          <View style={{ width: 52, height: 52, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}>
            {logo ? <Image source={{ uri: logo }} style={{ width: 52, height: 52 }} resizeMode="cover" /> : <Icon name="building" size={24} color={WHITE} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T cls="text-[13px] font-semibold" style={{ color: SOFT }} numberOfLines={1}>{b.business_name}</T>
            <T cls="mt-0.5 text-lg font-extrabold" style={{ color: WHITE }} numberOfLines={2}>{b.service_name}</T>
          </View>
        </P>
        <T display cls="mt-4 text-[22px] font-extrabold" style={{ color: WHITE }}>{when}</T>
        {buttons.length ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
            {buttons.map((x) => (
              <P key={x.icon} onPress={x.go} accessibilityRole="button" cls="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-[15px] px-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}>
                <Icon name={x.icon} size={16} color={WHITE} />
                <T cls="shrink text-[13px] font-bold" style={{ color: WHITE }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{x.label}</T>
              </P>
            ))}
          </View>
        ) : null}
        {running ? (
          slug ? <P onPress={() => router.push({ pathname: '/firma/[slug]', params: { slug } })} cls="mt-2 min-h-10 items-center justify-center"><T cls="text-[13px] font-semibold" style={{ color: SOFT }}>{t.again}</T></P> : null
        ) : (
          <P onPress={onCancel} accessibilityRole="button" cls="mt-2 min-h-10 items-center justify-center"><T cls="text-[13px] font-semibold" style={{ color: SOFT }}>{t.cancel}</T></P>
        )}
      </LinearGradient>
    </Rise>
  );
}
