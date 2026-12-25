import React, { useEffect, useState } from 'react';
import { HIDE_PRICING } from '../src/store';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import Icon from '../src/Icon';
import { AppHeader } from '../src/chrome';
import { Input, P, T, V, useC } from '../src/ui';
import { useLang, useT } from '../src/lang';
import { supabase } from '../src/supabase';
import { SITE } from '../src/theme';
import { CATALOG_CATEGORIES, categoryText } from '../src/shared/catalog';

// Registracija firme: prepisano iz app/registracija/page.tsx (isti API /api/register-business).
const TEXT = {
  bs: {
    error: 'Došlo je do greške prilikom registracije.', created: 'Nalog je kreiran!',
    confirm: 'Potvrdite e-mail adresu preko linka koji smo vam poslali, a zatim se prijavite i podesite svoju stranicu: usluge, cijene, radno vrijeme i logo.',
    login: 'Prijavite se u panel', back: 'Nazad na početnu', title: 'Registrujte svoj biznis',
    sub: HIDE_PRICING ? 'Panel vam se otvara odmah nakon registracije, a prvih 30 dana je besplatno.' : 'Panel vam se otvara odmah nakon registracije, a prvih 30 dana je besplatno. Paket birate i plaćate kasnije, kad se odlučite.',
    owner: 'Ime i prezime', business: 'Naziv biznisa', businessPh: 'npr. Frizerski salon Ana', city: 'Grad', phone: 'Telefon', category: 'Djelatnost',
    pickCategory: 'Izaberite djelatnost', password: 'Lozinka', passwordPh: 'Najmanje 6 znakova', email: 'E-mail',
    need: { owner: 'Upišite ime i prezime.', business: 'Upišite naziv biznisa.', category: 'Izaberite djelatnost.', email: 'Upišite e-mail.', password: 'Lozinka mora imati najmanje 6 znakova.' }, creating: 'Kreiranje naloga...', create: 'Kreiraj nalog',
  },
  en: {
    error: 'Something went wrong during sign-up.', created: 'Your account is created!',
    confirm: 'Confirm your email address using the link we sent you, then log in and set up your page: services, prices, working hours and logo.',
    login: 'Log in to the panel', back: 'Back to home', title: 'Register your business',
    sub: HIDE_PRICING ? 'Your panel opens right after sign-up, and the first 30 days are free.' : 'Your panel opens right after sign-up, and the first 30 days are free. You choose and pay for a plan later, when you decide.',
    owner: 'Full name', business: 'Business name', businessPh: "e.g. Anna's Hair Salon", city: 'City', phone: 'Phone', category: 'Category',
    pickCategory: 'Choose a category', password: 'Password', passwordPh: 'At least 6 characters', email: 'Email',
    need: { owner: 'Enter your full name.', business: 'Enter the business name.', category: 'Choose a category.', email: 'Enter your email.', password: 'The password must have at least 6 characters.' }, creating: 'Creating account...', create: 'Create account',
  },
};
const field = 'w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-base text-white';
const Label = ({ children }: { children: React.ReactNode }) => <T cls="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{children}</T>;

