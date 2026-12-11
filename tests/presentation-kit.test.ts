import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  composeStudio,
  contrastReport,
  engineScript,
  normalizeBrand,
  renderGuide,
  sha256,
  STUDIO_VERSION,
} from "../src/lib/presentation-studio/compose.mjs";
import { readKit, readBrand, withSiteFonts, KIT_DIR, MODULE_DIR } from "../src/lib/presentation-studio/kit-files.mjs";
import { parseCatalogue, renderCatalogue } from "../src/lib/presentation-studio/catalogue.mjs";
import { LAYOUT_NAMES, parseDeck, serializeDeck } from "../src/lib/presentation-studio/deck-format.mjs";
import { brandFromSiteConfig, siteBrandContrast } from "../src/lib/presentation-studio/site-brand";
import content from "../src/data/content.json";
import type { SiteConfig } from "../src/lib/types";

// Presentation Studio kit (phase 1): sources, brand packages and the offline single file. The browser checks
// (rendering every template, PDF/PPTX export, presenting and editing) run with scripts/presentation-kit/verify.mjs.

const kit = readKit();
const neutral = readBrand();
const templates = kit.library.flatMap(category =>
  category.templates.map(template => ({
    ...template,
    theme: category.theme,
    category: category.category,
    categoryEn: category.categoryEn,
  })),
);
const studio = composeStudio({ kit, brand: neutral, data: { id: "test", start: "new" } });

// Former brand of the kit: names, domain, proprietary font and the files embedded in the original offline file.
const FORBIDDEN = [/TÜV/, /TUV/, /tuev/i, /tuvsud/i, /SÜD/, /TUV SUD Pro/i];
const OLD_FILE_HASHES = new Set([
  "98a411a3a1b84d865123c94895262f043507423d25ef3c6a9d09d8eb4de0b35c", // logo and favicon (PNG)
  "61a99314d81e7c27e1866227864d58889c229847d13946c82538c4f5e1c1c021", // proprietary font, three weights (WOFF2)
  "e06aedc097aca9aa4fc1503b9d2928e30ad25113765a55fd2a988c21e221628b",
  "e6ad96e2fda22c429fb9a2c8b7cc2b683cae45d23f5efe4a09ac25aa97ae13ac",
  "9106c73713012d00e02f529af3d1e1cc75d8e1f2e48244c4f65df73114870e7f", // sample photo of the original kit (JPEG)
]);
// The original stage palette (navy and blue): no source may paint with it.
const OLD_COLORS = [
  /#91c3fd/i,
  /#2463eb/i,
  /#061629/i,
  /#0046ad/i,
  /#0b1d36/i,
  /#0b5ed7/i,
  /\b145,\s*195,\s*253\b/,
  /\b36,\s*99,\s*235\b/,
  /\b0,\s*70,\s*173\b/,
  /\b11,\s*94,\s*215\b/,
  /\b11,\s*29,\s*54\b/,
];

/** Text of an output without embedded binary payloads (base64 can contain any letter sequence by chance). */
const withoutPayloads = (text: string) =>
  text.replace(/data:[a-z]+\/[a-z0-9.+-]+(?:;[a-z0-9=-]+)*;base64,[A-Za-z0-9+/=]+/gi, "data:…");
const embeddedFiles = (text: string) =>
  [...text.matchAll(/data:[a-z]+\/[a-z0-9.+-]+(?:;[a-z0-9=-]+)*;base64,([A-Za-z0-9+/=]+)/gi)].map(match =>
    createHash("sha256").update(Buffer.from(match[1], "base64")).digest("hex"),
  );
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap(name =>
    statSync(path.join(dir, name)).isDirectory() ? files(path.join(dir, name)) : [path.join(dir, name)],
  );

test("the kit keeps all 155 templates in nine categories, each a valid one-slide deck", () => {
  assert.equal(kit.library.length, 9);
  assert.equal(templates.length, 155);
  assert.equal(new Set(templates.map(t => t.id)).size, 155, "template ids are unique");
  for (const template of templates) {
    for (const key of ["title", "titleEn", "usage", "usageEn", "script"] as const)
      assert.ok(template[key].trim(), `${template.id}: ${key}`);
    const issues: unknown[] = [];
    const deck = parseDeck(template.script, issues);
    assert.equal(deck.slides.length, 1, `${template.id}: one slide`);
    assert.equal(deck.slides[0].layout, template.layout, `${template.id}: layout`);
    assert.deepEqual(issues, [], `${template.id}: known layout`);
  }
  assert.ok(new Set(templates.map(t => t.layout)).size >= 58, "every layout has a template");
});

