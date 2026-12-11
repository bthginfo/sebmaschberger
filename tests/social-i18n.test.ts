import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { adminHelpGuideEnglish } from "../src/lib/admin-i18n/help-guides.en";
import { ANIMATION_NAMES, ARTWORK_NAMES, SHAPE_NAMES, TRANSITION_NAMES } from "../src/lib/social/editing";
import { PLATFORM_GUIDES } from "../src/lib/social/publishing/platforms";
import { FORMATS } from "../src/lib/social/model";
import { exportProgressText } from "../src/lib/social/export";
import { PUBLICATION_LABELS } from "../src/lib/social/publishing/model";
import { PLANNER_SCOPES } from "../src/lib/social/publishing/planner-view";

// The Social Studio and the post planner speak the CMS language: German is the source text, English comes from the
// catalogue. Notices, errors, confirmations and export progress are set as German texts and translated where they are
// shown, so every such text needs an entry.

const english = (key: string) =>
  Object.hasOwn(adminCoreEnglish, key) ||
  Object.hasOwn(adminModuleEnglish, key) ||
  Object.hasOwn(adminHelpGuideEnglish, key);
const read = (file: string) => readFileSync(file, "utf8");
const components = readdirSync("src/components/social")
  .filter(name => name.endsWith(".tsx"))
  .map(name => path.join("src/components/social", name));
// Client code of the studio whose error and progress texts reach the screen.
const library = ["export", "render", "editing", "model", "video-frames", "video-input", "video-model", "video-upload"]
  .map(name => `src/lib/social/${name}.ts`)
  .concat(["model", "reference", "planner-view", "time"].map(name => `src/lib/social/publishing/${name}.ts`));

