import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { openingDays, openingState, weeklySpans } from "../src/lib/opening-status";
import {
  barVerdict,
  colorAlpha,
  gradientColors,
  imageKey,
  isPagePath,
  orderPaths,
  readArguments,
  sitemapPaths,
} from "../scripts/lib/review-pages.mjs";

const root = new URL("../", import.meta.url).pathname;
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
// 1 December 2026 is a Tuesday; 09:30 UTC is 10:30 in Berlin.
const tuesdayMorning = new Date("2026-12-01T09:30:00Z");
const tuesdayEvening = new Date("2026-12-01T18:30:00Z");
const saturday = new Date("2026-12-05T10:00:00Z");

test("opening hours read the way editors write them", () => {
  assert.deepEqual(openingDays("Montag – Freitag"), [1, 2, 3, 4, 5]);
  assert.deepEqual(openingDays("Mo, Mi, Fr"), [1, 3, 5]);
  assert.deepEqual(openingDays("Sa bis So"), [6, 0]);
  assert.deepEqual(openingDays("Termine"), []);
  const week = weeklySpans([
    { day: "Mo–Fr", hours: "08:00–12:00 und 14:00 Uhr – 17:30 Uhr" },
    { day: "Samstag", hours: "9–13 Uhr" },
  ]);
  assert.deepEqual(week[2], [
    [480, 720],
    [840, 1050],
  ]);
  assert.deepEqual(week[6], [[540, 780]]);
  assert.deepEqual(week[0], []);
});

test("the status card says whether the office is open now and when it opens next", () => {
  const rows = [{ day: "Montag – Freitag", hours: "08:00–17:00 Uhr" }];
  assert.deepEqual(openingState(rows, tuesdayMorning), {
    open: true,
    label: "Jetzt geöffnet",
    detail: "bis 17:00 Uhr",
  });
  assert.deepEqual(openingState(rows, tuesdayEvening), {
    open: false,
    label: "Geschlossen",
    detail: "öffnet morgen um 08:00 Uhr",
  });
  assert.deepEqual(openingState(rows, saturday), {
    open: false,
    label: "Geschlossen",
    detail: "öffnet Montag um 08:00 Uhr",
  });
  assert.equal(openingState(rows, tuesdayMorning, "en")?.label, "Open now");
  assert.equal(openingState([{ day: "Termine", hours: "Nach Vereinbarung" }], tuesdayMorning), undefined);
});

test("the browser reviews find pages, normalise pictures and judge bars over content", () => {
  const xml =
    "<urlset><url><loc>https://www.example.org/</loc></url><url><loc>https://www.example.org/impressum</loc></url><url><loc>https://www.example.org/leistungen/</loc></url><url><loc>https://www.example.org/api/x</loc></url><url><loc>https://www.example.org/datei.pdf</loc></url></urlset>";
  assert.deepEqual(sitemapPaths(xml), ["/", "/impressum", "/leistungen"]);
  assert.deepEqual(orderPaths(["/impressum", "/", "/leistungen", "/kontakt"], 2), ["/", "/leistungen", "/kontakt"]);
  assert.equal(isPagePath("/admin/login"), false);
  assert.equal(imageKey("/_next/image?url=%2Fmedia%2Fa.webp&w=828&q=75"), "/media/a.webp");
  assert.equal(imageKey("https://cdn.example.org/media/a.webp?v=2"), "/media/a.webp");
  assert.equal(barVerdict({ alpha: 1, blur: false }), "deckend");
  assert.equal(barVerdict({ alpha: 0.88, blur: true }), "getönter Blur");
  assert.equal(barVerdict({ alpha: 0.9, blur: false }), "durchsichtig");
  assert.equal(barVerdict({ alpha: 0.7, blur: true }), "durchsichtig");
  assert.deepEqual(readArguments(["http://x", "--engine", "webkit", "--se"], { values: ["engine"], flags: ["se"] }), {
    options: { engine: "webkit", se: true },
    positional: ["http://x"],
  });
  assert.throws(() => readArguments(["--unknown"], {}), /Unbekannte Option/);
});

test("mobile and link reviews are part of the documented acceptance", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.scripts["review:mobile"], "node scripts/review-mobile.mjs");
  assert.equal(pkg.scripts["review:links"], "node scripts/review-links.mjs");
  for (const file of ["AGENTS.md", "skills/website-starter/references/quality-bar.md", "docs/verification.md"]) {
    assert.match(read(file), /review:mobile/, file);
    assert.match(read(file), /review:links/, file);
  }
  const patterns = read("skills/website-starter/references/design-patterns.md");
  for (const heading of ["## Musterkatalog", "## Anti-Muster", "## Mehrere Designsprachen", "## Bewegung"])
    assert(patterns.includes(heading), heading);
  const manifest = JSON.parse(read("template.manifest.json"));
  assert(manifest.implemented.includes("mobile-review") && manifest.implemented.includes("link-review"));
});

