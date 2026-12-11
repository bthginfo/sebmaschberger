import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import manifestData from "../src/data/help-guides.json";
import {
  guideCapture,
  guideLanguages,
  guideTexts,
  helpGuides,
  manifestFiles,
  manifestProblems,
  visibleGuides,
  type GuideManifest,
} from "../src/lib/help-guides";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { adminHelpGuideEnglish } from "../src/lib/admin-i18n/help-guides.en";
import { workspaceViewVisible } from "../src/lib/team/permissions";
import type { AdminRole } from "../src/lib/auth-session";
import type { SiteModules } from "../src/lib/types";

const manifest = manifestData as unknown as GuideManifest;
const english = (text: string) => adminCoreEnglish[text] ?? adminModuleEnglish[text] ?? adminHelpGuideEnglish[text];
const sentences = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„“"])/).length;
const allViews = [
  "dashboard",
  "pages",
  "design",
  "blog",
  "templates",
  "media",
  "restaurant-menu",
  "reservations",
  "appointments",
  "inquiries",
  "documents",
  "commerce",
  "newsletter",
  "analytics",
  "agents",
  "club",
  "coach",
  "social",
  "planner",
  "flyers",
  "presentations",
  "settings",
  "security",
  "team",
  "account",
  "help",
];

/** The areas in a person's navigation, as admin-app.tsx computes them; the editor comes with the page overview. */
function views(role: AdminRole, modules: SiteModules = {}) {
  const open = allViews.filter(view => workspaceViewVisible(role, view, modules));
  return open.includes("pages") ? [...open, "editor"] : open;
}
const ids = (role: AdminRole, modules?: SiteModules) =>
  visibleGuides(helpGuides, { views: views(role, modules), owner: role === "owner" })
    .map(guide => guide.id)
    .sort();

test("the guides cover everyday work in 3 to 7 short steps, in German and English", async () => {
  const { tourStepIds } = await import("../src/components/admin/guided-tour");
  const seen = new Set<string>();
  for (const guide of helpGuides) {
    assert(!seen.has(guide.id), `duplicate guide ${guide.id}`);
    seen.add(guide.id);
    assert.match(guide.id, /^[a-z0-9-]+$/);
    assert(guide.steps.length >= 3 && guide.steps.length <= 7, `${guide.id}: ${guide.steps.length} steps`);
    assert(guide.minutes >= 1 && guide.minutes <= 10, guide.id);
    assert.equal(new Set(guide.steps.map(step => step.id)).size, guide.steps.length, `${guide.id}: duplicate step id`);
    if (guide.cover)
      assert(
        guide.steps.some(step => step.id === guide.cover),
        `${guide.id}: cover step`,
      );
    if (guide.target.tour)
      assert(tourStepIds.includes(guide.target.tour), `${guide.id}: unknown tour step ${guide.target.tour}`);
    for (const step of guide.steps) {
      assert(step.title.length > 3 && step.title.length <= 48, `${guide.id}/${step.id}: title length`);
      // One or two sentences per step, written for people, and a description of the picture for screen readers.
      assert(sentences(step.text) <= 2, `${guide.id}/${step.id}: ${sentences(step.text)} sentences`);
      assert(
        sentences(english(step.text) ?? "") <= 2,
        `${guide.id}/${step.id}: English text has more than two sentences`,
      );
      assert(step.alt.length >= 20, `${guide.id}/${step.id}: alt text`);
    }
  }
  for (const text of guideTexts()) {
    const translated = english(text);
    assert(translated, `no English text for „${text}“`);
    assert.notEqual(translated, text, `„${text}“ is not translated`);
  }
  // The help dictionary only holds texts the other dictionaries do not translate yet.
  for (const key of Object.keys(adminHelpGuideEnglish))
    assert(!(key in adminCoreEnglish) && !(key in adminModuleEnglish), `„${key}“ is translated twice`);
});

