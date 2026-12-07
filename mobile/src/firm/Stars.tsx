import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { V } from '../ui';

const STAR = 'M10 1.6l2.5 5.4 5.9.7-4.4 4 1.2 5.8L10 14.6l-5.2 2.9L6 11.7l-4.4-4 5.9-.7z';

export function Star({ on, size }: { on: boolean; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path d={STAR} fill={on ? '#fbbf24' : '#374151'} />
    </Svg>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <V cls="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} on={i <= Math.round(value)} size={size} />)}
    </V>
  );
}
