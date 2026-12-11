import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
// The starter's neutral content, not the website's own: the cases name its pages.
import seed from "./fixtures/starter-content.json";
import {
  canonicalJson,
  draftConflictMessage,
  draftPartLabel,
  draftPartLabels,
  hashSignatures,
  mergeDraft,
  reconcileDraft,
  sameDraft,
  sha256Hex,
  signDraft,
  type DraftSignatures,
} from "../src/lib/draft-merge";
import { websiteSchema } from "../src/lib/validation";
import type { BlogPost, PageContent, WebsiteContent } from "../src/lib/types";

// Concurrent saves of the one draft document: parts changed by one side are merged, a part changed by both is a
// conflict, and nothing is lost silently. The module is pure; the server hashes with node:crypto, the browser with
// crypto.subtle, and the editor reconciles its own content and undo history with the same functions.

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const start = () => structuredClone(seed) as unknown as WebsiteContent;
const page = (content: WebsiteContent, id: string) => content.pages.find(item => item.id === id)!;
const heading = (content: WebsiteContent, id: string) => page(content, id).sections[0].content.heading;
function edit(content: WebsiteContent, change: (draft: WebsiteContent) => void) {
  const next = structuredClone(content);
  change(next);
  return next;
}
const retitle = (content: WebsiteContent, id: string, text: string) =>
  edit(content, draft => {
    page(draft, id).sections[0].content.heading = text;
  });
const newPage = (id: string, title = id): PageContent => ({
  ...structuredClone(start().pages[1]),
  id,
  slug: id,
  title,
});
const post = (id: string, title = id): BlogPost => ({
  id,
  slug: id,
  title,
  excerpt: "",
  author: "Redaktion",
  date: "2026-12-01",
  updatedAt: "2026-12-01T10:00:00.000Z",
  status: "draft",
  sections: [],
  seo: { title, description: "" },
});
/** A save as the server sees it: hashed fingerprints of the base, the incoming draft and the stored one. */
const save = (base: WebsiteContent, ours: WebsiteContent, theirs: WebsiteContent) =>
  mergeDraft({ base: signDraft(base, sha256), ours, theirs, sign: sha256 });
const parts = (list: { part: string }[]) => list.map(item => item.part).sort();
const ids = (content: WebsiteContent) => content.pages.map(item => item.id);

test("the canonical form and the fingerprints do not depend on key order", async () => {
  const reordered = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(reordered)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .reverse()
              .map(([key, item]) => [key, reordered(item)]),
          )
        : value;
  const base = start();
  const shuffled = reordered(base) as WebsiteContent;
  assert.notEqual(JSON.stringify(shuffled), JSON.stringify(base), "the fixture really has another key order");
  assert.equal(canonicalJson(shuffled), canonicalJson(base));
  assert.deepEqual(signDraft(shuffled, sha256), signDraft(base, sha256));
  assert.equal(sameDraft(shuffled, base), true);
  // Arrays keep their order, undefined fields do not count, and values are told apart.
  assert.equal(canonicalJson({ b: [2, 1], a: undefined, c: "x" }), '{"b":[2,1],"c":"x"}');
  assert.notEqual(canonicalJson({ a: [1, 2] }), canonicalJson({ a: [2, 1] }));
  assert.notEqual(canonicalJson({ a: "1" }), canonicalJson({ a: 1 }));
  // The browser (Web Crypto) and the server (node:crypto) produce the same fingerprints, also for non-ASCII text.
  assert.equal(await sha256Hex("Über uns – „Größe“ 🚀"), sha256("Über uns – „Größe“ 🚀"));
  assert.deepEqual(await hashSignatures(signDraft(base)), signDraft(base, sha256));
  const signatures = signDraft(base, sha256);
  assert.match(signatures.pages[0][1], /^[0-9a-f]{64}$/);
  assert.deepEqual(
    signatures.pages.map(([id]) => id),
    ids(base),
    "the page list keeps its order, so the order needs no fingerprint of its own",
  );
  assert(!("modules" in signatures.config), "modules are parts of their own");
});

