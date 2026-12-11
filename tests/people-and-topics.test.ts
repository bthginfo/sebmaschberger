import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import content from "../src/data/content.json";
import { createSection } from "../src/lib/section-library";
import { sectionSchema, websiteSchema } from "../src/lib/validation";
import { sectionCapabilities } from "../src/components/admin/section-capabilities";
import { TopicSearch } from "../src/components/site/topic-search";
import { FaceRow } from "../src/components/site/face-row";
import {
  contactDetailsCopy,
  faceRowPeople,
  faceRowSourceSlug,
  faceRowSources,
  filterTopics,
  initials,
  normalizeSearchText,
  pagePeople,
  topicCategories,
  topicMatches,
  topicSearchCopy,
} from "../src/lib/people-and-topics";
import type { PageContent, Section, WebsiteContent } from "../src/lib/types";

const site = (): WebsiteContent => websiteSchema.parse(content);
const person = (id: string, title: string, meta = "", src = "/media/" + id + ".webp") => ({
  id,
  title,
  text: "",
  meta,
  image: { src, alt: title, position: "50% 50%" as const },
});
const page = (slug: string, sections: Section[]): PageContent =>
  ({ id: "page-" + slug, slug, title: slug, sections }) as PageContent;

test("the topic search finds topics by title, text, category and synonyms, with umlauts written either way", () => {
  assert.equal(normalizeSearchText("Kündigung  Förderung, Straße"), "kundigung forderung strasse");
  assert.equal(normalizeSearchText("Kuendigung"), normalizeSearchText("Kündigung"));
  const topics = createSection("topic-search").content.items!;
  assert(topics.length >= 8, "about eight topics, as the pattern catalogue asks");
  assert(topics.every(item => item.meta && item.tags?.length && item.href?.startsWith("/kontakt?thema=")));
  assert.deepEqual(
    filterTopics(topics, "zuschuss").map(item => item.title),
    ["Förderung prüfen"],
  );
  assert.deepEqual(
    filterTopics(topics, "foerder").map(item => item.title),
    ["Förderung prüfen"],
  );
  assert.deepEqual(
    filterTopics(topics, "kosten varianten").map(item => item.title),
    ["Kosten vergleichen"],
  );
  assert.equal(filterTopics(topics, "").length, topics.length);
  assert.equal(filterTopics(topics, "gibt es nicht").length, 0);
  assert.deepEqual(topicCategories(topics), ["Planen", "Entscheiden", "Umsetzen"]);
  assert(filterTopics(topics, "", "Umsetzen").every(item => item.meta === "Umsetzen"));
  assert(topicMatches({ title: "Abläufe", text: "", tags: ["Prozesse"] }, "prozess"));
});

test("visible texts of the topic search and the contact details default to the former wording", () => {
  const copy = topicSearchCopy({
    items: [
      { id: "a", title: "Kosten", text: "", tags: ["Preis"] },
      { id: "b", title: "Team", text: "" },
    ],
  });
  assert.equal(copy.label, "Thema suchen");
  assert.equal(copy.placeholder, "Zum Beispiel „Preis“ oder „Team“");
  assert.equal(copy.results(1), "1 passendes Thema");
  assert.equal(copy.results(3), "3 passende Themen");
  assert.equal(topicSearchCopy({ search: { resultsLabel: "{n} Treffer", label: "Suche" } }).results(2), "2 Treffer");
  assert.equal(topicSearchCopy({ search: { label: "Suche" } }).label, "Suche");
  assert.deepEqual(contactDetailsCopy({}), {
    hoursHeading: "Unsere Bürozeiten",
    routeLabel: "Anfahrt planen",
    faxLabel: "Fax",
    alternativeText: "Lieber erst eine Nachricht schreiben?",
  });
  assert.equal(contactDetailsCopy({ contactCopy: { hoursHeading: "Sprechzeiten" } }).hoursHeading, "Sprechzeiten");
  assert.equal(contactDetailsCopy({}, "en").alternativeText, "Prefer to send a message?");
});

test("the face row takes the people of the page it links to, once each and in page order", () => {
  const row = { ...createSection("face-row"), id: "row" };
  assert.equal(row.content.primaryHref, "/team");
  assert.equal(faceRowSourceSlug(row, ""), "team");
  assert.equal(faceRowSourceSlug({ content: { heading: "", primaryHref: "/ueber-uns#team" } }, ""), "ueber-uns");
  assert.equal(
    faceRowSourceSlug({ content: { heading: "", primaryHref: "https://example.org/team" } }, "start"),
    "start",
  );
  assert.equal(faceRowSourceSlug({ content: { heading: "", primaryHref: "/#team" } }, "start"), "start");
  const team = page("team", [
    {
      ...createSection("team"),
      content: {
        heading: "Team",
        items: [
          person("a", "Alex Muster", "Beratung"),
          person("b", "Bo Beispiel", "Büro"),
          { ...person("c", " "), title: " " },
        ],
      },
    },
    {
      ...createSection("portrait-rail"),
      content: {
        heading: "Wiederholt",
        items: [
          person("a", "Alex Muster", "Beratung"),
          person("d", "Vorname Nachname", "Analyse", "/media/placeholder.svg"),
          person("e", "Vorname Nachname", "Büro", "/media/placeholder.svg"),
        ],
      },
    },
    {
      ...createSection("team"),
      visible: false,
      content: { heading: "Ausgeblendet", items: [person("f", "Verborgen")] },
    },
  ]);
  assert.deepEqual(
    pagePeople(team).map(entry => entry.id),
    ["a", "b", "d", "e"],
  );
  const home = page("", [row]);
  assert.deepEqual(faceRowSources(home), ["team"]);
  assert.deepEqual(
    faceRowPeople(home, [team]).row.map(entry => entry.title),
    ["Alex Muster", "Bo Beispiel", "Vorname Nachname", "Vorname Nachname"],
  );
  assert.deepEqual(faceRowPeople(home, []).row, []);
  assert.deepEqual(faceRowSources(page("", [{ ...row, visible: false }])), []);
  assert.equal(initials("Dr. Anna-Lena Berger"), "DB");
  assert.equal(initials("Mia"), "M");
});

