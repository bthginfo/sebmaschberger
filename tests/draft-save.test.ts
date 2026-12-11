import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fixture from "./fixtures/starter-content.json";
import { signDraft } from "../src/lib/draft-merge";
import type { BlogPost, CmsState, WebsiteContent } from "../src/lib/types";

// Saving the draft while somebody else saved: tested through the real admin route and the local store, with stand-ins
// for "server-only", next/headers (a cookie jar) and next/cache, in an empty temporary data directory (never .data).
// Edits to different parts are merged, the same part is a named conflict and nothing is written, the editor role keeps
// its limits on the merged result, and a save that slips in between is merged in a further attempt.

const repository = process.cwd();
const source = (file: string) => readFileSync(path.join(repository, file), "utf8");
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-draft-save-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
const stub = (name: string, code: string) => {
  writeFileSync(path.join(root, name), code);
  return pathToFileURL(path.join(root, name)).href;
};
const nextHeaders = stub(
  "next-headers.cjs",
  "const jar=globalThis.__draftCookies=new Map();exports.cookies=async()=>({has:name=>jar.has(name),get:name=>jar.has(name)?{name,value:jar.get(name)}:undefined,set:(name,value)=>{jar.set(name,value);},delete:name=>{jar.delete(name);}});exports.headers=async()=>new Headers();",
);
const nextCache = stub(
  "next-cache.cjs",
  "exports.unstable_cache=fn=>fn;exports.revalidateTag=()=>{};exports.revalidatePath=()=>{};",
);
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "server-only"
      ? { url: serverOnly, shortCircuit: true }
      : specifier === "next/headers"
        ? { url: nextHeaders, shortCircuit: true }
        : specifier === "next/cache"
          ? { url: nextCache, shortCircuit: true }
          : next(specifier, context),
});
process.chdir(root);
const jar = () => (globalThis as unknown as { __draftCookies: Map<string, string> }).__draftCookies;
const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const fingerprints = (draft: WebsiteContent) => signDraft(draft, sha256);

let route: typeof import("../src/app/api/admin/[...action]/route");
let db: typeof import("../src/lib/db");
let draftSave: typeof import("../src/lib/server/draft-save");
let owner = "";
let editor = "";

