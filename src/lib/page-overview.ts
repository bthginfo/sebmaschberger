import { isCommerceDestination } from "./commerce/pages";
import { equal } from "./publication-changes";
import { searchSnippetCheck, type SnippetIssue } from "./search-readiness.mjs";
import { hasBilingualHomepage, languageForSlug, publishedPagePath, translationSlugs } from "./site-languages";
import type { NavItem, PageContent, SiteLanguage, WebsiteContent } from "./types";

/**
 * The page overview in front of the page editor. Everything here is derived from data the CMS already holds
 * (current browser draft, saved draft, published snapshot): no extra request, no stored per-page metadata.
 */

/** Live: draft and website match. Changed: live, the draft differs. New: only in the draft so far. */
export type PagePublication = "published" | "changed" | "new";
/** One short search-result note per page; the first issue in priority order wins. */
export type PageSeoHint = { state: "ok" } | { state: "noindex" } | ({ state: "issue"; more: number } & SnippetIssue);
export interface PageOverviewEntry {
  page: PageContent;
  /** Address as visitors see it, for example "/", "/de" on bilingual sites or "/leistungen". */
  path: string;
  language: SiteLanguage;
  home: boolean;
  publication: PagePublication;
  /** Not visible on the website although it exists, for example a shop page while the shop is offline. */
  hidden: boolean;
  /** Changed in this browser and not saved yet. */
  unsaved: boolean;
  sections: number;
  hiddenSections: number;
  inNavigation: boolean;
  /** The other language version on bilingual sites: linked page, or missing. */
  translation?: { language: SiteLanguage; page?: PageContent };
  seo: PageSeoHint;
  /** Where the published fassung can be opened, when visitors can reach it. */
  publicPath?: string;
}
export interface PageOverviewGroup {
  id: string;
  language: SiteLanguage;
  /** Area pages: the page at the area's own address, when it exists. */
  parent?: PageOverviewEntry;
  /** Address segment of an area without its own page. */
  segment?: string;
  entries: PageOverviewEntry[];
}
export type PageOverviewFilter = "all" | "changes" | "hidden";

