import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Modal, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import Icon from '../Icon';
import { P, T, V } from '../ui';
import { Glass } from '../Glass';
import { EASE_OUT } from '../motion';
import { useTopSpace } from '../lift';
import { cachedJson, dashFetch, useBusiness } from './business';
import { plural } from '../plural';
import { getPref, setPref, usePref } from './prefs';
import { dayMonthTime } from './dates';

// Zvonce s novim rezervacijama: prepisano iz app/dashboard/_components/NotificationBell.tsx.
// Firme na upit nemaju rezervacije: kod njih zvonce pokazuje nove upite.
type Raw = { reservations?: Item[]; inquiries?: { id: string; name?: string | null; service?: string | null; created_at?: string | null; source?: string | null }[] } | null | undefined;
const itemsOf = (d: Raw, jobs: boolean): Item[] => (jobs
  ? (Array.isArray(d?.inquiries) ? d.inquiries : []).filter((x) => x.source !== 'manual').map((x) => ({ id: x.id, customer_name: x.name || null, service_name: x.service || 'Upit', reservation_date: null, created_at: x.created_at }))
  : (Array.isArray(d?.reservations) ? d.reservations : [])).slice(0, 30);
type Item = { id: string; customer_name: string | null; service_name: string | null; reservation_date: string | null; created_at?: string | null };

export default function NotificationBell({ businessId }: { businessId: string }) {
  const topSpace = useTopSpace();
  const { business } = useBusiness();
  const jobs = !!business.jobs_enabled;
  const url = jobs ? '/api/dashboard/inquiries' : '/api/dashboard/reservations';
  const key = `poslo-last-seen:${businessId}`;
  const [raw] = usePref(key);
  const [items, setItems] = useState<Item[]>(() => itemsOf(cachedJson(url), jobs));
  const [open, setOpen] = useState(false);
  const drop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!open) return;
    drop.setValue(0);
    Animated.timing(drop, { toValue: 1, duration: 200, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [open, drop]);
  const lastSeen = raw ? Number(raw) : null;

  // Prvi put: počni brojati od sada, da novi nalog ne dobije lavinu starih obavijesti.
  useEffect(() => {
    if (!businessId) return;
    const t = setTimeout(() => { if (!getPref(key)) setPref(key, String(Date.now())); }, 1500);
    return () => clearTimeout(t);
  }, [businessId, key]);

  const load = useCallback(async () => {
    try {
      const response = await dashFetch(url);
      if (!response.ok) return;
      setItems(itemsOf(await response.json(), jobs));
    } catch { /* zvonce nije kritično */ }
  }, [url, jobs]);
  useEffect(() => {
    void load();
    const interval = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 30000);
    return () => clearInterval(interval);
  }, [load]);

  const isNew = (item: Item) => lastSeen !== null && Boolean(item.created_at) && new Date(item.created_at as string).getTime() > lastSeen;
  const newCount = items.filter(isNew).length;
  // Dodir na stavku otvara baš tu rezervaciju (njen dan) ili taj upit.
  const go = (item?: Item) => {
    setOpen(false);
    const base = jobs ? '/panel/inquiries' : '/panel/reservations';
    const day = String(item?.reservation_date || '').slice(0, 10);
    router.replace((item ? `${base}?id=${item.id}${day ? `&dan=${day}` : ''}` : base) as never);
  };

  return (
    <>
      <P onPress={() => { setOpen((v) => !v); void load(); }} accessibilityLabel={newCount > 0 ? `Obavijesti: ${newCount} ${plural(newCount, 'nova', 'nove', 'novih')}` : 'Obavijesti'} cls="h-10 w-10 items-center justify-center rounded-full">
        <Icon name="bell" size={18} color="#d1d5db" />
        {newCount > 0 ? (
          <V cls="absolute -right-0.5 -top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1">
            <T cls="text-[10px] font-bold text-white">{newCount > 9 ? '9+' : newCount}</T>
          </V>
        ) : null}
      </P>
      <Modal visible={open} transparent statusBarTranslucent animationType="none" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} accessibilityLabel="Zatvori obavijesti" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <Animated.View style={{ position: 'absolute', left: 12, right: 12, top: topSpace + 8, transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }}>
            <Pressable>
              <Glass apart dense radius={28}>
                <V cls="flex flex-row items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
                  <T cls="text-sm font-semibold text-white">{jobs ? 'Novi upiti' : 'Nove rezervacije'}</T>
                  {newCount > 0 ? <P onPress={() => setPref(key, String(Date.now()))}><T cls="text-xs font-medium text-blue-400">Označi kao viđeno</T></P> : null}
                </V>
                {items.length === 0 ? <T cls="px-4 py-8 text-center text-xs text-slate-500">{jobs ? 'Još nema upita.' : 'Još nema rezervacija.'}</T> : (
                  <ScrollView style={{ maxHeight: 320 }}>
                    {items.slice(0, 8).map((item, i) => (
                      <P key={item.id} onPress={() => go(item)} cls={`flex flex-row items-start gap-3 px-4 py-3 ${i > 0 ? 'border-t border-white/[0.05]' : ''}`}>
                        <V cls={`mt-1.5 h-2 w-2 rounded-full ${isNew(item) ? 'bg-blue-400' : ''}`} />
                        <V cls="min-w-0 flex-1">
                          <T cls="text-sm font-medium text-white" numberOfLines={1}>{item.customer_name || 'Klijent'}</T>
                          <T cls="text-xs text-slate-400" numberOfLines={1}>{item.service_name || 'Usluga'}{item.reservation_date ? ` · ${dayMonthTime(new Date(item.reservation_date))}` : ''}</T>
                        </V>
                      </P>
                    ))}
                  </ScrollView>
                )}
                <P onPress={() => go()} cls="items-center border-t border-white/[0.06] px-4 py-3"><T cls="text-xs font-medium text-blue-400">{jobs ? 'Svi upiti' : 'Sve rezervacije'}</T></P>
              </Glass>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}