test("topic search and face row are complete sections: schema, library, capabilities and both renderers", () => {
  for (const type of ["topic-search", "face-row"] as const) {
    const section = createSection(type);
    assert(sectionSchema.safeParse(section).success, type);
  }
  assert.equal(sectionCapabilities("topic-search").items, true);
  assert.equal(sectionCapabilities("topic-search").icons, true);
  assert.equal(sectionCapabilities("topic-search").topicSearch, true);
  assert.equal(sectionCapabilities("face-row").items, false, "the people are kept on the team page");
  assert.equal(sectionCapabilities("face-row").derivedPeople, true);
  assert(
    !sectionSchema.safeParse({
      ...createSection("topic-search"),
      content: { ...createSection("topic-search").content, search: { label: "x", unknown: "y" } },
    }).success,
  );

  const search = createSection("topic-search");
  const topics = search.content.items!;
  const markup = renderToStaticMarkup(
    createElement(TopicSearch, {
      content: search.content,
      items: topics,
      language: "de",
      editable: false,
      emptyAction: null,
      topic: item => createElement("a", { className: "ws-topic-card", href: item.href }, item.title),
    }),
  );
  // Rendered with every topic visible: the list is complete without JavaScript and nothing is filtered on the server.
  assert.equal((markup.match(/class="ws-topic-card"/g) ?? []).length, topics.length);
  assert.doesNotMatch(markup, /<li[^>]* hidden/);
  assert.match(markup, /type="search"/);
  assert.match(markup, /aria-pressed="true"[^>]*>Alle Themen/);
  assert.match(markup, /href="\/kontakt\?thema=Kosten%20vergleichen"/);
  assert.match(markup, /8 passende Themen/);

  const people = [
    person("a", "Alex Muster", "Beratung"),
    { id: "b", title: "Bo Beispiel", text: "" },
    ...Array.from({ length: 7 }, (_, index) => person("p" + index, "Person " + index)),
  ];
  const faces = renderToStaticMarkup(
    createElement(FaceRow, {
      people,
      href: "/team",
      label: "Team kennenlernen",
      intro: null,
      language: "de",
      editable: false,
    }),
  );
  assert.match(faces, /href="\/team"/);
  assert.equal((faces.match(/class="ws-face"/g) ?? []).length, 6, "seven portraits at most, one of them as initials");
  assert.match(faces, /ws-face-initials">BB</);
  assert.match(faces, /ws-face-more">\+2</);
  assert.match(faces, /Alex Muster, Bo Beispiel/);
  // The starter's portrait placeholder would crop to an empty circle: the row shows a figure in its place.
  const placeholders = renderToStaticMarkup(
    createElement(FaceRow, {
      people: [person("x", "Vorname Nachname", "Büro", "/media/placeholder-portrait.svg")],
      href: "/team",
      label: "Team",
      intro: null,
      language: "de",
      editable: false,
    }),
  );
  assert.doesNotMatch(placeholders, /<img/);
  assert.match(placeholders, /ws-face-initials"><svg/);
  // Every design renders both through the shared renderer (the designs fall back to it for types they do not own).
  const renderer = readFileSync("src/components/site/site-view.tsx", "utf8");
  assert.match(renderer, /case "topic-search":[\s\S]*<TopicSearch\s/);
  assert.match(renderer, /case "face-row":[\s\S]*<FaceRow\s/);
});

test("contact details keep their former labels until a text is entered in the CMS", () => {
  // Every design reads the labels through contactDetailsCopy; no contact section keeps a fixed label.
  for (const file of [
    "src/components/site/site-view.tsx",
    "src/components/site/variants/editorial.tsx",
    "src/components/site/variants/immersive.tsx",
    "src/components/site/variants/noir.tsx",
  ]) {
    const source = readFileSync(file, "utf8");
    assert(!/>\s*Anfahrt planen\s*<|<h3>\s*Unsere Bürozeiten\s*<\/h3>|-fax">\s*Fax \{site\.fax\}/.test(source), file);
    assert(/contactDetailsCopy\(|contactText\(/.test(source), file);
  }
  const sections = site().pages.flatMap(entry => entry.sections);
  assert(
    sections.filter(section => section.type === "contact").every(section => section.content.contactCopy === undefined),
    "the seed keeps the defaults",
  );
});

test("public pages read the people of a face row from the published page cache", () => {
  const source = readFileSync("src/components/site/published-page.tsx", "utf8");
  assert.match(source, /faceRowSources\(page\)/);
  assert.match(source, /publicPageSnapshot\(source\)/);
  // The CMS preview and the design studio pass the draft pages, so the preview matches the website.
  for (const file of ["src/components/admin/page-editor.tsx", "src/components/admin/design-studio.tsx"])
    assert.match(readFileSync(file, "utf8"), /people=\{faceRowPeople\(/, file);
});