test("the bar check reads the opacity of every colour format browsers report", () => {
  // Chromium reports colours mixed with color-mix() as color(srgb …); the old check read them as fully transparent.
  assert.equal(colorAlpha("color(srgb 0.96 0.95 0.92 / 0.92)"), 0.92);
  assert.equal(colorAlpha("color(srgb 0.96 0.95 0.92)"), 1);
  assert.equal(colorAlpha("color(display-p3 1 1 1 / 40%)"), 0.4);
  assert.equal(colorAlpha("rgba(0, 0, 0, 0.5)"), 0.5);
  assert.equal(colorAlpha("rgb(12, 20, 30)"), 1);
  assert.equal(colorAlpha("rgb(255 255 255 / 80%)"), 0.8);
  assert.equal(colorAlpha("oklch(0.93 0.02 120 / 0.88)"), 0.88);
  assert.equal(colorAlpha("oklab(0.5 0.1 -0.1)"), 1);
  assert.equal(colorAlpha("hsl(120 30% 40% / .3)"), 0.3);
  assert.equal(colorAlpha("hsla(120, 30%, 40%, 0.6)"), 0.6);
  assert.equal(colorAlpha("lab(50 0 0 / none)"), 0);
  assert.equal(colorAlpha("transparent"), 0);
  assert.equal(colorAlpha("rgba(0, 0, 0, 0)"), 0);
  assert.equal(colorAlpha("currentcolor"), 1, "unknown values never report a transparent bar");
  assert.deepEqual(
    gradientColors("linear-gradient(rgb(255 255 255 / 0.9), color(srgb 1 1 1 / 0.95) 60%, transparent)"),
    ["rgb(255 255 255 / 0.9)", "color(srgb 1 1 1 / 0.95)", "transparent"],
  );
  const mobile = read("scripts/review-mobile.mjs");
  assert.match(mobile, /const probe = `\(\$\{probeScreen\}\)\(\$\{colorAlpha\}, \$\{gradientColors\}\)`/);
  assert.doesNotMatch(mobile, /page\.evaluate\(probeScreen\)/);
  // WebKit builds without backdrop blur get a note instead of misleading screenshots.
  assert.match(mobile, /paintsBlur\(browser\)/);
  // Links that are faded out (opacity 0 on an ancestor, for example during an entrance) are not reported as covered.
  const links = read("scripts/review-links.mjs");
  assert.match(links, /seenOpacity\(link\) < 0\.05/);
  assert.match(links, /await animationsDone\(link\)/);
});

test("the reviews follow the keyboard and the pointer to every control", () => {
  // A caption or badge positioned over view toggles takes their click; the link review reports such controls.
  const links = read("scripts/review-links.mjs");
  assert.match(links, /main button, main \[role="button"\], main \[role="tab"\], main select/);
  assert.match(links, /kind: "Bedienelement verdeckt"|kind: 'Bedienelement verdeckt'/);
  // A ring in currentColor disappears at a filled button; the visual review walks the Tab order and measures it.
  const visual = read("scripts/visual-review.mjs");
  assert.match(visual, /page\.keyboard\.press\(['"]Tab['"]\)/);
  assert.match(visual, /Fokusrahmen unter 3:1 zum Untergrund/);
  assert.match(read("src/styles/starter-presentation.css"), /outline-color: var\(--section-fg, currentColor\)/);
  const bar = read("skills/website-starter/references/quality-bar.md");
  assert.match(bar, /Fokusrahmen hat mindestens 3:1/);
  assert.match(bar, /verdecktes Bedienelement/);
  // The consent card takes the corner that hides less; controls still under it on a wide screen are named.
  assert.match(visual, /Einwilligungsdialog liegt über Bedienelementen des ersten Bildschirms/);
  assert.match(visual, /viewport: \{ width: 1366, height: 700 \}/);
  assert.match(visual, /Einwilligungsdialog verdeckt bei Laptop-Höhe/);
  const consent = read("src/components/site/consent.tsx");
  assert.match(consent, /main h1, main a\[href\], main button, main input, main textarea, main select/);
  assert.match(consent, /data-corner=/);
  assert.match(read("src/styles/site.css"), /\.ws-consent-wrap\[data-corner="end"\]/);
  assert.match(bar, /rechts deutlich weniger verdeckt/);
});
