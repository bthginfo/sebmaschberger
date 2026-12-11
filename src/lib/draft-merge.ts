/**
 * Merging of concurrent saves of the website draft.
 *
 * The draft is one stored document with one revision counter. Two people (or a person and an AI agent) who edit
 * different parts must not block each other, so a save is compared part by part with the state it started from:
 *
 *   - every top-level field of `config` (the modules one by one),
 *   - every page and every post by its id, plus the order of each list,
 *   - every route template.
 *
 * A part changed by one side only is taken from that side. A part changed by both sides to different results is a
 * conflict. The server never keeps the base state: the editor sends a fingerprint (SHA-256 of a canonical
 * serialisation) of every part of the state it loaded, and the server compares it with the stored draft.
 *
 * This module is pure and shared by the browser and the server. Signatures are canonical strings or any hash of them;
 * all three sides of one merge must use the same form.
 */
import { interpolateAdminMessage, type AdminTranslator } from "./admin-i18n/locale";
import type { WebsiteContent } from "./types";

export type DraftPartKind = "config" | "module" | "page" | "pages" | "post" | "posts" | "template" | "document";
/** One independently merged part of the draft. `part` is its stable key, e.g. `page:kontakt` or `config:theme`. */
export interface DraftPart {
  part: string;
  kind: DraftPartKind;
  id?: string;
  title?: string;
}
/**
 * `changed`: both sides edited the part. `deleted-here` / `deleted-there`: one side deleted what the other edited.
 * `added`: both sides added a part with the same id. `order`: both sides sorted the list differently.
 * `invalid`: the parts do not collide, but together they are not a valid website (e.g. the same page address twice).
 */
export type DraftConflictReason = "changed" | "deleted-here" | "deleted-there" | "added" | "order" | "invalid";
export interface DraftConflict extends DraftPart {
  reason: DraftConflictReason;
  detail?: string;
}
/** Signature of every part. Lists keep their order, so the order needs no signature of its own. */
export interface DraftSignatures {
  v: 1;
  config: Record<string, string>;
  modules: Record<string, string>;
  pages: [id: string, signature: string][];
  posts: [id: string, signature: string][];
  templates: Record<string, string>;
}
export type DraftSide = "ours" | "theirs";
export type DraftPreference = DraftSide | ((conflict: DraftConflict) => DraftSide);
export interface DraftMergeResult {
  /** The merged draft. Missing when parts collide and no preference decides them. */
  content?: WebsiteContent;
  /** Every collision that was found, also those a preference decided. */
  conflicts: DraftConflict[];
  /** Parts taken from `theirs` because only that side changed them. */
  adopted: DraftPart[];
}

type Json = Record<string, unknown>;
type Item = { id: string; value: unknown };
interface Parts {
  config: Json;
  modules: Json;
  hasModules: boolean;
  pages: Item[];
  posts: Item[];
  hasPosts: boolean;
  templates: Json;
  hasTemplates: boolean;
}

const isObject = (value: unknown): value is Json =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const defined = (record: Json) => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));

/**
 * JSON with a fixed key order. Postgres JSONB returns object keys in its own order and a save answers with the order
 * the client sent, so two equal parts only serialise equally after sorting.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(item => canonicalJson(item ?? null)).join(",") + "]";
  if (!isObject(value)) return JSON.stringify(value ?? null) ?? "null";
  const fields: string[] = [];
  for (const key of Object.keys(value).sort()) {
    const item = value[key];
    if (item !== undefined && typeof item !== "function") fields.push(JSON.stringify(key) + ":" + canonicalJson(item));
  }
  return "{" + fields.join(",") + "}";
}

function items(list: unknown): Item[] {
  return Array.isArray(list) ? list.map(value => ({ id: isObject(value) ? String(value.id ?? "") : "", value })) : [];
}

function split(content: WebsiteContent): Parts {
  const source = content as unknown as Json;
  const { modules, ...config } = isObject(source.config) ? source.config : {};
  return {
    config: defined(config),
    modules: isObject(modules) ? defined(modules) : {},
    hasModules: isObject(modules),
    pages: items(source.pages),
    posts: items(source.posts),
    hasPosts: Array.isArray(source.posts),
    templates: isObject(source.templates) ? defined(source.templates) : {},
    hasTemplates: isObject(source.templates),
  };
}

function signParts(parts: Parts, sign: (canonical: string) => string): DraftSignatures {
  const record = (values: Json) =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, sign(canonicalJson(value))]));
  const list = (values: Item[]) => values.map(({ id, value }): [string, string] => [id, sign(canonicalJson(value))]);
  return {
    v: 1,
    config: record(parts.config),
    modules: record(parts.modules),
    pages: list(parts.pages),
    posts: list(parts.posts),
    templates: record(parts.templates),
  };
}

/** Signature of every part of a draft: the canonical text itself, or `sign` of it (a hash on the server). */
export function signDraft(
  content: WebsiteContent,
  sign: (canonical: string) => string = text => text,
): DraftSignatures {
  return signParts(split(content), sign);
}

