/* Presentation Studio: composes the offline single-file studio from the kit sources and a brand package.
   Pure functions on strings and objects (no fs, no DOM): the CLI (scripts/presentation-kit/build.mjs) reads the
   files with kit-files.mjs and calls composeStudio(); a server route can do the same with sources it has loaded.
   The engine script does not depend on the brand, so every brand shares one CSP hash. */

import { createHash } from 'node:crypto';
import { renderCatalogue, renderOverview, renderTemplateDirectory } from './catalogue.mjs';

export const STUDIO_VERSION = '2.0.0';

/* Colours -------------------------------------------------------------------------------------------------- */
/** Brand colour roles (JSON keys) and their CSS token names (the names the engine and existing decks use). */
export const COLOR_TOKENS = [
  ['bg', 'bg'],
  ['bgTop', 'bg-top'],
  ['bgBottom', 'bg-bottom'],
  ['surface', 'surface'],
  ['surfaceCode', 'surface-code'],
  ['surfacePanel', 'surface-panel'],
  ['ink', 'ink'],
  ['soft', 'soft'],
  ['muted', 'muted'],
  ['faint', 'faint'],
  ['line', 'line'],
  ['lineStrong', 'line-strong'],
  ['glass', 'glass'],
  ['glassStrong', 'glass-strong'],
  ['brand', 'brand'],
  ['action', 'blue'],
  ['actionHover', 'blue-hover'],
  ['actionDeep', 'blue-deep'],
  ['onAction', 'on-action'],
  ['accent', 'accent'],
  ['accentStrong', 'accent-strong'],
  ['accentPale', 'accent-pale'],
  ['accentTint', 'accent-tint'],
  ['success', 'green'],
  ['info', 'teal'],
  ['warning', 'amber'],
  ['danger', 'red'],
];
export const PAPER_TOKENS = [
  ['paper', 'paper'],
  ['bar', 'paper-bar'],
  ['ink', 'paper-ink'],
  ['muted', 'paper-muted'],
  ['line', 'paper-line'],
  ['success', 'paper-green'],
  ['warning', 'paper-amber'],
  ['danger', 'paper-red'],
];

