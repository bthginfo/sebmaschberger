#!/usr/bin/env node
// Mobile Abnahme mit echter Bewegung: Jede Seite wird auf einem Smartphone in kleinen Schritten bis
// zum Ende gescrollt, jeder Bildschirm aufgenommen und automatisch geprüft. WebKit (iPhone) und
// Chromium (Android), weil viele Fehler nur in einer Engine auftreten.
//
//   npm run review:mobile -- http://localhost:3000
//   npm run review:mobile -- http://localhost:3000 / /leistungen --engine webkit --se
//
// Optionen: --pages <n> (Seiten aus sitemap.xml bzw. Navigation, Standard 8), --engine chromium|webkit|both,
// --webkit-path <datei> (eigenes WebKit-Binary), --se (zusätzlich 320 px breit), --design <n>, --out <ordner>,
// --no-fail. Die Prüfung liest nur; sie speichert oder sendet nichts.
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  colorAlpha,
  contactSheet,
  discoverPaths,
  dismissConsent,
  findingLines,
  gradientColors,
  loadOptional,
  orderPaths,
  pageSlug,
  playwrightHint,
  readArguments,
  withDesign,
} from './lib/review-pages.mjs';

const { options, positional } = readArguments(process.argv.slice(2), {
  values: ['pages', 'engine', 'webkit-path', 'design', 'out'],
  flags: ['se', 'no-fail'],
});
const base = new URL(positional.shift() || 'http://localhost:3000');
if (!/^https?:$/.test(base.protocol)) throw new Error('Bitte eine http(s)-Adresse angeben.');
const engine = options.engine || 'both';
if (!['chromium', 'webkit', 'both'].includes(engine)) throw new Error('--engine erwartet chromium, webkit oder both.');
const playwright = loadOptional('playwright') || loadOptional('@playwright/test');
if (!playwright) {
  console.error(playwrightHint);
  process.exit(2);
}
const sharp = loadOptional('sharp');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve(options.out || '.checks/mobile', stamp);
await fs.mkdir(path.join(outDir, 'bilder'), { recursive: true });

