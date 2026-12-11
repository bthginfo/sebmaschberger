import test, { before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Pictures of the website's media library in the Social Studio, through the real API route with stand-ins for
// "server-only", next/headers (a cookie jar) and next/cache, and an empty temporary data directory (never .data).
// A local installation keeps uploads in `.data/media` (address /api/media/local/…): the studio has to read them too,
// or every uploaded website picture shows as a broken tile and cannot be placed.

const repository = process.cwd();
const source = (file: string) => readFileSync(path.join(repository, file), "utf8");
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-social-media-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
process.env.WS_LOCAL_DATA_DIR = path.join(root, ".data");
const stub = (name: string, code: string) => {
  writeFileSync(path.join(root, name), code);
  return pathToFileURL(path.join(root, name)).href;
};
const nextHeaders = stub(
  "next-headers.cjs",
  "const jar=globalThis.__socialMediaCookies=new Map();exports.cookies=async()=>({has:name=>jar.has(name),get:name=>jar.has(name)?{name,value:jar.get(name)}:undefined,set:(name,value)=>{jar.set(name,value);},delete:name=>{jar.delete(name);}});exports.headers=async()=>new Headers();",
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
const jar = () => (globalThis as unknown as { __socialMediaCookies: Map<string, string> }).__socialMediaCookies;

let route: typeof import("../src/app/api/admin/social/[[...action]]/route");
let db: typeof import("../src/lib/db");
let owner = "";

async function get(pathname: string, session = owner) {
  jar().clear();
  if (session) jar().set("ws_admin_session", session);
  const response = await route.GET(
    new Request("http://localhost" + pathname, { headers: { origin: "http://localhost" } }),
  );
  return response;
}

before(async () => {
  const { hashPassword } = await import("../src/lib/security");
  process.env.ADMIN_INITIAL_PASSWORD_HASH = await hashPassword("social-media-test-passwort");
  db = await import("../src/lib/db");
  const state = await db.getState();
  const draft = structuredClone(state.draft);
  draft.config.modules = { ...draft.config.modules, socialStudio: { enabled: true } };
  await db.saveDraft(draft, state.revision);
  route = await import("../src/app/api/admin/social/[[...action]]/route");
  const { createSession, authConfig } = await import("../src/lib/auth");
  await createSession(await authConfig());
  owner = jar().get("ws_admin_session")!;
});

test("a website picture stored locally reaches the Social Studio; the address stays private and bound to the library", async () => {
  const sharp = (await import("sharp")).default;
  const { putLocalMedia, LOCAL_MEDIA_PREFIX } = await import("../src/lib/local-media");
  const bytes = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#cb7241" } })
    .webp()
    .toBuffer();
  const { url } = await putLocalMedia(bytes);
  assert.ok(url.startsWith(LOCAL_MEDIA_PREFIX));
  const id = crypto.randomUUID();
  await db.setRecord("media", id, {
    id,
    url,
    name: "foto.jpg",
    alt: "",
    type: "image/webp",
    size: bytes.length,
    width: 40,
    height: 30,
    position: "50% 50%",
    createdAt: new Date().toISOString(),
  });

  // The workspace offers the picture under the studio's own address …
  const workspace = (await (await get("/api/admin/social")).json()) as {
    result: { media: { id: string; src: string }[] };
  };
  assert.equal(workspace.result.media.find(item => item.id === id)?.src, "/api/admin/social/media/" + id);
  // … and that address delivers the stored file.
  const picture = await get("/api/admin/social/media/" + id);
  assert.equal(picture.status, 200);
  assert.equal(picture.headers.get("content-type"), "image/webp");
  assert.equal(picture.headers.get("cache-control"), "private, no-store");
  assert.equal(picture.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), bytes);
  const meta = await sharp(Buffer.from(await (await get("/api/admin/social/media/" + id)).arrayBuffer())).metadata();
  assert.equal(meta.width, 40);

  // Without a session there is nothing; a record whose file is gone or whose address leaves the folder answers 404.
  assert.equal((await get("/api/admin/social/media/" + id, "")).status, 401);
  const gone = crypto.randomUUID();
  await db.setRecord("media", gone, {
    id: gone,
    url: LOCAL_MEDIA_PREFIX + crypto.randomUUID() + ".webp",
    name: "weg.jpg",
    alt: "",
    type: "image/webp",
    size: 1,
    createdAt: new Date().toISOString(),
  });
  assert.equal((await get("/api/admin/social/media/" + gone)).status, 404);
  const outside = crypto.randomUUID();
  await db.setRecord("media", outside, {
    id: outside,
    url: LOCAL_MEDIA_PREFIX + "../cms.json",
    name: "x.jpg",
    alt: "",
    type: "image/webp",
    size: 1,
    createdAt: new Date().toISOString(),
  });
  assert.equal((await get("/api/admin/social/media/" + outside)).status, 404);
});

test("the series export holds saved designs only, never the built-in templates", () => {
  const studio = source("src/components/social/social-studio.tsx");
  assert.match(studio, /const savedDesigns = projects\.filter\(item => item\.revision > 0\);/);
  assert.match(studio, /const selection = savedDesigns\.filter\(item => item\.kind === batchKind\);/);
  assert.match(studio, /\{savedDesigns\.filter\(item => item\.kind === "post"\)\.length\} Posts/);
  assert.match(studio, /\{savedDesigns\.filter\(item => item\.kind === "reel"\)\.length\} Reels/);
  assert.match(studio, /disabled=\{exporting \|\| !savedDesigns\.some\(item => item\.kind === batchKind\)\}/);
  assert.doesNotMatch(studio, /projects\.filter\(item => item\.kind === batchKind\)/);
});
