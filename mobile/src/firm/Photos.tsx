import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StatusBar, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Image from '../CImage';
import Icon from '../Icon';
import { T, ThemeCtx, V } from '../ui';
import { useMode } from '../mode';

// Slike usluge: listaju se prstom, tačkice pokazuju gdje ste, dodir otvara galeriju preko cijelog ekrana
// u kojoj se slike i dalje listaju lijevo-desno (kao na Bookingu), s brojačem "2 / 5" i dugmetom za zatvaranje.
// Bez slika se ne prikazuje ništa. compact: mala sličica u redu liste (dodir otvara istu galeriju).
export default function Photos({ photos, width, compact, still }: { photos: string[]; width: number; compact?: boolean; still?: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const list = photos.filter((p) => !failed.includes(p));
  if (!list.length || width <= 0) return null;
  const fail = (p: string) => setFailed((f) => [...f, p]);

  // still: sličica pored usluge bez otvaranja galerije (dodir bira uslugu, kao ostatak reda).
  if (compact && still) {
    return <Image source={{ uri: list[0] }} onError={() => fail(list[0])} style={{ width, height: width, borderRadius: 14, backgroundColor: '#030712' }} resizeMode="cover" />;
  }

  if (compact) {
    return (
      <>
        <Pressable onPress={() => setOpen(0)} hitSlop={4}>
          <Image source={{ uri: list[0] }} onError={() => fail(list[0])} style={{ width, height: width, borderRadius: 12, backgroundColor: '#030712' }} resizeMode="cover" />
          {list.length > 1 ? (
            <V cls="absolute bottom-1 right-1 rounded-md bg-black/70 px-1.5 py-0.5"><T cls="text-[10px] font-bold text-white">{list.length}</T></V>
          ) : null}
        </Pressable>
        <Gallery photos={list} start={open} onClose={() => setOpen(null)} />
      </>
    );
  }

  return <Strip list={list} width={width} onFail={fail} onOpen={setOpen} index={index} setIndex={setIndex} open={open} setOpenNull={() => setOpen(null)} />;
}

// Traka slika: širina stranice se mjeri iz stvarnog okvira (onLayout), pa svaka slika tačno popuni okvir.
// Ranije je slika bila 2 piksela šira od okvira (okvir kartice), pa se kod svake sljedeće slike vidio sve veći komad prethodne.
// Do 8 slika se prikazuju tačkice, a uvijek brojač "3 / 27".
const widths = new Map<number, number>(); // izmjerena širina okvira: sljedeće otvaranje odmah pogodi, bez ponovnog crtanja
function Strip({ list, width, onFail, onOpen, index, setIndex, open, setOpenNull }: {
  list: string[]; width: number; onFail: (p: string) => void; onOpen: (i: number) => void; index: number; setIndex: (i: number) => void; open: number | null; setOpenNull: () => void;
}) {
  const [w, setW] = useState(() => widths.get(width) || width);
  // Prva slika ima prednost: ostale se skidaju tek kako se lista (nekad ih je 30 i više).
  const reach = useRef(0);
  reach.current = Math.max(reach.current, index + 3);
  const h = Math.round(w * 0.62);
  return (
    <V cls="mb-5 overflow-hidden rounded-2xl" onLayout={(e: any) => { const lw = e.nativeEvent.layout.width; if (lw > 0 && Math.abs(lw - w) > 0.1) { widths.set(width, lw); setW(lw); } }}>
      <ScrollView key={w} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / w))}>
        {list.map((p, i) => (
          <Pressable key={p} onPress={() => onOpen(i)} style={{ width: w, height: h }}>
            {i <= reach.current ? <Image source={{ uri: p }} onError={() => onFail(p)} style={{ width: w, height: h, backgroundColor: '#030712' }} resizeMode="cover" /> : null}
          </Pressable>
        ))}
      </ScrollView>
      {list.length > 1 && list.length <= 8 ? (
        <V cls="absolute bottom-2 left-0 right-0 flex flex-row justify-center gap-1.5" pointerEvents="none">
          {list.map((p, i) => <V key={p} cls={`h-1.5 rounded-full ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`} />)}
        </V>
      ) : null}
      {list.length > 1 ? (
        <V cls="absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5" pointerEvents="none"><T cls="text-[11px] font-bold text-white">{index + 1} / {list.length}</T></V>
      ) : null}
      <Gallery photos={list} start={open} onClose={setOpenNull} />
    </V>
  );
}

