import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Starter features are tested against the frozen neutral starter content, so the cases also hold in a website with its own.
import content from "./fixtures/starter-content.json";
import { websiteSchema } from "../src/lib/validation";
import {
  groupPageOverview,
  hasPageChanges,
  isPageHidden,
  matchesPageFilter,
  pageMatchesQuery,
  pageOverviewEntries,
  searchTerms,
  type PageOverviewEntry,
} from "../src/lib/page-overview";
import { SEARCH_SNIPPET_LIMITS, searchSnippetCheck } from "../src/lib/search-readiness.mjs";
import { canOpenWorkspace, workspaceHome } from "../src/lib/team/permissions";
import type { PageContent, WebsiteContent } from "../src/lib/types";

const seed = () => websiteSchema.parse(content) as WebsiteContent;
const goodSeo = {
  title: "Leistungen für Ihr Projekt | Musterstudio",
  description:
    "Beratung, Planung und Umsetzung aus einer Hand: so begleitet das Studio Ihr Vorhaben vom ersten Gespräch bis zur Übergabe.",
};
function page(id: string, slug: string, extra: Partial<PageContent> = {}): PageContent {
  const base = seed().pages[1];
  return {
    ...structuredClone(base),
    id,
    slug,
    title: id,
    locale: slug.startsWith("en") ? "en-GB" : "de-DE",
    seo: { ...goodSeo, title: goodSeo.title + " " + id, description: goodSeo.description + " " + id },
    ...extra,
  };
}
function entries(draft: WebsiteContent, published = draft, saved = draft) {
  return pageOverviewEntries({ content: draft, saved, published });
}
const byId = (list: PageOverviewEntry[], id: string) => list.find(entry => entry.page.id === id)!;

test("status comes from the saved draft and the published version", () => {
  const published = seed();
  const saved = structuredClone(published);
  saved.pages.find(page => page.id === "leistungen")!.sections[0].content.heading = "Neu formuliert";
  saved.pages.push(page("neu", "neu"));
  const browser = structuredClone(saved);
  browser.pages.find(page => page.id === "team")!.title = "Unser Team";
  // Key order does not matter: a page loaded from a different JSON order is still unchanged.
  const reordered = browser.pages.find(page => page.id === "kontakt")!;
  browser.pages[browser.pages.indexOf(reordered)] = Object.fromEntries(
    Object.entries(reordered).reverse(),
  ) as unknown as PageContent;
  const list = entries(browser, published, saved);
  assert.equal(byId(list, "home").publication, "published");
  assert.equal(byId(list, "kontakt").publication, "published");
  assert.equal(byId(list, "kontakt").unsaved, false);
  assert.equal(byId(list, "leistungen").publication, "changed");
  assert.equal(byId(list, "leistungen").unsaved, false);
  assert.equal(byId(list, "neu").publication, "new");
  assert.equal(byId(list, "team").publication, "changed");
  assert.equal(byId(list, "team").unsaved, true);
  assert.equal(byId(list, "neu").publicPath, undefined, "a never published page has no public address");
  assert.equal(byId(list, "leistungen").publicPath, "/leistungen");
  assert.deepEqual(
    list
      .filter(hasPageChanges)
      .map(entry => entry.page.id)
      .sort(),
    ["leistungen", "neu", "team"],
  );
  assert.deepEqual(
    list.filter(isPageHidden).map(entry => entry.page.id),
    ["neu"],
  );
});

test("shop pages are hidden while the shop is offline", () => {
  const draft = seed();
  draft.pages.push(
    page("shop", "shop", { translationKey: "shop" }),
    page("cart", "warenkorb", { translationKey: "cart" }),
  );
  const published = structuredClone(draft);
  draft.config.modules = {
    ...draft.config.modules,
    commerce: { enabled: false } as NonNullable<NonNullable<WebsiteContent["config"]["modules"]>["commerce"]>,
  };
  const list = entries(draft, published);
  assert.equal(byId(list, "shop").hidden, true);
  assert.equal(byId(list, "shop").publicPath, undefined);
  assert.equal(byId(list, "leistungen").hidden, false);
  assert.ok(matchesPageFilter(byId(list, "cart"), "hidden"));
  assert.ok(!matchesPageFilter(byId(list, "leistungen"), "hidden"));
});

