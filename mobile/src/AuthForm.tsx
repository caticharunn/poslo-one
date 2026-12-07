import React, { useState } from 'react';
import { Linking, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import Icon from './Icon';
import { Input, P, T, V } from './ui';
import { useLang } from './lang';
import { supabase } from './supabase';
import { SITE } from './theme';
import { authErrorText } from './shared/authErrors';

// Prijava i registracija klijenta: prepisano iz app/nalog/page.tsx (dio "nije prijavljen").
const TEXT = {
  bs: {
    confirmEmail: 'Poslali smo vam e-mail. Otvorite link u njemu da potvrdite nalog, pa se prijavite. Provjerite i folder Spam.', loginFailed: 'Prijava nije uspjela. Pokušajte ponovo.',
    bookings: 'POSLO ONE · rezervacije', createAccount: 'Kreiraj korisnički račun', login: 'Prijavi se',
    why: 'Vaš račun čuva rezervacije, pokazuje vaše zakazane termine i omogućava brže ponovno zakazivanje.',
    fullName: 'Ime i prezime', password: 'Lozinka', wait: 'Molimo sačekajte...', register: 'Registruj se',
    haveAccount: 'Već imate račun? Prijavite se', or: 'ili', google: 'Nastavi s Googleom', noAccount: 'Nemate račun? Registrujte se', forgot: 'Zaboravili ste lozinku?',
    news: 'Želim primati novosti i ponude od POSLO ONE na e-mail. Odjava je moguća bilo kada.',
  },
  en: {
    confirmEmail: 'Check your email and confirm your account, then log in.', loginFailed: 'Login failed. Please try again.',
    bookings: 'POSLO ONE · bookings', createAccount: 'Create an account', login: 'Log in',
    why: 'Your account keeps your bookings, shows your appointments and makes booking again faster.',
    fullName: 'Full name', password: 'Password', wait: 'Please wait...', register: 'Sign up',
    haveAccount: 'Already have an account? Log in', or: 'or', google: 'Continue with Google', noAccount: "Don't have an account? Sign up", forgot: 'Forgot password?',
    news: 'I want to receive news and offers from POSLO ONE by email. You can unsubscribe anytime.',
  },
};

const inputClass = 'mt-2 w-full rounded-xl border border-[#16264a] bg-[#050a18] px-4 py-3 text-base text-white';

export default function AuthForm({ onDone }: { onDone?: () => void }) {
  const { lang } = useLang();
  const t = TEXT[lang];
  const [isRegistering, setIsRegistering] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [newsOptIn, setNewsOptIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const syncNews = (token: string, meta: Record<string, unknown>) => {
    if ((meta.news_opt_in === true) && !meta.news_opt_in_saved) {
      fetch(`${SITE}/api/nalog/novosti`, { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
    }
  };

  const submit = async () => {
    setLoading(true); setError(''); setMessage('');
    try {
      if (isRegistering) {
        const { data, error: e } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { full_name: name.trim(), poslo_name: name.trim(), ...(newsOptIn ? { news_opt_in: true } : {}) }, emailRedirectTo: `${SITE}/nalog` },
        });
        if (e) throw e;
        if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error('User already registered');
        if (data.session) { syncNews(data.session.access_token, data.session.user.user_metadata || {}); onDone?.(); }
        else setMessage(t.confirmEmail);
      } else {
        const { data, error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
        if (data.session) syncNews(data.session.access_token, data.session.user.user_metadata || {});
        onDone?.();
      }
    } catch (err) {
      setError(authErrorText(err, lang, t.loginFailed));
    } finally {
      setLoading(false);
    }
  };

  // Google: otvori se Googleova prijava u pregledniku, pa se aplikacija vrati s kodom (isti nalog kao na webu).
  const continueWithGoogle = async () => {
    setLoading(true); setError('');
    try {
      const redirectTo = ExpoLinking.createURL('auth');
      const { data, error: e } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
      if (e || !data?.url) throw e || new Error(t.loginFailed);
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (res.type !== 'success') return;
      const code = new URL(res.url).searchParams.get('code');
      if (!code) throw new Error(t.loginFailed);
      const { data: done, error: ex } = await supabase.auth.exchangeCodeForSession(code);
      if (ex) throw ex;
      if (done.session) syncNews(done.session.access_token, done.session.user.user_metadata || {});
      onDone?.();
    } catch (err) {
      setError(authErrorText(err, lang, t.loginFailed));
    } finally {
      setLoading(false);
    }
  };

  return (
    <V cls="overflow-hidden rounded-2xl border border-[#16264a]">
      <LinearGradient colors={['#0a1226', '#0b1d45']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 28 }}>
        <T cls="text-xs font-bold uppercase tracking-widest text-blue-400">{t.bookings}</T>
        <T display cls="mt-3 text-3xl font-black text-white">{isRegistering ? t.createAccount : t.login}</T>
        <T cls="mt-2 text-sm text-slate-400">{t.why}</T>
        {error ? <V cls="mt-5 rounded-xl border border-red-500/30 bg-red-950/40 p-3"><T cls="text-sm text-red-200">{error}</T></V> : null}
        {message ? <V cls="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-3"><T cls="text-sm text-emerald-200">{message}</T></V> : null}
        <V cls="mt-6 space-y-4">
          {isRegistering ? (
            <V><T cls="text-sm text-slate-300">{t.fullName}</T><Input value={name} onChangeText={setName} autoComplete="name" cls={inputClass} /></V>
          ) : null}
          <V><T cls="text-sm text-slate-300">Email</T><Input value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" cls={inputClass} /></V>
          <V>
            <T cls="text-sm text-slate-300">{t.password}</T>
            <V cls="relative">
              <Input value={password} onChangeText={setPassword} secureTextEntry={!show} autoComplete={isRegistering ? 'new-password' : 'current-password'} textContentType={isRegistering ? 'newPassword' : 'password'} onSubmitEditing={submit} cls={`${inputClass} pr-12`} />
              <Pressable onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 12, top: 20 }} hitSlop={10}>
                <Icon name="eye" size={20} color="#94a3b8" />
              </Pressable>
            </V>
          </V>
          {!isRegistering ? (
            <P onPress={() => Linking.openURL(`${SITE}/zaboravljena-lozinka`)} cls="-mt-1 self-start"><T cls="text-xs font-medium text-blue-400">{t.forgot}</T></P>
          ) : (
            <P onPress={() => setNewsOptIn((v) => !v)} cls="flex flex-row items-start gap-3">
              <V cls={`mt-0.5 h-4 w-4 items-center justify-center rounded border ${newsOptIn ? 'border-blue-500 bg-blue-500' : 'border-slate-500'}`}>{newsOptIn ? <Icon name="check" size={12} color="#fff" /> : null}</V>
              <T cls="flex-1 text-xs leading-relaxed text-slate-400">{t.news}</T>
            </P>
          )}
          <P onPress={submit} disabled={loading} cls={`w-full items-center rounded-xl bg-[#1d5bff] px-4 py-3.5 ${loading ? 'opacity-60' : ''}`}>
            <T cls="text-sm font-bold text-white">{loading ? t.wait : isRegistering ? t.register : t.login}</T>
          </P>
        </V>
        <V cls="my-5 flex flex-row items-center gap-3"><V cls="h-px flex-1 bg-[#16264a]" /><T cls="text-xs text-slate-500">{t.or}</T><V cls="h-px flex-1 bg-[#16264a]" /></V>
        <P onPress={continueWithGoogle} disabled={loading} cls={`w-full items-center rounded-xl border border-[#16264a] px-4 py-3 ${loading ? 'opacity-60' : ''}`}>
          <T cls="text-sm font-semibold text-white">{t.google}</T>
        </P>
        <P onPress={() => { setIsRegistering((v) => !v); setError(''); setMessage(''); }} cls="mt-5 w-full items-center">
          <T cls="text-sm text-blue-400">{isRegistering ? t.haveAccount : t.noAccount}</T>
        </P>
      </LinearGradient>
    </V>
  );
}
