import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { AppHeader } from '../../src/chrome';
import { book, getBusiness, logoOf, getReviews, getTaken, type BusinessProfile, type Review, type Service, type TakenRow } from '../../src/api';
import { bookableDays, busyRanges, dayShort, durationMinutes, freeSlots, monthShort, priceText, prettyDate } from '../../src/booking';
import { categoryOf, catTitle, isInquiry, isStay } from '../../src/catalog';
import { contactOf, isValidPhone, useAuth } from '../../src/auth';
import { supabase } from '../../src/supabase';
import { C, SITE } from '../../src/theme';

export default function BusinessScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [biz, setBiz] = useState<BusinessProfile | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [taken, setTaken] = useState<TakenRow[]>([]);
  const [reviews, setReviews] = useState<{ reviews: Review[]; average: number; count: number }>({ reviews: [], average: 0, count: 0 });
  const [error, setError] = useState('');
  const [service, setService] = useState<Service | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      setError('');
      const [p, t] = await Promise.all([getBusiness(slug), getTaken(slug).catch(() => [])]);
      setBiz(p.business);
      setServices(p.services || []);
      setTaken(t);
      getReviews(slug).then(setReviews).catch(() => {});
    } catch (e: any) {
      setError(e?.message || 'Firma nije dostupna.');
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const contact = contactOf(user);
  useEffect(() => {
    setName(contact.name);
    setPhone(contact.phone);
  }, [contact.name, contact.phone]);

  const cat = categoryOf(biz?.category);
  const webOnly = isStay(cat) || isInquiry(cat) || (services.length > 0 && services.every((s) => s.price_on_request));
  const duration = service ? durationMinutes(service) : 30;
  const busy = useMemo(() => busyRanges(taken), [taken]);
  const days = useMemo(() => (biz && service ? bookableDays(biz, duration, busy) : []), [biz, service, duration, busy]);
  const slots = useMemo(() => (biz && service && date ? freeSlots(date, biz, duration, busy) : []), [biz, service, date, duration, busy]);

  const needName = name.trim().length < 2;
  const needPhone = !isValidPhone(phone);
  const profileMissing = Boolean(user) && (contact.name.length < 2 || !isValidPhone(contact.phone));

  const submit = async () => {
    if (!slug || !service || !date || !time) return;
    if (!user) {
      router.push('/prijava');
      return;
    }
    if (needName || needPhone) {
      Alert.alert('Nedostaju podaci', 'Upišite ime i broj telefona da firma zna ko dolazi.');
      return;
    }
    setSending(true);
    try {
      if (profileMissing) {
        const fill: Record<string, string> = {};
        if (contact.name.length < 2) fill.poslo_name = name.trim();
        if (!isValidPhone(contact.phone)) fill.phone = phone.trim();
        const { error: e } = await supabase.auth.updateUser({ data: fill });
        if (e) throw e;
      }
      const row = await book({ slug, service, date, time, durationMinutes: duration });
      const confirmed = String(row?.status || '').toLowerCase().startsWith('potvr');
      setService(null);
      setDate('');
      setTime('');
      getTaken(slug).then(setTaken).catch(() => {});
      Alert.alert(
        confirmed ? 'Termin je potvrđen' : 'Zahtjev je poslan',
        `${service.name}\n${prettyDate(`${date}T${time}`)}\n\n${confirmed ? 'Vidimo se!' : 'Firma će potvrditi termin. Status pratite u Mojim terminima.'}`,
        [{ text: 'Moji termini', onPress: () => router.navigate('/termini') }, { text: 'U redu' }],
      );
    } catch (e: any) {
      Alert.alert('Termin nije zakazan', e?.message || 'Pokušajte ponovo.');
      getTaken(slug).then(setTaken).catch(() => {});
    } finally {
      setSending(false);
    }
  };

  if (error) {
    return (
      <View style={[s.screen, s.center]}>
        <AppHeader back />
        <Text style={s.err}>{error}</Text>
        <Pressable style={s.btnGhost} onPress={load}>
          <Text style={s.btnGhostText}>Pokušaj ponovo</Text>
        </Pressable>
      </View>
    );
  }
  if (!biz) {
    return (
      <View style={[s.screen, s.center]}>
        <ActivityIndicator color={C.blue} />
      </View>
    );
  }

  const ready = Boolean(service && date && time);

  return (
    <View style={s.screen}>
      <AppHeader back />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 + insets.bottom }} keyboardShouldPersistTaps="handled">
        {biz.cover_url ? <Image source={{ uri: logoOf(biz.cover_url) }} style={s.cover} /> : null}
        <View style={s.pad}>
          <View style={s.head}>
            {logoOf(biz.logo_url, slug) ? <Image source={{ uri: logoOf(biz.logo_url, slug) }} style={s.logo} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{biz.name}</Text>
              <Text style={s.sub}>
                {catTitle(cat)}
                {biz.city ? ` · ${biz.city}` : ''}
              </Text>
              {reviews.count > 0 ? (
                <View style={s.stars}>
                  <Ionicons name="star" size={13} color={C.amber} />
                  <Text style={s.starsText}>
                    {reviews.average.toFixed(1)} ({reviews.count})
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={s.info}>
            {biz.address ? <InfoRow icon="location-outline" text={biz.address} /> : null}
            {biz.work_start && biz.work_end ? (
              <InfoRow icon="time-outline" text={`${(biz.work_days || []).length ? `${biz.work_days!.join(', ')}: ` : ''}${biz.work_start} – ${biz.work_end}`} />
            ) : null}
            {biz.phone ? <InfoRow icon="call-outline" text={biz.phone} onPress={() => Linking.openURL(`tel:${biz.phone!.replace(/\s/g, '')}`)} /> : null}
          </View>

          <Text style={s.h2}>Usluge</Text>
          {services.length === 0 ? <Text style={s.mute}>Firma još nije dodala usluge.</Text> : null}
          {services.map((sv) => {
            const on = service?.id === sv.id;
            return (
              <Pressable
                key={sv.id}
                disabled={webOnly}
                onPress={() => {
                  setService(on ? null : sv);
                  setDate('');
                  setTime('');
                }}
                style={[s.service, on && s.serviceOn]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.svName}>{sv.name}</Text>
                  {sv.description ? (
                    <Text style={s.svDesc} numberOfLines={3}>
                      {sv.description}
                    </Text>
                  ) : null}
                  {sv.duration && !isStay(cat) ? <Text style={s.svMeta}>{sv.duration}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={s.price}>{priceText(sv)}</Text>
                  {!webOnly ? <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? C.blue : C.mute} /> : null}
                </View>
              </Pressable>
            );
          })}

          {webOnly && services.length > 0 ? (
            <View style={s.note}>
              <Text style={s.noteText}>
                {isStay(cat) ? 'Rezervacija noćenja' : 'Slanje upita'} u aplikaciji stiže uskoro. Do tada možete na web stranici firme.
              </Text>
              <Pressable style={s.btn} onPress={() => Linking.openURL(`${SITE}/katalog/${slug}`)}>
                <Text style={s.btnText}>Otvori na poslo.one</Text>
              </Pressable>
            </View>
          ) : null}

          {service ? (
            <>
              <Text style={s.h2}>Datum</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {days.map((d) => {
                  const on = d.date === date;
                  return (
                    <Pressable
                      key={d.date}
                      disabled={!d.open}
                      onPress={() => {
                        setDate(d.date);
                        setTime('');
                      }}
                      style={[s.day, on && s.dayOn, !d.open && { opacity: 0.3 }]}
                    >
                      <Text style={[s.dayW, on && s.white]}>{dayShort(d.d)}</Text>
                      <Text style={[s.dayN, on && s.white]}>{d.d.getDate()}</Text>
                      <Text style={[s.dayM, on && s.white]}>{monthShort(d.d)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {days.every((d) => !d.open) ? <Text style={s.mute}>Nema slobodnih termina u narednih 30 dana.</Text> : null}
            </>
          ) : null}

          {service && date ? (
            <>
              <Text style={s.h2}>Vrijeme</Text>
              <View style={s.slots}>
                {slots.map((sl) => {
                  const on = sl.time === time;
                  return (
                    <Pressable
                      key={sl.time}
                      disabled={sl.taken}
                      onPress={() => setTime(sl.time)}
                      style={[s.slot, on && s.slotOn, sl.taken && { opacity: 0.3 }]}
                    >
                      <Text style={[s.slotText, on && s.white, sl.taken && { textDecorationLine: 'line-through' }]}>{sl.time}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          {ready && user && profileMissing ? (
            <View style={{ marginTop: 18, gap: 10 }}>
              <Text style={s.mute}>Upišite podatke jednom, sačuvaju se u profilu.</Text>
              {contact.name.length < 2 ? (
                <TextInput value={name} onChangeText={setName} placeholder="Ime i prezime" placeholderTextColor={C.mute} style={s.input} />
              ) : null}
              {!isValidPhone(contact.phone) ? (
                <TextInput value={phone} onChangeText={setPhone} placeholder="Broj telefona" placeholderTextColor={C.mute} keyboardType="phone-pad" style={s.input} />
              ) : null}
            </View>
          ) : null}

          {reviews.reviews.length > 0 ? (
            <>
              <Text style={s.h2}>Recenzije</Text>
              {reviews.reviews.slice(0, 5).map((r) => (
                <View key={r.id} style={s.review}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={s.svName}>{r.author_name || 'Klijent'}</Text>
                    <Text style={{ color: C.amber }}>{'★'.repeat(r.rating)}</Text>
                  </View>
                  {r.comment ? <Text style={s.svDesc}>{r.comment}</Text> : null}
                  {r.owner_reply ? <Text style={s.reply}>Odgovor firme: {r.owner_reply}</Text> : null}
                </View>
              ))}
            </>
          ) : null}
        </View>
      </ScrollView>

      {service ? (
        <View style={[s.bar, { paddingBottom: 12 + insets.bottom }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.barTitle} numberOfLines={1}>
              {service.name}
            </Text>
            <Text style={s.barSub}>{ready ? prettyDate(`${date}T${time}`) : date ? 'Izaberite vrijeme' : 'Izaberite datum'}</Text>
          </View>
          <Pressable style={[s.btn, (!ready || sending) && { opacity: 0.4 }]} disabled={!ready || sending} onPress={submit}>
            {sending ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{user ? 'Rezerviši' : 'Prijavi se i rezerviši'}</Text>}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function InfoRow({ icon, text, onPress }: { icon: string; text: string; onPress?: () => void }) {
  return (
    <Pressable style={s.infoRow} onPress={onPress} disabled={!onPress}>
      <Ionicons name={icon as any} size={16} color={C.sub} />
      <Text style={[s.infoText, onPress && { color: C.blue }]}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  pad: { padding: 16 },
  cover: { width: '100%', height: 180, backgroundColor: C.card },
  head: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  logo: { width: 64, height: 64, borderRadius: 16, backgroundColor: C.card },
  name: { color: C.text, fontSize: 22, fontWeight: '800' },
  sub: { color: C.sub, fontSize: 14, marginTop: 2 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  starsText: { color: C.amber, fontWeight: '700' },
  info: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 10, marginTop: 16 },
  infoRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  infoText: { color: C.text, fontSize: 14, flex: 1 },
  h2: { color: C.text, fontSize: 17, fontWeight: '700', marginTop: 24, marginBottom: 10 },
  mute: { color: C.mute, fontSize: 14 },
  service: { flexDirection: 'row', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1.5, borderColor: 'transparent' },
  serviceOn: { borderColor: C.blue, backgroundColor: C.blueSoft },
  svName: { color: C.text, fontSize: 15, fontWeight: '700' },
  svDesc: { color: C.sub, fontSize: 13, marginTop: 4, lineHeight: 18 },
  svMeta: { color: C.mute, fontSize: 12, marginTop: 6 },
  price: { color: C.text, fontWeight: '800', fontSize: 15 },
  note: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 12 },
  noteText: { color: C.sub, fontSize: 14, lineHeight: 20 },
  day: { width: 62, paddingVertical: 10, alignItems: 'center', backgroundColor: C.card, borderRadius: 14 },
  dayOn: { backgroundColor: C.blue },
  dayW: { color: C.sub, fontSize: 12 },
  dayN: { color: C.text, fontSize: 20, fontWeight: '800', marginVertical: 2 },
  dayM: { color: C.mute, fontSize: 11 },
  white: { color: '#fff' },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '23%', paddingVertical: 12, alignItems: 'center', backgroundColor: C.card, borderRadius: 12 },
  slotOn: { backgroundColor: C.blue },
  slotText: { color: C.text, fontWeight: '700' },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 12, paddingHorizontal: 14, height: 48, fontSize: 16 },
  review: { backgroundColor: C.card, borderRadius: 14, padding: 12, marginBottom: 8 },
  reply: { color: C.sub, fontSize: 13, marginTop: 8, fontStyle: 'italic' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 16, paddingTop: 12 },
  barTitle: { color: C.text, fontWeight: '700', fontSize: 15 },
  barSub: { color: C.sub, fontSize: 13, marginTop: 2 },
  btn: { backgroundColor: C.blue, borderRadius: 14, paddingHorizontal: 18, height: 48, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  btnGhost: { borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  btnGhostText: { color: C.text, fontWeight: '600' },
  err: { color: C.red, textAlign: 'center' },
});
