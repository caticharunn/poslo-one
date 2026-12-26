import React from 'react';
import { Animated, Linking, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Image from '../CImage';
import Icon, { type IconName } from '../Icon';
import { Glass } from '../Glass';
import { FavHeart, type Favorite } from '../favorites';
import { P, T, V } from '../ui';

// Vrh stranice firme (nacrt 2, 26.12.2026): naslovna slika ide do vrha ekrana, preko nje logo, ime i ocjena,
// a ispod velika dugmad Pozovi, Mapa i radno vrijeme. Tekst preko slike je bijel u obje teme.
const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
const ROUND = 42;

export function heroHeight(top: number, cover: boolean) {
  return top + (cover ? 258 : 176);
}

export default function FirmHero({ name, category, place, cover, logo, onCoverError, rating, certified, slots }: {
  name: string; category: string; place: string; cover: string; logo: string; onCoverError: () => void;
  rating: { average: number; count: number; text: string } | null; certified: string; slots: string;
}) {
  const { top } = useSafeAreaInsets();
  const sub = [category, place].filter(Boolean).join(' · ');
  return (
    <View style={{ height: heroHeight(top, !!cover), backgroundColor: '#0b1224', overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, justifyContent: 'flex-end' }}>
      {cover ? (
        <Image source={{ uri: cover }} onError={onCoverError} style={FILL} resizeMode="cover" />
      ) : logo ? (
        // Bez naslovne slike: zamućeni logo firme, kao na karticama u djelatnosti.
        <Image source={{ uri: logo }} blurRadius={26} style={{ position: 'absolute', left: -20, right: -20, top: -20, bottom: -20, opacity: 0.7 }} resizeMode="cover" />
      ) : (
        <LinearGradient colors={['#1e3a8a', '#0b1224']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={FILL} />
      )}
      <LinearGradient colors={['rgba(3,7,18,0.50)', 'rgba(3,7,18,0.10)', 'rgba(3,7,18,0.72)', 'rgba(3,7,18,0.94)']} locations={[0, 0.32, 0.72, 1]} style={FILL} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 18, gap: 10 }}>
        {certified || slots ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {certified ? <Chip icon="shield" text={certified} color="#bfdbff" /> : null}
            {slots ? <Chip text={slots} color="#a7f3d1" dot="#34d398" /> : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {logo ? <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 68, height: 68, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)' }} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T display cls="text-2xl font-extrabold text-[#fffffe]" numberOfLines={2}>{name}</T>
            {rating && rating.count > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}>
                <Icon name="star" size={14} color="#fbbf25" fill="#fbbf25" />
                <T cls="text-sm font-bold" style={{ color: '#fcd34e' }}>{rating.text}</T>
                <T cls="text-sm" style={{ color: '#cbd5e2' }}>({rating.count})</T>
              </View>
            ) : null}
            {sub ? <T cls="mt-1 text-[13px] font-medium" style={{ color: '#cbd5e2' }} numberOfLines={2}>{sub}</T> : null}
          </View>
        </View>
      </View>
    </View>
  );
}

function Chip({ icon, text, color, dot }: { icon?: IconName; text: string; color: string; dot?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(3,7,18,0.55)' }}>
      {icon ? <Icon name={icon} size={13} color={color} /> : null}
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} /> : null}
      <T cls="text-[11px] font-semibold" style={{ color }}>{text}</T>
    </View>
  );
}

/** Velika dugmad ispod slike. */
export function FirmActions({ items }: { items: { icon: IconName; label: string; sub?: string; url?: string }[] }) {
  if (!items.length) return null;
  return (
    <V cls="flex flex-row gap-2">
      {items.map((it) => (
        <P
          key={it.icon}
          disabled={!it.url}
          onPress={() => { if (it.url) Linking.openURL(it.url).catch(() => {}); }}
          accessibilityRole={it.url ? 'button' : 'text'}
          accessibilityLabel={[it.label, it.sub].filter(Boolean).join(', ')}
          cls="min-h-[78px] flex-1 items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#0b0f19] px-1.5 py-2.5"
        >
          <Icon name={it.icon} size={20} color="#60a5fa" />
          <T cls="text-center text-xs font-bold text-white" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{it.label}</T>
          {it.sub ? <T cls="text-center text-[10px] text-gray-400" numberOfLines={2}>{it.sub}</T> : null}
        </P>
      ))}
    </V>
  );
}

/** Dugmad Nazad i srce stoje gore stalno; kad slika ode gore, iza njih se pojavi traka s imenom firme. */
export function FirmTop({ name, scroll, from, past, fav, back }: { past: boolean; name: string; scroll: Animated.Value; from: number; fav: Favorite | null; back: string }) {
  const { top } = useSafeAreaInsets();
  const opacity = scroll.interpolate({ inputRange: [from - 40, from], outputRange: [0, 1], extrapolate: 'clamp' });
  // Preko slike su dugmad tamna u obje teme, a preko trake prate temu.
  const tone = past ? 'auto' : 'dark';
  const ink = past ? '#ffffff' : '#fffffe';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: top + 54 }}>
      <Animated.View pointerEvents="none" style={[FILL, { opacity }]}>
        <Glass flat style={FILL} />
        <V cls="absolute bottom-0 left-16 right-16 h-[54px] items-center justify-center"><T cls="text-[15px] font-bold text-white" numberOfLines={1}>{name}</T></V>
      </Animated.View>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, top: top + 6, flexDirection: 'row', justifyContent: 'space-between' }}>
        <P onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={8} accessibilityRole="button" accessibilityLabel={back}>
          <Glass radius={ROUND / 2} tone={tone} style={{ width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center' }}>
            <View><Icon name="back" size={22} color={ink} /></View>
          </Glass>
        </P>
        {fav ? (
          <Glass radius={ROUND / 2} tone={tone} style={{ width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center' }}>
            <FavHeart size={20} color={ink} cls="h-[42px] w-[42px] bg-transparent" fav={fav} />
          </Glass>
        ) : null}
      </View>
    </View>
  );
}