test("administration topics stay out of the visual guides", () => {
  const adminAreas = new Set(["design", "team", "security", "analytics", "agents", "documents", "templates"]);
  for (const guide of helpGuides)
    assert(!adminAreas.has(guide.view) && !adminAreas.has(guide.target.view), `${guide.id} leads into an admin area`);
  // The owner's own password lives in the settings; nothing else there becomes a picture guide.
  assert.deepEqual(
    helpGuides.filter(guide => guide.view === "settings").map(guide => guide.id),
    ["zugang"],
  );
  const allText = JSON.stringify(helpGuides).toLowerCase();
  for (const word of ["smtp", "rollen", "datensicherung", "sicherheitsprüfung", "webanalyse", "markenfarbe"])
    assert(!allText.includes(word), `mentions ${word}`);
});

test("every step has its pictures in both CMS languages, and highlight and pointer lie inside them", () => {
  assert.deepEqual(manifestProblems(manifest), []);
  for (const language of guideLanguages)
    for (const guide of helpGuides) {
      const capture = guideCapture(manifest, guide.id, language)!;
      // Desktop pictures share one viewport, so the pictures line up when stepping through.
      for (const shot of Object.values(capture.steps)) assert.deepEqual([shot.width, shot.height], [1440, 900]);
      assert(capture.cover.src.startsWith(`/admin-help/guides/${language}/`), capture.cover.src);
    }
  const files = manifestFiles(manifest);
  let total = 0;
  for (const [src, bytes] of files) {
    const file = path.join("public", src);
    assert(existsSync(file), `missing ${src}`);
    const data = readFileSync(file);
    assert.equal(data.subarray(0, 4).toString("ascii"), "RIFF", `${src} is no WebP`);
    assert.equal(data.subarray(8, 12).toString("ascii"), "WEBP", `${src} is no WebP`);
    assert.equal(statSync(file).size, bytes, `${src}: size differs from the manifest`);
    total += bytes;
  }
  // Two languages of pictures stay light: well under 8 MB together.
  assert(total < 8 * 1024 * 1024, `all pictures together ${(total / 1024 / 1024).toFixed(2)} MB`);
});

test("the manifest check reports pictures and highlights that do not fit", () => {
  const guide = helpGuides[0];
  const shot = {
    src: `/admin-help/guides/de/${guide.id}/1.webp`,
    width: 1440,
    height: 900,
    highlight: { x: 1400, y: 10, width: 120, height: 40 },
    cursor: { x: 10, y: 990 },
    bytes: 1,
  };
  const broken: GuideManifest = {
    version: 2,
    capturedAt: "",
    viewport: { width: 1440, height: 900 },
    languages: {
      de: {
        [guide.id]: {
          cover: { src: shot.src, width: 1440, height: 900, bytes: 1, step: guide.steps[0].id },
          steps: {
            [guide.steps[0].id]: shot,
            stray: { ...shot, highlight: { x: 0, y: 0, width: 2, height: 2 }, src: "/somewhere/else.png" },
          },
        },
        unknown: { cover: { src: shot.src, width: 1, height: 1, bytes: 1, step: "x" }, steps: {} },
      },
    },
  };
  const problems = manifestProblems(broken, [guide]).join("\n");
  assert.match(problems, /Hervorhebung liegt außerhalb des Bildes/);
  assert.match(problems, /Mauszeiger liegt außerhalb des Bildes/);
  assert.match(problems, new RegExp(`de/${guide.id}/${guide.steps[1].id}: kein Bildschirmfoto`));
  assert.match(problems, /stray: Bildschirmfoto ohne Schritt/);
  assert.match(problems, /de\/unknown: Bildschirmfotos ohne Anleitung/);
  assert.match(problems, /en: keine Bildschirmfotos/);
});

