import test, { before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

// The Presentation Studio is an optional module, off by default. Tested through the real API routes with stand-ins for
// "server-only", next/headers (a cookie jar) and next/cache, and an empty temporary data directory (never .data):
// switched off there is no route; switched on, owners and the editorial team create and save presentations, saves on an
// older revision merge slide by slide, the same slide changed twice becomes a conflict, rights per presentation hold,
// share links expire into view or edit rights, and the studio document is sandboxed and framed only by the website.

const repository = process.cwd();
const root = mkdtempSync(path.join(tmpdir(), "ws-presentation-studio-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
process.env.WS_LOCAL_DATA_DIR = root;
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const stub = (name: string, code: string) => {
  writeFileSync(path.join(root, name), code);
  return pathToFileURL(path.join(root, name)).href;
};
const nextHeaders = stub(
  "next-headers.cjs",
  "const jar=globalThis.__presentationCookies=new Map();exports.cookies=async()=>({has:name=>jar.has(name),get:name=>jar.has(name)?{name,value:jar.get(name)}:undefined,set:(name,value)=>{jar.set(name,value);},delete:name=>{jar.delete(name);}});exports.headers=async()=>new Map();",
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
const source = (file: string) => readFileSync(path.join(repository, file), "utf8");
const jar = () => (globalThis as unknown as { __presentationCookies: Map<string, string> }).__presentationCookies;

type Route = {
  GET: (request: Request) => Promise<Response>;
  POST: (request: Request) => Promise<Response>;
  PUT: (request: Request) => Promise<Response>;
  PATCH: (request: Request) => Promise<Response>;
  DELETE: (request: Request) => Promise<Response>;
};
let admin: Route;
let shared: Route;
let studio: { GET: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response> };
let db: typeof import("../src/lib/db");
let owner = "";
let editor = "";

async function signIn(role: "owner" | "editor" | "shop") {
  const { createSession, authConfig } = await import("../src/lib/auth");
  jar().clear();
  if (role === "owner") await createSession(await authConfig());
  else {
    const account = {
      login: role,
      name: role === "editor" ? "Redaktion" : "Shop",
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
async function setModule(enabled: boolean) {
  const state = await db.getState();
  const draft = structuredClone(state.draft);
  draft.config.modules = { ...draft.config.modules, presentationStudio: { enabled } };
  await db.saveDraft(draft, state.revision);
}
type Call = { status: number; headers: Headers; body: any };
async function call(
  route: Route,
  method: string,
  pathname: string,
  body?: unknown,
  options: { origin?: string; session?: string; cookies?: Record<string, string> } = {},
): Promise<Call> {
  const headers: Record<string, string> = { origin: options.origin ?? "http://localhost" };
  if (body !== undefined) headers["content-type"] = "application/json";
  jar().clear();
  if (options.session) jar().set("ws_admin_session", options.session);
  for (const [name, value] of Object.entries(options.cookies ?? {})) jar().set(name, value);
  const response = await (route as unknown as Record<string, (request: Request) => Promise<Response>>)[method](
    new Request("http://localhost" + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  const type = response.headers.get("content-type") ?? "";
  return {
    status: response.status,
    headers: response.headers,
    body: type.includes("json") ? await response.json() : await response.text(),
  };
}

before(async () => {
  const { hashPassword } = await import("../src/lib/security");
  process.env.ADMIN_INITIAL_PASSWORD_HASH = await hashPassword("presentation-test-passwort");
  db = await import("../src/lib/db");
  await db.getState();
  admin = (await import("../src/app/api/admin/presentations/[[...operation]]/route")) as unknown as Route;
  shared = (await import("../src/app/api/presentations/shared/[[...operation]]/route")) as unknown as Route;
  studio = await import("../src/app/api/presentations/studio/[id]/route");
  owner = await signIn("owner");
  editor = await signIn("editor");
});

test("the module is off by default: no API, no studio document, no navigation entry", async () => {
  const { seedContent } = await import("../src/data/seed");
  const { presentationStudioEnabledIn } = await import("../src/lib/presentations/enabled");
  const { workspaceViewVisible } = await import("../src/lib/team/permissions");
  assert.equal(
    presentationStudioEnabledIn(seedContent.config),
    false,
    "new websites start without the Presentation Studio",
  );
  assert.equal((await call(admin, "GET", "/api/admin/presentations", undefined, { session: owner })).status, 404);
  assert.equal(workspaceViewVisible("owner", "presentations", {}, {}), false);
  assert.equal(workspaceViewVisible("owner", "presentations", {}, { presentationStudio: { enabled: true } }), true);
  assert.equal(workspaceViewVisible("editor", "presentations", {}, { presentationStudio: { enabled: true } }), true);
  assert.equal(workspaceViewVisible("shop", "presentations", {}, { presentationStudio: { enabled: true } }), false);
  const { projectPublicSiteConfig } = await import("../src/lib/public-projection");
  const config = structuredClone(seedContent.config);
  config.modules = { ...config.modules, presentationStudio: { enabled: true } };
  assert.equal(
    projectPublicSiteConfig(config).modules?.presentationStudio,
    undefined,
    "the switch never reaches public pages",
  );
});

test("switched on: create, merge slide by slide, conflicts, versions, rights and the sandboxed studio document", async () => {
  await setModule(true);
  const shop = await signIn("shop");
  assert.equal((await call(admin, "GET", "/api/admin/presentations", undefined, { session: shop })).status, 403);
  assert.equal(
    (
      await call(
        admin,
        "POST",
        "/api/admin/presentations",
        { title: "X", source: "blank" },
        { session: owner, origin: "https://evil.example" },
      )
    ).status,
    403,
  );
  const created = await call(
    admin,
    "POST",
    "/api/admin/presentations",
    { title: "Kundentermin", source: "start", lang: "de" },
    { session: owner },
  );
  assert.equal(created.status, 201);
  const id = created.body.presentation.id as string;
  assert.equal(created.body.presentation.slides, 6);
  // Every slide has an id: the merge works slide by slide.
  const base = created.body.presentation.script as string;
  assert.equal((base.match(/^id: s-[a-z0-9]{5}$/gm) ?? []).length, 6);
  // The editorial team changes the agenda, the owner (still on revision 1) the closing slide: both survive.
  const a = await call(
    admin,
    "PUT",
    "/api/admin/presentations/item",
    { id, base: 1, script: base.replace("title: Ablauf", "title: Ablauf heute"), assets: [] },
    { session: editor },
  );
  assert.deepEqual([a.status, a.body.revision], [200, 2]);
  const b = await call(
    admin,
    "PUT",
    "/api/admin/presentations/item",
    { id, base: 1, script: base.replace("title: Danke.", "title: Vielen Dank."), assets: [] },
    { session: owner },
  );
  assert.equal(b.status, 200);
  assert.match(b.body.merged, /Ablauf heute/);
  assert.match(b.body.merged, /Vielen Dank/);
  // The same slide on both sides: a conflict, and nothing is stored until it is decided.
  const c = await call(
    admin,
    "PUT",
    "/api/admin/presentations/item",
    { id, base: 1, script: base.replace("title: Ablauf", "title: Ablauf morgen"), assets: [] },
    { session: owner },
  );
  assert.equal(c.status, 409);
  assert.equal(c.body.reason, "slides");
  assert.equal(c.body.conflicts.length, 1);
  const keep = await call(
    admin,
    "PUT",
    "/api/admin/presentations/item",
    {
      id,
      base: 1,
      script: base.replace("title: Ablauf", "title: Ablauf morgen"),
      assets: [],
      resolve: { expect: c.body.revision, choices: { [c.body.conflicts[0].id]: "both" } },
    },
    { session: owner },
  );
  assert.equal(keep.status, 200);
  assert.match(keep.body.merged, /Ablauf heute[\s\S]*Ablauf morgen/);
  // Scripts with JavaScript in HTML are refused; AI answers with prose and code fences are tidied.
  assert.equal(
    (
      await call(
        admin,
        "POST",
        "/api/admin/presentations",
        {
          title: "X",
          source: "script",
          script: "---\ntitle: X\n---\nlayout: bullets\ntitle: <img src=x onerror=alert(1)>",
        },
        { session: owner },
      )
    ).status,
    422,
  );
  const ai = await call(
    admin,
    "POST",
    "/api/admin/presentations",
    {
      title: "KI",
      source: "ai",
      script: "Hier:\n```\n---\ntitle: Aus der KI\nlang: de\n---\nlayout: titel\ntitle: Hallo\n```\nViel Erfolg!",
    },
    { session: editor },
  );
  assert.equal(ai.status, 201);
  assert.equal(ai.body.presentation.title, "KI");
  assert.match(ai.body.presentation.script, /^layout: title$/m);
  // Versions: the first state, the editor's save (another person), restore keeps the replaced state.
  const versions = await call(admin, "GET", `/api/admin/presentations/versions?id=${id}`, undefined, {
    session: owner,
  });
  assert(versions.body.versions.some((version: { kind: string }) => version.kind === "created"));
  const first = versions.body.versions.find((version: { kind: string }) => version.kind === "created");
  const current = (await call(admin, "GET", `/api/admin/presentations/item?id=${id}`, undefined, { session: owner }))
    .body.presentation;
  const restored = await call(
    admin,
    "POST",
    "/api/admin/presentations/restore",
    { id, version: first.id, base: current.revision },
    { session: owner },
  );
  assert.equal(restored.status, 200);
  assert.equal(restored.body.script, base);
  // Rights: only who manages a presentation deletes it; restricted presentations disappear for others.
  assert.equal(
    (await call(admin, "DELETE", "/api/admin/presentations", { id, confirm: "Kundentermin" }, { session: editor }))
      .status,
    403,
  );
  assert.equal(
    (
      await call(
        admin,
        "PATCH",
        "/api/admin/presentations/access",
        { id, restricted: true, members: {} },
        { session: owner },
      )
    ).status,
    200,
  );
  assert.equal(
    (await call(admin, "GET", `/api/admin/presentations/item?id=${id}`, undefined, { session: editor })).status,
    404,
  );
  assert.equal(
    (
      await call(
        admin,
        "PATCH",
        "/api/admin/presentations/access",
        { id, restricted: true, members: { "staff:editor": "view" } },
        { session: owner },
      )
    ).status,
    200,
  );
  assert.equal(
    (await call(admin, "GET", `/api/admin/presentations/item?id=${id}`, undefined, { session: editor })).body
      .presentation.role,
    "view",
  );
  assert.equal(
    (
      await call(
        admin,
        "PUT",
        "/api/admin/presentations/item",
        { id, base: restored.body.revision, script: base, assets: [] },
        { session: editor },
      )
    ).status,
    403,
  );
  // Comments with a mention of the editor count for the editor only.
  assert.equal(
    (
      await call(
        admin,
        "POST",
        "/api/admin/presentations/comments",
        { id, slide: "s-x", text: "Bitte prüfen", mentions: ["staff:editor"] },
        { session: owner },
      )
    ).status,
    201,
  );
  const list = await call(admin, "GET", "/api/admin/presentations", undefined, { session: editor });
  assert.equal(list.body.presentations.find((entry: { id: string }) => entry.id === id).mentions, 1);
  // The studio document: sandboxed by its own CSP, framed by this website only, never cached, the deck inside.
  jar().clear();
  jar().set("ws_admin_session", owner);
  const doc = await studio.GET(new Request(`http://localhost/api/presentations/studio/${id}`), {
    params: Promise.resolve({ id }),
  });
  const html = await doc.text();
  assert.equal(doc.status, 200);
  assert.match(
    doc.headers.get("content-security-policy") ?? "",
    /script-src 'sha256-[^']+' 'unsafe-eval';[\s\S]*connect-src 'none'[\s\S]*frame-ancestors 'self'; sandbox allow-scripts allow-popups allow-modals allow-downloads$/,
  );
  assert.equal(doc.headers.get("cache-control"), "private, no-store");
  assert.match(
    html,
    /"host":\{"origin":"http:\/\/localhost","rev":\d+,"readonly":false,"media":true,"ai":\{"connected":false,"manage":true,"site":"[^"]+","download":true\}\}/,
  );
  assert.match(html, /Kundentermin/);
  // Script export as Markdown with a fenced script that tidyScript reads back.
  const md = await call(admin, "GET", `/api/admin/presentations/export?id=${id}&format=md`, undefined, {
    session: owner,
  });
  assert.match(md.headers.get("content-disposition") ?? "", /attachment; filename="kundentermin\.md"/);
  const { validateDeck } = await import("../src/lib/presentations/validate");
  assert.equal(validateDeck(md.body).slides, 6);
});

test("share links: secret only in the fragment, httpOnly cookie, view links cannot save, revoked links stop at once", async () => {
  await setModule(true);
  const created = await call(
    admin,
    "POST",
    "/api/admin/presentations",
    { title: "Geteilt", source: "start", lang: "de" },
    { session: owner },
  );
  const id = created.body.presentation.id as string;
  const view = await call(
    admin,
    "POST",
    "/api/admin/presentations/links",
    { id, role: "view", name: "Kundin", days: 7 },
    { session: owner },
  );
  assert.equal(view.status, 201);
  assert.match(view.body.path, new RegExp(`^/praesentation/zugang#${id}\\.[A-Za-z0-9_-]{43}$`));
  const token = view.body.path.split("#")[1];
  const redeemed = await call(shared, "POST", "/api/presentations/shared/access", { token });
  assert.equal(redeemed.status, 200);
  const cookie = /ws_presentation_[a-f0-9]{32}=([^;]+);[^]*HttpOnly[^]*SameSite=strict/i.exec(
    redeemed.headers.get("set-cookie") ?? "",
  );
  assert(cookie, redeemed.headers.get("set-cookie") ?? "");
  const name = `ws_presentation_${id.replace(/-/g, "")}`;
  const item = await call(shared, "GET", `/api/presentations/shared/item?id=${id}`, undefined, {
    cookies: { [name]: cookie[1] },
  });
  assert.equal(item.body.presentation.role, "view");
  assert.deepEqual(item.body.presentation.access.members, {}, "guests see no team members");
  const script = item.body.presentation.script as string;
  assert.equal(
    (
      await call(
        shared,
        "PUT",
        "/api/presentations/shared/item",
        { id, base: 1, script, assets: [] },
        { cookies: { [name]: cookie[1] } },
      )
    ).status,
    403,
  );
  jar().clear();
  jar().set(name, cookie[1]);
  const doc = await studio.GET(new Request(`http://localhost/api/presentations/studio/${id}`), {
    params: Promise.resolve({ id }),
  });
  const guestHtml = await doc.text();
  assert.match(guestHtml, /"readonly":true,"media":false\}/, 'share pages get no "Mit KI" offers of the CMS');
  const links = await call(admin, "GET", `/api/admin/presentations/links?id=${id}`, undefined, { session: owner });
  assert.equal(links.body.links[0].hash, undefined, "only the hash is stored, and it never leaves the server");
  await call(
    admin,
    "DELETE",
    "/api/admin/presentations/links",
    { id, link: links.body.links[0].id },
    { session: owner },
  );
  assert.equal(
    (
      await call(shared, "GET", `/api/presentations/shared/item?id=${id}`, undefined, {
        cookies: { [name]: cookie[1] },
      })
    ).status,
    404,
  );
  // An edit link saves with the guest's name in the history.
  const edit = await call(
    admin,
    "POST",
    "/api/admin/presentations/links",
    { id, role: "edit", name: "Agentur", days: 1 },
    { session: owner },
  );
  const editToken = edit.body.path.split("#")[1];
  const editCookie = /=([^;]+);/.exec(
    (await call(shared, "POST", "/api/presentations/shared/access", { token: editToken })).headers.get("set-cookie") ??
      "",
  )![1];
  const saved = await call(
    shared,
    "PUT",
    "/api/presentations/shared/item",
    { id, base: 1, script: script.replace("title: Ablauf", "title: Ablauf (Agentur)"), assets: [] },
    { cookies: { [name]: editCookie } },
  );
  assert.equal(saved.status, 200);
  const after = await call(admin, "GET", `/api/admin/presentations/item?id=${id}`, undefined, { session: owner });
  assert.equal(after.body.presentation.updatedBy.name, "Agentur (Link)");
  assert.equal(
    (await call(shared, "POST", "/api/presentations/shared/access", { token: `${id}.${"x".repeat(43)}` })).status,
    404,
  );
});

test("slide operations and outlines of the MCP tools keep the other slides and their ids", async () => {
  const { applySlideOperations, scriptFromOutline, catalogue, layoutCatalogue, elementCatalogue } =
    await import("../src/lib/presentations/agent");
  const { deckFacts, normalizeScript } = await import("../src/lib/presentations/merge");
  const script = normalizeScript(
    scriptFromOutline({
      title: "Q4",
      slides: [
        { layout: "title", title: "Q4" },
        { title: "Ergebnisse", items: [{ title: "A" }, { title: "B" }] },
        { layout: "closing", title: "Danke." },
      ],
    }),
  ).script;
  const before = deckFacts(script).outline;
  assert.deepEqual(
    before.map(slide => slide.layout),
    ["title", "cards", "closing"],
  );
  const next = applySlideOperations(script, {
    replace: [
      { id: before[1].id, script: "layout: stats\ntitle: Drei Zahlen.\nitems:\n  - value: 42 %\n    label: mehr" },
    ],
    insert: [{ after: before[1].id, script: "layout: statement\ntitle: Kernaussage." }],
    move: [{ id: before[2].id, after: null }],
  });
  const after = deckFacts(next).outline;
  assert.deepEqual(
    after.map(slide => slide.layout),
    ["closing", "title", "stats", "statement"],
  );
  assert.equal(after[0].id, before[2].id);
  assert.equal(after[2].id, before[1].id, "a replaced slide keeps its id");
  assert.throws(() => applySlideOperations(script, { remove: ["s-nicht"] }), /gibt es nicht/);
  assert.equal(layoutCatalogue().length, 58);
  assert(elementCatalogue().length >= 70);
  assert.equal(
    (catalogue({ kind: "templates", id: "roadmap" }) as { template: { layout: string } }).template.layout,
    "roadmap",
  );
});

test("layout variety: the CMS check, the outline default and the AI guide follow the same rule", async () => {
  const { validateDeck, layoutVariety, LAYOUT_GROUPS, STRUCTURE_LAYOUTS } =
    await import("../src/lib/presentations/validate");
  const { scriptFromOutline } = await import("../src/lib/presentations/agent");
  const { deckFacts, normalizeScript } = await import("../src/lib/presentations/merge");
  const { LAYOUT_NAMES } = await import("../src/lib/presentation-studio/deck-format.mjs");
  const grouped = [...Object.values(LAYOUT_GROUPS).flat(), ...STRUCTURE_LAYOUTS];
  assert.deepEqual([...grouped].sort(), [...LAYOUT_NAMES].sort(), "every layout in exactly one group");
  const codes = (layouts: string[]) => layoutVariety(layouts).map(check => check.code);
  // Eight card slides: twice in a row (three named, the rest counted), too often, too few different layouts.
  const monotone = ["title", "cards", "cards", "cards", "cards", "cards", "cards", "closing"];
  assert.deepEqual(codes(monotone), [
    "layout-twice",
    "layout-twice",
    "layout-twice",
    "layout-twice",
    "layout-overused",
    "layout-variety",
  ]);
  assert.match(
    layoutVariety(monotone)[0].message,
    /Folie 2 und 3: zweimal „cards“ hintereinander – eine davon anders, z\. B\. „bullets“, „areas“, „textcols“/,
  );
  // A varied deck passes; chapters, custom scenes and the frame do not count.
  assert.deepEqual(
    codes([
      "title",
      "agenda",
      "chapter",
      "cards",
      "stats",
      "process",
      "chapter",
      "compare",
      "cards",
      "statement",
      "custom",
      "custom",
      "timeline",
      "closing",
    ]),
    [],
  );
  // Above 16 slides a layout may appear slides ÷ 8 times: 17 slides allow three.
  const long = [
    "title",
    "cards",
    "stats",
    "cards",
    "process",
    "cards",
    "compare",
    "timeline",
    "statement",
    "orbit",
    "kpi",
    "phases",
    "quote",
    "table",
    "roadmap",
    "summary",
    "closing",
  ];
  assert.deepEqual(codes(long), []);
  assert.deepEqual(codes([...long.slice(0, 16), "cards", "closing"]), ["layout-overused"]);
  const deck = `---\ntitle: T\nlang: de\n---\n\n${monotone.map(layout => `layout: ${layout}\ntitle: Folie.\nnotes: |\n  Text.`).join("\n\n---\n\n")}\n`;
  const checked = validateDeck(deck);
  assert.equal(checked.ok, true, "variety warns, it never blocks a save");
  assert(checked.issues.some(issue => issue.code === "layout-variety" && issue.severity === "warning"));
  // An outline without layouts alternates list layouts instead of six card slides.
  const outline = scriptFromOutline({
    title: "T",
    slides: Array.from({ length: 6 }, (_, i) => ({
      title: `Punkt ${i + 1}.`,
      items: [{ title: "A" }, { title: "B" }, { title: "C" }],
    })),
  });
  const layouts = deckFacts(normalizeScript(outline).script).outline.map(slide => slide.layout);
  assert.deepEqual(layouts, ["cards", "bullets", "areas", "textcols", "cards", "bullets"]);
  // The Python check in the AI guide uses the same groups and gives the same verdicts.
  const guide = readFileSync(path.join(repository, "src/lib/presentation-studio/kit/guide/00-ki-anleitung.md"), "utf8");
  const python = guide.match(/^GRUPPEN = \{[\s\S]*?^GLIEDERUNG = .*$/m)?.[0] ?? "";
  const groups = Object.fromEntries(
    [...python.matchAll(/^ {4}'([^']+)': \[([^\]]*)\],$/gm)].map(match => [
      match[1],
      [...match[2].matchAll(/'([a-z]+)'/g)].map(name => name[1]),
    ]),
  );
  assert.deepEqual(groups, LAYOUT_GROUPS);
  assert.deepEqual([...python.matchAll(/'([a-z]+)'/g)].map(match => match[1]).slice(-STRUCTURE_LAYOUTS.length), [
    ...STRUCTURE_LAYOUTS,
  ]);
  const check = guide.match(/^def abwechslung\(namen\):[\s\S]*?^    return hinweise$/m)?.[0] ?? "";
  assert(check, "abwechslung() in the guide");
  const { spawnSync } = await import("node:child_process");
  const run = spawnSync(
    "python3",
    [
      "-I",
      "-c",
      `${python}\n${check}\nimport json, sys\nfor namen in json.load(sys.stdin):\n    print(len(abwechslung(namen)))`,
    ],
    { input: JSON.stringify([monotone, long, [...long.slice(0, 16), "cards", "closing"]]), encoding: "utf8" },
  );
  if (run.error) return; // no Python on this machine: the groups above are still compared
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.stdout.trim().split("\n").map(Number), [6, 0, 1]);
});

test("every AI way knows all layouts and all 155 templates: studio prompt, CMS prompt, offline file and MCP", async () => {
  const { readKit } = await import("../src/lib/presentation-studio/kit-files.mjs");
  const { composeStudio, renderGuide, normalizeBrand } = await import("../src/lib/presentation-studio/compose.mjs");
  const { readBrand } = await import("../src/lib/presentation-studio/kit-files.mjs");
  const { LAYOUT_NAMES } = await import("../src/lib/presentation-studio/deck-format.mjs");
  const { aiPromptParts, guideSections } = await import("../src/lib/presentations/agent");
  const kit = readKit();
  const ids = kit.library.flatMap(category => category.templates.map(template => template.id));
  assert.equal(ids.length, 155);
  const missing = (text: string, names: readonly string[]) => names.filter(name => !text.includes(`\`${name}\``));
  // The short guide names every layout (custom only as the one that needs the full guide).
  for (const short of [kit.guide.shortDe, kit.guide.shortEn]) assert.deepEqual(missing(short, LAYOUT_NAMES), []);
  // „Mit KI“ in the studio copies the short guide with the directory of all templates, in both languages.
  const html = composeStudio({ kit, brand: readBrand(), data: { id: "test" } }).html;
  const kitData = JSON.parse(
    html.match(/<script type="application\/json" id="kn-kit">([\s\S]*?)<\/script>/)![1].replace(/<\\\//g, "</"),
  );
  for (const lang of ["de", "en"] as const)
    assert.deepEqual(missing(kitData.aiShort[lang], ids), [], `studio prompt ${lang}`);
  assert.match(
    kitData.aiShort.de,
    /`textseite-initiale` \(prose · columns: 2 · dropcap: yes\)/,
    "the directory names the options that make a template",
  );
  // The CMS dialog „Neue Präsentation → Mit KI“ uses the same parts.
  for (const lang of ["de", "en"] as const)
    assert.deepEqual(missing((await aiPromptParts(lang)).short, ids), [], `CMS prompt ${lang}`);
  // The offline file lists them at the end of its first part; over MCP the overview points to presentation_catalog.
  assert.deepEqual(missing(renderGuide(kit, normalizeBrand(readBrand())).split(/^# 01/m)[0], ids), []);
  const [overview, design, format, custom] = await guideSections(["overview", "design", "format", "custom"]);
  assert.match(design.markdown, /^# 01 · /);
  assert.match(format.markdown, /^# 02 · /);
  assert.match(custom.markdown, /^# 05 · /);
  assert.deepEqual(missing(overview.markdown, ids), []);
  assert.match(overview.markdown, /Ganzes Skript einer Vorlage: `presentation_catalog`/);
  assert.doesNotMatch(overview.markdown, /print\(archetyp\('id'\)\)/);
});

test("every t(…) text of the Presentation Studio has an English translation, and no German sits outside t(…)", async () => {
  const { adminPresentationEnglish } = await import("../src/lib/admin-i18n/presentations.en");
  const { adminModuleEnglish } = await import("../src/lib/admin-i18n/modules.en");
  const { adminCoreEnglish } = await import("../src/lib/admin-i18n/core.en");
  const english = (key: string) =>
    Object.hasOwn(adminPresentationEnglish, key) ||
    Object.hasOwn(adminModuleEnglish, key) ||
    Object.hasOwn(adminCoreEnglish, key);
  const directory = "src/components/admin/presentations";
  const files = [
    ...readdirSync(directory)
      .filter(name => /\.tsx?$/.test(name))
      .map(name => path.join(directory, name)),
    "src/components/admin/presentation-studio-loader.tsx",
  ];
  const missing: string[] = [];
  let count = 0;
  for (const file of files) {
    const source = readFileSync(path.join(repository, file), "utf8");
    for (const match of source.matchAll(/(?<![\w.$])t\(\s*"((?:[^"\\]|\\.)*)"/g)) {
      count++;
      const text = JSON.parse(`"${match[1]}"`);
      if (/[a-zäöüß]/i.test(text) && !english(text)) missing.push(`${file}: ${text}`);
    }
    for (const match of source.matchAll(
      /(?<![=-])>\s*([A-Za-zÄÖÜäöü„][^<>{}\n;()=]*[a-zäöü][^<>{}\n;()=]*)\s*(?=<|\n)/g,
    ))
      if (!/^(PDF|PowerPoint)$/.test(match[1].trim())) missing.push(`${file}: raw text ${match[1].trim()}`);
  }
  assert(count > 150, `${count} texts found`);
  assert.deepEqual(missing, []);
});

test('"Mit KI": a connected AI needs the agent access on and a live connection that may write presentations; only the owner connects one', async () => {
  await setModule(true);
  const { connectedIn } = await import("../src/lib/presentations/connection");
  const key = (extra: Record<string, unknown> = {}) => ({
    revokedAt: null,
    expiresAt: null,
    scopes: ["cms:read", "presentations:read", "presentations:write"],
    ...extra,
  });
  assert.equal(connectedIn(null), false);
  assert.equal(connectedIn({ enabled: true, keys: [key()] }), true);
  assert.equal(connectedIn({ enabled: false, keys: [key()] }), false, "access switched off");
  assert.equal(
    connectedIn({ enabled: true, keys: [key({ revokedAt: "2026-01-01T00:00:00.000Z" })] }),
    false,
    "revoked",
  );
  assert.equal(
    connectedIn({ enabled: true, keys: [key({ expiresAt: "2020-01-01T00:00:00.000Z" })] }),
    false,
    "expired",
  );
  assert.equal(
    connectedIn({ enabled: true, keys: [key({ scopes: ["cms:read", "presentations:read"] })] }),
    false,
    "may only read",
  );
  assert.equal(
    connectedIn({ enabled: true, keys: "unreadable" }),
    false,
    'an unknown format is "not connected", never an error',
  );
  const before = await call(admin, "GET", "/api/admin/presentations", undefined, { session: owner });
  assert.deepEqual([before.body.ai.connected, before.body.ai.manage], [false, true]);
  assert.equal(typeof before.body.ai.site, "string");
  assert.deepEqual(
    [(await call(admin, "GET", "/api/admin/presentations", undefined, { session: editor })).body.ai.manage],
    [false],
    "the editorial team asks the owner",
  );
  await db.setRecord("mcp-control", "main", {
    revision: 1,
    enabled: true,
    keys: [{ id: crypto.randomUUID(), label: "Claude", ...key() }],
  });
  try {
    assert.equal(
      (await call(admin, "GET", "/api/admin/presentations", undefined, { session: editor })).body.ai.connected,
      true,
    );
    const store = await import("../src/lib/presentations/store");
    const created = await store.createPresentation({ title: "Verbunden", source: "blank", lang: "de" }, ownerActor);
    jar().clear();
    jar().set("ws_admin_session", await signIn("editor"));
    const doc = await studio.GET(new Request(`http://localhost/api/presentations/studio/${created.id}`), {
      params: Promise.resolve({ id: created.id }),
    });
    assert.match(await doc.text(), /"ai":\{"connected":true,"manage":false,"site":"[^"]+","download":true\}/);
  } finally {
    await db.setRecord("mcp-control", "main", { revision: 2, enabled: false, keys: [] });
  }
  // The studio asks the page to open the connections or to export the offline file; the frame itself never navigates.
  const bridge = source("src/components/presentations/studio-bridge.ts");
  assert.match(bridge, /message\.type === "kn:navigate"\) \{\s*if \(message\.to === "agents"\)/);
  assert.match(bridge, /message\.type === "kn:download"\) \{\s*if \(message\.format === "html"\)/);
  const engine = source("src/lib/presentation-studio/kit/engine/15-modes-images-save.js");
  assert.match(engine, /hostPost\(\{ type: 'kn:navigate', to: 'agents' \}\)/);
  assert.match(engine, /hostPost\(\{ type: 'kn:download', format: 'html' \}\)/);
  assert.doesNotMatch(engine, /location\.(assign|href\s*=)[^\n]*agents/);
});

test("three-way merge: deletions, moves and additions on both sides; conflicts only for real collisions", async () => {
  const { mergeScripts, normalizeScript, deckFacts } = await import("../src/lib/presentations/merge");
  const base = normalizeScript(
    "---\ntitle: T\n---\nlayout: title\nid: a\ntitle: A\n---\nlayout: statement\nid: b\ntitle: B\n---\nlayout: statement\nid: c\ntitle: C\n---\nlayout: closing\nid: d\ntitle: D",
  ).script;
  const ids = (script: string) =>
    deckFacts(script)
      .outline.map(slide => slide.id)
      .join(",");
  const without = (script: string, id: string) =>
    script.replace(new RegExp(`---\\nlayout: statement\\ntitle: ${id.toUpperCase()}\\nid: ${id}\\n\\n`), "");
  // One side deletes b, the other adds e after c: both happen.
  const added = base.replace("id: c\n", "id: c\n\n---\nlayout: statement\ntitle: E\nid: e\n");
  assert.equal(ids(mergeScripts(base, without(base, "b"), added).script), "a,c,e,d");
  // Both delete the same slide: no conflict.
  assert.equal(mergeScripts(base, without(base, "c"), without(base, "c")).conflicts.length, 0);
  // Deleted on one side, edited on the other: a conflict that "both" (keep) resolves without loss.
  const edited = base.replace("title: B", "title: B2");
  const merge = mergeScripts(base, without(base, "b"), edited);
  assert.deepEqual(
    merge.conflicts.map(conflict => conflict.kind),
    ["mine-deleted"],
  );
  assert.match(mergeScripts(base, without(base, "b"), edited, { b: "both" }).script, /title: B2/);
  // Only one side moves slides: its order wins; the head block changes on one side only are taken.
  const moved = normalizeScript(base).deck;
  moved.slides.reverse();
  const { serializeDeck } = await import("../src/lib/presentation-studio/deck-format.mjs");
  const result = mergeScripts(base, serializeDeck(moved), base.replace("title: T", "title: T2"));
  assert.equal(ids(result.script), "d,c,b,a");
  assert.equal(deckFacts(result.script).title, "T2");
});

// ---- Concurrency, files and quota ----------------------------------------------------------------------------------

type Store = typeof import("../src/lib/presentations/store");
const ownerActor = { kind: "admin" as const, person: { id: "owner", name: "Inhaber" }, siteRole: "owner" as const };
const editorActor = {
  kind: "admin" as const,
  person: { id: "staff:editor", name: "Redaktion" },
  siteRole: "editor" as const,
};
const png = (bytes: number, seed = 0) => {
  const body = Buffer.alloc(Math.max(16, bytes));
  body.fill(seed % 251);
  body.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  body.writeUInt32BE(seed, 8);
  return `data:image/png;base64,${body.toString("base64")}`;
};

/** Moves an upload back in time: older than PENDING_ASSET_MS (30 minutes), the stored file as well. */
async function makeOld(id: string, name: string) {
  const record = await db.getRecord<{ assets: Record<string, { hash: string; uploadedAt?: string }> }>(
    "presentations",
    id,
  );
  const old = new Date(Date.now() - 31 * 60_000).toISOString();
  record!.assets[name].uploadedAt = old;
  await db.setRecord("presentations", id, record);
  const file = await db.getRecord<{ createdAt: string; usedAt?: string }>(
    "presentation-assets",
    record!.assets[name].hash,
  );
  await db.setRecord("presentation-assets", record!.assets[name].hash, { ...file, createdAt: old, usedAt: old });
}

/**
 * Replays the database path of updateExistingRecord (src/lib/db.ts): read, update, compare and swap, and on a lost swap
 * the same update again on the newer record. `interfere` runs once between the update and the swap of the next write –
 * another person's request that lands first.
 */
function databaseLikeUpdates(store: Store) {
  const state: { interfere: (() => Promise<unknown>) | null; lost: number } = { interfere: null, lost: 0 };
  store.replacePresentationRecordUpdate(
    async <T>(collection: string, id: string, update: (record: T) => T): Promise<T | null> => {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const previous = await db.getRecord<T>(collection, id);
        if (previous === null) return null;
        const next = update(structuredClone(previous));
        if (isDeepStrictEqual(previous, next)) return previous;
        if (state.interfere) {
          const run = state.interfere;
          state.interfere = null;
          await run();
        }
        if (!isDeepStrictEqual(await db.getRecord<T>(collection, id), previous)) {
          state.lost += 1;
          continue;
        }
        await db.setRecord(collection, id, next);
        return next;
      }
      throw new Error("compare and swap failed 12 times");
    },
  );
  return state;
}

test("a save that loses the compare and swap is merged again, never reported as saved with someone else's revision", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const cas = databaseLikeUpdates(store);
  try {
    const created = await store.createPresentation({ title: "Gleichzeitig", source: "start", lang: "de" }, ownerActor);
    const base = created.script;
    // The owner's save lands between the editor's update and its compare and swap.
    cas.interfere = () =>
      store.savePresentation(
        { id: created.id, base: 1, script: base.replace("title: Danke.", "title: Vielen Dank."), assets: [] },
        ownerActor,
      );
    const result = await store.savePresentation(
      { id: created.id, base: 1, script: base.replace("title: Ablauf", "title: Ablauf heute"), assets: [] },
      editorActor,
    );
    assert.equal(cas.lost, 1, "the first swap was lost");
    assert(result.ok);
    assert.equal(result.revision, 3, "the editor's save is a revision of its own, not the owner's");
    const stored = await store.getPresentation(created.id, ownerActor);
    assert.equal(stored.revision, 3);
    assert.match(stored.script, /Ablauf heute/);
    assert.match(stored.script, /Vielen Dank/);
    assert.equal(stored.updatedBy.id, "staff:editor");
  } finally {
    store.replacePresentationRecordUpdate(null);
  }
});

test("uploads of one person survive the saves of another; missing files get a typed answer", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const cas = databaseLikeUpdates(store);
  try {
    const created = await store.createPresentation({ title: "Bilder", source: "start", lang: "de" }, ownerActor);
    const base = created.script;
    await store.uploadPresentationAsset({ id: created.id, name: "pic", data: png(400, 1) }, ownerActor);
    // The editor read the presentation before the owner's second upload; that upload lands just before the editor's swap.
    cas.interfere = () =>
      store.uploadPresentationAsset({ id: created.id, name: "pic2", data: png(400, 2) }, ownerActor);
    const editor = await store.savePresentation(
      { id: created.id, base: 1, script: base.replace("title: Ablauf", "title: Ablauf heute"), assets: [] },
      editorActor,
    );
    assert(editor.ok);
    let stored = await store.getPresentation(created.id, ownerActor);
    assert.deepEqual(
      Object.keys(stored.assets).sort(),
      ["pic", "pic2"],
      "unsaved uploads stay through someone else's save",
    );
    // Now the owner saves the slides that use them (merged with the editor's change).
    const withPictures = base
      .replace("title: Danke.", "title: Danke.\nimage: asset:pic")
      .replace("layout: statement\n", "layout: statement\nimage: asset:pic2\n");
    const owner = await store.savePresentation(
      { id: created.id, base: 1, script: withPictures, assets: ["pic", "pic2"] },
      ownerActor,
    );
    assert(owner.ok, JSON.stringify(owner));
    // A file the browser uses but the server does not have: a typed answer instead of a conflict to overwrite.
    stored = await store.getPresentation(created.id, ownerActor);
    const ghost = await call(
      admin,
      "PUT",
      "/api/admin/presentations/item",
      {
        id: created.id,
        base: stored.revision,
        script: stored.script.replace("image: asset:pic\n", "image: asset:ghost\n"),
        assets: ["pic2", "ghost"],
      },
      { session: await signIn("owner") },
    );
    assert.equal(ghost.status, 409);
    assert.deepEqual([ghost.body.reason, ghost.body.missing], ["assets", ["ghost"]]);
    // Uploads nobody saved for PENDING_ASSET_MS go with the next save.
    await store.uploadPresentationAsset({ id: created.id, name: "old", data: png(300, 3) }, ownerActor);
    await makeOld(created.id, "old");
    stored = await store.getPresentation(created.id, ownerActor);
    const later = await store.savePresentation(
      {
        id: created.id,
        base: stored.revision,
        script: stored.script.replace("title: Ablauf heute", "title: Ablauf später"),
        assets: ["pic", "pic2"],
      },
      ownerActor,
    );
    assert(later.ok);
    assert.deepEqual(Object.keys((await store.getPresentation(created.id, ownerActor)).assets).sort(), ["pic", "pic2"]);
  } finally {
    store.replacePresentationRecordUpdate(null);
  }
});

test("the quota counts every stored file; files nothing holds any more are removed when merge bases rotate out", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const { MAX_ASSET_BYTES, MAX_PRESENTATION_ASSET_BYTES, MAX_RECORD_ASSET_BYTES, MERGE_BASES } =
    await import("../src/lib/presentations/model");
  const { assetLimits, readAsset } = await import("../src/lib/presentations/assets");
  // Without a private Blob store on Vercel the files go to the database: a much smaller limit, also for all together.
  process.env.VERCEL = "1";
  try {
    assert.deepEqual(assetLimits(), { presentation: MAX_RECORD_ASSET_BYTES, total: 100 * 1024 * 1024, database: true });
  } finally {
    delete process.env.VERCEL;
  }
  const created = await store.createPresentation({ title: "Quote", source: "blank", lang: "de" }, ownerActor);
  // A picture used once and replaced: it still counts while the merge bases and versions hold it.
  const first = await store.uploadPresentationAsset({ id: created.id, name: "first", data: png(2000, 10) }, ownerActor);
  await makeOld(created.id, "first");
  let current = await store.getPresentation(created.id, ownerActor);
  const used = await store.savePresentation(
    {
      id: created.id,
      base: current.revision,
      script: current.script.replace(/\n$/, "\nimage: asset:first\n"),
      assets: ["first"],
    },
    ownerActor,
  );
  assert(used.ok);
  current = await store.getPresentation(created.id, ownerActor);
  const replaced = await store.savePresentation(
    { id: created.id, base: current.revision, script: current.script.replace("image: asset:first\n", ""), assets: [] },
    ownerActor,
  );
  assert(replaced.ok);
  assert.equal(Object.keys((await store.getPresentation(created.id, ownerActor)).assets).length, 0);
  const files = async () => (await db.getRecord<{ files: Record<string, number> }>("presentations", created.id))!.files;
  assert.equal((await files())[first.hash], first.size, "no longer used, still counted");
  assert(await readAsset(first.hash));
  // The versions of this test are "created" and auto versions; remove them so only the merge bases hold the file.
  for (const version of await store.listVersions(created.id, ownerActor))
    await db.deleteRecord("presentation-versions", `${created.id}:${version.id}`);
  for (let index = 0; index < MERGE_BASES; index += 1) {
    current = await store.getPresentation(created.id, ownerActor);
    const result = await store.savePresentation(
      {
        id: created.id,
        base: current.revision,
        script: current.script.replace(/title: Quote[^\n]*\n(?![\s\S]*title: Quote)/, `title: Quote ${index}\n`),
        assets: [],
      },
      ownerActor,
    );
    assert(result.ok);
  }
  assert.equal((await files())[first.hash], undefined, "released once no merge base holds it");
  assert.equal(await readAsset(first.hash), null, "and removed from storage");
  // 60 MB of files: the next one is refused before anything is stored.
  const size = MAX_ASSET_BYTES - 16;
  for (let index = 0; index < Math.floor(MAX_PRESENTATION_ASSET_BYTES / MAX_ASSET_BYTES); index += 1)
    await store.uploadPresentationAsset(
      { id: created.id, name: `big${index}`, data: png(size, 100 + index) },
      ownerActor,
    );
  await assert.rejects(
    () => store.uploadPresentationAsset({ id: created.id, name: "onemore", data: png(size, 999) }, ownerActor),
    (error: { status?: number; message?: string }) => error.status === 413 && /60 MB/.test(error.message ?? ""),
  );
  // The same content again costs nothing.
  await store.uploadPresentationAsset({ id: created.id, name: "again", data: png(size, 100) }, ownerActor);
  // Deleting the presentation removes its files.
  const hashes = Object.keys(await files());
  await store.deletePresentation(created.id, "Quote", ownerActor);
  for (const hash of hashes) assert.equal(await readAsset(hash), null);
});

test("conflict choices answer exactly one stored revision; after another save they get fresh conflicts", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const created = await store.createPresentation({ title: "Entscheidung", source: "start", lang: "de" }, ownerActor);
  const base = created.script;
  assert(
    (
      await store.savePresentation(
        { id: created.id, base: 1, script: base.replace("title: Ablauf", "title: Ablauf A"), assets: [] },
        editorActor,
      )
    ).ok,
  );
  const mine = base.replace("title: Ablauf", "title: Ablauf B");
  const conflict = await store.savePresentation({ id: created.id, base: 1, script: mine, assets: [] }, ownerActor);
  assert(!conflict.ok && conflict.reason === "slides");
  // While the owner decides, the editor saves the same slide again.
  assert(
    (
      await store.savePresentation(
        { id: created.id, base: 2, script: base.replace("title: Ablauf", "title: Ablauf C"), assets: [] },
        editorActor,
      )
    ).ok,
  );
  const stale = await store.savePresentation(
    {
      id: created.id,
      base: 1,
      script: mine,
      assets: [],
      resolve: { expect: conflict.revision, choices: { [conflict.conflicts[0].id]: "mine" } },
    },
    ownerActor,
  );
  assert(!stale.ok && stale.reason === "slides", "the old decision does not overwrite the newer save");
  assert.equal(stale.revision, 3);
  assert.equal(stale.conflicts[0].theirs?.includes("Ablauf C"), true);
  assert.match((await store.getPresentation(created.id, ownerActor)).script, /Ablauf C/);
  const decided = await store.savePresentation(
    {
      id: created.id,
      base: 1,
      script: mine,
      assets: [],
      resolve: { expect: stale.revision, choices: { [stale.conflicts[0].id]: "mine" } },
    },
    ownerActor,
  );
  assert(decided.ok);
  assert.match((await store.getPresentation(created.id, ownerActor)).script, /Ablauf B/);
});

test("responses stay below the platform limit: files are measured before they are read, the overview carries no pictures", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const { MAX_ASSET_BYTES, RESPONSE_BUDGET_BYTES } = await import("../src/lib/presentations/model");
  const created = await store.createPresentation({ title: "Große Dateien", source: "blank", lang: "de" }, ownerActor);
  const size = MAX_ASSET_BYTES - 16;
  await store.uploadPresentationAsset({ id: created.id, name: "one", data: png(size, 501) }, ownerActor);
  await store.uploadPresentationAsset({ id: created.id, name: "two", data: png(size, 502) }, ownerActor);
  await store.uploadPresentationAsset({ id: created.id, name: "small", data: png(500, 503) }, ownerActor);
  const first = await store.presentationAssets(created.id, ["one", "two", "small"], ownerActor);
  assert.deepEqual([Object.keys(first.assets), first.later], [["one"], ["two", "small"]]);
  assert(JSON.stringify(first).length < RESPONSE_BUDGET_BYTES);
  const second = await store.presentationAssets(created.id, first.later, ownerActor);
  assert.deepEqual([Object.keys(second.assets), second.later], [["two", "small"], []]);
  // A 3 MB file is not part of the studio document; it follows after the first slide.
  const current = await store.getPresentation(created.id, ownerActor);
  assert(
    (
      await store.savePresentation(
        {
          id: created.id,
          base: current.revision,
          script: current.script.replace(/\n$/, "\nimage: asset:one\n"),
          assets: ["one"],
        },
        ownerActor,
      )
    ).ok,
  );
  jar().clear();
  jar().set("ws_admin_session", await signIn("owner"));
  const doc = await studio.GET(new Request(`http://localhost/api/presentations/studio/${created.id}`), {
    params: Promise.resolve({ id: created.id }),
  });
  const html = await doc.text();
  assert.equal(doc.status, 200);
  assert(Buffer.byteLength(html) < RESPONSE_BUDGET_BYTES);
  assert(!html.includes('"one":"data:'), "the large file is not inline");
  // The overview: no scripts, a picture address instead of the picture; the picture comes on its own.
  const picture = `data:image/webp;base64,${Buffer.from("RIFF0000WEBPVP8 ").toString("base64")}`;
  await store.updatePresentation({ id: created.id, thumbnail: { data: picture, revision: 2 } }, ownerActor);
  const listed = (await store.listPresentations(ownerActor, { query: "große" }))[0];
  assert.equal(listed.id, created.id);
  assert.equal(listed.thumbnail, `/api/admin/presentations/thumbnail?id=${created.id}&v=2`);
  assert.equal((listed as unknown as { script?: string }).script, undefined);
  assert.equal(
    (await db.getRecord<{ thumbnail?: string }>("presentations", created.id))!.thumbnail,
    undefined,
    "the picture has its own record",
  );
  const thumb = await call(admin, "GET", `/api/admin/presentations/thumbnail?id=${created.id}&v=2`, undefined, {
    session: await signIn("owner"),
  });
  assert.equal(thumb.status, 200);
  assert.equal(thumb.headers.get("content-type"), "image/webp");
  assert.match(
    source("next.config.ts"),
    /source: "\/api\/admin\/presentations\/thumbnail",\s+headers: \[\{ key: "Cache-Control", value: "private, max-age=86400" \}\]/,
  );
});

test("the studio frame speaks only with its key; the page stops posting once the studio is gone", async () => {
  const { studioMessage, frameKey } = await import("../src/components/presentations/studio-bridge");
  const key = frameKey();
  assert.match(key, /^[A-Za-z0-9_-]{24}$/);
  const frame = {} as Window;
  const message = { source: "presentation-studio", type: "kn:save", key };
  assert.deepEqual(studioMessage({ source: frame, origin: "null", data: message }, frame, key), message);
  assert.equal(
    studioMessage({ source: frame, origin: "https://evil.example", data: message }, frame, key),
    null,
    'origin must be the opaque "null"',
  );
  assert.equal(
    studioMessage({ source: {} as Window, origin: "null", data: message }, frame, key),
    null,
    "another window",
  );
  assert.equal(
    studioMessage({ source: frame, origin: "null", data: { ...message, key: "x".repeat(24) } }, frame, key),
    null,
    "a document the frame navigated to does not know the key",
  );
  assert.equal(
    studioMessage(
      { source: frame, origin: "null", data: { source: "presentation-studio", type: "kn:ready" } },
      frame,
      key,
    ),
    null,
  );
  const bridge = source("src/components/presentations/studio-bridge.ts");
  assert.match(
    bridge,
    /const post = useCallback\(\(message: Record<string, unknown>\) => \{\s+if \(armed\.current\) /,
    "nothing goes into the frame unless the studio announced itself",
  );
  assert.match(bridge, /message\.type === "kn:bye"\) \{\s*\/\/[^\n]*\n\s*armed\.current = false;/);
  const host = source("src/lib/presentation-studio/kit/engine/37-host.js");
  assert.match(host, /window\.addEventListener\('pagehide', \(\) => hostPost\(\{ type: 'kn:bye' \}\)\)/);
  assert.match(host, /\.\.\.\(HOST\.key \? \{ key: HOST\.key \} : \{\}\)/);
  // "Neu laden" in the studio's conflict banner: a reload of the sandboxed frame would go without the session or link
  // cookie (its origin is opaque), so the page sends the stored version instead.
  assert.match(
    source("src/lib/presentation-studio/kit/engine/16-save-target-boot.js"),
    /if \(typeof HOST !== 'undefined' && HOST\.on\) hostPost\(\{ type: 'kn:reload' \}\);\s*else location\.reload\(\);/,
  );
  assert.match(bridge, /message\.type === "kn:reload"\)\s+void adoptStored\(undefined, true\)/);
  assert.match(bridge, /\.\.\.\(discard \? \{ resolved: true \} : \{\}\)/);
  // The studio document carries the page's key in its host block.
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const created = await store.createPresentation({ title: "Schlüssel", source: "blank", lang: "de" }, ownerActor);
  jar().clear();
  jar().set("ws_admin_session", await signIn("owner"));
  const doc = await studio.GET(new Request(`http://localhost/api/presentations/studio/${created.id}?k=${key}`), {
    params: Promise.resolve({ id: created.id }),
  });
  assert.match(await doc.text(), new RegExp(`"media":true,"ai":\\{[^}]*\\},"key":"${key}"\\}`));
});

test("guests see names but no CMS logins; force saves keep the overwritten state; copies keep the access", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const created = await store.createPresentation({ title: "Gäste", source: "start", lang: "de" }, editorActor);
  assert(
    (
      await store.savePresentation(
        { id: created.id, base: 1, script: created.script.replace("title: Ablauf", "title: Ablauf neu"), assets: [] },
        editorActor,
      )
    ).ok,
  );
  const link = await store.createLink({ id: created.id, role: "edit", name: "Agentur", days: 1 }, ownerActor);
  const token = link.path.split("#")[1];
  const cookie = /=([^;]+);/.exec(
    (await call(shared, "POST", "/api/presentations/shared/access", { token })).headers.get("set-cookie") ?? "",
  )![1];
  const name = `ws_presentation_${created.id.replace(/-/g, "")}`;
  await store.reportPresence(
    { id: created.id, tab: "tab-of-editor", event: "open", slide: "s-1", index: 0 },
    editorActor,
  );
  const item = await call(shared, "GET", `/api/presentations/shared/item?id=${created.id}`, undefined, {
    cookies: { [name]: cookie },
  });
  const presence = await call(
    shared,
    "POST",
    "/api/presentations/shared/presence",
    { id: created.id, tab: "tab-of-guest", event: "open" },
    { cookies: { [name]: cookie } },
  );
  const seen = JSON.stringify([item.body, presence.body]);
  assert.doesNotMatch(seen, /staff:|link:/, "no CMS login and no link id");
  assert.equal(item.body.presentation.updatedBy.name, "Redaktion");
  assert.match(item.body.presentation.updatedBy.id, /^p-[a-f0-9]{16}$/);
  assert.equal(
    presence.body.presence[0].person,
    item.body.presentation.updatedBy.id,
    "the same person keeps one opaque id",
  );
  assert.match(item.body.me.id, /^p-[a-f0-9]{16}$/);
  // Overwriting someone else's revision (the studio's "overwrite" after a too old base) keeps their state as a version.
  const overwritten = await store.getPresentation(created.id, ownerActor);
  assert(
    (
      await store.savePresentation(
        {
          id: created.id,
          base: 1,
          script: created.script.replace("title: Danke.", "title: Tschüss."),
          assets: [],
          force: true,
        },
        ownerActor,
      )
    ).ok,
  );
  const backup = (await store.listVersions(created.id, ownerActor)).find(version => version.kind === "overwrite");
  assert(backup, 'a version "Vor dem Überschreiben"');
  assert.equal(backup.label, "Vor dem Überschreiben");
  assert.match((await store.getVersion(created.id, backup.id, ownerActor)).script, /Ablauf neu/);
  assert.equal(backup.revision, overwritten.revision);
  // A copy of a restricted presentation stays restricted to the same people; whoever copies manages it.
  await store.setAccess({ id: created.id, restricted: true, members: { "staff:editor": "view" } }, ownerActor);
  const copy = await store.duplicatePresentation(created.id, "Kopie", editorActor);
  assert.equal(copy.access.restricted, true);
  assert.equal(copy.access.members["staff:editor"], "owner");
  const otherEditor = {
    kind: "admin" as const,
    person: { id: "staff:other", name: "Andere" },
    siteRole: "editor" as const,
  };
  await assert.rejects(
    () => store.getPresentation(copy.id, otherEditor),
    (error: { status?: number }) => error.status === 404,
  );
});

test("share pages only are private: /praesentation stays a free CMS address, its subpaths are reserved", async () => {
  const { isReservedPageSlug } = await import("../src/lib/slug");
  assert.equal(isReservedPageSlug("praesentation"), false);
  assert.equal(isReservedPageSlug("praesentation/zugang"), true);
  assert.equal(isReservedPageSlug("praesentation/9b1c4f5e-0000-4000-8000-000000000000"), true);
  assert.equal(isReservedPageSlug("praesentationen"), false);
  const config = source("next.config.ts");
  assert.doesNotMatch(config, /source: "\/praesentation\/:path\*"/);
  const rule =
    /source: "\/praesentation\/:path\(([^"]+)\)",\s+headers: \[\s+\{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" \},\s+\{ key: "Cache-Control", value: "private, no-store" \}/.exec(
      config,
    );
  assert(rule, "noindex and no-store for the share pages");
  const matches = (path: string) => new RegExp(`^/praesentation/(?:${rule[1]})$`).test(path);
  assert.deepEqual(
    [
      "/praesentation",
      "/praesentation/zugang",
      "/praesentation/9b1c4f5e-0000-4000-8000-000000000000",
      "/praesentation/ueber-uns",
    ].map(matches),
    [false, true, true, false],
  );
});

test("an agent change writes nothing before its commit and keeps unsaved uploads", async () => {
  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  const created = await store.createPresentation({ title: "Agent", source: "start", lang: "de" }, ownerActor);
  await store.uploadPresentationAsset({ id: created.id, name: "pending", data: png(300, 701) }, editorActor);
  const record = (await db.getRecord<Parameters<Store["nextAgentState"]>[0]>("presentations", created.id))!;
  const versions = (await store.listVersions(created.id, ownerActor)).length;
  const next = store.nextAgentState(record, created.script.replace("title: Ablauf", "title: Ablauf (KI)"), ownerActor);
  assert.equal(
    (await store.listVersions(created.id, ownerActor)).length,
    versions,
    "a refused commit leaves no version behind",
  );
  assert(next.assets.pending, "the upload of someone still saving stays");
  await db.setRecord("presentations", created.id, next);
  await store.finishAgentState(record, next, ownerActor);
  const after = await store.listVersions(created.id, ownerActor);
  assert.equal(after.length, versions + 1);
  assert.equal(after[0].kind, "agent");
});

test('the slide picture gets an ASCII file name with extension (Chromium saves names with umlauts as "download")', async () => {
  const { transformSync } = await import("esbuild");
  const code = /function fileStem\(title: string\) \{[\s\S]*?\n\}/.exec(
    source("src/components/admin/presentations/presentation-editor.tsx"),
  )?.[0];
  assert(code);
  const fileStem = new Function(`${transformSync(code, { loader: "ts" }).code}\nreturn fileStem;`)() as (
    title: string,
  ) => string;
  assert.equal(fileStem("Erstgespräch Müller & Söhne: Größe?"), "Erstgespraech-Mueller-Soehne-Groesse");
  assert.equal(fileStem("Café – Ausblick 2027"), "Cafe-Ausblick-2027");
  assert.equal(fileStem("???"), "Folie");
  assert.match(
    source("src/components/admin/presentations/presentation-editor.tsx"),
    /download\(blob, `\$\{fileStem\(presentation\.title\)\}-\$\{bridge\.slide\.index \+ 1\}\.png`\)/,
  );
});

test("the offline studio download: CMS session with rights, 404 while off, a private attachment with brand and AI guide, no host and no CMS data", async () => {
  const url = "/api/admin/presentations/offline";
  await setModule(false);
  assert.equal((await call(admin, "GET", url, undefined, { session: owner })).status, 404);
  await setModule(true);
  assert.equal((await call(admin, "GET", url)).status, 401);
  assert.equal((await call(admin, "GET", url, undefined, { session: await signIn("shop") })).status, 403);
  const { offlineStudioFileName } = await import("../src/lib/presentations/offline");
  assert.equal(offlineStudioFileName("Atelier: Nord"), "atelier-nord-praesentations-studio.html");
  assert.equal(offlineStudioFileName("Bäckerei Müller & Söhne"), "baeckerei-mueller-soehne-praesentations-studio.html");
  assert.equal(offlineStudioFileName("Café Señor"), "cafe-senor-praesentations-studio.html");
  assert.equal(offlineStudioFileName("  "), "website-praesentations-studio.html");
  const store = await import("../src/lib/presentations/store");
  await store.createPresentation({ title: "Vertraulicher Kundentermin", source: "blank", lang: "de" }, ownerActor);
  const name = (await db.getDraftConfig()).name;
  for (const [session, deck, slides] of [
    [await signIn("editor"), "start", 6],
    [owner, "blank", 1],
  ] as const) {
    const file = await call(admin, "GET", `${url}?deck=${deck}`, undefined, { session });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("content-disposition"), `attachment; filename="${offlineStudioFileName(name)}"`);
    assert.equal(file.headers.get("cache-control"), "private, no-store");
    assert.equal(file.headers.get("content-security-policy"), "sandbox; default-src 'none'");
    assert.match(file.headers.get("content-type") ?? "", /^text\/html; charset=utf-8$/);
    const html = file.body as string;
    assert.ok(Buffer.byteLength(html) < 3_500_000, `${Buffer.byteLength(html)} bytes`);
    assert.match(
      html,
      /<pre id="ki-anleitung" hidden>[\s\S]{2000,}?<\/pre>/,
      "the AI guide sits at the top of the file",
    );
    assert.ok(html.includes(`"name":${JSON.stringify(name)}`), "the brand of the website");
    const data = JSON.parse(
      /<script type="application\/json" id="deck-data">([\s\S]*?)<\/script>/.exec(html)![1],
    ) as Record<string, unknown>;
    assert.deepEqual(
      Object.keys(data).sort(),
      ["assets", "id", "saved"],
      "no host, server or home: the file works on its own",
    );
    const script = /<script type="text\/x-deck" id="deck-script">\n([\s\S]*?)\n<\/script>/.exec(html)![1];
    assert.equal((script.match(/^layout: /gm) ?? []).length, slides);
    assert.match(
      html,
      /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-[^']+' 'unsafe-eval';[^"]*connect-src 'none'/,
    );
    assert.doesNotMatch(html, /Vertraulicher Kundentermin|Redaktion|presentation-test-passwort/);
  }
  // On the platform the same headers hold (the general /api rule would only say no-store).
  assert.match(
    source("next.config.ts"),
    /source: "\/api\/admin\/presentations\/offline",\s+headers: \[\s+\{ key: "Cache-Control", value: "private, no-store" \},\s+\{ key: "Content-Security-Policy", value: "sandbox; default-src 'none'" \},\s+\]/,
  );
  // The overview offers the download and the guide card; the create dialog's "Offline-Datei" uses the same download.
  const guide = source("src/components/admin/presentations/ai-guide.tsx");
  assert.match(guide, /href=\{`\$\{OFFLINE_STUDIO_URL\}\?deck=\$\{deck\}`\}\s+download/);
  assert.match(
    source("src/components/admin/presentations/create-dialog.tsx"),
    /data-way="offline">[\s\S]*?<OfflineStudioLink>/,
  );
  assert.match(
    source("src/components/admin/presentations/presentation-studio.tsx"),
    /<AiGuide\s+ai=\{directory\.ai\}[^>]*onOpenAgents=\{onOpenAgents\}/,
  );
  // The way into "KI & Agenten" is the owner's (the area and its API are owner-only) and keeps the address /admin/agents#….
  assert.match(guide, /export const AGENTS_URL = "\/admin\/agents";/);
  for (const anchor of ["claude", "chatgpt", "gemini", "copilot"]) assert.match(guide, new RegExp(`id: "${anchor}"`));
  assert.match(guide, /anchor=\{ai\?\.connected \? "verbunden" : undefined\}/);
  assert.doesNotMatch(guide, /folgen in Kürze|coming soon/i, "claude.ai, ChatGPT, Gemini and Copilot connect today");
  const app = source("src/components/admin/admin-app.tsx");
  assert.match(app, /onOpenAgents=\{canOpenWorkspace\(role, "agents"\) \? openAgents : undefined\}/);
  assert.match(
    app,
    /function openAgents\(anchor\?: string\) \{\s*navigateRef\.current\(\s+"agents",\s+\(\) => \{\s+window\.history\.replaceState\(null, "", "\/admin\/agents"/,
  );
  const { AGENT_PROVIDERS } = await import("../src/lib/workspace/agents-panel");
  assert.deepEqual(
    AGENT_PROVIDERS.map(entry => entry.id),
    ["claude", "chatgpt", "gemini", "copilot", "entwickler"],
    "the anchors of the guide card exist on the agents page",
  );
  assert.match(source("src/lib/workspace/agents-panel.ts"), /card\.id = "verbunden"/);
});

test("the presentation overview fits a 320 px phone and scrolls with the window", () => {
  // One column that never grows past the screen: the filter chips scroll sideways instead of widening the page.
  assert.match(
    source("src/components/admin/presentations/presentations.module.css"),
    /^\.page \{\s+display: grid;\s+grid-template-columns: minmax\(0, 1fr\);/m,
  );
  assert.match(
    source("src/components/admin/presentations/presentations.module.css"),
    /^\.chips \{[^}]*overflow-x: auto;/m,
  );
  // The overview leaves the full-screen editor shell; an open presentation keeps it.
  const admin = source("src/styles/admin.css");
  assert.match(
    admin,
    /\.cms-app--editor:has\(:is\(\[data-presentation-studio\], \.cms-blog-view > \.cms-page\)\) \{\s+height: auto;\s+min-height: 100dvh;\s+overflow: visible;\s+\}/,
  );
  assert.match(
    admin,
    /\.cms-main--editor:has\(:is\(\[data-presentation-studio\], \.cms-blog-view > \.cms-page\)\) \{\s+display: block;\s+\}/,
  );
});

test("typed text counts as unsaved before it is committed, and leaving always asks the studio to save", () => {
  const host = source("src/lib/presentation-studio/kit/engine/37-host.js");
  const edit = source("src/lib/presentation-studio/kit/engine/15-modes-images-save.js");
  const body = (name: string) => {
    const found = new RegExp(`^function ${name}\\(\\) \\{[\\s\\S]*?^\\}`, "m").exec(host)?.[0];
    assert.ok(found, `${name} is missing in the host bridge`);
    return found;
  };
  // The two functions of the kit, run against a studio whose deck has no committed change yet.
  const posted: { type: string; dirty: boolean }[] = [];
  const HOST = { on: true, readonly: false, dirty: false as boolean | null };
  const S = { dirty: false };
  const kit = new Function(
    "HOST",
    "S",
    "hostPost",
    `${body("hostTyping")}\n${body("hostDirty")}\nreturn { hostTyping, hostDirty };`,
  )(HOST, S, (message: { type: string; dirty: boolean }) => posted.push(message)) as {
    hostTyping: () => void;
    hostDirty: () => void;
  };
  kit.hostTyping();
  kit.hostTyping();
  assert.deepEqual(posted, [{ type: "kn:dirty", dirty: true }], "the first keystroke tells the host, once");
  kit.hostDirty();
  assert.deepEqual(posted.at(-1), { type: "kn:dirty", dirty: false }, "typed and left unchanged: nothing is unsaved");
  S.dirty = true;
  kit.hostTyping();
  kit.hostDirty();
  assert.equal(posted.length, 3, "typed and committed: one message for the typing, none again for the commit");
  HOST.readonly = true;
  HOST.dirty = false;
  kit.hostTyping();
  assert.equal(posted.length, 3, "a view-only studio never reports unsaved text");
  // The edit wires it: every input while a text is open, removed with the edit, and a resync when it ends.
  assert.match(
    edit,
    /el\.addEventListener\('paste', onEditPaste\);\n(?:\s*\/\/[^\n]*\n)*\s*el\.addEventListener\('input', hostTyping\);/,
  );
  assert.match(edit, /el\.removeEventListener\('input', hostTyping\);/);
  assert.match(edit, /hostDirty\(\);\n\s*show\(S\.index, 0, false\);\n\}/);
  assert.match(host, /msg\.type === 'kn:flush'\) \{\s*commitActiveEdit\(\);/);
  // The page: "pending" from typing falls back to "saved", and closing the editor asks the studio every time.
  const bridge = source("src/components/presentations/studio-bridge.ts");
  assert.match(bridge, /else setState\(current => \(current === "pending" \? "saved" : current\)\);/);
  const editor = source("src/components/admin/presentations/presentation-editor.tsx");
  assert.match(
    editor,
    /async function leave\(then: \(\) => void = onClose\) \{\s*(?:\/\/[^\n]*\n\s*)*if \(bridge\.ready && !readonly\) \{\s*setBusy\("leave"\);\s*const saved = await bridge\.flush\(\);/,
  );
  assert.doesNotMatch(editor, /if \(bridge\.dirty \|\| bridge\.state !== "saved"\) \{\s*setBusy\("leave"\)/);
});

test("new presentations start in the website's language: German unless the site has English texts and puts them first", async () => {
  const { studioLanguage } = await import("../src/lib/site-languages");
  // "en" for the order of two languages, but German pages and no English site texts: the studio stays German.
  assert.equal(studioLanguage({ defaultWebsiteLanguage: "en" }), "de");
  const copy = { tagline: "", navigation: [], footerText: "", openingHours: [] };
  assert.equal(studioLanguage({ defaultWebsiteLanguage: "en", locales: { en: copy } }), "en");
  assert.equal(studioLanguage({ defaultWebsiteLanguage: "de", locales: { en: copy } }), "de");
  assert.equal(studioLanguage({}), "de");

  await setModule(true);
  const store = await import("../src/lib/presentations/store");
  // The same case in the stored draft, whatever languages the website's own content starts with.
  const initial = await db.getState();
  const original = structuredClone(initial.draft.config);
  const german = structuredClone(initial.draft);
  german.config.defaultWebsiteLanguage = "en";
  delete german.config.locales;
  await db.saveDraft(german, initial.revision);
  const overview = await call(admin, "GET", "/api/admin/presentations", undefined, { session: owner });
  assert.equal(overview.body.language, "de", "the overview tells the dialog which language to preselect");
  const created = await store.createPresentation({ title: "Ohne Sprachwahl", source: "blank" }, ownerActor);
  assert.match(created.script, /^lang: de$/m);
  const { brandFromSiteConfig } = await import("../src/lib/presentation-studio/site-brand");
  const state = await db.getState();
  assert.equal(brandFromSiteConfig(state.draft.config).lang, "de");

  // With English site texts and English first, the same paths answer English.
  const draft = structuredClone(state.draft);
  draft.config.defaultWebsiteLanguage = "en";
  draft.config.locales = { en: copy };
  await db.saveDraft(draft, state.revision);
  try {
    const english = await call(admin, "GET", "/api/admin/presentations", undefined, { session: owner });
    assert.equal(english.body.language, "en");
    const second = await store.createPresentation({ title: "No language chosen", source: "blank" }, ownerActor);
    assert.match(second.script, /^lang: en$/m);
    assert.equal(brandFromSiteConfig(draft.config).lang, "en");
  } finally {
    const now = await db.getState();
    const back = structuredClone(now.draft);
    back.config = original;
    await db.saveDraft(back, now.revision);
  }

  for (const file of [
    "src/lib/presentations/store.ts",
    "src/lib/presentations/offline.ts",
    "src/lib/presentations/studio.ts",
    "src/lib/presentation-studio/site-brand.ts",
  ])
    assert.doesNotMatch(source(file), /defaultWebsiteLanguage === "en" \? "en" : "de"/, file);
  assert.match(
    source("src/components/admin/presentations/presentation-studio.tsx"),
    /websiteLanguage=\{directory\?\.language \?\? websiteLanguage\}/,
  );
});

test("the card menu of the overview is never cut off by its card and stays inside the visible area", () => {
  const css = source("src/components/admin/presentations/presentations.module.css");
  const card = /\n\.card \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(card.includes("position: relative"));
  assert.doesNotMatch(card, /overflow:\s*hidden/, "a clipping card hides the upper entries of the menu");
  assert.match(css, /\.card:has\(\[aria-expanded="true"\]\) \{\s*z-index: 5;/);
  const menu = /\n\.menu \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(menu, /overflow-y: auto/);

  const studio = source("src/components/admin/presentations/presentation-studio.tsx");
  assert.match(studio, /setMenuPlace\(placeCardMenu\(event\.currentTarget\)\)/);
  assert.match(studio, /className=\{styles\.menu\}\s+role="menu"\s+style=\{menuPlace\}/);
  const place = /function placeCardMenu\(button: HTMLElement\): CSSProperties \{([\s\S]*?)\n\}/.exec(studio)?.[1] ?? "";
  assert.match(place, /\.cms-app-header/, "the sticky header does not cover the first entries");
  assert.match(place, /\.cms-mobile-dock/, "the phone dock does not cover the last entries");
  assert.match(place, /maxHeight/);
  assert.match(place, /top: upper - rect\.top/, "opens downwards when there is more room below");
});

test("a share link shows the date it runs out, and menus and dialog fields answer the keyboard", () => {
  const panels = source("src/components/admin/presentations/panels.tsx");
  // `when()` describes the past ("gerade eben", "vor 5 Min."); for a date ahead it said "bis gerade eben".
  assert.doesNotMatch(panels, /when\(link\.expiresAt\)/);
  assert.match(panels, /t\("bis \{date\}", \{ date: dateTime\(link\.expiresAt\) \}\)/);
  assert.match(panels, /date: presentation\.pinnedAt \? dateTime\(presentation\.pinnedAt\) : ""/);
  assert.match(
    panels,
    /const dateTime = \(value: string\) =>\s*new Intl\.DateTimeFormat\(locale, \{ dateStyle: "medium"/,
  );

  const keys = source("src/components/admin/presentations/menu-keys.ts");
  for (const key of ["Escape", "ArrowDown", "ArrowUp", "Home", "End"]) assert.ok(keys.includes(`"${key}"`), key);
  assert.match(keys, /\[aria-haspopup="menu"\]'\)\?\.focus\(/, "Escape hands the focus back to the menu button");
  const studio = source("src/components/admin/presentations/presentation-studio.tsx");
  const editor = source("src/components/admin/presentations/presentation-editor.tsx");
  assert.match(studio, /onKeyDown=\{event => menuKeys\(event, \(\) => setMenu\(null\)\)\}/);
  assert.match(editor, /onKeyDown=\{event => menuKeys\(event, \(\) => setMenu\(false\)\)\}/);

  // The dialog takes the focus when it opens; the title field asks for it again afterwards.
  assert.match(studio, /function useDialogField\(select = false\)/);
  assert.match(studio, /<Input id=\{field\} value=\{title\}/);
  assert.match(studio, /<Input\s+id=\{field\}\s+value=\{confirm\}/);

  const css = source("src/components/admin/presentations/presentations.module.css");
  const coarse = css.slice(css.lastIndexOf("@media (pointer: coarse)"));
  assert.match(coarse, /\.segmented button \{\s*min-height: 44px;/);
  assert.match(coarse, /\.version :global\(\.cms-button\) \{\s*min-width: 44px;/);
});
