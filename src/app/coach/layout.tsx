import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { preloadWorkspaceFont } from '@/lib/font-preload';

export const metadata: Metadata = {
  title: 'Coach Studio',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function Layout({ children }: { children: ReactNode }) {
  preloadWorkspaceFont();
  return children;
}