async function signIn(role: "owner" | "editor") {
  const { createSession, authConfig } = await import("../src/lib/auth");
  jar().clear();
  if (role === "owner") await createSession(await authConfig());
  else {
    const account = {
      login: role,
      name: "Redaktion",
      role,
      version: crypto.randomUUID(),
      changedAt: new Date().toISOString(),
      enabled: true,
      hash: "x",
    };
    await db.setRecord("staff-accounts", role, account);
    await createSession(account, role);
  }
  return jar().get("ws_admin_session")!;
}
async function call(method: "GET" | "PUT" | "POST", action: string, body: unknown, session: string) {
  jar().clear();
  jar().set("ws_admin_session", session);
  const response = await route[method](
    new Request("http://localhost/api/admin/" + action, {
      method,
      headers: { origin: "http://localhost", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return { status: response.status, body: await response.json() };
}
/** What an open editor holds: the state it loaded, as the browser received it. */
const load = async (session = owner): Promise<CmsState> =>
  (await call("GET", "bootstrap", undefined, session)).body.state;
/** A save from that state, with the fingerprints of the state it started from. */
const save = (from: CmsState, content: WebsiteContent, session = owner) =>
  call("PUT", "content", { content, revision: from.revision, base: fingerprints(from.draft) }, session);
function edit(state: CmsState, change: (draft: WebsiteContent) => void) {
  const draft = structuredClone(state.draft);
  change(draft);
  return draft;
}
const page = (content: WebsiteContent, id: string) => content.pages.find(item => item.id === id)!;
const heading = (content: WebsiteContent, id: string) => page(content, id).sections[0].content.heading;
const retitle = (state: CmsState, id: string, text: string) =>
  edit(state, draft => {
    page(draft, id).sections[0].content.heading = text;
  });
const post = (id: string): BlogPost => ({
  id,
  slug: id,
  title: "Beitrag " + id,
  excerpt: "",
  author: "Redaktion",
  date: "2026-12-01",
  updatedAt: "2026-12-01T10:00:00.000Z",
  status: "draft",
  sections: [],
  seo: { title: id, description: "" },
});

before(async () => {
  const { hashPassword } = await import("../src/lib/security");
  process.env.ADMIN_INITIAL_PASSWORD_HASH = await hashPassword("entwurf-test-passwort");
  db = await import("../src/lib/db");
  // The cases name pages of the starter's neutral content; a website's own content has other pages.
  const initial = await db.getState();
  await db.saveDraft(structuredClone(fixture) as unknown as WebsiteContent, initial.revision);
  route = await import("../src/app/api/admin/[...action]/route");
  draftSave = await import("../src/lib/server/draft-save");
  owner = await signIn("owner");
  editor = await signIn("editor");
});

test("two people save different pages: the second save is merged and answers with the combined draft", async () => {
  const a = await load();
  const b = await load();
  const first = await save(a, retitle(a, "leistungen", "Leistungen von A"));
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.merged, [], "nothing to take over: an ordinary save");
  const second = await save(b, retitle(b, "kontakt", "Kontakt von B"));
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.merged, [
    { part: "page:leistungen", kind: "page", id: "leistungen", title: "Leistungen" },
  ]);
  assert.equal(second.body.state.revision, a.revision + 2);
  const stored = (await db.getState()).draft;
  assert.equal(heading(stored, "leistungen"), "Leistungen von A");
  assert.equal(heading(stored, "kontakt"), "Kontakt von B");
  assert.deepEqual(second.body.state.draft, stored, "the answer is the stored, merged draft");
  // The answer is the next base: saving again from it is an ordinary save.
  const again = await save(second.body.state, retitle(second.body.state, "kontakt", "Kontakt von B, zweite Fassung"));
  assert.deepEqual([again.status, again.body.merged], [200, []]);
  // A stored draft is JSON: another key order (as Postgres JSONB returns it) is the same base.
  const reordered = JSON.parse(
    JSON.stringify(again.body.state.draft, (_key, value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).reverse())
        : value,
    ),
  ) as WebsiteContent;
  assert.deepEqual(fingerprints(reordered), fingerprints(again.body.state.draft));
});

test("the same page changed twice is a conflict that names the page and writes nothing", async () => {
  const a = await load();
  const b = await load();
  assert.equal((await save(a, retitle(a, "kontakt", "Fassung A"))).status, 200);
  const before = await db.getState();
  const refused = await save(
    b,
    edit(b, draft => {
      page(draft, "kontakt").sections[0].content.heading = "Fassung B";
      page(draft, "team").sections[0].content.heading = "Team von B";
    }),
  );
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body.conflicts, [
    { part: "page:kontakt", kind: "page", id: "kontakt", title: "Kontakt", reason: "changed" },
  ]);
  assert.match(
    refused.body.error,
    /^Nicht gespeichert, weil inzwischen auch an anderer Stelle geändert: Seite „Kontakt“\./,
  );
  assert.equal(refused.body.revision, before.revision);
  const after = await db.getState();
  assert.equal(after.revision, before.revision);
  assert.deepEqual(after.draft, before.draft, "no part of a refused save is written");
  // The same text on both sides is no conflict.
  const same = await save(
    b,
    edit(b, draft => {
      page(draft, "kontakt").sections[0].content.heading = "Fassung A";
      page(draft, "team").sections[0].content.heading = "Team von B";
    }),
  );
  assert.equal(same.status, 200);
  assert.equal(heading((await db.getState()).draft, "team"), "Team von B");
});

