import React, { useEffect, useRef, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import Image from '../CImage';
import Icon from '../Icon';
import { Input, P, T, V, useC } from '../ui';
import { AppHeader } from '../chrome';
import { useLang, useT } from '../lang';
import { useAuth } from '../auth';
import { profileContact } from '../shared/customerContact';
import { workDaysText } from '../workDays';
import { cachedBusiness, getBusiness, logoOf, readyBusiness, sendInquiry, type BusinessData } from '../api';
import { formatServicePrice } from '../shared/servicePrice';
import { categoryLabel } from '../shared/catalog';
import { PARTNER_LOGOS } from '../shared/partnerLogos';
import { Select } from '../panel/pickers';

// Sun Solution Mostar: firma bez zakazivanja termina, samo upit. Prepisano iz app/katalog/sun-solution-mostar/page.tsx.

const TEXT = {
  bs: {
    errName: 'Unesite ime i prezime.', errPhone: 'Unesite ispravan broj telefona.', errEmail: 'Unesite ispravnu e-mail adresu ili ostavite polje prazno.',
    errMessage: 'Opišite kratko šta vam treba.', errSend: 'Upit nije poslan. Pokušajte ponovo ili nas nazovite.', errNet: 'Greška u mreži. Provjerite internet i pokušajte ponovo.',
    services: 'Usluge', noServices: 'Lista usluga uskoro će biti objavljena. U međuvremenu nam pošaljite upit.',
    duration: 'Trajanje', price: 'Cijena', askService: 'Pošalji upit za ovu uslugu', formTitle: 'Pošaljite upit',
    formText: 'Procjena solarnog sistema i elektroinstalacija najčešće zahtijeva pregled na terenu, pa se ovdje ne zakazuje termin. Pošaljite upit i partner će vas kontaktirati da dogovorite detalje.',
    thanks: (n: string) => `Hvala! Vaš upit je poslan firmi ${n}. Javit će vam se uskoro.`,
    name: 'Ime i prezime', phone: 'Telefon', email: 'E-mail (nije obavezno)', service: 'Usluga (npr. solarni sistem, elektroinstalacije)', pickService: 'Izaberite uslugu (nije obavezno)',
    message: 'Opišite šta vam treba (lokacija, objekat, okvirna potrošnja…)', sending: 'Slanje…', send: 'Pošalji upit', call: 'Pozovi',
  },
  en: {
    errName: 'Please enter your full name.', errPhone: 'Please enter a valid phone number.', errEmail: 'Please enter a valid email address or leave the field empty.',
    errMessage: 'Please briefly describe what you need.', errSend: 'Your inquiry was not sent. Please try again or call us.', errNet: 'Network error. Check your connection and try again.',
    services: 'Services', noServices: 'The list of services will be published soon. In the meantime, send us an inquiry.',
    duration: 'Duration', price: 'Price', askService: 'Ask about this service', formTitle: 'Send an inquiry',
    formText: 'Assessing a solar system or electrical installation usually requires an on-site visit, so appointments are not booked here. Send an inquiry and the partner will contact you to arrange the details.',
    thanks: (n: string) => `Thank you! Your inquiry was sent to ${n}. They will get back to you soon.`,
    name: 'Full name', phone: 'Phone', email: 'Email (optional)', service: 'Service (e.g. solar system, electrical installation)', pickService: 'Choose a service (optional)',
    message: 'Describe what you need (location, building, approximate consumption…)', sending: 'Sending…', send: 'Send inquiry', call: 'Call',
  },
};

export const SUN_SLUG = 'sun-solution-mostar';
const BUSINESS_NAME = 'Sun Solution d.o.o. Mostar';
const CATEGORY_NAME = 'Solarni sistemi i elektroinstalacije';
type Profile = { name: string; category: string; city: string; address: string; phone: string; work_start: string; work_end: string; work_days: string[] };
type Item = { id: string; name: string; description: string | null; duration: string | null; price: number | null; price_on_request?: boolean | null };
const EMPTY: Profile = { name: BUSINESS_NAME, category: CATEGORY_NAME, city: '', address: '', phone: '', work_start: '', work_end: '', work_days: [] };
const INPUT = 'w-full rounded-xl border border-white/10 bg-[#030712] px-4 py-3 text-base text-white';
const CARD = 'rounded-3xl border border-white/10 bg-[#0b0f19]';

const profileOf = (d: BusinessData | null): Profile => {
  const b = d?.business as any;
  if (!b) return EMPTY;
  return {
    name: b.name || BUSINESS_NAME, category: b.category || CATEGORY_NAME, city: b.city || '', address: b.address || '', phone: b.phone || '',
    work_start: String(b.work_start || '').slice(0, 5), work_end: String(b.work_end || '').slice(0, 5), work_days: Array.isArray(b.work_days) ? b.work_days : [],
  };
};
const logoFrom = (d: BusinessData | null) => logoOf((d?.business as any)?.logo_url, SUN_SLUG) || logoOf(PARTNER_LOGOS[SUN_SLUG]);
const servicesOf = (d: BusinessData | null): Item[] => (Array.isArray(d?.services) ? (d!.services as any) : []);

export default function SunSolution() {
  // Profil je obično već učitan s liste firmi: stranica se otvori odmah puna, pa se osvježi sa servera.
  const [first] = useState(() => readyBusiness(SUN_SLUG));
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const { user } = useAuth();
  const scroll = useRef<any>(null);
  const formY = useRef(0);
  const [loaded, setLoaded] = useState(Boolean(first));
  const [profile, setProfile] = useState<Profile>(() => profileOf(first));
  const [logoUrl, setLogoUrl] = useState(() => logoFrom(first));
  const [logoFailed, setLogoFailed] = useState(false);
  const [services, setServices] = useState<Item[]>(() => servicesOf(first));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let fresh = false;
    const apply = (d: BusinessData) => { setProfile(profileOf(d)); setLogoUrl(logoFrom(d)); setServices(servicesOf(d)); setLoaded(true); };
    if (!first) cachedBusiness(SUN_SLUG).then((c) => { if (c && !fresh) apply(c); }).catch(() => {});
    getBusiness(SUN_SLUG)
      .then((d) => { if (d?.business) { fresh = true; apply(d); } })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Prijavljenom klijentu se ime, telefon i e-mail popune iz profila (samo prazna polja).
  useEffect(() => {
    if (!user) return;
    const c = profileContact(user);
    setName((v) => v || c.name || '');
    setPhone((v) => v || c.phone || '');
    setEmail((v) => v || c.email || '');
  }, [user]);

  const submit = async () => {
    if (sending || sent) return;
    setFormError('');
    if (name.trim().length < 2) return setFormError(t.errName);
    if (!/^[+\d][\d\s()/.-]{5,}$/.test(phone.trim())) return setFormError(t.errPhone);
    if (email.trim() && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email.trim())) return setFormError(t.errEmail);
    if (message.trim().length < 5) return setFormError(t.errMessage);
    setSending(true);
    try {
      const result = await sendInquiry({ business_slug: SUN_SLUG, name, phone, email, service, message, website: '' });
      if (result?.success) setSent(true);
      else setFormError(result?.error || t.errSend);
    } catch (e) {
      const err = e as Error & { status?: number };
      setFormError(err.status ? err.message || t.errSend : t.errNet);
    } finally {
      setSending(false);
    }
  };

  const tel = profile.phone ? `tel:${profile.phone.replace(/[^\d+]/g, '')}` : '';
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <V cls={`${CARD} p-6`}>
          <V cls="flex flex-row items-center gap-4">
            <V cls={`h-20 w-20 items-center justify-center overflow-hidden rounded-2xl ${logoUrl && !logoFailed ? '' : 'bg-white/[0.06]'}`}>
              {logoUrl && !logoFailed ? <Image source={{ uri: logoUrl }} style={{ width: '100%', height: '100%' }} resizeMode="contain" onError={() => setLogoFailed(true)} /> : <T cls="text-sm font-bold text-slate-200">{initials}</T>}
            </V>
            <V cls="min-w-0 flex-1">
              <T cls="text-2xl font-black text-white">{profile.name}</T>
              <T cls="text-xs font-medium text-amber-400/90">{lang === 'en' && profile.category === CATEGORY_NAME ? categoryLabel('solarni-sistemi', 'en') : profile.category}</T>
            </V>
          </V>
          <V cls="mt-6 gap-2 border-t border-white/5 pt-4">
            {profile.address || profile.city ? <V cls="flex flex-row items-center gap-2"><Icon name="mapPin" size={16} color="#fbbf24" /><T cls="flex-1 text-sm text-gray-300">{[profile.address, profile.city].filter(Boolean).join(', ')}</T></V> : null}
            {profile.phone ? <V cls="flex flex-row items-center gap-2"><Icon name="phone" size={16} color="#fbbf24" /><T cls="text-sm text-gray-300">{profile.phone}</T></V> : null}
            {profile.work_days.length > 0 && profile.work_start ? (
              <V cls="flex flex-row items-center gap-2">
                <Icon name="clock" size={16} color="#fbbf24" />
                <T cls="flex-1 text-sm text-gray-400">{workDaysText(profile.work_days, lang === 'en')}: {profile.work_start} – {profile.work_end}</T>
              </V>
            ) : null}
          </V>
        </V>

        <V cls="mt-10">
          <T cls="mb-4 text-xl font-extrabold text-white">{t.services}</T>
          {!loaded ? <V cls={`h-32 ${CARD}`} /> : services.length === 0 ? (
            <V cls={`${CARD} p-6`}><T cls="text-sm text-gray-400">{t.noServices}</T></V>
          ) : (
            <V cls="gap-4">
              {services.map((item) => {
                const price = formatServicePrice(item);
                return (
                  <V key={item.id} cls={`${CARD} p-5`}>
                    <T cls="text-lg font-bold text-white">{item.name}</T>
                    {item.description ? <T cls="mt-2 text-xs leading-relaxed text-gray-400">{item.description}</T> : null}
                    <T cls="mb-4 mt-3 text-xs text-amber-400">
                      {item.duration ? `${t.duration}: ${item.duration}` : ''}{item.duration && price ? ' · ' : ''}{price ? `${t.price}: ${price}` : ''}
                    </T>
                    <P onPress={() => { setService(item.name); scroll.current?.scrollTo({ y: formY.current - 16, animated: true }); }} cls="self-start rounded-xl border border-amber-500/30 px-4 py-2">
                      <T cls="text-xs font-bold text-amber-400">{t.askService}</T>
                    </P>
                  </V>
                );
              })}
            </V>
          )}
        </V>

        <V cls={`mt-10 ${CARD} p-6`} onLayout={(e) => { formY.current = e.nativeEvent.layout.y; }}>
          <T cls="text-xl font-extrabold text-white">{t.formTitle}</T>
          <T cls="mb-5 mt-2 text-xs leading-relaxed text-gray-400">{t.formText}</T>
          {sent ? (
            <V cls="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5"><T cls="text-sm text-emerald-300">{t.thanks(profile.name)}</T></V>
          ) : (
            <>
              <V cls="gap-4">
                <Input cls={INPUT} placeholder={t.name} maxLength={100} value={name} onChangeText={setName} />
                <Input cls={INPUT} placeholder={t.phone} maxLength={40} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
                <Input cls={INPUT} placeholder={t.email} maxLength={120} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
                {services.length > 0 ? (
                  <Select label={t.service} value={service} onChange={setService} placeholder={t.pickService} cls={INPUT} textCls="text-base text-white"
                    options={[{ value: '', label: t.pickService }, ...services.map((s) => ({ value: s.name, label: s.name }))]} />
                ) : <Input cls={INPUT} placeholder={t.service} maxLength={150} value={service} onChangeText={setService} />}
                <Input cls={`${INPUT} min-h-[110px]`} multiline textAlignVertical="top" maxLength={2000} placeholder={t.message} value={message} onChangeText={setMessage} />
              </V>
              {formError ? <V cls="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3"><T cls="text-xs text-red-300">{formError}</T></V> : null}
              <V cls="mt-5 flex flex-row flex-wrap gap-3">
                <P disabled={sending} onPress={submit} cls={`rounded-2xl bg-amber-600 px-6 py-3 ${sending ? 'opacity-60' : ''}`}><T cls="text-xs font-bold text-white">{sending ? t.sending : t.send}</T></P>
                {tel ? <P onPress={() => Linking.openURL(tel)} cls="rounded-2xl border border-white/10 px-6 py-3"><T cls="text-xs font-bold text-white">{t.call} {profile.phone}</T></P> : null}
              </V>
            </>
          )}
        </V>
      </ScrollView>
    </View>
  );
}
