import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import Image from '../../src/CImage';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon, { type IconName } from '../../src/Icon';
import { Input, P, T, V, LG, useC } from '../../src/ui';
import { Rise, SheetModal } from '../../src/motion';
import { useLang, useT } from '../../src/lang';
import { APP_LANGS } from '../../src/i18n';
import { useAuth } from '../../src/auth';
import { supabase } from '../../src/supabase';
import { signOutEverywhere } from '../../src/push';
import { SITE } from '../../src/theme';
import AuthForm from '../../src/AuthForm';
import { authErrorText } from '../../src/shared/authErrors';
import { contactName, contactPhone, isValidName, isValidPhone, normalizePhone } from '../../src/shared/customerContact';
import ThemeSwitch from '../../src/ThemeSwitch';
import { useBarSpace } from '../../src/BottomBar';

// Moj profil: prepisano iz app/profil/page.tsx (podaci, e-mail, lozinka, jezik, brisanje računa, odjava).
const TEXT = {
  bs: {
    total: 'Ukupno termina', done: 'Završenih', cancelled: 'Otkazanih',
    edit: 'Uredi profil', editSub: 'Ime i broj telefona', name: 'Ime i prezime', phone: 'Broj telefona',
    email: 'E-mail', emailSub: 'Promjena e-mail adrese', newEmail: 'Novi e-mail',
    password: 'Lozinka', passwordSub: 'Promjena lozinke', newPassword: 'Nova lozinka', repeat: 'Ponovi lozinku',
    save: 'Spremi', saving: 'Spremam...', saved: 'Spremljeno.', badName: 'Unesite ime i prezime.', badPhone: 'Unesite ispravan broj telefona.',
    emailSent: 'Poslali smo link na novi e-mail. Promjena važi kad ga otvorite.',
    short: 'Lozinka mora imati najmanje 6 znakova.', mismatch: 'Lozinke se ne poklapaju.',
    myBookings: 'Moji termini', favorites: 'Omiljene firme', news: 'Obavijesti firmi', panel: 'Moj panel', panelSub: 'Upravljanje firmom', schedule: 'Moj raspored', scheduleSub: 'Termini i zarada (uposlenik)',
    language: 'Jezik', terms: 'Uslovi korištenja', privacy: 'Privatnost', contact: 'Pomoć i kontakt',
    delete: 'Brisanje računa', deleteSub: 'Trajno briše vaš račun', deleteTitle: 'Obrisati račun?',
    deleteText: 'Vaš račun se trajno briše i više se nećete moći prijaviti. Termini koje ste zakazali ostaju zabilježeni kod firmi.',
    deleteConfirm: 'Da, obriši račun', deleting: 'Brišem...', cancel: 'Odustani',
    logout: 'Odjavi se', failed: 'Nije uspjelo. Pokušajte ponovo.', guest: 'Korisnik',
    changePhoto: 'Promijeni sliku', removePhoto: 'Ukloni sliku', uploading: 'Šaljem sliku...',
  },
  en: {
    total: 'Total bookings', done: 'Completed', cancelled: 'Cancelled',
    edit: 'Edit profile', editSub: 'Name and phone number', name: 'Full name', phone: 'Phone number',
    email: 'Email', emailSub: 'Change email address', newEmail: 'New email',
    password: 'Password', passwordSub: 'Change password', newPassword: 'New password', repeat: 'Repeat password',
    save: 'Save', saving: 'Saving...', saved: 'Saved.', badName: 'Enter your full name.', badPhone: 'Enter a valid phone number.',
    emailSent: 'We sent a link to the new email. The change applies once you click it.',
    short: 'Password must have at least 6 characters.', mismatch: 'Passwords do not match.',
    myBookings: 'My bookings', favorites: 'Favourite businesses', news: 'Business notices', panel: 'My panel', panelSub: 'Manage your business', schedule: 'My schedule', scheduleSub: 'Bookings and earnings (staff)',
    language: 'Language', terms: 'Terms of use', privacy: 'Privacy', contact: 'Help and contact',
    delete: 'Delete account', deleteSub: 'Permanently deletes your account', deleteTitle: 'Delete your account?',
    deleteText: 'Your account is permanently deleted and you will not be able to sign in again. Bookings you made stay recorded with the businesses.',
    deleteConfirm: 'Yes, delete account', deleting: 'Deleting...', cancel: 'Cancel',
    logout: 'Log out', failed: 'Something went wrong. Please try again.', guest: 'User',
    changePhoto: 'Change photo', removePhoto: 'Remove photo', uploading: 'Uploading...',
  },
};