test("without fingerprints the revision decides as before; a malformed base is refused", async () => {
  const a = await load();
  const b = await load();
  assert.equal((await save(a, retitle(a, "ablauf", "Ablauf von A"))).status, 200);
  const strict = await call("PUT", "content", { content: retitle(b, "team", "x"), revision: b.revision }, owner);
  assert.equal(strict.status, 409);
  assert.equal(strict.body.conflicts, undefined);
  for (const base of [
    {},
    { ...fingerprints(b.draft), v: 2 },
    { ...fingerprints(b.draft), pages: [["home", "kein-hash"]] },
  ]) {
    const answer = await call("PUT", "content", { content: b.draft, revision: b.revision, base }, owner);
    assert.equal(answer.status, 400, JSON.stringify(base).slice(0, 60));
  }
  // Fingerprints that fit nothing can only collide, never overwrite.
  const wrong = fingerprints(b.draft);
  wrong.pages = wrong.pages.map(([id]) => [id, sha256(id)]);
  const before = await db.getState();
  const refused = await call(
    "PUT",
    "content",
    { content: retitle(b, "team", "x"), revision: b.revision, base: wrong },
    owner,
  );
  assert.equal(refused.status, 409);
  assert.deepEqual((await db.getState()).draft, before.draft);
});

test("parts that fit one by one but not together are refused with the reason", async () => {
  const a = await load();
  const b = await load();
  const added = (state: CmsState, id: string) =>
    edit(
      state,
      draft => void draft.pages.push({ ...structuredClone(page(draft, "team")), id, slug: "neue-seite", title: id }),
    );
  assert.equal((await save(a, added(a, "seite-a"))).status, 200);
  const before = await db.getState();
  const refused = await save(b, added(b, "seite-b"));
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body.conflicts, [
    { part: "document", kind: "document", reason: "invalid", detail: "Seitenadressen dürfen nicht doppelt vorkommen." },
  ]);
  assert.match(refused.body.error, /passen nicht zusammen\. Seitenadressen dürfen nicht doppelt vorkommen\./);
  assert.deepEqual((await db.getState()).draft, before.draft, "a document that fails validation is never written");
});

test("settings, posts, deletions and the order are merged; a deletion against an edit collides", async () => {
  const start = await load();
  const withPosts = await save(
    start,
    edit(start, draft => void (draft.posts = [post("eins"), post("zwei")])),
  );
  assert.equal(withPosts.status, 200);
  const a: CmsState = withPosts.body.state;
  const b = await load();
  const fromA = await save(
    a,
    edit(a, draft => {
      draft.config.tagline = "Neuer Leitsatz";
      draft.posts![0].excerpt = "Anriss von A";
      draft.pages = draft.pages.filter(item => item.id !== "seite-a");
    }),
  );
  assert.equal(fromA.status, 200);
  const fromB = await save(
    b,
    edit(b, draft => {
      draft.config.theme.primary = "#123456";
      draft.posts![1].excerpt = "Anriss von B";
      draft.posts!.push(post("drei"));
      const [home, ...rest] = draft.pages;
      draft.pages = [home, ...rest.reverse()];
    }),
  );
  assert.equal(fromB.status, 200);
  assert.deepEqual(fromB.body.merged.map((part: { part: string }) => part.part).sort(), [
    "config:tagline",
    "page:seite-a",
    "post:eins",
  ]);
  const stored = (await db.getState()).draft;
  assert.equal(stored.config.tagline, "Neuer Leitsatz");
  assert.equal(stored.config.theme.primary, "#123456");
  assert.deepEqual(
    stored.posts!.map(item => [item.id, item.excerpt]),
    [
      ["eins", "Anriss von A"],
      ["zwei", "Anriss von B"],
      ["drei", ""],
    ],
  );
  assert(!stored.pages.some(item => item.id === "seite-a"), "the page A deleted stays deleted");
  assert.deepEqual(
    stored.pages.map(item => item.id),
    [
      "home",
      ...b.draft.pages
        .filter(item => item.id !== "seite-a" && item.id !== "home")
        .map(item => item.id)
        .reverse(),
    ],
    "the order B chose",
  );
  // C deletes a page that D edits meanwhile.
  const c = await load();
  const d = await load();
  assert.equal((await save(d, retitle(d, "projekte", "Projekte von D"))).status, 200);
  const refused = await save(
    c,
    edit(c, draft => void (draft.pages = draft.pages.filter(item => item.id !== "projekte"))),
  );
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body.conflicts, [
    { part: "page:projekte", kind: "page", id: "projekte", title: "Projekte", reason: "deleted-here" },
  ]);
});