test("the shared layout list equals the layouts the engine defines", () => {
  const defined = kit.engine.flatMap(file =>
    [...file.source.matchAll(/^defineLayout\('([a-z]+)'/gm)].map(match => match[1]),
  );
  assert.deepEqual([...defined].sort(), [...LAYOUT_NAMES].sort());
});

test("the catalogue in the guide is the library: written once, read back unchanged", () => {
  const parsed = parseCatalogue(studio.guide);
  assert.equal(parsed.length, 155);
  assert.deepEqual(parsed, templates);
  assert.deepEqual(
    parseCatalogue(`Python mentions <!-- kn:catalogue --> early.\n${renderCatalogue(kit.library)}`),
    templates,
  );
});

test("the deck format survives assistant output: fences, prose, German keys, no separators", () => {
  const sloppy =
    "Hier ist dein Skript:\n\n```text\n---\ntitle: Test\nlang: de\n---\n\n**Folie 1**\nlayout: Titelfolie\ntitel: Hallo Welt.\nnotizen: Sprechertext\n\nlayout: karten\ntitle: Drei Punkte.\npunkte:\n1. Erster\n2. Zweiter\n```\nViel Erfolg!";
  const deck = parseDeck(sloppy);
  assert.equal(deck.meta.title, "Test");
  assert.deepEqual(
    deck.slides.map(slide => slide.layout),
    ["title", "cards"],
  );
  assert.equal(deck.slides[0].title, "Hallo Welt.");
  assert.equal((deck.slides[1].items as unknown[]).length, 2);
  const roundTrip = parseDeck(serializeDeck(deck));
  assert.deepEqual(roundTrip, deck);
});

test("the offline file: script hash in the CSP, data blocks, guide and start deck", () => {
  const html = studio.html;
  const script = html.match(/<script>([\s\S]*?)<\/script>\n<\/body>/)?.[1] ?? "";
  assert.ok(script.length > 100_000);
  assert.equal(sha256(script), studio.hash);
  assert.match(html, new RegExp(`script-src 'sha256-${studio.hash.replace(/[+/=]/g, ch => `\\${ch}`)}' 'unsafe-eval'`));
  assert.match(html, /connect-src 'none'/);
  for (const id of ["ki-anleitung", "deck-script", "deck-data", "kn-brand", "kn-kit"])
    assert.match(html, new RegExp(`id="${id}"`));
  assert.ok(html.indexOf('id="ki-anleitung"') < 30_000, "guide first, so assistants and the Python helper find it");
  assert.ok(
    html.indexOf("<!--KN:DECK-->") > 0 && html.indexOf("<!--/KN:DATA-->") > 0,
    "markers for the Python helper and saving",
  );
  assert.doesNotMatch(studio.guide, /\{\{[\w.]+\}\}/, "every placeholder filled");
  assert.match(
    studio.guide,
    new RegExp(`Präsentations-Studio von Musterfirma ${STUDIO_VERSION.replace(/\./g, "\\.")}`),
  );
  assert.match(html, /<html lang="de">/);
});

test("no trace of the former brand in sources and output (names, font, logo, photo, palette)", () => {
  const sources = [
    ...files(KIT_DIR),
    ...files(path.join(MODULE_DIR, "brands")),
    ...["deck-format.mjs", "catalogue.mjs", "compose.mjs", "kit-files.mjs", "site-brand.ts"].map(name =>
      path.join(MODULE_DIR, name),
    ),
  ];
  for (const file of sources) {
    if (/\.(woff2?|ttf|webp|png|jpe?g)$/.test(file)) {
      assert.ok(
        !OLD_FILE_HASHES.has(createHash("sha256").update(readFileSync(file)).digest("hex")),
        `${file}: file of the former kit`,
      );
      continue;
    }
    const text = readFileSync(file, "utf8");
    for (const pattern of FORBIDDEN)
      assert.doesNotMatch(text, pattern, `${path.relative(MODULE_DIR, file)}: ${pattern}`);
    if (/\.(css|js|json)$/.test(file))
      for (const pattern of OLD_COLORS)
        assert.doesNotMatch(text, pattern, `${path.relative(MODULE_DIR, file)}: colour ${pattern}`);
  }
  const text = withoutPayloads(studio.html);
  for (const pattern of FORBIDDEN) assert.doesNotMatch(text, pattern);
  for (const hash of embeddedFiles(studio.html))
    assert.ok(!OLD_FILE_HASHES.has(hash), "embedded file of the former kit");
  assert.doesNotMatch(text, /Copilot|Microsoft 365/);
});

test("the engine does not depend on the brand: one CSP hash for every brand", () => {
  const other = {
    ...neutral,
    id: "other",
    name: "Other",
    colors: { ...neutral.colors, dark: { ...neutral.colors.dark, accent: "#ffb000" } },
  };
  const second = composeStudio({ kit, brand: other });
  assert.equal(second.hash, studio.hash);
  assert.notEqual(second.html, studio.html);
  assert.equal(engineScript(kit).includes("Musterfirma"), false);
});

test("brand tokens: every colour role exists in both modes and the neutral package keeps WCAG contrast", () => {
  const brand = normalizeBrand(neutral);
  for (const check of brand.contrast)
    assert.ok(check.ratio >= check.min, `${check.mode} ${check.role}: ${check.ratio} < ${check.min}`);
  const css = studio.html;
  for (const token of [
    "--kn-accent",
    "--kn-blue",
    "--kn-dark-accent-rgb",
    "--kn-light-ink-rgb",
    "--kn-chart-6",
    "--kn-paper-ink",
    "--kn-font",
    "--kn-mono",
  ])
    assert.ok(css.includes(`${token}:`), token);
  assert.throws(
    () => normalizeBrand({ ...neutral, colors: { dark: { bg: "#000" }, light: neutral.colors.light } }),
    /ink|accent|action/,
  );
});

test("fonts: only the shipped weights, OFL licences next to the files, no proprietary font names", () => {
  const brand = normalizeBrand(neutral);
  assert.deepEqual(
    brand.fonts.sans.faces.map(face => face.weight),
    [400, 500, 700],
  );
  assert.equal((studio.html.match(/@font-face\{/g) || []).length, 4);
  const dir = path.join(MODULE_DIR, "brands", "neutral", "fonts");
  for (const licence of ["OFL-Inter.txt", "OFL-FiraCode.txt"])
    assert.match(readFileSync(path.join(dir, licence), "utf8"), /SIL Open Font License/);
});

test("a brand package from the website design settings, readable in both modes", () => {
  const config = structuredClone((content as unknown as { config: SiteConfig }).config);
  for (const brandColor of ["#2563c9", "#f2c12e", "#0f766e", "#ed62b9", "#111111"]) {
    config.theme = { ...config.theme, brandColor, palettes: undefined };
    for (const check of siteBrandContrast(config).filter(c => c.role !== "faint"))
      assert.ok(check.ratio >= check.min - 0.01, `${brandColor} ${check.mode} ${check.role}: ${check.ratio}`);
  }
  const site = brandFromSiteConfig(config, { siteUrl: "https://www.beispiel.de/" });
  assert.equal(site.domain, "beispiel.de");
  assert.equal(site.name, config.name);
  const withFonts = withSiteFonts(site);
  const result = composeStudio({ kit, brand: withFonts });
  assert.equal(result.hash, studio.hash);
  assert.ok(contrastReport(result.brand.runtime.colors).length >= 16);
  assert.match(result.html, /format\('truetype'\)/);
});

test("the guide explains the brand: tokens table, typography and the template overview", () => {
  const guide = renderGuide(kit, normalizeBrand(neutral));
  assert.match(guide, /\| `--kn-accent` \| `#7fd6c2` \| `#1d7462` \|/);
  assert.match(guide, /Schrift \*\*Inter\*\*/);
  assert.equal((guide.match(/^- `[a-z0-9-]+` \([a-z]+(?: · [^)]+)?\) – /gm) || []).length, 155);
});
