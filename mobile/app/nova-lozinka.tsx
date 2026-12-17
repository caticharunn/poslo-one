import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppHeader } from '../src/chrome';
import { P, T, V, useC } from '../src/ui';
import { useLang, useT } from '../src/lang';
import { supabase } from '../src/supabase';
import { authErrorText } from '../src/shared/authErrors';
import PasswordInput from '../src/PasswordInput';

// Nova lozinka: prepisano iz app/nova-lozinka/page.tsx. Otvara se iz linka u e-mailu (posloone://nova-lozinka?code=...).
const TEXT = {
  bs: {
    title: 'Nova lozinka', lead: 'Upišite novu lozinku za svoj nalog.', password: 'Nova lozinka', confirm: 'Ponovite lozinku',
    save: 'Sačuvaj lozinku', wait: 'Spremam...', mismatch: 'Lozinke se ne podudaraju.', short: 'Lozinka mora imati najmanje 6 znakova.',
    failed: 'Lozinka nije promijenjena. Pokušajte ponovo.', checking: 'Provjeravam link...',
    invalid: 'Link je istekao ili je već iskorišten. Zatražite novi.', again: 'Zatraži novi link', done: 'Lozinka je promijenjena. Prebacujem vas dalje...',
  },
  en: {
    title: 'New password', lead: 'Enter a new password for your account.', password: 'New password', confirm: 'Repeat password',
    save: 'Save password', wait: 'Saving...', mismatch: 'The passwords do not match.', short: 'The password must have at least 6 characters.',
    failed: 'The password was not changed. Please try again.', checking: 'Checking the link...',
    invalid: 'The link has expired or was already used. Request a new one.', again: 'Request a new link', done: 'Your password has been changed. Redirecting...',
  },
};
const INPUT = 'w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-base text-white';

export default function NewPassword() {
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const params = useLocalSearchParams<{ code?: string; dalje?: string; error_description?: string }>();
  const [ready, setReady] = useState<'checking' | 'ok' | 'invalid'>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  // Link iz e-maila nosi kod koji privremeno prijavi korisnika (recovery); bez toga se lozinka ne može promijeniti.
  useEffect(() => {
    let alive = true;
    (async () => {
      const code = typeof params.code === 'string' ? params.code : '';
      if (code) {
        const { data, error: e } = await supabase.auth.exchangeCodeForSession(code);
        if (alive) setReady(!e && data.session ? 'ok' : 'invalid');
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (alive) setReady(data.session && !params.error_description ? 'ok' : 'invalid');
    })();
    return () => { alive = false; };
  }, [params.code, params.error_description]);

  const submit = async () => {
    setError('');
    if (password.length < 6) return setError(t.short);
    if (password !== confirm) return setError(t.mismatch);
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(authErrorText(err, lang, t.failed));
    setDone(true);
    const next = params.dalje === '/panel' ? '/panel' : '/';
    setTimeout(() => router.replace(next as any), 1200);
  };

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16, paddingVertical: 48 }} keyboardShouldPersistTaps="handled">
          <V cls="w-full rounded-[28px] border border-white/10 bg-[#080d1c]/90 p-8">
            <T cls="mb-2 text-2xl font-extrabold tracking-tight">{t.title}</T>
            {ready === 'checking' ? <T cls="text-sm text-slate-400">{t.checking}</T> : null}
            {ready === 'invalid' ? (
              <>
                <V cls="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4"><T cls="text-sm text-red-300">{t.invalid}</T></V>
                <P onPress={() => router.replace('/zaboravljena-lozinka')} cls="mt-6 items-center rounded-xl bg-blue-600 py-3.5"><T cls="text-sm font-bold text-white">{t.again}</T></P>
              </>
            ) : null}
            {ready === 'ok' ? (done ? (
              <V cls="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4"><T cls="text-sm text-emerald-200">{t.done}</T></V>
            ) : (
              <V cls="mt-4 gap-4">
                <T cls="text-sm text-slate-400">{t.lead}</T>
                <V>
                  <T cls="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{t.password}</T>
                  <PasswordInput value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" cls={INPUT} />
                </V>
                <V>
                  <T cls="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{t.confirm}</T>
                  <PasswordInput value={confirm} onChangeText={setConfirm} autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} cls={INPUT} />
                </V>
                {error ? <V cls="rounded-xl border border-red-500/20 bg-red-500/10 p-3"><T cls="text-sm text-red-300">{error}</T></V> : null}
                <P disabled={busy} onPress={submit} cls={`w-full items-center rounded-xl bg-blue-600 py-3.5 ${busy ? 'opacity-60' : ''}`}><T cls="text-sm font-bold text-white">{busy ? t.wait : t.save}</T></P>
              </V>
            )) : null}
          </V>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
