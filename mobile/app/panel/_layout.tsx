import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Linking, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Slot, router, usePathname } from 'expo-router';
import { Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../src/Icon';
import { Img, Input, P, T, V, useC } from '../../src/ui';
import { useAuth } from '../../src/auth';
import { logoOf } from '../../src/api';
import { BusinessProvider, dashFetch, useBusiness } from '../../src/panel/business';
import { BOTTOM_BY_MODE, MAIN_BY_MODE, SECTIONS, appRoute, type NavItem } from '../../src/panel/nav';
import { panelModeOf } from '../../src/shared/panelMode';
import { categoryOf } from '../../src/shared/catalog';
import { supabase } from '../../src/supabase';
import { signOutEverywhere } from '../../src/push';
import AuthForm from '../../src/AuthForm';
import NotificationBell from '../../src/panel/NotificationBell';
import { PanelTheme, useAccent } from '../../src/panel/theme';
import { leaveGuard } from '../../src/panel/unsaved';

// Panel za firme: zaglavlje, meni s lijeve strane i donja traka, prepisano iz app/dashboard/layout.tsx.
function Shell() {
  const col = useC();
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { business, ownerName, status, ready, refresh } = useBusiness();
  const { user } = useAuth();
  const logo = logoOf(business.logo_url, business.slug);
  const [menu, setMenu] = useState(false);
  const { width: screenW } = useWindowDimensions();
  const drawerW = Math.min(screenW * 0.86, 320);
  const drag = useRef(new Animated.Value(0)).current;
  const menuRef = useRef(false);
  // Meni (dogovor C + D): brzo i oštro izleti (0,2 s), a stavke uđu jedna za drugom.
  const items = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    menuRef.current = menu;
    Animated.timing(drag, { toValue: menu ? drawerW : 0, ...(menu ? OPEN : CLOSE), useNativeDriver: true }).start();
    if (menu) { items.setValue(0); Animated.timing(items, { toValue: 1, duration: STAG_TOTAL, easing: Easing.linear, useNativeDriver: true }).start(); }
  }, [menu, drawerW, drag]); // eslint-disable-line react-hooks/exhaustive-deps
  const settle = (open: boolean) => {
    if (open === menuRef.current) Animated.timing(drag, { toValue: open ? drawerW : 0, ...(open ? OPEN : CLOSE), useNativeDriver: true }).start();
    setMenu(open);
  };
  const horizontal = (g: { dx: number; dy: number }) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3;
  const openPan = useMemo(() => PanResponder.create({
    // Meni se otvara samo povlačenjem od samog lijevog ruba, da listanje kolona i tabova (npr. u Terminima) radi normalno.
    onMoveShouldSetPanResponderCapture: (_, g) => !menuRef.current && g.x0 < 20 && g.dx > 0 && horizontal(g),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, Math.min(drawerW, g.dx))),
    onPanResponderRelease: (_, g) => settle(g.dx > drawerW * 0.35 || g.vx > 0.5),
    onPanResponderTerminate: () => settle(false),
  }), [screenW, drawerW]); // eslint-disable-line react-hooks/exhaustive-deps
  const closePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => menuRef.current && g.dx < 0 && horizontal(g),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, Math.min(drawerW, drawerW + g.dx))),
    onPanResponderRelease: (_, g) => settle(!(g.dx < -drawerW * 0.35 || g.vx < -0.5)),
    onPanResponderTerminate: () => settle(true),
  }), [drawerW]); // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState('');
  const mode = panelModeOf(categoryOf(business.category), business.jobs_enabled);
  const labelOf = (item: NavItem) => (item.href === '/dashboard/inquiries' && business.jobs_enabled ? 'Poslovi' : item.label);
  const main = MAIN_BY_MODE[mode];
  const bottom = BOTTOM_BY_MODE[mode];
  const isActive = (item: NavItem) => (item.exact ? pathname === appRoute(item.href) : pathname.startsWith(appRoute(item.href)));
  const all = [...main, ...SECTIONS[1].items];
  const currentTitle = all.find((i) => isActive(i)) ? labelOf(all.find((i) => isActive(i))!) : 'Kontrolna ploča';
  const initials = (() => {
    const source = ownerName && !ownerName.includes('@') ? ownerName : business.name;
    const parts = source.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return source.trim().slice(0, 2).toUpperCase() || 'PO';
  })();
  // Kad je besplatni period istekao i nema plaćenog paketa, panel vodi na Paket (kao na webu).
  const [needsPlan, setNeedsPlan] = useState(false);
  useEffect(() => {
    if (status !== 'active' || !business.id) return;
    let cancelled = false;
    (async () => {
      const res = await dashFetch('/api/billing/status').catch(() => null);
      const json = res?.ok ? await res.json().catch(() => null) : null;
      if (!cancelled) setNeedsPlan(Boolean(json?.requiresPayment));
    })();
    return () => { cancelled = true; };
  }, [status, business.id]);
  useEffect(() => {
    if (needsPlan && pathname && !pathname.startsWith('/panel/paket')) router.replace('/panel/paket');
  }, [needsPlan, pathname]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (menuRef.current) { setMenu(false); return true; } return false; });
    return () => sub.remove();
  }, []);
  // Prelaz D (odobren): novi ekran klizne sa strane u smjeru tabova, 0,25 s.
  const slide = useRef(new Animated.Value(0)).current;
  const order = useMemo(() => [...new Set([...bottom, ...main, ...SECTIONS[1].items].map((i) => appRoute(i.href)))], [bottom, main]);
  const idxOf = (p: string) => order.findIndex((r) => (r === '/panel' ? p === '/panel' : p.startsWith(r)));
  const prevPath = useRef(pathname);
  useEffect(() => {
    const before = idxOf(prevPath.current);
    const now = idxOf(pathname);
    prevPath.current = pathname;
    if (before === now || before < 0 || now < 0) return;
    slide.setValue((now > before ? 1 : -1) * screenW);
    Animated.timing(slide, { toValue: 0, duration: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  // Firme na upit (nacrt A): pri ulasku u panel otvara se lista upita umjesto "Danas".
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || status !== 'active' || !business.id) return;
    landed.current = true;
    if (mode === 'poslovi' && pathname === '/panel') router.replace('/panel/inquiries');
  }, [status, business.id, mode, pathname]);
  const go = (item: NavItem) => { setMenu(false); leaveGuard(() => router.replace(appRoute(item.href) as any)); };
  const q = query.trim().toLowerCase();
  const match = (i: NavItem) => !q || labelOf(i).toLowerCase().includes(q);

  if (status === 'unauthenticated') {
    return (
      <View style={{ flex: 1, backgroundColor: col('#050a18'), paddingTop: insets.top }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 32 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive"><AuthForm onDone={refresh} /></ScrollView>
      </View>
    );
  }
  if (status === 'pending' || status === 'suspended' || status === 'expired' || status === 'no-business' || status === 'error') {
    const BLOCK = {
      pending: { title: 'Firma čeka odobrenje', text: 'Javit ćemo vam se čim bude aktivna.' },
      suspended: { title: 'Firma je suspendovana', text: 'Panel i vaša stranica u katalogu su privremeno isključeni. Za ponovnu aktivaciju javite se POSLO ONE timu.' },
      expired: { title: 'Pretplata je istekla', text: 'Uplatite pretplatu ili se javite POSLO ONE timu. Čim uplata bude potvrđena, panel se ponovo otvara i svi podaci su tu.' },
      'no-business': { title: '', text: 'Ovaj nalog nema firmu. Registrujte firmu da dobijete panel.' },
      error: { title: '', text: 'Podatke nije moguće učitati. Provjerite internet i pokušajte ponovo.' },
    } as const;
    const { title, text } = BLOCK[status];
    const contact = status === 'suspended' || status === 'expired';
    return (
      <View style={{ flex: 1, backgroundColor: A.g950, paddingTop: insets.top, padding: 24, justifyContent: 'center', gap: 16 }}>
        {title ? <T display cls="text-center text-xl font-extrabold text-white">{title}</T> : null}
        <T cls="text-center text-sm leading-relaxed text-slate-300">{text}</T>
        {contact ? <P onPress={() => Linking.openURL('mailto:info@poslo.one?subject=' + encodeURIComponent(status === 'expired' ? 'Pretplata POSLO ONE' : 'Suspendovana firma'))} cls="items-center rounded-xl py-3" style={{ backgroundColor: A.b500 }}><T cls="text-sm font-bold text-white">Pišite nam na info@poslo.one</T></P> : null}
        {status === 'no-business' ? <P onPress={() => router.replace('/registracija')} cls="items-center rounded-xl bg-blue-600 py-3"><T cls="text-sm font-bold text-white">Registruj firmu</T></P> : null}
        <P onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} cls="items-center rounded-xl border border-white/10 py-3"><T cls="text-sm font-semibold text-slate-200">Nazad</T></P>
      </View>
    );
  }

  const navLink = (item: NavItem) => {
    const active = isActive(item);
    return (
      <P key={item.href} onPress={() => go(item)} cls="flex h-10 flex-row items-center gap-3 pl-4 pr-3">
        {active ? <V cls="absolute bottom-2 left-0 top-2 w-[3px] bg-blue-500" /> : null}
        <Icon name={item.icon} size={18} color={active ? A.b500 : '#475569'} />
        <T cls={`flex-1 text-sm ${active ? 'font-semibold text-white' : 'font-medium text-slate-400'}`} numberOfLines={1}>{labelOf(item)}</T>
      </P>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: A.g950 }}>
      {/* Zaglavlje */}
      <V cls="flex flex-row items-center justify-between border-b border-white/[0.06] bg-gray-900 px-3" style={{ paddingTop: insets.top, height: 64 + insets.top }}>
        <V cls="flex min-w-0 flex-1 flex-row items-center gap-3">
          <P onPress={() => setMenu(true)} accessibilityLabel="Otvori navigaciju" cls="h-11 w-11 items-center justify-center rounded-lg"><Icon name="menu" size={20} color="#d1d5db" /></P>
          <T cls="flex-1 text-[15px] font-bold text-gray-100" numberOfLines={1}>{currentTitle}</T>
        </V>
        <V cls="flex flex-row items-center gap-2">
        <NotificationBell businessId={business.id} />
        <P onPress={() => leaveGuard(() => router.navigate('/profil'))} accessibilityLabel="Moj profil" cls="h-9 w-9 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/15">
          <T cls="text-xs font-bold text-blue-300">{initials}</T>
        </P>
        </V>
      </V>

      <View style={{ flex: 1 }}>
        <Animated.View style={{ flex: 1, backgroundColor: A.g950, transform: [{ translateX: slide }] }}>
          {ready ? <Slot /> : null}
        </Animated.View>
      </View>

      {/* Donji meni */}
      <V cls="flex flex-row border-t border-white/[0.07] bg-gray-900/95" style={{ paddingBottom: insets.bottom }}>
        {bottom.map((item) => {
          const active = isActive(item);
          return (
            <P key={item.href} onPress={() => go(item)} cls="min-h-[60px] flex-1 items-center justify-center gap-1">
              <Icon name={item.icon} size={22} color={active ? A.b300 : '#6b7280'} />
              <T cls={`text-[11px] font-semibold ${active ? 'text-blue-300' : 'text-gray-500'}`}>{labelOf(item)}</T>
            </P>
          );
        })}
        <P onPress={() => setMenu(true)} cls="min-h-[60px] flex-1 items-center justify-center gap-1">
          <Icon name="menu" size={22} color="#6b7280" />
          <T cls="text-[11px] font-semibold text-gray-500">Više</T>
        </P>
      </V>

      {/* Meni s lijeve strane: otvara se povlačenjem prsta udesno i prati prst, kao na webu (useSwipeMenu). */}
      <Animated.View pointerEvents={menu ? 'auto' : 'none'} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)', opacity: drag.interpolate({ inputRange: [0, drawerW], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
        <Pressable onPress={() => setMenu(false)} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View {...closePan.panHandlers} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: drawerW, transform: [{ translateX: drag.interpolate({ inputRange: [0, drawerW], outputRange: [-drawerW, 0], extrapolate: 'clamp' }) }] }}>
          <V cls="h-full border-r border-white/[0.05] bg-gray-950" style={{ width: drawerW, paddingTop: insets.top + 14, paddingBottom: Math.max(12, insets.bottom) }}>
            {/* Meni 2 (odobren): logo i ime firme gore, tanka crta u boji uz otvoreni ekran, nalog i odjava dolje. */}
            <V cls="border-b border-white/[0.05] px-4 pb-4">
              <V cls="flex flex-row items-start justify-between">
                <V cls="h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white">
                  {logo ? <Img uri={logo} cls="h-full w-full object-contain" /> : <T cls="text-sm font-bold text-gray-900">{initials}</T>}
                </V>
                <P onPress={() => setMenu(false)} accessibilityLabel="Zatvori navigaciju" cls="rounded-lg p-2"><Icon name="close" size={20} color="#64748b" /></P>
              </V>
              <T display cls="mt-2.5 text-lg font-bold text-white" numberOfLines={1}>{business.name || 'Moj biznis'}</T>
              <T cls="text-xs text-slate-500" numberOfLines={1}>{business.city || 'Panel'} · Paket <T cls="font-semibold text-blue-400">{business.plan === 'starter' ? 'Starter' : 'Pro'}</T></T>
            </V>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
              <V cls="mx-3 mb-1 flex h-10 flex-row items-center gap-2 rounded-xl bg-white/[0.04] px-3">
                <Icon name="search" size={16} color="#64748b" />
                <Input value={query} onChangeText={setQuery} placeholder="Pretraži meni" cls="flex-1 text-[13px] text-white" />
              </V>
              {main.filter(match).map((it, i) => <Stagger key={it.href} v={items} i={i}>{navLink(it)}</Stagger>)}
              <V cls="mx-4 my-2 h-px bg-white/[0.05]" />
              {SECTIONS[1].items.filter(match).map((it, i) => <Stagger key={it.href} v={items} i={i + main.length}>{navLink(it)}</Stagger>)}
            </ScrollView>
            <V cls="gap-1 px-3 pt-2">
              <P onPress={() => { setMenu(false); leaveGuard(() => { if (router.canGoBack()) router.back(); else router.replace('/'); }); }} cls="flex h-10 flex-row items-center gap-3 rounded-xl px-1">
                <Icon name="home" size={18} color="#64748b" /><T cls="text-sm font-medium text-slate-400">Nazad u aplikaciju</T>
              </P>
              <V cls="flex flex-row items-center gap-2.5 rounded-xl bg-gray-900 p-2.5">
                <V cls="h-8 w-8 items-center justify-center rounded-full bg-blue-500/15"><T cls="text-xs font-bold text-blue-400">{initials}</T></V>
                <V cls="min-w-0 flex-1">
                  <T cls="text-[13px] font-semibold text-white" numberOfLines={1}>{ownerName && !ownerName.includes('@') ? ownerName : business.name}</T>
                  <T cls="text-[11px] text-slate-500" numberOfLines={1}>{user?.email || business.owner_email}</T>
                </V>
                <P onPress={async () => { setMenu(false); await signOutEverywhere(); router.replace('/'); }} accessibilityLabel="Odjavi se" cls="rounded-lg p-1.5"><Icon name="logout" size={18} color="#f87171" /></P>
              </V>
            </V>
          </V>
      </Animated.View>
    </View>
  );
}

export default function PanelLayout() {
  return (
    <BusinessProvider>
      <PanelTheme>
        <Shell />
      </PanelTheme>
    </BusinessProvider>
  );
}

const OPEN = { duration: 200, easing: Easing.bezier(0.25, 0.9, 0.3, 1) };
const CLOSE = { duration: 160, easing: Easing.in(Easing.quad) };

/** Stavka menija: kreće tek kad meni stigne (0,15 s), pa se stavke pune odozgo prema dole, 40 ms jedna za drugom. */
const STAG_DELAY = 150, STAG_STEP = 40, STAG_ITEM = 280, STAG_TOTAL = 150 + 16 * 40 + 280;
function Stagger({ v, i, children }: { v: Animated.Value; i: number; children: React.ReactNode }) {
  const a = (STAG_DELAY + Math.min(i, 16) * STAG_STEP) / STAG_TOTAL;
  const b = Math.min(a + STAG_ITEM / STAG_TOTAL, 1);
  const t = v.interpolate({ inputRange: [0, a, b], outputRange: [0, 0, 1], extrapolate: 'clamp', easing: Easing.out(Easing.cubic) });
  return <Animated.View style={{ opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }}>{children}</Animated.View>;
}
