import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { AppHeader } from '../src/chrome';
import { supabase } from '../src/supabase';
import { C, SITE } from '../src/theme';

function errorText(e: any) {
  const m = String(e?.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'Pogrešan e-mail ili lozinka.';
  if (m.includes('email not confirmed')) return 'Potvrdite e-mail preko linka koji smo vam poslali, pa se prijavite.';
  if (m.includes('already registered')) return 'Ovaj e-mail već ima nalog. Prijavite se.';
  if (m.includes('password')) return 'Lozinka mora imati najmanje 6 znakova.';
  if (m.includes('network') || m.includes('fetch')) return 'Nema interneta. Pokušajte ponovo.';
  return e?.message || 'Prijava nije uspjela. Pokušajte ponovo.';
}

export default function Prijava() {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const submit = async () => {
    setError('');
    setMessage('');
    if (register && name.trim().length < 2) return setError('Upišite ime i prezime.');
    if (!email.includes('@')) return setError('Upišite ispravan e-mail.');
    if (password.length < 6) return setError('Lozinka mora imati najmanje 6 znakova.');
    setBusy(true);
    try {
      if (register) {
        const { data, error: e } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim(), poslo_name: name.trim() }, emailRedirectTo: `${SITE}/nalog` },
        });
        if (e) throw e;
        if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error('User already registered');
        if (!data.session) {
          setMessage('Poslali smo vam e-mail. Otvorite link za potvrdu, pa se ovdje prijavite.');
          setRegister(false);
          return;
        }
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
      }
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <AppHeader back />
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{register ? 'Napravi nalog' : 'Prijavi se'}</Text>
        <Text style={s.sub}>Isti nalog kao na poslo.one.</Text>

        {register ? (
          <TextInput value={name} onChangeText={setName} placeholder="Ime i prezime" placeholderTextColor={C.mute} style={s.input} autoComplete="name" />
        ) : null}
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="E-mail"
          placeholderTextColor={C.mute}
          style={s.input}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Lozinka"
          placeholderTextColor={C.mute}
          style={s.input}
          secureTextEntry
          autoComplete={register ? 'new-password' : 'current-password'}
          textContentType={register ? 'newPassword' : 'password'}
          onSubmitEditing={submit}
        />

        {error ? <Text style={s.error}>{error}</Text> : null}
        {message ? <Text style={s.ok}>{message}</Text> : null}

        <Pressable style={[s.btn, busy && { opacity: 0.5 }]} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{register ? 'Registruj se' : 'Prijavi se'}</Text>}
        </Pressable>

        <Pressable onPress={() => { setRegister(!register); setError(''); }} style={{ padding: 12 }}>
          <Text style={s.link}>{register ? 'Već imate nalog? Prijavite se' : 'Nemate nalog? Registrujte se'}</Text>
        </Pressable>
        {!register ? (
          <Pressable onPress={() => Linking.openURL(`${SITE}/zaboravljena-lozinka`)} style={{ padding: 4 }}>
            <Text style={s.mute}>Zaboravljena lozinka?</Text>
          </Pressable>
        ) : null}
        <View style={{ height: 24 }} />
        <Text style={s.mute}>Prijava preko Googlea stiže u sljedećoj verziji.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, gap: 12 },
  title: { color: C.text, fontSize: 26, fontWeight: '800', marginTop: 8 },
  sub: { color: C.sub, marginBottom: 8 },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 12, paddingHorizontal: 14, height: 50, fontSize: 16 },
  btn: { backgroundColor: C.blue, borderRadius: 14, height: 50, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  link: { color: C.blue, textAlign: 'center', fontWeight: '600' },
  mute: { color: C.mute, textAlign: 'center' },
  error: { color: C.red },
  ok: { color: C.green },
});
