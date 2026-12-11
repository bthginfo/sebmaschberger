import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file: string) => readFileSync(file, "utf8");

// On the blog index the feed carries the h1 of the page. Post titles were always h3, so the page skipped a level.
test("post titles follow the heading of the feed without skipping a level", () => {
  const feed = read("src/components/site/blog-feed.tsx");
  const styles = read("src/styles/blog-feed.css");
  assert.match(feed, /const ItemHeading = headingLevel === "h1" \? "h2" : "h3";/);
  assert.doesNotMatch(feed, /<h3[ >]/, "every title uses the level derived from the feed's own heading");
  assert.doesNotMatch(styles, /\sh3\s*[{,>]/, "styles address the title by its class, whichever level it has");
  assert.match(
    styles,
    /\.ws-blog-feed :is\(h2, h3\):where\(\.ws-blog-title\) \{/,
    "the class sits in :where(), so the rule keeps the weight it had as a plain h3 rule",
  );
});

// The link below the feed is filled with the feed's text colour. A ring in its own text colour vanished on the band.
test("the filled blog link keeps a visible focus ring", () => {
  assert.match(
    read("src/styles/blog-feed.css"),
    /\.ws-blog-feed \.ws-blog-all-link:focus-visible \{\s*outline-color: var\(--blog-fg\);/,
  );
});

// With the phone menu open, the page behind it used to scroll. A menu taller than the screen scrolls by itself.
test("an open phone menu holds the page and scrolls by itself", () => {
  const hook = read("src/components/site/smart-header.ts");
  const view = read("src/components/site/site-view.tsx");
  const styles = read("src/styles/site.css");
  assert.match(hook, /if \(!lockScroll \|\| !open \|\| disabled\) return;/, "never in the editor, only while open");
  assert.match(hook, /const previous = root\.style\.overflow;[\s\S]{0,900}root\.style\.overflow = previous;/);
  // A widened window shows the full navigation; the page scrolls again while the menu button is off screen.
  assert.match(hook, /toggle\.getClientRects\(\)\.length \? "hidden" : previous/);
  assert.match(hook, /addEventListener\("resize", apply\)[\s\S]{0,120}removeEventListener\("resize", apply\)/);
  assert.match(view, /useSmartHeader\(\{ open, disabled: editable, lockScroll: true \}\)/);
  assert.match(
    styles,
    /\.ws-mobile-menu \{[^}]*max-height: calc\(100dvh - var\(--ws-header-height, 78px\)\);\s*overflow-y: auto;\s*overscroll-behavior: contain;/,
  );
});

// "selb-ständig" in a phone headline: a word of up to twelve letters fits the line and stays whole.
test("phone headlines divide only words from thirteen letters", () => {
  const styles = read("src/styles/site.css");
  assert.match(
    styles,
    /@container ws-site \(max-width: 600px\) \{[\s\S]{0,700}\.ws-design-1 \.ws-section :is\(h1, h2, h3, h4\) \{\s*hyphenate-limit-chars: 13 5 5;\s*-webkit-hyphenate-limit-before: 5;\s*-webkit-hyphenate-limit-after: 5;/,
  );
});
