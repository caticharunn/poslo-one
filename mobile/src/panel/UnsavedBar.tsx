import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { P, T, V } from '../ui';
import { useBarSpace } from '../BottomBar';
import { setUnsaved } from './unsaved';

// Traka "Imate nesačuvane promjene", ista kao na webu (app/dashboard/_components/UnsavedBar.tsx).
export default function UnsavedBar({ dirty, saving, onSave, onDiscard }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void }) {
  const barSpace = useBarSpace();
  const v = useRef(new Animated.Value(dirty ? 1 : 0)).current;
  useEffect(() => {
    setUnsaved(dirty);
    Animated.timing(v, { toValue: dirty ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [dirty, v]);
  useEffect(() => () => setUnsaved(false), []);
  return (
    <Animated.View pointerEvents={dirty ? 'box-none' : 'none'} style={{ position: 'absolute', left: 12, right: 12, bottom: barSpace + 10, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>
      <V cls="flex flex-row items-center gap-2 rounded-2xl border border-blue-500/30 bg-gray-950 p-2.5 pl-4" style={{ shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <V cls="h-2 w-2 rounded-full bg-amber-400" />
        <T cls="min-w-0 flex-1 text-sm font-semibold text-white" numberOfLines={1}>Imate nesačuvane promjene</T>
        <P disabled={saving} onPress={onDiscard} cls={`min-h-10 justify-center rounded-xl px-3 ${saving ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-slate-300">Odbaci</T></P>
        <P disabled={saving} onPress={onSave} cls={`min-h-10 justify-center rounded-xl bg-blue-500 px-4 ${saving ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-white">{saving ? 'Čuvanje...' : 'Sačuvaj'}</T></P>
      </V>
    </Animated.View>
  );
}
