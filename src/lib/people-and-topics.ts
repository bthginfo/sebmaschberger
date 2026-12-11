import type { ContentItem, PageContent, Section, SectionContent, SiteLanguage } from "./types";

/**
 * Two building blocks from the pattern catalogue (skills/website-starter/references/design-patterns.md):
 * the face row shows the people of the team page as overlapping portraits with a link to that page, and the topic
 * search filters the topics of its own section in the browser. Both are pure functions here, so the public page,
 * the CMS preview and the tests read the same result.
 */

/** Section types whose entries are people (name, role, portrait). */
export const PEOPLE_SECTION_TYPES: ReadonlySet<string> = new Set([
  "team",
  "portrait-mosaic",
  "portrait-rail",
  "people-index",
  "navy-people",
]);
/** The row shows at most this many portraits; the rest are counted. */
export const FACE_ROW_LIMIT = 7;

/** A person as the face row shows them: name, role and portrait only. */
export type FacePerson = Pick<ContentItem, "id" | "title" | "meta" | "image">;

/** The page the face row takes its people from: the internal page its link points to, otherwise its own page. */
export function faceRowSourceSlug(section: Pick<Section, "content">, currentSlug: string): string {
  const href = section.content.primaryHref?.trim() ?? "";
  if (!href.startsWith("/") || href.startsWith("//")) return currentSlug;
  const path = href.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
  return href.startsWith("/#") ? currentSlug : path;
}

/**
 * The people of a page: entries of its visible people sections that carry a name, in page order. A person who appears
 * in two sections of the page (same name, role and portrait) counts once.
 */
export function pagePeople(page: Pick<PageContent, "sections"> | undefined): FacePerson[] {
  const seen = new Set<string>();
  const people: FacePerson[] = [];
  for (const section of page?.sections ?? []) {
    if (!section.visible || !PEOPLE_SECTION_TYPES.has(section.type)) continue;
    for (const item of section.content.items ?? []) {
      const name = item.title.trim();
      const key = [name, item.meta?.trim() ?? "", item.image?.src ?? ""].join("\u0000");
      if (!name || seen.has(key)) continue;
      seen.add(key);
      people.push({ id: item.id, title: name, meta: item.meta, image: item.image });
    }
  }
  return people;
}

/** People for every face row of a page, keyed by section id. `pages` may hold only the pages the rows link to. */
export function faceRowPeople(
  page: Pick<PageContent, "slug" | "sections">,
  pages: readonly Pick<PageContent, "slug" | "sections">[],
): Record<string, FacePerson[]> {
  const result: Record<string, FacePerson[]> = {};
  for (const section of page.sections) {
    if (section.type !== "face-row") continue;
    const slug = faceRowSourceSlug(section, page.slug);
    result[section.id] = pagePeople(slug === page.slug ? page : pages.find(candidate => candidate.slug === slug));
  }
  return result;
}

/** Slugs of other pages the face rows of a page read from (the public page loads these from the published cache). */
export function faceRowSources(page: Pick<PageContent, "slug" | "sections">): string[] {
  return [
    ...new Set(
      page.sections
        .filter(section => section.type === "face-row" && section.visible)
        .map(section => faceRowSourceSlug(section, page.slug))
        .filter(slug => slug !== page.slug),
    ),
  ];
}

/** Initials for a person without a portrait. */
export function initials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toLocaleUpperCase("de");
}

/** The starter's own portrait placeholder (`public/media/placeholder-portrait.svg`), set for example profiles. */
export function isPlaceholderPortrait(src: string | undefined): boolean {
  return !!src && /(?:^|\/)media\/placeholder-portrait\.svg(?:$|[?#])/.test(src);
}

/** Lowercase, without accents and with ä/ae, ö/oe, ü/ue and ß/ss treated alike, so „Kündigung“ finds „kuendigung“. */
export function normalizeSearchText(value: string): string {
  return value
    .toLocaleLowerCase("de")
    .replace(/ä|ae/g, "a")
    .replace(/ö|oe/g, "o")
    .replace(/ü|ue/g, "u")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Every word of the query appears in the title, text, category, search terms or details of the topic. */
export function topicMatches(
  item: Pick<ContentItem, "title" | "text" | "meta" | "tags" | "details">,
  query: string,
): boolean {
  const words = normalizeSearchText(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = normalizeSearchText(
    [item.title, item.text, item.meta ?? "", ...(item.tags ?? []), ...(item.details ?? [])].join(" "),
  );
  return words.every(word => haystack.includes(word));
}

/** Categories of the topics (their category line), in order of first appearance. */
export function topicCategories(items: readonly Pick<ContentItem, "meta">[]): string[] {
  return [...new Set(items.map(item => item.meta?.trim() ?? "").filter(Boolean))];
}

/** Topics that match the query and the chosen category. */
export function filterTopics<T extends Pick<ContentItem, "title" | "text" | "meta" | "tags" | "details">>(
  items: readonly T[],
  query: string,
  category = "",
): T[] {
  return items.filter(item => (!category || item.meta?.trim() === category) && topicMatches(item, query));
}

/** Visible texts of the topic search; an empty field keeps the default, so existing sections read as before. */
export function topicSearchCopy(content: Pick<SectionContent, "search" | "items">, language: SiteLanguage = "de") {
  const own = content.search ?? {};
  const en = language === "en";
  const examples = (content.items ?? [])
    .map(item => item.tags?.[0] || item.title)
    .filter(Boolean)
    .slice(0, 2);
  const quoted = examples.map(term => (en ? `“${term}”` : `„${term}“`)).join(en ? " or " : " oder ");
  return {
    label: own.label || (en ? "Search topics" : "Thema suchen"),
    placeholder: own.placeholder || (quoted ? (en ? "For example " : "Zum Beispiel ") + quoted : ""),
    allLabel: own.allLabel || (en ? "All topics" : "Alle Themen"),
    emptyHeading: own.emptyHeading || (en ? "No matching topic yet." : "Kein passendes Thema gefunden."),
    emptyText:
      own.emptyText ||
      (en
        ? "Tell us in a few words what it is about. We will answer you directly."
        : "Schildern Sie uns Ihr Anliegen in wenigen Sätzen. Wir antworten Ihnen direkt."),
    resetLabel: own.resetLabel || (en ? "Clear search" : "Suche zurücksetzen"),
    results: (count: number) =>
      own.resultsLabel
        ? own.resultsLabel.replace("{n}", String(count))
        : en
          ? `${count} ${count === 1 ? "topic" : "topics"}`
          : `${count} ${count === 1 ? "passendes Thema" : "passende Themen"}`,
  };
}

/**
 * Visible texts of the contact details. The defaults are exactly the former fixed texts (also on English pages, which
 * showed them in German before), so existing pages do not change until a text is entered.
 */
export function contactDetailsCopy(content: Pick<SectionContent, "contactCopy">, language: SiteLanguage = "de") {
  const own = content.contactCopy ?? {};
  const en = language === "en";
  return {
    hoursHeading: own.hoursHeading || "Unsere Bürozeiten",
    routeLabel: own.routeLabel || "Anfahrt planen",
    faxLabel: own.faxLabel || "Fax",
    alternativeText:
      own.alternativeText || (en ? "Prefer to send a message?" : "Lieber erst eine Nachricht schreiben?"),
  };
}