test("edits to different pages are merged", () => {
  const base = start();
  const ours = retitle(base, "kontakt", "Kontakt neu");
  const theirs = retitle(base, "leistungen", "Leistungen neu");
  const merged = save(base, ours, theirs);
  assert.deepEqual(merged.conflicts, []);
  assert.equal(heading(merged.content!, "kontakt"), "Kontakt neu");
  assert.equal(heading(merged.content!, "leistungen"), "Leistungen neu");
  assert.deepEqual(parts(merged.adopted), ["page:leistungen"]);
  assert.equal(merged.adopted[0].title, "Leistungen");
  assert.deepEqual(ids(merged.content!), ids(base));
  websiteSchema.parse(merged.content);
  // Nothing changed elsewhere: the incoming draft is the result and nothing is reported as taken over.
  const alone = save(base, ours, base);
  assert.deepEqual([alone.conflicts, alone.adopted], [[], []]);
  assert.equal(sameDraft(alone.content!, ours), true);
});

test("edits to the same page are a conflict that names the page", () => {
  const base = start();
  const merged = save(base, retitle(base, "kontakt", "Meine Fassung"), retitle(base, "kontakt", "Andere Fassung"));
  assert.equal(merged.content, undefined, "nothing is produced, so nothing can be written");
  assert.deepEqual(merged.conflicts, [
    { part: "page:kontakt", kind: "page", id: "kontakt", title: "Kontakt", reason: "changed" },
  ]);
  assert.equal(draftPartLabel(merged.conflicts[0]), "Seite „Kontakt“");
  assert.match(draftConflictMessage(merged.conflicts), /^Nicht gespeichert, .*: Seite „Kontakt“\. /);
});

test("the same edit on both sides is no conflict", () => {
  const base = start();
  const merged = save(base, retitle(base, "kontakt", "Gleich"), retitle(base, "kontakt", "Gleich"));
  assert.deepEqual([merged.conflicts, merged.adopted], [[], []]);
  assert.equal(heading(merged.content!, "kontakt"), "Gleich");
});

test("settings and a page are merged; settings collide only in the same field", () => {
  const base = start();
  const design = edit(base, draft => {
    draft.config.theme.primary = "#112233";
  });
  const merged = save(base, retitle(base, "kontakt", "Kontakt neu"), design);
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.content!.config.theme.primary, "#112233");
  assert.equal(heading(merged.content!, "kontakt"), "Kontakt neu");
  assert.deepEqual(parts(merged.adopted), ["config:theme"]);
  // Two different settings are different parts; a module is a part of its own.
  const menu = edit(base, draft => {
    draft.config.modules = { restaurantMenu: { enabled: true, categories: [] } } as never;
  });
  const both = save(base, menu, design);
  assert.deepEqual(both.conflicts, []);
  assert.equal(both.content!.config.theme.primary, "#112233");
  assert.equal(both.content!.config.modules?.restaurantMenu?.enabled, true);
  // The same setting changed twice collides and is named as a setting.
  const other = edit(base, draft => {
    draft.config.theme.primary = "#445566";
  });
  const collision = save(base, other, design);
  assert.deepEqual(parts(collision.conflicts), ["config:theme"]);
  assert.equal(draftPartLabel(collision.conflicts[0]), "Website-Einstellungen (Design)");
  assert.equal(draftPartLabel({ part: "config:name", kind: "config", id: "name" }), "Website-Einstellungen");
  assert.equal(
    draftPartLabel({ part: "module:commerce", kind: "module", id: "commerce" }),
    "Website-Einstellungen (Shop)",
  );
});

test("pages added on both sides are kept; the same new id with different content collides", () => {
  const base = start();
  const ours = edit(base, draft => void draft.pages.push(newPage("neu-a", "Neu A")));
  const theirs = edit(base, draft => void draft.pages.push(newPage("neu-b", "Neu B")));
  const merged = save(base, ours, theirs);
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(ids(merged.content!), [...ids(base), "neu-b", "neu-a"], "what was saved first stands first");
  assert.deepEqual(parts(merged.adopted), ["page:neu-b"]);
  // An addition in the middle keeps its neighbour.
  const inserted = edit(base, draft => void draft.pages.splice(1, 0, newPage("vorn")));
  assert.deepEqual(ids(save(base, inserted, theirs).content!), ["home", "vorn", ...ids(base).slice(1), "neu-b"]);
  const same = save(
    base,
    ours,
    edit(base, draft => void draft.pages.push(newPage("neu-a", "Neu A"))),
  );
  assert.deepEqual(same.conflicts, []);
  assert.equal(same.content!.pages.filter(item => item.id === "neu-a").length, 1);
  const different = save(
    base,
    ours,
    edit(base, draft => void draft.pages.push(newPage("neu-a", "Anders"))),
  );
  assert.deepEqual(
    different.conflicts.map(conflict => [conflict.part, conflict.reason]),
    [["page:neu-a", "added"]],
  );
});