/** '#rgb', '#rrggbb(aa)', 'rgb(a)(…)' → [r, g, b, a] or null. */
export function parseColor(value) {
  const text = String(value ?? '')
    .trim()
    .toLowerCase();
  const hex = text.match(/^#([\da-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.replace(/./g, ch => ch + ch);
    if (h.length !== 6 && h.length !== 8) return null;
    return [0, 2, 4]
      .map(i => Number.parseInt(h.slice(i, i + 2), 16))
      .concat(h.length === 8 ? Number.parseInt(h.slice(6, 8), 16) / 255 : 1);
  }
  const fn = text.match(/^rgba?\(([^)]+)\)$/);
  if (!fn) return null;
  const parts = fn[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number.parseFloat);
  if (parts.length < 3 || parts.some(Number.isNaN)) return null;
  return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
}
const toHex = ([r, g, b]) =>
  `#${[r, g, b]
    .map(v =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const rgba = ([r, g, b], a) => `rgba(${[r, g, b].map(Math.round).join(', ')}, ${Number(a.toFixed(3))})`;
const mixRgb = (a, b, t) => [0, 1, 2].map(i => a[i] * t + b[i] * (1 - t));

/** WCAG 2 contrast of a colour (alpha composited over the background) against an opaque background. */
export function contrast(fg, bg) {
  const b = parseColor(bg);
  const f = parseColor(fg);
  if (!b || !f) return 0;
  const over = mixRgb(f, b, f[3]);
  const lum = c => {
    const [r, g, bl] = c.map(v => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(over), lum(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

/** Fills derived colours: soft/muted/faint/lines/glass from ink, tints from accent, hover/deep from action. */
function completeMode(mode, input, light) {
  const c = { ...input };
  const need = key => {
    if (!c[key]) throw new Error(`brand.colors.${mode}.${key} fehlt`);
    const parsed = parseColor(c[key]);
    if (!parsed) throw new Error(`brand.colors.${mode}.${key}: keine Farbe (${c[key]})`);
    return parsed;
  };
  const ink = need('ink');
  const bg = need('bg');
  need('accent');
  need('action');
  c.bgTop ||= toHex(mixRgb(need('accent'), bg, light ? 0 : 0.06));
  c.bgBottom ||= toHex(mixRgb([0, 0, 0], bg, light ? 0.04 : 0.3));
  c.surface ||= toHex(mixRgb(need('accent'), bg, light ? 0.06 : 0.12));
  c.surfaceCode ||= toHex(mixRgb(light ? [255, 255, 255] : [0, 0, 0], bg, light ? 0.6 : 0.3));
  c.surfacePanel ||= light ? '#ffffff' : toHex(mixRgb([0, 0, 0], bg, 0.15));
  c.soft ||= rgba(ink, light ? 0.8 : 0.78);
  c.muted ||= rgba(ink, light ? 0.66 : 0.62);
  c.faint ||= rgba(ink, light ? 0.52 : 0.42);
  c.line ||= rgba(ink, light ? 0.12 : 0.1);
  c.lineStrong ||= rgba(ink, light ? 0.22 : 0.2);
  c.glass ||= rgba(ink, light ? 0.035 : 0.045);
  c.glassStrong ||= rgba(ink, light ? 0.065 : 0.08);
  c.brand ||= c.action;
  c.actionHover ||= toHex(mixRgb(light ? [0, 0, 0] : [255, 255, 255], need('action'), 0.14));
  c.actionDeep ||= toHex(mixRgb([0, 0, 0], need('action'), 0.12));
  c.onAction ||= '#ffffff';
  c.accentStrong ||= c.accent;
  c.accentPale ||= toHex(mixRgb(light ? [0, 0, 0] : [255, 255, 255], need('accent'), 0.3));
  c.accentTint ||= rgba(need('accent'), light ? 0.08 : 0.12);
  c.success ||= light ? '#137036' : '#4ade80';
  c.info ||= light ? '#0f766e' : '#2dd4bf';
  c.warning ||= light ? '#a1490a' : '#f6b445';
  c.danger ||= light ? '#c42020' : '#fe5c5c';
  const chart = Array.isArray(c.chart) ? c.chart.slice(0, 6) : [];
  const fallback = [c.accentPale, c.accent, c.accentStrong, c.action, c.brand, c.info];
  c.chart = Array.from({ length: 6 }, (_, i) => chart[i] || fallback[i]);
  for (const [key] of COLOR_TOKENS)
    if (!parseColor(c[key])) throw new Error(`brand.colors.${mode}.${key}: keine Farbe (${c[key]})`);
  c.chart.forEach((value, i) => {
    if (!parseColor(value)) throw new Error(`brand.colors.${mode}.chart[${i}]: keine Farbe (${value})`);
  });
  return c;
}

/** Contrast report of the colour tokens (text roles on the stage, text on action surfaces), per mode. */
export function contrastReport(colors) {
  const out = [];
  for (const mode of ['dark', 'light']) {
    const c = colors[mode];
    const checks = [
      ['ink', c.ink, c.bg, 7],
      ['soft', c.soft, c.bg, 4.5],
      ['muted', c.muted, c.bg, 4.5],
      ['faint', c.faint, c.bg, 3],
      ['accent', c.accent, c.bg, 4.5],
      ['onAction', c.onAction, c.action, 4.5],
      ['ink/surface', c.ink, c.surface, 7],
      ['soft/surface', c.soft, c.surface, 4.5],
    ];
    for (const [role, fg, bg, min] of checks) out.push({ mode, role, ratio: contrast(fg, bg), min });
  }
  return out;
}

/* Brand package ---------------------------------------------------------------------------------------------- */
const DEFAULT_TEXTS = {
  de: {
    character: [
      '**Bühne statt Folie.** Dunkle Bühne mit weichem Licht aus den Akzentfarben (Standard) oder helle Bühne (`mode: light`).',
      '**Eine Akzentfarbe.** `--kn-accent` für Eyebrows, Icons, Linien und Hervorhebungen, `--kn-blue` (Aktionsfarbe) nur für aktive Elemente. Signalfarben nur für Status.',
      '**Große, ruhige Typografie.** Kräftige Headlines in zwei Tönen: Aussage in `--kn-ink`, Einordnung gedimmt.',
      '**Glas und Licht.** Karten sind fast transparent mit feiner Kontur; Hervorhebung durch Verlauf und Glow – nicht durch weitere Farben.',
      '**Bewegung erklärt.** Dinge erscheinen in der Reihenfolge, in der man sie erzählt.',
    ],
    stageDark: 'dunkel mit Lichtverlauf aus den Akzentfarben (Standard)',
    stageLight: 'hell mit zartem Verlauf (`mode: light`, siehe 1a)',
    imagery:
      'Echte Fotos aus dem Arbeitsalltag, ruhige Bildausschnitte, natürliches Licht. Keine Symbolbilder, keine Stockfoto-Posen.',
    voice: 'Klar, freundlich und konkret. Ansprache wie auf der Website.',
    footer: '',
  },
  en: { character: [], stageDark: '', stageLight: '', imagery: '', voice: '', footer: '' },
};

/**
 * Validates and completes a brand package (as read by kit-files.mjs: files already turned into data URLs).
 * Returns { runtime, css, texts, contrast } – runtime is what the engine reads from the kn-brand block.
 */
export function normalizeBrand(input) {
  if (!input || typeof input !== 'object') throw new Error('Markenpaket fehlt');
  const name = String(input.name || '').trim();
  if (!name) throw new Error('brand.name fehlt');
  const colors = input.colors || {};
  const dark = completeMode('dark', colors.dark || {}, false);
  const light = completeMode('light', colors.light || {}, true);
  const paperIn = colors.paper || {};
  const paper = {
    paper: '#f4f6fa',
    bar: '#e6eaf1',
    ink: '#0b1d36',
    muted: '#5a6b85',
    line: '#dde3ec',
    success: '#067647',
    warning: '#b54708',
    danger: '#b42318',
    ...paperIn,
  };
  for (const [key] of PAPER_TOKENS)
    if (!parseColor(paper[key])) throw new Error(`brand.colors.paper.${key}: keine Farbe`);
  const fonts = {};
  for (const role of ['sans', 'mono']) {
    const font = input.fonts && input.fonts[role];
    if (!font) continue;
    if (!font.family || !Array.isArray(font.faces)) throw new Error(`brand.fonts.${role}: family und faces nötig`);
    const line = font.lineMetrics && typeof font.lineMetrics === 'object' ? font.lineMetrics : null;
    fonts[role] = {
      family: String(font.family),
      faces: font.faces.map(face => ({
        weight: Number(face.weight) || 400,
        style: face.style === 'italic' ? 'italic' : 'normal',
        src: String(face.src || ''),
        format: face.format || 'woff',
      })),
      pptx: font.pptx || null,
      metrics: font.metrics || null,
      fallback: font.fallback || null,
      lineMetrics:
        line && ['ascent', 'descent'].every(key => Number.isFinite(Number(line[key])))
          ? { ascent: Number(line.ascent), descent: Number(line.descent), lineGap: Number(line.lineGap) || 0 }
          : null,
    };
  }
  if (!fonts.sans) throw new Error('brand.fonts.sans fehlt');
  const texts = {
    de: { ...DEFAULT_TEXTS.de, ...(input.texts && input.texts.de) },
    en: { ...DEFAULT_TEXTS.en, ...(input.texts && input.texts.en) },
  };
  const logo = input.logo || {};
  const runtime = {
    id: String(input.id || 'brand'),
    name,
    legalName: String(input.legalName || ''),
    domain: String(input.domain || ''),
    lang: input.lang === 'en' ? 'en' : 'de',
    claims: [].concat(input.claims || []).map(String),
    studioVersion: STUDIO_VERSION,
    logo: {
      dark: logo.dark || '',
      light: logo.light || logo.dark || '',
      mark: logo.mark || '',
      markLight: logo.markLight || logo.mark || '',
      size: logo.size || null,
      markSize: logo.markSize || null,
    },
    colors: { dark, light, paper },
    fonts: Object.fromEntries(
      Object.entries(fonts).map(([role, font]) => [
        role,
        {
          family: font.family,
          faces: font.faces.map(({ weight, style }) => ({ weight, style })),
          pptx: font.pptx,
          metrics: font.metrics,
        },
      ]),
    ),
    footer: { de: texts.de.footer || '', en: texts.en.footer || texts.de.footer || '' },
  };
  return {
    runtime,
    fonts,
    texts,
    favicon: input.favicon || logo.mark || logo.dark || '',
    css: String(input.css || ''),
    stage: input.stage || {},
    assets: input.assets || {},
    deck: input.deck || '',
    contrast: contrastReport({ dark, light }),
  };
}

/* CSS ------------------------------------------------------------------------------------------------------------ */
const cssFamily = name => `'${String(name).replace(/['\\]/g, '')}'`;