test("search notes use the snippet lengths of the visual review", () => {
  const { title, description } = SEARCH_SNIPPET_LIMITS;
  assert.deepEqual(
    [title.min, title.maxWidth, description.min, description.ideal, description.max],
    [15, 580, 70, 120, 155],
  );
  assert.deepEqual(
    searchSnippetCheck({ slug: "a", seo: { title: "", description: "" } }).issues.map(
      issue => issue.field + ":" + issue.kind,
    ),
    ["title:missing", "description:missing"],
  );
  assert.deepEqual(
    searchSnippetCheck({ slug: "a", seo: { title: "Kurz", description: "x".repeat(200) } }).issues.map(
      issue => issue.kind + ":" + issue.length,
    ),
    ["short:4", "long:200"],
  );
  assert.deepEqual(
    searchSnippetCheck({ slug: "a", seo: { title: "W".repeat(40), description: "x".repeat(156) } }).issues.map(
      issue => issue.field + ":" + issue.kind,
    ),
    ["title:long", "description:long"],
    "titles by width (40 × W is too wide), descriptions above 155 characters",
  );
  assert.deepEqual(searchSnippetCheck({ slug: "a", seo: { title: "", description: "", noindex: true } }), {
    noindex: true,
    issues: [],
  });
  assert.deepEqual(searchSnippetCheck({ slug: "a", seo: goodSeo }).issues, []);
  const twin = {
    slug: "b",
    seo: { title: "  " + goodSeo.title.toUpperCase(), description: goodSeo.description + " Mit Termin." },
  };
  const hidden = { slug: "c", seo: { ...goodSeo, noindex: true } };
  assert.deepEqual(searchSnippetCheck({ slug: "a", seo: goodSeo }, [twin, hidden]).issues, [
    { field: "title", kind: "duplicate", other: "/b" },
  ]);
});

test("each card shows the most important search note and how many follow", () => {
  const draft = seed();
  draft.pages = [
    page("home", ""),
    page("leer", "leer", { seo: { title: "", description: "" } }),
    page("lang", "lang", { seo: { title: "x".repeat(80), description: goodSeo.description } }),
    page("privat", "privat", { seo: { title: "", description: "", noindex: true } }),
    page("gut", "gut"),
  ];
  const list = entries(draft);
  assert.deepEqual(byId(list, "leer").seo, { state: "issue", more: 1, field: "title", kind: "missing" });
  assert.deepEqual(byId(list, "lang").seo, {
    state: "issue",
    more: 0,
    field: "title",
    kind: "long",
    length: 80,
    width: 800,
  });
  assert.deepEqual(byId(list, "privat").seo, { state: "noindex" });
  assert.deepEqual(byId(list, "gut").seo, { state: "ok" });
});

test("navigation links count with anchors, queries and the language's own menu", () => {
  const draft = seed();
  draft.pages.push(page("services", "en/services", { translationKey: "leistungen" }), page("about", "en/about"));
  draft.pages.find(page => page.id === "leistungen")!.translationKey = "leistungen";
  draft.config.navigation = [
    { label: "Leistungen", href: "/leistungen#angebot" },
    { label: "Team", href: "/team/?ref=menu" },
    { label: "Extern", href: "https://example.com/kontakt" },
  ];
  draft.config.locales = {
    en: {
      ...(draft.config.locales?.en ?? {}),
      tagline: "",
      footerText: "",
      openingHours: [],
      navigation: [{ label: "Services", href: "/en/services" }],
    },
  };
  const list = entries(draft);
  assert.equal(byId(list, "leistungen").inNavigation, true);
  assert.equal(byId(list, "team").inNavigation, true);
  assert.equal(byId(list, "kontakt").inNavigation, false);
  assert.equal(byId(list, "services").inNavigation, true);
  assert.equal(byId(list, "about").inNavigation, false);
});

test("bilingual sites show the linked language version of each page", () => {
  const draft = seed();
  draft.pages.push(page("home-en", "en"), page("services", "en/services", { translationKey: "leistungen" }));
  draft.pages.find(page => page.id === "leistungen")!.translationKey = "leistungen";
  const list = entries(draft);
  assert.equal(byId(list, "home").path, "/de", "the German homepage moves to /de on bilingual sites");
  assert.equal(byId(list, "home").translation?.page?.id, "home-en");
  assert.equal(byId(list, "home-en").translation?.page?.id, "home");
  assert.equal(byId(list, "leistungen").translation?.page?.id, "services");
  assert.deepEqual(byId(list, "team").translation, { language: "en", page: undefined });
  assert.equal(entries(seed())[0].translation, undefined, "single-language sites show no language line");
});