// Galerija preko cijelog ekrana: FlatList sa initialScrollIndex otvara tačno sliku na koju je kliknuto
// (i na Androidu, gdje ScrollView contentOffset ne radi). Listanje nije umotano u dugme, pa prst slobodno lista.
function Gallery({ photos, start, onClose }: { photos: string[]; start: number | null; onClose: () => void }) {
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(start || 0);
  const listRef = useRef<FlatList<string>>(null);
  const { resolved } = useMode();
  // iOS: Modal pamti boju statusne trake iz trenutka otvaranja, pa se svijetli sat (crna pozadina galerije)
  // postavlja PRIJE otvaranja, a pri zatvaranju vraća boja teme. Galerija je uvijek tamna, i u svijetloj temi.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (start !== null) {
      setIndex(start);
      StatusBar.setBarStyle('light-content', false);
      setVisible(true);
    } else {
      setVisible(false);
      StatusBar.setBarStyle(resolved === 'light' ? 'dark-content' : 'light-content', true);
    }
  }, [start]);
  const go = (i: number) => {
    const next = Math.max(0, Math.min(photos.length - 1, i));
    listRef.current?.scrollToIndex({ index: next, animated: true });
    setIndex(next);
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <StatusBar barStyle="light-content" />
      <ThemeCtx.Provider value={null}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {visible ? (
          <FlatList
            ref={listRef}
            data={photos}
            keyExtractor={(p) => p}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(start || 0, photos.length - 1)}
            getItemLayout={(_, i) => ({ length: screen.width, offset: screen.width * i, index: i })}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / screen.width))}
            renderItem={({ item }) => (
              <View style={{ width: screen.width, height: screen.height, justifyContent: 'center' }}>
                <Image source={{ uri: item }} style={{ width: screen.width, height: screen.height * 0.78 }} resizeMode="contain" />
              </View>
            )}
          />
        ) : null}
        <View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} pointerEvents="box-none">
          <V cls="rounded-full bg-white/10 px-3 py-1.5"><T cls="text-xs font-bold text-white">{index + 1} / {photos.length}</T></V>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Zatvori" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="cancel" size={24} color="#ffffff" />
          </Pressable>
        </View>
        {photos.length > 1 && photos.length <= 12 ? (
          <View style={{ position: 'absolute', bottom: insets.bottom + 24, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 }} pointerEvents="none">
            {photos.map((p, i) => <View key={p} style={{ height: 6, width: i === index ? 16 : 6, borderRadius: 3, backgroundColor: i === index ? '#fff' : 'rgba(255,255,255,0.4)' }} />)}
          </View>
        ) : null}
        {photos.length > 1 && index > 0 ? (
          <Pressable onPress={() => go(index - 1)} hitSlop={8} accessibilityLabel="Prethodna" style={{ position: 'absolute', left: 8, top: screen.height / 2 - 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chevron" size={26} color="rgba(255,255,255,0.8)" /></View>
          </Pressable>
        ) : null}
        {photos.length > 1 && index < photos.length - 1 ? (
          <Pressable onPress={() => go(index + 1)} hitSlop={8} accessibilityLabel="Sljedeća" style={{ position: 'absolute', right: 8, top: screen.height / 2 - 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ transform: [{ rotate: '-90deg' }] }}><Icon name="chevron" size={26} color="rgba(255,255,255,0.8)" /></View>
          </Pressable>
        ) : null}
      </View>
      </ThemeCtx.Provider>
    </Modal>
  );
}
