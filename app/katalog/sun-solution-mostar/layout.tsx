import type { ReactNode } from 'react';
import { firmMetadata } from '../../../utils/firmMetadata';

// Ova firma ima svoju stranicu, pa joj naslov, opis i slika za Google i dijeljenje linka trebaju posebno.
export const dynamic = 'force-dynamic'; // uvijek trenutni naziv i logo firme
export const generateMetadata = () => firmMetadata('sun-solution-mostar');

export default function FirmLayout({ children }: { children: ReactNode }) {
  return children;
}
