import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../Icon';
import { P, T, V } from '../ui';
import { cachedJson, dashFetch } from './business';
import { getPref, setPref, usePref } from './prefs';
import { dayMonthTime } from './dates';

// Zvonce s novim rezervacijama: prepisano iz app/dashboard/_components/NotificationBell.tsx.
type Item = { id: string; customer_name: string | null; service_name: string | null; reservation_date: string | null; created_at?: string | null };

export default function NotificationBell({ businessId }: { businessId: string }) {
  const insets = useSafeAreaInsets();
  const key = `poslo-last-seen:${businessId}`;
  const [raw] = usePref(key);
  const [items, setItems] = useState<Item[]>(() => {
    const c = cachedJson('/api/dashboard/reservations');
    return Array.isArray(c?.reservations) ? c.reservations.slice(0, 30) : [];
  });
  const [open, setOpen] = useState(false);
  const lastSeen = raw ? Number(raw) : null;

  // Prvi put: počni brojati od sada, da novi nalog ne dobije lavinu starih obavijesti.
  useEffect(() => {
    if (!businessId) return;
    const t = setTimeout(() => { if (!getPref(key)) setPref(key, String(Date.now())); }, 1500);
    return () => clearTimeout(t);
  }, [businessId, key]);

  const load = useCallback(async () => {
    try {
      const response = await dashFetch('/api/dashboard/reservations');
      if (!response.ok) return;
      const result = await response.json();
      setItems((result.reservations || []).slice(0, 30));
    } catch { /* zvonce nije kritično */ }
  }, []);
  useEffect(() => {
    void load();
    const interval = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 30000);
    return () => clearInterval(interval);
  }, [load]);

  const isNew = (item: Item) => lastSeen !== null && Boolean(item.created_at) && new Date(item.created_at as string).getTime() > lastSeen;
  const newCount = items.filter(isNew).length;
  const go = () => { setOpen(false); router.replace('/panel/reservations'); };

  return (
    <>
      <P onPress={() => { setOpen((v) => !v); void load(); }} accessibilityLabel={newCount > 0 ? `Obavijesti: ${newCount} novih` : 'Obavijesti'} cls="h-10 w-10 items-center justify-center rounded-full border border-white/[0.08]">
        <Icon name="bell" size={18} color="#d1d5db" />
        {newCount > 0 ? (
          <V cls="absolute -right-0.5 -top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1">
            <T cls="text-[10px] font-bold text-white">{newCount > 9 ? '9+' : newCount}</T>
          </V>
        ) : null}
      </P>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1 }}>
          <View style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 68 }}>
            <Pressable>
              <V cls="overflow-hidden rounded-[14px] border border-white/10 bg-gray-900">
                <V cls="flex flex-row items-center justify-between border-b border-white/[0.06] px-4 py-3">
                  <T cls="text-sm font-semibold text-white">Nove rezervacije</T>
                  {newCount > 0 ? <P onPress={() => setPref(key, String(Date.now()))}><T cls="text-xs font-medium text-blue-400">Označi kao viđeno</T></P> : null}
                </V>
                {items.length === 0 ? <T cls="px-4 py-8 text-center text-xs text-slate-500">Još nema rezervacija.</T> : (
                  <ScrollView style={{ maxHeight: 320 }}>
                    {items.slice(0, 8).map((item, i) => (
                      <P key={item.id} onPress={go} cls={`flex flex-row items-start gap-3 px-4 py-3 ${i > 0 ? 'border-t border-white/[0.05]' : ''}`}>
                        <V cls={`mt-1.5 h-2 w-2 rounded-full ${isNew(item) ? 'bg-blue-400' : ''}`} />
                        <V cls="min-w-0 flex-1">
                          <T cls="text-sm font-medium text-white" numberOfLines={1}>{item.customer_name || 'Klijent'}</T>
                          <T cls="text-xs text-slate-400" numberOfLines={1}>{item.service_name || 'Usluga'}{item.reservation_date ? ` · ${dayMonthTime(new Date(item.reservation_date))}` : ''}</T>
                        </V>
                      </P>
                    ))}
                  </ScrollView>
                )}
                <P onPress={go} cls="items-center border-t border-white/[0.06] px-4 py-3"><T cls="text-xs font-medium text-blue-400">Sve rezervacije</T></P>
              </V>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
