// Ikone iste kao na poslo.one (components/Icon.tsx), prenesene u react-native-svg. Ne mijenjati ručno:
// ako se ikona promijeni na webu, prenijeti istu putanju ovdje.
import React, { useContext } from 'react';
import { ThemeCtx } from './ui';
import { mapColor } from './tw';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const PATHS = {
  dashboard: (
    <>
      <Rect x="3" y="3" width="7" height="9" rx="1.5" />
      <Rect x="14" y="3" width="7" height="5" rx="1.5" />
      <Rect x="14" y="12" width="7" height="9" rx="1.5" />
      <Rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  briefcase: (
    <>
      <Rect x="3" y="7" width="18" height="13" rx="2" />
      <Path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18" />
    </>
  ),
  bed: (
    <>
      <Path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" />
      <Circle cx="7" cy="11" r="2" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3" y="4" width="18" height="17" rx="2" />
      <Path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  tag: (
    <>
      <Path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
      <Circle cx="7.5" cy="7.5" r="1.2" />
    </>
  ),
  users: (
    <>
      <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <Circle cx="9" cy="7" r="4" />
      <Path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
    </>
  ),
  settings: <Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  home: <Path d="M3 11l9-8 9 8M5 10v10h14V10" />,
  trending: <Path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  wallet: (
    <>
      <Rect x="2" y="6" width="20" height="14" rx="2" />
      <Path d="M2 10h20M16 15h2" />
    </>
  ),
  check: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M8 12l3 3 5-6" />
    </>
  ),
  cancel: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M9 9l6 6M15 9l-6 6" />
    </>
  ),
  clock: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  plus: <Path d="M12 5v14M5 12h14" />,
  menu: <Path d="M4 6h16M4 12h16M4 18h16" />,
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  palette: (
    <>
      <Path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.5-1.9-.3-1 .4-2.1 1.5-2.1H17a4 4 0 0 0 4-4c0-5-4-10-9-10z" />
      <Circle cx="7.5" cy="11" r="1" />
      <Circle cx="10.5" cy="7" r="1" />
      <Circle cx="15.5" cy="8" r="1" />
    </>
  ),
  building: (
    <>
      <Path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20" />
      <Path d="M8 7h4M8 11h4M8 15h4" />
    </>
  ),
  link: (
    <>
      <Path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <Path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </>
  ),
  copy: (
    <>
      <Rect x="9" y="9" width="12" height="12" rx="2" />
      <Path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </>
  ),
  phone: (
    <Path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  ),
  message: <Path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.2A8 8 0 1 1 21 12z" />,
  target: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Circle cx="12" cy="12" r="5" />
      <Circle cx="12" cy="12" r="1" />
    </>
  ),
  star: <Path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" />,
  qr: (
    <>
      <Rect x="3" y="3" width="7" height="7" rx="1" />
      <Rect x="14" y="3" width="7" height="7" rx="1" />
      <Rect x="3" y="14" width="7" height="7" rx="1" />
      <Path d="M14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4" />
    </>
  ),
  chart: <Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  alert: (
    <>
      <Path d="M12 3l10 18H2z" />
      <Path d="M12 10v4M12 17.5v.01" />
    </>
  ),
  bellOff: <Path d="M8.7 3A6 6 0 0 1 18 8c0 2.1.3 3.7.7 5M6 8c0 7-3 9-3 9h14M13.7 21a2 2 0 0 1-3.4 0M2 2l20 20" />,
  bell: <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />,
  mapPin: (
    <>
      <Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <Circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  smartphone: (
    <>
      <Rect x="6" y="2" width="12" height="20" rx="2.5" />
      <Path d="M11 18h2" />
    </>
  ),
  handshake: <Path d="M11 17l2 2a1.4 1.4 0 0 0 2-2M13 15l2.5 2.5a1.4 1.4 0 0 0 2-2l-3.9-3.9a2 2 0 0 0-2.8 0l-.8.8a1.4 1.4 0 0 1-2-2l2.6-2.6a4 4 0 0 1 4.9-.6l.5.3a2 2 0 0 0 1.5.3L21 7M3 7l2.3.6a2 2 0 0 0 1.4-.1L9 6.5M3 15h2l4 4a1.4 1.4 0 0 0 2-2M3 7v8M21 7v8" />,
  shield: (
    <>
      <Path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />
      <Path d="M9 12l2 2 4-4" />
    </>
  ),
  banknote: (
    <>
      <Rect x="2" y="6" width="20" height="12" rx="2" />
      <Circle cx="12" cy="12" r="2.5" />
      <Path d="M6 12h.01M18 12h.01" />
    </>
  ),
  car: (
    <>
      <Path d="M5 17H3v-4.5l2-5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5l2 5V17h-2" />
      <Path d="M3 12.5h18M9 17h6" />
      <Circle cx="7" cy="17" r="2" />
      <Circle cx="17" cy="17" r="2" />
    </>
  ),
  sun: (
    <>
      <Circle cx="12" cy="12" r="4" />
      <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  sparkles: <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />,
  scissors: (
    <>
      <Circle cx="6" cy="6" r="3" />
      <Circle cx="6" cy="18" r="3" />
      <Path d="M8.1 8.1L20 20M8.1 15.9L20 4" />
    </>
  ),
  mail: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Path d="M3 7l9 6 9-6" />
    </>
  ),
  download: <Path d="M12 3v12M7 10l5 5 5-5M4 21h16" />,
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M20 20l-3.5-3.5" />
    </>
  ),
  pointer: <Path d="M12 19V5M5 12l7-7 7 7" />,
  ball: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7l4 3-1.5 4.5h-5L8 10zM12 3v4M16 10l4.5-1.5M14.5 14.5l2.5 4M9.5 14.5L7 18.5M8 10L3.5 8.5" />
    </>
  ),
  fav: <Path d="M12 20s-7-4.4-8.6-8.7C2.2 8 4.3 5 7.4 5c1.9 0 3.4 1 4.6 2.6C13.2 6 14.7 5 16.6 5c3.1 0 5.2 3 4 6.3C19 15.6 12 20 12 20z" />,
  heart: <Path d="M12 20s-7-4.4-8.6-8.7C2.2 8 4.3 5 7.4 5c1.9 0 3.4 1 4.6 2.6C13.2 6 14.7 5 16.6 5c3.1 0 5.2 3 4 6.3C19 15.6 12 20 12 20zM8 12h2.5l1.5-2.5 2 4 1.5-1.5H17" />,
  hammer: <Path d="M14.5 6.5l3 3M4 20l9-9M13 4l7 7-2.5 2.5-7-7zM9.5 7.5l3-3" />,
  user: <Path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" />,
  back: <Path d="M15 5l-7 7 7 7" />,
  grid: <Path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  moon: <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  monitor: <Path d="M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4" />,
  chevron: <Path d="M6 9l6 6 6-6" />,
  sliders: <Path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" />,
  updown: <Path d="M8 9l4-4 4 4M8 15l4 4 4-4" />,
  logout: <Path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3" />,
  sidebar: <Path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16M15 10l-2 2 2 2" />,
  party: <Path d="M4 20l4.5-12L16 15.5zM14 4l.5 2M19 9l-2 .5M18 4l-2.5 2.5" />,
  // Oko iz components/PasswordInput.tsx (prikaži lozinku).
  eye: (
    <>
      <Path d="M2.5 12C3.5 9.5 7 5 12 5s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7s-8.5-4.5-9.5-7z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 20, color = '#fff', strokeWidth = 1.8, fill = 'none' }: { name: IconName; size?: number; color?: string; strokeWidth?: number; fill?: string }) {
  const th = useContext(ThemeCtx);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={mapColor(fill, th)} stroke={mapColor(color, th)} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </Svg>
  );
}
