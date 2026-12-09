import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { supabase } from './supabase';

// Google prijava (isti nalog kao na webu, user_id ostaje jedini identifikator).
// - Prava aplikacija na iPhoneu: Googleova prijava za iOS (piše "google.com", bez supabase adrese),
//   pa Supabase od Googleovog tokena napravi sesiju.
// - Expo Go i Android (dok ne dobije svoj ključ): kao do sada, prijava u pregledniku pa povratak s kodom.
// Vraća sesiju, null ako je korisnik odustao, a baca grešku ako prijava ne uspije.
const IOS_CLIENT_ID = '588151938627-0v9ls4v8eab9q9ini161tlu5evgdkfqh.apps.googleusercontent.com';

const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

async function nativeIos() {
  // Paket se učitava tek ovdje: u Expo Go ga nema, pa ga tamo ne smijemo ni dirati.
  const g = require('@react-native-google-signin/google-signin');
  g.GoogleSignin.configure({ iosClientId: IOS_CLIENT_ID });
  const res = await g.GoogleSignin.signIn();
  if (!g.isSuccessResponse(res)) return null; // odustao
  const token = res.data?.idToken;
  if (!token) throw new Error('google');
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
  if (error) throw error;
  return data.session;
}

async function browser() {
  const redirectTo = ExpoLinking.createURL('auth');
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) throw error || new Error('google');
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return null;
  const code = new URL(res.url).searchParams.get('code');
  if (!code) throw new Error('google');
  const { data: done, error: ex } = await supabase.auth.exchangeCodeForSession(code);
  if (ex) throw ex;
  return done.session;
}

export async function googleSignIn() {
  if (Platform.OS === 'ios' && !inExpoGo) {
    try {
      return await nativeIos();
    } catch (e: any) {
      if (e?.code === 'SIGN_IN_CANCELLED' || e?.code === '-5') return null;
      throw e;
    }
  }
  return browser();
}
