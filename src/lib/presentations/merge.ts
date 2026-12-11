import {
  parseDeck,
  serializeDeck,
  serializeSlide,
  type Deck,
  type DeckSlide,
} from "../presentation-studio/deck-format.mjs";
import type { ConflictChoice, MergeConflict } from "./model";

// Slide-by-slide three-way merge of deck scripts. Every slide carries a stable `id` (the studio assigns one to new
// slides; the server to slides without one). Two people who change different slides never collide; only the same slide
// changed differently on both sides, a slide changed on one side and deleted on the other, or the head block (title,
// languages, deck CSS) changed differently become conflicts that a person decides. Pure: no I/O, no DOM.

const HEAD = "__head__";
const randomId = () => {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(5);
  globalThis.crypto.getRandomValues(bytes);
  return `s-${Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("")}`;
};

/** Gives every slide an id and makes ids unique (a copied slide that kept its id gets a new one). */
export function withSlideIds(deck: Deck, fresh: () => string = randomId): Deck {
  const seen = new Set<string>();
  for (const slide of deck.slides) {
    let id = typeof slide.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(slide.id) ? slide.id : "";
    while (!id || seen.has(id)) id = fresh();
    slide.id = id;
    seen.add(id);
  }
  return deck;
}

/** Script with an id on every slide, as the server stores it. */
export function normalizeScript(script: string): { script: string; deck: Deck } {
  const deck = withSlideIds(parseDeck(script));
  return { script: serializeDeck(deck), deck };
}

type Side = { meta: string; order: string[]; text: Map<string, string>; slides: Map<string, DeckSlide>; deck: Deck };
function side(script: string): Side {
  const deck = withSlideIds(parseDeck(script));
  const text = new Map<string, string>();
  const slides = new Map<string, DeckSlide>();
  for (const slide of deck.slides) {
    text.set(String(slide.id), serializeSlide(slide));
    slides.set(String(slide.id), slide);
  }
  return { meta: JSON.stringify(deck.meta), order: deck.slides.map(slide => String(slide.id)), text, slides, deck };
}

/** Relative order of the ids both lists contain. */
const common = (order: string[], other: Set<string>) => order.filter(id => other.has(id));
const reordered = (base: Side, next: Side) => {
  const shared = new Set(next.order.filter(id => base.text.has(id)));
  return common(base.order, shared).join("\n") !== common(next.order, shared).join("\n");
};

export type MergeResult = { script: string; conflicts: MergeConflict[]; changed: boolean };

/**
 * Three-way merge of `mine` (the browser's version, based on `base`) into `theirs` (the stored version). With `choices`
 * every conflict is decided: "mine" keeps the browser's slide, "theirs" the stored one, "both" keeps the stored slide
 * and adds the browser's version right after it as a new slide.
 */
export function mergeScripts(
  baseScript: string,
  mineScript: string,
  theirsScript: string,
  choices: Record<string, ConflictChoice> = {},
): MergeResult {
  const base = side(baseScript),
    mine = side(mineScript),
    theirs = side(theirsScript);
  const conflicts: MergeConflict[] = [];
  // Head block: title, languages, deck CSS and JS.
  let meta = theirs.deck.meta;
  if (mine.meta !== base.meta && mine.meta !== theirs.meta) {
    if (theirs.meta === base.meta) meta = mine.deck.meta;
    else if (choices[HEAD] === "mine") meta = mine.deck.meta;
    else if (choices[HEAD] !== "theirs")
      conflicts.push({
        id: HEAD,
        index: 0,
        kind: "head",
        mine: JSON.stringify(mine.deck.meta),
        theirs: JSON.stringify(theirs.deck.meta),
        base: JSON.stringify(base.deck.meta),
      });
  }
  const keep = new Map<string, DeckSlide>();
  const extra = new Map<string, DeckSlide>();
  const ids = [...new Set([...base.order, ...mine.order, ...theirs.order])];
  for (const id of ids) {
    const b = base.text.get(id),
      m = mine.text.get(id),
      t = theirs.text.get(id);
    const mineChanged = m !== b,
      theirsChanged = t !== b;
    let pick: "mine" | "theirs";
    if (!mineChanged) pick = "theirs";
    else if (!theirsChanged || m === t) pick = "mine";
    else {
      const kind: MergeConflict["kind"] =
        m === undefined ? "mine-deleted" : t === undefined ? "theirs-deleted" : "both";
      const choice = choices[id];
      if (!choice) {
        const index = Math.max(0, (theirs.order.includes(id) ? theirs.order : mine.order).indexOf(id));
        conflicts.push({ id, index, kind, mine: m, theirs: t, base: b });
        continue;
      }
      if (choice === "both" && m !== undefined && t !== undefined) {
        keep.set(id, theirs.slides.get(id)!);
        const copy = structuredClone(mine.slides.get(id)!);
        copy.id = randomId();
        extra.set(id, copy);
        continue;
      }
      pick = choice === "mine" ? "mine" : choice === "theirs" ? "theirs" : m !== undefined ? "mine" : "theirs";
    }
    const slide = (pick === "mine" ? mine : theirs).slides.get(id);
    if (slide) keep.set(id, slide);
  }
  // Order: the stored order, or the browser's when only the browser moved slides; added slides follow their neighbour.
  const primary = reordered(base, mine) && !reordered(base, theirs) ? mine : theirs;
  const order = primary.order.filter(id => keep.has(id));
  for (const source of [theirs, mine]) {
    source.order.forEach((id, position) => {
      if (!keep.has(id) || order.includes(id)) return;
      let at = 0;
      for (let back = position - 1; back >= 0; back -= 1) {
        const found = order.indexOf(source.order[back]);
        if (found >= 0) {
          at = found + 1;
          break;
        }
      }
      order.splice(at, 0, id);
    });
  }
  const slides: DeckSlide[] = [];
  for (const id of order) {
    slides.push(keep.get(id)!);
    if (extra.has(id)) slides.push(extra.get(id)!);
  }
  const script = serializeDeck({ meta, slides });
  return { script, conflicts, changed: script !== serializeDeck(theirs.deck) };
}

/** Short, readable description of a slide for the conflict dialog: layout and the first title-like field. */
export function slideLabel(text: string | undefined): string {
  if (!text) return "";
  const deck = parseDeck(`---\n---\n${text}`);
  const slide = deck.slides[0];
  if (!slide) return "";
  const title = ["title", "headline", "quote", "eyebrow", "text"]
    .map(key => slide[key])
    .find(value => typeof value === "string" && value.trim());
  return `${slide.layout}${title ? ` · ${String(title).replace(/\s+/g, " ").slice(0, 90)}` : ""}`;
}

/** Title, language and slide count of a script, for lists and summaries. */
export function deckFacts(script: string): {
  title: string;
  lang: string;
  slides: number;
  outline: { id: string; layout: string; title: string }[];
} {
  const deck = parseDeck(script);
  const title = typeof deck.meta.title === "string" ? deck.meta.title.trim() : "";
  const lang =
    typeof deck.meta.lang === "string" && /^[a-z]{2}$/.test(deck.meta.lang.trim()) ? deck.meta.lang.trim() : "de";
  return {
    title,
    lang,
    slides: deck.slides.length,
    outline: deck.slides.map(slide => ({
      id: String(slide.id ?? ""),
      layout: slide.layout,
      title: String(slide.title ?? slide.headline ?? slide.quote ?? slide.eyebrow ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 140),
    })),
  };
}

export { HEAD as HEAD_CONFLICT };
