import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { contactOf, isValidPhone, useAuth } from '../../src/auth';
import { supabase } from '../../src/supabase';
import { C, SITE } from '../../src/theme';

export default function Profil() {
  const { user, ready } = useAuth();
  const contact = contactOf(user);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(contact.name);
    setPhone(contact.phone);
  }, [contact.name, contact.phone]);

  const save = async () => {
    if (name.trim().length < 2) return Alert.alert('Upišite ime i prezime.');
    if (!isValidPhone(phone)) return Alert.alert('Upišite ispravan broj telefona.');
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ data: { poslo_name: name.trim(), phone: phone.trim() } });
    setSaving(false);
    if (error) Alert.alert('Nije sačuvano', error.message);
    else Alert.alert('Sačuvano');
  };

  const logout = () =>
    Alert.alert('Odjaviti se?', '', [
      { text: 'Ne', style: 'cancel' },
      { text: 'Odjava', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ]);

  if (!ready) return <SafeAreaView style={s.screen} />;
  const changed = name.trim() !== contact.name || phone.trim() !== contact.phone;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>Profil</Text>

        {user ? (
          <View style={s.card}>
            <Text style={s.label}>E-mail</Text>
            <Text style={s.value}>{contact.email}</Text>
            <Text style={[s.label, { marginTop: 14 }]}>Ime i prezime</Text>
            <TextInput value={name} onChangeText={setName} style={s.input} placeholder="Ime i prezime" placeholderTextColor={C.mute} />
            <Text style={[s.label, { marginTop: 14 }]}>Telefon</Text>
            <TextInput value={phone} onChangeText={setPhone} style={s.input} keyboardType="phone-pad" placeholder="Broj telefona" placeholderTextColor={C.mute} />
            {changed ? (
              <Pressable style={[s.btn, { marginTop: 14 }]} onPress={save} disabled={saving}>
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Sačuvaj</Text>}
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={[s.card, { gap: 12 }]}>
            <Text style={s.value}>Niste prijavljeni.</Text>
            <Pressable style={s.btn} onPress={() => router.push('/prijava')}>
              <Text style={s.btnText}>Prijavi se ili registruj</Text>
            </Pressable>
          </View>
        )}

        <View style={s.card}>
          <Row icon="briefcase-outline" text="Imate firmu? Panel na poslo.one" onPress={() => Linking.openURL(`${SITE}/dashboard`)} />
          <Row icon="help-circle-outline" text="Česta pitanja" onPress={() => Linking.openURL(`${SITE}/faq`)} />
          <Row icon="shield-checkmark-outline" text="Privatnost" onPress={() => Linking.openURL(`${SITE}/privatnost`)} />
          <Row icon="document-text-outline" text="Uslovi korištenja" onPress={() => Linking.openURL(`${SITE}/uslovi`)} />
          {user ? <Row icon="trash-outline" text="Brisanje naloga" onPress={() => Linking.openURL(`${SITE}/brisanje-naloga`)} /> : null}
        </View>

        {user ? (
          <Pressable style={s.logout} onPress={logout}>
            <Text style={{ color: C.red, fontWeight: '700' }}>Odjavi se</Text>
          </Pressable>
        ) : null}

        <Text style={s.version}>POSLO ONE {Constants.expoConfig?.version || ''}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ icon, text, onPress }: { icon: string; text: string; onPress: () => void }) {
  return (
    <Pressable style={s.row} onPress={onPress}>
      <Ionicons name={icon as any} size={20} color={C.sub} />
      <Text style={s.rowText}>{text}</Text>
      <Ionicons name="chevron-forward" size={18} color={C.mute} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  title: { color: C.text, fontSize: 26, fontWeight: '800', marginBottom: 2 },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14 },
  label: { color: C.mute, fontSize: 12, marginBottom: 6 },
  value: { color: C.text, fontSize: 15 },
  input: { backgroundColor: C.card2, color: C.text, borderRadius: 12, paddingHorizontal: 12, height: 46, fontSize: 16 },
  btn: { backgroundColor: C.blue, borderRadius: 14, height: 48, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowText: { color: C.text, flex: 1, fontSize: 15 },
  logout: { alignItems: 'center', padding: 14 },
  version: { color: C.mute, textAlign: 'center', fontSize: 12, marginTop: 8 },
});