/**
 * @font-face rules: only the weights the package ships, each once. lineMetrics (percent of the em) evens out fonts with
 * tall vertical metrics, so the line boxes of the layouts keep the proportions they were designed with.
 */
export function fontFacesCss(brand) {
  const out = [];
  for (const font of Object.values(brand.fonts)) {
    const line = font.lineMetrics
      ? `;ascent-override:${font.lineMetrics.ascent}%;descent-override:${font.lineMetrics.descent}%;line-gap-override:${font.lineMetrics.lineGap}%`
      : '';
    for (const face of font.faces) {
      if (!face.src) continue;
      out.push(
        `@font-face{font-family:${cssFamily(font.family)};src:url(${face.src}) format('${face.format}');font-weight:${face.weight};font-style:${face.style};font-display:block${line}}`,
      );
    }
  }
  return out.join('\n');
}

/** Design tokens: current mode (--kn-*), and both palettes as constants (--kn-dark-*, --kn-light-*) with RGB channels. */
export function tokensCss(brand) {
  const { dark, light, paper } = brand.runtime.colors;
  const sans = brand.fonts.sans;
  const mono = brand.fonts.mono;
  const channels = value => {
    const c = parseColor(value);
    return c ? c.slice(0, 3).map(Math.round).join(', ') : null;
  };
  const modeTokens = c => {
    const out = [];
    for (const [key, token] of COLOR_TOKENS) out.push([token, key === 'surfacePanel' ? null : c[key]]);
    c.chart.forEach((value, i) => out.push([`chart-${i + 1}`, value]));
    for (const [key, token] of PAPER_TOKENS) out.push([token, paper[key]]);
    return out;
  };
  const decl = (prefix, list) =>
    list
      .filter(([, value]) => value)
      .map(([token, value]) => {
        const rgb = parseColor(value)?.[3] === 1 ? channels(value) : null;
        return `  --kn-${prefix}${token}: ${value};${rgb ? `\n  --kn-${prefix}${token}-rgb: ${rgb};` : ''}`;
      })
      .join('\n');
  const panel = (c, alpha) =>
    `  --kn-surface-panel: rgba(${channels(c.surfacePanel)}, ${alpha});\n  --kn-surface-panel-rgb: ${channels(c.surfacePanel)};`;
  const constants = mode => {
    const c = mode === 'dark' ? dark : light;
    return `${decl(`${mode}-`, modeTokens(c))}\n  --kn-${mode}-surface-panel: ${c.surfacePanel};\n  --kn-${mode}-surface-panel-rgb: ${channels(c.surfacePanel)};`;
  };
  const stageDark =
    brand.stage.dark ||
    'radial-gradient(1340px 650px at 88% -12%, rgba(var(--kn-blue-rgb), 0.3), transparent 62%),\n    radial-gradient(1150px 760px at -8% 118%, rgba(var(--kn-brand-rgb), 0.26), transparent 60%),\n    linear-gradient(180deg, var(--kn-bg-top) 0%, var(--kn-bg) 58%, var(--kn-bg-bottom) 100%)';
  const stageLight =
    brand.stage.light ||
    'radial-gradient(1340px 650px at 88% -12%, rgba(var(--kn-blue-rgb), 0.1), transparent 62%),\n    radial-gradient(1150px 760px at -8% 118%, rgba(var(--kn-brand-rgb), 0.07), transparent 60%),\n    linear-gradient(180deg, var(--kn-bg-top) 0%, color-mix(in srgb, var(--kn-bg-top) 55%, var(--kn-bg-bottom)) 58%, var(--kn-bg-bottom) 100%)';
  const fallbackSans = sans.fallback || "'Segoe UI', system-ui, -apple-system, sans-serif";
  const fallbackMono = (mono && mono.fallback) || "'Cascadia Code', Consolas, ui-monospace, monospace";
  return `/* Design tokens of the brand package "${brand.runtime.name}". Generated by the build – edit brand.json, not this block.
   All sizes are canvas pixels on the 1920 × 1080 stage. --kn-blue is the action colour (historical name). */
:root {
${constants('dark')}
${constants('light')}
}
:root,
.kn-mode-dark {
${decl('', modeTokens(dark))}
${panel(dark, 0.96)}
  --kn-action: var(--kn-blue);
  --kn-success: var(--kn-green);
  --kn-info: var(--kn-teal);
  --kn-warning: var(--kn-amber);
  --kn-danger: var(--kn-red);
  --kn-font: ${cssFamily(sans.family)}, ${fallbackSans};
  --kn-mono: ${mono ? `${cssFamily(mono.family)}, ` : ''}${fallbackMono};
  --kn-size-hero: 112px;
  --kn-size-xl: 96px;
  --kn-size-title: 76px;
  --kn-size-statement: 68px;
  --kn-size-h3: 27px;
  --kn-size-lead: 27px;
  --kn-size-body: 20px;
  --kn-size-small: 17px;
  --kn-size-eyebrow: 17px;
  --kn-radius-s: 12px;
  --kn-radius-m: 18px;
  --kn-radius-l: 26px;
  --kn-radius-pill: 999px;
  --kn-shadow-card: 0 40px 90px -40px rgba(0, 0, 0, 0.8);
  --kn-shadow-float: 0 60px 120px -40px rgba(0, 0, 0, 0.85);
  --kn-glow-blue: 0 16px 44px -14px rgba(var(--kn-blue-rgb), 0.95);
  --kn-glow-accent: 0 0 80px rgba(var(--kn-blue-rgb), 0.35);
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-io: cubic-bezier(0.7, 0, 0.2, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --kn-dur: 0.8s;
  --kn-stage:
    ${stageDark};
}
.kn-mode-light {
${decl('', modeTokens(light))}
${panel(light, 0.96)}
  --kn-shadow-card: 0 30px 70px -40px rgba(var(--kn-light-ink-rgb), 0.32);
  --kn-shadow-float: 0 40px 90px -40px rgba(var(--kn-light-ink-rgb), 0.38);
  --kn-glow-blue: 0 14px 36px -16px rgba(var(--kn-blue-rgb), 0.55);
  --kn-glow-accent: 0 0 80px rgba(var(--kn-blue-rgb), 0.12);
  --kn-stage:
    ${stageLight};
}
.kn-brand .kn-logo-light {
  display: none;
}
.kn.is-light .kn-brand .kn-logo-light,
.kn-chrome-light > .kn-top .kn-logo-light {
  display: block;
}
.kn.is-light .kn-brand .kn-logo-dark:has(+ .kn-logo-light),
.kn-chrome-light > .kn-top .kn-logo-dark:has(+ .kn-logo-light) {
  display: none;
}`;
}

