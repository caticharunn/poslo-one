import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import Image from './CImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Icon, { type IconName } from './Icon';
import { P, T, V } from './ui';
import { useLang, useT } from './lang';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { SITE } from './theme';
import { useMode } from './mode';

// Zaglavlje, donja traka i meni "Više": prepisano iz components/app/AppChrome.tsx.

const TEXT = {
  bs: {
    home: 'Početna', bookings: 'Termini', profile: 'Profil', more: 'Više', back: 'Nazad',
    panel: 'Moj panel', panelSub: 'Za vlasnike firmi', business: 'Za firme', about: 'O nama', faq: 'Česta pitanja',
    contact: 'Kontakt', privacy: 'Privatnost', terms: 'Uslovi korištenja', close: 'Zatvori',
  },
  en: {
    home: 'Home', bookings: 'Bookings', profile: 'Profile', more: 'More', back: 'Back',
    panel: 'My panel', panelSub: 'For business owners', business: 'For businesses', about: 'About', faq: 'FAQ',
    contact: 'Contact', privacy: 'Privacy', terms: 'Terms of use', close: 'Close',
  },
};

const LOGO = require('../assets/logo.png');
// Svijetla tema: puni znak na tamnom zaobljenom kvadratu (ikona aplikacije), kao na webu.
const LOGO_LIGHT = require('../assets/logo-light.png');

export function AppHeader({ back = false }: { back?: boolean }) {
  const insets = useSafeAreaInsets();
  const t = useT(TEXT);
  const { lang, setLang } = useLang();
  const { resolved } = useMode();
  return (
    <V cls="border-b border-white/[0.06] bg-[#030712]/95" style={{ paddingTop: insets.top }}>
      <V cls="flex h-14 items-center gap-2 px-3">
        {back ? (
          <>
            <P onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel={t.back} cls="flex h-10 w-10 items-center justify-center rounded-full">
              <Icon name="back" size={24} color="#ffffff" />
            </P>
            <V cls="flex items-center gap-2">
              <Image source={resolved === 'light' ? LOGO_LIGHT : LOGO} style={{ width: 26, height: 26 }} />
              <T cls="text-[16px] font-extrabold tracking-tight text-white">POSLO ONE</T>
            </V>
          </>
        ) : (
          <V cls="flex items-center gap-2 pl-1">
            <Image source={resolved === 'light' ? LOGO_LIGHT : LOGO} style={{ width: 30, height: 30 }} />
            <T cls="text-[17px] font-extrabold tracking-tight text-white">POSLO ONE</T>
          </V>
        )}
        <V cls="ml-auto flex rounded-xl border border-white/10 bg-white/[0.04] p-1">
          {(['bs', 'en'] as const).map((l) => (
            <P key={l} onPress={() => setLang(l)} cls={`h-7 w-9 items-center justify-center rounded-lg ${lang === l ? 'bg-blue-600' : ''}`}>
              <T cls={`text-[11px] font-bold ${lang === l ? 'text-white' : 'text-slate-400'}`}>{l.toUpperCase()}</T>
            </P>
          ))}
        </V>
      </V>
    </V>
  );
}

// Meni "Više" otvara se iz donje trake.
const MoreCtx = createContext<{ open: boolean; setOpen: (v: boolean) => void }>({ open: false, setOpen: () => {} });
export const useMore = () => useContext(MoreCtx);

export function MoreProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <MoreCtx.Provider value={{ open, setOpen }}>{children}</MoreCtx.Provider>;
}

