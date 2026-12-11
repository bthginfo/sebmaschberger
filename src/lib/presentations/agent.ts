import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  LAYOUT_NAMES,
  parseDeck,
  serializeDeck,
  serializeSlide,
  type DeckSlide,
} from "../presentation-studio/deck-format.mjs";
import { renderTemplateDirectory } from "../presentation-studio/catalogue.mjs";
import { getDraftConfig, getSettings } from "../db";
import { deckFacts, normalizeScript, withSlideIds } from "./merge";
import { validateDeck } from "./validate";
import { brandGuide, studioKit } from "./studio";

// The Presentation Studio for AI assistants: the compact catalogue, the brand guide in sections, the prompt of
// "Mit KI erstellen" and the slide operations of the MCP tools. Everything here reads the kit or works on scripts;
// storage and permissions stay in store.ts and the MCP transport.

const kitFile = (...parts: string[]) =>
  path.join(/* turbopackIgnore: true */ process.cwd(), "src", "lib", "presentation-studio", "kit", ...parts);

let layoutCache: { name: string; use: string }[] | null = null;
/** Layout names with the short description of the format guide (02-format-und-layouts.md). */
export function layoutCatalogue() {
  if (layoutCache) return layoutCache;
  const guide = readFileSync(kitFile("guide", "02-format-und-layouts.md"), "utf8");
  const use = new Map<string, string>();
  for (const match of guide.matchAll(/^### `([a-z]+)` – (.+)$/gm)) use.set(match[1], match[2].trim());
  for (const match of guide.matchAll(/^\| `([a-z]+)` \| ([^|]+) \|/gm))
    if (!use.has(match[1])) use.set(match[1], match[2].trim());
  const library = studioKit().library.flatMap(category => category.templates);
  layoutCache = LAYOUT_NAMES.map(name => ({
    name,
    use: use.get(name) ?? library.find(template => template.layout === name)?.title ?? "",
  }));
  return layoutCache;
}

let elementCache: { id: string; category: string; de: string; en: string }[] | null = null;
/** Free elements of the studio library (shapes, text blocks, building blocks), as named in the editor. */
export function elementCatalogue() {
  if (elementCache) return elementCache;
  const source = readFileSync(kitFile("engine", "18-elements.js"), "utf8");
  elementCache = [...source.matchAll(/\{ id: '([a-z0-9-]+)', cat: '([a-z]+)', de: '([^']+)', en: '([^']+)'/g)].map(
    match => ({ id: match[1], category: match[2], de: match[3], en: match[4] }),
  );
  return elementCache;
}

export type CatalogueKind = "layouts" | "templates" | "elements" | "icons";
/** Compact catalogue for agents: names and one line each; `id` of a template returns its script. */
export function catalogue(input: {
  kind: CatalogueKind;
  query?: string;
  category?: string;
  id?: string;
  limit?: number;
}) {
  const query = (input.query ?? "").toLowerCase().trim();
  const hit = (...texts: string[]) => !query || texts.some(text => text.toLowerCase().includes(query));
  const limit = Math.min(200, Math.max(1, input.limit ?? 80));
  if (input.kind === "layouts")
    return {
      layouts: layoutCatalogue()
        .filter(entry => hit(entry.name, entry.use))
        .slice(0, limit),
      note: "Felder je Layout: presentation_guide mit sections ['format'].",
    };
  if (input.kind === "elements")
    return {
      elements: elementCatalogue()
        .filter(entry => (!input.category || entry.category === input.category) && hit(entry.id, entry.de, entry.en))
        .slice(0, limit),
      note: "Elemente setzt man im Studio frei auf eine Folie (Feld layer). Für Skripte reichen Layouts und Vorlagen.",
    };
  if (input.kind === "icons") {
    const icons = studioKit().icons;
    const names = Object.keys(icons.paths)
      .filter(name => name !== "dot")
      .sort();
    return {
      icons: names.filter(name => hit(name)).slice(0, input.query ? limit : 200),
      aliases: Object.fromEntries(Object.entries(icons.aliases).filter(([alias, name]) => hit(alias, name))),
    };
  }
  const categories = studioKit().library;
  if (input.id) {
    for (const category of categories) {
      const template = category.templates.find(entry => entry.id === input.id);
      if (template) return { template: { ...template, category: category.category, theme: category.theme } };
    }
    return { template: null };
  }
  return {
    categories: categories.map(category => ({
      theme: category.theme,
      name: category.category,
      count: category.templates.length,
    })),
    templates: categories
      .filter(category => !input.category || category.theme === input.category)
      .flatMap(category =>
        category.templates.map(template => ({
          id: template.id,
          layout: template.layout,
          title: template.title,
          usage: template.usage,
          theme: category.theme,
        })),
      )
      .filter(entry => hit(entry.id, entry.title, entry.usage, entry.layout))
      .slice(0, limit),
    note: "Das Skript einer Vorlage: presentation_catalog mit kind 'templates' und id.",
  };
}

export type GuideSection = "overview" | "design" | "format" | "story" | "templates" | "custom";
const SECTION_INDEX: Record<GuideSection, number> = {
  overview: 0,
  design: 1,
  format: 2,
  story: 3,
  templates: 4,
  custom: 5,
};
/** The brand's AI guide in parts (Markdown). The full catalogue of 155 templates stays out: see catalogue(). */
export async function guideSections(sections: GuideSection[] = ["overview", "format"]) {
  // Parts start at their numbered heading („# 01 · Design-System“); a comment line in a code block („# Layout-Gruppen …“)
  // must not open a new part, or every section after it shifts by one.
  const parts = (await brandGuide()).split(/^(?=# \d\d · )/m);
  // Over MCP the script of a template comes from presentation_catalog, not from the Python helper of the offline file.
  const strip = (text: string) =>
    text
      .replace(/^## Python-Baustein[\s\S]*?(?=^## )/m, "")
      .replace(/^## Ausgabe – mit Code-Interpreter[\s\S]*?(?=^## )/m, "")
      .replace(
        /Ganzes Skript: `print\(archetyp\('id'\)\)`\.[^\n]*/,
        "Ganzes Skript einer Vorlage: `presentation_catalog` mit kind `templates` und `id`. Für jede Inhaltsfolie zuerst die passende Vorlage wählen, ihr Skript holen und alle Beispieldaten ersetzen.",
      );
  return [...new Set(sections)].map(section => ({ section, markdown: strip(parts[SECTION_INDEX[section]] ?? "") }));
}

/** Parts of the "Mit KI erstellen" prompt: brand, short format guide, layout and icon names. */
export async function aiPromptParts(lang: "de" | "en") {
  const config = await getDraftConfig();
  const kit = studioKit();
  return {
    brand: config.name || "Website",
    // The short guide plus one line per template, so an AI without file or MCP access knows all of them too.
    short: `${(lang === "en" ? kit.guide.shortEn : kit.guide.shortDe).trim()}\n\n${renderTemplateDirectory(kit.library, lang)}`,
    layouts: layoutCatalogue().map(entry => entry.name),
    icons: Object.keys(kit.icons.paths)
      .filter(name => name !== "dot")
      .sort(),
  };
}

/** Layouts for outline slides with a list but without a layout: all show title, text and icon of the items. */
const OUTLINE_LIST_LAYOUTS = ["cards", "bullets", "areas", "textcols"];

/** A deck script from an outline (title and slides with a few fields), for agents that prefer structure to syntax. */
export function scriptFromOutline(outline: {
  title: string;
  lang?: "de" | "en";
  subtitle?: string;
  slides: {
    layout?: string;
    eyebrow?: string;
    title: string;
    subtitle?: string;
    text?: string;
    items?: { title: string; text?: string; icon?: string }[];
    notes?: string;
  }[];
}) {
  // A slide with a list but no layout takes the least used list layout that differs from the slide before it,
  // so an outline without layouts does not become a row of identical card slides.
  const used = new Map<string, number>();
  let previous = "";
  const slides: DeckSlide[] = outline.slides.map(slide => {
    const chosen =
      slide.layout && LAYOUT_NAMES.includes(slide.layout)
        ? slide.layout
        : !slide.items?.length
          ? "statement"
          : OUTLINE_LIST_LAYOUTS.filter(name => name !== previous).sort(
              (a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0),
            )[0];
    used.set(chosen, (used.get(chosen) ?? 0) + 1);
    previous = chosen;
    const entry: DeckSlide = { layout: chosen };
    for (const key of ["eyebrow", "title", "subtitle", "text", "notes"] as const)
      if (slide[key]) entry[key] = slide[key];
    if (slide.items?.length)
      entry.items = slide.items.map(item => ({
        title: item.title,
        ...(item.text ? { text: item.text } : {}),
        ...(item.icon ? { icon: item.icon } : {}),
      }));
    return entry;
  });
  return serializeDeck({
    meta: {
      title: outline.title,
      ...(outline.subtitle ? { subtitle: outline.subtitle } : {}),
      lang: outline.lang ?? "de",
    },
    slides,
  });
}

/** Parses one slide written as script text ("layout: …" and its fields). */
function slideFrom(text: string): DeckSlide {
  const deck = parseDeck(`---\n---\n${String(text).replace(/^\s*-{3,}\s*$/gm, "")}`);
  if (deck.slides.length !== 1) throw new Error("Eine Folie beginnt mit „layout: …“ und enthält keine Trennlinie ---.");
  return deck.slides[0];
}

export type SlideOperations = {
  replace?: { id: string; script: string }[];
  insert?: { after?: string | null; script: string }[];
  remove?: string[];
  move?: { id: string; after: string | null }[];
};
/** Applies slide operations to a stored script. Unknown ids are errors; new slides get new ids. */
export function applySlideOperations(script: string, operations: SlideOperations): string {
  const deck = normalizeScript(script).deck;
  const find = (id: string) => {
    const index = deck.slides.findIndex(slide => slide.id === id);
    if (index < 0) throw new Error(`Folie „${id}“ gibt es nicht. Bitte die Präsentation neu lesen.`);
    return index;
  };
  for (const entry of operations.replace ?? []) {
    const index = find(entry.id);
    deck.slides[index] = { ...slideFrom(entry.script), id: entry.id };
  }
  for (const id of operations.remove ?? []) deck.slides.splice(find(id), 1);
  for (const entry of operations.insert ?? []) {
    const slide = slideFrom(entry.script);
    delete slide.id;
    const at = entry.after === null ? 0 : entry.after === undefined ? deck.slides.length : find(entry.after) + 1;
    deck.slides.splice(at, 0, slide);
  }
  for (const entry of operations.move ?? []) {
    const [slide] = deck.slides.splice(find(entry.id), 1);
    deck.slides.splice(entry.after === null ? 0 : find(entry.after) + 1, 0, slide);
  }
  withSlideIds(deck);
  return serializeDeck(deck);
}

/** What an agent gets back about a deck: facts, outline with ids and the checks. */
export function deckReport(script: string) {
  const facts = deckFacts(script);
  const checked = validateDeck(script, { tidy: false });
  return {
    title: facts.title,
    lang: facts.lang,
    slides: facts.slides,
    outline: facts.outline,
    issues: checked.issues.filter(issue => issue.severity !== "hint").slice(0, 40),
    hints: checked.issues.filter(issue => issue.severity === "hint").length,
  };
}

export async function presentationLinks(id: string) {
  const base = new URL((await getSettings()).siteUrl);
  return {
    edit: new URL(`/admin/presentations/${id}`, base).href,
    present: new URL(`/admin/presentations/${id}?present=1`, base).href,
    note: "Beide Adressen öffnen das CMS und brauchen eine Anmeldung. Teilen-Links für Gäste legt eine berechtigte Person im CMS an.",
  };
}

export const slideText = (slide: DeckSlide) => serializeSlide(slide);