test("pages are grouped: homepages, top-level pages, then areas with their subpages", () => {
  const draft = seed();
  draft.pages.push(
    page("beratung", "leistungen/beratung"),
    page("planung", "leistungen/planung"),
    page("archiv-2024", "archiv/2024"),
    page("home-en", "en"),
    page("services", "en/services"),
    page("consulting", "en/services/consulting"),
    page("imprint", "en/imprint"),
  );
  const { home, groups } = groupPageOverview(entries(draft));
  assert.deepEqual(
    home.map(entry => entry.page.id),
    ["home", "home-en"],
  );
  assert.deepEqual(
    groups.map(group => [
      group.id,
      group.parent?.page.id ?? group.segment ?? "",
      group.entries.map(entry => entry.page.id),
    ]),
    [
      ["de:", "", ["ueber-uns", "team", "projekte", "ablauf", "kontakt", "impressum", "datenschutz"]],
      ["de:leistungen", "leistungen", ["beratung", "planung"]],
      ["de:archiv", "archiv", ["archiv-2024"]],
      ["en:", "", ["imprint"]],
      ["en:services", "services", ["consulting"]],
    ],
  );
  assert.equal(groups[2].parent, undefined, "an area without its own page keeps its address segment");
});

test("search matches title and address, with or without umlauts", () => {
  const list = entries(seed());
  const find = (query: string) =>
    list.filter(entry => pageMatchesQuery(entry, searchTerms(query))).map(entry => entry.page.id);
  assert.deepEqual(find("über"), ["ueber-uns"]);
  assert.deepEqual(find("/ueber-uns"), ["ueber-uns"]);
  assert.deepEqual(find("UEBER uns"), ["ueber-uns"]);
  assert.deepEqual(find("daten"), ["datenschutz"]);
  assert.equal(find("").length, list.length);
  assert.deepEqual(find("gibt es nicht"), []);
});

test("editors start on the page overview; the shop team cannot open it", () => {
  assert.equal(workspaceHome("editor"), "pages");
  assert.equal(workspaceHome("owner"), "dashboard");
  assert.ok(canOpenWorkspace("editor", "pages") && canOpenWorkspace("editor", "editor"));
  assert.ok(!canOpenWorkspace("shop", "pages") && !canOpenWorkspace("shop", "editor"));
});

test("the navigation opens the overview while direct jumps keep opening the editor", () => {
  const app = readFileSync("src/components/admin/admin-app.tsx", "utf8");
  assert.match(app, /\{ id: "pages", label: "Seiten bearbeiten", icon: Pencil \}/);
  assert.doesNotMatch(app, /\{\s*id: "editor",\s*label:/, "the editor is not a navigation entry of its own");
  // Search results, the publication review and new pages open one page in the editor.
  assert.match(app, /id: "page:" \+ page\.id,[^{}]*run: \(\) => openPage\(page\.id\)/);
  assert.match(
    app,
    /onPreview=\{\(pageId, device\) => \{\s*setPublicationReview\(false\);\s*if \(pageId\) openPage\(pageId, \{ device \}\)/,
  );
  assert.match(app, /onShowAllPages=\{showAllPages\}/);
  assert.match(app, /window\.addEventListener\("popstate", onPopState\)/);
  const route = readFileSync("src/app/admin/page.tsx", "utf8");
  assert.match(route, /"pages",\s*"editor"/);
  assert.match(route, /initialPageId=\{initialPageId\}/);
  const dashboard = readFileSync("src/components/admin/dashboard-help.tsx", "utf8");
  assert.match(dashboard, /onNavigate\(dirty \? "editor" : "pages"\)/);
});

test("collapsed sidebar groups keep compact rows on tall windows", () => {
  const css = readFileSync("src/components/admin/workspace-navigation.module.css", "utf8");
  assert.match(css, /:global\(\.cms-sidebar\) nav\.navigation \{\s*align-content: start;\s*\}/);
});