test("a deletion against an edit is a conflict; a deletion of an untouched page is applied", () => {
  const base = start();
  const without = (content: WebsiteContent, id: string) =>
    edit(content, draft => {
      draft.pages = draft.pages.filter(item => item.id !== id);
    });
  const deletedHere = save(base, without(base, "team"), retitle(base, "team", "Team neu"));
  assert.deepEqual(deletedHere.conflicts, [
    { part: "page:team", kind: "page", id: "team", title: "Team", reason: "deleted-here" },
  ]);
  const deletedThere = save(base, retitle(base, "team", "Team neu"), without(base, "team"));
  assert.deepEqual(
    deletedThere.conflicts.map(conflict => conflict.reason),
    ["deleted-there"],
  );
  assert.equal(deletedThere.content, undefined);
  // Deleted elsewhere, untouched here: gone, and reported as taken over. Deleted here, untouched elsewhere: gone.
  const theirs = save(base, retitle(base, "kontakt", "Kontakt neu"), without(base, "team"));
  assert.deepEqual(theirs.conflicts, []);
  assert(!ids(theirs.content!).includes("team"));
  assert.deepEqual(parts(theirs.adopted), ["page:team"]);
  const mine = save(base, without(base, "team"), retitle(base, "kontakt", "Kontakt neu"));
  assert(!ids(mine.content!).includes("team"));
  assert.equal(heading(mine.content!, "kontakt"), "Kontakt neu");
  assert.deepEqual(save(base, without(base, "team"), without(base, "team")).conflicts, []);
});

test("a new order is kept next to edits and additions; two different orders collide", () => {
  const base = start();
  const reversed = edit(base, draft => void draft.pages.reverse());
  const edited = save(base, reversed, retitle(base, "kontakt", "Kontakt neu"));
  assert.deepEqual(edited.conflicts, []);
  assert.deepEqual(ids(edited.content!), ids(reversed));
  assert.equal(heading(edited.content!, "kontakt"), "Kontakt neu");
  // The other side sorted: its order is taken over and reported.
  const sortedThere = save(base, retitle(base, "kontakt", "Kontakt neu"), reversed);
  assert.deepEqual(ids(sortedThere.content!), ids(reversed));
  assert.deepEqual(parts(sortedThere.adopted), ["pages"]);
  assert.equal(draftPartLabel(sortedThere.adopted[0]), "Reihenfolge der Seiten");
  // Sorted here, a page added at the end elsewhere: the new page stays behind its predecessor.
  const added = edit(base, draft => void draft.pages.push(newPage("neu")));
  const mixed = save(base, reversed, added);
  assert.deepEqual(mixed.conflicts, []);
  const order = ids(mixed.content!);
  assert.equal(order.length, base.pages.length + 1);
  assert.equal(order.indexOf("neu"), order.indexOf("datenschutz") + 1);
  assert.deepEqual(
    order.filter(id => id !== "neu"),
    ids(reversed),
  );
  // Sorted elsewhere, added here.
  assert.deepEqual(
    ids(save(base, added, reversed).content!).filter(id => id !== "neu"),
    ids(reversed),
  );
  const swapped = edit(base, draft => {
    [draft.pages[1], draft.pages[2]] = [draft.pages[2], draft.pages[1]];
  });
  const collision = save(base, swapped, reversed);
  assert.deepEqual(collision.conflicts, [{ part: "pages", kind: "pages", reason: "order" }]);
  assert.deepEqual(save(base, reversed, structuredClone(reversed)).conflicts, [], "the same new order twice is fine");
});