// Runs inside the page after each step. Reports what a person would notice on this screen. The colour helpers come
// from scripts/lib/review-pages.mjs as source text (probe below), so the page and the tests read colours alike.
function probeScreen(colorAlpha, gradientColors) {
  const findings = [];
  const width = document.documentElement.clientWidth;
  const height = innerHeight;
  const describe = el =>
    (
      el.tagName.toLowerCase() +
      (el.id ? '#' + el.id : '') +
      [...el.classList]
        .slice(0, 2)
        .map(name => '.' + name)
        .join('')
    ).slice(0, 70);
  const hidden = el => el.closest('[aria-hidden="true"],[hidden],[inert],nextjs-portal,.ws-review-switcher');
  if (document.documentElement.scrollWidth > width + 1)
    findings.push({
      kind: 'Überbreite',
      detail: `Seite ist ${document.documentElement.scrollWidth - width} px zu breit`,
    });

  const paint = style => {
    let alpha = colorAlpha(style.backgroundColor);
    const image = style.backgroundImage;
    if (image && image !== 'none') {
      if (/url\(/.test(image)) alpha = 1;
      else {
        const stops = gradientColors(image).map(colorAlpha);
        if (stops.length) alpha = Math.max(alpha, Math.min(...stops));
      }
    }
    const filter = `${style.backdropFilter || ''} ${style.webkitBackdropFilter || ''}`;
    return { alpha, blur: /blur\(\s*[1-9]/.test(filter) };
  };
  const firstSection = document.querySelector('main [data-section-id], main section');
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    if (style.position !== 'fixed' && style.position !== 'sticky') continue;
    if (hidden(el) || style.visibility === 'hidden' || Number(style.opacity) < 0.05) continue;
    const rect = el.getBoundingClientRect();
    if (rect.height < 28 || rect.height > 220 || rect.width < width * 0.6) continue;
    const top = rect.top <= 4 && rect.bottom > 0;
    const bottom = rect.bottom >= height - 4 && rect.top < height;
    if (!(top && scrollY >= 60) && !(bottom && scrollY + height < document.documentElement.scrollHeight - 40)) continue;
    // A bar may paint itself, a pseudo element or an inner wrapper. The densest layer counts.
    const layers = [paint(style), paint(getComputedStyle(el, '::before')), paint(getComputedStyle(el, '::after'))];
    for (const child of el.children) {
      const box = child.getBoundingClientRect();
      if (box.width * box.height >= rect.width * rect.height * 0.9) layers.push(paint(getComputedStyle(child)));
    }
    const alpha = Math.max(...layers.map(layer => layer.alpha)) * Number(style.opacity);
    const blur = layers.some(layer => layer.blur);
    // Over its own hero a header may stay transparent; over the following content it may not.
    const probeY = top ? rect.bottom - 2 : rect.top + 2;
    const under = document
      .elementsFromPoint(width / 2, Math.max(0, Math.min(height - 1, probeY)))
      .find(node => !el.contains(node) && node !== document.documentElement && node !== document.body);
    if (top && firstSection && under && firstSection.contains(under)) continue;
    // Same rule as barVerdict() in scripts/lib/review-pages.mjs (this function runs in the page).
    if (!(alpha >= 0.97 || (blur && alpha >= 0.85)))
      findings.push({
        kind: 'Durchsichtige Leiste',
        detail: `${describe(el)} ${top ? 'oben' : 'unten'}: Deckkraft ${Math.round(alpha * 100) / 100}${blur ? ' mit Blur' : ''} über Inhalt (Ziel ≥ 0,97 oder Blur mit Tönung ≥ 0,85)`,
      });
  }

  const offenders = [];
  for (const el of document.querySelectorAll('main *')) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || rect.bottom < 0 || rect.top > height || hidden(el)) continue;
    if (rect.right <= width + 2 && rect.left >= -2) continue;
    if (getComputedStyle(el).position === 'fixed') continue;
    let parent = el.parentElement;
    let clipped = false;
    while (parent && parent !== document.body) {
      if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(parent).overflowX)) {
        clipped = true;
        break;
      }
      parent = parent.parentElement;
    }
    if (!clipped && !(el.parentElement && offenders.some(entry => entry.el === el.parentElement)))
      offenders.push({
        el,
        detail: `${describe(el)} ragt über den Rand (${Math.round(rect.left)}–${Math.round(rect.right)} px)`,
      });
  }
  for (const entry of offenders.slice(0, 4)) findings.push({ kind: 'Ragt über den Rand', detail: entry.detail });

  // Content that sits in the middle of the screen but is still (almost) invisible: a reveal that never finished.
  for (const el of document.querySelectorAll(
    'main h1, main h2, main h3, main p, main li, main a, main img, main figure',
  )) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8 || rect.top < height * 0.12 || rect.bottom > height * 0.88 || hidden(el))
      continue;
    if (el.tagName !== 'IMG' && el.tagName !== 'FIGURE' && (el.textContent || '').trim().length < 12) continue;
    let opacity = 1;
    let node = el;
    while (node && node !== document.body) {
      const style = getComputedStyle(node);
      if (style.visibility === 'hidden' || style.display === 'none') {
        opacity = 1;
        break;
      }
      opacity *= Number(style.opacity);
      node = node.parentElement;
    }
    if (opacity < 0.5) {
      findings.push({
        kind: 'Nicht eingeblendet',
        detail: `${describe(el)} steht mitten im Bild mit Deckkraft ${Math.round(opacity * 100) / 100}: „${(el.textContent || el.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}“`,
      });
      break;
    }
  }
  return findings;
}

async function launch(name) {
  if (name === 'chromium') return playwright.chromium.launch();
  const executablePath = options['webkit-path'] || process.env.PLAYWRIGHT_WEBKIT_PATH;
  return playwright.webkit.launch(executablePath ? { executablePath } : {});
}

// The probe as an expression: evaluated by the browser tools, not as a page script, so a strict CSP does not block it.
const probe = `(${probeScreen})(${colorAlpha}, ${gradientColors})`;

/**
 * Self-test: does this engine paint backdrop-filter blur? Some WebKit builds for Linux test machines do not, so bars
 * with a tinted blur look more see-through on the screenshots than on a real iPhone. Striped background under a blur
 * layer: without blur the stripes keep their contrast.
 */
