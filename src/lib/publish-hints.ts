import type { AdminMessage } from "./admin-i18n/locale";
import type { WebsiteContent } from "./types";
import { equal } from "./publication-changes";
import { SEARCH_SNIPPET_LIMITS, descriptionAdvice, searchTitle, textWidth, titleFits } from "./search-readiness.mjs";

/** Search-result advice for one page or post this publication adds or changes. It never blocks the publication. */
export interface SearchHint {
  pageId: string;
  page: string;
  items: AdminMessage[];
  post?: boolean;
}

/** The same rule as the SEO fields, the page overview and `npm run review:visual` (src/lib/search-readiness.mjs). */
export function searchResultAdvice(title: string, description: string): AdminMessage[] {
  const items: AdminMessage[] = [];
  if (title.trim() && !titleFits(title))
    items.push({
      message: "Titel in Suchergebnissen zu breit ({width} von {max} Pixeln): Google kürzt ihn.",
      values: { width: Math.round(textWidth(title.trim())), max: SEARCH_SNIPPET_LIMITS.title.maxWidth },
    });
  const length = description.trim().length;
  switch (descriptionAdvice(description)) {
    case "empty":
      items.push({ message: "Keine Beschreibung für Suchergebnisse: Ideal sind 120–155 Zeichen." });
      break;
    case "short":
      items.push({
        message: "Beschreibung zu kurz ({length} Zeichen): Ideal sind 120–155 Zeichen.",
        values: { length },
      });
      break;
    case "long":
      items.push({
        message: "Beschreibung zu lang ({length} Zeichen): Google zeigt etwa 155 Zeichen.",
        values: { length },
      });
      break;
  }
  return items;
}

/**
 * Advice on the search-result title and description of the pages and published posts that this publication adds or
 * changes. Pages excluded from search engines (noindex) are left out; unchanged pages are listed in the page overview.
 */
export function searchHints(draft: WebsiteContent, published: WebsiteContent): SearchHint[] {
  const hints: SearchHint[] = [];
  const name = draft.config.name;
  const pagesBefore = new Map(published.pages.map(page => [page.id, page]));
  for (const page of draft.pages) {
    if (page.seo.noindex || equal(pagesBefore.get(page.id), page)) continue;
    const items = searchResultAdvice(searchTitle(page.seo.title, page.title, name), page.seo.description);
    if (items.length) hints.push({ pageId: page.id, page: page.title, items });
  }
  if (!draft.config.blog?.enabled) return hints;
  const postsBefore = new Map((published.posts ?? []).map(post => [post.id, post]));
  for (const post of draft.posts ?? []) {
    if (post.status !== "published" || post.seo.noindex || equal(postsBefore.get(post.id), post)) continue;
    const items = searchResultAdvice(
      searchTitle(post.seo.title, post.title, name),
      post.seo.description || post.excerpt,
    );
    if (items.length) hints.push({ pageId: post.id, page: post.title || "Beitrag ohne Titel", items, post: true });
  }
  return hints;
}
