import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// Starter features are tested against the frozen neutral starter content, so the cases also hold in a website with its own.
import content from "./fixtures/starter-content.json";
import { websiteSchema } from "../src/lib/validation";
import { searchHints, searchResultAdvice } from "../src/lib/publish-hints";
import { blogPostPage } from "../src/lib/blog";
import { PublicationReview } from "../src/components/admin/publication-review";
import type { BlogPost, CmsState, WebsiteContent } from "../src/lib/types";
import { interpolateAdminMessage } from "../src/lib/admin-i18n/locale";

function site(): WebsiteContent {
  return websiteSchema.parse(content);
}

test("the publication review names changed pages whose search texts do not fit, without blocking", () => {
  assert.deepEqual(searchResultAdvice("Leistungen | Studio", "x".repeat(130)), []);
  assert.deepEqual(
    searchResultAdvice("Leistungen | Studio", "x".repeat(156)).map(item => item.values),
    [{ length: 156 }],
  );
  assert.match(searchResultAdvice("W".repeat(40), "x".repeat(130))[0].message, /zu breit/);
  assert.match(searchResultAdvice("Titel", "")[0].message, /Keine Beschreibung/);

  const published = site();
  const draft = structuredClone(published);
  const page = draft.pages.find(candidate => candidate.slug === "leistungen")!;
  page.seo.description = "Zu kurz.";
  draft.pages.find(candidate => candidate.slug === "kontakt")!.seo.noindex = true;
  draft.pages.find(candidate => candidate.slug === "kontakt")!.seo.description = "";
  const hints = searchHints(draft, published);
  assert.deepEqual(
    hints.map(hint => hint.pageId),
    [page.id],
  );
  assert.deepEqual(hints[0].items, [
    { message: "Beschreibung zu kurz ({length} Zeichen): Ideal sind 120–155 Zeichen.", values: { length: 8 } },
  ]);
  assert.deepEqual(searchHints(published, published), []);

  const state: CmsState = {
    draft,
    published,
    updatedAt: "2026-12-01T10:00:00.000Z",
    publishedAt: "2026-11-30T10:00:00.000Z",
    revision: 2,
    revisions: [],
  };
  const html = renderToStaticMarkup(
    createElement(PublicationReview, {
      state,
      busy: false,
      onClose: () => {},
      onConfirm: () => {},
      t: interpolateAdminMessage,
    }),
  );
  assert.match(html, /Hinweise für Suchergebnisse/);
  assert.match(html, /Seite „Leistungen“/);
  assert.match(html, /cms-button--primary[^>]*>Jetzt veröffentlichen/);
});

test("posts and the post overview follow the page title rule", () => {
  const website = site();
  website.config.name = "Atelier Beispiel";
  const post = (title: string, seoTitle = ""): BlogPost =>
    ({
      id: "p1",
      slug: "beitrag",
      title,
      excerpt: "Kurz.",
      author: "",
      date: "2026-12-01",
      status: "published",
      sections: [],
      seo: { title: seoTitle, description: "" },
    }) as unknown as BlogPost;
  assert.equal(blogPostPage(post("Neue Werkstatt"), website).seo.title, "Neue Werkstatt | Atelier Beispiel");
  const long = "Wie wir einen alten Dachstuhl Schritt für Schritt neu aufgebaut haben";
  assert.equal(blogPostPage(post(long), website).seo.title, long);
  assert.equal(blogPostPage(post(long, "Eigener Titel"), website).seo.title, "Eigener Titel");
  const editor = readFileSync("src/components/admin/blog-manager.tsx", "utf8");
  assert.match(
    editor,
    /titleHint\(\s*searchTitle\(selected\.seo\.title, selected\.title, content\.config\.name\),\s+selected\.seo\.title,\s+t,\s*\)/,
  );
  assert.match(editor, /titleSnippet\(searchTitle\(selected\.seo\.title, selected\.title, content\.config\.name\)\)/);
  assert.match(editor, /descriptionSnippet\(selected\.seo\.description \|\| selected\.excerpt\)/);
});
