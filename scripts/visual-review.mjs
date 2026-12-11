#!/usr/bin/env node
// Visuelle Abnahme einer laufenden Website: Bildschirmfolgen für Desktop und Smartphone,
// Kontaktbögen zum schnellen Sichten und messbare Prüfungen (Barrierefreiheit, Lesbarkeit,
// Schriften, Überlauf, Platzhalter, Hauptaktion, Ladeverhalten).
//
//   npm run review:visual -- http://localhost:3000
//   npm run review:visual -- http://localhost:3000 / /leistungen --design 2 --tablet
//
// Optionen: --pages <n> (automatisch gefundene Unterseiten, Standard 4), --design <1-5>,
// --tablet, --out <ordner>, --no-fail. Die Prüfung liest nur; sie speichert oder sendet nichts.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { SEARCH_SNIPPET_LIMITS, textWidth, titleFits } from '../src/lib/search-readiness.mjs';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  if (index === -1) return fallback;
  const value = args[index + 1];
  args.splice(index, 2);
  return value;
};
const flag = name => {
  const index = args.indexOf(name);
  if (index === -1) return false;
  args.splice(index, 1);
  return true;
};
const pageLimit = Number(option('--pages', '4'));
const design = option('--design');
const outRoot = option('--out', '.checks/visual');
const withTablet = flag('--tablet');
const noFail = flag('--no-fail');
const base = new URL(args.shift() || 'http://localhost:3000');
const requestedPaths = args.length ? args : null;
if (!/^https?:$/.test(base.protocol)) throw new Error('Bitte eine http(s)-Adresse angeben.');

function load(name) {
  try {
    return require(name);
  } catch {
    /* try the globally installed copy */
  }
  for (const dir of (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)) {
    try {
      return createRequire(path.join(dir, 'noop.js'))(name);
    } catch {
      /* next */
    }
  }
  return null;
}
const playwright = load('playwright') || load('@playwright/test');
if (!playwright) {
  console.error(
    'Playwright fehlt. Einmalig einrichten: npm i -D playwright && npx playwright install chromium (oder eine vorhandene Installation über NODE_PATH bereitstellen).',
  );
  process.exit(2);
}
const sharp = load('sharp');
const axeSource = await fs.readFile(require.resolve('axe-core/axe.min.js'), 'utf8').catch(() => null);

const viewports = [
  { name: 'desktop', options: { viewport: { width: 1440, height: 900 } } },
  ...(withTablet
    ? [{ name: 'tablet', options: { viewport: { width: 834, height: 1112 }, isMobile: true, hasTouch: true } }]
    : []),
  {
    name: 'mobile',
    options: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  },
];
const hideOverlays = 'nextjs-portal,[data-nextjs-toast],.ws-review-switcher{display:none!important}';
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve(outRoot, stamp);
await fs.mkdir(outDir, { recursive: true });

const withDesign = pathname => {
  const url = new URL(pathname, base);
  if (design) url.searchParams.set('design', design);
  return url;
};
const slug = pathname => (pathname.replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'start').slice(0, 60);

async function dismissConsent(page) {
  for (const label of [
    /^nur notwendige$/i,
    /^essential only$/i,
    /^only necessary$/i,
    /^ablehnen$/i,
    /^decline$/i,
    /notwendige/i,
    /necessary|essential/i,
  ]) {
    const button = page.getByRole('button', { name: label }).first();
    if (await button.isVisible().catch(() => false)) {
      await button.click().catch(() => {});
      await page.waitForTimeout(300);
      return true;
    }
  }
  return false;
}

