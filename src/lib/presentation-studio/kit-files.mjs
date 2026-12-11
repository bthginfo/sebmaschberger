/* Reads the kit sources and a brand package from disk for compose.mjs (Node only). The paths are runtime values
   (turbopackIgnore): Next routes list the kit in outputFileTracingIncludes instead of tracing the whole project. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MODULE_DIR = path.dirname(/* turbopackIgnore: true */ fileURLToPath(import.meta.url));
export const KIT_DIR = path.join(/* turbopackIgnore: true */ MODULE_DIR, 'kit');
export const NEUTRAL_BRAND_DIR = path.join(/* turbopackIgnore: true */ MODULE_DIR, 'brands', 'neutral');

const read = file => readFileSync(/* turbopackIgnore: true */ file, 'utf8');
const sorted = (dir, ext) =>
  readdirSync(/* turbopackIgnore: true */ dir)
    .filter(name => name.endsWith(ext))
    .sort();

/** Engine, styles, library, symbols and guide of the kit, plus the two shared modules. */
export function readKit(kitDir = KIT_DIR) {
  const engineDir = path.join(/* turbopackIgnore: true */ kitDir, 'engine');
  const styleDir = path.join(/* turbopackIgnore: true */ kitDir, 'styles');
  const libraryDir = path.join(/* turbopackIgnore: true */ kitDir, 'library');
  const guideDir = path.join(/* turbopackIgnore: true */ kitDir, 'guide');
  return {
    engine: sorted(engineDir, '.js').map(name => ({
      name,
      source: read(path.join(/* turbopackIgnore: true */ engineDir, name)),
    })),
    styles: sorted(styleDir, '.css').map(name => ({
      name,
      source: read(path.join(/* turbopackIgnore: true */ styleDir, name)),
    })),
    library: sorted(libraryDir, '.json').map(name =>
      JSON.parse(read(path.join(/* turbopackIgnore: true */ libraryDir, name))),
    ),
    icons: JSON.parse(read(path.join(/* turbopackIgnore: true */ kitDir, 'icons.json'))),
    guide: {
      parts: sorted(guideDir, '.md')
        .filter(name => /^\d\d-/.test(name))
        .map(name => read(path.join(/* turbopackIgnore: true */ guideDir, name))),
      shortDe: read(path.join(/* turbopackIgnore: true */ guideDir, 'short.de.md')),
      shortEn: read(path.join(/* turbopackIgnore: true */ guideDir, 'short.en.md')),
    },
    deckFormat: read(
      path.join(/* turbopackIgnore: true */ path.dirname(/* turbopackIgnore: true */ kitDir), 'deck-format.mjs'),
    ),
    catalogue: read(
      path.join(/* turbopackIgnore: true */ path.dirname(/* turbopackIgnore: true */ kitDir), 'catalogue.mjs'),
    ),
  };
}

const MIME = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

/** A file of the package as data URL (SVG as UTF-8 text, everything else base64). */
export function dataUrl(file) {
  const ext = path.extname(/* turbopackIgnore: true */ file).toLowerCase();
  const type = MIME[ext];
  if (!type) throw new Error(`${file}: Dateityp ${ext} wird nicht unterstützt`);
  if (ext === '.svg') return `data:${type};charset=utf-8,${encodeURIComponent(read(file).replace(/\s+/g, ' ').trim())}`;
  return `data:${type};base64,${readFileSync(/* turbopackIgnore: true */ file).toString('base64')}`;
}

