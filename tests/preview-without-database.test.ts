import test, { before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { previewWithoutDatabase } from "../src/lib/database-policy";

// A Vercel preview deployment without DATABASE_URL shows the seed content read-only: it builds, it never writes, and
// the CMS login is closed. Production without a database still fails. The modules are loaded with the preview
// environment set, in an empty temporary directory, with stand-ins for "server-only" and next/headers.
const repository = process.cwd();
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-preview-seed-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
writeFileSync(
  path.join(root, "next-headers.cjs"),
  "exports.cookies=async()=>({get:()=>undefined,set:()=>{},delete:()=>{}});exports.headers=async()=>new Headers();",
);
const nextHeaders = pathToFileURL(path.join(root, "next-headers.cjs")).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "server-only"
      ? { url: serverOnly, shortCircuit: true }
      : specifier === "next/headers"
        ? { url: nextHeaders, shortCircuit: true }
        : next(specifier, context),
});
Object.assign(process.env, { VERCEL: "1", VERCEL_ENV: "preview" });
delete process.env.DATABASE_URL;
process.chdir(root);

let db: typeof import("../src/lib/db");
before(async () => {
  db = await import("../src/lib/db");
});
const refused = (action: () => Promise<unknown>) =>
  assert.rejects(
    action,
    (error: Error & { status?: number }) => error.status === 503 && error.message === db.PREVIEW_READ_ONLY_MESSAGE,
  );

test("only a Vercel preview without DATABASE_URL is a read-only seed preview", () => {
  assert.equal(previewWithoutDatabase({ VERCEL: "1", VERCEL_ENV: "preview" }), true);
  assert.equal(
    previewWithoutDatabase({ VERCEL: "1", VERCEL_ENV: "preview", DATABASE_URL: "postgres://fixture.invalid/db" }),
    false,
  );
  assert.equal(previewWithoutDatabase({ VERCEL: "1", VERCEL_ENV: "production" }), false);
  assert.equal(previewWithoutDatabase({ VERCEL: "1" }), false);
  assert.equal(previewWithoutDatabase({ VERCEL_ENV: "preview" }), false);
  assert.equal(previewWithoutDatabase({ NODE_ENV: "development" }), false);
});

test("the preview serves the seed content and the seed media without a data directory", async () => {
  const seed = JSON.parse(readFileSync(path.join(repository, "src/data/content.json"), "utf8"));
  assert.equal(db.databaseReadOnly(), true);
  assert.equal(db.databaseConfigured(), false);
  await db.initialize();
  const published = await db.getPublished();
  assert.deepEqual(
    published.pages.map(page => page.slug),
    seed.pages.map((page: { slug: string }) => page.slug),
  );
  assert.equal((await db.getPublishedConfig()).name, seed.config.name);
  assert.equal((await db.getPublicSnapshot("")).content.pages.length, 1);
  const state = await db.getState();
  assert.deepEqual(state.draft, state.published);
  assert.equal((await db.getSettings()).smtp.enabled, false);
  assert.equal(await db.getRecord("analytics-settings", "main"), null, "no measurement in a preview");
  assert.equal(await db.getSessionRecord("fixture-session"), null);
  // Readers get copies: changing one does not change the next read.
  published.config.name = "geändert";
  assert.equal((await db.getPublished()).config.name, seed.config.name);
  assert.equal(existsSync(path.join(root, ".data")), false);
});

test("every write is refused with a plain message and nothing reaches the disk", async () => {
  const state = await db.getState();
  await refused(() => db.saveDraft(state.draft, state.revision));
  await refused(() => db.publish(state.revision));
  await refused(() => db.setRecord("inquiries", "a", { id: "a" }));
  await refused(() => db.deleteRecord("media", "a"));
  await refused(() => db.mutateRecord("counter", "a", 0, value => value + 1));
  await refused(() => db.rateLimit("contact:fixture", 5, 60));
  await refused(() => db.recordFailure("login:fixture", 60));
  await db.dailyCleanup();
  assert.equal((await db.getState()).revision, state.revision);
  assert.equal(existsSync(path.join(root, ".data")), false);
});

test("the CMS login is closed: the route answers 503 before it checks a password", async () => {
  const route = await import("../src/app/api/admin/[...action]/route");
  const response = await route.POST(
    new Request("https://preview.example.invalid/api/admin/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://preview.example.invalid",
        host: "preview.example.invalid",
      },
      body: JSON.stringify({ password: "fixture-password" }),
    }),
  );
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, db.PREVIEW_READ_ONLY_MESSAGE);
  const bootstrap = await route.GET(new Request("https://preview.example.invalid/api/admin/bootstrap"));
  assert.equal(bootstrap.status, 401);
  const source = readFileSync(path.join(repository, "src/app/api/admin/[...action]/route.ts"), "utf8");
  assert.ok(
    source.indexOf("if (databaseReadOnly()) throw new AppError(PREVIEW_READ_ONLY_MESSAGE, 503);") <
      source.indexOf('await rateLimit(ipKey(request, "login")'),
  );
  assert.match(
    readFileSync(path.join(repository, "src/app/(cms-login)/admin/login/page.tsx"), "utf8"),
    /unavailable=\{databaseReadOnly\(\)\}/,
  );
  assert.match(
    readFileSync(path.join(repository, "src/components/admin/admin-login.tsx"), "utf8"),
    /unavailable \? \(\s*<Notice>/,
  );
});

test("production without a database still fails, and a local run still uses .data", () => {
  const script = `
    import { registerHooks } from 'node:module';
    registerHooks({ resolve: (specifier, context, next) => specifier === 'server-only' ? { url: ${JSON.stringify(serverOnly)}, shortCircuit: true } : next(specifier, context) });
    const db = await import(${JSON.stringify(pathToFileURL(path.join(repository, "src/lib/db.ts")).href)});
    try { const content = await db.getPublished(); console.log(JSON.stringify({ ok: true, readOnly: db.databaseReadOnly(), pages: content.pages.length })); }
    catch (error) { console.log(JSON.stringify({ ok: false, status: error.status, message: error.message })); }`;
  const run = (name: string, env: Record<string, string>) => {
    const cwd = path.join(root, name);
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        pathToFileURL(path.join(repository, "node_modules/tsx/dist/loader.mjs")).href,
        "--input-type=module",
        "-e",
        script,
      ],
      {
        cwd: mkdtempSync(cwd),
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          NODE_ENV: "test",
          TSX_TSCONFIG_PATH: path.join(repository, "tsconfig.json"),
          ...env,
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout.trim().split("\n").at(-1)!);
  };
  const production = run("production", { VERCEL: "1", VERCEL_ENV: "production" });
  assert.equal(production.ok, false);
  assert.equal(production.status, 503);
  assert.equal(production.message, "Für die veröffentlichte Website ist DATABASE_URL erforderlich.");
  const unnamed = run("vercel", { VERCEL: "1" });
  assert.equal(unnamed.ok, false);
  const local = run("local", {});
  assert.deepEqual({ ok: local.ok, readOnly: local.readOnly }, { ok: true, readOnly: false });
});