/** Double-quoted literals that read like German interface text: an umlaut or a sentence with several words. */
function germanTexts(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
    const text = JSON.parse(`"${match[1]}"`) as string;
    if (/^[@./#]|^https?:|[{}<>=]|^\s|\s$/.test(text.replace(/\{\w+\}/g, ""))) continue;
    if (/[äöüÄÖÜß]/.test(text) || /^[A-ZÄÖÜ][a-zäöüß]+ .+[.?!…]$/.test(text)) found.push(text);
  }
  return found;
}
// Starting content of new layers and the name of a first connection are content, written in the website's language.
const CONTENT = new Set([
  "Ihre nächste Idee.",
  "Das macht den Unterschied.",
  "Hier ist Platz für Ihre Botschaft. Kurz, verständlich und persönlich.",
]);

test("every German text of the Social Studio and the planner has an English translation", () => {
  const missing = new Set<string>();
  let count = 0;
  for (const file of [...components, ...library])
    for (const text of germanTexts(read(file))) {
      count++;
      if (!CONTENT.has(text) && !english(text)) missing.add(`${file}: ${text}`);
    }
  assert(count > 400, `${count} texts found`);
  assert.deepEqual([...missing], []);
});

test("names of shapes, artworks, animations, transitions, formats and planning states are translated", () => {
  const names = [
    ...Object.values(SHAPE_NAMES),
    ...Object.values(ARTWORK_NAMES),
    ...Object.values(ANIMATION_NAMES),
    ...Object.values(TRANSITION_NAMES),
    ...FORMATS.map(item => item.label),
    ...Object.values(PUBLICATION_LABELS),
    ...PLANNER_SCOPES.map(item => item.label),
    "Vorlagen",
    "Formen",
    "Medien",
    "Marke",
    "Ebenen",
    "Freigegeben",
    "Ohne Termin",
    // "Hinweise zum Versand": what to do by hand on each channel.
    ...Object.values(PLATFORM_GUIDES).map(guide => guide.manualHint),
  ];
  // Words that are the same in both languages need no entry.
  const same = new Set(["Browser", "Workflow", "Orbit", "Cursor", "Chat", "Ring", "Plus", "Ticket", "Zoom"]);
  assert.deepEqual(
    names.filter(name => !same.has(name) && !/^(Instagram Portrait|Story \/ Reel)$/.test(name) && !english(name)),
    [],
  );
  const studio = read("src/components/social/social-studio.tsx");
  assert.match(studio, /<span>\{t\(item\.label\)\}<\/span>/, "tool rail");
  assert.match(studio, /<span>\{t\(SHAPE_NAMES\[shape\]\)\}<\/span>/);
  assert.match(studio, /<span>\{t\(ARTWORK_NAMES\[artwork\]\)\}<\/span>/);
  assert.match(studio, /\{t\(item\.label\)\} · \{item\.ratio\}/, "format list");
  const inspector = read("src/components/social/social-inspector.tsx");
  assert.match(inspector, /\{t\(ANIMATION_NAMES\[value\]\)\}/);
  assert.match(inspector, /\{t\(TRANSITION_NAMES\[value\]\)\}/);
  const board = read("src/components/social/planner-board.tsx");
  assert.match(board, /\{t\(item\.label\)\}\s*<span>\{counts\[item\.key\]\}<\/span>/);
  assert.match(board, /\{t\(state\.label\)\}/);
});

test("notices, errors, confirmations and progress are translated where they are shown", () => {
  for (const file of components) {
    const source = read(file);
    // A confirmation dialog of the browser cannot be translated later: its text goes through t(…).
    assert.doesNotMatch(source, /window\.confirm\(\s*["`]/, `${file}: confirm without t(…)`);
    // State that holds a German message is never put into the markup as it is.
    assert.doesNotMatch(source, />\s*\{(?:error|notice|exportError)\}\s*</, `${file}: untranslated message`);
    assert.doesNotMatch(
      source,
      /^\s*\{(?:error|notice|exportError|progress|progress\.label)\}$/m,
      `${file}: untranslated message`,
    );
  }
  const studio = read("src/components/social/social-studio.tsx");
  assert.match(studio, /<span>\{t\(error \|\| notice\)\}<\/span>/);
  assert.match(studio, /<span>\{exportProgressText\(progress\.label, t\)\}<\/span>/);
  assert.doesNotMatch(studio, /\?nderungen/, "a broken umlaut in a notice");
  assert.doesNotMatch(read("src/components/social/post-planner.tsx"), /exportieren \?"/, "a broken ellipsis");
  // Progress of the export library comes in parts; each part is translated on its own.
  const t = (message: string, values?: Readonly<Record<string, string | number>>) =>
    (adminModuleEnglish[message] ?? message).replace(/\{(\w+)\}/g, (all, name: string) =>
      values && Object.hasOwn(values, name) ? String(values[name]) : all,
    );
  assert.equal(exportProgressText("2 / 3 · Schriften und Medien laden", t), "2 / 3 · Loading fonts and media");
  assert.equal(exportProgressText("ZIP ist bereit", t), "ZIP is ready");
  assert.equal(exportProgressText("PNG · 40 %", t), "PNG · 40 %");
  assert.equal(exportProgressText("", t), "");
});

test("the planner shows the manual publishing hint and closes its export menu after a choice", () => {
  const planner = read("src/components/social/post-planner.tsx");
  assert.match(planner, /\? t\(selectedGuide\.manualHint\)/);
  const board = read("src/components/social/planner-board.tsx");
  assert.match(board, /className="schedule-menu-panel"[\s\S]{0,260}closest\("details"\)\?\.removeAttribute\("open"\)/);
});

test("on touch devices the controls of studio and planner are at least 44 px", () => {
  const css = (file: string) => read(path.join("src/styles", file));
  const coarse = (source: string) =>
    [...source.matchAll(/@media \(pointer: coarse\) \{([\s\S]*?)\n\}/g)].map(match => match[1]).join("\n");
  const board = coarse(css("planner-board.css"));
  for (const selector of [
    ".schedule-overview .schedule-scopes > button",
    ".schedule-today",
    ".schedule-view > button",
    ".schedule-menu-panel > button",
    ".schedule-day-number",
    ".schedule-icon",
    ".schedule-menu > summary",
    ".schedule-grid--week .schedule-day-add",
  ])
    assert.ok(board.includes(selector), selector);
  assert.doesNotMatch(board, /min-(height|width): (3\d|4[0-3])px/);
  const studio = coarse(css("social-studio.css"));
  assert.match(
    studio,
    /\.social-studio \.cms-button,\s*\.social-library-switch button,\s*\.social-layer-select \{\s*min-height: 44px;/,
  );
  assert.match(studio, /\.social-swatch \{\s*width: 44px;\s*height: 44px;/);
  assert.match(coarse(css("social-workflow.css")), /nav\.social-workflow-nav > button \{\s*min-height: 44px;/);
  assert.match(
    coarse(css("post-planner.css")),
    /details\.planner-handoff > summary,\s*details\.planner-optional-fields > summary \{\s*min-height: 44px;/,
  );
});