async function discoverPaths(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(withDesign('/').href, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  const found = await page
    .evaluate(
      origin =>
        [...document.querySelectorAll('header a[href], nav a[href], footer a[href]')]
          .map(a => new URL(a.getAttribute('href'), location.href))
          .filter(
            url =>
              url.origin === origin &&
              !/\.(pdf|jpg|png|webp|svg|zip)$/i.test(url.pathname) &&
              !url.pathname.startsWith('/admin'),
          )
          .map(url => url.pathname),
      base.origin,
    )
    .catch(() => []);
  await context.close();
  const legal = /impressum|datenschutz|privacy|imprint|agb|widerruf/i;
  return ['/', ...new Set(found.filter(p => p !== '/' && !legal.test(p)))].slice(0, 1 + Math.max(0, pageLimit));
}

// Runs inside the page. Returns measurable findings for one viewport.
function inspect({ viewportName }) {
  const visible = el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return (
      r.width > 0 &&
      r.height > 0 &&
      cs.visibility !== 'hidden' &&
      cs.display !== 'none' &&
      !el.closest('[aria-hidden="true"],[hidden],.ws-review-switcher,nextjs-portal')
    );
  };
  const describe = el => {
    const id = el.id ? '#' + el.id : '';
    const cls = [...el.classList]
      .slice(0, 2)
      .map(c => '.' + c)
      .join('');
    return (el.tagName.toLowerCase() + id + cls).slice(0, 80);
  };
  const textOf = el =>
    [...el.childNodes]
      .filter(n => n.nodeType === 3)
      .map(n => n.textContent)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

  const result = {
    smallText: [],
    fontFallback: [],
    placeholders: [],
    hyphenatedHeadings: [],
    headingFamilies: [],
    overflow: [],
    smallTargets: [],
    hiddenAfterScroll: [],
    images: [],
    meta: {},
    firstViewportAction: null,
  };
  const textElements = [...document.querySelectorAll('body *')].filter(
    el => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH'].includes(el.tagName) && textOf(el).length > 1 && visible(el),
  );
  const seenSmall = new Map();
  for (const el of textElements) {
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize);
    const text = textOf(el);
    // A font size of 0 draws nothing: the text is a label for screen readers, not small print.
    if (size > 0 && size < 11 && Number(cs.opacity) > 0.05) {
      const key = describe(el) + '|' + Math.round(size * 10) / 10;
      if (!seenSmall.has(key))
        seenSmall.set(key, { element: describe(el), size: Math.round(size * 10) / 10, text: text.slice(0, 60) });
    }
  }
  result.smallText = [...seenSmall.values()].slice(0, 25);

  const bodyText = document.body.innerText;
  for (const [pattern, label] of [
    [/\{(year|name|0|1)\}/g, 'Unersetzter Platzhalter'],
    [/lorem ipsum/gi, 'Blindtext'],
    [/\b(undefined|NaN|\[object Object\])\b/g, 'Technischer Rest'],
    [/\bTODO\b|\bFIXME\b/g, 'Arbeitsnotiz'],
  ]) {
    const match = bodyText.match(pattern);
    if (match) result.placeholders.push({ label, sample: [...new Set(match)].slice(0, 4).join(', ') });
  }

  for (const heading of document.querySelectorAll('h1,h2')) {
    if (!visible(heading)) continue;
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    let node;
    let broken = false;
    while (!broken && (node = walker.nextNode())) {
      let index = node.textContent.indexOf('­');
      while (index > 0 && index < node.textContent.length - 1) {
        const before = document.createRange();
        before.setStart(node, index - 1);
        before.setEnd(node, index);
        const after = document.createRange();
        after.setStart(node, index + 1);
        after.setEnd(node, index + 2);
        const tail = after.getClientRects();
        const afterTop = tail.length ? tail[tail.length - 1].top : after.getBoundingClientRect().top;
        if (Math.abs(afterTop - before.getBoundingClientRect().top) > 4) {
          broken = true;
          break;
        }
        index = node.textContent.indexOf('­', index + 1);
      }
    }
    if (broken) result.hyphenatedHeadings.push(heading.textContent.replace(/­/g, '').trim().slice(0, 70));
  }

  // Section headings of one page share a typeface; a second family is usually a section the design did not reach.
  const families = new Map();
  for (const heading of document.querySelectorAll('main h1, main h2')) {
    const box = heading.getBoundingClientRect();
    if (!box.width || !box.height || parseFloat(getComputedStyle(heading).fontSize) < 24) continue;
    const family = getComputedStyle(heading).fontFamily.split(',')[0].replace(/["']/g, '').trim();
    if (!families.has(family)) families.set(family, heading.textContent.trim().slice(0, 40));
  }
  result.headingFamilies = [...families].map(([family, sample]) => ({ family, sample }));

  const width = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > width + 1) {
    result.overflow = [...document.querySelectorAll('body *')]
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > width + 1 && getComputedStyle(el).position !== 'fixed';
      })
      .filter(el => !el.parentElement || el.parentElement.getBoundingClientRect().right <= width + 1)
      .slice(0, 8)
      .map(el => ({ element: describe(el), right: Math.round(el.getBoundingClientRect().right) }));
    result.meta.scrollWidth = document.documentElement.scrollWidth;
  }

  if (viewportName !== 'desktop') {
    result.smallTargets = [...document.querySelectorAll('a[href],button,input,select,textarea,[role="button"],summary')]
      .filter(visible)
      .map(el => ({ el, r: el.getBoundingClientRect() }))
      .filter(
        ({ el, r }) =>
          (r.width < 24 || r.height < 24) &&
          !(el.tagName === 'A' && el.closest('p,li') && getComputedStyle(el).display === 'inline'),
      )
      .slice(0, 12)
      .map(({ el, r }) => ({
        element: describe(el),
        size: Math.round(r.width) + '×' + Math.round(r.height),
        label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
      }));
  }

  result.hiddenAfterScroll = [...document.querySelectorAll('main h1, main h2, main h3, main p, main a, main img')]
    .filter(el => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        cs.visibility !== 'hidden' &&
        !el.closest('[aria-hidden="true"],[hidden],[inert]') &&
        (el.tagName === 'IMG' || textOf(el).length > 12) &&
        Number(cs.opacity) < 0.05 &&
        [...ancestors(el)].every(a => Number(getComputedStyle(a).opacity) > 0.05 || a === el)
      );
    })
    .slice(0, 8)
    .map(el => ({ element: describe(el), text: (textOf(el) || el.getAttribute('alt') || '').slice(0, 50) }));
  function* ancestors(el) {
    let current = el.parentElement;
    while (current && current !== document.body) {
      yield current;
      current = current.parentElement;
    }
  }

  const dpr = window.devicePixelRatio || 1;
  for (const img of document.images) {
    if (!visible(img) || !img.complete || !img.naturalWidth) {
      if (!img.hasAttribute('alt')) result.images.push({ issue: 'Alt-Attribut fehlt', src: img.currentSrc.slice(-60) });
      continue;
    }
    const r = img.getBoundingClientRect();
    if (!img.hasAttribute('alt')) result.images.push({ issue: 'Alt-Attribut fehlt', src: img.currentSrc.slice(-60) });
    const fit = getComputedStyle(img).objectFit;
    const needed = r.width * Math.min(dpr, 2);
    if (fit !== 'contain' && img.naturalWidth < needed * 0.7 && r.width > 160)
      result.images.push({
        issue: `unscharf (${img.naturalWidth}px Quelle für ${Math.round(r.width)}px Anzeige)`,
        src: img.currentSrc.slice(-60),
      });
    if (img.naturalWidth > needed * 3 && img.naturalWidth > 1600)
      result.images.push({
        issue: `übergroß (${img.naturalWidth}px Quelle für ${Math.round(r.width)}px Anzeige)`,
        src: img.currentSrc.slice(-60),
      });
  }
  result.images = result.images.slice(0, 10);

  const description = document.querySelector('meta[name="description"]')?.content || '';
  // Search and AI search (1.53): skipped heading levels in the main content and the schema.org types of the JSON-LD.
  let previousLevel = 0;
  result.headingJumps = [];
  for (const heading of document.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6)')) {
    const level = Number(heading.tagName[1]);
    if (previousLevel && level > previousLevel + 1)
      result.headingJumps.push(
        `h${previousLevel} → h${level} „${heading.textContent.replace(/­/g, '').trim().slice(0, 50)}“`,
      );
    previousLevel = level;
  }
  result.jsonLd = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(script => {
    try {
      const data = JSON.parse(script.textContent);
      return (data['@graph'] ?? [data]).map(node => [].concat(node['@type'] ?? '?').join('+'));
    } catch {
      return ['ungültig'];
    }
  });
  result.meta = {
    ...result.meta,
    title: document.title,
    titleLength: document.title.length,
    description: description.slice(0, 160),
    descriptionLength: description.length,
    h1: [...document.querySelectorAll('h1')]
      .filter(visible)
      .map(h => h.textContent.replace(/­/g, '').trim().slice(0, 80)),
    lang: document.documentElement.lang,
    canonical: document.querySelector('link[rel="canonical"]')?.href || null,
    ogImage: !!document.querySelector('meta[property="og:image"]'),
    robots: document.querySelector('meta[name="robots"]')?.content || null,
  };
  return result;
}