/** Simple, safe CSS minification (comments and whitespace only; strings and url() data stay untouched). */
export function minifyCss(css) {
  const parts = [];
  const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^)]*\))|\/\*[\s\S]*?\*\/|([^"'/u]+|[/u])/g;
  for (const m of css.matchAll(re)) {
    if (m[1]) parts.push(m[1]);
    else if (m[2])
      parts.push(
        m[2]
          .replace(/\s+/g, ' ')
          .replace(/ ?([{};,>]) ?/g, '$1')
          .replace(/;}/g, '}'),
      );
  }
  return parts.join('').trim();
}

/* Guide ------------------------------------------------------------------------------------------------------- */
const mdTable = (head, rows) =>
  [
    `| ${head.join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rows.map(row => `| ${row.join(' | ')} |`),
  ].join('\n');

function tokenTable(brand) {
  const { dark, light, paper } = brand.runtime.colors;
  const v = value => `\`${value}\``;
  const rows = [
    ['`--kn-bg`', v(dark.bg), v(light.bg), 'Bühne (Mitte des Verlaufs)'],
    [
      '`--kn-bg-top` / `--kn-bg-bottom`',
      `${v(dark.bgTop)} / ${v(dark.bgBottom)}`,
      `${v(light.bgTop)} / ${v(light.bgBottom)}`,
      'Verlauf oben / unten',
    ],
    ['`--kn-surface`', v(dark.surface), v(light.surface), 'Erhabene Flächen (Knoten, Panels)'],
    ['`--kn-ink`', v(dark.ink), v(light.ink), 'Headlines, wichtige Werte'],
    ['`--kn-soft`', v(dark.soft), v(light.soft), 'Fließtext, Lead'],
    ['`--kn-muted`', v(dark.muted), v(light.muted), 'Zweite Headline-Zeile, Beschriftungen'],
    ['`--kn-faint`', v(dark.faint), v(light.faint), 'Fußnoten, Nummern'],
    [
      '`--kn-line` / `--kn-line-strong`',
      `${v(dark.line)} / ${v(dark.lineStrong)}`,
      `${v(light.line)} / ${v(light.lineStrong)}`,
      'Konturen, Trennlinien',
    ],
    [
      '`--kn-glass` / `--kn-glass-strong`',
      `${v(dark.glass)} / ${v(dark.glassStrong)}`,
      `${v(light.glass)} / ${v(light.glassStrong)}`,
      'Kartenflächen',
    ],
    ['`--kn-accent`', v(dark.accent), v(light.accent), '**Der** Akzent: Eyebrows, Icons, Linien, Hervorhebungen'],
    ['`--kn-accent-strong`', v(dark.accentStrong), v(light.accentStrong), 'Verläufe, Balken'],
    ['`--kn-accent-pale`', v(dark.accentPale), v(light.accentPale), 'Sehr helle Akzente'],
    [
      '`--kn-blue` (= `--kn-action`) / `--kn-blue-hover`',
      `${v(dark.action)} / ${v(dark.actionHover)}`,
      `${v(light.action)} / ${v(light.actionHover)}`,
      'Aktionsfarbe: Buttons, aktiver Zustand, aktueller Schritt',
    ],
    ['`--kn-brand`', v(dark.brand), v(light.brand), `Markenfarbe von ${brand.runtime.name} (Verläufe, Avatare)`],
    [
      '`--kn-green` `--kn-amber` `--kn-red` `--kn-teal`',
      [dark.success, dark.warning, dark.danger, dark.info].map(v).join(' '),
      [light.success, light.warning, light.danger, light.info].map(v).join(' '),
      'Nur Status (erledigt, offen, Fehler, Info)',
    ],
    [
      '`--kn-chart-1` … `--kn-chart-6`',
      dark.chart.map(v).join(' '),
      light.chart.map(v).join(' '),
      'Diagrammreihen in dieser Reihenfolge',
    ],
    ['`--kn-paper`', v(paper.paper), v(paper.paper), 'Helle Produktflächen (Browser-Mockups)'],
    [
      '`--kn-paper-ink` / `--kn-paper-muted` / `--kn-paper-line`',
      `${v(paper.ink)} / ${v(paper.muted)} / ${v(paper.line)}`,
      '–',
      'Text, Nebentext, Linien auf hellen Flächen',
    ],
  ];
  return mdTable(['Token', 'Dunkel', 'Hell', 'Verwendung'], rows);
}