/** Hashes canonical signatures for the request (crypto.subtle is asynchronous in the browser). */
export async function hashSignatures(
  signatures: DraftSignatures,
  digest: (text: string) => Promise<string> = sha256Hex,
): Promise<DraftSignatures> {
  const record = async (values: Record<string, string>) =>
    Object.fromEntries(
      await Promise.all(Object.entries(values).map(async ([key, value]) => [key, await digest(value)])),
    );
  const list = (values: [string, string][]) =>
    Promise.all(values.map(async ([id, value]): Promise<[string, string]> => [id, await digest(value)]));
  return {
    v: 1,
    config: await record(signatures.config),
    modules: await record(signatures.modules),
    pages: await list(signatures.pages),
    posts: await list(signatures.posts),
    templates: await record(signatures.templates),
  };
}

/** SHA-256 as lowercase hex through Web Crypto; the server uses node:crypto and must produce the same text. */
export async function sha256Hex(text: string): Promise<string> {
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

const templateTitles: Record<string, string> = {
  "blog-index": "Blog · Alle Beiträge",
  "blog-post": "Blog · Beitragsdetail",
  "shop-product": "Shop · Produktdetail",
  "shop-category": "Shop · Kategorie",
  "shop-search": "Shop · Suchergebnisse",
};
const configAreas: Record<string, string> = {
  theme: "Design",
  designVariant: "Design",
  navigation: "Navigation",
  footer: "Fußbereich",
  footerText: "Fußbereich",
  blog: "Blog-Einstellungen",
  seo: "Suchmaschinen",
  consent: "Datenschutz und Analyse",
  analytics: "Datenschutz und Analyse",
  locales: "Sprachen",
  defaultAdminLanguage: "Sprachen",
  defaultWebsiteLanguage: "Sprachen",
};
const moduleAreas: Record<string, string> = {
  commerce: "Shop",
  restaurantMenu: "Speisen & Getränke",
  reservations: "Reservierungen",
  consultations: "Termine",
};

const titleOf = (value: unknown) => (isObject(value) && typeof value.title === "string" ? value.title : undefined);

class Merge {
  conflicts: DraftConflict[] = [];
  adopted: DraftPart[] = [];
  constructor(private prefer?: DraftPreference) {}

  /** Which side supplies a part: three-way comparison of the signatures (`undefined` = the part does not exist). */
  decide(part: DraftPart, base: string | undefined, ours: string | undefined, theirs: string | undefined): DraftSide {
    if (ours === theirs) return "theirs";
    if (ours === base) {
      this.adopted.push(part);
      return "theirs";
    }
    if (theirs === base) return "ours";
    const reason: DraftConflictReason =
      ours === undefined
        ? "deleted-here"
        : theirs === undefined
          ? "deleted-there"
          : base === undefined
            ? "added"
            : "changed";
    return this.collide({ ...part, reason });
  }

  collide(conflict: DraftConflict): DraftSide {
    this.conflicts.push(conflict);
    return typeof this.prefer === "function" ? this.prefer(conflict) : (this.prefer ?? "ours");
  }

  record(
    kind: "config" | "module" | "template",
    base: Record<string, string>,
    ours: [Json, Record<string, string>],
    theirs: [Json, Record<string, string>],
  ): Json {
    const merged: Json = {};
    // The stored order first, so an unchanged record keeps its shape.
    for (const key of new Set([...Object.keys(theirs[0]), ...Object.keys(ours[0]), ...Object.keys(base)])) {
      const part: DraftPart = { part: kind + ":" + key, kind, id: key };
      if (kind === "template") part.title = templateTitles[key] ?? key;
      const side = this.decide(part, base[key], ours[1][key], theirs[1][key]);
      const value = side === "ours" ? ours[0][key] : theirs[0][key];
      if (value !== undefined) merged[key] = value;
    }
    return merged;
  }

  list(
    kind: "page" | "post",
    base: [string, string][],
    ours: [Item[], [string, string][]],
    theirs: [Item[], [string, string][]],
  ): unknown[] {
    const listPart: DraftPart = { part: kind + "s", kind: kind === "page" ? "pages" : "posts" };
    const unique = (ids: string[]) => new Set(ids).size === ids.length && !ids.includes("");
    const baseIds = base.map(([id]) => id);
    const ourIds = ours[0].map(item => item.id);
    const theirIds = theirs[0].map(item => item.id);
    if (!unique(baseIds) || !unique(ourIds) || !unique(theirIds)) {
      // Without unique ids the entries cannot be matched; the whole list is one part.
      const whole = (signatures: [string, string][]) => JSON.stringify(signatures);
      const side = this.decide(listPart, whole(base), whole(ours[1]), whole(theirs[1]));
      return (side === "ours" ? ours[0] : theirs[0]).map(item => item.value);
    }
    const baseSignatures = new Map(base);
    const ourSignatures = new Map(ours[1]);
    const theirSignatures = new Map(theirs[1]);
    const ourValues = new Map(ours[0].map(item => [item.id, item.value]));
    const theirValues = new Map(theirs[0].map(item => [item.id, item.value]));
    const values = new Map<string, unknown>();
    for (const id of new Set([...theirIds, ...ourIds, ...baseIds])) {
      const title = titleOf(ourValues.get(id)) ?? titleOf(theirValues.get(id));
      const side = this.decide(
        { part: kind + ":" + id, kind, id, title },
        baseSignatures.get(id),
        ourSignatures.get(id),
        theirSignatures.get(id),
      );
      const source = side === "ours" ? ourValues : theirValues;
      if (source.has(id)) values.set(id, source.get(id));
    }
    // A side sorted the list when the entries it shares with the base stand in another order.
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index]);
    const sorted = (ids: string[]) =>
      !same(
        baseIds.filter(id => ids.includes(id)),
        ids.filter(id => baseSignatures.has(id)),
      );
    const weSorted = sorted(ourIds);
    const theySorted = sorted(theirIds);
    let primary: DraftSide = weSorted && !theySorted ? "ours" : "theirs";
    if (weSorted && theySorted) {
      const shared = (ids: string[], other: Map<string, unknown>) => ids.filter(id => other.has(id));
      if (!same(shared(ourIds, theirValues), shared(theirIds, ourValues))) {
        primary = this.collide({ ...listPart, reason: "order" });
      }
    } else if (theySorted) this.adopted.push(listPart);
    const [first, second] = primary === "ours" ? [ourIds, theirIds] : [theirIds, ourIds];
    const order = first.filter(id => values.has(id));
    const known = new Set(second);
    second.forEach((id, index) => {
      if (!values.has(id) || order.includes(id)) return;
      // An entry only the other side has goes behind its predecessor there, and behind additions made at that place.
      let at = 0;
      for (let before = index - 1; before >= 0; before--) {
        const anchor = order.indexOf(second[before]);
        if (anchor >= 0) {
          at = anchor + 1;
          break;
        }
      }
      while (at < order.length && !known.has(order[at])) at++;
      order.splice(at, 0, id);
    });
    return order.map(id => values.get(id));
  }
}

