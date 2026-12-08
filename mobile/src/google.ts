import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { supabase } from './supabase';

// Google prijava: otvori Googleovu prijavu u pregledniku, pa se aplikacija vrati s kodom (isti nalog kao na webu).
// Vraća sesiju, null ako je korisnik odustao, a baca grešku ako prijava ne uspije.
export async function googleSignIn() {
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
