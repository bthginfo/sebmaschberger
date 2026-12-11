import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { previewHost } from "../src/lib/preview-host";

test("search and share previews show the saved website address, else the current host", () => {
  assert.equal(previewHost("https://www.example.org"), "www.example.org");
  assert.equal(previewHost("https://www.example.org/"), "www.example.org");
  assert.equal(previewHost("http://localhost:3000"), "localhost:3000");
  const global = globalThis as { window?: unknown };
  const before = global.window;
  global.window = { location: { host: "cms.example.net" } };
  try {
    assert.equal(previewHost(""), "cms.example.net");
    assert.equal(previewHost(undefined), "cms.example.net");
    assert.equal(previewHost("keine-adresse"), "cms.example.net");
    assert.equal(previewHost("javascript:alert(1)"), "cms.example.net");
  } finally {
    global.window = before;
  }
  const inspector = readFileSync("src/components/admin/section-inspector.tsx", "utf8"),
    blog = readFileSync("src/components/admin/blog-manager.tsx", "utf8");
  for (const source of [inspector, blog])
    assert.doesNotMatch(source, /ihre-domain\.de/, "no placeholder host in the previews");
  assert.match(inspector, /<span>\s*\{host\}\s*\{page\.id === "home" \? "" : `\/\$\{page\.slug\}`\}\s*<\/span>/);
  assert.match(blog, /<span>\{`\$\{previewHost\(siteUrl\)\}\/\$\{blog\.slug\}\/\$\{selected\.slug\}`\}<\/span>/);
  const app = readFileSync("src/components/admin/admin-app.tsx", "utf8");
  assert.equal(app.match(/siteUrl=\{data\.settings\?\.siteUrl\}/g)?.length, 3, "page editor, template editor and blog");
});

test("the editor toolbar: the page picker gives way before the draft status", () => {
  const css = readFileSync("src/styles/cms-glass.css", "utf8");
  assert.match(
    css,
    /@media \(min-width: 761px\) \{[^}]*\*\/\n  \.cms-app--glass \.cms-editor--glass \.cms-editor-lead \{\s*min-width: auto;\s*flex-shrink: 1000;\s*\}/,
  );
  assert.doesNotMatch(css, /\[role="status"\] \{\s*max-width: 18ch;/, "no fixed status cap at tablet widths");
});
