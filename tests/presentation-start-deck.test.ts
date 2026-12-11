import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// "Neue Präsentation → Startfolge" takes the start deck of an optional project brand package
// (src/lib/presentation-studio/brands/site, not part of the starter) for presentations in the package's language and the
// generic start deck otherwise. The test works in a temporary directory with such a package and its own data folder.

const repository = process.cwd();
const root = mkdtempSync(path.join(tmpdir(), "ws-presentation-start-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
process.env.WS_LOCAL_DATA_DIR = path.join(root, "data");
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const stub = (name: string, code: string) => {
  writeFileSync(path.join(root, name), code);
  return pathToFileURL(path.join(root, name)).href;
};
const nextHeaders = stub(
  "next-headers.cjs",
  "exports.cookies=async()=>({get:()=>undefined,set:()=>{},delete:()=>{}});exports.headers=async()=>new Map();",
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
const brandDir = path.join(root, "src/lib/presentation-studio/brands/site");
mkdirSync(brandDir, { recursive: true });
writeFileSync(
  path.join(brandDir, "brand.json"),
  JSON.stringify({ id: "site", name: "Beispiel GmbH", lang: "de", deck: "start.deck.txt" }),
);
writeFileSync(
  path.join(brandDir, "start.deck.txt"),
  "---\ntitle: Projekt-Startfolge\nlang: de\n---\nlayout: title\ntitle: Projekt-Startfolge\n\n---\nlayout: chapter\neyebrow: Kapitel eins\ntitle: Unser Weg.\n\n---\nlayout: closing\ntitle: Danke.\n",
);

test("Startfolge: the project package's deck in its language, the generic deck otherwise, the title in the head block only", async () => {
  const { hashPassword } = await import(path.join(repository, "src/lib/security"));
  process.env.ADMIN_INITIAL_PASSWORD_HASH = await hashPassword("start-deck-test-passwort");
  process.chdir(root);
  const db = await import(path.join(repository, "src/lib/db"));
  const state = await db.getState();
  const draft = structuredClone(state.draft);
  draft.config.modules = { ...draft.config.modules, presentationStudio: { enabled: true } };
  await db.saveDraft(draft, state.revision);
  const { buildPresentation } = await import(path.join(repository, "src/lib/presentations/store"));
  const { deckFacts } = await import(path.join(repository, "src/lib/presentations/merge"));
  const actor = { kind: "admin" as const, person: { id: "owner", name: "Inhaber" }, siteRole: "owner" as const };
  const own = await buildPresentation({ title: "Angebot Müller", source: "start", lang: "de" }, actor);
  const facts = deckFacts(own.script);
  assert.deepEqual(
    facts.outline.map((slide: { layout: string }) => slide.layout),
    ["title", "chapter", "closing"],
  );
  assert.equal(facts.title, "Angebot Müller");
  assert.equal(own.title, "Angebot Müller");
  assert.match(own.script, /^layout: title\ntitle: Projekt-Startfolge$/m, "the slides stay as the package wrote them");
  const english = await buildPresentation({ title: "Offer", source: "start", lang: "en" }, actor);
  assert.deepEqual(
    deckFacts(english.script).outline.map((slide: { layout: string }) => slide.layout),
    ["title", "agenda", "statement", "cards", "process", "closing"],
  );
  assert.match(english.script, /title: Agenda/);
});
