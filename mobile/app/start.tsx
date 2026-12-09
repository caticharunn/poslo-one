import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image as RNImage, PanResponder, View, useWindowDimensions } from 'react-native';
import Image from '../src/CImage';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { LG, P, T, V, useC } from '../src/ui';
import { useT } from '../src/lang';
import { useMode } from '../src/mode';
import { supabase } from '../src/supabase';
import { googleSignIn } from '../src/google';
import { AppleButton, appleSignIn } from '../src/apple';
import { NOTIFY_LATER_KEY, requestPush, wantsNotify } from '../src/push';

// Početni ekran aplikacije: prepisano iz app/app/page.tsx.
// Prijavljen korisnik ide na Početnu; neprijavljen prvi put vidi uvod (3 slajda), a poslije uvijek samo prijavu.
// Prije prijave (ili odmah, ako je već prijavljen) jednom pita za obavijesti, kao korak "notify" na webu.
export const INTRO_KEY = 'poslo_intro_v1';
const SPLASH = require('../assets/splash-icon.png');
import { GUEST_KEY } from '../src/keys';

const TEXT = {
  bs: {
    skip: 'Preskoči', next: 'Dalje', start: 'Počni',
    slides: [
      { t1: 'Pronađi firmu', t2: 'u svom gradu', s: 'Frizeri, praonice, apartmani, gradnja i još mnogo toga, sve na jednom mjestu.' },
      { t1: 'Izaberi slobodan', t2: 'termin', s: 'Vidiš samo slobodna vremena, bez poziva i dopisivanja.' },
      { t1: 'Potvrda odmah,', t2: 'podsjetnik dan prije', s: 'Ne moraš ništa pamtiti, javljamo ti na vrijeme.' },
    ],
    cats: ['Frizeri', 'Praonice', 'Apartmani', 'Zdravlje', 'Solari', 'Gradnja'],
    search: 'Frizer u Mostaru…', confirmed: 'Termin je potvrđen', confirmedSub: 'Sutra u 10:30 · dobit ćeš podsjetnik',
    reminder: 'Podsjetnik', reminderSub: 'Tvoj termin je sutra u 10:30',
    welcome: 'Dobro došao', welcomeSub: 'Prijavi se da zakažeš prvi termin.',
    appleError: 'Prijava s Appleom nije uspjela. Pokušaj ponovo.', guest: 'Nastavi bez prijave',
    google: 'Nastavi s Googleom', email: 'Prijavi se e-mailom', owner: 'Imaš firmu?', register: 'Registruj je besplatno',
    googleError: 'Prijava s Googleom nije uspjela. Pokušaj ponovo.',
    notifyTitle: 'Uključi obavijesti',
    notifySub: 'Javit ćemo ti kad je termin potvrđen i podsjetiti te dan prije. Ako imaš firmu, odmah saznaš za svaku novu rezervaciju.',
    notifyAllow: 'Dozvoli obavijesti',
    notifyLater: 'Ne sada',
  },
  en: {
    skip: 'Skip', next: 'Next', start: 'Get started',
    slides: [
      { t1: 'Find a business', t2: 'in your city', s: 'Hairdressers, car washes, apartments, construction and more, all in one place.' },
      { t1: 'Pick a free', t2: 'time slot', s: 'You only see free times, no calls or messages.' },
      { t1: 'Instant confirmation,', t2: 'reminder a day before', s: 'Nothing to remember, we let you know in time.' },
    ],
    cats: ['Hair', 'Car wash', 'Apartments', 'Health', 'Solar', 'Building'],
    search: 'Hairdresser in Mostar…', confirmed: 'Booking confirmed', confirmedSub: 'Tomorrow at 10:30 · reminder on the way',
    reminder: 'Reminder', reminderSub: 'Your booking is tomorrow at 10:30',
    welcome: 'Welcome', welcomeSub: 'Sign in to book your first appointment.',
    appleError: 'Apple sign-in failed. Please try again.', guest: 'Continue without signing in',
    google: 'Continue with Google', email: 'Sign in with email', owner: 'Own a business?', register: 'Register it for free',
    googleError: 'Google sign-in failed. Please try again.',
    notifyTitle: 'Turn on notifications',
    notifySub: 'We let you know when a booking is confirmed and remind you a day before. Business owners hear about every new booking right away.',
    notifyAllow: 'Allow notifications',
    notifyLater: 'Not now',
  },
};
const CAT_COLORS = ['#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#06b6d4', '#f97316'];
const LOGO = require('../assets/logo.png');
const LOGO_LIGHT = require('../assets/logo-light.png');

