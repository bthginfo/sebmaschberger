import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import seed from "../src/data/content.json";
import { DIALOG_FIELDS, DIALOG_SEARCH, DIALOG_WISH, dialogReturn, dialogStart } from "../src/lib/dialog-focus";
import { parseRecovery, recoveryDecision, recoveryRecord, restoreRecovery } from "../src/lib/draft-recovery";
import { signDraft } from "../src/lib/draft-merge";
import { DEFAULT_INQUIRY_SUBJECT, inquirySubject } from "../src/lib/inquiry-subject";
import { LAUNCHER_EDGE, LAUNCHER_TYPING, launcherScroll } from "../src/lib/launcher-tuck";
import { MCP_CAPABILITIES } from "../src/lib/agents/model";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { SHEET_TAP_SLOP, sheetDragOutcome } from "../src/components/admin/sheet-gesture";
import type { WebsiteContent } from "../src/lib/types";

// Usability of the workspace core: where a dialog starts and what its focus returns to, finger-sized controls on
// phones, the floating assistant button, the recovery copy after a save elsewhere and texts of the English workspace.

const source = (file: string) => readFileSync(file, "utf8");
const english: Record<string, string> = { ...adminModuleEnglish, ...adminCoreEnglish };

/* ---------- Dialogs --------------------------------------------------------------------------------------------- */

interface Fake {
  name: string;
  shown?: boolean;
  top?: number;
  bottom?: number;
}
const element = ({ name, shown = true, top = 100, bottom = 140 }: Fake) => ({
  name,
  getClientRects: () => ({ length: shown ? 1 : 0 }),
  getBoundingClientRect: () => ({ top, bottom }),
});
function dialog(parts: { search?: Fake; wish?: Fake; fields?: Fake[] }) {
  return {
    ...element({ name: "dialog", top: 0, bottom: 600 }),
    querySelector: (selector: string) =>
      selector === DIALOG_SEARCH && parts.search
        ? element(parts.search)
        : selector === DIALOG_WISH && parts.wish
          ? element(parts.wish)
          : null,
    querySelectorAll: (selector: string) => (selector === DIALOG_FIELDS ? (parts.fields ?? []).map(element) : []),
  };
}

test("a dialog starts at the field its content names, a search field or the first field in view", () => {
  const fields = [{ name: "first" }, { name: "second" }];
  assert.equal(
    dialogStart(dialog({ search: { name: "search" }, wish: { name: "wish" }, fields }), false)?.name,
    "wish",
  );
  assert.equal(dialogStart(dialog({ search: { name: "search" }, fields }), false)?.name, "search");
  assert.equal(dialogStart(dialog({ fields }), false)?.name, "first");
  assert.equal(
    dialogStart(dialog({ fields: [{ name: "hidden", shown: false }, { name: "second" }] }), false)?.name,
    "second",
    "a field that is not rendered is skipped",
  );
});

test("a dialog without a sensible start takes the focus itself instead of its close button", () => {
  assert.equal(dialogStart(dialog({}), false), null, "only buttons");
  assert.equal(
    dialogStart(dialog({ fields: [{ name: "below", top: 700, bottom: 740 }, { name: "second" }] }), false),
    null,
    "a first field below the fold would scroll the introduction away",
  );
  assert.equal(
    dialogStart(dialog({ wish: { name: "wish", shown: false }, fields: [] }), false),
    null,
    "a hidden wish does not count",
  );
});

test("on a phone a dialog only focuses a field the content asks for, so the keyboard does not cover the sheet", () => {
  const fields = [{ name: "first" }];
  assert.equal(dialogStart(dialog({ fields }), true), null);
  assert.equal(dialogStart(dialog({ search: { name: "search" }, fields }), true), null, "a library to choose from");
  assert.equal(dialogStart(dialog({ wish: { name: "wish" }, search: { name: "search" }, fields }), true)?.name, "wish");
  // The workspace search is opened to type; the section library is not.
  assert.match(
    source("src/components/admin/admin-ui.tsx"),
    /type="search"[\s\S]{0,80}data-autofocus=\{autoFocus \|\| undefined\}/,
  );
  assert.match(source("src/components/admin/workspace-search.tsx"), /<SearchField[^>]*\sautoFocus\s/);
  assert.doesNotMatch(source("src/components/admin/section-library-dialog.tsx"), /autoFocus/);
});

