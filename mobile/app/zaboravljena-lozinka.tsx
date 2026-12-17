import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { AppHeader } from '../src/chrome';
import { Input, P, T, V, useC } from '../src/ui';
import { useLang, useT } from '../src/lang';
import { supabase } from '../src/supabase';
import { authErrorText } from '../src/shared/authErrors';

// Zaboravljena lozinka: prepisano iz app/zaboravljena-lozinka/page.tsx. Link iz e-maila otvara aplikaciju (Nova lozinka).
const TEXT = {
  bs: {
    title: 'Zaboravljena lozinka', lead: 'Upišite e-mail s kojim ste se registrovali. Poslat ćemo vam link za novu lozinku.',
    email: 'E-mail', send: 'Pošalji link', wait: 'Šaljem...',
    sent: 'Ako taj e-mail ima nalog, link za novu lozinku je poslan. Provjerite i folder Spam.',
    failed: 'Link nije poslan. Pokušajte ponovo.',
    google: 'Ako ste se registrovali preko Googlea, lozinka vam ne treba: samo kliknite „Nastavi s Googleom” na stranici za prijavu.',
    back: 'Nazad na prijavu',
  },
  en: {
    title: 'Forgot password', lead: 'Enter the email you signed up with. We will send you a link to set a new password.',
    email: 'Email', send: 'Send link', wait: 'Sending...',
    sent: 'If that email has an account, a reset link has been sent. Check your Spam folder too.',
    failed: 'The link was not sent. Please try again.',
    google: 'If you signed up with Google, you do not need a password: just use “Continue with Google” on the login page.',
    back: 'Back to login',
  },
};

export default function ForgotPassword() {
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const { dalje } = useLocalSearchParams<{ dalje?: string }>();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true); setError('');
    const redirectTo = ExpoLinking.createURL('nova-lozinka', { queryParams: { dalje: dalje === '/panel' ? '/panel' : '/' } });
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    setBusy(false);
    if (err) setError(authErrorText(err, lang, t.failed));
    else setSent(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16, paddingVertical: 48 }} keyboardShouldPersistTaps="handled">
          <V cls="w-full rounded-[28px] border border-white/10 bg-[#080d1c]/90 p-8">
            <T cls="mb-2 text-2xl font-extrabold tracking-tight">{t.title}</T>
            <T cls="mb-6 text-sm text-slate-400">{t.lead}</T>
            {sent ? (
              <V cls="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4"><T cls="text-sm text-emerald-200">{t.sent}</T></V>
            ) : (
              <V cls="gap-4">
                <V>
                  <T cls="text-xs font-semibold uppercase tracking-wider text-slate-400">{t.email}</T>
                  <Input value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" onSubmitEditing={submit}
                    cls="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-base text-white" />
                </V>
                {error ? <V cls="rounded-xl border border-red-500/20 bg-red-500/10 p-3"><T cls="text-sm text-red-300">{error}</T></V> : null}
                <P disabled={busy || !email.trim()} onPress={submit} cls={`w-full items-center rounded-xl bg-blue-600 py-3.5 ${busy || !email.trim() ? 'opacity-60' : ''}`}>
                  <T cls="text-sm font-bold text-white">{busy ? t.wait : t.send}</T>
                </P>
              </V>
            )}
            <T cls="mt-5 text-xs leading-relaxed text-slate-500">{t.google}</T>
            <P onPress={() => (router.canGoBack() ? router.back() : router.replace('/prijava'))} cls="mt-6 items-center"><T cls="text-sm font-semibold text-blue-400">← {t.back}</T></P>
          </V>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
