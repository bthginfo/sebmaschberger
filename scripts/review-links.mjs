#!/usr/bin/env node
// Link- und Bildprüfung einer laufenden Website: Alle erreichbaren Seiten werden gecrawlt. Geprüft werden
// Linkziele, Sprungmarken, verdeckte Links und Bedienelemente, gestreckte Kartenlinks, Elemente, die wie ein Link
// aussehen, aber keiner sind, sowie Bilder, die auf einer Seite mehrfach erscheinen.
//
//   npm run review:links -- http://localhost:3000
//   npm run review:links -- http://localhost:3000 --width 390 --external
//
// Optionen: --width 1440,390 (Breiten, Standard beide), --max <n> (höchstens n Seiten, Standard 120),
// --external (externe Links per Anfrage prüfen), --design <n>, --out <ordner>, --no-fail.
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  dismissConsent,
  findingLines,
  imageKey,
  isPagePath,
  loadOptional,
  playwrightHint,
  readArguments,
  sitemapPaths,
  withDesign,
} from './lib/review-pages.mjs';

const { options, positional } = readArguments(process.argv.slice(2), {
  values: ['width', 'max', 'design', 'out'],
  flags: ['external', 'no-fail'],
});
const base = new URL(positional.shift() || 'http://localhost:3000');
if (!/^https?:$/.test(base.protocol)) throw new Error('Bitte eine http(s)-Adresse angeben.');
const widths = String(options.width || '1440,390')
  .split(',')
  .map(Number)
  .filter(Boolean);
