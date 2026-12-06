// Recenzije na stranici firme: pomoćne funkcije bez pristupa bazi.

export type PublicReview = {
  id: string;
  author_name: string;
  rating: number;
  comment: string | null;
  owner_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

// Javno ime: ime i prvo slovo prezimena ("Harun Ć."), da se ne vidi puno ime klijenta.
export function publicAuthorName(fullName: unknown): string {
  const parts = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Klijent';
  const first = parts[0].slice(0, 40);
  const last = parts.length > 1 ? ` ${parts[parts.length - 1].charAt(0).toUpperCase()}.` : '';
  return first.charAt(0).toUpperCase() + first.slice(1) + last;
}

export function cleanText(value: unknown, max = 1000): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
  return text || null;
}

export function validRating(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

export function summarize(ratings: number[]): { average: number; count: number } {
  const valid = ratings.filter((r) => Number.isFinite(r) && r >= 1 && r <= 5);
  if (!valid.length) return { average: 0, count: 0 };
  return { average: Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10, count: valid.length };
}