async function paintsBlur(browser) {
  if (!sharp) return true;
  const page = await browser.newPage({ viewport: { width: 240, height: 120 } });
  try {
    await page.setContent(
      '<div style="position:relative;width:240px;height:120px;background:repeating-linear-gradient(90deg,#000 0 8px,#fff 8px 16px)"><div style="position:absolute;inset:0;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)"></div></div>',
    );
    await page.waitForTimeout(150);
    const shot = await page.screenshot({ clip: { x: 40, y: 30, width: 160, height: 60 } });
    const { channels } = await sharp(shot).stats();
    return channels[0].stdev < 60;
  } catch {
    return true;
  } finally {
    await page.close();
  }
}

const engines = engine === 'both' ? ['webkit', 'chromium'] : [engine];
const findings = [];
const notes = [];
const sheets = [];
let enginesRun = 0;
const add = (where, kind, detail, level = 'error') => findings.push({ level, where, kind, detail });
const discovery = await playwright.chromium.launch();
const { source, paths } = positional.length
  ? { source: 'Aufruf', paths: orderPaths(positional) }
  : await discoverPaths(discovery, base, { limit: Number(options.pages || 8), design: options.design });
await discovery.close();

for (const name of engines) {
  let browser;
  try {
    browser = await launch(name);
  } catch (error) {
    const text =
      name === 'webkit'
        ? 'WebKit ist nicht installiert oder startet nicht. Einrichten mit `npx playwright install webkit` (Linux zusätzlich `npx playwright install-deps webkit`) oder ein Binary mit `--webkit-path` angeben. Diese Prüfung lief ohne iPhone-Engine.'
        : 'Chromium startet nicht: ' + error.message.split('\n')[0];
    notes.push(text);
    console.error(text);
    continue;
  }
  enginesRun++;
  if (name === 'webkit' && !(await paintsBlur(browser)))
    notes.push(
      'Dieses WebKit zeichnet keinen Hintergrund-Blur (Selbsttest mit `backdrop-filter`). Leisten mit Blur scheinen auf den iPhone-Aufnahmen deshalb stärker durch als auf einem echten iPhone; das allein ist kein Befund. Maßgeblich ist die gemessene Tönung (deckend ≥ 0,97, mit Blur ≥ 0,85).',
    );
  const devices = [
    {
      label: name === 'webkit' ? 'iPhone 14' : 'Pixel 7',
      device: playwright.devices[name === 'webkit' ? 'iPhone 14' : 'Pixel 7'],
    },
  ];
  if (options.se)
    devices.push({
      label: 'iPhone SE (320 px)',
      device: { ...playwright.devices['iPhone SE'], ...(name === 'chromium' ? { userAgent: undefined } : {}) },
    });
  for (const { label, device } of devices) {
    const { defaultBrowserType, ...descriptor } = device;
    const context = await browser.newContext({ ...descriptor, deviceScaleFactor: 2, locale: 'de-DE' });
    const prefix = `${name}${label.includes('SE') ? '-se' : ''}`;
    let consentClosed = false;
    for (const pathname of paths) {
      const where = `${pathname} · ${label}`;
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error.message || error).slice(0, 160)));
      const response = await page
        .goto(withDesign(base, pathname, options.design).href, { waitUntil: 'load', timeout: 90000 })
        .catch(error => {
          errors.push('Laden: ' + error.message.split('\n')[0]);
          return null;
        });
      if (response && response.status() >= 400) add(where, 'Seite nicht erreichbar', `HTTP ${response.status()}`);
      await page.addStyleTag({ content: 'nextjs-portal,[data-nextjs-toast]{display:none!important}' }).catch(() => {});
      if (await dismissConsent(page, { timeout: consentClosed ? 600 : 3000 })) consentClosed = true;
      await page.waitForTimeout(500);
      const viewport = await page.evaluate(() => innerHeight);
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      const frames = [];
      const slug = pageSlug(pathname);
      for (
        let index = 0, y = 0;
        y < total - viewport * 0.5 + 1 && index < 24;
        index++, y += Math.round(viewport * 0.8)
      ) {
        // Small steps like a thumb: scroll-driven animations, reveals and hide-on-scroll headers react as on a phone.
        await page.evaluate(async target => {
          const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
          target = Math.min(target, max);
          for (let step = 0; step < 90 && Math.abs(scrollY - target) > 120; step++) {
            scrollBy(0, Math.sign(target - scrollY) * 120);
            await new Promise(resolve => setTimeout(resolve, 16));
          }
          scrollTo(0, target);
        }, y);
        await page.waitForTimeout(700);
        const file = path.join(outDir, 'bilder', `${prefix}-${slug}-${String(index + 1).padStart(2, '0')}.png`);
        await page.screenshot({ path: file });
        frames.push(file);
        for (const finding of await page.evaluate(probe))
          add(`${where} · Bild ${index + 1}`, finding.kind, finding.detail);
      }
      // Scroll back up a little in the middle: a hide-on-scroll header returns and must cover the content below it.
      if (total > viewport * 2) {
        await page.evaluate(
          async middle => {
            scrollTo(0, middle);
            await new Promise(resolve => setTimeout(resolve, 300));
            for (let step = 0; step < 4; step++) {
              scrollBy(0, -60);
              await new Promise(resolve => setTimeout(resolve, 40));
            }
          },
          Math.round(total / 2),
        );
        await page.waitForTimeout(700);
        const file = path.join(outDir, 'bilder', `${prefix}-${slug}-hoch.png`);
        await page.screenshot({ path: file });
        frames.push(file);
        for (const finding of await page.evaluate(probe)) add(`${where} · hoch`, finding.kind, finding.detail);
      }
      for (const error of [...new Set(errors)]) add(where, 'Seitenfehler', error);
      await page.close();
      const sheet = await contactSheet(sharp, frames, path.join(outDir, `bogen-${prefix}-${slug}.png`), {
        label: `${pathname} · ${label} · ${frames.length} Bildschirme`,
      });
      if (sheet) sheets.push(path.relative(process.cwd(), sheet));
      process.stdout.write(`✓ ${where} (${frames.length} Bildschirme)\n`);
    }
    await context.close();
  }
  await browser.close();
}
if (!sharp) notes.push('sharp fehlt: Einzelbilder liegen unter `bilder/`, Kontaktbögen wurden nicht erstellt.');