export function TabBar({ state, navigation }: { state: { index: number; routes: { name: string; key: string }[] }; navigation: any }) {
  const insets = useSafeAreaInsets();
  const t = useT(TEXT);
  const { open, setOpen } = useMore();
  const current = state.routes[state.index]?.name;
  const paths: Record<string, '/' | '/termini' | '/profil'> = { index: '/', termini: '/termini', profil: '/profil' };
  const tabs: { key: string; label: string; icon: IconName; route?: string }[] = [
    { key: 'home', label: t.home, icon: 'home', route: 'index' },
    { key: 'bookings', label: t.bookings, icon: 'calendar', route: 'termini' },
    { key: 'profile', label: t.profile, icon: 'user', route: 'profil' },
    { key: 'more', label: t.more, icon: 'grid' },
  ];
  return (
    <V cls="border-t border-white/[0.07] bg-[#060a16]" style={{ paddingBottom: insets.bottom }}>
      <V cls="flex h-16 flex-row">
        {tabs.map((tab) => {
          const active = tab.route ? !open && current === tab.route : open;
          return (
            <P
              key={tab.key}
              cls="flex-1 flex-col items-center justify-center gap-0.5"
              pressedCls="opacity-70"
              onPress={() => {
                if (!tab.route) return setOpen(!open);
                setOpen(false);
                router.navigate(paths[tab.route]);
              }}
            >
              <V cls={`flex h-8 w-14 items-center justify-center rounded-full ${active ? 'bg-blue-500/15' : ''}`}>
                <Icon name={tab.icon} size={22} color={active ? '#93c5fd' : '#94a3b8'} />
              </V>
              <T cls={`text-[11px] font-semibold ${active ? 'text-white' : 'text-slate-400'}`}>{tab.label}</T>
            </P>
          );
        })}
      </V>
    </V>
  );
}

export function MoreSheet() {
  const t = useT(TEXT);
  const insets = useSafeAreaInsets();
  const { open, setOpen } = useMore();
  const { user } = useAuth();
  const [notOwner, setNotOwner] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!user) return setNotOwner(false);
    supabase.from('profiles').select('business_id').eq('id', user.id).maybeSingle()
      .then(({ data }) => setNotOwner(!data?.business_id), () => {});
  }, [user]);

  useEffect(() => {
    Animated.timing(slide, { toValue: open ? 1 : 0, duration: 240, useNativeDriver: true }).start();
  }, [open, slide]);

  const links: { label: string; icon: IconName; sub?: string; go: () => void }[] = [
    ...(notOwner ? [] : [{ label: t.panel, sub: t.panelSub, icon: 'dashboard' as IconName, go: () => router.push('/panel') }]),
    { label: t.business, icon: 'building', go: () => router.push('/za-firme') },
    { label: t.about, icon: 'users', go: () => router.push('/o-nama') },
    { label: t.faq, icon: 'message', go: () => router.push('/faq') },
    { label: t.privacy, icon: 'shield', go: () => router.push('/privatnost') },
    { label: t.terms, icon: 'check', go: () => router.push('/uslovi') },
    { label: t.contact, icon: 'mail', go: () => router.push('/kontakt') },
  ];

  if (!open) return null;
  const top = 0;
  const bottom = insets.bottom + 64;
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top, bottom, zIndex: 40 }}>
      <Pressable accessibilityLabel={t.close} onPress={() => setOpen(false)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
      <Animated.View
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '97%',
          transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [400, 0] }) }],
        }}
      >
        <V cls="rounded-t-[28px] border-t border-white/10 bg-[#0a0f1e] px-4 pb-4 pt-3">
          <ScrollView>
            <V cls="mb-3 flex items-center justify-between pl-2">
              <T cls="text-lg font-extrabold text-white">{t.more}</T>
              <P onPress={() => setOpen(false)} accessibilityLabel={t.close} cls="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06]">
                <Icon name="close" size={20} color="#cbd5e1" />
              </P>
            </V>
            <V cls="space-y-1.5">
              {links.map((l) => (
                <P key={l.label} onPress={() => { setOpen(false); l.go(); }} cls="flex items-center gap-3 rounded-2xl px-3 py-3">
                  <V cls="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05]">
                    <Icon name={l.icon} size={20} color="#93c5fd" />
                  </V>
                  <V cls="min-w-0 flex-1">
                    <T cls="text-[15px] font-semibold text-white">{l.label}</T>
                    {l.sub ? <T cls="text-xs text-slate-400">{l.sub}</T> : null}
                  </V>
                </P>
              ))}
            </V>
          </ScrollView>
        </V>
      </Animated.View>
    </View>
  );
}