// Asks Chromium which fonts actually drew each text node. Web-font stacks that end up
// in a system font (missing glyphs, failed or skipped loading) are reported, and so is a
// stack whose first family is neither a declared face nor a system font: a renamed or
// bundler-generated family (e.g. a next/font variable) that no @font-face provides.
const systemFamilies = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
  '-apple-system',
  'blinkmacsystemfont',
  'segoe ui',
  'segoe ui variable',
  'roboto',
  'helvetica',
  'helvetica neue',
  'arial',
  'georgia',
  'times',
  'times new roman',
  'courier',
  'courier new',
  'verdana',
  'tahoma',
  'trebuchet ms',
  'menlo',
  'monaco',
  'consolas',
  'sf pro text',
  'sf pro display',
  'sf mono',
  'liberation sans',
  'liberation serif',
  'liberation mono',
  'dejavu sans',
  'dejavu serif',
  'noto sans',
  'noto serif',
  'inherit',
  'initial',
  'unset',
  'revert',
]);
async function fontFallbacks(page) {
  const declared = await page.evaluate(() => [
    ...new Set([...document.fonts].map(face => face.family.replace(/["']/g, '').trim().toLowerCase())),
  ]);
  let cdp;
  try {
    cdp = await page.context().newCDPSession(page);
  } catch {
    return [];
  }
  const found = new Map();
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector: 'h1,h2,h3,h4,p,li,a,button,label,figcaption,blockquote,small,span,strong,em',
    });
    for (const nodeId of nodeIds.slice(0, 700)) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId }).catch(() => ({ fonts: [] }));
      const system = fonts.filter(font => !font.isCustomFont);
      if (system.reduce((sum, font) => sum + font.glyphCount, 0) < 3) continue;
      const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId });
      const stack = computedStyle.find(property => property.name === 'font-family')?.value || '';
      const first = stack.split(',')[0].replace(/["']/g, '').trim();
      const missingFace = !declared.includes(first.toLowerCase());
      if (missingFace && systemFamilies.has(first.toLowerCase())) continue; // an intentional system stack
      const key = stack + '|' + system.map(font => font.familyName).join();
      if (found.has(key)) continue;
      const { outerHTML } = await cdp.send('DOM.getOuterHTML', { nodeId });
      const tag = outerHTML.match(/^<([a-z0-9-]+)([^>]*)>/i);
      const cls =
        tag?.[2]
          .match(/class="([^"]*)"/)?.[1]
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map(c => '.' + c)
          .join('') || '';
      found.set(key, {
        element: (tag?.[1] || 'element') + cls,
        missingFace: missingFace ? first : undefined,
        stack: stack.slice(0, 120),
        drawnWith: system.map(font => `${font.familyName} (${font.glyphCount} Zeichen)`).join(', '),
        text: outerHTML
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 50),
      });
    }
  } finally {
    await cdp.detach().catch(() => {});
  }
  return [...found.values()].slice(0, 12);
}

