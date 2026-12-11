import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

test("dark appearance: blog, dashboard, settings and notifications use the CMS tokens", () => {
  const glass = css("styles/cms-glass.css");
  for (const rule of [
    /\.cms-app--glass :is\(\.cms-blog-feature-status, \.cms-blog-feature-status--enabled\) \{\s+background: var\(--cms-surface\)/,
    /\.cms-app--glass \.cms-blog-manager > \.cms-empty \{\s+background: var\(--cms-surface\)/,
    /\.cms-app--glass \.cms-dashboard \[class\*="allDone"\] \{\s+color: var\(--cms-success\);\s+\}/,
    /\.cms-dashboard-inbox-empty p\) \{\s+color: var\(--cms-muted\);\s+\}/,
    /\.cms-app--glass\s+:is\(\.cms-image-preview, \.cms-media-thumb, \.cms-asset-preview, \.cms-link-page-image, \.cms-blog-post-thumb\) \{\s+background: var\(--cms-fill-2\);\s+\}/,
    /\.cms-app--glass \.cms-toast \.cms-icon-button \{\s+color: var\(--cms-ink-2\);\s+\}/,
    /\.cms-app--glass \.cms-toast > span:first-of-type \{\s+flex: 1 1 auto;\s+\}/,
    /\.cms-app--glass \.cms-inquiry-toolbar \.cms-select-wrap \{\s+width: auto;\s+min-width: 160px;\s+\}/,
    /\.cms-login-panel > button\.cms-text-link \{\s+background: none;\s+border: 0;/,
    /\.cms-app--glass \.cms-settings-search input \{\s+align-self: stretch;\s+\}/,
    /\.cms-app--glass \.cms-settings-section-header p \{\s+color: var\(--cms-muted\);\s+\}/,
  ])
    assert.match(glass, rule);
  assert.match(
    glass,
    /@media \(max-width: 360px\) \{\s+\.cms-app--glass \.cms-mobile-dock \{\s+inset: auto 8px/,
    "tab bar labels stay whole at 320 px",
  );
  assert.match(
    css("components/admin/page-overview.module.css"),
    /\.filters > button\[aria-pressed="true"\] \.count \{\s+color: var\(--cms-ink-2, #3a3b40\);\s+\}/,
  );
  assert.match(
    css("styles/admin.css"),
    /\.cms-seo-preview span \{\s+font-size: 12px;\s+color: #56704b;/,
    "search preview address at 5.2:1",
  );
});
