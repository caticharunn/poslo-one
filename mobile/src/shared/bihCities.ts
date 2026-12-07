// Približne koordinate većih gradova u BiH, za filter "U blizini" (firme nemaju tačnu lokaciju, pa se računa po gradu).
const CITIES: Record<string, [number, number]> = {
  sarajevo: [43.8563, 18.4131], mostar: [43.3438, 17.8078], 'banja luka': [44.7722, 17.191], tuzla: [44.5384, 18.6763],
  zenica: [44.2017, 17.9078], bihac: [44.8169, 15.8708], brcko: [44.8727, 18.8106], bijeljina: [44.7564, 19.2144],
  prijedor: [44.9799, 16.7139], doboj: [44.7349, 18.0843], trebinje: [42.7116, 18.3436], travnik: [44.2264, 17.6658],
  cazin: [44.9669, 15.9432], visoko: [43.9889, 18.178], gorazde: [43.6675, 18.9761], konjic: [43.6511, 17.9611],
  capljina: [43.1219, 17.6844], stolac: [43.0839, 17.9586], citluk: [43.2275, 17.6994], 'siroki brijeg': [43.3833, 17.5939],
  ljubuski: [43.1969, 17.5453], livno: [43.8269, 17.0075], jablanica: [43.6608, 17.7619], neum: [42.9233, 17.6158],
  gracanica: [44.7036, 18.3089], gradacac: [44.8792, 18.4272], zivinice: [44.4497, 18.6497], lukavac: [44.5397, 18.5269],
  kakanj: [44.1283, 18.1203], 'novi travnik': [44.1706, 17.6575], vitez: [44.1567, 17.7906], bugojno: [44.0572, 17.4508],
  'gornji vakuf': [43.9381, 17.5883], zepce: [44.4267, 18.0381], maglaj: [44.5481, 18.0997], tesanj: [44.6114, 17.9858],
  ilidza: [43.8297, 18.31], 'velika kladusa': [45.1847, 15.8058], sanski: [44.7581, 16.6681], 'sanski most': [44.7581, 16.6681],
  posusje: [43.4728, 17.3292], tomislavgrad: [43.7186, 17.2256], 'medjugorje': [43.2069, 17.6764],
};

const key = (city: string) =>
  city.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'dj').replace(/\s+/g, ' ').trim();

export function cityCoords(city: string): [number, number] | null {
  const k = key(city);
  if (CITIES[k]) return CITIES[k];
  const hit = Object.keys(CITIES).find((c) => k.startsWith(c) || c.startsWith(k));
  return hit ? CITIES[hit] : null;
}

// Udaljenost u km između dvije tačke (haversine).
export function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