const homeSlugs = new Set(["", "en"]);
const internalPath = (href: string) => {
  const path = href.trim().split(/[?#]/u, 1)[0];
  if (!path.startsWith("/") || path.startsWith("//")) return undefined;
  return path.length > 1 ? path.replace(/\/+$/u, "") : path;
};

function navigationLinks(content: WebsiteContent, language: SiteLanguage): readonly NavItem[] {
  return language === "en"
    ? (content.config.locales?.en?.navigation ?? content.config.navigation)
    : content.config.navigation;
}

export function isMultilingual(pages: readonly Pick<PageContent, "slug">[]) {
  const languages = new Set(pages.map(page => languageForSlug(page.slug)));
  return languages.has("de") && languages.has("en");
}

function counterpart(page: PageContent, pages: readonly PageContent[]): PageOverviewEntry["translation"] {
  const language: SiteLanguage = languageForSlug(page.slug) === "en" ? "de" : "en";
  // The two homepages belong together without a translation key (see languageSwitchSlugs).
  const slug = page.slug === "" ? "en" : page.slug === "en" ? "" : translationSlugs(page, pages)[language];
  return { language, page: slug === undefined ? undefined : pages.find(candidate => candidate.slug === slug) };
}

/** Status, navigation, language and search notes for every page of the current draft, in editor order. */
export function pageOverviewEntries(input: {
  content: WebsiteContent;
  saved: WebsiteContent;
  published: WebsiteContent;
}): PageOverviewEntry[] {
  const { content, saved, published } = input;
  const pages = content.pages;
  const live = new Map(published.pages.map(page => [page.id, page]));
  const stored = new Map(saved.pages.map(page => [page.id, page]));
  const bilingualHome = hasBilingualHomepage(pages);
  const livePaths = hasBilingualHomepage(published.pages);
  const multilingual = isMultilingual(pages);
  const shopOffline = content.config.modules?.commerce?.enabled === false;
  const navigation = { de: new Set<string>(), en: new Set<string>() };
  for (const language of ["de", "en"] as const) {
    for (const link of navigationLinks(content, language)) {
      const path = internalPath(link.href);
      if (path) navigation[language].add(path);
    }
  }
  return pages.map(page => {
    const language = languageForSlug(page.slug);
    const before = live.get(page.id);
    const publication: PagePublication = !before ? "new" : equal(before, page) ? "published" : "changed";
    const hidden = shopOffline && isCommerceDestination(page);
    const path = publishedPagePath(page.slug, bilingualHome);
    const addresses = new Set([path, "/" + page.slug]);
    const check = searchSnippetCheck(page, pages);
    const [first, ...rest] = check.issues;
    return {
      page,
      path,
      language,
      home: homeSlugs.has(page.slug),
      publication,
      hidden,
      unsaved: !equal(stored.get(page.id), page),
      sections: page.sections.length,
      hiddenSections: page.sections.filter(section => !section.visible).length,
      inNavigation: [...addresses].some(address => navigation[language].has(address)),
      translation: multilingual ? counterpart(page, pages) : undefined,
      seo: check.noindex
        ? { state: "noindex" }
        : first
          ? { state: "issue", more: rest.length, ...first }
          : { state: "ok" },
      publicPath: before && !hidden ? publishedPagePath(before.slug, livePaths) : undefined,
    };
  });
}

export function hasPageChanges(entry: PageOverviewEntry) {
  return entry.unsaved || entry.publication !== "published";
}
/** Pages visitors cannot open right now: hidden ones and pages that were never published. */
export function isPageHidden(entry: PageOverviewEntry) {
  return entry.hidden || entry.publication === "new";
}

export function matchesPageFilter(entry: PageOverviewEntry, filter: PageOverviewFilter) {
  return filter === "all" || (filter === "changes" ? hasPageChanges(entry) : isPageHidden(entry));
}

/** Address relative to the language root: "en/services/a" → "services/a". */
function localSlug(entry: PageOverviewEntry) {
  return entry.language === "en" && entry.page.slug.startsWith("en/") ? entry.page.slug.slice(3) : entry.page.slug;
}

/**
 * Homepages first, then per language the top-level pages and one group per area: a page whose address
 * has further pages below it (for example /leistungen and /leistungen/beratung) or a shared first segment.
 */
export function groupPageOverview(entries: readonly PageOverviewEntry[]): {
  home: PageOverviewEntry[];
  groups: PageOverviewGroup[];
} {
  const home = entries
    .filter(entry => entry.home)
    .sort((a, b) => (a.language === b.language ? 0 : a.language === "de" ? -1 : 1));
  const rest = entries.filter(entry => !entry.home);
  const groups: PageOverviewGroup[] = [];
  for (const language of ["de", "en"] as const) {
    const own = rest.filter(entry => entry.language === language);
    if (!own.length) continue;
    const prefixes = new Set(
      own
        .map(localSlug)
        .filter(slug => slug.includes("/"))
        .map(slug => slug.split("/")[0]),
    );
    const general: PageOverviewGroup = { id: language + ":", language, entries: [] };
    const areas = new Map<string, PageOverviewGroup>();
    for (const entry of own) {
      const segment = localSlug(entry).split("/")[0];
      if (!prefixes.has(segment)) {
        general.entries.push(entry);
        continue;
      }
      let area = areas.get(segment);
      if (!area) {
        area = { id: language + ":" + segment, language, segment, entries: [] };
        areas.set(segment, area);
      }
      if (localSlug(entry) === segment) area.parent = entry;
      else area.entries.push(entry);
    }
    if (general.entries.length) groups.push(general);
    groups.push(...areas.values());
  }
  return { home, groups };
}

/** Search by title and address. Both may be typed in either form ("über uns", "/ueber-uns"). */
export function pageMatchesQuery(entry: PageOverviewEntry, terms: readonly string[]) {
  if (!terms.length) return true;
  const text = normalizeSearch(entry.page.title + " " + entry.path + " " + entry.page.slug.replaceAll("-", " "));
  return terms.every(term => text.includes(term));
}

export function searchTerms(query: string) {
  return normalizeSearch(query).split(" ").filter(Boolean);
}

function normalizeSearch(value: string) {
  return value
    .toLocaleLowerCase("de")
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}