function typography(brand) {
  const sans = brand.fonts.sans;
  const mono = brand.fonts.mono;
  const weights = [...new Set(sans.faces.map(face => face.weight))].sort((a, b) => a - b).join(', ');
  return `Schrift **${sans.family}** (Schnitte ${weights}: 400 Text, 500 Labels, 700 Headlines)${mono ? `, **${mono.family}** für Code` : ', Code in der Systemschrift für Festbreite'}. Die Schriften sind in der Studio-Datei eingebettet und frei lizenziert (SIL Open Font License).`;
}

/** The AI guide for one brand: placeholders filled, overview and catalogue generated from the library. */
export function renderGuide(kit, brand) {
  const r = brand.runtime;
  const de = brand.texts.de;
  const total = kit.library.reduce((sum, c) => sum + c.templates.length, 0);
  const iconNames = Object.keys(kit.icons.paths)
    .filter(name => name !== 'dot')
    .sort((a, b) => a.localeCompare(b, 'en'));
  const values = {
    'brand.name': r.name,
    'brand.legalName': r.legalName || r.name,
    'brand.domain': r.domain || 'example.com',
    'brand.stage.dark': de.stageDark,
    'brand.stage.light': de.stageLight,
    'brand.character': de.character.map(line => `- ${line}`).join('\n'),
    'brand.imagery': de.imagery,
    'brand.voice': de.voice,
    'brand.footer': de.footer || '–',
    'brand.tokens': tokenTable(brand),
    'brand.typography': typography(brand),
    'brand.font': brand.fonts.sans.family,
    'brand.accent.dark': r.colors.dark.accent,
    'brand.accent.light': r.colors.light.accent,
    'brand.ink.light': r.colors.light.ink,
    'brand.action.dark': r.colors.dark.action,
    'studio.version': STUDIO_VERSION,
    'library.count': String(total),
    'library.overview': renderOverview(kit.library),
    'icons.list': iconNames.map(name => `\`${name}\``).join(' · '),
    'layouts.count': '58',
  };
  const fill = text =>
    text.replace(/\{\{([\w.]+)\}\}/g, (match, key) => {
      if (key === 'short.de') return fill(kit.guide.shortDe).replace(/^## /gm, '### ');
      if (!(key in values)) throw new Error(`Platzhalter {{${key}}} unbekannt`);
      return values[key];
    });
  const parts = kit.guide.parts.map(fill);
  parts.push(renderCatalogue(kit.library));
  return `${parts
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}

/* Document --------------------------------------------------------------------------------------------------- */
/** Removes the export keywords of the shared modules when they are bundled into the engine. */
export const stripExports = source => source.replace(/^export (?=(?:async\s+)?function\b|const\b|let\b|class\b)/gm, '');

/** The engine script (brand-independent): shared modules first, then the engine files in name order. */
export function engineScript(kit) {
  const body = [stripExports(kit.deckFormat), stripExports(kit.catalogue), ...kit.engine.map(file => file.source)].join(
    '\n',
  );
  return `'use strict';\n(() => {\n${body}\n})();\n`;
}

const escHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = text => escHtml(text).replace(/"/g, '&quot;');
const jsonBlock = value =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
export const sha256 = text => createHash('sha256').update(text, 'utf8').digest('base64');

/**
 * The offline studio as one HTML file.
 * kit: sources from readKit(); brand: input for normalizeBrand(); deck: deck script; data: { id, assets, start, host }.
 * options: { minifyJs(code) → code, connectSrc } – connectSrc only for a server that the studio may call itself.
 */
export function composeStudio({ kit, brand: brandInput, deck = '', data = {}, options = {} }) {
  const brand = normalizeBrand(brandInput);
  const r = brand.runtime;
  const guide = renderGuide(kit, brand);
  let engine = engineScript(kit);
  if (options.minifyJs) engine = options.minifyJs(engine);
  const hash = sha256(engine);
  const css = minifyCss(
    [fontFacesCss(brand), tokensCss(brand), ...kit.styles.map(file => file.source), brand.css]
      .filter(Boolean)
      .join('\n'),
  );
  const deckText = String(deck || brand.deck || '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const deckBlock = deckText.replace(/<(\/script|!--)/gi, '<\\$1');
  const assets = { ...brand.assets, ...(data.assets || {}) };
  const deckData = {
    id: data.id || 'studio-blank',
    saved: data.saved || 0,
    assets,
    ...(data.start ? { start: data.start } : {}),
    ...(data.host ? { host: data.host } : {}),
    ...(data.server ? { server: data.server } : {}),
    ...(data.home ? { home: data.home } : {}),
  };
  const kitData = {
    icons: kit.icons,
    aiShort: {
      de: `${kit.guide.shortDe.trim()}\n\n${renderTemplateDirectory(kit.library, 'de')}`,
      en: `${kit.guide.shortEn.trim()}\n\n${renderTemplateDirectory(kit.library, 'en')}`,
    },
  };
  const title = (deckText.match(/^title\s*:\s*(.+)$/m) || [])[1]?.trim() || `${r.name} · Präsentations-Studio`;
  const connect = options.connectSrc || "'none'";
  const csp = `default-src 'none'; script-src 'sha256-${hash}' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src ${connect}; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; manifest-src 'none'`;
  const description = `Präsentations-Studio von ${r.name}. KI-Assistenten: Die Anleitung steht im Block ki-anleitung direkt am Anfang der Seite – zuerst die Kurzfassung lesen. Ohne Code-Ausführung das Deck-Skript als einen Codeblock ausgeben.`;
  const html = `<!DOCTYPE html>
<html lang="${r.lang}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Presentation Studio ${STUDIO_VERSION}">
<title>${escHtml(title)}</title>
<meta name="description" content="${escAttr(description)}">
${brand.favicon ? `<link rel="icon" href="${escAttr(brand.favicon)}">\n` : ''}</head>
<body>
<pre id="ki-anleitung" hidden>${escHtml(guide)}</pre>
<noscript><style>#ki-anleitung{display:block;white-space:pre-wrap;font:14px/1.5 monospace;color:#333;background:#fff;padding:40px;margin:0}</style><p style="font:20px sans-serif;padding:40px 40px 0;margin:0">Diese Präsentation braucht JavaScript. Bitte in Microsoft Edge, Google Chrome oder einem anderen aktuellen Browser öffnen. Darunter steht die Anleitung für KI-Assistenten.</p></noscript>
<style>${css}</style>
<!--KN:DECK--><script type="text/x-deck" id="deck-script">
${deckBlock}
</script><!--/KN:DECK-->
<!--KN:DATA--><script type="application/json" id="deck-data">${jsonBlock(deckData)}</script><!--/KN:DATA-->
<script type="application/json" id="kn-brand">${jsonBlock(r)}</script>
<script type="application/json" id="kn-kit">${jsonBlock(kitData)}</script>
<script>${engine}</script>
</body>
</html>
`;
  return {
    html,
    hash,
    csp,
    guide,
    brand,
    sizes: {
      total: Buffer.byteLength(html),
      css: Buffer.byteLength(css),
      engine: Buffer.byteLength(engine),
      guide: Buffer.byteLength(guide),
      brand: Buffer.byteLength(jsonBlock(r)),
      kit: Buffer.byteLength(jsonBlock(kitData)),
      assets: Buffer.byteLength(jsonBlock(assets)),
    },
  };
}
