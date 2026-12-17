'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { PromoGetApp } from '../../components/promo/Promo';

// Sve što je ranije bilo na webu (termini, profil, panel) sada je u aplikaciji: ovdje su linkovi za preuzimanje.
function Inner() {
  const q = useSearchParams();
  return <PromoGetApp registered={q.get('biznis') === '1'} confirm={q.get('potvrdi') === '1'} />;
}

export default function PreuzmiPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
