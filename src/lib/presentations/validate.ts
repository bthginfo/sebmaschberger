import {
  LAYOUT_NAMES,
  extractScript,
  parseDeck,
  tidyScript,
  type DeckIssue,
} from "../presentation-studio/deck-format.mjs";
import { MAX_SCRIPT_BYTES, MAX_SLIDES } from "./model";

// Checks of a deck script before it is stored: the same rules as pruefen() in the AI guide (kit/guide/00-ki-anleitung.md),
// on top of the DOM-free parser. Errors stop a save from an AI or an import; warnings and hints are shown to the person
// or returned to the agent so it can fix its output.

export type DeckCheck = { severity: "error" | "warning" | "hint"; slide: number; code: string; message: string };
export type DeckValidation = {
  ok: boolean;
  script: string;
  tidied: boolean;
  title: string;
  slides: number;
  languages: string[];
  issues: DeckCheck[];
};

const LAYOUTS = new Set(LAYOUT_NAMES);

/** Layout groups by the shape of the content, the same as GRUPPEN in the AI guide (kit/guide/00-ki-anleitung.md). */
export const LAYOUT_GROUPS: Record<string, readonly string[]> = {
  "Gründe, Prinzipien, Angebote": ["bullets", "cards", "areas", "textcols", "icongrid", "summary"],
  "System und Aufbau": ["orbit", "hub", "tree", "pyramid", "venn", "kit"],
  Zahlen: ["stats", "versus", "rings", "kpi", "progress"],
  Diagramme: ["columns", "chart", "line", "donut", "waterfall", "funnel"],
  Ablauf: ["process", "phases", "pipeline", "cycle", "stairs", "sequence"],
  "Zeit und Plan": ["timeline", "roadmap", "journey", "checklist"],
  Vergleich: ["compare", "table", "options", "matrix", "swot"],
  Atempause: ["statement", "bigtext", "quote", "fullbleed"],
  Text: ["prose", "text", "qa", "letter", "code"],
  Menschen: ["people", "persona", "insight"],
  "Bilder und Produkt": ["media", "device", "mockup"],
};
/** Opening, structure and own scenes: they do not count for variety. */
export const STRUCTURE_LAYOUTS: readonly string[] = ["title", "agenda", "chapter", "closing", "custom"];
const GROUP_OF = new Map(Object.values(LAYOUT_GROUPS).flatMap(group => group.map(layout => [layout, group] as const)));
const quoted = (names: readonly string[]) => names.map(name => `„${name}“`).join(", ");
const others = (layout: string) => (GROUP_OF.get(layout) ?? []).filter(name => name !== layout);

/**
 * Variety of layouts (rule 8 of the AI guide): never the same layout twice in a row, no layout more than twice
 * (above 16 slides: slides ÷ 8), at least three in five content slides with a different layout.
 */
export function layoutVariety(layouts: string[]): DeckCheck[] {
  const checks: DeckCheck[] = [];
  const pairs = layouts.flatMap((layout, index) =>
    index > 0 && layout === layouts[index - 1] && layout !== "custom" ? [index] : [],
  );
  for (const index of pairs.slice(0, 3)) {
    const alternatives = others(layouts[index]);
    checks.push({
      severity: "warning",
      slide: index + 1,
      code: "layout-twice",
      message: `Folie ${index} und ${index + 1}: zweimal „${layouts[index]}“ hintereinander – eine davon anders${alternatives.length ? `, z. B. ${quoted(alternatives.slice(0, 3))}` : ""}.`,
    });
  }
  if (pairs.length > 3)
    checks.push({
      severity: "warning",
      slide: 0,
      code: "layout-twice",
      message: `${pairs.length - 3} weitere Stellen mit demselben Layout direkt hintereinander.`,
    });
  const content = layouts.filter(layout => GROUP_OF.has(layout));
  const limit = Math.max(2, Math.ceil(layouts.length / 8));
  const counts = new Map<string, number>();
  for (const layout of content) counts.set(layout, (counts.get(layout) ?? 0) + 1);
  for (const [layout, count] of counts) {
    if (count > limit)
      checks.push({
        severity: "warning",
        slide: 0,
        code: "layout-overused",
        message: `„${layout}“ ${count}-mal (höchstens ${limit} bei ${layouts.length} Folien) – für dieselbe Form gibt es auch ${quoted(others(layout))}.`,
      });
  }
  const needed = Math.ceil((content.length * 3) / 5);
  if (content.length >= 5 && counts.size < needed) {
    checks.push({
      severity: "warning",
      slide: 0,
      code: "layout-variety",
      message: `Nur ${counts.size} verschiedene Layouts auf ${content.length} Inhaltsfolien (mindestens ${needed}). Das Layout nach der Form des Inhalts wählen: Zahlen „stats“, „versus“, „kpi“, „rings“; Diagramme „columns“, „line“, „donut“, „waterfall“; Ablauf „process“, „phases“, „pipeline“, „cycle“; Zeit „timeline“, „roadmap“, „journey“; Vergleich „compare“, „table“, „options“, „matrix“; System „orbit“, „hub“, „tree“, „pyramid“.`,
    });
  }
  return checks;
}
const TEXT_FIELDS = ["eyebrow", "title", "subtitle", "lead", "text", "quote"];

