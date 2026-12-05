import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteFontFiles } from '../src/lib/font-preload';
import { optimizableImage, responsiveSrcSet, withResponsiveImages, RESPONSIVE_WIDTHS } from '../src/lib/responsive-image';
import { CMS_TYPEFACES } from '../src/lib/cms-typefaces';

// What a phone downloads before the largest picture or heading is painted (docs/verification.md, release 1.58.6):
// only the typefaces the design uses, found from the document, and pictures in the width of the screen.
const read = (file: string) => readFileSync(file, 'utf8');

test('a page preloads the faces of its design and no other', () => {
  assert.deepEqual(siteFontFiles({ font: 'manrope' }), ['/cms-fonts/manrope-latin-wght-normal.woff2']);
  assert.deepEqual(siteFontFiles({ font: 'dm-sans' }), ['/cms-fonts/dm-sans-latin-wght-normal.woff2']);
  assert.deepEqual(siteFontFiles({ font: 'manrope', bodyFont: 'inter', headingFont: 'fraunces' }), ['/cms-fonts/inter-latin-wght-normal.woff2', '/cms-fonts/fraunces-latin-wght-normal.woff2']);
  assert.deepEqual(siteFontFiles({ font: 'dm-sans', headingFont: 'dm-sans' }), ['/cms-fonts/dm-sans-latin-wght-normal.woff2']);
  assert.deepEqual(siteFontFiles({ font: 'manrope', bodyFont: 'https://fonts.example.invalid/a.woff2' as never }), ['/cms-fonts/manrope-latin-wght-normal.woff2']);
  for (const typeface of Object.keys(CMS_TYPEFACES)) assert.doesNotThrow(() => read(`public/cms-fonts/${typeface}-latin-wght-normal.woff2`), typeface);
});

test('the stylesheet names the preloaded files, and the root layout preloads nothing', () => {
  const globals = read('src/app/globals.css');
  for (const [family, file, display] of [['DM Sans Variable', 'dm-sans', 'optional'], ['Manrope Variable', 'manrope', 'swap']])
    for (const subset of ['latin', 'latin-ext'])
      assert.ok(globals.includes(`@font-face{font-family:'${family}';font-style:normal;font-display:${display};`) && globals.includes(`src:url(/cms-fonts/${file}-${subset}-wght-normal.woff2) format('woff2-variations')`), `${family} ${subset}`);
  assert.ok(globals.indexOf("@import '@fontsource-variable/manrope'") < globals.indexOf("font-family:'Manrope Variable'"), 'the local rule follows the import and wins');
  // The files in public/cms-fonts are the published @fontsource files, so the rendering does not change.
  for (const [pkg, file] of [['dm-sans', 'dm-sans-latin-wght-normal'], ['dm-sans', 'dm-sans-latin-ext-wght-normal'], ['manrope', 'manrope-latin-wght-normal'], ['manrope', 'manrope-latin-ext-wght-normal']])
    assert.ok(readFileSync(`public/cms-fonts/${file}.woff2`).equals(readFileSync(`node_modules/@fontsource-variable/${pkg}/files/${file}.woff2`)), file);
  const fonts = read('src/app/fonts.ts'), layout = read('src/app/layout.tsx');
  assert.doesNotMatch(fonts, /preload:true/);
  assert.doesNotMatch(layout.replace(/\/\/.*$/gm, ''), /preload|bodyFont/);
  assert.match(read('src/components/site/published-page.tsx'), /preloadSiteFonts\(content\.config\);/);
  for (const file of ['src/app/admin/layout.tsx', 'src/app/members/layout.tsx', 'src/app/coach/layout.tsx', 'src/app/praesentation/layout.tsx', 'src/app/checkout/ergebnis/page.tsx', 'src/app/termin/verwalten/page.tsx'])
    assert.match(read(file), /preloadWorkspaceFont\(\);/, file);
  // Next.js renders the root not-found page into every page's payload, so a preload there would reach every page.
  assert.doesNotMatch(read('src/app/not-found.tsx'), /preload/);
});

