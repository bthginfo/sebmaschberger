import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StructuredData, openingHoursSpecification, webPageType } from "../src/components/structured-data";
import {
  SEARCH_SNIPPET_LIMITS,
  descriptionAdvice,
  descriptionSnippet,
  searchTitle,
  textWidth,
  titleAdvice,
  titleFits,
  titleSnippet,
} from "../src/lib/search-readiness.mjs";
// Starter features are tested against the frozen neutral starter content, so the cases also hold in a website with its own.
import source from "./fixtures/starter-content.json";
import type { BlogPost, PageContent, Section, WebsiteContent } from "../src/lib/types";

// Search standard (1.53): titles measured by width, descriptions of 120–155 characters, structured data per page type,
// robots, sitemap and llms.txt rules. Neutral: no data of a particular website.
const read = (file: string) => readFileSync(file, "utf8");
const base = "https://example.org";

test("titles are measured by their width in the results", () => {
  assert.equal(SEARCH_SNIPPET_LIMITS.title.maxWidth, 580);
  assert.ok(textWidth("iiiiiiiiii") * 3 < textWidth("mmmmmmmmmm"), "narrow and wide letters differ");
  assert.equal(textWidth("Bera­tung"), textWidth("Beratung"), "soft hyphens take no space");
  assert.equal(textWidth("Öl"), textWidth("Ol"), "umlauts are as wide as their base letter");
  assert.ok(titleFits("Leistungen für Ihr Projekt in Musterstadt | Musterstudio"));
  assert.ok(!titleFits("WEG-VERWALTUNG UND MIETVERWALTUNG IN MUSTERSTADT UND UMGEBUNG"));
  assert.deepEqual(["", "Kurz", "Leistungen | Musterstudio", "x".repeat(90)].map(titleAdvice), [
    "empty",
    "short",
    "good",
    "long",
  ]);
  const cut = titleSnippet("Beratung, Planung und Umsetzung für Ihr Projekt in Musterstadt und der ganzen Region");
  assert.ok(cut.endsWith(" …") && textWidth(cut) <= 580, cut);
});

test("the page name gets the website name only while the result still appears in full", () => {
  assert.equal(searchTitle("", "Kontakt", "Musterstudio"), "Kontakt | Musterstudio");
  assert.equal(
    searchTitle("Eigener Titel", "Kontakt", "Musterstudio"),
    "Eigener Titel",
    "an own SEO title stays as written",
  );
  const long = "Beratung, Planung und Umsetzung für Bauvorhaben in Musterstadt";
  assert.equal(searchTitle("", long, "Musterstudio Architektur und Innenarchitektur"), long, "no room for the name");
  assert.match(
    read("src/lib/metadata.ts"),
    /const title = searchTitle\(page\.seo\.title, page\.title, content\.config\.name\);/,
    "the website uses the same rule",
  );
});

test("descriptions: ideal 120–155 characters, phones show about the first 120", () => {
  assert.deepEqual(
    [0, 40, 100, 140, 156].map(length => descriptionAdvice("x".repeat(length))),
    ["empty", "short", "ok", "ideal", "long"],
  );
  const text = "Wort ".repeat(40);
  assert.ok(descriptionSnippet(text).length <= 157 && descriptionSnippet(text).endsWith(" …"));
  assert.equal(descriptionSnippet("Kurzer Text."), "Kurzer Text.");
});

test("the editor fields and the visual review follow the same rule", () => {
  const inspector = read("src/components/admin/section-inspector.tsx");
  assert.match(inspector, /titleAdvice\(resultTitle\)/);
  assert.match(inspector, /descriptionAdvice\(description\)/);
  assert.match(inspector, /titleSnippet\(resultTitle\)/);
  const review = read("scripts/visual-review.mjs");
  assert.match(review, /!titleFits\(v\.findings\.meta\.title\)/);
  assert.match(review, /SEARCH_SNIPPET_LIMITS\.description\.max/);
  assert.match(review, /Überschriftenebene übersprungen/);
  assert.match(review, /Strukturierte Daten fehlen oder sind ungültig/);
});

type Node = Record<string, unknown> & { "@type": string };
function graph(page: PageContent, content: WebsiteContent, post?: BlogPost): Node[] {
  const html = renderToStaticMarkup(
    createElement(StructuredData, { page, site: content.config, base, post, pages: content.pages }),
  );
  return JSON.parse(
    html
      .replace(/^<script[^>]*>/, "")
      .replace(/<\/script>$/, "")
      .replaceAll("\\u003c", "<"),
  )["@graph"];
}
const ofType = (nodes: Node[], type: string) => nodes.filter(node => node["@type"] === type);