test("closing a dialog returns the focus to its trigger, or to the main area when the trigger is gone", () => {
  const node = (isConnected: boolean, off = false) => ({
    isConnected,
    // Stands for the body, a disabled control or one inside an inert part of the page.
    matches: (selector: string) => off && selector === "body, :disabled, [inert], [inert] *",
  });
  const opener = node(true);
  const main = node(true);
  assert.equal(dialogReturn(opener, main), opener);
  assert.equal(dialogReturn(node(false), main), main, "removed trigger");
  assert.equal(dialogReturn(node(true, true), main), main, "disabled or inert trigger, or no trigger but the body");
  assert.equal(dialogReturn(null, main), main);
  assert.equal(dialogReturn(null, node(false)), null);
  assert.equal(dialogReturn(null, null), null);
});

test("the shared dialog uses these rules and can hold the focus itself", () => {
  const ui = source("src/components/admin/admin-ui.tsx");
  assert.match(
    ui,
    /dialog\.showModal\(\);[\s\S]{0,200}dialogStart<HTMLElement>\(dialog, window\.matchMedia\("\(pointer: coarse\)"\)\.matches\)/,
  );
  assert.match(ui, /\(start \?\? dialog\)\.focus\(\{ preventScroll: true \}\)/);
  assert.match(ui, /dialogReturn\(opener\.current, document\.getElementById\("cms-main"\)\)\?\.focus/);
  assert.match(ui, /<dialog[^>]*tabIndex=\{-1\}/);
  assert.match(source("src/styles/admin.css"), /\.cms-modal:focus,\s*\.cms-modal:focus-visible \{\s*outline: none;/);
  // The workspace's general focus ring is more specific than that rule.
  assert.match(source("src/styles/cms-glass.css"), /\.cms-app--glass \.cms-modal:focus-visible \{\s*outline: none;/);
  // Dialogs whose first field is the point of the dialog say so; React's autoFocus does nothing in a closed dialog.
  assert.match(source("src/components/admin/new-page-dialog.tsx"), /data-autofocus/);
  assert.match(source("src/components/admin/media-manager.tsx"), /data-autofocus=\{fresh \|\| undefined\}/);
  const session = source("src/components/admin/session-dialog.tsx");
  assert.match(session, /data-autofocus=\{staffLogin === "" \|\| undefined\}/);
  assert.match(session, /data-autofocus=\{staffLogin !== "" \|\| undefined\}/);
});

test("signing in again sends the user name that was typed into the dialog", () => {
  const session = source("src/components/admin/session-dialog.tsx");
  // An empty remembered name shows the field; the typed name must not be dropped for being falsy.
  assert.match(session, /login: staffLogin !== undefined \? login\.trim\(\) : undefined/);
  assert.doesNotMatch(session, /login: staffLogin \? login/);
});

test("a failed sign-in puts the focus back into the password field", () => {
  for (const file of ["src/components/admin/admin-login.tsx", "src/components/admin/session-dialog.tsx"]) {
    const code = source(file);
    assert.match(
      code,
      /const field = event\.currentTarget\.elements\.namedItem\("password"\);\s*setBusy\(true\);/,
      file,
    );
    assert.match(
      code,
      /setBusy\(false\);[\s\S]{0,160}if \(field instanceof HTMLInputElement\) \{\s*field\.focus\(\);\s*field\.select\(\);/,
      file,
    );
    assert.match(code, /name="password"/, file);
  }
});

/* ---------- Phone sheets and touch targets ---------------------------------------------------------------------- */

test("a sheet's header drag closes, shrinks or enlarges; small movements stay taps", () => {
  assert.equal(sheetDragOutcome(120, "medium"), "close");
  assert.equal(sheetDragOutcome(120, "large"), "medium");
  assert.equal(sheetDragOutcome(-60, "medium"), "large");
  assert.equal(sheetDragOutcome(-60, "large"), "large");
  assert.equal(sheetDragOutcome(40, "medium"), null);
  assert.equal(sheetDragOutcome(-20, "large"), null);
  assert(SHEET_TAP_SLOP > 0 && SHEET_TAP_SLOP < 40);
  const gesture = source("src/components/admin/sheet-gesture.ts");
  assert.match(gesture, /control\?\.matches\("\.cms-sheet-grabber"\)/, "a drag may start on the grabber");
  assert.match(gesture, /if \(control && !grabber\) return;/);
  assert.match(gesture, /if \(!grabber\) event\.currentTarget\.setPointerCapture/, "the grabber keeps its tap");
  assert.match(gesture, /Math\.abs\(current\.dy\) < SHEET_TAP_SLOP/);
});

test("the page outline sheet on phones takes the focus and gives it back", () => {
  const editor = source("src/components/admin/page-editor.tsx");
  assert.match(editor, /const outlineSheetOpen = compact && mobileTab === "outline";/);
  assert.match(editor, /trigger\.matches\("\.cms-editor-outline-button"\)/);
  assert.match(editor, /sheet\.querySelector<HTMLElement>\("\.cms-sheet-done"\)\?\.focus/);
  assert.match(editor, /ref=\{outlinePane\}\s+className="cms-outline"/);
});

test("controls of the workspace give a finger 44 px", () => {
  const glass = source("src/styles/cms-glass.css");
  const block = glass.slice(glass.indexOf("/* 1.59 · Touch"), glass.indexOf("/* 1.60"));
  assert(block.includes("@media (pointer: coarse)"));
  for (const selector of [
    ".cms-sidebar nav[aria-label] button",
    ".cms-sidebar .cms-workspace-search",
    ".cms-sidebar-bottom > :is(a, button)",
    ".cms-settings-nav > button",
    ":is(.cms-tabs, .cms-segmented) > button",
    ".cms-design-tabs > button",
    ".cms-outline-bottom > button",
    ".cms-filter-chip",
    ".cms-inquiry-contact a",
  ])
    assert(block.includes(selector), selector);
  assert.match(block, /\.cms-inquiry-contact a \{\s*min-height: 44px;/);
  // The guided tour is attached to the document, outside the workspace frame: its rule cannot hang on the frame.
  assert.doesNotMatch(block, /\.cms-app--glass \.cms-tour-skip/);
  assert.match(
    source("src/styles/guided-tour.css"),
    /@media \(pointer: coarse\) \{\s*\.cms-tour-skip \{\s*min-height: 44px;/,
  );
  assert.match(block, /\.cms-icon-button \{\s*min-width: 44px;\s*min-height: 44px;/);
  assert.match(block, /\.cms-focus-grid button \{\s*width: 44px;\s*height: 44px;/);
  assert.match(block, /\.cms-library-filters > button \{\s*position: relative;\s*min-height: 40px;/);
  assert.match(block, /\.cms-library-filters > button::after \{\s*content: "";\s*position: absolute;\s*inset: -2px 0;/);
  // Controls that stay small get a hit area that reaches beyond them.
  for (const selector of [
    ".cms-device-switch > button::after",
    ".cms-editor-subbar > button::after",
    ".ws-section-select::after",
    ".ws-image-edit-button::after",
    ".cms-canvas-insert::after",
    ".cms-app-header .cms-icon-button::after",
  ])
    assert(block.includes(selector), selector);
  // 38 px header buttons at 320 px: three more above and below make 44. Only there, so that on wider phones the
  // buttons do not paint over the touch area of the language switch next to them.
  assert.match(
    block,
    /@media \(pointer: coarse\) and \(max-width: 380px\) \{\s*\.cms-app\.cms-app--glass \.cms-app-header \.cms-icon-button \{\s*position: relative;\s*\}\s*\.cms-app\.cms-app--glass \.cms-app-header \.cms-icon-button::after \{\s*content: "";\s*position: absolute;\s*inset: -3px -1px;/,
  );
  // The name chip of a section stays positioned over its section: only its hit area grows.
  assert.doesNotMatch(block, /\.ws-section-select \{\s*position: relative;/);
  assert.doesNotMatch(block, /\.ws-section-select,?\s[^{]*\{\s*position: relative;/);
  assert.match(block, /\.cms-sheet-grabber \{\s*height: 44px;/);
  const admin = source("src/styles/admin.css");
  assert.match(admin, /@media \(pointer: coarse\) \{\s*\.cms-language-switch button \{\s*position: relative;/);
  assert.match(admin, /\.cms-language-switch button::after \{\s*content: "";\s*position: absolute;\s*inset: -8px 0;/);
  assert.match(admin, /\.cms-search button::after \{\s*content: "";\s*position: absolute;\s*inset: -11px;/);
  assert.match(
    source("src/components/admin/private-canvas-tools.module.css"),
    /@media \(pointer: coarse\) \{\s*\.tab,\s*\.icon,\s*\.settings \{\s*min-height: 44px;\s*min-width: 44px;/,
  );
  assert.match(
    source("src/components/admin/page-overview.module.css"),
    /@media \(pointer: coarse\) \{\s*\.draftBar :global\(\.cms-button\) \{\s*min-height: 44px;/,
  );
  assert.match(source("src/lib/workspace/analytics.css"), /@media \(pointer: coarse\) \{[\s\S]*?min-height: 44px;/);
  assert.match(source("src/lib/workspace/agents.css"), /@media \(pointer: coarse\) \{[\s\S]*?min-height: 44px;/);
  assert.match(
    source("src/components/workspace-app/workspace-app-settings.module.css"),
    /@media \(pointer: coarse\) \{\s*\.secondary,\s*\.primary \{\s*min-height: 44px;/,
  );
  // The sign-in page carries the language switch and its own link; its style sheet is generated from the CMS styles.
  const login = source("src/styles/admin-login.css");
  assert.match(login, /\.cms-language-switch button::after/);
  assert.match(
    login,
    /@media \(pointer: coarse\) \{\s*\.cms-login\.cms-app--glass \.cms-login-panel > :is\(a, button\)\.cms-text-link \{\s*display: inline-flex;\s*align-items: center;\s*min-height: 44px;/,
  );
});

test("a click on the hero heading reaches the heading, also on the lines that lie over the picture", () => {
  // The decorative white copy carries the heading's class as well, and the site's rule for that class (two classes)
  // outweighs the copy's own pointer-events: none (one class). The canvas restores it with a stronger rule.
  assert.match(
    source("src/components/site/variants/panorama.tsx"),
    /className="ws-panorama-heading ws-panorama-heading-cut" aria-hidden="true"/,
  );
  assert.match(
    source("src/styles/cms-glass.css"),
    /\.cms-app \.ws-site \.ws-panorama-heading-cut \{\s*pointer-events: none;/,
  );
});

test("an empty heading on the canvas has a name for screen readers", () => {
  const fields = source("src/components/site/editing-fields.tsx");
  assert.match(fields, /data-placeholder=\{placeholder\}/);
  assert.match(
    fields,
    /aria-label=\{editable \? \(nativeHeading \? placeholder : t\(label \?\? "Text direkt bearbeiten"\)\) : undefined\}/,
  );
});

test("the inbox and the inquiries on the overview take their colours from the scheme", () => {
  const glass = source("src/styles/cms-glass.css");
  // No fixed white under the light text of the dark scheme, no fixed dark green on its dark cards.
  assert.match(
    glass,
    /\.cms-app--glass :is\(\.cms-inbox-list, \.cms-inquiry-detail\) \{\s*background: var\(--cms-surface\);/,
  );
  assert.match(
    glass,
    /\.cms-app--glass \.cms-inquiry-row \{\s*border-color: var\(--cms-line\);\s*background: transparent;\s*color: var\(--cms-ink\);/,
  );
  assert.match(glass, /\.cms-app--glass \.cms-inquiry-work \{\s*background: var\(--cms-surface-2\);/);
  assert.match(glass, /\.cms-app--glass \.cms-recent-inquiries strong \{\s*color: var\(--cms-ink\);/);
  assert.match(glass, /\.cms-inquiry-row-top time, \.cms-inquiry-sender time\) \{\s*color: var\(--cms-muted\);/);
  // The selected row keeps its tint, also under the pointer: the hover is no stronger and comes first.
  assert(
    glass.indexOf(".cms-app--glass .cms-inquiry-row--active {") >
      glass.indexOf(".cms-app--glass .cms-inquiry-row:where(:hover) {"),
  );
  assert.doesNotMatch(glass, /\.cms-app--glass \.cms-inquiry-row:hover \{/);
});

/* ---------- Floating assistant button --------------------------------------------------------------------------- */

test("the assistant button steps aside while the page moves down and returns on the way up and at both ends", () => {
  const max = 3000;
  let state = { top: 0, tucked: false };
  state = launcherScroll(state, 10, max);
  assert.equal(state.tucked, false, "at the top");
  state = launcherScroll(state, 200, max);
  assert.equal(state.tucked, true, "reading on");
  const resting = launcherScroll(state, 203, max);
  assert.equal(resting, state, "a resting finger changes nothing");
  state = launcherScroll(state, 600, max);
  state = launcherScroll(state, 560, max);
  assert.equal(state.tucked, false, "on the way back up");
  state = launcherScroll(state, 900, max);
  assert.equal(state.tucked, true);
  // Slow movement adds up: the direction is measured from the last position that counted.
  let slow = { top: 900, tucked: true };
  for (const top of [897, 894, 891]) slow = launcherScroll(slow, top, max);
  assert.equal(slow.tucked, false);
  assert.equal(launcherScroll(state, max - LAUNCHER_EDGE, max).tucked, false, "the end of the page keeps room for it");
  assert.equal(launcherScroll(state, max + 40, max).tucked, false, "overscroll at the end");
  assert.equal(launcherScroll(state, -30, max).tucked, false, "overscroll at the top");
  assert.equal(launcherScroll({ top: 0, tucked: true }, 0, 0).tucked, false, "a page that does not scroll");
});

test("the assistant button is marked for phones only and stays reachable with the keyboard", () => {
  const loader = source("src/components/admin/cms-assistant-loader.tsx");
  assert.match(loader, /window\.addEventListener\("scroll", onScroll, \{ passive: true \}\)/);
  assert.match(loader, /requestAnimationFrame/);
  assert.match(loader, /target\.matches\(LAUNCHER_TYPING\) && !target\.closest\("\.assistant-host"\)/);
  assert.match(loader, /delete root\.dataset\.cmsFab;\s*\};\s*\}, \[\]\);/, "the mark goes with the button");
  assert.doesNotMatch(loader, /setInterval/);
  for (const type of ["checkbox", "radio", "range", "file"]) assert(LAUNCHER_TYPING.includes(`[type="${type}"]`), type);
  const glass = source("src/styles/cms-glass.css");
  const block = glass.slice(glass.indexOf("/* 1.60"));
  assert.match(block, /@media \(max-width: 760px\) \{/);
  assert.match(
    block,
    /:root\[data-cms-fab="tucked"\][\s\S]{0,260}\.assistant-launcher:not\(:focus-visible\) \{\s*opacity: 0;[\s\S]{0,80}pointer-events: none;/,
  );
  assert.match(block, /prefers-reduced-motion: reduce\) \{[\s\S]{0,260}transition: none;\s*transform: none;/);
  assert.match(
    block,
    /@media \(hover: none\) and \(pointer: coarse\) \{\s*\.cms-app--glass \.cms-command-hint,\s*\.cms-app--glass \.cms-workspace-search > kbd \{\s*display: none;/,
  );
});

/* ---------- Recovery copy ---------------------------------------------------------------------------------------- */

const start = () => structuredClone(seed) as unknown as WebsiteContent;
const now = new Date("2026-12-11T10:00:00Z");

test("a recovery copy with its starting point is merged into a draft saved elsewhere since", () => {
  const stored = start();
  const mine = structuredClone(stored);
  mine.pages[0].title = "Meine Startseite";
  const record = parseRecovery(JSON.stringify(recoveryRecord(mine, 7, now, signDraft(stored)))) as ReturnType<
    typeof recoveryRecord<WebsiteContent>
  >;
  assert(record?.base, "the starting point survives storage");
  const theirs = structuredClone(stored);
  theirs.pages[1].title = "Andere Seite, an anderer Stelle geändert";
  assert.equal(recoveryDecision(record, 7, stored, now.getTime()), "restore");
  assert.equal(recoveryDecision(record, 8, theirs, now.getTime()), "merge");
  const merged = restoreRecovery(record, theirs);
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.content.pages[0].title, "Meine Startseite", "the copy's change");
  assert.equal(merged.content.pages[1].title, "Andere Seite, an anderer Stelle geändert", "the change saved elsewhere");
  assert(merged.base, "the next save starts from the merged state");
  // Unchanged draft: restoring gives exactly the copy.
  assert.deepEqual(restoreRecovery(record, stored).content, mine);
});

test("a part changed in the copy and elsewhere is named instead of replaced silently", () => {
  const stored = start();
  const mine = structuredClone(stored);
  mine.pages[0].title = "Meine Startseite";
  const theirs = structuredClone(stored);
  theirs.pages[0].title = "Deren Startseite";
  const record = recoveryRecord(mine, 7, now, signDraft(stored));
  const merged = restoreRecovery(record, theirs);
  assert.equal(merged.conflicts.length, 1);
  assert.equal(merged.conflicts[0].kind, "page");
  assert.equal(merged.content.pages[0].title, "Meine Startseite", "the copy's version stays until the person chooses");
});

test("a recovery copy without a usable starting point is never merged", () => {
  const stored = start();
  const mine = structuredClone(stored);
  mine.pages[0].title = "Meine Startseite";
  const legacy = recoveryRecord(mine, 7, now);
  assert.equal("base" in legacy, false);
  assert.equal(recoveryDecision(legacy, 8, stored, now.getTime()), "outdated");
  assert.deepEqual(restoreRecovery(legacy, stored), { content: mine, conflicts: [], base: undefined });
  for (const base of [
    null,
    "x",
    { v: 2 },
    { v: 1, config: {}, modules: {}, templates: {}, pages: [["a"]], posts: [] },
  ]) {
    const parsed = parseRecovery(JSON.stringify({ ...legacy, base }));
    assert(parsed, "the copy itself stays usable");
    assert.equal("base" in parsed, false, JSON.stringify(base));
    assert.equal(recoveryDecision(parsed, 8, stored, now.getTime()), "outdated");
  }
});

test("the workspace stores the starting point with the copy and restores through the merge", () => {
  const app = source("src/components/admin/admin-app.tsx");
  assert.match(app, /recoveryRecord\(content, data\.state\.revision, new Date\(\), base\)/);
  assert.match(
    app,
    /store\(baseRef\.current\);\s*\} catch \{\s*store\(null\);/,
    "a full storage keeps at least the plain copy",
  );
  assert.match(app, /const restored = restoreRecovery\(recovery\.record, data\.state\.draft\);/);
  assert.match(app, /if \(restored\.base\) baseRef\.current = restored\.base;/);
  assert.match(app, /if \(restored\.conflicts\.length\) showCollisions\(restored\.conflicts\);/);
  assert.match(app, /recovery\.kind !== "outdated" && \(\s*<Button/);
  for (const text of app.matchAll(/"(In diesem Browser liegen ungespeicherte Änderungen vom \{p1\}\.[^"]+)"/g))
    assert(english[text[1]], text[1]);
  assert.equal([...app.matchAll(/"In diesem Browser liegen ungespeicherte Änderungen vom \{p1\}\./g)].length, 3);
});

/* ---------- Texts of the English workspace ---------------------------------------------------------------------- */

test("the default subject of an inquiry is shown in the language of the workspace", () => {
  const t = (message: string) => english[message] ?? message;
  assert.equal(inquirySubject(DEFAULT_INQUIRY_SUBJECT, t), english[DEFAULT_INQUIRY_SUBJECT]);
  assert.notEqual(english[DEFAULT_INQUIRY_SUBJECT], DEFAULT_INQUIRY_SUBJECT);
  assert.equal(inquirySubject(undefined, t), english[DEFAULT_INQUIRY_SUBJECT]);
  assert.equal(
    inquirySubject("Angebot für März", t),
    "Angebot für März",
    "a visitor's own subject is never translated",
  );
  assert.match(source("src/lib/validation.ts"), new RegExp(`"${DEFAULT_INQUIRY_SUBJECT}"`));
  assert.match(source("src/components/admin/inquiry-inbox.tsx"), /inquirySubject\(selected\.subject, t\)/);
  assert.match(source("src/components/admin/dashboard-help.tsx"), /inquirySubject\(inquiry\.subject, adminText\)/);
});

test("the inbox, the security overview and the agent panel have no German leftovers in English", () => {
  const inbox = source("src/components/admin/inquiry-inbox.tsx");
  assert.match(
    inbox,
    /window\.confirm\(t\("Die interne Notiz ist noch nicht gespeichert\. Notiz verwerfen und wechseln\?"\)\)/,
  );
  assert.match(inbox, /t\("Eingangsbestätigung"\)/);
  assert.doesNotMatch(inbox, /`Eingangsbestätigung/);
  const security = source("src/components/admin/security-center.tsx");
  assert.match(security, /t\("Zuletzt geprüft am \{p1\}", \{ p1: checked \}\)/);
  assert.match(security, /language === "en" \? "en-GB" : "de-DE"/);
  for (const text of [
    "Die interne Notiz ist noch nicht gespeichert. Notiz verwerfen und wechseln?",
    "Eingangsbestätigung",
    "Zuletzt geprüft am {p1}",
    "Speichern und veröffentlichen. Freie Zeitfenster und Buchungen finden Sie unter Termine.",
    "Partner und Affiliate-Links",
    "Empfehlungen, Beispiele und gekennzeichnete Werbung mit eigenen Links.",
    ...MCP_CAPABILITIES,
  ])
    assert(english[text] && english[text] !== text, text);
});

test("a user name that does not fit says next to the field what is allowed", () => {
  const team = source("src/components/admin/team-panel.tsx");
  const rule = "Buchstaben, Ziffern, Punkt, Bindestrich oder Unterstrich, 3 bis 64 Zeichen, ohne Leerzeichen";
  assert.match(team, new RegExp(`title=\\{t\\(\\s*"${rule}",?\\s*\\)\\}`));
  assert(english[rule]);
  // The text describes the pattern the field checks.
  const pattern = /pattern="([^"]+)"/.exec(team)?.[1];
  assert(pattern);
  const allowed = new RegExp(`^(?:${pattern})$`);
  for (const name of ["anna.redaktion", "a-b", "x_1", "A".repeat(64)]) assert(allowed.test(name), name);
  for (const name of ["ab", "A b", ".anna", "A".repeat(65), "änna"]) assert(!allowed.test(name), name);
});

test("opening an inquiry on a phone moves the focus to it and back to its row", () => {
  const inbox = source("src/components/admin/inquiry-inbox.tsx");
  assert.match(inbox, /getComputedStyle\(list\)\.display === "none"/, "only where the list gives way to the detail");
  assert.match(inbox, /detail\?\.querySelector<HTMLElement>\("h2"\)\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(inbox, /\[data-inquiry-id="\$\{CSS\.escape\(lastOpened\.current\)\}"\]/);
  assert.match(inbox, /<h2 tabIndex=\{-1\}>/);
  // The detail scrolls to the top of the screen; the way back must not end up under the fixed header.
  assert.match(inbox, /detail\?\.scrollIntoView\(\{ block: "start" \}\)/);
  assert.match(source("src/styles/admin.css"), /\.cms-inquiry-detail \{\s*scroll-margin-top: 72px;/);
});

/* ---------- Dark scheme ------------------------------------------------------------------------------------------ */

test("panels of the blog editor, the link picker and removed text in the review follow the scheme", () => {
  const glass = source("src/styles/cms-glass.css");
  const block = glass.slice(glass.indexOf("1.61 · Dark scheme"));
  assert(block.length > 200, "the block exists");
  // Older layers paint these white; with light text of the dark scheme they were unreadable.
  assert.match(
    block,
    /:is\(\.cms-blog-editor-heading, \.cms-blog-outline, \.cms-blog-inspector, \.cms-blog-title-select\) \{\s*background: var\(--cms-surface\);/,
  );
  assert.match(
    block,
    /:is\(\.cms-blog-publish-hint, \.cms-blog-preview-toolbar\) \{\s*background: var\(--cms-surface-2\);\s*border-color: var\(--cms-line\);\s*color: var\(--cms-muted\);/,
  );
  assert.match(
    block,
    /\.cms-link-picker-trigger \{\s*border-color: var\(--cms-line-strong\);\s*background: var\(--cms-surface\);/,
  );
  assert.match(block, /\.cms-publication-review del \{\s*background: var\(--cms-danger-tint\);/);
  // Phone tabs of the blog editor, the head of a footer column and the contrast note of the palette.
  assert.match(block, /\.cms-blog-editor-mobile-tabs \{\s*background: var\(--cms-surface\);/);
  // The chosen tab is marked with aria-pressed (blog-manager.tsx); the rule has to hang on that state.
  assert.match(source("src/components/admin/blog-manager.tsx"), /aria-pressed=\{mobileTab === tab\.value\}/);
  assert.match(
    block,
    /\.cms-blog-editor-mobile-tabs > button\[aria-pressed="true"\] \{[^}]*background: var\(--cms-accent-tint\);\s*color: var\(--cms-ink\);/,
  );
  assert.match(
    block,
    /\.cms-footer-column > summary \{\s*background: var\(--cms-surface-2\);\s*color: var\(--cms-ink-2\);/,
  );
  assert.match(block, /\.cms-palette-contrast \{\s*color: var\(--cms-accent-text\) !important;/);
  // No fixed colour: the same rules serve the light scheme.
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b/i);
});

test("the app settings and the public icons are readable in the dark scheme, the install heading in both", () => {
  const app = source("src/components/workspace-app/workspace-app-settings.module.css");
  for (const scheme of ["dark", "auto"]) {
    assert.match(
      app,
      new RegExp(
        `:global\\(\\.cms-app--glass\\[data-scheme="${scheme}"\\]\\) \\.settings \\{\\s*--app-ink: var\\(--cms-ink\\);\\s*--app-muted: var\\(--cms-muted\\);\\s*--app-card: var\\(--cms-surface\\);`,
      ),
    );
  }
  // "auto" only follows the device inside the media query.
  assert.match(
    app,
    /@media \(prefers-color-scheme: dark\) \{\s*:global\(\.cms-app--glass\[data-scheme="auto"\]\) \.settings/,
  );
  // The card is dark in every scheme; the heading colour of the workspace made its title vanish in the light one.
  assert.match(app, /:global\(\.cms-app--glass\) \.settings \.installCard h2 \{\s*color: #fff;/);
  const icons = source("src/components/admin/brand-icon-settings.module.css");
  assert.match(
    icons,
    /:global\(\.cms-app--glass\[data-scheme="dark"\]\) \.item \{\s*border-color: var\(--cms-line\);\s*background: var\(--cms-surface-2\);/,
  );
  assert.match(
    icons,
    /@media \(prefers-color-scheme: dark\) \{\s*:global\(\.cms-app--glass\[data-scheme="auto"\]\) \.item/,
  );
});
