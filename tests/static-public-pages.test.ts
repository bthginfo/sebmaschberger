import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { hasCmsSessionHint, CMS_SESSION_HINT_COOKIE } from "../src/lib/cms-session-hint";
import { pageContextScripts } from "../src/lib/consent/runtime";
import type { ConsentScript } from "../src/lib/consent/model";

// Public pages are prerendered and served from the CDN; publishing, settings and statistics changes revalidate them.
// A single headers() or cookies() call in the root layout or a public page module turns every page back into a
// per-request render (private, no-store; one function invocation per view). These checks keep the static wiring.
const root = new URL("../", import.meta.url).pathname;
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const staticImports = (source: string) =>
  [...code(source).matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)].map(
    match => match[1],
  );
function resolve(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? path.join("src", specifier.slice(2))
    : specifier.startsWith(".")
      ? path.join(path.dirname(from), specifier)
      : null;
  if (!base) return null;
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mjs`,
    `${base}.js`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ]) {
    if (existsSync(path.join(root, candidate)) && statSync(path.join(root, candidate)).isFile()) return candidate;
  }
  return null;
}
/** Project files reachable from `entry` through static imports. */
function reachable(entry: string) {
  const files = new Set<string>(),
    queue = [entry];
  while (queue.length) {
    const file = queue.pop()!;
    if (files.has(file) || file.endsWith(".css") || file.endsWith(".json")) continue;
    files.add(file);
    for (const specifier of staticImports(read(file))) {
      const target = resolve(file, specifier);
      if (target) queue.push(target);
    }
  }
  return [...files];
}
const requestApis = /\bfrom\s+['"]next\/headers['"]|\b(?:cookies|headers|draftMode|connection)\(\)/;
const publicRoutes = [
  "src/app/page.tsx",
  "src/app/[...slug]/page.tsx",
  "src/app/shop/widerruf/page.tsx",
  "src/app/sitemap.ts",
  "src/app/robots.ts",
  "src/app/llms.txt/route.ts",
];

test("the root layout reads no request data", () => {
  const layout = code(read("src/app/layout.tsx"));
  assert.doesNotMatch(layout, requestApis);
  assert.doesNotMatch(layout, /export default async function/);
  // This website's <html> carries more attributes, so Prettier puts each on its own line.
  assert.match(layout, /<html\s+lang="de"/);
  assert.doesNotMatch(layout, /force-dynamic/);
});

test("public page modules and everything they import read no cookies or headers", () => {
  for (const entry of ["src/app/layout.tsx", ...publicRoutes, "src/app/not-found.tsx"]) {
    for (const file of reachable(entry))
      assert.doesNotMatch(code(read(file)), requestApis, `${file} (reached from ${entry}) reads request data`);
  }
  const page = code(read("src/components/site/published-page.tsx"));
  assert.doesNotMatch(page, /cookies|SESSION_COOKIE|searchParams/);
});

test("public routes are prerendered and wait for on-demand revalidation", () => {
  for (const file of publicRoutes) {
    const source = code(read(file));
    assert.match(source, /export const revalidate ?= ?false/, file);
    assert.doesNotMatch(source, /force-dynamic|export const dynamic ?=/, file);
  }
  assert.match(read("src/app/[...slug]/page.tsx"), /export const dynamicParams = true;[\s\S]*generateStaticParams/);
  // No proxy (middleware) runs in front of the cached pages: the only one serves the CMS and the members area.
  for (const file of ["src/middleware.ts", "proxy.ts", "middleware.ts"])
    assert.equal(existsSync(path.join(root, file)), false, file);
  assert.match(
    code(read("src/proxy.ts")),
    /export const config = \{ matcher: \[["']\/admin\/:path\*["'], ["']\/members\/:path\*["']\] \};/,
  );
});

test("publishing, settings, statistics and newsletter changes revalidate the prerendered pages", () => {
  const publishing = read("src/lib/publishing-cache.ts");
  for (const call of [
    'revalidateTag("ws-published", { expire: 0 })',
    'revalidatePath("/", "layout")',
    'revalidatePath("/sitemap.xml")',
    'revalidatePath("/robots.txt")',
    'revalidatePath("/llms.txt")',
  ])
    assert.ok(publishing.includes(call), call);
  const admin = read("src/app/api/admin/[...action]/route.ts");
  assert.match(admin, /const state = await publish\(revision\);\n {4}revalidatePublishedSite\(\);/);
  assert.match(admin, /if \(next\.siteUrl !== previous\.siteUrl\) revalidatePublishedSite\(\);/);
  assert.equal(
    (admin.match(/revalidatePublishedSite\(\)/g) ?? []).length,
    4,
    "publish, blog, shop visibility and canonical URL",
  );
  assert.match(
    read("src/lib/content.ts"),
    /\["ws-public-index-v8", databaseCacheNamespace\],\s*\{ tags: \["ws-published"\], revalidate: false \}/,
  );
  // The statistics settings are rendered into every page with a consent banner; their tag reaches those pages.
  const settings = read("src/lib/server/analytics/public.ts");
  assert.match(settings, /cachedAnalyticsConfig = unstable_cache\([^;]*tags: \[publicSettingsTag\], revalidate: false/);
  const analytics = read("src/app/api/admin/analytics/route.ts");
  assert.equal(
    (analytics.match(/revalidatePublicSettings\(\);\n\s*revalidatePath\("\/", "layout"\);/g) ?? []).length,
    2,
  );
  assert.match(
    read("src/app/api/admin/newsletter/route.ts"),
    /if \(command\.action !== "pump"\) revalidatePublicSettings\(\);\n {4}if \(command\.action === "settings"\) \{\n {6}revalidatePath\("\/datenschutz"\);\n {6}revalidatePath\("\/en\/privacy"\);\n {4}\}/,
  );
  // Club fixture lists expire with fixture changes and at least hourly, because "upcoming" depends on the time.
  const fixtures = read("src/lib/club/public-fixtures.ts");
  assert.match(fixtures, /tags: \[tag\], revalidate: false/);
  assert.match(fixtures, /fixtureHour = unstable_cache\([^;]*revalidate: 3600 \}\)/);
  assert.match(
    read("src/components/site/published-page.tsx"),
    /Promise\.all\(\[publicClubFixtures\(\), fixtureHour\(\)\]\)/,
  );
});

test("the consent banner gets the statistics settings with the page instead of requesting them", () => {
  const page = read("src/components/site/published-page.tsx");
  assert.match(page, /const statistics = tracking \|\| privacyPage \? await cachedAnalyticsConfig\(\) : undefined;/);
  assert.match(page, /analytics: tracking \? statistics : undefined,/);
  const banner = read("src/components/site/consent.tsx");
  assert.match(banner, /const nativeConfig = renderedConfig \?\? fetchedConfig;/);
  assert.match(
    banner,
    /if \(!tracking \|\| renderedKey\) return;\n    const abort = new AbortController\(\);\n    const request: Promise<AnalyticsPublic \| null> = fetch\("\/api\/analytics\/config"/,
  );
});

test("English pages correct the prerendered document language", () => {
  assert.match(
    read("src/components/site/published-page.tsx"),
    /\{language !== "de" && <DocumentLanguage lang=\{language\} \/>\}/,
  );
  for (const file of ["src/app/en/appointment/manage/page.tsx", "src/app/en/checkout/preview/[[...view]]/page.tsx"])
    assert.match(read(file), /<DocumentLanguage lang="en" \/>/, file);
  assert.match(read("src/components/site/document-language.tsx"), /document\.documentElement\.lang = lang;/);
});

test("page-context consent scripts stay out of signed-in CMS sessions without a server check", () => {
  const page: ConsentScript = {
    id: "tag",
    name: "Tag",
    enabled: true,
    category: "marketing",
    context: "page",
    kind: "inline",
    source: "void 0",
  };
  const sandbox: ConsentScript = { ...page, id: "pixel", context: "sandbox" };
  assert.deepEqual(pageContextScripts([page, sandbox], ""), [page]);
  assert.deepEqual(pageContextScripts([page, sandbox], "theme=dark; " + CMS_SESSION_HINT_COOKIE + "=1"), []);
  assert.equal(hasCmsSessionHint(CMS_SESSION_HINT_COOKIE + "=1"), true);
  assert.equal(hasCmsSessionHint("x" + CMS_SESSION_HINT_COOKIE + "=1; other=2"), false);
  assert.match(read("src/lib/consent/runtime.ts"), /const trusted = pageContextScripts\(selected, document\.cookie\);/);
  // Login sets the readable hint next to the HttpOnly session, logout removes both, older sessions get it on CMS load.
  const auth = read("src/lib/auth.ts");
  assert.match(
    auth,
    /store\.set\(SESSION_COOKIE, token, \{ httpOnly: true, \.\.\.cookieOptions\(sessionSeconds\) \}\);\n[^\n]*\n  store\.set\(CMS_SESSION_HINT_COOKIE, "1", \{ httpOnly: false, \.\.\.cookieOptions\(sessionSeconds\) \}\);/,
  );
  assert.match(auth, /store\.delete\(SESSION_COOKIE\);\n  store\.delete\(CMS_SESSION_HINT_COOKIE\);/);
  assert.match(
    read("src/app/api/admin/[...action]/route.ts"),
    /if \(action === "bootstrap" && method === "GET"\) \{\n    await ensureCmsSessionHint\(session\);/,
  );
});