// First screen: is there a visible primary action outside the site navigation?
/**
 * The first choice of the consent dialog on the first screen: its share of the viewport, and whether it hides more than
 * half of the headline or of the main action. Only the starter's own dialog is measured.
 */
function consentCoverage() {
  const dialog = document.querySelector('.ws-consent-wrap .ws-consent');
  if (!dialog) return null;
  const box = dialog.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const covered = el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.top >= innerHeight) return 0;
    const w = Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left));
    const h = Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top));
    return (w * h) / (r.width * r.height);
  };
  const hides = [];
  const h1 = document.querySelector('main h1');
  if (h1 && covered(h1) > 0.5) hides.push('Hauptüberschrift');
  const action = [...document.querySelectorAll('main a, main button')].find(el => {
    const r = el.getBoundingClientRect();
    return r.width >= 100 && r.height >= 36 && r.top < innerHeight && r.bottom > 0;
  });
  if (action && covered(action) > 0.5) hides.push('Hauptaktion „' + action.textContent.trim().slice(0, 30) + '“');
  // Further controls of the first screen that lie under the card: tabs, toggles and links a visitor would reach for.
  const controls = [...document.querySelectorAll('main a[href], main button, main [role="tab"]')]
    .filter(el => {
      const r = el.getBoundingClientRect();
      return el !== action && r.width >= 44 && r.height >= 24 && covered(el) > 0.5;
    })
    .map(el => (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 24));
  return { share: (box.width * box.height) / (innerWidth * innerHeight), hides, controls };
}