type Stats = { total: number; completed: number; cancelled: number; owner: boolean; employee?: boolean };
type Panel = '' | 'edit' | 'email' | 'password';
const field = 'h-12 w-full rounded-xl border border-white/10 bg-[#050913] px-4 text-[15px] text-white';

function Row({ icon, label, sub, onPress, danger, open, first }: { icon: IconName; label: string; sub?: string; onPress: () => void; danger?: boolean; open?: boolean; first?: boolean }) {
  return (
    <P onPress={onPress} cls={`flex w-full items-center gap-3 px-4 py-3.5 ${first ? '' : 'border-t border-white/[0.06]'}`}>
      <V cls={`h-10 w-10 shrink-0 items-center justify-center rounded-xl ${danger ? 'bg-red-500/10' : 'bg-white/[0.05]'}`}>
        <Icon name={icon} size={20} color={danger ? '#fca5a5' : '#93c5fd'} />
      </V>
      <V cls="min-w-0 flex-1">
        <T cls={`text-[15px] font-semibold ${danger ? 'text-red-300' : 'text-white'}`}>{label}</T>
        {sub ? <T cls="text-xs text-slate-400" numberOfLines={1}>{sub}</T> : null}
      </V>
      <T cls="text-lg text-slate-500" style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>›</T>
    </P>
  );
}
const Card = ({ children }: { children: React.ReactNode }) => <V cls="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0b1020]">{children}</V>;