test('photos of the website and its Blob store get widths; everything else keeps its address', () => {
  for (const src of ['/media/project/hero.webp', '/placeholders/a.JPG', '/assets/x/y.png', 'https://abc123.public.blob.vercel-storage.com/media/hero-Ab12.jpeg'])
    assert.equal(optimizableImage(src), true, src);
  for (const src of ['', '/media/placeholder-landscape.svg', '/media/a.gif', '/api/media/local/a.webp', '/api/admin/presentations/thumbnail?v=1', '/media/a.webp?v=2', '//cdn.example.invalid/a.webp', 'https://example.invalid/a.webp', 'https://evil.example.invalid/x.public.blob.vercel-storage.com/a.webp', '/_next/static/media/a.webp', 'data:image/png;base64,AAAA'])
    assert.equal(optimizableImage(src), false, src);
  const set = responsiveSrcSet('/media/project/hero bild.webp', undefined, {})!;
  assert.deepEqual(set.split(', ').map(entry => entry.split(' ')[1]), RESPONSIVE_WIDTHS.map(width => width + 'w'));
  assert.ok(set.startsWith('/_next/image?url=%2Fmedia%2Fproject%2Fhero%20bild.webp&w=640&q=75 640w'));
  // A known width: no candidate above it, the original closes the list.
  assert.equal(responsiveSrcSet('/media/a.webp', 1000, {}), '/_next/image?url=%2Fmedia%2Fa.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fa.webp&w=828&q=75 828w, /media/a.webp 1000w');
  assert.equal(responsiveSrcSet('/media/a.webp', 480, {}), undefined);
  assert.match(responsiveSrcSet('/media/a.webp', undefined, { NEXT_DEPLOYMENT_ID: 'dpl_1' })!, /&q=75&dpl=dpl_1 640w/);
  assert.doesNotMatch(responsiveSrcSet('https://abc.public.blob.vercel-storage.com/a.webp', undefined, { NEXT_DEPLOYMENT_ID: 'dpl_1' })!, /dpl=/);
  assert.equal(responsiveSrcSet('/media/a.webp', undefined, { WS_RESPONSIVE_IMAGES: '0' }), undefined);
  // The optimizer's default widths: next.config.ts must not narrow them without this list.
  assert.doesNotMatch(read('next.config.ts'), /deviceSizes|unoptimized|loaderFile/);
});

test('the public page adds widths to pictures in sections without changing the stored content', () => {
  const own = { src: '/media/own.webp', alt: '', position: '50% 50%', srcSet: '/media/own-640.webp 640w' };
  const sections = [
    { id: 'a', content: { heading: 'A', image: { src: '/media/hero.webp', alt: 'Hero', position: '50% 0%' }, items: [{ id: 'i', title: '', text: '', image: { src: '/media/placeholder-landscape.svg', alt: '', position: '50% 50%' } }, { id: 'j', title: '', text: '', image: own }] } },
    { id: 'b', content: { heading: 'B', links: [{ src: '/media/not-an-image.webp' }] } },
  ];
  const before = JSON.stringify(sections);
  const result = withResponsiveImages(sections, {});
  assert.equal(JSON.stringify(sections), before);
  assert.match((result[0].content.image as { srcSet?: string }).srcSet!, /w=640&q=75 640w/);
  assert.equal(result[0].content.image!.src, '/media/hero.webp');
  assert.equal(result[0].content.items![0], sections[0].content.items![0], 'an SVG keeps its object');
  assert.equal(result[0].content.items![1].image, own, 'an own srcSet stays');
  assert.equal(result[1], sections[1], 'sections without pictures are shared');
  assert.equal(withResponsiveImages(sections, { WS_RESPONSIVE_IMAGES: '0' }), sections);
  assert.match(read('src/components/site/published-page.tsx'), /sections:withResponsiveImages\(sections\)/);
  assert.doesNotMatch(read('src/components/site/editable.tsx'), /_next\/image/);
});