test("the editor role keeps its limits on the merged result", async () => {
  const mine = await load(editor);
  assert.deepEqual(mine.revisions, [], "editors get no version list");
  const theirs = await load(owner);
  // The owner changes settings and publishes nothing; the editor, still on the older state, edits a page.
  assert.equal(
    (
      await save(
        theirs,
        edit(theirs, draft => void (draft.config.tagline = "Leitsatz des Inhabers")),
      )
    ).status,
    200,
  );
  const merged = await save(mine, retitle(mine, "team", "Team der Redaktion"), editor);
  assert.equal(merged.status, 200);
  assert.deepEqual(
    merged.body.merged.map((part: { part: string }) => part.part),
    ["config:tagline"],
  );
  assert.deepEqual(merged.body.state.revisions, []);
  let stored = (await db.getState()).draft;
  assert.equal(
    stored.config.tagline,
    "Leitsatz des Inhabers",
    "the owner's setting is kept, not reverted by the older copy",
  );
  assert.equal(heading(stored, "team"), "Team der Redaktion");
  // Settings stay closed to the editor, with and without a merge.
  for (const from of [merged.body.state as CmsState, mine]) {
    const before = await db.getState();
    const refused = await save(
      from,
      edit(from, draft => void (draft.config.tagline = "Leitsatz der Redaktion")),
      editor,
    );
    assert.equal(refused.status, from === mine ? 409 : 403, "an older copy collides with the owner's change first");
    assert.deepEqual((await db.getState()).draft, before.draft);
  }
  const fresh = await load(editor);
  const owners = await load(owner);
  assert.equal((await save(owners, retitle(owners, "ablauf", "Ablauf des Inhabers"))).status, 200);
  const before = await db.getState();
  const design = await save(
    fresh,
    edit(fresh, draft => void (draft.config.theme.primary = "#abcdef")),
    editor,
  );
  assert.equal(design.status, 403, "a setting only the editor changed reaches the role check after the merge");
  assert.match(design.body.error, /Einstellungen bleiben dem Inhaber vorbehalten/);
  assert.deepEqual((await db.getState()).draft, before.draft);
  // The publication status of a post is the owner's: an editor's merged save cannot change it, in either direction.
  const published = await load(owner);
  assert.equal(
    (
      await save(
        published,
        edit(published, draft => void (draft.posts![0].status = "published")),
      )
    ).status,
    200,
  );
  const editing = await load(editor);
  const other = await load(owner);
  assert.equal((await save(other, retitle(other, "projekte", "Projekte des Inhabers"))).status, 200);
  const statuses = await save(
    editing,
    edit(editing, draft => {
      draft.posts![0].status = "draft";
      draft.posts![0].excerpt = "Anriss der Redaktion";
      draft.posts![1].status = "published";
      draft.posts!.push({ ...post("vier"), status: "published" });
    }),
    editor,
  );
  assert.equal(statuses.status, 200);
  stored = (await db.getState()).draft;
  assert.deepEqual(
    stored.posts!.map(item => [item.id, item.status]),
    [
      ["eins", "published"],
      ["zwei", "draft"],
      ["drei", "draft"],
      ["vier", "draft"],
    ],
  );
  assert.equal(stored.posts![0].excerpt, "Anriss der Redaktion");
  assert.equal(heading(stored, "projekte"), "Projekte des Inhabers");
});

