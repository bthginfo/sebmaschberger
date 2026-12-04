import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

test("dark appearance: blog, dashboard, settings and notifications use the CMS tokens", () => {
  const glass = css("styles/cms-glass.css");
  for (const rule of [
    /\.cms-app--glass :is\(\.cms-blog-feature-status, \.cms-blog-feature-status--enabled\) \{ background: var\(--cms-surface\)/,
    /\.cms-app--glass \.cms-blog-manager > \.cms-empty \{ background: var\(--cms-surface\)/,
    /\.cms-app--glass \.cms-dashboard \[class\*="allDone"\] \{ color: var\(--cms-success\); \}/,
    /\.cms-dashboard-inbox-empty p\) \{ color: var\(--cms-muted\); \}/,
    /\.cms-app--glass :is\(\.cms-image-preview, \.cms-media-thumb, \.cms-asset-preview, \.cms-link-page-image, \.cms-blog-post-thumb\) \{ background: var\(--cms-fill-2\); \}/,
    /\.cms-app--glass \.cms-toast \.cms-icon-button \{ color: var\(--cms-ink-2\); \}/,
    /\.cms-app--glass \.cms-toast > span:first-of-type \{ flex: 1 1 auto; \}/,
    /\.cms-app--glass \.cms-inquiry-toolbar \.cms-select-wrap \{ width: auto; min-width: 160px; \}/,
    /\.cms-login-panel > button\.cms-text-link \{ background: none; border: 0;/,
    /\.cms-app--glass \.cms-settings-search input \{ align-self: stretch; \}/,
    /\.cms-app--glass \.cms-settings-section-header p \{ color: var\(--cms-muted\); \}/,
  ]) assert.match(glass, rule);
  assert.match(glass, /@media \(max-width: 360px\) \{\n  \.cms-app--glass \.cms-mobile-dock \{ inset: auto 8px/, "tab bar labels stay whole at 320 px");
  assert.match(css("components/admin/page-overview.module.css"), /\.filters > button\[aria-pressed="true"\] \.count \{ color: var\(--cms-ink-2, #3a3b40\); \}/);
  assert.match(css("styles/admin.css"), /\.cms-seo-preview span \{ font-size: 12px; color: #56704b;/, "search preview address at 5.2:1");
});