export default function Profil() {
  const barSpace = useBarSpace();
  const col = useC();
  const t = useT(TEXT);
  const { lang, appLang, setLang } = useLang();
  const { user, session, ready } = useAuth();
  const insets = useSafeAreaInsets();
  const [stats, setStats] = useState<Stats | null>(null);
  const [open, setOpen] = useState<Panel>('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ tone: 'ok' | 'err'; text: string; at: Panel | 'delete' | 'photo' } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const token = session?.access_token || '';

  useEffect(() => {
    if (!user) return;
    setName(contactName(user.user_metadata));
    setPhone(contactPhone(user.user_metadata));
  }, [user]);

  useFocusEffect(useCallback(() => {
    if (!user || !token) return;
    const key = `profile-stats:${user.id}`;
    AsyncStorage.getItem(key).then((v) => { if (v) try { setStats(JSON.parse(v)); } catch {} }).catch(() => {});
    fetch(`${SITE}/api/nalog/profil`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json()).then((json) => { if (json.success) { setStats(json.data); AsyncStorage.setItem(key, JSON.stringify(json.data)).catch(() => {}); } })
      .catch(() => {});
  }, [user, token]));

  const toggle = (p: Panel) => { setNote(null); setOpen((cur) => (cur === p ? '' : p)); };

  const uploadPhoto = async () => {
    const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (pick.canceled || !pick.assets?.[0]) return;
    setBusy('photo'); setNote(null);
    try {
      const small = await ImageManipulator.manipulateAsync(pick.assets[0].uri, [{ resize: { width: 320, height: 320 } }], { compress: 0.86, format: ImageManipulator.SaveFormat.JPEG });
      const form = new FormData();
      form.append('avatar', { uri: small.uri, name: 'avatar.jpg', type: 'image/jpeg' } as any);
      const res = await fetch(`${SITE}/api/nalog/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || t.failed);
      await supabase.auth.refreshSession();
    } catch (err) {
      setNote({ tone: 'err', text: err instanceof Error ? err.message : t.failed, at: 'photo' });
    } finally {
      setBusy('');
    }
  };
  const removePhoto = async () => {
    setBusy('photo');
    try {
      const res = await fetch(`${SITE}/api/nalog/avatar`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || t.failed);
      await supabase.auth.refreshSession();
    } catch (err) {
      setNote({ tone: 'err', text: err instanceof Error ? err.message : t.failed, at: 'photo' });
    } finally {
      setBusy('');
    }
  };
  const saveProfile = async () => {
    setBusy('edit');
    if (!isValidName(name)) { setBusy(''); return setNote({ tone: 'err', text: t.badName, at: 'edit' }); }
    if (phone.trim() && !isValidPhone(phone)) { setBusy(''); return setNote({ tone: 'err', text: t.badPhone, at: 'edit' }); }
    const { error } = await supabase.auth.updateUser({ data: { poslo_name: name.trim(), full_name: name.trim(), phone: normalizePhone(phone) } });
    setBusy('');
    if (error) return setNote({ tone: 'err', text: authErrorText(error, lang, t.failed), at: 'edit' });
    setNote({ tone: 'ok', text: t.saved, at: 'edit' });
  };
  const saveEmail = async () => {
    setBusy('email');
    const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${SITE}/nalog` });
    setBusy('');
    if (error) return setNote({ tone: 'err', text: authErrorText(error, lang, t.failed), at: 'email' });
    setEmail('');
    setNote({ tone: 'ok', text: t.emailSent, at: 'email' });
  };
  const savePassword = async () => {
    if (pw.length < 6) return setNote({ tone: 'err', text: t.short, at: 'password' });
    if (pw !== pw2) return setNote({ tone: 'err', text: t.mismatch, at: 'password' });
    setBusy('password');
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy('');
    if (error) return setNote({ tone: 'err', text: authErrorText(error, lang, t.failed), at: 'password' });
    setPw(''); setPw2('');
    setNote({ tone: 'ok', text: t.saved, at: 'password' });
  };
  const deleteAccount = async () => {
    setBusy('delete');
    try {
      const res = await fetch(`${SITE}/api/nalog/profil`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || t.failed);
      await signOutEverywhere();
      setConfirmDelete(false);
      router.navigate('/');
    } catch (err) {
      setConfirmDelete(false);
      setNote({ tone: 'err', text: err instanceof Error ? err.message : t.failed, at: 'delete' });
    } finally {
      setBusy('');
    }
  };
  const logout = async () => {
    setBusy('logout');
    await signOutEverywhere();
    setBusy('');
    router.navigate('/');
  };

  if (!ready) return <V cls="flex-1 items-center justify-center bg-[#030712]"><ActivityIndicator color={col('#3b82f6')} /></V>;
  if (!user) {
    return (
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: col('#050a18') }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 32, paddingBottom: barSpace + 24 }} keyboardShouldPersistTaps="handled">
          <AuthForm />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const displayName = name || user.email?.split('@')[0] || t.guest;
  const ownPhoto = String(user.user_metadata?.poslo_avatar || '');
  const photo = ownPhoto || String(user.user_metadata?.avatar_url || user.user_metadata?.picture || '');
  const initials = displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('') || 'P';
  const Note = ({ at }: { at: Panel | 'delete' | 'photo' }) => (note && note.at === at ? <T cls={`text-sm ${note.tone === 'ok' ? 'text-emerald-300' : 'text-red-300'}`}>{note.text}</T> : null);
  const SaveBtn = ({ k, onPress }: { k: string; onPress: () => void }) => (
    <P onPress={onPress} disabled={busy !== ''} cls={`h-12 w-full items-center justify-center rounded-xl bg-blue-600 ${busy !== '' ? 'opacity-50' : ''}`}><T cls="text-sm font-bold text-white">{busy === k ? t.saving : t.save}</T></P>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: col('#030712') }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 28, paddingBottom: barSpace + 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Rise><V cls="items-center pb-2">
          <Pressable onPress={uploadPhoto} disabled={busy !== ''} style={{ width: 96, height: 96 }}>
            {photo ? (
              <Image source={{ uri: photo }} style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: 'rgba(255,255,255,0.1)' }} />
            ) : (
              <LG colors={['#3b82f6', '#9333ea']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' }}>
                <T cls="text-3xl font-black text-white">{initials}</T>
              </LG>
            )}
            <V cls="absolute bottom-0 right-0 h-8 w-8 items-center justify-center rounded-full border-2 border-[#030712] bg-blue-600">
              {busy === 'photo' ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="plus" size={16} color="#fff" />}
            </V>
          </Pressable>
          <T display cls="mt-4 text-2xl font-extrabold tracking-tight text-white">{displayName}</T>
          <T cls="mt-1 text-sm text-slate-400">{user.email}</T>
          <V cls="mt-2 flex flex-row items-center gap-3">
            <P onPress={uploadPhoto} disabled={busy !== ''}><T cls="text-xs font-semibold text-blue-300">{busy === 'photo' ? t.uploading : t.changePhoto}</T></P>
            {ownPhoto ? <><T cls="text-xs text-slate-600">·</T><P onPress={removePhoto} disabled={busy !== ''}><T cls="text-xs font-semibold text-slate-400">{t.removePhoto}</T></P></> : null}
          </V>
          <V cls="mt-2"><Note at="photo" /></V>
        </V></Rise>

        <Rise delay={60}><V cls="flex flex-row overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0b1020]">
          {[
            { v: stats?.total, l: t.total, c: 'text-blue-300' },
            { v: stats?.completed, l: t.done, c: 'text-emerald-300' },
            { v: stats?.cancelled, l: t.cancelled, c: 'text-slate-300' },
          ].map((s, i) => (
            <V key={i} cls={`flex-1 items-center px-2 py-4 ${i ? 'border-l border-white/[0.06]' : ''}`}>
              <T cls={`text-2xl font-black ${s.c}`}>{s.v ?? '–'}</T>
              <T cls="mt-1 text-center text-[11px] leading-tight text-slate-400">{s.l}</T>
            </V>
          ))}
        </V></Rise>

        {stats?.owner ? (
          <P onPress={() => router.push('/panel')} cls="overflow-hidden rounded-3xl border border-blue-500/30">
            <LG colors={['rgba(37,99,235,0.2)', 'rgba(124,58,237,0.15)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 16 }}>
              <V cls="h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600"><Icon name="dashboard" size={20} color="#fff" /></V>
              <V cls="min-w-0 flex-1">
                <T cls="text-[15px] font-bold text-white">{t.panel}</T>
                <T cls="text-xs text-blue-200/80">{t.panelSub}</T>
              </V>
              <T cls="text-lg text-blue-200">›</T>
            </LG>
          </P>
        ) : null}

        {stats?.employee ? (
          <P onPress={() => router.push('/uposlenik')} cls="flex-row items-center gap-3 rounded-3xl border border-violet-500/30 bg-violet-500/10 px-4 py-4">
            <V cls="h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600"><Icon name="calendar" size={20} color="#fff" /></V>
            <V cls="min-w-0 flex-1">
              <T cls="text-[15px] font-bold text-white">{t.schedule}</T>
              <T cls="text-xs text-violet-200/80">{t.scheduleSub}</T>
            </V>
            <T cls="text-lg text-violet-200">›</T>
          </P>
        ) : null}

        <Card>
          <Row first icon="user" label={t.edit} sub={t.editSub} onPress={() => toggle('edit')} open={open === 'edit'} />
          {open === 'edit' ? (
            <V cls="space-y-3 px-4 pb-4 pt-1">
              <Input cls={field} value={name} onChangeText={setName} placeholder={t.name} autoComplete="name" />
              <Input cls={field} value={phone} onChangeText={setPhone} placeholder={t.phone} keyboardType="phone-pad" autoComplete="tel" />
              <Note at="edit" />
              <SaveBtn k="edit" onPress={saveProfile} />
            </V>
          ) : null}
          <Row icon="mail" label={t.email} sub={user.email || t.emailSub} onPress={() => toggle('email')} open={open === 'email'} />
          {open === 'email' ? (
            <V cls="space-y-3 px-4 pb-4 pt-1">
              <Input cls={field} value={email} onChangeText={setEmail} placeholder={t.newEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
              <Note at="email" />
              <SaveBtn k="email" onPress={saveEmail} />
            </V>
          ) : null}
          <Row icon="shield" label={t.password} sub={t.passwordSub} onPress={() => toggle('password')} open={open === 'password'} />
          {open === 'password' ? (
            <V cls="space-y-3 px-4 pb-4 pt-1">
              <Input cls={field} value={pw} onChangeText={setPw} placeholder={t.newPassword} secureTextEntry autoComplete="new-password" />
              <Input cls={field} value={pw2} onChangeText={setPw2} placeholder={t.repeat} secureTextEntry autoComplete="new-password" />
              <Note at="password" />
              <SaveBtn k="password" onPress={savePassword} />
            </V>
          ) : null}
        </Card>

        <Card>
          <V cls="px-4 py-4"><ThemeSwitch lang={lang} /></V>
        </Card>

        <Card>
          <Row first icon="calendar" label={t.myBookings} onPress={() => router.navigate('/termini')} />
          <Row icon="fav" label={t.favorites} onPress={() => router.push('/omiljene')} />
          <Row icon="bell" label={t.news} onPress={() => router.push('/obavijesti')} />
          <V cls="flex flex-row items-center gap-3 border-t border-white/[0.06] px-4 py-3">
            <V cls="h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05]"><Icon name="message" size={20} color="#93c5fd" /></V>
            <T cls="flex-1 text-[15px] font-semibold text-white">{t.language}</T>
            <V cls="flex flex-row rounded-xl bg-white/[0.05] p-1">
              {APP_LANGS.map(({ code: l, label }) => (
                <P key={l} onPress={() => setLang(l)} cls={`h-8 w-10 items-center justify-center rounded-lg ${appLang === l ? 'bg-blue-600' : ''}`}>
                  <T cls={`text-xs font-bold ${appLang === l ? 'text-white' : 'text-slate-400'}`}>{label}</T>
                </P>
              ))}
            </V>
          </V>
        </Card>

        <Card>
          <Row first icon="check" label={t.terms} onPress={() => router.push('/uslovi')} />
          <Row icon="shield" label={t.privacy} onPress={() => router.push('/privatnost')} />
          <Row icon="mail" label={t.contact} onPress={() => router.push('/kontakt')} />
        </Card>

        <Card>
          <Row first icon="close" label={t.delete} sub={t.deleteSub} danger onPress={() => { setNote(null); setConfirmDelete(true); }} />
        </Card>
        <Note at="delete" />

        <P onPress={logout} disabled={busy !== ''} cls={`h-14 w-full items-center justify-center rounded-2xl border border-red-500/25 bg-red-500/[0.06] ${busy !== '' ? 'opacity-50' : ''}`}>
          <T cls="text-[15px] font-bold text-red-300">{t.logout}</T>
        </P>
      </ScrollView>

      <SheetModal visible={confirmDelete} dim={0.7} fill="#0a0f1e" onClose={() => setConfirmDelete(false)}>
          <V cls="w-full rounded-t-[28px] border border-white/10 bg-[#0a0f1e] p-6" style={{ paddingBottom: 24 + insets.bottom }}>
            <T display cls="text-xl font-extrabold text-white">{t.deleteTitle}</T>
            <T cls="mt-2 text-sm leading-relaxed text-slate-400">{t.deleteText}</T>
            <V cls="mt-6 space-y-2">
              <P onPress={deleteAccount} disabled={busy !== ''} cls={`h-12 w-full items-center justify-center rounded-xl bg-red-600 ${busy !== '' ? 'opacity-50' : ''}`}><T cls="text-sm font-bold text-white">{busy === 'delete' ? t.deleting : t.deleteConfirm}</T></P>
              <P onPress={() => setConfirmDelete(false)} cls="h-12 w-full items-center justify-center rounded-xl border border-white/10"><T cls="text-sm font-semibold text-slate-200">{t.cancel}</T></P>
            </V>
          </V>
      </SheetModal>
    </KeyboardAvoidingView>
  );
}