test("a save that slips in between is merged in a further attempt; the write is a compare-and-swap", async () => {
  const a = await load();
  let reads = 0;
  const store = {
    getState: async () => {
      const state = await db.getState();
      // Another save lands after the first read and before the write.
      if (reads++ === 0) await db.saveDraft(retitle(state, "ueber-uns", "Über uns, dazwischen"), state.revision);
      return state;
    },
    saveDraft: db.saveDraft,
  };
  const incoming = retitle(a, "datenschutz", "Datenschutz von A");
  const result = await draftSave.saveMergedDraft({ incoming, base: fingerprints(a.draft) }, store);
  assert.equal(reads, 2, "the refused write led to exactly one further attempt");
  assert.equal(result.state.revision, a.revision + 2);
  assert.deepEqual(
    result.adopted.map(part => part.part),
    ["page:ueber-uns"],
  );
  let stored = (await db.getState()).draft;
  assert.equal(heading(stored, "ueber-uns"), "Über uns, dazwischen");
  assert.equal(heading(stored, "datenschutz"), "Datenschutz von A");
  // A save that slips in and touches the same page is the named conflict of the next attempt.
  const b = await load();
  reads = 0;
  await assert.rejects(
    draftSave.saveMergedDraft(
      { incoming: retitle(b, "impressum", "Impressum von B"), base: fingerprints(b.draft) },
      {
        getState: async () => {
          const state = await db.getState();
          if (reads++ === 0) await db.saveDraft(retitle(state, "impressum", "Impressum, dazwischen"), state.revision);
          return state;
        },
        saveDraft: db.saveDraft,
      },
    ),
    (error: Error & { status?: number; conflicts?: { part: string }[] }) =>
      error instanceof draftSave.DraftConflictError &&
      error.status === 409 &&
      error.conflicts?.[0].part === "page:impressum",
  );
  assert.equal(heading((await db.getState()).draft, "impressum"), "Impressum, dazwischen");
  // Writers that never stop: after a few attempts the save gives up without writing; the editor may simply try again.
  const c = await load();
  let attempts = 0;
  await assert.rejects(
    draftSave.saveMergedDraft(
      { incoming: retitle(c, "team", "Team von C"), base: fingerprints(c.draft) },
      {
        getState: async () => {
          const state = await db.getState();
          attempts++;
          await db.saveDraft(retitle(state, "ablauf", "Ablauf " + attempts), state.revision);
          return state;
        },
        saveDraft: db.saveDraft,
      },
    ),
    (error: Error & { status?: number }) => error.status === 503,
  );
  assert.equal(attempts, 4);
  stored = (await db.getState()).draft;
  assert.notEqual(heading(stored, "team"), "Team von C");
  assert.equal(heading(stored, "ablauf"), "Ablauf 4");
});

test("publishing stays strict: exactly the reviewed revision, also after a merged save", async () => {
  const reviewed = await load();
  const other = await load();
  assert.equal((await save(other, retitle(other, "kontakt", "Kontakt, nach der Prüfung"))).status, 200);
  const refused = await call("POST", "publish", { revision: reviewed.revision }, owner);
  assert.equal(refused.status, 409);
  // The published version is still the website's own first import; it may not have this page at all.
  const before = (await db.getState()).published.pages.find(item => item.id === "kontakt");
  assert.notEqual(before?.sections[0]?.content.heading, "Kontakt, nach der Prüfung");
  const current = await load();
  const published = await call("POST", "publish", { revision: current.revision }, owner);
  assert.equal(published.status, 200);
  assert.equal(heading(published.body.state.published, "kontakt"), "Kontakt, nach der Prüfung");
  assert.equal((await call("POST", "publish", { revision: current.revision }, editor)).status, 403);
});