/**
 * Three-way merge of two drafts that started from the same base. `ours` is the incoming or local draft, `theirs` the
 * stored one. `sign` must be the function the base signatures were made with.
 */
export function mergeDraft(input: {
  base: DraftSignatures;
  ours: WebsiteContent;
  theirs: WebsiteContent;
  sign?: (canonical: string) => string;
  prefer?: DraftPreference;
}): DraftMergeResult {
  const ours = split(input.ours);
  const theirs = split(input.theirs);
  const ourSignatures = signParts(ours, input.sign ?? (text => text));
  const theirSignatures = signParts(theirs, input.sign ?? (text => text));
  const base = input.base;
  const merge = new Merge(input.prefer);
  const config = merge.record(
    "config",
    base.config,
    [ours.config, ourSignatures.config],
    [theirs.config, theirSignatures.config],
  );
  const modules = merge.record(
    "module",
    base.modules,
    [ours.modules, ourSignatures.modules],
    [theirs.modules, theirSignatures.modules],
  );
  const pages = merge.list(
    "page",
    base.pages,
    [ours.pages, ourSignatures.pages],
    [theirs.pages, theirSignatures.pages],
  );
  const posts = merge.list(
    "post",
    base.posts,
    [ours.posts, ourSignatures.posts],
    [theirs.posts, theirSignatures.posts],
  );
  const templates = merge.record(
    "template",
    base.templates,
    [ours.templates, ourSignatures.templates],
    [theirs.templates, theirSignatures.templates],
  );
  const { conflicts, adopted } = merge;
  if (conflicts.length && !input.prefer) return { conflicts, adopted };
  // An empty container stays when either side has it, so an unchanged draft keeps its shape.
  const keep = (size: number, key: "hasModules" | "hasPosts" | "hasTemplates") => size > 0 || theirs[key] || ours[key];
  const content = {
    version: 1,
    config: { ...config, ...(keep(Object.keys(modules).length, "hasModules") ? { modules } : {}) },
    pages,
    ...(keep(posts.length, "hasPosts") ? { posts } : {}),
    ...(keep(Object.keys(templates).length, "hasTemplates") ? { templates } : {}),
  } as unknown as WebsiteContent;
  return { content, conflicts, adopted };
}

