import '../src/formFetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image as RNImage, Platform, View, useColorScheme } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import {
  BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { AuthProvider } from '../src/auth';
import { LangProvider } from '../src/lang';
import { MoreProvider } from '../src/chrome';
import { ModeProvider, THEME_BG, useMode } from '../src/mode';
import * as SystemUI from 'expo-system-ui';
import { router, usePathname, ThemeProvider, DarkTheme, DefaultTheme } from 'expo-router';
import { supabase } from '../src/supabase';
import { warmFirms } from '../src/api';
import { GUEST_KEY } from '../src/keys';
import { listenForTaps, registerPush, wantsNotify } from '../src/push';

SplashScreen.preventAutoHideAsync().catch(() => {});
// Firme spremljene na telefonu učitaju se dok stoji ekran za pokretanje (najviše pola sekunde), pa se sve otvara puno.
const firmsReady = Promise.race([warmFirms(), new Promise<void>((done) => setTimeout(done, 500))]);

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
    BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
  });
  const [firms, setFirms] = useState(false);
  useEffect(() => { firmsReady.then(() => setFirms(true)); }, []);
  const ready = (loaded || Boolean(error)) && firms;
  // Dok se fontovi učitaju, izbor teme iz aplikacije još nije poznat: prati sistem (isto kao ekran za pokretanje).
  const scheme = useColorScheme();
  // Ekran za pokretanje skida Root tek kad zna koji je prvi ekran (bez kratkog bljeska Početne prije starta).
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!ready) return <View style={{ flex: 1, backgroundColor: scheme === 'light' ? '#ffffff' : '#030712' }} />;

  return (
    <SafeAreaProvider>
      <LangProvider>
        <AuthProvider>
          <MoreProvider>
            <ModeProvider>
              <Root />
            </ModeProvider>
          </MoreProvider>
        </AuthProvider>
      </LangProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { resolved } = useMode();
  // Pri pokretanju (bez linka): neprijavljen korisnik ide na početni ekran s uvodom i prijavom, kao /app na webu.
  const pathname = usePathname();
  const first = useRef(pathname);
  const [launch, setLaunch] = useState(false);
  useEffect(() => {
    const hide = () => { SplashScreen.hideAsync().catch(() => {}); setLaunch(true); };
    if (first.current !== '/') { hide(); return; }
    (async () => {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }) as any);
      // Bez naloga ide na start (osim ako je izabrao "Nastavi bez prijave"); prijavljen samo jednom, zbog pitanja za obavijesti.
      const guest = (await AsyncStorage.getItem(GUEST_KEY).catch(() => null)) === '1';
      if ((!data?.session && !guest) || (data?.session && (await wantsNotify()))) {
        router.replace('/start');
        // Start na sredini pokaže istu ikonu, pa se zamjena ne vidi; onda ikona mekano nestane.
        setTimeout(hide, 60);
      } else hide();
    })();
  }, []);
  // Obavijesti: tap otvara pravi ekran; poslije prijave telefon se veže za nalog (ako je dozvoljeno).
  useEffect(() => {
    const stop = listenForTaps();
    registerPush().catch(() => {});
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') registerPush().catch(() => {});
    });
    return () => { stop(); sub.subscription.unsubscribe(); };
  }, []);
  // Pozadina ispod svih ekrana (vidi se pri povlačenju nazad i u uglovima) prati temu, bez bijelog bljeska.
  useEffect(() => { SystemUI.setBackgroundColorAsync(THEME_BG[resolved]).catch(() => {}); }, [resolved]);
  // Navigacija ispod ekrana ima svoju pozadinu (zadano bijela). Pri prelazu i povlačenju nazad vidjela se u uglovima i uz rub, pa dobija boju teme.
  const base = resolved === 'light' ? DefaultTheme : DarkTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: THEME_BG[resolved], card: THEME_BG[resolved] } };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={resolved === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: THEME_BG[resolved] }, statusBarStyle: resolved === 'light' ? 'dark' : 'light', animation: Platform.OS === 'ios' ? 'default' : 'ios_from_right', animationDuration: 320 }}>
        <Stack.Screen name="panel" options={{ gestureEnabled: false }} />
        <Stack.Screen name="start" options={{ gestureEnabled: false, animation: 'none' }} />
      </Stack>
      <LaunchLogo go={launch} light={resolved === 'light'} />
    </ThemeProvider>
  );
}

// Ulazak u aplikaciju (verzija C): ista ikona kao ekran za pokretanje stoji kratko, pa se poveća i nestane,
// a prvi ekran izroni iza nje. Sve se vrti na telefonu (native driver), samo pri pokretanju.
const LAUNCH_ICON = require('../assets/splash-icon.png');
// Svijetla tema: bijela pozadina, isti logo; tamna: kao do sada.
function LaunchLogo({ go, light }: { go: boolean; light: boolean }) {
  const [done, setDone] = useState(false);
  const icon = useRef(new Animated.Value(0)).current;
  const bg = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!go) return;
    Animated.parallel([
      Animated.timing(icon, { toValue: 1, duration: 600, delay: 350, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }),
      Animated.timing(bg, { toValue: 0, duration: 450, delay: 600, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start(() => setDone(true));
  }, [go]); // eslint-disable-line react-hooks/exhaustive-deps
  if (done) return null;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: light ? '#ffffff' : '#030712', opacity: bg }} />
      <Animated.View style={{ opacity: icon.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 1, 0] }), transform: [{ scale: icon.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }}>
        <RNImage source={LAUNCH_ICON} style={{ width: 160, height: 160 }} resizeMode="contain" fadeDuration={0} />
      </Animated.View>
    </Animated.View>
  );
}
