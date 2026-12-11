/**
 * Browser check of the editor's main path against a local test instance: sign in, change the home page's headline on
 * the canvas, save the draft, review and publish, and read the public page. It runs once on a desktop and once on a
 * phone, and puts the original content back afterwards.
 *
 *   node scripts/configure-auth.mjs --generate
 *   npm run build && npm run start
 *   npm run verify:editor -- http://localhost:3000
 *
 * verify-local.mjs checks the same workflow through the API; this run covers what only a browser shows: the canvas
 * accepts typing, the buttons react, the review dialog opens and the public page changes.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadOptional, playwrightHint } from './lib/review-pages.mjs';

const base = new URL(process.argv[2] || 'http://localhost:3000');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
  throw new Error('Diese Prüfung arbeitet ausschließlich gegen eine lokale Testumgebung.');
const playwright = loadOptional('playwright');
if (!playwright) {
  console.error(playwrightHint);
  process.exit(1);
}
const access = JSON.parse(await readFile('.data/admin-access.json', 'utf8'));

const devices = [
  { name: 'Desktop', viewport: { width: 1440, height: 900 } },
  { name: 'Smartphone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];
const browser = await playwright.chromium.launch();
let api;
let original;
let changed = false;

/** Whether the public home page shows the text, read without a browser cache. */
async function publicShows(text) {
  const html = await (await fetch(new URL('/?' + Date.now(), base), { signal: AbortSignal.timeout(30000) })).text();
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .includes(text);
}

try {
  for (const device of devices) {
    const context = await browser.newContext({ ...device, locale: 'de-DE' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error).slice(0, 200)));
    const step = async (label, action) => {
      try {
        return await action();
      } catch (error) {
        throw new Error(`${device.name} · ${label}: ${String(error.message).split('\n')[0]}`);
      }
    };

    await step('Anmeldung', async () => {
      await page.goto(new URL('/admin', base).href, { waitUntil: 'networkidle' });
      await page.locator('input[type="password"]').fill(access.password);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(url => !url.pathname.endsWith('/login'), { timeout: 30000 });
    });
    // The session of the browser also reads and restores the content through the API.
    api = async (action, method = 'GET', body) => {
      const response = await context.request.fetch(new URL('/api/admin/' + action, base).href, {
        method,
        headers: { origin: base.origin, ...(body ? { 'content-type': 'application/json' } : {}) },
        data: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status(), data: await response.json() };
    };
    if (!original) original = structuredClone((await api('bootstrap')).data.state);

    const marker = `Editorprüfung ${device.name} ${Date.now().toString(36)}.`;
    await step('Überschrift auf der Arbeitsfläche ändern', async () => {
      // The start page is the one without a slug; a website may have given it another id than "home".
      const home = original.draft.pages.find(entry => entry.slug === '')?.id ?? 'home';
      await page.goto(new URL(`/admin?view=editor&page=${encodeURIComponent(home)}`, base).href, {
        waitUntil: 'networkidle',
      });
      // The first heading that is edited in place; a website with its own opening may keep the text in a child of
      // the heading, or offer only other texts of the page there.
      await page.locator('.ws-site [contenteditable="true"]').first().waitFor({ state: 'attached', timeout: 30000 });
      const headings = page.locator(
        '.ws-site :is(h1, h2)[contenteditable="true"], .ws-site :is(h1, h2) [contenteditable="true"]',
      );
      const headline = (
        (await headings.count()) ? headings : page.locator('.ws-site section [contenteditable="true"]')
      ).first();
      await headline.waitFor({ state: 'visible', timeout: 30000 });
      await headline.scrollIntoViewIfNeeded();
      await headline.click();
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.type(marker);
      assert.equal((await headline.textContent()).trim(), marker);
    });

    await step('Entwurf speichern', async () => {
      const save = page.getByRole('button', { name: 'Entwurf speichern' }).first();
      await save.click();
      changed = true;
      await page.getByText('Der Entwurf wurde gespeichert.').first().waitFor({ timeout: 30000 });
      const state = (await api('bootstrap')).data.state;
      assert.match(JSON.stringify(state.draft.pages.find(entry => entry.slug === '')), new RegExp(marker));
      assert.equal(await publicShows(marker), false, 'Ein gespeicherter Entwurf ist noch nicht öffentlich.');
    });

    await step('Prüfen und veröffentlichen', async () => {
      await page.getByRole('button', { name: 'Veröffentlichen' }).first().click();
      const review = page.getByRole('dialog').filter({ hasText: 'Veröffentlichung prüfen' });
      await review.waitFor({ timeout: 30000 });
      await review.getByText(marker).first().waitFor({ timeout: 10000 });
      await review.getByRole('button', { name: 'Jetzt veröffentlichen' }).click();
      await review.waitFor({ state: 'hidden', timeout: 30000 });
    });

    await step('Öffentliche Seite zeigt die Änderung', async () => {
      const deadline = Date.now() + 15000;
      let shown = false;
      do {
        shown = await publicShows(marker);
        if (shown) break;
        await new Promise(resolve => setTimeout(resolve, 500));
      } while (Date.now() < deadline);
      assert.equal(shown, true, 'Die veröffentlichte Startseite zeigt den geänderten Text.');
    });

    assert.deepEqual(errors, [], `${device.name}: Fehler im Browser`);
    console.log(`✓ ${device.name}: Arbeitsfläche, Entwurf, Prüfdialog und Veröffentlichung`);
    // The second device signs in on its own; the first session ends here.
    if (device !== devices.at(-1)) await context.close();
  }
} finally {
  if (changed && api && original) {
    let current = (await api('bootstrap')).data.state;
    current = (await api('content', 'PUT', { content: original.published, revision: current.revision })).data.state;
    current = (await api('publish', 'POST', { revision: current.revision })).data.state;
    if (JSON.stringify(original.draft) !== JSON.stringify(original.published))
      await api('content', 'PUT', { content: original.draft, revision: current.revision });
    await api('logout', 'POST');
  }
  await browser.close();
}