export default function Registracija() {
  const col = useC();
  const { lang } = useLang();
  const t = useT(TEXT);
  const [ownerName, setOwnerName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [success, setSuccess] = useState(false);
  // Već prijavljen (npr. Google): e-mail je njegov, lozinka ne treba.
  const [signedInEmail, setSignedInEmail] = useState('');
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      const e = data.session?.user?.email;
      if (alive && e) { setSignedInEmail(e); setEmail(e); }
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const handleSignup = async () => {
    const missing = !ownerName.trim() ? t.need.owner : !businessName.trim() ? t.need.business : !category ? t.need.category
      : !email.trim() ? t.need.email : !signedInEmail && password.length < 6 ? t.need.password : '';
    if (missing) { setErrorMsg(missing); return; }
    setLoading(true); setErrorMsg('');
    try {
      // Već prijavljen (npr. Google nalog bez lozinke): server prihvata nalog po prijavi.
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const response = await fetch(`${SITE}/api/register-business`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ ownerName, businessName, email, password: signedInEmail ? password || `g-${Date.now()}-session` : password, phone, city, category }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || t.error);
      if (!result.needsEmailConfirmation) {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (!signInError || result.existingAccount && token) { router.replace('/panel?dobrodoslica=1' as any); return; }
      }
      setSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.message || t.error);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <View style={{ flex: 1, backgroundColor: col('#030712') }}>
        <AppHeader back />
        <V cls="flex-1 justify-center px-4 py-12">
          <V cls="space-y-5 rounded-[28px] border border-emerald-500/30 bg-[#080d1c]/90 p-8 items-center">
            <V cls="h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10"><T cls="text-2xl text-emerald-400">✓</T></V>
            <T display cls="text-center text-2xl font-extrabold text-white">{t.created}</T>
            <T cls="text-center text-sm leading-relaxed text-slate-400">{t.confirm}</T>
            <P onPress={() => router.replace('/profil')} cls="w-full items-center rounded-xl bg-blue-600 py-3.5"><T cls="text-sm font-bold text-white">{t.login}</T></P>
            <P onPress={() => router.replace('/')}><T cls="text-xs text-slate-500">{t.back}</T></P>
          </V>
        </V>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: col('#030712') }}>
      <AppHeader back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingVertical: 32 }} keyboardShouldPersistTaps="handled">
          <V cls="rounded-[28px] border border-white/10 bg-[#080d1c]/90 p-8">
            <V cls="mb-8">
              <T display cls="mb-2 text-2xl font-extrabold tracking-tight text-white">{t.title}</T>
              <T cls="text-sm text-slate-400">{t.sub}</T>
            </V>
            <V cls="space-y-4">
              <V><Label>{t.owner}</Label><Input value={ownerName} onChangeText={setOwnerName} autoComplete="name" cls={field} /></V>
              <V><Label>{t.business}</Label><Input value={businessName} onChangeText={setBusinessName} placeholder={t.businessPh} cls={field} /></V>
              <V cls="flex flex-row gap-4">
                <V cls="flex-1"><Label>{t.city}</Label><Input value={city} onChangeText={setCity} placeholder="Mostar" cls={field} /></V>
                <V cls="flex-1"><Label>{t.phone}</Label><Input value={phone} onChangeText={setPhone} placeholder="061 123 456" keyboardType="phone-pad" cls={field} /></V>
              </V>
              <V>
                <Label>{t.category}</Label>
                <V cls="flex flex-row flex-wrap gap-2">
                  {CATALOG_CATEGORIES.map((c) => (
                    <P key={c.slug} onPress={() => setCategory(c.slug)} cls={`rounded-xl border px-3 py-2.5 ${category === c.slug ? 'border-blue-500 bg-blue-600' : 'border-white/10 bg-[#0b0f19]'}`}>
                      <T cls={`text-sm font-semibold ${category === c.slug ? 'text-white' : 'text-slate-300'}`}>{categoryText(c, lang).short}</T>
                    </P>
                  ))}
                </V>
              </V>
              <V><Label>{t.email}</Label><Input value={email} onChangeText={setEmail} editable={!signedInEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" cls={`${field} ${signedInEmail ? 'opacity-60' : ''}`} /></V>
              {signedInEmail ? null : <V>
                <Label>{t.password}</Label>
                <V cls="relative">
                  <Input value={password} onChangeText={setPassword} secureTextEntry={!show} placeholder={t.passwordPh} autoComplete="new-password" cls={`${field} pr-12`} />
                  <Pressable onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 12, top: 15 }} hitSlop={10}><Icon name="eye" size={20} color="#94a3b8" /></Pressable>
                </V>
              </V>}
              {errorMsg ? <T cls="text-sm text-red-400">{errorMsg}</T> : null}
              <P onPress={handleSignup} disabled={loading} cls={`mt-2 w-full items-center rounded-xl bg-blue-600 py-4 ${loading ? 'opacity-50' : ''}`}>
                <T cls="text-sm font-bold text-white">{loading ? t.creating : t.create}</T>
              </P>
            </V>
          </V>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