function GoogleMark() {
  return (
    <Svg viewBox="0 0 48 48" width={24} height={24}>
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.4 44 33 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

export default function AppStart() {
  const col = useC();
  const t = useT(TEXT);
  const { resolved } = useMode();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [stage, setStage] = useState<'logo' | 'intro' | 'notify' | 'login'>('logo');
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const x = useRef(new Animated.Value(0)).current;
  const win = useWindowDimensions();
  // Prelaz sa ekrana za pokretanje (ista tamna boja) na prvi ekran: sadržaj se mekano pojavi, bez bljeska.
  const shown = useRef(new Animated.Value(0)).current;
  const [splashGone, setSplashGone] = useState(false);
  useEffect(() => {
    if (stage !== 'logo') Animated.timing(shown, { toValue: 1, duration: 420, delay: 80, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start(() => setSplashGone(true));
  }, [stage === 'logo']); // eslint-disable-line react-hooks/exhaustive-deps
  const slideRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let signedIn = false;
      try { signedIn = Boolean((await supabase.auth.getSession()).data.session); } catch {}
      const askNotify = await wantsNotify();
      if (cancelled) return;
      if (signedIn) {
        if (askNotify) { afterNotify.current = '/'; setStage('notify'); } else router.replace('/');
        return;
      }
      const seen = (await AsyncStorage.getItem(INTRO_KEY).catch(() => null)) === '1';
      if (!cancelled) setStage(seen ? (askNotify ? 'notify' : 'login') : 'intro');
    })();
    // Kad se prijava završi (e-mailom ili Googleom), ide se na Početnu.
    const { data: sub } = supabase.auth.onAuthStateChange((e, session) => { if (session && e === 'SIGNED_IN') router.replace('/'); });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);

  const goTo = (i: number) => {
    slideRef.current = i;
    setSlide(i);
    Animated.timing(x, { toValue: -i * width, duration: 500, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  };
  const afterNotify = useRef<string | null>(null);
  const finishIntro = async () => {
    AsyncStorage.setItem(INTRO_KEY, '1').catch(() => {});
    setStage((await wantsNotify()) ? 'notify' : 'login');
  };
  const doneNotify = async (allow: boolean) => {
    if (allow) await requestPush();
    // Pamti odgovor da se ekran ne pokazuje ponovo; uključiti se može kasnije u postavkama telefona.
    else await AsyncStorage.setItem(NOTIFY_LATER_KEY, '1').catch(() => {});
    if (afterNotify.current) router.replace(afterNotify.current as any);
    else setStage('login');
  };
  const nextSlide = () => (slideRef.current < 2 ? goTo(slideRef.current + 1) : finishIntro());
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (g.dx < -50) nextSlide();
      else if (g.dx > 50 && slideRef.current > 0) goTo(slideRef.current - 1);
    },
  })).current;

  const google = async () => {
    setBusy(true); setError('');
    try { await googleSignIn(); } catch { setError(t.googleError); } finally { setBusy(false); }
  };
  const apple = async () => {
    setBusy(true); setError('');
    try { await appleSignIn(); } catch { setError(t.appleError); } finally { setBusy(false); }
  };
  // Bez prijave: pregled firmi i zakazivanje rade i bez naloga (Apple to traži), pa start više ne iskače.
  const guest = () => {
    AsyncStorage.setItem(GUEST_KEY, '1').catch(() => {});
    router.replace('/');
  };

  const illustrations = [
    <V key="a" cls="w-full" style={{ maxWidth: 300 }}>
      <V cls="mb-4 flex h-14 flex-row items-center gap-3 rounded-full border border-blue-400/30 bg-[#0f172a] px-5">
        <Svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke={col('#93c5fd')} strokeWidth={2.2} strokeLinecap="round"><Circle cx="11" cy="11" r="7" /><Path d="M20 20l-3.5-3.5" /></Svg>
        <T cls="text-[15px] text-slate-500">{t.search}</T>
      </V>
      <V cls="flex flex-row flex-wrap justify-between gap-y-3">
        {t.cats.map((c, i) => (
          <V key={c} cls="items-center gap-2 rounded-2xl border border-white/[0.07] bg-[#0f172a] py-4" style={{ width: '31%' }}>
            <View style={{ height: 36, width: 36, borderRadius: 12, backgroundColor: CAT_COLORS[i] }} />
            <T cls="text-[12px] font-semibold text-slate-200">{c}</T>
          </V>
        ))}
      </V>
    </V>,
    <V key="b" cls="h-[230px] w-[230px] rounded-[32px] border-2 border-blue-400/30 bg-[#0f172a]">
      <V cls="h-14 rounded-t-[30px] bg-blue-600" />
      <V cls="absolute -top-4 left-12 h-11 w-3.5 rounded-full bg-slate-200" />
      <V cls="absolute -top-4 right-12 h-11 w-3.5 rounded-full bg-slate-200" />
      <V cls="flex flex-row flex-wrap justify-between gap-y-3 p-5">
        {Array.from({ length: 12 }).map((_, i) => <V key={i} cls={`h-8 rounded-lg ${i === 6 ? 'bg-blue-400' : 'bg-slate-800'}`} style={{ width: '21%' }} />)}
      </V>
    </V>,
    <V key="c" cls="w-full gap-3" style={{ maxWidth: 320 }}>
      <V cls="flex flex-row items-center gap-3 rounded-3xl border border-white/10 bg-[#111827] p-4">
        <V cls="h-11 w-11 items-center justify-center rounded-xl bg-emerald-500">
          <Svg viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="#ffffff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><Path d="M5 12l5 5 9-10" /></Svg>
        </V>
        <V cls="flex-1"><T cls="text-[15px] font-bold text-white">{t.confirmed}</T><T cls="text-[12px] text-slate-400">{t.confirmedSub}</T></V>
      </V>
      <V cls="ml-6 flex flex-row items-center gap-3 rounded-3xl border border-white/[0.07] bg-[#111827]/90 p-4">
        <V cls="h-10 w-10 items-center justify-center rounded-xl bg-amber-500">
          <Svg viewBox="0 0 24 24" width={20} height={20} fill="#ffffff"><Path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zm0 18a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 21z" /></Svg>
        </V>
        <V cls="flex-1"><T cls="text-[14px] font-bold text-white">{t.reminder}</T><T cls="text-[12px] text-slate-400">{t.reminderSub}</T></V>
      </V>
    </V>,
  ];
  const logo = resolved === 'light' ? LOGO_LIGHT : LOGO;

  return (
    <Animated.View style={{ flex: 1, backgroundColor: col('#030712'), overflow: 'hidden' }}>
      <Animated.View style={{ flex: 1, opacity: shown }}>
      {stage !== 'logo' ? <Glow w={win.width} h={win.height} /> : null}

      {stage === 'intro' ? (
        <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: 24 + insets.bottom }}>
          <V cls="h-14 flex-row items-center justify-end px-5">
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, alignItems: 'center' }}>
              <Image source={logo} style={{ width: 52, height: 52 }} />
            </View>
            <P onPress={finishIntro}><T cls="text-[15px] font-semibold text-slate-400">{t.skip}</T></P>
          </V>
          <View style={{ flex: 1, overflow: 'hidden' }} {...pan.panHandlers}>
            <Animated.View style={{ flex: 1, flexDirection: 'row', width: width * 3, transform: [{ translateX: x }] }}>
              {t.slides.map((s, i) => (
                <V key={i} cls="items-center px-7" style={{ width }} accessibilityElementsHidden={i !== slide}>
                  <V cls="flex-1 items-center justify-center self-stretch">{illustrations[i]}</V>
                  <T cls="text-center text-[30px] font-black leading-tight tracking-tight">{s.t1}{'\n'}<T cls="text-blue-400">{s.t2}</T></T>
                  <T cls="mt-3 text-center text-[15px] leading-relaxed text-slate-400" style={{ maxWidth: 300 }}>{s.s}</T>
                </V>
              ))}
            </Animated.View>
          </View>
          <V cls="mt-7 flex-row justify-center gap-2">
            {[0, 1, 2].map((i) => <V key={i} cls={`h-1.5 rounded-full ${i === slide ? 'w-8 bg-blue-500' : 'w-3 bg-slate-700'}`} />)}
          </V>
          <V cls="px-6 pt-8">
            <P onPress={nextSlide} cls="h-14 w-full items-center justify-center rounded-2xl bg-blue-600"><T cls="text-[16px] font-bold text-white">{slide < 2 ? t.next : t.start}</T></P>
          </V>
        </View>
      ) : null}

      {stage === 'notify' ? (
        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: insets.top, paddingBottom: 32 + insets.bottom }}>
          <V cls="flex-1 items-center justify-center">
            <V cls="mb-8 h-28 w-28 items-center justify-center rounded-[32px] border border-blue-500/30 bg-blue-600/15">
              <Svg viewBox="0 0 24 24" width={56} height={56} fill="none" stroke={col('#60a5fa')} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </Svg>
              <View style={{ position: 'absolute', right: -4, top: -4, height: 20, width: 20, borderRadius: 10, backgroundColor: '#ef4444', borderWidth: 4, borderColor: col('#030712') }} />
            </V>
            <T cls="text-center text-[30px] font-black leading-tight tracking-tight">{t.notifyTitle}</T>
            <T cls="mt-3 text-center text-[15px] leading-relaxed text-slate-400" style={{ maxWidth: 320 }}>{t.notifySub}</T>
          </V>
          <V cls="w-full gap-3">
            <P onPress={() => doneNotify(true)} cls="h-14 w-full items-center justify-center rounded-2xl bg-blue-600"><T cls="text-[16px] font-bold text-white">{t.notifyAllow}</T></P>
            <P onPress={() => doneNotify(false)} cls="h-12 w-full items-center justify-center"><T cls="text-[15px] font-semibold text-slate-400">{t.notifyLater}</T></P>
          </V>
        </View>
      ) : null}

      {stage === 'login' ? (
        <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: insets.top, paddingBottom: 32 + insets.bottom }}>
          <V cls="flex-1 items-center justify-center pb-6">
            <Image source={logo} style={{ width: 132, height: 132, marginBottom: 32 }} />
            <T cls="text-[34px] font-black tracking-tight">{t.welcome}</T>
            <T cls="mt-2 text-center text-[15px] text-slate-400">{t.welcomeSub}</T>
          </V>
          <V cls="w-full gap-3 self-center" style={{ maxWidth: 384 }}>
            {error ? <T cls="text-center text-sm text-red-400">{error}</T> : null}
            <P onPress={google} disabled={busy} cls={`flex h-14 w-full flex-row items-center justify-center gap-3 rounded-2xl bg-white ${busy ? 'opacity-60' : ''}`}>
              <GoogleMark /><T cls="text-[16px] font-bold text-[#0b1020]">{t.google}</T>
            </P>
            <AppleButton onPress={apple} light={resolved === 'light'} />
            <P onPress={() => router.push('/prijava')} cls="h-14 w-full items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06]">
              <T cls="text-[16px] font-bold">{t.email}</T>
            </P>
            <T cls="pt-3 text-center text-[13px] text-slate-400">{t.owner} <T cls="font-semibold text-blue-300" onPress={() => router.push('/registracija')}>{t.register}</T></T>
            <P onPress={guest} cls="h-11 w-full items-center justify-center"><T cls="text-[14px] font-semibold text-slate-400">{t.guest}</T></P>
          </V>
        </View>
      ) : null}
      </Animated.View>
      {/* Ista slika kao ekran za pokretanje (tamna pozadina, ikona 160 px na sredini): nestaje mekano dok se sadržaj pojavljuje. */}
      {!splashGone ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#030712', alignItems: 'center', justifyContent: 'center', opacity: shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
          <Animated.View style={{ transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
            <RNImage source={SPLASH} style={{ width: 160, height: 160 }} resizeMode="contain" fadeDuration={0} />
          </Animated.View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

// Sjaj u pozadini prepisan sa weba: dva kružna prelaza (radial-gradient circle at 12% 22% i 95% 58%, do 45%).
function Glow({ w, h }: { w: number; h: number }) {
  const r = (cx: number, cy: number) => 0.45 * Math.hypot(Math.max(cx, 1 - cx) * w, Math.max(cy, 1 - cy) * h);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id="g1" cx={0.12 * w} cy={0.22 * h} r={r(0.12, 0.22)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#2563eb" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#2563eb" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="g2" cx={0.95 * w} cy={0.58 * h} r={r(0.95, 0.58)} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#7c3aed" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#7c3aed" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#g1)" />
        <Rect x={0} y={0} width={w} height={h} fill="url(#g2)" />
      </Svg>
    </View>
  );
}
