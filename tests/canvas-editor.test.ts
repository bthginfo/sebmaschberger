import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EditableImage, EditableText } from "../src/components/site/editable";
import { OpeningStatus } from "../src/components/site/opening-status";
import { derivedFrom } from "../src/components/site/derived";

const css = (file: string) => readFileSync(`src/styles/${file}`, "utf8");

test("empty text fields carry a placeholder in the editor only", () => {
  assert.equal(renderToStaticMarkup(createElement(EditableText, { value: "", editable: false })), "");
  const empty = renderToStaticMarkup(createElement(EditableText, { as: "span", value: "", editable: true }));
  assert.match(empty, /data-placeholder="Beschriftung eingeben"/);
  assert.match(renderToStaticMarkup(createElement(EditableText, { as: "h2", value: "", editable: true })), /data-placeholder="Überschrift eingeben"/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(EditableText, { value: "Text", editable: true })), /data-placeholder/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(EditableText, { value: "Text" })), /data-placeholder|ws-editable-text/);
});

test("the website markup of pictures and opening status has no editor attributes", () => {
  const image = { src: "/placeholders/a.webp", alt: "Werkstatt", position: "50% 50%" as const };
  const site = renderToStaticMarkup(createElement(EditableImage, { image }));
  assert.doesNotMatch(site, /ws-image-edit-button|ws-image-editable|aria-label/);
  const editor = renderToStaticMarkup(createElement(EditableImage, { image, editable: true }));
  assert.match(editor, /class="ws-image-edit-button"[^>]*>.*Bild bearbeiten/);
  const rows = [{ day: "Termine", hours: "Nach Vereinbarung" }];
  assert.doesNotMatch(renderToStaticMarkup(createElement(OpeningStatus, { rows })), /data-cms-source/);
  assert.match(renderToStaticMarkup(createElement(OpeningStatus, { rows, editable: true })), /data-cms-source="Der Status wird aus den Öffnungszeiten in den Einstellungen berechnet\." data-cms-source-settings="contact"/);
});

test("derived parts name their source in the editor and add nothing to the website", () => {
  assert.deepEqual(derivedFrom(false, "Aus den Einstellungen", { settings: "contact" }), {});
  assert.deepEqual(derivedFrom(true, "Aus den Einstellungen", { settings: "contact" }), { "data-cms-source": "Aus den Einstellungen", "data-cms-source-settings": "contact" });
  assert.deepEqual(derivedFrom(true, "Aus „Leistungen“", { section: "s1" }), { "data-cms-source": "Aus „Leistungen“", "data-cms-source-section": "s1" });
  const english = readFileSync("src/lib/admin-i18n/core.en.ts", "utf8");
  for (const file of ["src/components/site/site-view.tsx", "src/components/site/opening-status.tsx", "src/components/site/variants/navy.tsx", "src/components/site/variants/noir.tsx", "src/components/site/variants/editorial.tsx", "src/components/site/variants/immersive.tsx"]) {
    const labels = [...readFileSync(file, "utf8").matchAll(/derivedFrom\(editable, "([^"]+)"/g)].map(match => match[1]);
    assert.ok(labels.length, file);
    for (const label of labels) assert.ok(english.includes(JSON.stringify(label) + ":"), `${label} needs an English text`);
  }
});

test("canvas grips use the CMS colours, sit on the corner and show only where they can be used", () => {
  const refinements = css("admin-refinements.css");
  assert.match(refinements, /\.cms-canvas-link\{[^}]*background:var\(--cms-surface,#fff\)!important;color:var\(--cms-accent-text,#2b64c3\)!important/);
  assert.match(refinements, /\.cms-canvas-link\{[^}]*transform:translate\(50%,-60%\)/);
  assert.match(refinements, /\.cms-canvas-link > svg\{[^}]*stroke:currentColor!important/);
  assert.match(refinements, /\.ws-editable-section:not\(\.ws-section-selected\):not\(:hover\):not\(:focus-within\) \.cms-canvas-link\{visibility:hidden!important\}/);
  assert.match(refinements, /\.ws-image-editable--compact > \.ws-image-edit-button--compact\{/);
  assert.match(refinements, /\.ws-image-edit-button > svg\{[^}]*color:inherit!important;stroke:currentColor!important/);
  assert.match(readFileSync("src/components/site/editable.tsx", "utf8"), /setCompact\(width > 0 && \(width < 170 \|\| height < 90\)\)/);
  const canvas = css("canvas-editor.css");
  assert.match(canvas, /\.ws-editable-section:not\(\.ws-section-selected\) :is\(\.ws-editable-text\[data-placeholder\]:not\(:focus\), \[data-content-link\]:has\(> \.ws-editable-text\[data-placeholder\]:not\(:focus\)\), \.ws-image-editable:has\(> \.ws-image-empty\)\) \{ display: none !important; \}/);
  // Editor-only stylesheets: never part of the public pages.
  for (const file of ["src/app/layout.tsx", "src/app/(site)/layout.tsx"]) {
    try { assert.doesNotMatch(readFileSync(file, "utf8"), /canvas-editor\.css|admin-refinements\.css/); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
});

test("header, footer and derived parts open the settings area they come from", () => {
  const tools = readFileSync("src/components/admin/canvas-editor-tools.tsx", "utf8");
  assert.match(tools, /\.ws-site header, \.ws-site footer, \.ws-site nav/);
  assert.match(tools, /onOpenSettings\("navigation"\)/);
  assert.match(tools, /onOpenSettings\("contact"\)/);
  assert.match(tools, /\[data-canvas-capsule\]/);
  assert.match(readFileSync("src/components/admin/private-canvas-tools.tsx", "utf8"), /data-canvas-capsule=""/);
  // Zoom chips stay in the visible lower right corner while the preview scrolls.
  assert.match(css("cms-glass.css"), /\.cms-preview-scale-tools \{\n  position: sticky; top: calc\(100% \+ 20px\)/);
  const settings = readFileSync("src/components/admin/site-settings.tsx", "utf8");
  assert.match(settings, /\{ id: "contact", title: "Kontakt & Öffnungszeiten" \}/);
  assert.match(settings, /\{ id: "navigation", title: "Navigation & Fußbereich" \}/);
  assert.match(readFileSync("src/components/admin/admin-app.tsx", "utf8"), /<PageEditor onOpenSettings=\{owner \? area => \{ setSettingsEntry\(area\)/);
  assert.match(readFileSync("src/components/admin/section-inspector-controls.tsx", "utf8"), /!section\.visible && <div className="cms-inspector-canvas-hint cms-inspector-canvas-hint--hidden"/);
});
