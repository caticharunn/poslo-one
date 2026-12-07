import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { cancelReservation, getMyReservations, logoOf, type MyReservation } from '../../src/api';
import { prettyDate } from '../../src/booking';
import { useAuth } from '../../src/auth';
import { C } from '../../src/theme';

function status(s: string) {
  const k = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'dj');
  if (k.startsWith('potvrd') || k === 'confirmed') return { label: 'Potvrđeno', color: C.green, kind: 'confirmed' };
  if (k.startsWith('zavrs') || k === 'completed') return { label: 'Završeno', color: C.mute, kind: 'completed' };
  if (k.startsWith('dogovor')) return { label: 'Dogovor termina', color: C.amber, kind: 'rescheduling' };
  return { label: 'Čeka potvrdu', color: C.amber, kind: 'pending' };
}

const isPast = (iso: string) => new Date(String(iso).slice(0, 19)).getTime() < Date.now();

export default function Termini() {
  const { user, ready } = useAuth();
  const [rows, setRows] = useState<MyReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      setError('');
      setRows(await getMyReservations());
    } catch (e: any) {
      setError(e?.message || 'Termini nisu učitani.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const cancel = (r: MyReservation) =>
    Alert.alert('Otkazati termin?', `${r.business_name}\n${r.service_name}\n${prettyDate(r.reservation_date)}`, [
      { text: 'Ne', style: 'cancel' },
      {
        text: 'Otkaži termin',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelReservation(r.id);
            load();
          } catch (e: any) {
            Alert.alert('Nije otkazano', e?.message || 'Pokušajte ponovo.');
          }
        },
      },
    ]);

  if (!ready) return <SafeAreaView style={s.screen} />;

  if (!user) {
    return (
      <SafeAreaView style={[s.screen, s.center]}>
        <Text style={s.title}>Moji termini</Text>
        <Text style={s.mute}>Prijavite se da vidite i otkažete svoje termine.</Text>
        <Pressable style={s.btn} onPress={() => router.push('/prijava')}>
          <Text style={s.btnText}>Prijavi se</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const upcoming = rows.filter((r) => !isPast(r.reservation_date)).sort((a, b) => a.reservation_date.localeCompare(b.reservation_date));
  const past = rows.filter((r) => isPast(r.reservation_date)).sort((a, b) => b.reservation_date.localeCompare(a.reservation_date));
  const data = [...upcoming.map((r) => ({ r, past: false })), ...past.map((r) => ({ r, past: true }))];

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <FlatList
        data={data}
        keyExtractor={(x) => String(x.r.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.blue} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListHeaderComponent={
          <View>
            <Text style={s.title}>Moji termini</Text>
            {error ? <Text style={{ color: C.red, marginBottom: 10 }}>{error}</Text> : null}
            {loading ? <ActivityIndicator color={C.blue} style={{ marginTop: 30 }} /> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <View style={{ alignItems: 'center', marginTop: 40, gap: 14 }}>
              <Text style={s.mute}>Još nemate zakazanih termina.</Text>
              <Pressable style={s.btn} onPress={() => router.navigate('/')}>
                <Text style={s.btnText}>Pronađi firmu</Text>
              </Pressable>
            </View>
          ) : undefined
        }
        renderItem={({ item: { r, past } }) => {
          const st = status(r.status);
          const canCancel = !past && st.kind !== 'completed';
          return (
            <Pressable style={[s.card, past && { opacity: 0.55 }]} onPress={() => r.business_slug && router.push(`/firma/${r.business_slug}`)}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                {logoOf(r.business_logo, r.business_slug) ? <Image source={{ uri: logoOf(r.business_logo, r.business_slug) }} style={s.logo} /> : <View style={s.logo} />}
                <View style={{ flex: 1 }}>
                  <Text style={s.biz} numberOfLines={1}>{r.business_name}</Text>
                  <Text style={s.sub} numberOfLines={1}>{r.service_name}</Text>
                </View>
                <Text style={[s.badge, { color: st.color }]}>{past && st.kind !== 'completed' ? 'Prošlo' : st.label}</Text>
              </View>
              <View style={s.line} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={s.when}>{prettyDate(r.reservation_date)}</Text>
                {canCancel ? (
                  <Pressable onPress={() => cancel(r)} hitSlop={8}>
                    <Text style={{ color: C.red, fontWeight: '600' }}>Otkaži</Text>
                  </Pressable>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  title: { color: C.text, fontSize: 26, fontWeight: '800', marginBottom: 14 },
  mute: { color: C.sub, textAlign: 'center' },
  btn: { backgroundColor: C.blue, borderRadius: 14, height: 48, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '800' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10 },
  logo: { width: 42, height: 42, borderRadius: 10, backgroundColor: C.card2 },
  biz: { color: C.text, fontWeight: '700', fontSize: 15 },
  sub: { color: C.sub, fontSize: 13, marginTop: 2 },
  badge: { fontSize: 12, fontWeight: '700' },
  line: { height: 1, backgroundColor: C.line, marginVertical: 12 },
  when: { color: C.text, fontWeight: '600' },
});
