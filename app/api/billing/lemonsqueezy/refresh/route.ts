import { NextResponse } from 'next/server';

// Lemon Squeezy je isključen: plaćanje ide preko PayPala.
export async function POST() {
  return NextResponse.json({ error: 'Ovaj način plaćanja više nije dostupan.' }, { status: 410 });
}
