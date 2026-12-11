import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// On a phone the editor's save button shows its symbol only. admin.css hides symbols in the action buttons below
// 720 px (the older layout used short words); without the rule below the button was an empty grey square.
test("the phone editor's save button keeps its symbol", () => {
  const admin = readFileSync("src/styles/admin.css", "utf8");
  const glass = readFileSync("src/styles/cms-glass.css", "utf8");
  const editor = readFileSync("src/components/admin/page-editor.tsx", "utf8");
  assert.match(admin, /\.cms-editor-actions > \.cms-button > svg \{\s*display: none;/);
  assert.match(
    glass,
    /\.cms-editor-actions > \.cms-button\.cms-editor-save > svg \{\s*display: block;/,
    "more specific than the rule in admin.css, so the order of the stylesheets does not matter",
  );
  assert.match(glass, /\.cms-editor-save \.cms-editor-action-full \{\s*display: none;/);
  assert.match(editor, /className="cms-editor-save"[\s\S]{0,400}aria-label=\{adminText\("Entwurf speichern"\)\}/);
  assert.match(editor, /<Save size=\{16\} aria-hidden="true" \/>/);
});