test("posts and route templates follow the same rules", () => {
  const base = edit(start(), draft => {
    draft.posts = [post("eins", "Erster Beitrag"), post("zwei")];
  });
  const ours = edit(base, draft => {
    draft.posts![0].excerpt = "Mein Anriss";
    draft.posts!.push(post("drei"));
  });
  const theirs = edit(base, draft => {
    draft.posts![1].title = "Zweiter Beitrag";
  });
  const merged = save(base, ours, theirs);
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(
    merged.content!.posts!.map(item => [item.id, item.title, item.excerpt]),
    [
      ["eins", "Erster Beitrag", "Mein Anriss"],
      ["zwei", "Zweiter Beitrag", ""],
      ["drei", "drei", ""],
    ],
  );
  const collision = save(
    base,
    ours,
    edit(base, draft => {
      draft.posts![0].excerpt = "Anderer Anriss";
    }),
  );
  assert.deepEqual(parts(collision.conflicts), ["post:eins"]);
  assert.equal(draftPartLabel(collision.conflicts[0]), "Beitrag „Erster Beitrag“");
  // The first post ever, next to a page edit: the list appears without the client having known one.
  const plain = start();
  delete plain.posts;
  const first = save(
    plain,
    retitle(plain, "kontakt", "Kontakt neu"),
    edit(plain, draft => {
      draft.posts = [post("eins")];
    }),
  );
  assert.deepEqual(
    first.content!.posts!.map(item => item.id),
    ["eins"],
  );
  assert.equal("posts" in save(plain, retitle(plain, "kontakt", "x"), plain).content!, false, "no list is invented");
  const template = { seo: { title: "Blog", description: "" }, sections: [] };
  const templated = save(
    base,
    ours,
    edit(base, draft => {
      draft.templates = { "blog-index": template };
    }),
  );
  assert.deepEqual(templated.content!.templates, { "blog-index": template });
  assert.equal(draftPartLabel(templated.adopted[0]), "Seitenvorlage „Blog · Alle Beiträge“");
});

test("three writers save one after the other without losing a part", () => {
  const base = start();
  let stored = base;
  const write = (from: WebsiteContent, change: (draft: WebsiteContent) => void) => {
    const merged = save(from, edit(from, change), stored);
    assert.deepEqual(merged.conflicts, []);
    stored = websiteSchema.parse(merged.content) as WebsiteContent;
    return stored;
  };
  // A, B and C all loaded the same state. A saves twice from what it got back, B and C save from the first state.
  const afterA = write(base, draft => {
    page(draft, "leistungen").sections[0].content.heading = "A";
  });
  write(base, draft => {
    page(draft, "kontakt").sections[0].content.heading = "B";
    draft.pages.push(newPage("von-b"));
  });
  write(afterA, draft => {
    page(draft, "leistungen").sections[0].content.heading = "A2";
  });
  write(base, draft => {
    draft.config.tagline = "C";
    draft.pages = draft.pages.filter(item => item.id !== "team");
  });
  assert.equal(heading(stored, "leistungen"), "A2");
  assert.equal(heading(stored, "kontakt"), "B");
  assert.equal(stored.config.tagline, "C");
  assert(ids(stored).includes("von-b") && !ids(stored).includes("team"));
  // B, still on the first state, now edits what A changed: that is a real conflict.
  const late = save(base, retitle(base, "leistungen", "B über A"), stored);
  assert.deepEqual(parts(late.conflicts), ["page:leistungen"]);
});

test("a base that does not fit never overwrites: every differing part collides", () => {
  const base = start();
  const stale: DraftSignatures = { v: 1, config: {}, modules: {}, pages: [], posts: [], templates: {} };
  const merged = mergeDraft({
    base: stale,
    ours: retitle(base, "kontakt", "Mein"),
    theirs: retitle(base, "team", "Dein"),
    sign: sha256,
  });
  assert.deepEqual(parts(merged.conflicts), ["page:kontakt", "page:team"]);
  assert.equal(merged.content, undefined);
  // Page ids that are not unique cannot be matched: the list is one part and collides as a whole.
  const twice = edit(base, draft => void draft.pages.push({ ...newPage("kontakt"), slug: "kontakt-2" }));
  const whole = save(base, twice, retitle(base, "team", "Dein"));
  assert.deepEqual(parts(whole.conflicts), ["pages"]);
});