test("structured data: organisation, website, page type, breadcrumbs along the address, FAQ and posts", () => {
  const content = structuredClone(source) as WebsiteContent;
  const home = content.pages.find(page => page.slug === "")!;
  const nodes = graph(home, content);
  assert.equal(nodes[0]["@type"], "Organization", "no readable opening hours: Organization");
  assert.ok(ofType(nodes, "WebSite").length && ofType(nodes, "WebPage").length);
  assert.equal(
    nodes.find(node => node["@type"] === "BreadcrumbList"),
    undefined,
    "no breadcrumbs on the start page",
  );

  content.config.openingHours = [
    { day: "Montag – Freitag", hours: "09:00–12:00 und 14:00–18:00 Uhr" },
    { day: "Samstag", hours: "nach Vereinbarung" },
  ];
  const local = graph(home, content)[0];
  assert.equal(local["@type"], "LocalBusiness", "address and opening hours: LocalBusiness");
  assert.deepEqual(local.openingHoursSpecification, openingHoursSpecification(content.config.openingHours));
  assert.equal(
    (local.openingHoursSpecification as unknown[]).length,
    2,
    "two time spans, the unreadable row is left out",
  );
  assert.deepEqual(openingHoursSpecification([{ day: "Monday", hours: "9:00 to 17:00" }]), [
    { "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/Monday", opens: "09:00", closes: "17:00" },
  ]);

  const design = home.sections[0].design;
  const parent: PageContent = { ...home, id: "leistungen", slug: "leistungen", title: "Leistungen", sections: [] };
  const faq: Section = {
    id: "faq",
    type: "faq",
    name: "FAQ",
    visible: true,
    design,
    content: { heading: "Fragen", items: [{ id: "q", title: "Wie lange dauert es?", text: "Etwa zwei Wochen." }] },
  };
  const child: PageContent = {
    ...home,
    id: "beratung",
    slug: "leistungen/beratung",
    title: "Beratung",
    sections: [faq],
  };
  content.pages = [home, parent, child];
  const nested = graph(child, content);
  const crumbs = (
    nested.find(node => node["@type"] === "BreadcrumbList")!.itemListElement as { name: string; item: string }[]
  ).map(entry => [entry.name, entry.item]);
  assert.deepEqual(crumbs, [
    ["Startseite", `${base}/`],
    ["Leistungen", `${base}/leistungen`],
    ["Beratung", `${base}/leistungen/beratung`],
  ]);
  assert.deepEqual(
    (ofType(nested, "FAQPage")[0].mainEntity as { name: string }[]).map(entry => entry.name),
    ["Wie lange dauert es?"],
  );

  assert.equal(webPageType({ id: "kontakt", slug: "kontakt", sections: [] }), "ContactPage");
  assert.equal(webPageType({ id: "about", slug: "en/about", sections: [] }), "AboutPage");
  assert.equal(webPageType({ id: "blog-index", slug: "blog", sections: [] }), "CollectionPage");
  assert.equal(webPageType({ id: "x", slug: "leistungen", sections: [] }), "WebPage");

  const post: BlogPost = {
    id: "p",
    slug: "erster",
    title: "Erster Beitrag",
    excerpt: "Worum es geht.",
    author: "Alex Beispiel",
    date: "2026-11-01",
    updatedAt: "2026-11-02T10:00:00.000Z",
    status: "published",
    sections: [],
    seo: { title: "", description: "" },
  };
  const article = ofType(
    graph({ ...home, id: "post-p", slug: "blog/erster", title: post.title }, content, post),
    "BlogPosting",
  )[0];
  assert.deepEqual(article.author, { "@type": "Person", name: "Alex Beispiel" });
  assert.equal(article.dateModified, post.updatedAt);
});

test("robots, sitemap and llms.txt: open for search and AI crawlers, only indexable pages listed", () => {
  const robots = read("src/app/robots.ts");
  for (const bot of ["OAI-SearchBot", "GPTBot", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended"])
    assert.ok(robots.includes(`"${bot}"`), bot);
  assert.match(robots, /const closed = \["\/admin", "\/api\/"\]/);
  assert.match(
    robots,
    /NEXT_PUBLIC_DESIGN_REVIEW !== "false"\)\s*return \{ rules: \[\{ userAgent: "\*", disallow: "\/" \}\]/,
    "nothing is crawled during the design review",
  );
  const sitemap = read("src/app/sitemap.ts");
  assert.match(
    sitemap,
    /if \(process\.env\.NEXT_PUBLIC_DESIGN_REVIEW !== "false"\) return \[\];/,
    "the sitemap stays empty while every page is noindex",
  );
  assert.match(sitemap, /filter\(page => !page\.seo\.noindex\)/);
  const llms = read("src/app/llms.txt/route.ts");
  assert.match(llms, /filter\(page => !page\.seo\.noindex\)/);
  for (const part of [
    "`> ${config.tagline}`",
    'label("Kontakt", "Contact")',
    'label("Öffnungszeiten", "Opening hours")',
    'label("Beiträge", "Posts")',
    '"## Optional"',
  ])
    assert.ok(llms.includes(part), part);
});
