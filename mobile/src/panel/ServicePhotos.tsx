import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, LayoutAnimation, PanResponder, View } from 'react-native';
import { Img, P, T, V, LG } from '../ui';
import { dashFetch } from './business';
import { pickImages } from './image';

// Slike jedne usluge: prepisano iz app/dashboard/_components/ServicePhotos.tsx.
export type ServicePhoto = { name: string; url: string };

// Redanje prstom (24.12.2026): zadržite sliku i povucite je; ostale se glatko pomjeraju. Bez dodatnih biblioteka (radi preko OTA).
const TILE = 80;
const STEP = TILE + 8;

export default function ServicePhotos({ serviceId, photos, max, onChange, onDragging }: { serviceId: string; photos: ServicePhoto[]; max: number; onChange: (p: ServicePhoto[]) => void; onDragging?: (on: boolean) => void }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [order, setOrder] = useState<ServicePhoto[]>(photos);
  const [dragName, setDragName] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const pos = useRef(new Animated.ValueXY()).current;
  const drag = useRef<{ name: string; x: number; y: number; granted: boolean } | null>(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  const cols = Math.max(1, Math.floor((width + 8) / STEP));
  const colsRef = useRef(cols);
  colsRef.current = cols;
  useEffect(() => { if (!drag.current) setOrder(photos); }, [photos]);

  const at = (i: number) => ({ x: (i % colsRef.current) * STEP, y: Math.floor(i / colsRef.current) * STEP });

  // Novi redoslijed se sprema tako da se slike, od zadnje prema prvoj, redom stave na prvo mjesto (postojeći API).
  const saveOrder = async (next: ServicePhoto[]) => {
    const same = next.every((p, i) => photos[i]?.name === p.name);
    if (same) return;
    setBusy('Spremam redoslijed...');
    setError('');
    let last: ServicePhoto[] | null = null;
    try {
      for (let i = next.length - 1; i >= 0; i -= 1) {
        // Svaka slika se pomjera samo jednom, pa joj je ime još uvijek staro kad dođe na red.
        const name = next[i].name;
        const res = await dashFetch('/api/dashboard/service-photos', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'x');
        last = json.photos || [];
      }
      if (last) onChange(last);
    } catch {
      setError('Redoslijed nije sačuvan. Pokušajte ponovo.');
      setOrder(photos);
    } finally {
      setBusy('');
    }
  };

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => !!drag.current,
    onMoveShouldSetPanResponderCapture: () => !!drag.current,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { if (drag.current) drag.current.granted = true; },
    onPanResponderMove: (_e, g) => {
      const d = drag.current;
      if (!d) return;
      const x = d.x + g.dx;
      const y = d.y + g.dy;
      pos.setValue({ x, y });
      const list = orderRef.current;
      const from = list.findIndex((p) => p.name === d.name);
      const c = colsRef.current;
      const col = Math.min(c - 1, Math.max(0, Math.round(x / STEP)));
      const row = Math.max(0, Math.round(y / STEP));
      const to = Math.min(list.length - 1, Math.max(0, row * c + col));
      if (from < 0 || to === from) return;
      LayoutAnimation.configureNext(LayoutAnimation.create(160, 'easeInEaseOut', 'opacity'));
      const next = list.slice();
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      setOrder(next);
    },
    onPanResponderRelease: () => end(),
    onPanResponderTerminate: () => end(),
  }), []);

  const start = (name: string, i: number) => {
    if (busy || orderRef.current.length < 2) return;
    const p = at(i);
    drag.current = { name, x: p.x, y: p.y, granted: false };
    pos.setValue(p);
    setDragName(name);
    onDragging?.(true);
  };
  const endRef = useRef<() => void>(() => {});
  endRef.current = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragName(null);
    onDragging?.(false);
    void saveOrder(orderRef.current);
  };
  const end = () => endRef.current();

  const add = async () => {
    setError('');
    const room = Math.max(0, max - photos.length);
    if (!room) { setError(`Najviše ${max} slika po usluzi.`); return; }
    let list;
    try { list = (await pickImages({ multiple: true, limit: room })).slice(0, room); } catch { setError('Sliku nije moguće otvoriti. Probajte JPG ili PNG.'); return; }
    for (let i = 0; i < list.length; i += 1) {
      setBusy(list.length > 1 ? `Dodajem ${i + 1}/${list.length}` : 'Dodajem...');
      try {
        const form = new FormData();
        form.append('serviceId', serviceId);
        form.append('photo', list[i] as any);
        const res = await dashFetch('/api/dashboard/service-photos', { method: 'POST', body: form });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) { setError(json.error || 'Slika nije sačuvana.'); break; }
        onChange(json.photos || []);
      } catch {
        setError('Slika nije sačuvana. Provjerite internet i pokušajte ponovo.');
        break;
      }
    }
    setBusy('');
  };

  const run = async (photo: ServicePhoto, action: 'delete' | 'first') => {
    setError('');
    setBusy(action === 'delete' ? 'Brišem...' : 'Premještam...');
    try {
      const res = action === 'delete'
        ? await dashFetch(`/api/dashboard/service-photos?name=${encodeURIComponent(photo.name)}`, { method: 'DELETE' })
        : await dashFetch('/api/dashboard/service-photos', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: photo.name }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || 'Nije uspjelo.');
      else onChange(json.photos || []);
    } catch {
      setError('Nije uspjelo. Pokušajte ponovo.');
    } finally {
      setBusy('');
    }
  };
  const act = (photo: ServicePhoto, action: 'delete' | 'first') => {
    if (action === 'delete') Alert.alert('Obrisati ovu sliku?', '', [{ text: 'Ne', style: 'cancel' }, { text: 'Obriši', style: 'destructive', onPress: () => void run(photo, action) }]);
    else void run(photo, action);
  };

  const off = !!busy || photos.length >= max;
  const dragged = dragName ? order.find((p) => p.name === dragName) : null;
  const tile = (p: ServicePhoto, i: number, ghost = false) => (
    <V cls="h-20 w-20 overflow-hidden rounded-lg border border-white/10 bg-gray-950">
      <Img uri={p.url} cls="h-full w-full" />
      {i === 0 && !ghost ? <V cls="absolute left-1 top-1 rounded bg-blue-500 px-1.5"><T cls="text-[9px] font-bold text-white">Prva</T></V> : null}
      {!ghost ? (
        <LG colors={['transparent', 'rgba(0,0,0,0.85)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'flex-end', padding: 4 }}>
          <P disabled={!!busy} onPress={() => act(p, 'delete')} accessibilityLabel={`Obriši sliku ${i + 1}`} cls="rounded bg-red-500/90 px-1.5 py-1"><T cls="text-[10px] font-bold text-white">✕</T></P>
        </LG>
      ) : null}
    </V>
  );
  return (
    <V cls="mt-3 w-full">
      <View {...responder.panHandlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {order.map((p, i) => (
          p.name === dragName ? (
            <V key={p.name} cls="h-20 w-20 rounded-lg border border-dashed border-blue-400/60 bg-blue-500/10" />
          ) : (
            <P key={p.name} delayLongPress={220} onLongPress={() => start(p.name, i)} onPressOut={() => { if (drag.current && !drag.current.granted) end(); }} accessibilityLabel={`Slika ${i + 1}. Zadržite i povucite da promijenite redoslijed.`}>
              {tile(p, i)}
            </P>
          )
        ))}
        <P disabled={off} onPress={add} cls={`h-20 w-20 items-center justify-center gap-1 rounded-lg border border-dashed border-white/20 ${off ? 'opacity-50' : ''}`}>
          <T cls="text-xl leading-none text-slate-400">+</T>
          <T cls="text-center text-[10px] font-semibold text-slate-400">{busy || (photos.length ? 'Dodaj još' : 'Dodaj slike')}</T>
        </P>
        {dragged ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, transform: [...pos.getTranslateTransform(), { scale: 1.08 }], shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
            {tile(dragged, -1, true)}
          </Animated.View>
        ) : null}
      </View>
      {order.length > 1 ? <T cls="mt-1.5 text-[11px] text-slate-500">Zadržite sliku i povucite je da promijenite redoslijed. Prva slika se prikazuje klijentima.</T> : null}
      {error ? <T cls="mt-1 text-xs text-red-300">{error}</T> : null}
    </V>
  );
}
