import '@/lib/workspace/modules.css';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { colorModeBootstrap, themeColors } from '@/lib/site-color-mode';
import { projectBrand } from '@/lib/project-brand';
import {creatorDisplayFont} from './fonts';
export const metadata: Metadata = { title: { default: 'Website Starter', template: '%s' }, description: 'Individuelle Website mit eigener Inhaltsverwaltung.', icons: { icon: '/workspace-branding/favicon-32.png' }, referrer: 'strict-origin-when-cross-origin' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: themeColors.dark };
// The root layout reads no request data (no headers(), no cookies()), so public pages are prerendered and served from
// the CDN. English pages set their document language on the page (DocumentLanguage), the CMS and the members area
// through AdminLanguageProvider. tests/static-public-pages.test.ts keeps it that way.
// Fonts are preloaded by the pages (src/lib/font-preload.ts), not here: each page preloads only the faces it shows.
// The site's dark appearance is prerendered on <html>; before the first paint the inline script applies a stored light
// choice on public pages and removes the site appearance from the CMS and the members area.
const privateWorkspace = /^\/(?:admin|members)(?:\/|$)/;
const colorModeScript = `if (${privateWorkspace}.test(location.pathname)) { delete document.documentElement.dataset.sebSite; delete document.documentElement.dataset.sebMode; } else { ${colorModeBootstrap} }`;
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="de" suppressHydrationWarning data-seb-site={projectBrand} data-seb-mode="dark" className={creatorDisplayFont.variable}><body><script id="site-color-mode" dangerouslySetInnerHTML={{ __html: colorModeScript }} />{children}</body></html>;
}
