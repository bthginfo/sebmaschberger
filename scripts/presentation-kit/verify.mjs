#!/usr/bin/env node
/* Browser checks of the Presentation Studio (Playwright, Chromium):

   node scripts/presentation-kit/verify.mjs [--brand path/to/brand] [--out .checks/presentation-kit] [--skip-templates]

   1. builds the offline file for the brand (default: neutral starter brand)
   2. renders every template of the library in the dark and the light mode, runs the layout check of the studio and
      writes one contact sheet per mode (single screenshots are not kept)
   3. PDF through the print path of the studio, PowerPoint through the export (package structure, fonts, texts)
   4. presenting and editing with the keyboard and the library, as a person would; a PowerPoint through the import
      dialog (proposals with reasons, another layout, a long table on two slides, the hidden slide kept hidden)
   5. the studio in a sandboxed iframe without same-origin access (as the CMS embeds it): postMessage bridge with
      load, get, save and export
   Any console error or page error fails the run. Needs Playwright: npm i -D playwright && npx playwright install chromium,
   or an installed copy through NODE_PATH. */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { composeStudio } from '../../src/lib/presentation-studio/compose.mjs';
import { readKit, readBrand, NEUTRAL_BRAND_DIR } from '../../src/lib/presentation-studio/kit-files.mjs';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = (name, fallback) => (args.includes(name) && args[args.indexOf(name) + 1]) || fallback;
function load(name) {
  try {
    return require(name);
  } catch {
    for (const dir of (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)) {
      try {
        return createRequire(path.join(dir, 'noop.js'))(name);
      } catch {
        /* next */
      }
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
const sharp = require('sharp');
const { unzipSync, strFromU8 } = require('fflate');

const out = path.resolve(option('--out', '.checks/presentation-kit'));
const brandDir = path.resolve(option('--brand', NEUTRAL_BRAND_DIR));
mkdirSync(out, { recursive: true });
const kit = readKit();
const brand = readBrand(brandDir);
let minifyJs = null;
try {
  const esbuild = require('esbuild');
  minifyJs = code =>
    esbuild.transformSync(code, { minify: true, charset: 'utf8', legalComments: 'none', target: 'es2022' }).code;
} catch {
  /* readable engine */
}
const build = (deck, data = {}) =>
  composeStudio({ kit, brand, deck, data: { id: 'verify', ...data }, options: { minifyJs } });
const studio = build('', { start: '' });
const studioFile = path.join(out, 'studio.html');
writeFileSync(studioFile, studio.html);
const failures = [];
const report = { brand: studio.brand.runtime.name, bytes: studio.sizes, steps: {} };
const fail = (step, message) => failures.push(`${step}: ${message}`);

const browser = await playwright.chromium.launch();
async function openStudio(file, viewport = { width: 1600, height: 900 }) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror ${error.message}`));
  page.on('console', message => message.type() === 'error' && errors.push(`console ${message.text().slice(0, 300)}`));
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => window.KeynoteStudio && document.querySelector('.kn-slide'));
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
}

/* 2 · All templates, dark and light ------------------------------------------------------------------- */
const templates = kit.library.flatMap(category => category.templates);
if (!flag('--skip-templates')) {
  for (const mode of ['dark', 'light']) {
    const deck = `---\ntitle: Vorlagen\nlang: de\n${mode === 'light' ? 'mode: light\n' : ''}---\n\n${templates.map(t => t.script.trim()).join('\n\n---\n\n')}\n`;
    const file = path.join(out, `templates-${mode}.html`);
    writeFileSync(file, build(deck).html);
    const { page, errors } = await openStudio(file, { width: 1920, height: 1080 });
    const slides = await page.evaluate(() => window.KeynoteStudio.slides());
    if (slides.length !== templates.length)
      fail(`templates ${mode}`, `${slides.length} slides instead of ${templates.length}`);
    const tiles = [];
    for (const slide of slides) {
      await page.evaluate(
        ([index, build]) => window.KeynoteStudio.capture(index, build),
        [slide.index, Math.max(0, slide.builds - 1)],
      );
      await page.waitForTimeout(40);
      const box = await page.evaluate(() => {
        const r = document.querySelector('.kn-canvas').getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
      tiles.push(
        await sharp(await page.screenshot({ clip: box }))
          .resize(384, 216)
          .png()
          .toBuffer(),
      );
    }
    const findings = await page.evaluate(() => window.KeynoteStudio.analyze());
    const severe = findings.filter(f => f.severity === 'error');
    report.steps[`templates-${mode}`] = {
      slides: slides.length,
      layoutErrors: severe.length,
      layoutWarnings: findings.length - severe.length,
      byType: severe.reduce((map, f) => ({ ...map, [f.type]: (map[f.type] || 0) + 1 }), {}),
    };
    if (severe.length)
      report.steps[`templates-${mode}`].examples = severe
        .slice(0, 8)
        .map(f => `${templates[f.slide - 1]?.id}: ${f.type} ${f.message}`.slice(0, 160));
    if (errors.length) fail(`templates ${mode}`, errors.slice(0, 5).join(' | '));
    const cols = 10;
    const rows = Math.ceil(tiles.length / cols);
    const sheet = path.join(out, `templates-${mode}.jpg`);
    await sharp({ create: { width: cols * 392 + 8, height: rows * 224 + 8, channels: 3, background: '#1e1e22' } })
      .composite(tiles.map((input, i) => ({ input, left: 8 + (i % cols) * 392, top: 8 + Math.floor(i / cols) * 224 })))
      .jpeg({ quality: 78 })
      .toFile(sheet);
    report.steps[`templates-${mode}`].sheet = sheet;
    await page.close();
    rmSync(file);
  }
}

/* 3 · PDF and PowerPoint --------------------------------------------------------------------------------- */
{
  const { page, errors } = await openStudio(studioFile);
  const count = await page.evaluate(() => window.KeynoteStudio.slides().length);
  const deck = await page.evaluate(() => window.KeynoteStudio.parse(window.KeynoteStudio.data().script));
  await page.evaluate(() => {
    window.print = () => {
      window.__printed = true;
    };
    window.KeynoteStudio.print();
  });
  await page.waitForFunction(() => window.__printed === true, null, { timeout: 20000 });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  writeFileSync(path.join(out, 'studio.pdf'), pdf);
  const text = pdf.toString('latin1');
  const pages = (text.match(/\/Type\s*\/Page\b/g) || []).length;
  if (pages !== count) fail('pdf', `${pages} pages for ${count} slides`);
  if (!/\/FontFile2/.test(text)) fail('pdf', 'no embedded TrueType font');
  report.steps.pdf = { pages, bytes: pdf.length, embeddedFonts: (text.match(/\/FontFile2/g) || []).length };
  const base64 = await page.evaluate(async () => {
    const bytes = new Uint8Array(await (await window.KeynoteStudio.export('pptx')).arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const pptx = Buffer.from(base64, 'base64');
  writeFileSync(path.join(out, 'studio.pptx'), pptx);
  const zip = unzipSync(new Uint8Array(pptx));
  const names = Object.keys(zip);
  const slideFiles = names.filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  const fonts = names.filter(name => name.endsWith('.fntdata'));
  const xml = name => strFromU8(zip[name]);
  if (slideFiles.length !== count) fail('pptx', `${slideFiles.length} slides for ${count}`);
  for (const part of [
    '[Content_Types].xml',
    'ppt/presentation.xml',
    'ppt/slideMasters/slideMaster1.xml',
    'ppt/theme/theme1.xml',
    'ppt/notesMasters/notesMaster1.xml',
  ])
    if (!zip[part]) fail('pptx', `${part} missing`);
  for (const name of names.filter(n => /\.(xml|rels)$/.test(n))) {
    const body = xml(name);
    const open = (body.match(/<[a-zA-Z][^>]*[^/]>/g) || []).filter(tag => !tag.startsWith('<?')).length;
    const close = (body.match(/<\/[^>]+>/g) || []).length;
    if (open !== close) fail('pptx', `${name}: ${open} open, ${close} closing tags`);
    // PowerPoint refuses the whole file (also on phones: "could not be repaired") for one colour that is no 6-digit hex.
    for (const m of body.matchAll(/<a:(?:srgbClr|sysClr)[^>]*?\b(?:val|lastClr)="([^"]*)"/g))
      if (!/^[0-9A-F]{6}$/.test(m[1]) && !/^[a-zA-Z]+$/.test(m[1]))
        fail('pptx', `${name}: colour "${m[1]}" is no hex value`);
    for (const m of body.matchAll(/\b(?:val|sz|w|x|y|cx|cy|pos|ang|lvl|spc|kern|baseline)="([^"]*)"/g))
      if (/NaN|undefined|Infinity/.test(m[1])) fail('pptx', `${name}: attribute value "${m[1]}"`);
  }
  for (const font of fonts)
    if (zip[font][34] !== 0x4c || zip[font][35] !== 0x50) fail('pptx', `${font} is no EOT font`);
  // Runs may split inside a word (spacing corrections for ligatures and tabular figures): compare without spaces.
  const words = slideFiles
    .flatMap(name => [...xml(name).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => m[1]))
    .join('')
    .replace(/\s+/g, '')
    .replace(/&amp;/g, '&');
  const firstTitle = String(deck.slides[0]?.title || '')
    .replace(/[*_]/g, '')
    .trim();
  if (firstTitle && !words.includes(firstTitle.replace(/\s+/g, '')))
    fail('pptx', `title of slide 1 missing: ${firstTitle}`);
  if (!/<p:sldIdLst>[\s\S]*<\/p:sldIdLst><p:sldSz/.test(xml('ppt/presentation.xml')))
    fail('pptx', 'slide list not before sldSz');
  // Pictures: each media part once (same bytes → one part for all slides) and only parts a slide, layout or master uses.
  const media = names.filter(n => n.startsWith('ppt/media/'));
  const targets = new Set(
    names
      .filter(n => /^ppt\/(slides|slideLayouts|slideMasters)\/_rels\/.+\.rels$/.test(n))
      .flatMap(n => [...xml(n).matchAll(/Target="\.\.\/media\/([^"]+)"/g)].map(m => `ppt/media/${m[1]}`)),
  );
  const hashes = new Map();
  for (const name of media) {
    const hash = createHash('sha256').update(zip[name]).digest('hex');
    if (hashes.has(hash)) fail('pptx', `${name} repeats ${hashes.get(hash)}`);
    hashes.set(hash, name);
    if (!targets.has(name)) fail('pptx', `${name} is not used`);
  }
  for (const target of targets) if (!zip[target]) fail('pptx', `${target} missing`);
  report.steps.pptx = {
    slides: slideFiles.length,
    embeddedFonts: fonts.length,
    bytes: pptx.length,
    media: media.length,
    mediaBytes: media.reduce((sum, n) => sum + zip[n].length, 0),
    layouts: names.filter(n => /slideLayout\d+\.xml$/.test(n)).length,
  };
  if (errors.length) fail('export', errors.slice(0, 5).join(' | '));
  await page.close();
}

/* 4 · Presenting and editing --------------------------------------------------------------------------------- */
{
  const { page, errors } = await openStudio(studioFile);
  const total = await page.evaluate(() => window.KeynoteStudio.slides().length);
  const press = async (...keys) => {
    for (const key of keys) {
      await page.keyboard.press(key);
      await page.waitForTimeout(350);
    }
  };
  const index = () => page.evaluate(() => Number((document.querySelector('.kn-counter b') || {}).textContent || 0));
  await press('ArrowRight', 'ArrowRight');
  const afterNext = await index();
  await press('ArrowLeft');
  await press('o');
  const overview = await page.evaluate(() => Boolean(document.querySelector('.kn-overview, .kn-modal')));
  await press('Escape', 'e');
  const editing = await page.evaluate(
    () =>
      document.body.classList.contains('kn-editing') || Boolean(document.querySelector('.kn-toolbar:not([hidden])')),
  );
  // D switches the whole presentation between dark and light (edit mode only).
  await press('d');
  const light = await page.evaluate(() =>
    document.querySelector('.kn-slide.is-current')?.classList.contains('kn-mode-light'),
  );
  await press('d');
  const before = await page.evaluate(() => window.KeynoteStudio.slides().length);
  await page.click('.kn-toolbar [data-t="add"]');
  await page.waitForSelector('[data-lib-slide]');
  await page.click('[data-lib-slide]');
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => window.KeynoteStudio.slides().length);
  const title = page.locator('.kn-slide.is-current [data-f="title"]').first();
  await title.click();
  await page.keyboard.type(' Test');
  await page.keyboard.press('Escape');
  const changed = await page.evaluate(() => window.KeynoteStudio.data().script.includes('Test'));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  report.steps.interaction = { next: afterNext, overview, light, editing, inserted: after - before, typed: changed };
  if (afterNext < 2 && total > 1) fail('interaction', 'arrow keys do not advance');
  if (!overview) fail('interaction', 'overview did not open');
  if (!light) fail('interaction', 'D did not switch to the light mode');
  if (after !== before + 1) fail('interaction', 'library did not insert a slide');
  if (!changed) fail('interaction', 'typing on the slide did not change the script');
  if (errors.length) fail('interaction', errors.slice(0, 5).join(' | '));
  await page.close();
}

/* 4b · PowerPoint import through the dialog (tests/fixtures/pptx-import: Office template, 25 slides) ----------- */
{
  const { page, errors } = await openStudio(studioFile, { width: 1920, height: 1080 });
  await page.click('[data-act="menu"]', { force: true });
  await page.click('.kn-menu [data-m="pptx"]');
  await page.setInputFiles('.kn-ppt input[type="file"]', path.resolve('tests/fixtures/pptx-import/de-office.pptx'));
  await page.waitForSelector('.kn-ppt-row', { timeout: 60000 });
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('.kn-ppt-row')].map(row => ({
      layout: row.querySelector('select').value,
      why: row.querySelector('.kn-ppt-why').textContent,
      picked: row.querySelector('[data-pick]').checked,
      preview: Boolean(row.querySelector('.kn-slide')),
    })),
  );
  const button = await page.evaluate(() => document.querySelector('[data-ppt-go] span').textContent);
  // Another layout for the first slide: the preview and the reason follow.
  await page.selectOption('.kn-ppt-row[data-row="1"] select', 'bullets');
  const changed = await page.evaluate(
    () => document.querySelector('.kn-ppt-row[data-row="1"] .kn-ppt-why').textContent,
  );
  await page.check('[data-ppt-replace]');
  await page.click('[data-ppt-go]');
  await page.waitForFunction(() => !document.querySelector('.kn-ppt'), null, { timeout: 30000 });
  const slides = await page.evaluate(() => window.KeynoteStudio.parse(window.KeynoteStudio.script()).slides);
  report.steps.pptxImport = {
    rows: rows.length,
    slides: slides.length,
    button,
    hidden: slides.filter(s => s.hidden === 'yes').length,
    layouts: [...new Set(rows.map(r => r.layout))].length,
  };
  if (rows.length !== 25) fail('pptx import', `${rows.length} rows for 25 slides`);
  if (rows.some(row => !row.why.trim() || !row.preview || !row.picked))
    fail('pptx import', 'a row without reason, preview or tick');
  if (!/auf 2 Folien verteilt/.test(rows[7].why)) fail('pptx import', `large table: ${rows[7].why}`);
  if (button !== '26 Folien übernehmen') fail('pptx import', `button says ${button}`);
  if (!/^Passt, weil: /.test(changed)) fail('pptx import', `reason after a change: ${changed}`);
  if (slides.length !== 26 || slides[1].layout !== 'bullets')
    fail('pptx import', `${slides.length} slides, slide 2 ${slides[1]?.layout}`);
  if (slides.filter(s => s.hidden === 'yes').length !== 1) fail('pptx import', 'the hidden slide is not hidden');
  if (errors.length) fail('pptx import', errors.slice(0, 5).join(' | '));
  await page.close();
}

/* 5 · Sandboxed iframe with the postMessage bridge -------------------------------------------------------------- */
{
  let origin = '';
  let embedded = '';
  const server = createServer((request, response) => {
    if (request.url === '/studio.html') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(embedded);
    } else {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="studio" src="/studio.html" sandbox="allow-scripts allow-popups allow-modals allow-downloads" style="width:1400px;height:800px;border:0"></iframe>
<script>
window.log = [];
const frame = document.getElementById('studio');
window.send = message => frame.contentWindow.postMessage(message, '*');
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow) return;
  window.log.push(event.data);
  if (event.data.type === 'kn:save') send({ type: 'kn:reply', id: event.data.id, ok: true, rev: (event.data.rev || 0) + 1 });
});
</script>`);
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  embedded = build('', { host: { origin, rev: 1 } }).html;
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror ${error.message}`));
  page.on('console', message => message.type() === 'error' && errors.push(`console ${message.text().slice(0, 300)}`));
  await page.goto(origin);
  await page.waitForFunction(() => window.log.some(m => m.type === 'kn:ready'), null, { timeout: 20000 });
  const reply = async (message, type = 'kn:reply') => {
    const id = `t${Math.random().toString(36).slice(2)}`;
    await page.evaluate(m => window.send(m), { ...message, id });
    await page.waitForFunction(([id, type]) => window.log.some(m => m.type === type && m.id === id), [id, type], {
      timeout: 60000,
    });
    return page.evaluate(id => {
      const found = window.log.find(m => m.id === id && m.type === 'kn:reply');
      return (
        found &&
        JSON.parse(
          JSON.stringify(found, (key, value) =>
            value instanceof Blob ? { size: value.size, type: value.type } : value,
          ),
        )
      );
    }, id);
  };
  const loaded = await reply({
    type: 'kn:load',
    script:
      '---\ntitle: Aus dem CMS\nlang: de\n---\n\nlayout: statement\ntext: Gespeichert im CMS.\n\n---\n\nlayout: chapter\ntitle: Zweite Folie.',
    rev: 4,
  });
  const got = await reply({ type: 'kn:get' });
  const frame = page.frames().find(f => f !== page.mainFrame());
  await frame.evaluate(() => {
    window.KeynoteStudio.edit(true);
  });
  await page.waitForTimeout(500);
  await frame.click('.kn-slide.is-current [data-f="text"]');
  await page.keyboard.type(' Neu');
  // Typed but not committed: the host must already know, or it closes the studio and the text is gone.
  await page
    .waitForFunction(() => window.log.some(m => m.type === 'kn:dirty' && m.dirty === true), null, { timeout: 5000 })
    .catch(() => {});
  const typingDirty = await page.evaluate(
    () =>
      window.log.some(m => m.type === 'kn:dirty' && m.dirty === true) && !window.log.some(m => m.type === 'kn:save'),
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.log.some(m => m.type === 'kn:save'), null, { timeout: 20000 });
  const saved = await page.evaluate(() => window.log.find(m => m.type === 'kn:save'));
  // The host leaves while a text is still being typed: kn:flush commits it and saves.
  await page.waitForFunction(() => window.log.some(m => m.type === 'kn:dirty' && m.dirty === false), null, {
    timeout: 20000,
  });
  await frame.click('.kn-slide.is-current [data-f="text"]');
  await page.keyboard.type(' Mehr');
  const flushed = await reply({ type: 'kn:flush' });
  const flushedSave = await page.evaluate(() => window.log.filter(m => m.type === 'kn:save').pop());
  // Typed and taken back: the host hears that nothing is unsaved.
  await frame.click('.kn-slide.is-current [data-f="text"]');
  await page.keyboard.type('x');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const lastDirty = await page.evaluate(() => window.log.filter(m => m.type === 'kn:dirty').pop());
  const exported = await reply({ type: 'kn:export', format: 'pptx' });
  const storageOk = await frame.evaluate(() => {
    try {
      return document.origin === 'null' || window.origin === 'null';
    } catch {
      return true;
    }
  });
  report.steps.iframe = {
    origin,
    opaqueOrigin: storageOk,
    ready: true,
    load: loaded?.ok && loaded.value.slides === 2,
    get: got?.ok && got.value.script.includes('Gespeichert im CMS') && got.value.rev === 4,
    save: Boolean(saved && saved.script.includes('Neu') && saved.rev === 4),
    typingDirty,
    flushWhileTyping: Boolean(flushed?.ok && flushed.value.saved === true && flushedSave?.script.includes('Mehr')),
    cleanAfterUnchangedEdit: lastDirty?.dirty === false,
    dirtyMessages: await page.evaluate(() => window.log.filter(m => m.type === 'kn:dirty').length),
    exportBytes: exported?.ok ? exported.value.blob.size : 0,
  };
  for (const [key, value] of Object.entries(report.steps.iframe))
    if (value === false || value === 0) fail('iframe', `${key} failed`);
  if (errors.length) fail('iframe', errors.slice(0, 5).join(' | '));
  await page.close();
  server.close();
}

await browser.close();
writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ...report, failures }, null, 2));
console.log(JSON.stringify({ ...report, failures }, null, 2));
process.exit(failures.length ? 1 : 0);
