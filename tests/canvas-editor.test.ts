import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EditableImage, EditableText } from "../src/components/site/editable";
import "../src/components/site/editing-fields";
import { OpeningStatus } from "../src/components/site/opening-status";
import { derivedFrom } from "../src/components/site/derived";

const css = (file: string) => readFileSync(`src/styles/${file}`, "utf8");

test("empty text fields carry a placeholder in the editor only", () => {
  assert.equal(renderToStaticMarkup(createElement(EditableText, { value: "", editable: false })), "");
  const empty = renderToStaticMarkup(createElement(EditableText, { as: "span", value: "", editable: true }));
  assert.match(empty, /data-placeholder="Beschriftung eingeben"/);
  assert.match(
    renderToStaticMarkup(createElement(EditableText, { as: "h2", value: "", editable: true })),
    /data-placeholder="Überschrift eingeben"/,
  );
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(EditableText, { value: "Text", editable: true })),
    /data-placeholder/,
  );
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(EditableText, { value: "Text" })),
    /data-placeholder|ws-editable-text/,
  );
});

test("the website markup of pictures and opening status has no editor attributes", () => {
  const image = { src: "/placeholders/a.webp", alt: "Werkstatt", position: "50% 50%" as const };
  const site = renderToStaticMarkup(createElement(EditableImage, { image }));
  assert.doesNotMatch(site, /ws-image-edit-button|ws-image-editable|aria-label/);
  const editor = renderToStaticMarkup(createElement(EditableImage, { image, editable: true }));
  assert.match(editor, /class="ws-image-edit-button"[^>]*>.*Bild bearbeiten/);
  const rows = [{ day: "Termine", hours: "Nach Vereinbarung" }];
  assert.doesNotMatch(renderToStaticMarkup(createElement(OpeningStatus, { rows })), /data-cms-source/);
  assert.match(
    renderToStaticMarkup(createElement(OpeningStatus, { rows, editable: true })),
    /data-cms-source="Der Status wird aus den Öffnungszeiten in den Einstellungen berechnet\." data-cms-source-settings="contact"/,
  );
});