test("the writers of the draft: only the editor's save merges, everything that replaces or publishes stays strict", () => {
  const api = source("src/app/api/admin/[...action]/route.ts");
  // The merge is used in exactly one place, and only with the fingerprints of the base.
  assert.equal(api.match(/saveMergedDraft\(/g)?.length, 1);
  assert.match(api, /if \(base\) \{[\s\S]*?saveMergedDraft\(\{ incoming, base, editor: role === "editor" \}\)/);
  assert.match(
    api,
    /if \(error instanceof DraftConflictError\)\s*return json\(\{ error: error\.message, conflicts: error\.conflicts, revision: error\.revision \}, 409\);/,
  );
  // Publishing, restoring a version, publishing a post and the shop switch compare the revision and take no base.
  for (const action of [
    'action === "publish"',
    'action === "restore"',
    'action.startsWith("blog/")',
    'action === "commerce-visibility"',
  ]) {
    const block = api.slice(api.indexOf(action), api.indexOf("\n  }\n", api.indexOf(action)));
    assert.match(block, /revision: revisionSchema/, action);
    assert.doesNotMatch(block, /draftBaseSchema|saveMergedDraft/, action);
  }
  const database = source("src/lib/db.ts");
  assert.equal(
    database.match(/revision !== revision\)/g)?.length,
    3,
    "saveDraft, publish and saveSnapshots compare the revision locally",
  );
  assert.doesNotMatch(database, /draft-merge|draft-save/, "the storage layer stays a plain compare-and-swap");
  // AI agents and assistant actions patch the stored draft at the revision they read.
  const agents = source("src/lib/server/agents/store.ts");
  assert.equal(agents.match(/state\.revision !== input\.baseRevision/g)?.length, 2);
  assert.match(source("src/lib/server/assistant/workspace-next-actions.ts"), /if \(state\.revision !== revision\)/);
  // The editor sends the fingerprints with every save and reconciles its content and undo history with the answer.
  const app = source("src/components/admin/admin-app.tsx");
  assert.equal(app.match(/"\/api\/admin\/content"/g)?.length, 1, "every save of the draft goes through storeDraft");
  assert.match(
    app,
    /if \(next\.state\.draft !== dataRef\.current\?\.state\.draft\) baseRef\.current = signDraft\(next\.state\.draft\);/,
  );
  assert.match(
    app,
    /const base = baseRef\.current \? await hashSignatures\(baseRef\.current\)\.catch\(\(\) => undefined\) : undefined;/,
  );
  assert.match(
    app,
    /const next = reconcileDraft\(\{\s*base: signDraft\(submitted\),\s*ours: current,\s*theirs: result\.state\.draft,\s*history: history\.current,\s*\}\);/,
  );
  assert.match(app, /if \(unsaved \|\| editing\) return;/, "unsaved work is no conflict before a save says so");
  assert.doesNotMatch(
    app,
    /window\.location\.reload\(\);\s*\}\}\s*>\s*\{adminText\("Aktuellen Stand laden"\)/,
    "the conflict notice no longer discards the session",
  );
  assert.match(app, /<DraftConflictNotice\s+conflicts=\{conflictParts\}/);
});

test("every text of the merge notice and the conflict notice has an English version", async () => {
  const { adminCoreEnglish } = await import("../src/lib/admin-i18n/core.en");
  const { adminModuleEnglish } = await import("../src/lib/admin-i18n/modules.en");
  const english = { ...adminModuleEnglish, ...adminCoreEnglish };
  const texts = new Set<string>();
  const collect = (file: string, pattern: RegExp) => {
    for (const match of source(file).matchAll(pattern)) texts.add(match[1]);
  };
  collect("src/components/admin/draft-conflict-notice.tsx", /\bt\(\s*"((?:[^"\\]|\\.)+)"/g);
  collect("src/lib/draft-merge.ts", /\bt\(\s*"((?:[^"\\]|\\.)+)"/g);
  collect("src/lib/draft-merge.ts", /^  "?[\w-]+"?: "([^"]+)",$/gm);
  for (const text of [
    "Nicht gespeichert, weil inzwischen auch an anderer Stelle geändert: {p1}",
    "Der Entwurf wurde zwischenzeitlich geändert. Übernehmen Sie den aktuellen Stand, bevor Sie weiter speichern.",
    "Gespeichert. Inzwischen an anderer Stelle gespeicherte Änderungen wurden übernommen: {p1}",
    "Sie sehen jetzt den aktuellen Stand.",
    "Der aktuelle Stand wurde übernommen. Ihre ungespeicherten Änderungen sind erhalten; speichern Sie den Entwurf, um sie zu sichern.",
    "Der Entwurf wird gerade an mehreren Stellen gespeichert. Bitte speichern Sie in einem Moment erneut.",
    "Module",
  ]) {
    assert(
      source("src/components/admin/admin-app.tsx").includes(text) ||
        source("src/lib/server/draft-save.ts").includes(text) ||
        source("src/lib/draft-merge.ts").includes(text),
      text,
    );
    texts.add(text);
  }
  assert(texts.size > 25, String(texts.size));
  const missing = [...texts].filter(text => !Object.hasOwn(english, text));
  assert.deepEqual(missing, []);
});