test("guides follow the navigation: role, publishing right and active modules", () => {
  const core = [
    "abschnitte",
    "anfragen",
    "beitrag",
    "bild-austauschen",
    "erste-schritte",
    "medien",
    "newsletter",
    "text-aendern",
    "veroeffentlichen",
    "zugang",
  ];
  assert.deepEqual(ids("owner"), core);
  // The editorial team edits pages, posts and media but neither publishes nor opens enquiries; it has its own account page.
  assert.deepEqual(ids("editor"), [
    "abschnitte",
    "beitrag",
    "bild-austauschen",
    "medien",
    "mein-zugang",
    "text-aendern",
  ]);
  assert.deepEqual(ids("shop"), ["mein-zugang", "shop"]);
  // Module guides appear with their module.
  const modules: SiteModules = {
    consultations: { enabled: true },
    restaurantMenu: { enabled: true, categories: [] },
    reservations: { enabled: true },
    commerce: { enabled: false, currency: "EUR", shippingCents: 0, products: [] },
  };
  assert.deepEqual(ids("owner", modules), [...core, "reservierungen", "shop", "speisekarte", "termine"].sort());
  assert.deepEqual(ids("editor", modules), [
    "abschnitte",
    "beitrag",
    "bild-austauschen",
    "medien",
    "mein-zugang",
    "speisekarte",
    "text-aendern",
  ]);
  assert(!ids("owner", { consultations: { enabled: false } }).includes("termine"));
  assert(!ids("owner", { restaurantMenu: { enabled: false, categories: [] } }).includes("speisekarte"));
  // The Flyer Studio guide follows the optional module, for the owner and the editorial team.
  assert(ids("owner", { flyerStudio: { enabled: true } }).includes("flyer"));
  assert(ids("editor", { flyerStudio: { enabled: true } }).includes("flyer"));
  assert(!ids("shop", { flyerStudio: { enabled: true } }).includes("flyer"));
  assert(!ids("owner", { flyerStudio: { enabled: false } }).includes("flyer"));
  // So does the Presentation Studio guide.
  assert(ids("owner", { presentationStudio: { enabled: true } }).includes("praesentation"));
  assert(ids("editor", { presentationStudio: { enabled: true } }).includes("praesentation"));
  assert(!ids("shop", { presentationStudio: { enabled: true } }).includes("praesentation"));
  assert(!ids("owner").includes("praesentation"));
  // Every role may open Help, so the guides reach the team as well.
  for (const role of ["owner", "editor", "shop"] as const) assert(workspaceViewVisible(role, "help"));
});

test("the capture recipes cover every step and use stable data attributes that exist in the CMS", async () => {
  const recipes = (await import("../scripts/help-guides/recipes.mjs")).recipes as Record<
    string,
    { steps: Record<string, unknown> } | undefined
  >;
  for (const guide of helpGuides)
    for (const step of guide.steps)
      assert.equal(typeof recipes[guide.id]?.steps[step.id], "function", `${guide.id}/${step.id}`);
  const source = readFileSync("scripts/help-guides/recipes.mjs", "utf8");
  const names = new Set(
    [...source.matchAll(/help\('([a-z0-9-]+)'\)|openDialog\('([a-z0-9-]+)'\)/g)].map(match => match[1] ?? match[2]),
  );
  const cms = ["src/components", "src/lib/workspace"]
    .flatMap(folder => listFiles(folder))
    .map(file => readFileSync(file, "utf8"))
    .join("\n");
  for (const name of names)
    assert(cms.includes(`"${name}"`) || cms.includes(`'${name}'`), `data-help="${name}" is missing in the CMS`);
  // No visible texts or CSS-module classes as selectors.
  assert.doesNotMatch(source, /getByRole|getByText|hasText|class\*=|\._[a-z]/);
});

function listFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? listFiles(path.join(folder, entry.name))
      : /\.(tsx?|mjs)$/.test(entry.name)
        ? [path.join(folder, entry.name)]
        : [],
  );
}