function firstViewportAction() {
  const inNav = el =>
    el.closest('header, nav, [role="navigation"], .ws-consent, .ws-consent-wrap, .ws-review-switcher, footer');
  const candidates = [...document.querySelectorAll('a[href], button')].filter(el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return (
      r.top >= 0 &&
      r.bottom <= innerHeight &&
      r.width >= 80 &&
      r.height >= 36 &&
      cs.visibility !== 'hidden' &&
      Number(cs.opacity) > 0.5 &&
      !inNav(el) &&
      (el.textContent || '').trim().length > 2
    );
  });
  return candidates.slice(0, 3).map(el => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40));
}

// Keyboard path: the focus ring of each stop is compared with the surface it is drawn on. A ring in the text colour
// of a filled button has the colour of the band around the button and cannot be seen.
function focusRing() {
  const el = document.activeElement;
  if (!el || el === document.body || el.closest('.ws-review-switcher,nextjs-portal')) return null;
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = value => {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = value;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  const luminance = ({ r, g, b }) => {
    const channel = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const cs = getComputedStyle(el);
  if (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 1) return null;
  const ring = rgba(cs.outlineColor);
  if (ring.a < 0.9) return null;
  // The ring lies outside the element, on the first opaque surface among its ancestors. A photo or gradient
  // in between cannot be judged from styles alone.
  let surface = null;
  for (let node = el.parentElement; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.backgroundImage !== 'none') return null;
    const color = rgba(style.backgroundColor);
    if (color.a > 0.9) {
      surface = color;
      break;
    }
  }
  surface ||= { r: 255, g: 255, b: 255 };
  const [light, dark] = [luminance(ring), luminance(surface)].sort((a, b) => b - a);
  const text = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28);
  const name = el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '');
  return { element: name, text, ratio: Math.round(((light + 0.05) / (dark + 0.05)) * 10) / 10 };
}

async function focusRings(page) {
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  const seen = new Set();
  const weak = [];
  for (let stop = 0; stop < 40; stop++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(120);
    const ring = await page.evaluate(focusRing).catch(() => null);
    if (!ring) continue;
    const key = ring.element + ring.text;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ring.ratio < 3) weak.push(ring);
  }
  return weak;
}

async function webVitals(page) {
  return page.evaluate(
    () =>
      new Promise(resolve => {
        let lcp = 0;
        let cls = 0;
        try {
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) lcp = Math.max(lcp, entry.startTime);
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch {
          /* unsupported */
        }
        try {
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) cls += entry.value;
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {
          /* unsupported */
        }
        const navigation = performance.getEntriesByType('navigation')[0];
        setTimeout(
          () =>
            resolve({
              lcpMs: Math.round(lcp),
              cls: Math.round(cls * 1000) / 1000,
              transferKB: Math.round(
                (performance.getEntriesByType('resource').reduce((sum, r) => sum + (r.transferSize || 0), 0) +
                  (navigation?.transferSize || 0)) /
                  1024,
              ),
              requests: performance.getEntriesByType('resource').length,
            }),
          400,
        );
      }),
  );
}

async function contactSheet(files, target, viewportName) {
  if (!sharp || !files.length) return [];
  const mobile = viewportName !== 'desktop';
  const [cols, tileW, tileH] = mobile ? [4, 300, 650] : [2, 720, 450];
  const perSheet = mobile ? 4 : 6;
  const sheets = [];
  for (let start = 0; start < files.length; start += perSheet) {
    const chunk = files.slice(start, start + perSheet);
    const tiles = await Promise.all(
      chunk.map(async (file, index) => ({
        input: await sharp(file).resize(tileW, tileH, { fit: 'cover', position: 'top' }).toBuffer(),
        left: (index % cols) * (tileW + 8),
        top: Math.floor(index / cols) * (tileH + 8),
      })),
    );
    const name = `${target}-${String(sheets.length + 1).padStart(2, '0')}.png`;
    await sharp({
      create: {
        width: Math.min(chunk.length, cols) * (tileW + 8) - 8,
        height: Math.ceil(chunk.length / cols) * (tileH + 8) - 8,
        channels: 3,
        background: '#d9d9d9',
      },
    })
      .composite(tiles)
      .png()
      .toFile(name);
    sheets.push(name);
  }
  return sheets;
}

const browser = await playwright.chromium.launch();
const paths = requestedPaths || (await discoverPaths(browser));
const report = { base: base.href, design: design || null, createdAt: new Date().toISOString(), pages: [] };

