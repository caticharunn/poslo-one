import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { firmMetadata } from '../../../utils/firmMetadata';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return firmMetadata((await params).slug);
}

export default function BusinessLayout({ children }: { children: ReactNode }) {
  return children;
}