/** Deep equality of two drafts, independent of key order. */
export function sameDraft(a: WebsiteContent, b: WebsiteContent): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

/**
 * The base signatures after a merge left collisions open: the colliding parts keep the signature the local changes
 * started from, so the next save reports the same collision instead of overwriting the other version.
 */
function keepBase(next: DraftSignatures, previous: DraftSignatures, conflicts: DraftConflict[]): DraftSignatures {
  const result: DraftSignatures = {
    v: 1,
    config: { ...next.config },
    modules: { ...next.modules },
    pages: next.pages.map(([id, signature]) => [id, signature]),
    posts: next.posts.map(([id, signature]) => [id, signature]),
    templates: { ...next.templates },
  };
  const record = (target: Record<string, string>, source: Record<string, string>, key: string) => {
    if (key in source) target[key] = source[key];
    else delete target[key];
  };
  const list = (name: "pages" | "posts", id?: string) => {
    if (id === undefined) {
      // The whole order collided: the previous order, with the entries only the new state has behind it.
      const known = new Map(result[name]);
      const former = previous[name].map(([key, signature]): [string, string] => [key, known.get(key) ?? signature]);
      const formerIds = new Set(previous[name].map(([key]) => key));
      result[name] = [...former, ...result[name].filter(([key]) => !formerIds.has(key))];
      return;
    }
    const before = previous[name].find(([key]) => key === id);
    const index = result[name].findIndex(([key]) => key === id);
    if (!before) {
      if (index >= 0) result[name].splice(index, 1);
    } else if (index >= 0) result[name][index] = [id, before[1]];
    else result[name].push([id, before[1]]);
  };
  for (const conflict of conflicts) {
    if (conflict.kind === "config") record(result.config, previous.config, conflict.id ?? "");
    else if (conflict.kind === "module") record(result.modules, previous.modules, conflict.id ?? "");
    else if (conflict.kind === "template") record(result.templates, previous.templates, conflict.id ?? "");
    else if (conflict.kind === "page" || conflict.kind === "pages") list("pages", conflict.id);
    else if (conflict.kind === "post" || conflict.kind === "posts") list("posts", conflict.id);
  }
  return result;
}