test("derived parts name their source in the editor and add nothing to the website", () => {
  assert.deepEqual(derivedFrom(false, "Aus den Einstellungen", { settings: "contact" }), {});
  assert.deepEqual(derivedFrom(true, "Aus den Einstellungen", { settings: "contact" }), {
    "data-cms-source": "Aus den Einstellungen",
    "data-cms-source-settings": "contact",
  });
  assert.deepEqual(derivedFrom(true, "Aus „Leistungen“", { section: "s1" }), {
    "data-cms-source": "Aus „Leistungen“",
    "data-cms-source-section": "s1",
  });
  const english = readFileSync("src/lib/admin-i18n/core.en.ts", "utf8");
  for (const file of [
    "src/components/site/site-view.tsx",
    "src/components/site/opening-status.tsx",
    "src/components/site/variants/navy.tsx",
    "src/components/site/variants/noir.tsx",
    "src/components/site/variants/editorial.tsx",
    "src/components/site/variants/immersive.tsx",
  ]) {
    const labels = [...readFileSync(file, "utf8").matchAll(/derivedFrom\(editable, "([^"]+)"/g)].map(match => match[1]);
    assert.ok(labels.length, file);
    for (const label of labels)
      assert.ok(english.includes(JSON.stringify(label) + ":"), `${label} needs an English text`);
  }
});

test("canvas grips use the CMS colours, sit on the corner and show only where they can be used", () => {
  const refinements = css("admin-refinements.css");
  assert.match(
    refinements,
    /\.cms-canvas-link \{[^}]*background: var\(--cms-surface, #fff\) !important;\s+color: var\(--cms-accent-text, #2b64c3\) !important/,
  );
  assert.match(refinements, /\.cms-canvas-link \{[^}]*transform: translate\(50%, -60%\)/);
  assert.match(refinements, /\.cms-canvas-link > svg \{[^}]*stroke: currentColor !important/);
  assert.match(
    refinements,
    /\.ws-editable-section:not\(\.ws-section-selected\):not\(:hover\):not\(:focus-within\)\s+\.cms-canvas-link \{\s+visibility: hidden !important;\s+\}/,
  );
  assert.match(refinements, /\.ws-image-editable--compact > \.ws-image-edit-button--compact \{/);
  assert.match(
    refinements,
    /\.ws-image-edit-button > svg \{[^}]*color: inherit !important;\s+stroke: currentColor !important/,
  );
  assert.match(
    readFileSync("src/components/site/editing-fields.tsx", "utf8"),
    /setCompact\(width > 0 && \(width < 170 \|\| height < 90\)\)/,
  );
  const canvas = css("canvas-editor.css");
  assert.match(
    canvas,
    /\.ws-editable-section:not\(\.ws-section-selected\)\s+:is\(\s+\.ws-editable-text\[data-placeholder\]:not\(:focus\),\s+\[data-content-link\]:has\(> \.ws-editable-text\[data-placeholder\]:not\(:focus\)\),\s+\.ws-image-editable:has\(> \.ws-image-empty\)\s+\) \{\s+display: none !important;\s+\}/,
  );
  // Editor-only stylesheets: never part of the public pages.
  for (const file of ["src/app/layout.tsx", "src/app/(site)/layout.tsx"]) {
    try {
      assert.doesNotMatch(readFileSync(file, "utf8"), /canvas-editor\.css|admin-refinements\.css/);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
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
  assert.match(css("cms-glass.css"), /\.cms-preview-scale-tools \{\s+position: sticky;\s+top: calc\(100% \+ 20px\)/);
  // The list of setting areas is a file of its own, so the workspace frame can name them without loading the settings.
  const settings = readFileSync("src/components/admin/setting-tabs.ts", "utf8");
  assert.match(
    readFileSync("src/components/admin/site-settings.tsx", "utf8"),
    /import \{ settingTabs, type SettingTab \} from "\.\/setting-tabs";/,
  );
  assert.match(settings, /\{ id: "contact", title: "Kontakt & Öffnungszeiten" \}/);
  assert.match(settings, /\{ id: "navigation", title: "Navigation & Fußbereich" \}/);
  assert.match(
    readFileSync("src/components/admin/admin-app.tsx", "utf8"),
    /<PageEditor\s+onOpenSettings=\{\s+owner\s+\? area => \{\s+setSettingsEntry\(area\)/,
  );
  assert.match(
    readFileSync("src/components/admin/section-inspector-controls.tsx", "utf8"),
    /!section\.visible && \(\s+<div className="cms-inspector-canvas-hint cms-inspector-canvas-hint--hidden"/,
  );
});

test("on the canvas the website's menu opens inside the preview; the website keeps its modal menu", () => {
  const hook = readFileSync("src/components/site/site-menu.ts", "utf8");
  // The website: a modal dialog over the page. The canvas: a modal dialog would lie over the whole CMS (the top layer
  // ignores the preview), so the menu opens in place and closes beside it, with Escape and when its button disappears.
  assert.match(
    hook,
    /if \(open && menu && !menu\.open\) \{\s+if \(editable\) menu\.show\(\);\s+else menu\.showModal\(\);\s+\}/,
  );
  assert.match(hook, /document\.addEventListener\("pointerdown", closeOutside, true\);/);
  assert.match(hook, /if \(!toggle\.current\?\.offsetWidth\) setOpen\(false\);/);
  for (const design of ["immersive", "navy", "noir"]) {
    const source = readFileSync(`src/components/site/variants/${design}.tsx`, "utf8");
    assert.match(source, /useSiteMenu\(\{ open, setOpen, editable,/, design);
    assert.match(source, /<dialog\s+ref=\{\w+\}\s+id=\{id\}\s+className="[\w-]+"\s+data-site-menu=""/, design);
    assert.doesNotMatch(source, /showModal\(\)/, `${design} opens its menu through useSiteMenu`);
  }
  assert.match(
    css("canvas-editor.css"),
    /\.ws-site\.ws-site-editable dialog\[data-site-menu\]\[open\] \{\s+position: absolute;\s+z-index: 60;\s+inset: 0 0 auto;/,
  );
  // The header's toolbar ("Navigation bearbeiten") moves below the open menu; the section tools step aside.
  const tools = readFileSync("src/components/admin/canvas-editor-tools.tsx", "utf8");
  assert.match(tools, /container\.querySelector<HTMLElement>\("\.ws-site dialog\[data-site-menu\]\[open\]"\)/);
  assert.match(tools, /const next = menuOpen \? \{ chrome: chromeAt \} :/);
  assert.match(tools, /attributes: true,\s+attributeFilter: \["open"\]/);
});

test("canvas toolbars and the name chip move below headers that lie over the page and measure again once settled", () => {
  const tools = readFileSync("src/components/admin/canvas-editor-tools.tsx", "utf8");
  assert.match(
    tools,
    /querySelectorAll<HTMLElement>\("\.ws-site header, \.ws-site nav"\)\)\s+\.filter\(\s+element => !element\.closest\("\[data-section-id\], footer"\)/,
  );
  assert.match(tools, /return \{ top: clear\(Math\.round\(Math\.max\(0, top\)\), right, height, width\), right \};/);
  assert.match(tools, /querySelectorAll<HTMLElement>\("\[data-section-id\] > \.ws-section-select"\)/);
  assert.match(tools, /const rect = boxOf\(derivedTarget\);/, "derived parts with display: contents get their note");
  assert.match(
    tools,
    /const late =\s+window\.setTimeout\(schedule, 450\);\s+return \(\) => \{\s+window\.clearTimeout\(late\);/,
  );
});

test("canvas links keep the designs' look and the canvas follows the CMS accent", () => {
  const refinements = css("admin-refinements.css");
  assert.match(refinements, /:where\(\.cms-canvas-editor \[data-content-link\]\) \{\s+position: relative;\s+\}/);
  assert.match(refinements, /:where\(\.cms-root \.ws-site\) \{\s+letter-spacing: normal;\s+\}/);
  assert.match(
    refinements,
    /\.cms-canvas-editor \.ws-site \.ws-section-selected \{\s+outline-color: var\(--cms-accent, #688f36\) !important;\s+\}/,
  );
  assert.match(refinements, /\.cms-canvas-editor \.ws-site \.ws-editable-text \{\s+caret-color: currentColor;\s+\}/);
  // Links are <div data-content-link> blocks in the canvas: design rules name both, never a bare "a".
  const bare = (source: string) => {
    const masked = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(["'])(?:\\.|(?!\1).)*\1/g, "x");
    return masked
      .split(/[{}]/)
      .filter((_, index) => index % 2 === 0)
      .map(prelude => prelude.trim())
      .filter(prelude => prelude && !prelude.startsWith("@") && !prelude.includes(";"))
      .filter(prelude =>
        /(^|[\s,>+~(])a(?=[.:[\s,>+~)#]|$)/.test(
          prelude
            .replaceAll(":where([data-content-link])", "[data-content-link]")
            .replace(/:is\([^()]*data-content-link[^()]*\)/g, ""),
        ),
      );
  };
  for (const file of [
    "variant-cinematic-inner.css",
    "variant-immersive.css",
    "variant-navy.css",
    "variant-noir.css",
    "variant-editorial.css",
    "visual-sections.css",
  ])
    assert.deepEqual(bare(css(file)), [], file);
});

test("the section list on phones moves the focus to the inspector without reading the released click", () => {
  const editor = readFileSync("src/components/admin/page-editor.tsx", "utf8");
  assert.match(
    editor,
    /const editor = event\.currentTarget\.closest\("\.cms-editor"\);\s+setMobileTab\("properties"\);\s+requestAnimationFrame\(\(\) =>\s+editor\s+\?\.querySelector<HTMLElement>\("\.cms-inspector \.cms-sheet-done"\)\s+\?\.focus\(\{ preventScroll: true \}\),\s+\);/,
  );
});
