// Koji panel dobija firma: po djelatnosti (slug iz kataloga).
// - termini: saloni, dubinsko, agencije za čišćenje, sport, zdravlje, ostalo (kalendar sa slotovima)
// - poslovi: građevina i solari (upiti → ponuda → posao), ili firma koja je sama uključila "Poslove"
// - smjestaj: vile i apartmani (noćenja od datuma do datuma)
export type PanelMode = 'termini' | 'poslovi' | 'smjestaj';

export const JOBS_CATEGORIES = ['gradjevina-i-radovi', 'solarni-sistemi'];
export const STAY_SLUG = 'vile-apartmani';

export function panelModeOf(categorySlug: string, jobsEnabled: boolean): PanelMode {
  if (categorySlug === STAY_SLUG) return 'smjestaj';
  if (jobsEnabled) return 'poslovi';
  return 'termini';
}
