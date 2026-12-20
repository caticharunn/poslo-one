import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Img, P, T, V, LG } from '../ui';
import { cachedJson, dashFetch } from './business';
import { pickImages } from './image';
import { useAccent } from './theme';
import { hexA } from '../tw';

// Naslovna slika javne stranice: prepisano iz app/dashboard/_components/CoverManager.tsx.
export default function CoverManager({ name, slug }: { name: string; slug?: string | null }) {
  const A = useAccent();
  const cachedCover = cachedJson('/api/dashboard/cover');
  const [cover, setCover] = useState<string>(cachedCover?.cover?.url || '');
  const [loaded, setLoaded] = useState(!!cachedCover);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await dashFetch('/api/dashboard/cover');
        const json = await res.json().catch(() => ({}));
        if (alive && res.ok) setCover(json.cover?.url || '');
      } catch { /* bez naslovne */ } finally { if (alive) setLoaded(true); }
    })();
    return () => { alive = false; };
  }, []);

  const upload = async () => {
    setError('');
    let file;
    try { [file] = await pickImages({ maxSide: 2200 }); } catch { setError('Ovu sliku nije moguće otvoriti. Probajte JPG ili PNG.'); return; }
    if (!file) return;
    setBusy('Čuvam...');
    try {
      const form = new FormData();
      form.append('photo', { ...file, name: 'cover.jpg' } as any);
      const res = await dashFetch('/api/dashboard/cover', { method: 'POST', body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error || 'Slika nije sačuvana.');
      else setCover(json.cover?.url || '');
    } catch {
      setError('Slika nije sačuvana. Provjerite internet i pokušajte ponovo.');
    } finally {
      setBusy('');
    }
  };
  const remove = () => Alert.alert('Ukloniti naslovnu sliku?', '', [{ text: 'Ne', style: 'cancel' }, { text: 'Ukloni', style: 'destructive', onPress: async () => {
    setBusy('Uklanjam...');
    try { const res = await dashFetch('/api/dashboard/cover', { method: 'DELETE' }); if (res.ok) setCover(''); else setError('Slika nije uklonjena.'); }
    catch { setError('Slika nije uklonjena.'); } finally { setBusy(''); }
  } }]);

  return (
    <V cls="min-w-0 overflow-hidden rounded-[14px] border border-white/[0.06] bg-gray-900">
      <V cls="h-44">
        {cover ? (
          <>
            <Img uri={cover} cls="absolute inset-0 h-full w-full" />
            <LG colors={['transparent', 'rgba(3,7,18,0.4)', A.g950]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          </>
        ) : <LG colors={[hexA(A.b900, 0.3), A.g900, A.g950]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />}
        <V cls="absolute bottom-0 left-0 right-0 p-[22px]">
          <T cls="text-[10px] font-bold uppercase tracking-widest text-blue-300">Pregled</T>
          <T cls="text-2xl font-black text-white" numberOfLines={1}>{name || 'Vaša firma'}</T>
        </V>
      </V>
      <V cls="gap-3 p-[22px]">
        <V cls="min-w-0">
          <T cls="font-semibold text-white">Naslovna slika stranice</T>
          <T cls="mt-0.5 text-xs text-slate-400">Vidi se na vrhu stranice vaše firme u aplikaciji, iza naziva firme. Najljepše izgleda položena slika (npr. prostor, apartman, salon).</T>
          {error ? <T cls="mt-1 text-xs text-red-300">{error}</T> : null}
        </V>
        <V cls="flex flex-row gap-2">
          <P disabled={!!busy || !loaded} onPress={upload} cls={`min-h-10 justify-center rounded-[10px] bg-blue-500 px-4 ${busy || !loaded ? 'opacity-50' : ''}`}><T cls="text-sm font-semibold text-white">{busy || (cover ? 'Promijeni' : 'Dodaj naslovnu')}</T></P>
          {cover ? <P disabled={!!busy} onPress={remove} cls="min-h-10 justify-center rounded-[10px] border border-white/10 px-3"><T cls="text-sm font-semibold text-slate-300">Ukloni</T></P> : null}
        </V>
      </V>
    </V>
  );
}