const maxPages = Number(options.max || 120);
const playwright = loadOptional('playwright') || loadOptional('@playwright/test');
if (!playwright) {
  console.error(playwrightHint);
  process.exit(2);
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve(options.out || '.checks/links', stamp);
await fs.mkdir(outDir, { recursive: true });

// Runs inside the page: collects links, ids and images and tests what lies under each link.
async function inspectPage() {
  const interactive =
    'a[href],button,summary,label,input,select,textarea,[role="link"],[role="button"],[role="tab"],[role="menuitem"]';
  const hidden = el =>
    el.closest('[hidden],[aria-hidden="true"],[inert],.ws-review-switcher,nextjs-portal,[class*="consent"]');
  const shown = el => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return (
      rect.width > 2 &&
      rect.height > 2 &&
      style.visibility !== 'hidden' &&
      style.display !== 'none' &&
      Number(style.opacity) > 0.05 &&
      !hidden(el)
    );
  };
  const describe = el =>
    el
      ? (
          el.tagName.toLowerCase() +
          (el.id ? '#' + el.id : '') +
          [...el.classList]
            .slice(0, 2)
            .map(name => '.' + name)
            .join('')
        ).slice(0, 70)
      : '-';
  const label = el =>
    (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const area = el =>
    el.closest('header') ? 'header' : el.closest('footer') ? 'footer' : el.closest('nav') ? 'nav' : 'main';
  // Opacity as seen: the element's own times that of every ancestor (a hero that fades in holds its links at 0).
  const seenOpacity = el => {
    let value = 1;
    for (let node = el; node && node !== document.documentElement; node = node.parentElement)
      value *= Number(getComputedStyle(node).opacity);
    return value;
  };
  // Waits briefly for time-based animations on the element or its ancestors (entrances); scroll-driven ones never end.
  const animationsDone = el => {
    const running = document
      .getAnimations()
      .filter(
        animation =>
          animation.playState === 'running' &&
          animation.timeline === document.timeline &&
          animation.effect?.target instanceof Element &&
          (animation.effect.target === el || animation.effect.target.contains(el)),
      );
    return running.length
      ? Promise.race([
          Promise.all(running.map(animation => animation.finished.catch(() => {}))),
          new Promise(resolve => setTimeout(resolve, 1500)),
        ])
      : Promise.resolve();
  };
  const allowed = (hit, link) =>
    hit &&
    (link.contains(hit) ||
      hit.contains(link) ||
      (hit.closest(interactive) && hit.closest(interactive) !== null && !hit.closest(interactive).contains(link)));
  const result = {
    ids: [...document.querySelectorAll('[id]')].map(el => el.id),
    links: [],
    findings: [],
    images: [],
    lead: null,
  };

  for (const link of document.querySelectorAll('a')) {
    if (hidden(link)) continue;
    const item = { href: link.getAttribute('href'), text: label(link), area: area(link), visible: shown(link) };
    result.links.push(item);
    if (!item.visible || item.area !== 'main') continue;
    link.scrollIntoView({ block: 'center', behavior: 'instant' });
    await settle();
    await animationsDone(link);
    await settle();
    // Still faded out (a slide or step that is not shown): not visible, so nothing covers it.
    if (seenOpacity(link) < 0.05) {
      item.visible = false;
      continue;
    }
    const box = link.getClientRects()[0] || link.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + Math.min(box.width / 2, 20), box.top + box.height / 2);
    if (hit && !link.contains(hit) && !hit.contains(link))
      result.findings.push({
        kind: 'Link verdeckt',
        detail: `„${item.text}“ (${item.href}) liegt unter ${describe(hit)}`,
      });

    // Stretched card link: a ::before/::after of the link covers the card. Every part of the card must reach the link.
    for (const pseudo of ['::after', '::before']) {
      const style = getComputedStyle(link, pseudo);
      if (style.content === 'none' || style.position !== 'absolute') continue;
      let card = link.parentElement;
      if (getComputedStyle(link).position !== 'static') break; // the pseudo element only covers the link itself
      while (card && card !== document.body && getComputedStyle(card).position === 'static') card = card.parentElement;
      if (!card || card === document.body) break;
      card.scrollIntoView({ block: 'center', behavior: 'instant' });
      await settle();
      const rect = card.getBoundingClientRect();
      const blocked = new Map();
      let tested = 0;
      for (const fx of [0.15, 0.5, 0.85])
        for (const fy of [0.15, 0.5, 0.85]) {
          const x = rect.left + rect.width * fx;
          const y = rect.top + rect.height * fy;
          if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) continue;
          tested++;
          const target = document.elementFromPoint(x, y);
          if (!allowed(target, link)) blocked.set(describe(target), (blocked.get(describe(target)) ?? 0) + 1);
        }
      if (blocked.size)
        result.findings.push({
          kind: 'Karte nur teilweise klickbar',
          detail: `„${item.text}“ (${item.href}): ${[...blocked.values()].reduce((a, b) => a + b, 0)} von ${tested} Messpunkten der Karte ${describe(card)} erreichen den Link nicht, darüber liegt ${[...blocked.keys()].join(', ')} (Lösung: pointer-events: none für dekorative Ebenen, kein positionierter Titel über dem Link)`,
        });
      break;
    }
  }

  // Buttons, tabs and selects in the content (view toggles, filters, carousel arrows) must be reachable as well:
  // a caption, badge or panel that is positioned over them takes the click.
  for (const control of document.querySelectorAll(
    'main button, main [role="button"], main [role="tab"], main select',
  )) {
    if (hidden(control) || !shown(control) || control.disabled) continue;
    control.scrollIntoView({ block: 'center', behavior: 'instant' });
    await settle();
    await animationsDone(control);
    await settle();
    if (seenOpacity(control) < 0.05) continue;
    const box = control.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (hit && !control.contains(hit) && !hit.contains(control))
      result.findings.push({
        kind: 'Bedienelement verdeckt',
        detail: `„${label(control)}“ (${describe(control)}) liegt unter ${describe(hit)}`,
      });
  }

  // Elements that look like links (arrow or chevron icon, a "-more"/"-link" class) must sit on a link or button.
  const hosts = new Map();
  for (const icon of document.querySelectorAll(
    'main svg[class*="chevron-right"], main svg[class*="arrow-right"], main svg[class*="arrow-up-right"], main svg[class*="move-right"]',
  ))
    if (icon.parentElement) hosts.set(icon.parentElement, icon);
  for (const el of document.querySelectorAll('main [class*="-more"], main [class*="-link"]'))
    if (!hosts.has(el)) hosts.set(el, null);
  for (const [host, icon] of hosts) {
    if (!shown(host) || host.closest(interactive)) continue;
    if (host.querySelector(interactive)) continue; // a container that holds real links
    if (
      host.closest('[aria-current]') ||
      host.closest('nav[aria-label*="Brot" i], nav[aria-label*="breadcrumb" i], [class*="breadcrumb"]')
    )
      continue; // the current page in a breadcrumb
    const text = label(host);
    if (!text) continue;
    host.scrollIntoView({ block: 'center', behavior: 'instant' });
    await settle();
    const rect = (icon && shown(icon) ? icon : host).getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + Math.min(rect.width / 2, 30), rect.top + rect.height / 2);
    if (!hit || !hit.closest('a[href],button,summary,label,[role="link"],[role="button"],[role="tab"]'))
      result.findings.push({
        kind: 'Scheinlink',
        detail: `${describe(host)} „${text}“ sieht aus wie ein Link, darunter liegt ${describe(hit)}`,
      });
  }

  // Pictures: visible images and CSS backgrounds of at least 80 × 80 px in the main area.
  for (const el of document.querySelectorAll('main img, main [style*="background-image"], main picture source')) {
    if (el.tagName === 'SOURCE') continue;
    const rect = el.getBoundingClientRect();
    if (
      rect.width < 80 ||
      rect.height < 80 ||
      hidden(el) ||
      getComputedStyle(el).display === 'none' ||
      getComputedStyle(el).visibility === 'hidden'
    )
      continue;
    // The src attribute names the picture; currentSrc would make a phone-sized copy count as another picture.
    const source =
      el.tagName === 'IMG'
        ? el.getAttribute('src') || el.currentSrc || el.getAttribute('srcset')?.split(/\s/)[0]
        : getComputedStyle(el).backgroundImage.match(/url\(["']?([^"')]+)/)?.[1];
    if (!source || /\.svg(\?|$)/i.test(source) || source.startsWith('data:')) continue;
    result.images.push({
      source,
      alt: el.getAttribute('alt') || '',
      top: Math.round(rect.top + scrollY),
      width: Math.round(rect.width),
    });
  }
  result.lead = result.images.filter(image => image.width >= 200).sort((a, b) => a.top - b.top)[0]?.source ?? null;
  return result;
}

const browser = await playwright.chromium.launch();
const findings = [];
const notes = [];
const add = (level, where, kind, detail) => findings.push({ level, where, kind, detail });
const local = url => url.origin === base.origin;
const pathOf = url => url.pathname.replace(/\/$/, '') || '/';

let seeds = ['/'];
try {
  const response = await fetch(new URL('/sitemap.xml', base));
  if (response.ok) seeds = [...new Set(['/', ...sitemapPaths(await response.text())])];
} catch {
  /* crawl from the start page */
}
const status = new Map();
const ids = new Map();
const leads = new Map();
const links = [];
let pages = 0;

for (const width of widths) {
  const mobile = width < 700;
  const context = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 900 },
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'de-DE',
  });
  const queue = [...seeds];
  const seen = new Set(seeds);
  let consentClosed = false;
  while (queue.length && seen.size <= maxPages + seeds.length) {
    const pathname = queue.shift();
    const where = `${pathname} · ${width} px`;
    const page = await context.newPage();
    let response;
    try {
      response = await page.goto(withDesign(base, pathname, options.design).href, {
        waitUntil: 'load',
        timeout: 60000,
      });
    } catch (error) {
      status.set(pathname, error.message.split('\n')[0].slice(0, 80));
      await page.close();
      continue;
    }
    status.set(pathname, response?.status() ?? 0);
    if (!response || response.status() >= 400) {
      await page.close();
      continue;
    }
    if (await dismissConsent(page, { timeout: consentClosed ? 400 : 3000 })) consentClosed = true;
    await page.waitForTimeout(300);
    const data = await page.evaluate(inspectPage);
    pages++;
    ids.set(pathname, new Set(data.ids));
    for (const finding of data.findings) add('error', where, finding.kind, finding.detail);
    const counts = new Map();
    for (const image of data.images) {
      const key = imageKey(image.source);
      counts.set(key, [...(counts.get(key) ?? []), image]);
    }
    for (const [key, list] of counts)
      if (list.length > 1)
        add(
          'error',
          where,
          'Bild doppelt auf der Seite',
          `${key} erscheint ${list.length}× (${list.map(image => (image.alt ? `„${image.alt.slice(0, 40)}“` : 'ohne Alt-Text')).join(', ')})`,
        );
    if (data.lead && width === widths[0]) leads.set(pathname, imageKey(data.lead));
    for (const link of data.links) {
      links.push({ from: pathname, width, ...link });
      if (link.href === null || link.href === '' || link.href === '#' || /^javascript:/i.test(link.href)) {
        if (link.visible) add('error', where, 'Leeres Linkziel', `„${link.text}“ href=${link.href ?? '(fehlt)'}`);
        continue;
      }
      let url;
      try {
        url = new URL(link.href, page.url());
      } catch {
        add('error', where, 'Ungültige Adresse', link.href);
        continue;
      }
      if (!local(url)) continue;
      const target = pathOf(url);
      if (isPagePath(target) && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
    await page.close();
  }
  await context.close();
  process.stdout.write(`✓ ${width} px: ${seen.size} Seiten\n`);
}

// Link targets, jump marks, files, phone numbers and addresses.
const fileStatus = new Map();
const externalStatus = new Map();
const request = async (url, cache) => {
  if (!cache.has(url.href))
    cache.set(
      url.href,
      await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000) })
        .then(response => response.status)
        .catch(error => error.name),
    );
  return cache.get(url.href);
};
for (const link of links) {
  if (!link.href || link.href === '#' || /^javascript:/i.test(link.href)) continue;
  const where = `${link.from} · ${link.width} px`;
  if (/^tel:/i.test(link.href)) {
    if (!/^tel:\+?\d{6,}$/.test(link.href.replace(/[\s\-()/.]/g, '')))
      add('error', where, 'Ungültige Telefonnummer', link.href);
    continue;
  }
  if (/^mailto:/i.test(link.href)) {
    if (!/^mailto:[^@\s]+@[^@\s]+\.[a-z]{2,}/i.test(link.href))
      add('error', where, 'Ungültige E-Mail-Adresse', link.href);
    continue;
  }
  let url;
  try {
    url = new URL(link.href, new URL(link.from, base));
  } catch {
    continue;
  }
  if (!/^https?:$/.test(url.protocol)) continue;
  if (!local(url)) {
    if (options.external) {
      const code = await request(url, externalStatus);
      if (typeof code !== 'number' || code >= 400)
        add('warning', where, 'Externer Link antwortet nicht', `„${link.text}“ → ${url.href} (${code})`);
    }
    continue;
  }
  const target = pathOf(url);
  if (!isPagePath(target)) {
    if (/^\/(admin|login|members|coach|checkout)/.test(target)) continue;
    const code = await request(url, fileStatus);
    if (typeof code !== 'number' || code >= 400)
      add('error', where, 'Datei oder Route fehlt', `„${link.text}“ → ${url.pathname} (${code})`);
    continue;
  }
  const code = status.get(target);
  if (code !== 200)
    add('error', where, 'Ziel nicht erreichbar', `„${link.text}“ → ${link.href} (${code ?? 'nicht geprüft'})`);
  else if (url.hash.length > 1 && !ids.get(target)?.has(decodeURIComponent(url.hash.slice(1))))
    add('error', where, 'Sprungmarke fehlt', `„${link.text}“ → ${link.href}`);
}
await browser.close();

