import React, { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { P, T, V } from '../ui';
import { Glass } from '../Glass';
import { EASE_OUT } from '../motion';
import { useBarSpace } from '../BottomBar';
import { setUnsaved } from './unsaved';

// Traka "Nije sačuvano" (nacrt 3, 27.12.2026): staklo istog oblika kao donja traka, izađe iza nje.
export default function UnsavedBar({ dirty, saving, onSave, onDiscard }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void }) {
  const barSpace = useBarSpace();
  const travel = barSpace + 80;
  const [shown, setShown] = useState(dirty);
  const now = useRef(dirty);
  const v = useRef(new Animated.Value(dirty ? 1 : 0)).current;
  useEffect(() => {
    now.current = dirty;
    setUnsaved(dirty);
    if (dirty) setShown(true);
    Animated.timing(v, { toValue: dirty ? 1 : 0, duration: 240, easing: EASE_OUT, useNativeDriver: true }).start(({ finished }) => { if (finished && !now.current) setShown(false); });
  }, [dirty, v]);
  useEffect(() => () => setUnsaved(false), []);
  if (!dirty && !shown) return null;
  return (
    <Animated.View pointerEvents={dirty ? 'box-none' : 'none'} style={{ position: 'absolute', left: 16, right: 16, bottom: barSpace + 10, alignItems: 'center', transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] }) }] }}>
      <Glass apart dense radius={28} style={{ width: '100%', maxWidth: 460 }}>
        <V cls="flex flex-row items-center gap-2 p-2 pl-5">
          <V cls="h-2 w-2 rounded-full bg-amber-400" />
          <T cls="min-w-0 flex-1 text-sm font-semibold text-white" numberOfLines={1}>Nije sačuvano</T>
          <P disabled={saving} onPress={onDiscard} cls={`min-h-10 justify-center rounded-full px-3 ${saving ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-slate-300">Odbaci</T></P>
          <P disabled={saving} onPress={onSave} cls={`min-h-10 justify-center overflow-hidden rounded-full bg-blue-500 px-5 ${saving ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-white">{saving ? 'Čuvanje...' : 'Sačuvaj'}</T></P>
        </V>
      </Glass>
    </Animated.View>
  );
}