test("a preference decides collisions part by part and keeps everything else", () => {
  const base = start();
  const ours = edit(base, draft => {
    page(draft, "kontakt").sections[0].content.heading = "Meine Fassung";
    page(draft, "team").sections[0].content.heading = "Nur ich";
  });
  const theirs = edit(base, draft => {
    page(draft, "kontakt").sections[0].content.heading = "Andere Fassung";
    page(draft, "ablauf").sections[0].content.heading = "Nur andere";
  });
  for (const [prefer, expected] of [
    ["ours", "Meine Fassung"],
    ["theirs", "Andere Fassung"],
  ] as const) {
    const merged = mergeDraft({ base: signDraft(base), ours, theirs, prefer });
    assert.deepEqual(parts(merged.conflicts), ["page:kontakt"], "the collision is still reported");
    assert.equal(heading(merged.content!, "kontakt"), expected);
    assert.equal(heading(merged.content!, "team"), "Nur ich");
    assert.equal(heading(merged.content!, "ablauf"), "Nur andere");
  }
});

test("the editor adopts a merged save: content, undo history and the next base", () => {
  const base = start();
  const step1 = retitle(base, "kontakt", "Kontakt 1");
  const submitted = retitle(step1, "kontakt", "Kontakt 2");
  const server = retitle(submitted, "leistungen", "Von anderen");
  const adopted = reconcileDraft({
    base: signDraft(submitted),
    ours: submitted,
    theirs: server,
    history: { past: [base, step1], future: [] },
  });
  assert.equal(adopted.clean, true, "nothing local is left to save");
  assert.deepEqual(adopted.conflicts, []);
  assert.deepEqual(adopted.base, signDraft(server));
  // Undo goes back through the own edits and never reverts the other person's change.
  assert.deepEqual(
    adopted.history.past.map(snapshot => [heading(snapshot, "kontakt"), heading(snapshot, "leistungen")]),
    [
      [heading(base, "kontakt"), "Von anderen"],
      ["Kontakt 1", "Von anderen"],
    ],
  );
  // Saving an undone state from the new base changes only the own page.
  const undone = save(server, adopted.history.past[1], server);
  assert.deepEqual([undone.conflicts, undone.adopted], [[], []]);
  assert.equal(heading(undone.content!, "leistungen"), "Von anderen");
  // Text typed while the save was under way stays and is still unsaved.
  const typed = retitle(submitted, "team", "Während des Speicherns");
  const later = reconcileDraft({ base: signDraft(submitted), ours: typed, theirs: server });
  assert.equal(later.clean, false);
  assert.equal(heading(later.content, "team"), "Während des Speicherns");
  assert.equal(heading(later.content, "leistungen"), "Von anderen");
  assert.deepEqual(later.conflicts, []);
});

test("typing into a part the merged save brought back keeps the text and reports the collision on the next save", () => {
  const base = start();
  const submitted = retitle(base, "kontakt", "Kontakt neu");
  const server = retitle(submitted, "leistungen", "Von anderen");
  const typed = retitle(submitted, "leistungen", "Gerade getippt");
  const result = reconcileDraft({ base: signDraft(submitted), ours: typed, theirs: server });
  assert.deepEqual(parts(result.conflicts), ["page:leistungen"]);
  assert.equal(heading(result.content, "leistungen"), "Gerade getippt", "unsaved text is never replaced unasked");
  // The base keeps the old fingerprint of that page only, so the server sees the collision instead of overwriting.
  const expected = signDraft(server);
  const old = signDraft(submitted).pages.find(([id]) => id === "leistungen")!;
  expected.pages = expected.pages.map(pair => (pair[0] === "leistungen" ? old : pair));
  assert.deepEqual(result.base, expected);
  const next = mergeDraft({ base: result.base, ours: result.content, theirs: server });
  assert.deepEqual(parts(next.conflicts), ["page:leistungen"]);
  // The same holds for a page that was deleted elsewhere, for one both added and for two different orders.
  const gone = edit(submitted, draft => {
    draft.pages = draft.pages.filter(item => item.id !== "leistungen");
  });
  const deleted = reconcileDraft({ base: signDraft(submitted), ours: typed, theirs: gone });
  assert.deepEqual(
    mergeDraft({ base: deleted.base, ours: deleted.content, theirs: gone }).conflicts.map(conflict => conflict.reason),
    ["deleted-there"],
  );
  const reversed = edit(submitted, draft => void draft.pages.reverse());
  const swapped = edit(submitted, draft => {
    [draft.pages[1], draft.pages[2]] = [draft.pages[2], draft.pages[1]];
  });
  const sorted = reconcileDraft({ base: signDraft(submitted), ours: swapped, theirs: reversed });
  assert.deepEqual(parts(sorted.conflicts), ["pages"]);
  assert.deepEqual(ids(sorted.content), ids(swapped));
  assert.deepEqual(parts(mergeDraft({ base: sorted.base, ours: sorted.content, theirs: reversed }).conflicts), [
    "pages",
  ]);
});

