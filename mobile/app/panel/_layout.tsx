import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Linking, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Slot, router, usePathname } from 'expo-router';
import { Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../src/Icon';
import BottomBar, { useLift } from '../../src/BottomBar';
import { Glass, GlassArea } from '../../src/Glass';
import { Img, P, T, ThemeCtx, V, useC } from '../../src/ui';
import { logoOf } from '../../src/api';
import { BusinessProvider, cachedJson, dashFetch, useBusiness } from '../../src/panel/business';
import { BOTTOM_BY_MODE, MAIN_BY_MODE, SECTIONS, appRoute, type NavItem } from '../../src/panel/nav';
import { panelModeOf } from '../../src/shared/panelMode';
import { categoryOf } from '../../src/shared/catalog';
import { signOutEverywhere } from '../../src/push';
import AuthForm from '../../src/AuthForm';
import NotificationBell from '../../src/panel/NotificationBell';
import { PanelTheme, useAccent } from '../../src/panel/theme';
import { tapFeel } from '../../src/haptics';
import { leaveGuard } from '../../src/panel/unsaved';

// Panel za firme: zaglavlje, meni s lijeve strane i donja traka, prepisano iz app/dashboard/layout.tsx.
function Shell() {
  const col = useC();
  const light = !!useContext(ThemeCtx)?.light;
  const A = useAccent();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { business, ownerName, status, ready, refresh } = useBusiness();
  const logo = logoOf(business.logo_url, business.slug);
  const [menu, setMenu] = useState(false);
  const { width: screenW } = useWindowDimensions();
  // Meni lebdi 12 od ruba; drawerW je put koji pređe kad se otvara (širina + razmak).
  const drawerW = Math.min(screenW * 0.86, 316);
  const lift = useLift();
  const drag = useRef(new Animated.Value(0)).current;
  const menuRef = useRef(false);
  // Staklo postoji samo dok je meni otvoren ili se povlači, da ne troši telefon dok se ne vidi.
  const [shown, setShown] = useState(false);
  const closed = ({ finished }: { finished: boolean }) => { if (finished && !menuRef.current) setShown(false); };
  // Meni (dogovor C + D): brzo i oštro izleti (0,2 s), a stavke uđu jedna za drugom.
  const items = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    menuRef.current = menu;
    if (menu) setShown(true);
    Animated.timing(drag, { toValue: menu ? drawerW : 0, ...(menu ? OPEN : CLOSE), useNativeDriver: true }).start(closed);
    if (menu) { items.setValue(0); Animated.timing(items, { toValue: 1, duration: STAG_TOTAL, easing: Easing.linear, useNativeDriver: true }).start(); }
  }, [menu, drawerW, drag]); // eslint-disable-line react-hooks/exhaustive-deps
  const settle = (open: boolean) => {
    if (open === menuRef.current) Animated.timing(drag, { toValue: open ? drawerW : 0, ...(open ? OPEN : CLOSE), useNativeDriver: true }).start(closed);
    setMenu(open);
  };
  const horizontal = (g: { dx: number; dy: number }) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3;
  const closePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => menuRef.current && g.dx < 0 && horizontal(g),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, Math.min(drawerW, drawerW + g.dx))),
    onPanResponderRelease: (_, g) => settle(!(g.dx < -drawerW * 0.35 || g.vx < -0.5)),
    onPanResponderTerminate: () => settle(true),
  }), [drawerW]); // eslint-disable-line react-hooks/exhaustive-deps
  // Broj novih upita uz stavku menija: spremljeno se vidi odmah, a svježe stiže kad se meni otvori.
  const newOf = (d: any) => Number(d?.newInquiries) || 0;
  const [newInq, setNewInq] = useState(0);
  useEffect(() => {
    if (!menu || status !== 'active') return;
    let on = true;
    setNewInq(newOf(cachedJson('/api/dashboard/summary')));
    dashFetch('/api/dashboard/summary').then((x) => (x.ok ? x.json() : null)).then((d) => { if (on && d) setNewInq(newOf(d)); }).catch(() => {});
    return () => { on = false; };
  }, [menu, status]);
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
    const count = item.href === '/dashboard/inquiries' ? newInq : 0;
    return (
      <P key={item.href} onPress={() => { tapFeel(); go(item); }} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={count ? `${labelOf(item)}, novih: ${count}` : labelOf(item)}
        cls="flex h-[42px] flex-row items-center gap-3.5 rounded-full px-4"
        style={active ? { backgroundColor: light ? 'rgba(37,99,235,0.12)' : 'rgba(255,255,255,0.15)' } : undefined}>
        <Icon name={item.icon} size={20} color={active ? A.b300 : '#94a3b8'} />
        <T cls={`flex-1 text-[15px] ${active ? 'font-bold text-white' : 'font-medium text-slate-200'}`} numberOfLines={1}>{labelOf(item)}</T>
        {count > 0 ? <V cls="h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5" style={{ backgroundColor: A.b500 }}><T cls="text-xs font-bold" style={{ color: '#fffffe' }}>{count > 99 ? '99+' : count}</T></V> : null}
      </P>
    );
  };
  const footBtn = (icon: 'home' | 'logout', label: string, onPress: () => void) => (
    <P onPress={onPress} accessibilityRole="button" cls="h-[42px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-white/[0.08]">
      <Icon name={icon} size={17} color="#cbd5e1" /><T cls="text-[13px] font-semibold text-slate-200" numberOfLines={1}>{label}</T>
    </P>
  );

  return (
    <View style={{ flex: 1, backgroundColor: A.g950 }}>
      {/* Donja traka lebdi preko sadržaja, ista kao u aplikaciji. */}
      <GlassArea
        over={(
          <>
            <BottomBar
              accent={A.b300}
              items={[
                ...bottom.map((item) => ({ key: item.href, label: labelOf(item), icon: item.icon, active: isActive(item), onPress: () => go(item) })),
                { key: 'more', label: 'Više', icon: 'menu' as const, active: false, onPress: () => setMenu(true) },
              ]}
            />
            {/* Meni (nacrt B, 27.12.2026): lebdi kao staklo, isto kao donja traka. Zatvara se i povlačenjem ulijevo. */}
            <Animated.View pointerEvents={menu ? 'auto' : 'none'} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)', opacity: drag.interpolate({ inputRange: [0, drawerW], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
              <Pressable onPress={() => setMenu(false)} accessibilityLabel="Zatvori navigaciju" style={{ flex: 1 }} />
            </Animated.View>
            <Animated.View {...closePan.panHandlers} pointerEvents={menu ? 'auto' : 'none'} accessibilityElementsHidden={!menu} importantForAccessibility={menu ? 'auto' : 'no-hide-descendants'}
              style={{ position: 'absolute', top: insets.top + 8, bottom: lift, left: 12, width: drawerW - 12, transform: [{ translateX: drag.interpolate({ inputRange: [0, drawerW], outputRange: [-drawerW - 8, 0], extrapolate: 'clamp' }) }] }}>
              {menu || shown ? <Glass dense radius={32} style={{ flex: 1 }}>
                <V cls="flex flex-row items-center gap-3 pb-2 pl-4 pr-3 pt-4">
                  <V cls="h-[42px] w-[42px] items-center justify-center overflow-hidden rounded-full bg-white">
                    {logo ? <Img uri={logo} cls="h-full w-full object-contain" /> : <T cls="text-sm font-bold text-gray-900">{initials}</T>}
                  </V>
                  <V cls="min-w-0 flex-1">
                    <T display cls="text-[17px] font-bold text-white" numberOfLines={1}>{business.name || 'Moj biznis'}</T>
                    <T cls="text-xs text-slate-400" numberOfLines={1}>{business.city || 'Panel'} · Paket {business.plan === 'starter' ? 'Starter' : 'Pro'}</T>
                  </V>
                  <P onPress={() => setMenu(false)} hitSlop={8} accessibilityLabel="Zatvori navigaciju" cls="h-9 w-9 items-center justify-center rounded-full bg-white/[0.1]"><Icon name="close" size={18} color="#e2e8f0" /></P>
                </V>
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
                  {main.map((it, i) => <Stagger key={it.href} v={items} i={i}>{navLink(it)}</Stagger>)}
                  <V cls="mx-4 my-1.5 h-px bg-white/[0.1]" />
                  {SECTIONS[1].items.map((it, i) => <Stagger key={it.href} v={items} i={i + main.length}>{navLink(it)}</Stagger>)}
                </ScrollView>
                <V cls="flex flex-row gap-2 px-3 pb-3 pt-2">
                  {footBtn('home', 'U aplikaciju', () => { setMenu(false); leaveGuard(() => { if (router.canGoBack()) router.back(); else router.replace('/'); }); })}
                  {footBtn('logout', 'Odjavi se', async () => { setMenu(false); await signOutEverywhere(); router.replace('/'); })}
                </V>
              </Glass> : null}
            </Animated.View>
          </>
        )}
      >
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

      </GlassArea>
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
