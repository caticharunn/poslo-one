import { NextResponse } from 'next/server';

// Lemon Squeezy više ne koristimo (plaćanje ide preko PayPala). Poruke iz Lemona se primaju
// i ignorišu, da ni probne ni stare pretplate ne mogu promijeniti paket nijedne firme.
export async function POST() {
  console.log('Lemon Squeezy webhook ignorisan (Lemon je isključen)');
  return NextResponse.json({ ok: true, ignored: true });
}