test("choosing a side for a collision keeps all other unsaved work", () => {
  const base = start();
  const ours = edit(base, draft => {
    page(draft, "kontakt").sections[0].content.heading = "Meine Fassung";
    page(draft, "team").sections[0].content.heading = "Nur ich";
  });
  const theirs = edit(base, draft => {
    page(draft, "kontakt").sections[0].content.heading = "Andere Fassung";
    page(draft, "ablauf").sections[0].content.heading = "Nur andere";
  });
  const history = { past: [base, retitle(base, "kontakt", "Zwischenstand")], future: [] };
  const other = reconcileDraft({ base: signDraft(base), ours, theirs, prefer: "theirs", history });
  assert.deepEqual(other.conflicts, []);
  assert.equal(heading(other.content, "kontakt"), "Andere Fassung");
  assert.equal(heading(other.content, "team"), "Nur ich");
  assert.equal(heading(other.content, "ablauf"), "Nur andere");
  assert.equal(other.clean, false, "the own change to another page is still to be saved");
  assert.deepEqual(other.base, signDraft(theirs));
  assert.deepEqual(
    other.history.past.map(snapshot => heading(snapshot, "kontakt")),
    ["Andere Fassung", "Andere Fassung"],
    "undo cannot bring back the discarded version by accident",
  );
  const mine = reconcileDraft({ base: signDraft(base), ours, theirs, prefer: "ours", history });
  assert.equal(heading(mine.content, "kontakt"), "Meine Fassung");
  assert.equal(heading(mine.content, "ablauf"), "Nur andere");
  assert.deepEqual(
    mine.history.past.map(snapshot => heading(snapshot, "kontakt")),
    ["Andere Fassung", "Zwischenstand"],
    "own steps stay; a step from before the own edit shows the stored version instead of reverting it",
  );
  // The following save writes exactly the own parts onto the stored draft.
  const saved = save(theirs, mine.content, theirs);
  assert.deepEqual([saved.conflicts, saved.adopted], [[], []]);
  assert.equal(heading(saved.content!, "kontakt"), "Meine Fassung");
  // Only colliding changes and nothing else: taking the other version leaves nothing to save.
  const only = reconcileDraft({
    base: signDraft(base),
    ours: retitle(base, "kontakt", "Meine Fassung"),
    theirs,
    prefer: "theirs",
  });
  assert.equal(only.clean, true);
});

test("messages name the parts once and count what does not fit", () => {
  const list = [
    { part: "page:a", kind: "page" as const, id: "a", title: "A" },
    { part: "config:theme", kind: "config" as const, id: "theme" },
    { part: "config:designVariant", kind: "config" as const, id: "designVariant" },
    { part: "post:p", kind: "post" as const, id: "p", title: "P" },
  ];
  assert.equal(draftPartLabels(list), "Seite „A“, Website-Einstellungen (Design), Beitrag „P“");
  assert.equal(draftPartLabels(list, undefined, 2), "Seite „A“, Website-Einstellungen (Design) und 1 weitere");
  const english = (message: string, values?: Record<string, string | number>) =>
    message.replace("Seite „{p1}“", "Page “{p1}”").replace("{p1}", String(values?.p1 ?? ""));
  assert.equal(draftPartLabel(list[0], english), "Page “A”");
  assert.match(
    draftConflictMessage([
      {
        part: "document",
        kind: "document",
        reason: "invalid",
        detail: "Seitenadressen dürfen nicht doppelt vorkommen.",
      },
    ]),
    /passen nicht zusammen\. Seitenadressen dürfen nicht doppelt vorkommen\.$/,
  );
});
