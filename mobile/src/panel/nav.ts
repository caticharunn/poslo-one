import { HIDE_PRICING } from '../store';
import type { IconName } from '../Icon';
import type { PanelMode } from '../shared/panelMode';

// Meni panela: prepisano iz app/dashboard/layout.tsx (iste stavke po vrsti firme).
export type NavItem = { href: string; label: string; icon: IconName; exact?: boolean };
const route = (web: string) => web.replace('/dashboard', '/panel') || '/panel';

const BOTTOM_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Danas', icon: 'home', exact: true },
  { href: '/dashboard/reservations', label: 'Termini', icon: 'calendar' },
  { href: '/dashboard/inquiries', label: 'Upiti', icon: 'message' },
  { href: '/dashboard/customers', label: 'Klijenti', icon: 'users' },
];
export const SECTIONS: { title: string; items: NavItem[] }[] = [
  { title: 'Osnovno', items: [
    { href: '/dashboard', label: 'Kontrolna ploča', icon: 'dashboard', exact: true },
    { href: '/dashboard/statistika', label: 'Statistika', icon: 'dashboard' },
    { href: '/dashboard/reservations', label: 'Rezervacije i kalendar', icon: 'calendar' },
    { href: '/dashboard/services', label: 'Usluge, cijene i slike', icon: 'tag' },
    { href: '/dashboard/uposlenici', label: 'Uposlenici', icon: 'users' },
    { href: '/dashboard/inquiries', label: 'Upiti', icon: 'bell' },
    { href: '/dashboard/customers', label: 'Klijenti', icon: 'users' },
    { href: '/dashboard/obavijesti', label: 'Obavijesti klijentima', icon: 'message' },
    { href: '/dashboard/recenzije', label: 'Recenzije', icon: 'star' },
  ] },
  { title: 'Firma', items: [
    { href: '/dashboard/settings', label: 'Podaci o firmi', icon: 'building' },
    { href: '/dashboard/paket', label: HIDE_PRICING ? 'Paket' : 'Paket i plaćanje', icon: 'wallet' },
    { href: '/dashboard/qr-poster', label: 'QR poster za print', icon: 'qr' },
    { href: '/dashboard/preporuke', label: 'Preporuči i zaradi', icon: 'handshake' },
    { href: '/dashboard/izgled', label: 'Izgled panela', icon: 'palette' },
  ] },
];
export const MAIN_BY_MODE: Record<PanelMode, NavItem[]> = {
  termini: SECTIONS[0].items,
  poslovi: [
    { href: '/dashboard', label: 'Kontrolna ploča', icon: 'dashboard', exact: true },
    { href: '/dashboard/inquiries', label: 'Poslovi', icon: 'briefcase' },
    { href: '/dashboard/customers', label: 'Klijenti', icon: 'users' },
    { href: '/dashboard/obavijesti', label: 'Obavijesti klijentima', icon: 'message' },
    { href: '/dashboard/services', label: 'Usluge i cijene', icon: 'tag' },
    { href: '/dashboard/recenzije', label: 'Recenzije', icon: 'star' },
  ],
  smjestaj: [
    { href: '/dashboard', label: 'Kontrolna ploča', icon: 'dashboard', exact: true },
    { href: '/dashboard/kalendar', label: 'Kalendar zauzetosti', icon: 'calendar' },
    { href: '/dashboard/reservations', label: 'Boravci', icon: 'bed' },
    { href: '/dashboard/services', label: 'Smještajne jedinice', icon: 'home' },
    { href: '/dashboard/customers', label: 'Gosti', icon: 'users' },
    { href: '/dashboard/obavijesti', label: 'Obavijesti gostima', icon: 'message' },
    { href: '/dashboard/inquiries', label: 'Upiti', icon: 'bell' },
    { href: '/dashboard/recenzije', label: 'Recenzije', icon: 'star' },
  ],
};
export const BOTTOM_BY_MODE: Record<PanelMode, NavItem[]> = {
  termini: BOTTOM_NAV,
  // Nacrt A (24.12.2026): firme na upit počinju od upita; Danas ostaje u meniju.
  poslovi: [
    { href: '/dashboard/inquiries', label: 'Upiti', icon: 'briefcase' },
    { href: '/dashboard/customers', label: 'Klijenti', icon: 'users' },
    { href: '/dashboard/services', label: 'Usluge', icon: 'tag' },
  ],
  smjestaj: [
    { href: '/dashboard', label: 'Danas', icon: 'home', exact: true },
    { href: '/dashboard/kalendar', label: 'Kalendar', icon: 'calendar' },
    { href: '/dashboard/reservations', label: 'Boravci', icon: 'bed' },
    { href: '/dashboard/customers', label: 'Gosti', icon: 'users' },
  ],
};
export const appRoute = route;
