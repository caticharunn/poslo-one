import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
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
import { router, usePathname } from 'expo-router';
import { supabase } from '../src/supabase';
import { GUEST_KEY } from '../src/keys';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
    BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
  });
  const ready = loaded || Boolean(error);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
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
    if (first.current !== '/') return;
    (async () => {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }) as any);
      // Bez naloga ide na start, osim ako je ranije izabrao "Nastavi bez prijave".
      const guest = (await AsyncStorage.getItem(GUEST_KEY).catch(() => null)) === '1';
      if (!data?.session && !guest) setTimeout(() => router.replace('/start'), 0);
    })();
  }, []);
  return (
    <>
      <StatusBar style={resolved === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: THEME_BG[resolved] }, animation: 'slide_from_right' }}>
        <Stack.Screen name="panel" options={{ gestureEnabled: false }} />
        <Stack.Screen name="start" options={{ gestureEnabled: false, animation: 'none' }} />
      </Stack>
    </>
  );
}
