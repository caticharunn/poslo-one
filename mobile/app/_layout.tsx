import '../src/formFetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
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
import { router, usePathname } from 'expo-router';
import { supabase } from '../src/supabase';
import { GUEST_KEY } from '../src/keys';
import { listenForTaps, registerPush, wantsNotify } from '../src/push';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
    BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
  });
  const ready = loaded || Boolean(error);
  // Ekran za pokretanje skida Root tek kad zna koji je prvi ekran (bez kratkog bljeska Početne prije starta).
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#030712' }} />;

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
  useEffect(() => {
    const hide = () => SplashScreen.hideAsync().catch(() => {});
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
  return (
    <>
      <StatusBar style={resolved === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: THEME_BG[resolved] }, statusBarStyle: resolved === 'light' ? 'dark' : 'light', animation: Platform.OS === 'ios' ? 'default' : 'ios_from_right', animationDuration: 320 }}>
        <Stack.Screen name="panel" options={{ gestureEnabled: false }} />
        <Stack.Screen name="start" options={{ gestureEnabled: false, animation: 'none' }} />
      </Stack>
    </>
  );
}
