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
const FIT = { cover: 'cover', contain: 'contain', stretch: 'fill', center: 'none' } as const;

export default function Image({ source, style, resizeMode = 'cover', onError, blurRadius }: Props) {
  return <ExpoImage source={source} style={style as any} blurRadius={blurRadius} contentFit={FIT[resizeMode]} cachePolicy="memory-disk" transition={120} onError={onError ? () => onError() : undefined} />;
}
