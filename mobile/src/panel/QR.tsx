import React, { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const qrcode = require('qrcode-generator');

// QR kod (isti sadržaj kao QRCodeSVG na webu), crta se preko react-native-svg.
export default function QR({ value, size, margin = 1, fg = '#0a0e18', bg = '#ffffff', level = 'L' }: { value: string; size: number; margin?: number; fg?: string; bg?: string; level?: 'L' | 'M' | 'Q' | 'H' }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, level);
    qr.addData(value);
    qr.make();
    const count: number = qr.getModuleCount();
    let path = '';
    for (let r = 0; r < count; r += 1) for (let c = 0; c < count; c += 1) if (qr.isDark(r, c)) path += `M${c + margin} ${r + margin}h1v1h-1z`;
    return { d: path, n: count + margin * 2 };
  }, [value, margin, level]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges">
      <Rect width={n} height={n} fill={bg} />
      <Path d={d} fill={fg} />
    </Svg>
  );
}
