// Radni dani za prikaz: "Pon – Sub" kad su zaredom, inače "Pon, Sri, Pet" (u bazi su upisani kao "Pon", "Cet"...).
const CODES = ['pon', 'uto', 'sri', 'cet', 'pet', 'sub', 'ned'];
const LABEL = {
  bs: ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};
const code = (d: string) => d.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3);

export function workDaysText(days: string[], en: boolean): string {
  const idx = [...new Set(days.map((d) => CODES.indexOf(code(d))).filter((i) => i >= 0))].sort((a, b) => a - b);
  const names = en ? LABEL.en : LABEL.bs;
  if (idx.length >= 3 && idx[idx.length - 1] - idx[0] === idx.length - 1) return `${names[idx[0]]} – ${names[idx[idx.length - 1]]}`;
  return idx.map((i) => names[i]).join(', ');
}
