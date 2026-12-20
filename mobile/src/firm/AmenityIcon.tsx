import React, { useContext } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { ThemeCtx } from '../ui';
import { mapColor } from '../tw';
import type { AmenityIcon as Name } from '../shared/amenities';

// Ikonice sadržaja (WiFi, parking, klima...), linijske kao ostale ikone aplikacije.
type Part = ['p', string] | ['c', number, number, number] | ['r', number, number, number, number, number];
const ICONS: Record<Name, Part[]> = {
  wifi: [['p', 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0'], ['c', 12, 19.5, 0.9]],
  park: [['r', 3, 3, 18, 18, 4], ['p', 'M10 17V7h3.5a3 3 0 0 1 0 6H10']],
  snow: [['p', 'M12 2v20M4 6l16 12M20 6L4 18']],
  kitch: [['p', 'M4 10h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM2 10h20M9 6V4M15 6V4']],
  tv: [['r', 2, 5, 20, 13, 2], ['p', 'M8 21h8']],
  wash: [['r', 4, 2, 16, 20, 2], ['c', 12, 13, 4.5], ['p', 'M8 5.5h.01M11 5.5h.01']],
  balc: [['p', 'M3 21h18M5 21v-7M19 21v-7M9 21v-7M15 21v-7M3 14h18M7 14V5a5 5 0 0 1 10 0v9']],
  plane: [['p', 'M2 16l20-6-3-3-7 2-5-5-2 1 3 6-4 1-2-2-1 1z']],
  bath: [['p', 'M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0']],
  paw: [['c', 7, 9, 1.6], ['c', 12, 6.5, 1.6], ['c', 17, 9, 1.6], ['p', 'M8 17c0-3 2-5 4-5s4 2 4 5c0 2-2 2-4 2s-4 0-4-2z']],
  smoke: [['p', 'M3 3l18 18M3 15h11M18 15h3M18 11c0-2-2-2-2-4']],
  key: [['c', 8, 15, 4], ['p', 'M11 12l9-9M16 7l3 3']],
  bed: [['p', 'M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5'], ['c', 7, 11, 1.6]],
  area: [['p', 'M4 4h16v16H4zM4 9h5V4']],
  people: [['c', 9, 8, 3], ['p', 'M3 20c0-3 3-5 6-5s6 2 6 5M16 15c3 0 5 2 5 5'], ['c', 17, 9, 2.4]],
  pool: [['p', 'M2 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M8 15V5a2 2 0 0 1 4 0M16 15V5a2 2 0 0 0-4 0M8 9h8']],
  hottub: [['p', 'M3 13h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM8 9c0-2 2-2 2-4M13 9c0-2 2-2 2-4']],
  coffee: [['p', 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3']],
  view: [['p', 'M2 20l7-11 4 6 3-4 6 9z'], ['c', 17, 6, 2]],
  fire: [['p', 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 4 0-3 0-5 0-7z']],
  child: [['c', 12, 6, 3], ['p', 'M6 21v-5a6 6 0 0 1 12 0v5M9 21v-4M15 21v-4']],
  access: [['c', 12, 4, 2], ['p', 'M12 7v6h5l2 6M12 10H7M10 13a5 5 0 1 0 6 6']],
  car: [['p', 'M3 16v-4l2-5h14l2 5v4zM3 16v3M21 16v3M5 12h14'], ['c', 7, 15, 0.8], ['c', 17, 15, 0.8]],
  seat: [['p', 'M7 3h6l2 10H7zM6 13h11v3H6zM8 16v5M15 16v5']],
  vac: [['c', 7, 17, 3], ['p', 'M10 17h8l-2-10H9M9 7V3']],
  rug: [['r', 4, 5, 16, 14, 1], ['p', 'M4 9h16M4 15h16']],
  shine: [['p', 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18']],
  drop: [['p', 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z']],
  leaf: [['p', 'M5 19c0-9 5-14 15-14 0 10-5 15-14 15zM5 19l8-8']],
  home: [['p', 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z']],
  clock: [['c', 12, 12, 9], ['p', 'M12 7v5l3 2']],
  card: [['r', 2, 5, 20, 14, 2], ['p', 'M2 10h20M6 15h4']],
  shield: [['p', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4']],
  tool: [['p', 'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-2-2z']],
  shower: [['p', 'M4 21V7a4 4 0 0 1 8 0M9 9h6l-1 2h-4zM10 14v1M12 14v2M14 14v1M11 18v1M13 18v1']],
  ball: [['c', 12, 12, 9], ['p', 'M12 3v18M3 12h18M5.5 5.5c3 3 3 10 0 13M18.5 5.5c-3 3-3 10 0 13']],
  bolt: [['p', 'M13 2L4 14h7l-1 8 9-12h-7z']],
  sun: [['c', 12, 12, 4], ['p', 'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19']],
  check: [['c', 12, 12, 9], ['p', 'M8 12l3 3 5-6']],
  star: [['p', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z']],
  heart: [['p', 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z']],
  gift: [['r', 3, 8, 18, 4, 1], ['p', 'M5 12v8h14v-8M12 8v12M12 8c-2-4-6-3-5 0M12 8c2-4 6-3 5 0']],
};

export default function AmenityIcon({ name, size = 17, color = '#60a5fa' }: { name: Name; size?: number; color?: string }) {
  const th = useContext(ThemeCtx);
  const parts = ICONS[name] || ICONS.check;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={mapColor(color, th)} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {parts.map((p, i) =>
        p[0] === 'p' ? <Path key={i} d={p[1]} />
          : p[0] === 'c' ? <Circle key={i} cx={p[1]} cy={p[2]} r={p[3]} />
            : <Rect key={i} x={p[1]} y={p[2]} width={p[3]} height={p[4]} rx={p[5]} />,
      )}
    </Svg>
  );
}
