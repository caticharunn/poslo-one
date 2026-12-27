import React from 'react';
import { Image as ExpoImage } from 'expo-image';
import type { ImageStyle, StyleProp } from 'react-native';

// Slike preko expo-image: pamte se u memoriji i na disku telefona, pa se pri ponovnom otvaranju
// i listanju pojave odmah, bez treptanja. Isti oblik kao Image iz React Nativea (source, style, resizeMode, onError).
type Props = {
  source: any;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  onError?: () => void;
  blurRadius?: number;
};
// Slike koje su već prikazane ili unaprijed skinute stoje odmah, bez mekanog pojavljivanja (inače izgleda kao treptaj).
const seen = new Set<string>();
/** Skine slike unaprijed u memoriju telefona, da stranica firme otvori s njima. */
export function warmImages(urls: (string | null | undefined)[]) {
  for (const u of new Set(urls)) {
    if (!u || !u.startsWith('https://') || seen.has(u)) continue;
    ExpoImage.prefetch(u, 'memory-disk').then((ok) => { if (ok) seen.add(u); }).catch(() => {});
  }
}

const FIT = { cover: 'cover', contain: 'contain', stretch: 'fill', center: 'none' } as const;

export default function Image({ source, style, resizeMode = 'cover', onError, blurRadius }: Props) {
  const uri = typeof source?.uri === 'string' ? source.uri : '';
  return <ExpoImage source={source} style={style as any} blurRadius={blurRadius} contentFit={FIT[resizeMode]} cachePolicy="memory-disk" transition={!uri || seen.has(uri) ? 0 : 120} onLoad={() => { if (uri) seen.add(uri); }} onError={onError ? () => onError() : undefined} />;
}
