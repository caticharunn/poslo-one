import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { getCatalog, logoOf, type CatalogBusiness } from '../../src/api';
import { CATS, catTitle } from '../../src/catalog';
import { C } from '../../src/theme';

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'dj');

export default function Home() {
  const [items, setItems] = useState<CatalogBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setItems(await getCatalog());
    } catch (e: any) {
      setError(e?.message || 'Nema interneta. Pokušajte ponovo.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    items.forEach((b) => (m[b.category] = (m[b.category] || 0) + 1));
    return m;
  }, [items]);

  const list = useMemo(() => {
    const f = fold(q.trim());
    return items.filter(
      (b) => (!cat || b.category === cat) && (!f || fold(`${b.name} ${b.city} ${catTitle(b.category)}`).includes(f)),
    );
  }, [items, q, cat]);

  const header = (
    <View>
      <View style={s.top}>
        <Image source={require('../../assets/icon.png')} style={s.logo} />
        <Text style={s.brand}>POSLO ONE</Text>
      </View>
      <View style={s.search}>
        <Ionicons name="search" size={18} color={C.mute} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Pretraži firme, usluge ili grad"
          placeholderTextColor={C.mute}
          style={s.input}
          returnKeyType="search"
          autoCorrect={false}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={C.mute} />
          </Pressable>
        ) : null}
      </View>

      <Text style={s.h2}>Djelatnosti</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cats}>
        <Pressable onPress={() => setCat('')} style={[s.cat, !cat && s.catOn]}>
          <Ionicons name="apps-outline" size={22} color={!cat ? '#fff' : C.sub} />
          <Text style={[s.catText, !cat && s.catTextOn]}>Sve</Text>
          <Text style={[s.catCount, !cat && s.catTextOn]}>{items.length}</Text>
        </Pressable>
        {CATS.filter((c) => counts[c.slug]).map((c) => {
          const on = cat === c.slug;
          return (
            <Pressable key={c.slug} onPress={() => setCat(on ? '' : c.slug)} style={[s.cat, on && s.catOn]}>
              <Ionicons name={c.icon as any} size={22} color={on ? '#fff' : C.sub} />
              <Text style={[s.catText, on && s.catTextOn]} numberOfLines={2}>
                {c.title}
              </Text>
              <Text style={[s.catCount, on && s.catTextOn]}>{counts[c.slug]}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={s.h2}>{cat ? catTitle(cat) : 'Firme'}</Text>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      {loading ? (
        <ActivityIndicator color={C.blue} style={{ marginTop: 80 }} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(b) => b.slug}
          ListHeaderComponent={header}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={C.blue} onRefresh={() => { setRefreshing(true); load(); }} />}
          ListEmptyComponent={!error ? <Text style={s.empty}>Nema firmi za ovu pretragu.</Text> : undefined}
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]} onPress={() => router.push(`/firma/${item.slug}`)}>
              {logoOf(item.logo_url, item.slug) ? (
                <Image source={{ uri: logoOf(item.logo_url, item.slug) }} style={s.bizLogo} />
              ) : (
                <View style={[s.bizLogo, s.bizLogoEmpty]}>
                  <Text style={s.bizLetter}>{item.name.slice(0, 1).toUpperCase()}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={s.bizName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={s.bizSub} numberOfLines={1}>
                  {catTitle(item.category)}
                  {item.city ? ` · ${item.city}` : ''}
                </Text>
              </View>
              {item.rating ? (
                <View style={s.rating}>
                  <Ionicons name="star" size={12} color={C.amber} />
                  <Text style={s.ratingText}>{item.rating.toFixed(1)}</Text>
                </View>
              ) : (
                <Text style={s.new}>Nova</Text>
              )}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, paddingBottom: 16 },
  logo: { width: 34, height: 34, borderRadius: 9 },
  brand: { color: C.text, fontSize: 20, fontWeight: '800', letterSpacing: 0.5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 14, height: 48 },
  input: { flex: 1, color: C.text, fontSize: 16 },
  h2: { color: C.text, fontSize: 17, fontWeight: '700', marginTop: 22, marginBottom: 10 },
  cats: { gap: 10, paddingRight: 16 },
  cat: { width: 104, minHeight: 104, backgroundColor: C.card, borderRadius: 16, padding: 12, justifyContent: 'space-between' },
  catOn: { backgroundColor: C.blue },
  catText: { color: C.text, fontSize: 13, fontWeight: '600', marginTop: 8 },
  catTextOn: { color: '#fff' },
  catCount: { color: C.mute, fontSize: 12, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 12, marginBottom: 10 },
  bizLogo: { width: 48, height: 48, borderRadius: 12, backgroundColor: C.card2 },
  bizLogoEmpty: { alignItems: 'center', justifyContent: 'center' },
  bizLetter: { color: C.sub, fontSize: 20, fontWeight: '800' },
  bizName: { color: C.text, fontSize: 16, fontWeight: '700' },
  bizSub: { color: C.sub, fontSize: 13, marginTop: 2 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(251,191,36,0.12)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  ratingText: { color: C.amber, fontWeight: '700', fontSize: 13 },
  new: { color: C.green, fontSize: 12, fontWeight: '700' },
  empty: { color: C.mute, textAlign: 'center', marginTop: 30 },
  error: { color: C.red, marginBottom: 10 },
});
