import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Img, P, T, V } from '../ui';
import { dashFetch } from './business';
import { pickImages } from './image';

// Slike jedne usluge: prepisano iz app/dashboard/_components/ServicePhotos.tsx.
export type ServicePhoto = { name: string; url: string };

export default function ServicePhotos({ serviceId, photos, max, onChange }: { serviceId: string; photos: ServicePhoto[]; max: number; onChange: (p: ServicePhoto[]) => void }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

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
  return (
    <V cls="mt-3 w-full">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {photos.map((p, i) => (
          <V key={p.name} cls="h-20 w-20 overflow-hidden rounded-lg border border-white/10 bg-gray-950">
            <Img uri={p.url} cls="h-full w-full" />
            {i === 0 ? <V cls="absolute left-1 top-1 rounded bg-blue-500 px-1.5"><T cls="text-[9px] font-bold text-white">Prva</T></V> : null}
            <LinearGradient colors={['transparent', 'rgba(0,0,0,0.85)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', padding: 4 }}>
              {i > 0 ? <P disabled={!!busy} onPress={() => act(p, 'first')} accessibilityLabel={`Postavi sliku ${i + 1} kao prvu`} cls="rounded bg-white/20 px-1.5 py-1"><T cls="text-[10px] font-semibold text-white">↑ Prva</T></P> : <V />}
              <P disabled={!!busy} onPress={() => act(p, 'delete')} accessibilityLabel={`Obriši sliku ${i + 1}`} cls="rounded bg-red-500/90 px-1.5 py-1"><T cls="text-[10px] font-bold text-white">✕</T></P>
            </LinearGradient>
          </V>
        ))}
        <P disabled={off} onPress={add} cls={`h-20 w-20 items-center justify-center gap-1 rounded-lg border border-dashed border-white/20 ${off ? 'opacity-50' : ''}`}>
          <T cls="text-xl leading-none text-slate-400">+</T>
          <T cls="text-center text-[10px] font-semibold text-slate-400">{busy || (photos.length ? 'Dodaj još' : 'Dodaj slike')}</T>
        </P>
      </ScrollView>
      {error ? <T cls="mt-1 text-xs text-red-300">{error}</T> : null}
    </V>
  );
}