export interface DraftHistory {
  past: WebsiteContent[];
  future: WebsiteContent[];
}

/**
 * What the editor holds after it learned a newer stored draft (`theirs`): its own content with the other side's
 * changes merged in, the undo history moved onto the new state (undoing must never revert somebody else's change),
 * and the base for the next save.
 *
 * Without `prefer`, colliding parts keep the local version and are returned as `conflicts`; their base stays the old
 * one. `clean` means nothing local is left to save.
 */
export function reconcileDraft(input: {
  base: DraftSignatures;
  ours: WebsiteContent;
  theirs: WebsiteContent;
  prefer?: DraftSide;
  history?: DraftHistory;
}): {
  content: WebsiteContent;
  clean: boolean;
  conflicts: DraftConflict[];
  base: DraftSignatures;
  history: DraftHistory;
} {
  const { base, theirs } = input;
  const merged = mergeDraft({ base, ours: input.ours, theirs, prefer: input.prefer ?? "ours" });
  const conflicts = input.prefer ? [] : merged.conflicts;
  const open = new Set(conflicts.map(conflict => conflict.part));
  // Older and newer undo steps follow the decision made for the current content; everything else follows the store.
  const decided = new Set(merged.conflicts.map(conflict => conflict.part));
  const prefer = (conflict: DraftConflict): DraftSide =>
    decided.has(conflict.part) ? (input.prefer ?? "ours") : "theirs";
  const moved = (snapshot: WebsiteContent) => mergeDraft({ base, ours: snapshot, theirs, prefer }).content!;
  const history = input.history ?? { past: [], future: [] };
  const signatures = signDraft(theirs);
  return {
    content: merged.content!,
    clean: sameDraft(merged.content!, theirs),
    conflicts,
    base: open.size ? keepBase(signatures, base, conflicts) : signatures,
    history: { past: history.past.map(moved), future: history.future.map(moved) },
  };
}

/** Name of a part for messages, e.g. `Seite „Kontakt“` or `Website-Einstellungen (Design)`. */
export function draftPartLabel(part: DraftPart, t: AdminTranslator = interpolateAdminMessage): string {
  const name = part.title || part.id || "";
  if (part.kind === "page") return t("Seite „{p1}“", { p1: name });
  if (part.kind === "post") return t("Beitrag „{p1}“", { p1: name });
  if (part.kind === "pages") return t("Reihenfolge der Seiten");
  if (part.kind === "posts") return t("Reihenfolge der Beiträge");
  if (part.kind === "template") return t("Seitenvorlage „{p1}“", { p1: t(name) });
  if (part.kind === "document") return t("Gesamter Entwurf");
  const area = part.kind === "module" ? (moduleAreas[part.id ?? ""] ?? "Module") : configAreas[part.id ?? ""];
  return area ? t("Website-Einstellungen ({p1})", { p1: t(area) }) : t("Website-Einstellungen");
}

/** The distinct names of several parts as one line; more than `limit` are counted. */
export function draftPartLabels(
  parts: readonly DraftPart[],
  t: AdminTranslator = interpolateAdminMessage,
  limit = 4,
): string {
  const labels = [...new Set(parts.map(part => draftPartLabel(part, t)))];
  const shown = labels.slice(0, limit).join(", ");
  return labels.length > limit ? t("{p1} und {p2} weitere", { p1: shown, p2: labels.length - limit }) : shown;
}

/** The message of a refused save, in German (the CMS translates the parts itself from the list it receives). */
export function draftConflictMessage(conflicts: readonly DraftConflict[]): string {
  const invalid = conflicts.find(conflict => conflict.reason === "invalid");
  if (invalid) {
    return (
      "Nicht gespeichert: Ihre Änderungen und die inzwischen an anderer Stelle gespeicherten passen nicht zusammen." +
      (invalid.detail ? " " + invalid.detail : "")
    );
  }
  return `Nicht gespeichert, weil inzwischen auch an anderer Stelle geändert: ${draftPartLabels(conflicts, undefined, 8)}. Ihre Änderungen sind noch in diesem Fenster.`;
}