/** Splits like the parser: blocks between lines of three or more dashes. */
function blocks(script: string) {
  const result: string[][] = [[]];
  for (const line of script.split("\n")) {
    if (/^\s*-{3,}\s*$/.test(line)) result.push([]);
    else result[result.length - 1].push(line);
  }
  return result.map(lines => lines.join("\n")).filter(block => block.trim());
}

/**
 * Validates a script. With `tidy` (default) typical AI answers are repaired first: code fences, prose around the
 * script, German field names, missing separators, numbering. The returned `script` is what would be stored.
 */
export function validateDeck(input: string, options: { tidy?: boolean } = {}): DeckValidation {
  const raw = String(input ?? "").replace(/\r\n?/g, "\n");
  const source = options.tidy === false ? raw : tidyScript(extractScript(raw));
  const issues: DeckCheck[] = [];
  const add = (severity: DeckCheck["severity"], slide: number, code: string, message: string) => {
    if (issues.length < 200) issues.push({ severity, slide, code, message });
  };
  if (new TextEncoder().encode(source).length > MAX_SCRIPT_BYTES)
    add(
      "error",
      0,
      "too-large",
      `Das Skript ist größer als ${Math.round(MAX_SCRIPT_BYTES / 1000)} KB. Bitte kürzen oder aufteilen.`,
    );
  const parsed: DeckIssue[] = [];
  const deck = parseDeck(source, parsed);
  if (!source.trimStart().startsWith("---"))
    add("warning", 0, "head-missing", "Kopfblock fehlt: Das Skript beginnt mit ---, title:, lang:, ---.");
  if (!deck.slides.length) add("error", 0, "no-slides", "Keine Folien: Jede Folie beginnt mit „layout: …“.");
  if (deck.slides.length > MAX_SLIDES) add("error", 0, "too-many", `Höchstens ${MAX_SLIDES} Folien je Präsentation.`);
  for (const issue of parsed)
    add(
      "warning",
      issue.slide,
      "unknown-layout",
      `Folie ${issue.slide}: unbekanntes Layout „${issue.layout}“, verwendet wird „${issue.used}“.`,
    );
  const languages =
    String(deck.meta.languages ?? "")
      .toLowerCase()
      .match(/[a-z]{2}/g) ?? [];
  const slideBlocks = blocks(source).filter(block => /^\s*layout\s*:/m.test(block));
  slideBlocks.forEach((block, index) => {
    const n = index + 1;
    const layout = (block.match(/^\s*layout\s*:\s*(\S+)/m)?.[1] ?? "").toLowerCase();
    if (layout && !LAYOUTS.has(layout) && !parsed.some(issue => issue.slide === n))
      add(
        "hint",
        n,
        "layout-alias",
        `Folie ${n}: „${layout}“ ist ein Alias; im Studio heißt das Layout „${deck.slides[index]?.layout ?? "bullets"}“.`,
      );
    if (!/^\s*notes\s*:/m.test(block)) add("hint", n, "notes-missing", `Folie ${n}: keine Sprechernotizen (notes).`);
    if (/<script|\son[a-z]+\s*=|javascript:/i.test(block))
      add(
        "error",
        n,
        "script-in-html",
        `Folie ${n}: <script>, on…-Attribut oder javascript: – eigenes JavaScript gehört in „js: |“ und läuft erst nach Zustimmung.`,
      );
    if (/(src|href)\s*=\s*["']?https?:|url\(\s*["']?https?:|^\s*image\s*:\s*https?:/im.test(block))
      add(
        "warning",
        n,
        "external-file",
        `Folie ${n}: externe Datei oder URL – das Studio lädt nichts von außen. Bilder im Studio einsetzen (asset:name).`,
      );
    if (block.includes("\t")) add("warning", n, "tab", `Folie ${n}: Tabulator – bitte mit Leerzeichen einrücken.`);
    for (const second of languages.slice(1)) {
      for (const field of TEXT_FIELDS) {
        if (
          new RegExp(`^\\s*${field}\\s*:`, "m").test(block) &&
          !new RegExp(`^\\s*${field}@${second}\\s*:`, "m").test(block)
        )
          add("warning", n, "translation-missing", `Folie ${n}: ${field}@${second} fehlt.`);
      }
    }
    if (/^\s*js\s*:/m.test(block))
      add("hint", n, "slide-js", `Folie ${n}: eigenes JavaScript läuft erst, wenn jemand es beim Öffnen erlaubt.`);
  });
  for (const check of layoutVariety(deck.slides.map(slide => String(slide.layout ?? ""))))
    add(check.severity, check.slide, check.code, check.message);
  const title = typeof deck.meta.title === "string" ? deck.meta.title.trim() : "";
  if (!title) add("hint", 0, "title-missing", "Kein Titel im Kopfblock (title: …).");
  return {
    ok: !issues.some(issue => issue.severity === "error"),
    script: source.trim() + "\n",
    tidied: source !== raw,
    title,
    slides: deck.slides.length,
    languages,
    issues,
  };
}
