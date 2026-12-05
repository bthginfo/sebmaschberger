import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { preloadWorkspaceFont } from '@/lib/font-preload';

export const metadata: Metadata = {
  title: 'Präsentation',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

export const dynamic = 'force-dynamic';

/** Shared presentations: private pages for people with a link, never indexed or cached. */
export default function Layout({ children }: { children: ReactNode }) {
  preloadWorkspaceFont();
  return children;
}
