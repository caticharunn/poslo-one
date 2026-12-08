import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import Image from '../CImage';
import { T, V } from '../ui';

// Slike usluge: listaju se prstom, tačkice pokazuju gdje ste, dodir otvara sliku preko cijelog ekrana
// (kao components/ServicePhotoCarousel.tsx). Bez slika se ne prikazuje ništa.
export default function Photos({ photos, width }: { photos: string[]; width: number }) {
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const screen = useWindowDimensions();
  const list = photos.filter((p) => !failed.includes(p));
  if (!list.length || width <= 0) return null;
  const h = Math.round(width * 0.62);
  return (
    <V cls="mb-5 overflow-hidden rounded-2xl">
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {list.map((p, i) => (
          <Pressable key={p} onPress={() => setOpen(i)}>
            <Image source={{ uri: p }} onError={() => setFailed((f) => [...f, p])} style={{ width, height: h, backgroundColor: '#030712' }} resizeMode="cover" />
          </Pressable>
        ))}
      </ScrollView>
      {list.length > 1 ? (
        <V cls="absolute bottom-2 left-0 right-0 flex flex-row justify-center gap-1.5">
          {list.map((p, i) => <V key={p} cls={`h-1.5 rounded-full ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`} />)}
        </V>
      ) : null}
      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable onPress={() => setOpen(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center' }}>
          <ScrollView horizontal pagingEnabled contentOffset={{ x: (open || 0) * screen.width, y: 0 }} showsHorizontalScrollIndicator={false}>
            {list.map((p) => <Image key={p} source={{ uri: p }} style={{ width: screen.width, height: screen.height * 0.8 }} resizeMode="contain" />)}
          </ScrollView>
          <T cls="mt-4 text-center text-xs text-gray-400">✕</T>
        </Pressable>
      </Modal>
    </V>
  );
}