for (const pathname of paths) {
  const entry = { path: pathname, viewports: {} };
  for (const viewport of viewports) {
    const context = await browser.newContext({ ...viewport.options, locale: 'de-DE' });
    const page = await context.newPage();
    const consoleErrors = [];
    const failedRequests = [];
    page.on('pageerror', error => consoleErrors.push(String(error).slice(0, 180)));
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 180));
    });
    page.on('response', response => {
      if (response.status() >= 400 && !response.url().includes('/_next/webpack-hmr'))
        failedRequests.push(`${response.status()} ${response.url().slice(0, 140)}`);
    });
    const prefix = path.join(outDir, `${slug(pathname)}-${viewport.name}`);
    const response = await page
      .goto(withDesign(pathname).href, { waitUntil: 'networkidle', timeout: 90000 })
      .catch(error => {
        consoleErrors.push('Laden: ' + error.message.slice(0, 120));
        return null;
      });
    await page.addStyleTag({ content: hideOverlays }).catch(() => {});
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${prefix}-0-mit-einwilligung.png` });
    const consent = await page.evaluate(consentCoverage).catch(() => null);
    const consentShown = await dismissConsent(page);
    // A laptop shows a lower first screen: there the card reaches the lede and the main action sooner.
    let consentLaptop = null;
    if (viewport.name === 'desktop' && consent) {
      const laptop = await browser.newContext({ viewport: { width: 1366, height: 700 }, locale: 'de-DE' });
      const laptopPage = await laptop.newPage();
      await laptopPage.goto(withDesign(pathname).href, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
      await laptopPage.addStyleTag({ content: hideOverlays }).catch(() => {});
      await laptopPage.waitForTimeout(900);
      await laptopPage.screenshot({ path: `${prefix}-0-laptop.png` }).catch(() => {});
      consentLaptop = await laptopPage.evaluate(consentCoverage).catch(() => null);
      await laptop.close();
    }
    await page.waitForTimeout(400);
    const action = await page.evaluate(firstViewportAction);
    const vitals = await webVitals(page);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const step = Math.round(viewport.options.viewport.height * 0.85);
    const frames = [];
    for (let y = 0, index = 0; y < height && index < 30; y += step, index++) {
      await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), y);
      await page.waitForTimeout(650);
      const file = `${prefix}-${String(index + 1).padStart(2, '0')}.png`;
      await page.screenshot({ path: file });
      frames.push(file);
    }
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(500);
    const findings = await page.evaluate(inspect, { viewportName: viewport.name });
    findings.fontFallback = await fontFallbacks(page);
    let axe = [];
    if (axeSource) {
      await page.addScriptTag({ content: axeSource });
      axe = await page.evaluate(async () =>
        (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map(v => ({
          id: v.id,
          impact: v.impact,
          count: v.nodes.length,
          help: v.help,
          targets: v.nodes.slice(0, 3).map(n => n.target.join(' ').slice(0, 90)),
        })),
      );
    }
    findings.focusRings = viewport.name === 'desktop' ? await focusRings(page).catch(() => []) : [];
    let reducedMotion = null;
    if (viewport.name === 'mobile') {
      const calm = await browser.newContext({ ...viewport.options, locale: 'de-DE', reducedMotion: 'reduce' });
      const calmPage = await calm.newPage();
      await calmPage.goto(withDesign(pathname).href, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
      await calmPage.addStyleTag({ content: hideOverlays }).catch(() => {});
      await dismissConsent(calmPage);
      await calmPage.waitForTimeout(300);
      await calmPage.screenshot({ path: `${prefix}-ruhig.png` });
      reducedMotion = { firstScreenAction: await calmPage.evaluate(firstViewportAction) };
      await calm.close();
    }
    const sheets = await contactSheet(frames, `${prefix}-bogen`, viewport.name);
    entry.viewports[viewport.name] = {
      status: response?.status() ?? null,
      consentShown,
      consent,
      consentLaptop,
      firstScreenAction: action,
      vitals,
      height,
      frames: frames.length,
      sheets: sheets.map(file => path.relative(process.cwd(), file)),
      findings,
      axe,
      consoleErrors: [...new Set(consoleErrors)].slice(0, 10),
      failedRequests: [...new Set(failedRequests)].slice(0, 10),
      reducedMotion,
    };
    await context.close();
    process.stdout.write(`✓ ${pathname} · ${viewport.name}\n`);
  }
  report.pages.push(entry);
}
await browser.close();

// Classification: errors block a release, warnings need a conscious decision.
const issues = [];
for (const entry of report.pages) {
  for (const [name, v] of Object.entries(entry.viewports)) {
    const where = `${entry.path} · ${name}`;
    const add = (level, text) => issues.push({ level, where, text });
    if (v.status && v.status >= 400) add('error', `HTTP ${v.status}`);
    for (const a of v.axe)
      add(
        a.impact === 'critical' || a.impact === 'serious' ? 'error' : 'warning',
        `axe ${a.id} (${a.impact}, ${a.count}×): ${a.help} → ${a.targets.join(' | ')}`,
      );
    if (v.findings.overflow.length)
      add(
        'error',
        `Horizontaler Überlauf (${v.findings.meta.scrollWidth}px): ${v.findings.overflow.map(o => o.element).join(', ')}`,
      );
    for (const f of v.findings.fontFallback)
      add(
        'error',
        f.missingFace
          ? `Schrift nicht geladen bei ${f.element}: „${f.missingFace}“ ist keine deklarierte Schrift (umbenannte oder vom Bundler erzeugte Familie?), gezeichnet mit ${f.drawnWith} statt ${f.stack} „${f.text}“`
          : `Schrift-Fallback bei ${f.element}: gezeichnet mit ${f.drawnWith} statt ${f.stack} „${f.text}“`,
      );
    for (const p of v.findings.placeholders)
      add(
        p.label === 'Unersetzter Platzhalter' || p.label === 'Technischer Rest' ? 'error' : 'warning',
        `${p.label}: ${p.sample}`,
      );
    if (v.consoleErrors.length) add('error', `Konsolenfehler: ${v.consoleErrors.slice(0, 3).join(' · ')}`);
    if (v.failedRequests.length)
      add('warning', `Fehlgeschlagene Anfragen: ${v.failedRequests.slice(0, 3).join(' · ')}`);
    if (v.findings.meta.h1.length !== 1) add('warning', `${v.findings.meta.h1.length} sichtbare H1-Überschriften`);
    if (name === 'desktop' && v.findings.headingJumps.length)
      add('warning', `Überschriftenebene übersprungen: ${v.findings.headingJumps.slice(0, 3).join(' · ')}`);
    if (name === 'desktop' && (!v.findings.jsonLd.length || v.findings.jsonLd.includes('ungültig')))
      add('error', `Strukturierte Daten fehlen oder sind ungültig (${v.findings.jsonLd.join(', ') || 'keine'})`);
    if (entry.path === '/' && !v.firstScreenAction.length)
      add('warning', 'Keine Hauptaktion im ersten Bildschirm (außerhalb der Navigation)');
    if (v.consent?.hides.length)
      add('error', `Einwilligungsdialog verdeckt im ersten Bildschirm: ${v.consent.hides.join(' · ')}`);
    if (v.consentLaptop?.hides.length)
      add('error', `Einwilligungsdialog verdeckt bei Laptop-Höhe (1366 × 700): ${v.consentLaptop.hides.join(' · ')}`);
    if (name === 'desktop' && v.consent?.controls?.length)
      add(
        'warning',
        `Einwilligungsdialog liegt über Bedienelementen des ersten Bildschirms: ${v.consent.controls.slice(0, 4).join(' · ')}`,
      );
    if (v.consent && v.consent.share > (name === 'mobile' ? 0.34 : 0.16))
      add(
        'warning',
        `Einwilligungsdialog belegt ${Math.round(v.consent.share * 100)} % des ersten Bildschirms (Ziel: höchstens ${name === 'mobile' ? 'ein Drittel' : '16 %'})`,
      );
    if (name === 'desktop' && v.findings.headingFamilies.length > 1)
      add(
        'warning',
        `Überschriften in ${v.findings.headingFamilies.length} Schriften: ${v.findings.headingFamilies.map(h => `${h.family} „${h.sample}“`).join(' · ')}`,
      );
    if (v.findings.smallText.length)
      add(
        'warning',
        `Text unter 11 px:${v.findings.smallText
          .slice(0, 6)
          .map(s => `${s.element} ${s.size}px „${s.text.slice(0, 24)}“`)
          .join(' · ')}`,
      );
    if (name === 'desktop' && v.findings.hyphenatedHeadings.length)
      add('warning', `Silbentrennung in großen Überschriften: ${v.findings.hyphenatedHeadings.join(' | ')}`);
    if (v.findings.hiddenAfterScroll.length)
      add(
        'warning',
        `Nach vollständigem Scrollen noch unsichtbar: ${v.findings.hiddenAfterScroll.map(h => `${h.element} „${h.text}“`).join(' · ')}`,
      );
    if (v.findings.focusRings.length)
      add(
        'warning',
        `Fokusrahmen unter 3:1 zum Untergrund: ${v.findings.focusRings
          .slice(0, 5)
          .map(f => `${f.element} „${f.text}“ ${String(f.ratio).replace('.', ',')}:1`)
          .join(' · ')}`,
      );
    if (v.findings.smallTargets.length)
      add(
        'warning',
        `Touch-Ziele unter 24 px: ${v.findings.smallTargets
          .slice(0, 5)
          .map(t => `${t.element} ${t.size} „${t.label}“`)
          .join(' · ')}`,
      );
    for (const image of v.findings.images)
      add(image.issue.startsWith('Alt') ? 'error' : 'warning', `Bild ${image.issue}: …${image.src}`);
    if (name === 'mobile' && v.vitals.lcpMs > 2500)
      add('warning', `LCP lokal ${v.vitals.lcpMs} ms (Ziel ≤ 2500 ms; im Feld mit echten Besuchern prüfen)`);
    if (v.vitals.cls > 0.1) add('warning', `Layoutverschiebung CLS ${v.vitals.cls} (Ziel ≤ 0,1)`);
    if (
      name === 'desktop' &&
      (v.findings.meta.titleLength < SEARCH_SNIPPET_LIMITS.title.min || !titleFits(v.findings.meta.title))
    )
      add(
        'warning',
        `Seitentitel mit ${v.findings.meta.titleLength} Zeichen (etwa ${textWidth(v.findings.meta.title)} von ${SEARCH_SNIPPET_LIMITS.title.maxWidth} px): „${v.findings.meta.title}“`,
      );
    if (
      name === 'desktop' &&
      (v.findings.meta.descriptionLength < SEARCH_SNIPPET_LIMITS.description.min ||
        v.findings.meta.descriptionLength > SEARCH_SNIPPET_LIMITS.description.max)
    )
      add('warning', `Meta-Beschreibung mit ${v.findings.meta.descriptionLength} Zeichen`);
  }
}
report.issues = issues;
await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

const errors = issues.filter(i => i.level === 'error');
const warnings = issues.filter(i => i.level === 'warning');
const lines = [
  `# Visuelle Abnahme · ${base.href}${design ? ` · Gestaltung ${design}` : ''}`,
  '',
  `${new Date().toLocaleString('de-DE')} · ${report.pages.length} Seite(n) · ${errors.length} Fehler · ${warnings.length} Hinweise`,
  '',
  '## Zuerst ansehen',
  '',
  'Kontaktbögen öffnen und jede Bildschirmhöhe gegen den Qualitätsmaßstab (`skills/website-starter/references/quality-bar.md`) prüfen: Einstieg, erster Beleg, Rhythmus, Lesbarkeit, Übergänge, Footer. Zusätzlich je Seite `*-0-mit-einwilligung.png` (erster Bildschirm mit Einwilligung), `*-desktop-0-laptop.png` (derselbe Einstieg bei 1366 × 700) und `*-mobile-ruhig.png` (reduzierte Bewegung).',
  '',
];
for (const entry of report.pages)
  for (const [name, v] of Object.entries(entry.viewports))
    lines.push(
      `- ${entry.path} · ${name}: ${v.sheets.map(s => '`' + s + '`').join(', ') || `${v.frames} Einzelbilder`} · LCP ${v.vitals.lcpMs} ms · CLS ${v.vitals.cls} · ${v.vitals.transferKB} KB / ${v.vitals.requests} Anfragen · Hauptaktion: ${v.firstScreenAction.join(', ') || '—'}`,
    );
lines.push(
  '',
  '## Fehler',
  '',
  ...(errors.length ? errors.map(i => `- **${i.where}** — ${i.text}`) : ['Keine.']),
  '',
  '## Hinweise',
  '',
  ...(warnings.length ? warnings.map(i => `- **${i.where}** — ${i.text}`) : ['Keine.']),
  '',
);
await fs.writeFile(path.join(outDir, 'report.md'), lines.join('\n'));
console.log(
  `\n${errors.length} Fehler, ${warnings.length} Hinweise → ${path.relative(process.cwd(), path.join(outDir, 'report.md'))}`,
);
if (errors.length && !noFail) process.exitCode = 1;