/** SVG viewBox or PNG/WebP size, for the aspect ratio of logos. */
function imageSize(file) {
  const ext = path.extname(/* turbopackIgnore: true */ file).toLowerCase();
  if (ext === '.svg') {
    const svg = read(file);
    const box = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
    if (box) return { w: Number(box[1]), h: Number(box[2]) };
    const w = svg.match(/\swidth\s*=\s*["']([\d.]+)/);
    const h = svg.match(/\sheight\s*=\s*["']([\d.]+)/);
    return w && h ? { w: Number(w[1]), h: Number(h[1]) } : null;
  }
  if (ext === '.png') {
    const b = readFileSync(/* turbopackIgnore: true */ file);
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  }
  return null;
}

/**
 * brand.json with every referenced file resolved: logos, favicon, fonts and images become data URLs,
 * the brand CSS and the start deck become text. Paths in brand.json are relative to its folder.
 */
export function readBrand(brandDir = NEUTRAL_BRAND_DIR) {
  const file = path.join(/* turbopackIgnore: true */ brandDir, 'brand.json');
  const brand = JSON.parse(read(file));
  const at = rel => {
    const full = path.resolve(/* turbopackIgnore: true */ brandDir, rel);
    if (!full.startsWith(path.resolve(/* turbopackIgnore: true */ brandDir) + path.sep))
      throw new Error(`${rel}: liegt außerhalb des Markenpakets`);
    if (!existsSync(/* turbopackIgnore: true */ full)) throw new Error(`${rel}: Datei fehlt im Markenpaket`);
    return full;
  };
  const logo = { ...(brand.logo || {}) };
  for (const key of ['dark', 'light', 'mark', 'markLight']) {
    if (!logo[key]) continue;
    const full = at(logo[key]);
    if (key === 'dark') logo.size = imageSize(full);
    if (key === 'mark') logo.markSize = imageSize(full);
    logo[key] = dataUrl(full);
  }
  const fonts = {};
  for (const [role, font] of Object.entries(brand.fonts || {})) {
    const faces = Object.entries(font.files || {}).map(([weight, rel]) => {
      const full = at(rel);
      return {
        weight: Number(weight),
        style: 'normal',
        src: dataUrl(full),
        format: { '.woff': 'woff', '.woff2': 'woff2', '.ttf': 'truetype', '.otf': 'opentype' }[
          path.extname(/* turbopackIgnore: true */ full).toLowerCase()
        ],
      };
    });
    const allMetrics = font.metrics ? JSON.parse(read(at(font.metrics))) : null;
    const metrics = allMetrics ? allMetrics[font.family] || allMetrics : null;
    fonts[role] = {
      family: font.family,
      faces,
      pptx: font.pptx || null,
      metrics,
      fallback: font.fallback || null,
      lineMetrics: font.lineMetrics || null,
    };
  }
  const assets = Object.fromEntries(Object.entries(brand.assets || {}).map(([name, rel]) => [name, dataUrl(at(rel))]));
  return {
    ...brand,
    logo,
    favicon: brand.favicon ? dataUrl(at(brand.favicon)) : '',
    fonts,
    assets,
    // url(./file) in the brand CSS becomes a data URL (the studio loads nothing from outside the file).
    css: brand.css
      ? read(at(brand.css)).replace(
          /url\(\s*(['"]?)\.\/([^'")]+)\1\s*\)/g,
          (match, quote, rel) => `url("${dataUrl(at(rel))}")`,
        )
      : '',
    deck: brand.deck ? read(at(brand.deck)) : '',
  };
}

export const SITE_FONT_DIR = path.join(/* turbopackIgnore: true */ MODULE_DIR, '..', '..', 'assets', 'flyer-fonts');

/**
 * Adds the font files of CMS typefaces to a brand from brandFromSiteConfig(): the static TrueType subsets the Flyer
 * Studio ships (SIL OFL, src/assets/flyer-fonts), every normal weight of the family. TrueType serves the CSS and the
 * fonts embedded in exported PowerPoint files; PowerPoint names come from the files.
 */
export function withSiteFonts(brand, fontDir = SITE_FONT_DIR) {
  const fonts = {};
  for (const [role, font] of Object.entries(brand.fonts || {})) {
    if (!font || !font.typeface || (font.faces && font.faces.length)) {
      fonts[role] = font;
      continue;
    }
    const pattern = new RegExp(`^${font.typeface.replace(/[^a-z0-9-]/g, '')}-(\\d{3})-normal\\.ttf$`);
    const faces = readdirSync(/* turbopackIgnore: true */ fontDir)
      .map(name => [name, name.match(pattern)])
      .filter(([, match]) => match)
      .map(([name, match]) => ({
        weight: Number(match[1]),
        style: 'normal',
        src: dataUrl(path.join(/* turbopackIgnore: true */ fontDir, name)),
        format: 'truetype',
      }))
      .sort((a, b) => a.weight - b.weight);
    if (!faces.length) throw new Error(`Schrift ${font.typeface}: keine Dateien in ${fontDir}`);
    fonts[role] = {
      family: font.family,
      faces,
      pptx: null,
      metrics: null,
      lineMetrics:
        role === 'sans'
          ? lineMetricsOf(
              readFileSync(
                /* turbopackIgnore: true */ path.join(
                  /* turbopackIgnore: true */ fontDir,
                  `${font.typeface}-${faces[0].weight}-normal.ttf`,
                ),
              ),
            )
          : null,
    };
  }
  return { ...brand, fonts };
}

/**
 * Line metrics for fonts with tall vertical metrics: ascent and descent (hhea) scaled so they add up to 1.15 em, the
 * proportions the layouts were designed with. Fonts that are already compact keep their own metrics (null).
 */
export function lineMetricsOf(sfnt) {
  const tables = new Map();
  for (let i = 0; i < sfnt.readUInt16BE(4); i += 1)
    tables.set(sfnt.toString('latin1', 12 + i * 16, 16 + i * 16), sfnt.readUInt32BE(20 + i * 16));
  const head = tables.get('head');
  const hhea = tables.get('hhea');
  if (head === undefined || hhea === undefined) return null;
  const upm = sfnt.readUInt16BE(head + 18);
  const ascent = sfnt.readInt16BE(hhea + 4) / upm;
  const descent = -sfnt.readInt16BE(hhea + 6) / upm;
  if (ascent + descent <= 1.18) return null;
  const scale = 1.15 / (ascent + descent);
  return { ascent: Math.round(ascent * scale * 100), descent: Math.round(descent * scale * 100), lineGap: 0 };
}
