// Kontakt klijenta iz PROFILA (auth.users), jedini izvor istine za trenutne podatke.
// Korisnik se prepoznaje isključivo po user_id; ime, telefon i e-mail se nikad ne koriste za spajanje korisnika.
// Ime: poslo_name (ime koje je korisnik postavio u POSLO ONE i koje Google prijava ne prepisuje),
// pa full_name / name (npr. s Google naloga). Isti redoslijed koristi i baza (poslo_sync_customer_contact).

type MetaUser = { email?: string | null; user_metadata?: Record<string, unknown> | null } | null | undefined;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function contactName(meta: Record<string, unknown> | null | undefined): string {
  const m = meta || {};
  return (str(m.poslo_name) || str(m.full_name) || str(m.name)).slice(0, 160);
}

export function contactPhone(meta: Record<string, unknown> | null | undefined): string {
  return str((meta || {}).phone).slice(0, 40);
}

export function profileContact(user: MetaUser) {
  const meta = user?.user_metadata || {};
  return { name: contactName(meta), phone: contactPhone(meta), email: str(user?.email) };
}

// Telefon: cifre, razmaci, +, -, /, zagrade; 6-20 cifara.
export function normalizePhone(value: unknown): string {
  return str(value).replace(/\s+/g, ' ').slice(0, 40);
}

export function isValidPhone(value: unknown): boolean {
  const v = str(value);
  if (!/^[+\d][\d\s\-/()]*$/.test(v)) return false;
  const digits = v.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 20;
}

export function isValidName(value: unknown): boolean {
  const v = str(value);
  return v.length >= 2 && v.length <= 160;
}

// Šta nedostaje u profilu prije rezervacije (e-mail dolazi iz prijave i uvijek postoji kod prijavljenog korisnika).
export function missingContact(user: MetaUser): Array<'name' | 'phone'> {
  const c = profileContact(user);
  const out: Array<'name' | 'phone'> = [];
  if (!isValidName(c.name)) out.push('name');
  if (!isValidPhone(c.phone)) out.push('phone');
  return out;
}
