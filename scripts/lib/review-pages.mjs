// Shared helpers of the browser reviews (review:mobile, review:links). Pure functions are exported
// for tests; the browser functions run inside the page through page.evaluate and must stay self-contained.
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Loads a package from the project or from NODE_PATH (a global Playwright installation). */
export function loadOptional(name) {
  try {
    return require(name);
  } catch {
    /* try NODE_PATH */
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

export const playwrightHint =
  'Playwright fehlt. Einmalig einrichten: npm i -D playwright && npx playwright install chromium webkit (oder eine vorhandene Installation über NODE_PATH bereitstellen).';

/**
 * Reads `--name value` and `--flag` switches; returns the remaining positional arguments.
 * @param {string[]} argv
 * @param {{ values?: string[], flags?: string[] }} [names]
 * @returns {{ options: Record<string, string | true>, positional: string[] }}
 */
export function readArguments(argv, { values = [], flags = [] } = {}) {
  /** @type {string[]} */ const rest = [...argv];
  /** @type {Record<string, string | true>} */ const options = {};
  for (const name of values) {
    const index = rest.indexOf('--' + name);
    if (index === -1) continue;
    const value = rest[index + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Wert für --${name} fehlt.`);
    options[name] = value;
    rest.splice(index, 2);
  }
  for (const name of flags) {
    const index = rest.indexOf('--' + name);
    if (index !== -1) {
      options[name] = true;
      rest.splice(index, 1);
    }
  }
  const unknown = rest.find(entry => entry.startsWith('--'));
  if (unknown) throw new Error(`Unbekannte Option: ${unknown}`);
  return { options, positional: rest };
}

const legal = /impressum|datenschutz|privacy|imprint|agb|widerruf|cookie/i;
const skipped =
  /^\/(api|_next|admin|login|members|coach|checkout|og|icon|apple|manifest|robots|sitemap|llms|feed|workspace)/;

/** True for a public page address of this site (no API route, admin area or file). */
export function isPagePath(pathname) {
  return !skipped.test(pathname) && !/\.\w{2,5}$/.test(pathname);
}

/** Paths listed in a sitemap. Hosts are ignored: a local build lists its production domain. */
export function sitemapPaths(xml) {
  const paths = [];
  for (const [, loc] of String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
    try {
      const url = new URL(loc.replace(/&amp;/g, '&'));
      const pathname = url.pathname.replace(/\/$/, '') || '/';
      if (isPagePath(pathname) && !paths.includes(pathname)) paths.push(pathname);
    } catch {
      /* not a URL */
    }
  }
  return paths;
}

/** Start page first, legal pages last, at most `limit` pages besides the start page. */
export function orderPaths(paths, limit = Infinity) {
  const unique = [...new Set(paths.map(entry => entry.replace(/\/$/, '') || '/'))];
  const rest = unique.filter(entry => entry !== '/');
  const ordered = ['/', ...rest.filter(entry => !legal.test(entry)), ...rest.filter(entry => legal.test(entry))];
  return ordered.slice(0, 1 + Math.max(0, limit));
}

/** Page list from /sitemap.xml, otherwise from the links in header, navigation and footer of the start page. */
export async function discoverPaths(browser, base, { limit = Infinity, design } = {}) {
  try {
    const response = await fetch(new URL('/sitemap.xml', base), { redirect: 'follow' });
    if (response.ok) {
      const paths = sitemapPaths(await response.text());
      if (paths.length) return { source: 'sitemap.xml', paths: orderPaths(paths, limit) };
    }
  } catch {
    /* fall back to the navigation */
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(withDesign(base, '/', design).href, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
  const found = await page
    .evaluate(
      origin =>
        [...document.querySelectorAll('header a[href], nav a[href], footer a[href]')]
          .map(a => new URL(a.getAttribute('href'), location.href))
          .filter(url => url.origin === origin)
          .map(url => url.pathname),
      base.origin,
    )
    .catch(() => []);
  await context.close();
  return { source: 'Navigation', paths: orderPaths(['/', ...found.filter(isPagePath)], limit) };
}

export function withDesign(base, pathname, design) {
  const url = new URL(pathname, base);
  if (design) url.searchParams.set('design', design);
  return url;
}

export const pageSlug = pathname =>
  (pathname.replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'start').slice(0, 60);

/** Closes the consent dialog with the most restrictive choice. It appears after hydration, so wait up to `timeout` ms. */
export async function dismissConsent(page, { timeout = 3000 } = {}) {
  const deadline = Date.now() + timeout;
  do {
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
    await page.waitForTimeout(250);
  } while (Date.now() < deadline);
  return false;
}

/**
 * The file behind an image address: `/_next/image?url=/media/a.webp&w=828` and `/media/a.webp?v=2`
 * both become `/media/a.webp`, so responsive copies of one photo count as the same picture.
 */
export function imageKey(source) {
  if (!source) return '';
  try {
    const url = new URL(String(source).replace(/&amp;/g, '&'), 'http://local.invalid');
    const inner = url.searchParams.get('url');
    const target = inner ? new URL(inner, 'http://local.invalid') : url;
    return decodeURIComponent(target.pathname);
  } catch {
    return String(source);
  }
}

/**
 * Alpha of a computed CSS colour, as browsers report it: rgb()/rgba() with commas or a slash, color(srgb … / a),
 * hsl(), hwb(), lab(), lch(), oklab() and oklch(). `transparent` and an alpha of `none` are 0, a missing alpha is 1,
 * a percentage counts per hundred. An unknown value counts as opaque, so an unreadable colour never reports a
 * transparent bar. review:mobile runs this function inside the page as well (see probeScreen).
 */
export function colorAlpha(color) {
  const value = String(color ?? '')
    .trim()
    .toLowerCase();
  if (!value || value === 'transparent') return 0;
  const match = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((.*)\)$/.exec(value);
  if (!match) return 1;
  const body = match[2];
  let alpha;
  if (body.includes('/')) alpha = body.slice(body.lastIndexOf('/') + 1).trim();
  else if (body.includes(',')) alpha = body.split(',').map(part => part.trim())[3];
  if (alpha === undefined || alpha === '') return 1;
  if (alpha === 'none') return 0;
  const number = parseFloat(alpha);
  if (!Number.isFinite(number)) return 1;
  return Math.max(0, Math.min(1, alpha.endsWith('%') ? number / 100 : number));
}

/** Colours inside a computed background-image (gradient stops), for the densest-layer rule of the bar check. */
export function gradientColors(image) {
  return String(image ?? '').match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|\btransparent\b/gi) ?? [];
}

/** Opacity rule for bars that lie over content (header, chapter bar, call dock). */
export function barVerdict({ alpha, blur }) {
  if (alpha >= 0.97) return 'deckend';
  if (blur && alpha >= 0.85) return 'getönter Blur';
  return 'durchsichtig';
}

/** Contact sheet: every screen of one page side by side, in rows of `perRow`. */
export async function contactSheet(sharp, files, target, { tileWidth = 250, perRow = 8, label = '' } = {}) {
  if (!sharp || !files.length) return null;
  const tiles = await Promise.all(
    files.map(file => sharp(file).resize({ width: tileWidth }).toBuffer({ resolveWithObject: true })),
  );
  const tileHeight = Math.max(...tiles.map(tile => tile.info.height));
  const header = label ? 34 : 0;
  const gap = 10;
  const columns = Math.min(perRow, tiles.length);
  const rows = Math.ceil(tiles.length / perRow);
  const width = columns * (tileWidth + gap) + gap;
  const height = header + rows * (tileHeight + gap + 18) + gap;
  const escape = text =>
    text.replace(/[<>&"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char]);
  const numbers = files
    .map(
      (file, index) =>
        `<text x="${gap + (index % perRow) * (tileWidth + gap)}" y="${header + Math.floor(index / perRow) * (tileHeight + gap + 18) + tileHeight + gap + 14}">${escape(path.basename(file, '.png').split('-').pop())}</text>`,
    )
    .join('');
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><style>text{font:600 13px sans-serif;fill:#19324d}</style>${label ? `<text x="${gap}" y="22">${escape(label)}</text>` : ''}${numbers}</svg>`,
  );
  await sharp({ create: { width, height, channels: 3, background: '#d8dee6' } })
    .composite([
      ...tiles.map((tile, index) => ({
        input: tile.data,
        left: gap + (index % perRow) * (tileWidth + gap),
        top: header + Math.floor(index / perRow) * (tileHeight + gap + 18) + gap,
      })),
      { input: overlay, left: 0, top: 0 },
    ])
    .png()
    .toFile(target);
  return target;
}

/** Markdown list of findings, grouped by kind. */
export function findingLines(findings) {
  if (!findings.length) return ['Keine.'];
  const groups = new Map();
  for (const finding of findings) {
    const list = groups.get(finding.kind) ?? [];
    list.push(finding);
    groups.set(finding.kind, list);
  }
  return [...groups].flatMap(([kind, list]) => [
    `### ${kind} (${list.length})`,
    '',
    ...list.map(entry => `- **${entry.where}** — ${entry.detail}`),
    '',
  ]);
}