const unique = [
  ...new Map(
    findings.map(entry => [
      `${entry.where.replace(/ · (Bild \d+|hoch)$/, '')}|${entry.kind}|${entry.detail.replace(/\d+(\.\d+)?/g, '#')}`,
      entry,
    ]),
  ).values(),
];
await fs.writeFile(
  path.join(outDir, 'befunde.json'),
  JSON.stringify({ base: base.href, source, paths, engines, notes, findings: unique }, null, 2),
);
const lines = [
  `# Mobile Abnahme · ${base.href}`,
  '',
  `${new Date().toLocaleString('de-DE')} · ${paths.length} Seite(n) aus ${source} · Engines: ${engines.join(', ')} · ${unique.length} Befund(e)`,
  '',
  '## Zuerst ansehen',
  '',
  'Jeden Kontaktbogen vollständig ansehen: jede Bildschirmhöhe, auch „hoch“ (Kopfleiste nach dem Zurückscrollen). Maßstab: `skills/website-starter/references/quality-bar.md`, Abschnitt „Smartphone und WebKit“.',
  '',
  ...(sheets.length ? sheets.map(sheet => `- \`${sheet}\``) : ['Keine Kontaktbögen.']),
  '',
  ...(notes.length ? ['## Hinweise zur Prüfung', '', ...notes.map(note => `- ${note}`), ''] : []),
  '## Befunde',
  '',
  ...findingLines(unique),
];
await fs.writeFile(path.join(outDir, 'report.md'), lines.join('\n'));
console.log(
  `\n${unique.length} Befund(e)${notes.length ? `, ${notes.length} Hinweis(e) zur Prüfung` : ''} → ${path.relative(process.cwd(), path.join(outDir, 'report.md'))}`,
);
if (!enginesRun) process.exitCode = 2;
else if (unique.length && !options['no-fail']) process.exitCode = 1;