// The same lead picture on several pages makes them look interchangeable.
const byLead = new Map();
for (const [pathname, key] of leads) byLead.set(key, [...(byLead.get(key) ?? []), pathname]);
for (const [key, all] of byLead) {
  // A teaser on an overview may open its detail page with the same picture (/blog and /blog/beitrag).
  const list = all.filter(
    pathname => !all.some(other => other !== pathname && pathname.startsWith(other === '/' ? '/\u0000' : other + '/')),
  );
  if (list.length > 1)
    add(
      'warning',
      list.join(', '),
      'Gleiches Einstiegsbild auf mehreren Seiten',
      `${key} eröffnet ${list.length} Seiten; jedes Thema braucht ein eigenes Motiv.`,
    );
}
if (!options.external) notes.push('Externe Links wurden nicht abgerufen (`--external` prüft sie).');

const unique = [
  ...new Map(
    findings.map(entry => [`${entry.where.replace(/ · \d+ px$/, '')}|${entry.kind}|${entry.detail}`, entry]),
  ).values(),
];
const errors = unique.filter(entry => entry.level === 'error');
const warnings = unique.filter(entry => entry.level === 'warning');
await fs.writeFile(
  path.join(outDir, 'befunde.json'),
  JSON.stringify({ base: base.href, widths, pages, links: links.length, notes, findings: unique }, null, 2),
);
const lines = [
  `# Link- und Bildprüfung · ${base.href}`,
  '',
  `${new Date().toLocaleString('de-DE')} · ${status.size} Adressen, ${pages} Seitenaufrufe, ${links.length} Links · Breiten: ${widths.join(', ')} px · ${errors.length} Fehler · ${warnings.length} Hinweise`,
  '',
  ...(notes.length ? notes.map(note => `- ${note}`).concat('') : []),
  '## Fehler',
  '',
  ...findingLines(errors),
  '## Hinweise',
  '',
  ...findingLines(warnings),
];
await fs.writeFile(path.join(outDir, 'report.md'), lines.join('\n'));
console.log(
  `\n${errors.length} Fehler, ${warnings.length} Hinweise → ${path.relative(process.cwd(), path.join(outDir, 'report.md'))}`,
);
if (errors.length && !options['no-fail']) process.exitCode = 1;
