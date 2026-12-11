import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Neon bills compute while the database is awake and only suspends after five quiet minutes. Public traffic, crawlers
// and idle admin tabs must therefore not query Postgres on every request. These checks keep the cached paths wired.
const read = (file: string) => readFileSync(file, "utf8");

test("the consent banner and privacy page read the statistics switch from the Data Cache", () => {
  assert.match(read("src/app/api/analytics/config/route.ts"), /cachedAnalyticsConfig\(\)/);
  const page = read("src/components/site/published-page.tsx");
  assert.match(page, /const statistics = tracking \|\| privacyPage \? await cachedAnalyticsConfig\(\) : undefined;/);
  assert.match(
    page,
    /analyticsPrivacy\(statistics!, privacyLanguage\),\s+cachedNewsletterDisclosure\(privacyLanguage\)/,
  );
  assert.doesNotMatch(page, /analytics\.publicConfig\(\)|newsletter\.disclosure\(\)/);
  assert.match(
    read("src/app/api/admin/analytics/route.ts"),
    /revalidatePublicSettings\(\);\s+revalidatePath\("\/", "layout"\);[\s\S]*revalidatePublicSettings\(\);\s+revalidatePath\("\/", "layout"\);/,
  );
  assert.match(
    read("src/app/api/admin/newsletter/route.ts"),
    /if \(command\.action !== "pump"\) revalidatePublicSettings\(\);\s+if \(command\.action === "settings"\) \{\s+revalidatePath\("\/datenschutz"\);\s+revalidatePath\("\/en\/privacy"\);\s+\}/,
  );
});

test("unknown addresses are answered from the cached index before any page query", () => {
  const page = read("src/components/site/published-page.tsx");
  const guard = page.indexOf("if (!resolvePage(index, slug, query)) return null;"),
    snapshot = page.indexOf("await publicPageSnapshot(slug)");
  assert.ok(guard > 0 && snapshot > guard);
});

test("bots are dropped before the Postgres rate limit; signed-out admin probes and the favicon use cached reads", () => {
  const event = read("src/app/api/analytics/event/route.ts");
  assert.ok(event.indexOf("bot|crawler|spider") < event.indexOf("await rateLimit("));
  const language = read("src/lib/admin-i18n/server.ts");
  assert.match(language, /signedIn\s+\? \(await getDraftConfig\(\)/);
  assert.match(language, /cachedWorkspaceLanguage\(\)/);
  const branding = read("src/lib/workspace-push/branding.ts");
  assert.match(branding, /const files = await cachedFiles\(version\);/);
  assert.match(branding, /revalidateTag\(brandIconTag, \{ expire: 0 \}\);/);
});

test("the live statistics view polls once a minute and pauses after ten minutes", () => {
  const panel = read("src/lib/workspace/analytics-panel.ts");
  assert.match(panel, /const livePollMs = 60_000,\s+liveWatchMs = 10 \* 60_000;/);
  assert.doesNotMatch(panel, /20_000/);
});

test("the published index alone resolves every public address, so the guard never hides a real page", async () => {
  const seed = (await import("../src/data/content.json")).default;
  const { projectPublicContent, packPublicSnapshot, unpackPublicSnapshot } =
    await import("../src/lib/public-projection");
  const { resolvePage, publicPages } = await import("../src/lib/blog");
  type Content = import("../src/lib/types").WebsiteContent;
  type Post = import("../src/lib/types").BlogPost;
  const content = structuredClone(seed) as Content;
  content.config.blog = {
    enabled: true,
    title: "Aktuelles",
    description: "Beiträge",
    slug: "blog",
    layout: "cards",
    showInNavigation: false,
    navLabel: "Aktuelles",
  };
  const post: Post = {
    id: "one",
    slug: "one",
    title: "Beitrag",
    excerpt: "Auszug",
    author: "Unternehmen",
    date: "2026-10-28",
    updatedAt: "2026-10-28",
    status: "published",
    seo: { title: "Beitrag", description: "Auszug" },
    sections: structuredClone(content.pages[0].sections),
  };
  content.posts = [post, { ...structuredClone(post), id: "draft", slug: "draft", status: "draft" }];
  const index = unpackPublicSnapshot<{ content: Content }>(
    packPublicSnapshot({ content: projectPublicContent(content), siteUrl: "https://example.test" }),
  ).content;
  const addresses = publicPages(content).map(page => page.slug);
  assert.ok(addresses.includes("blog") && addresses.includes("blog/one"));
  for (const slug of addresses) assert.ok(resolvePage(index, slug), `index misses ${slug}`);
  for (const slug of ["wp-login.php", "blog/draft", "gibts/nicht", ".env"])
    assert.equal(resolvePage(index, slug), undefined, slug);
});

test("public widgets read cached lists; the writes that change them expire the cache", () => {
  assert.match(read("src/app/api/reservations/route.ts"), /const settings = await publicSettings\("cache"\);/);
  assert.match(read("src/app/api/newsletter/subscribe/route.ts"), /json\(await cachedNewsletterInfo\(/);
  assert.match(
    read("src/app/api/admin/newsletter/route.ts"),
    /if \(command\.action !== "pump"\) revalidatePublicSettings\(\);/,
  );
  const consultations = read("src/app/api/consultations/route.ts");
  assert.match(consultations, /slots: await cachedAvailability\(\)/);
  assert.match(consultations, /revalidateConsultations\(\);\s+return json\(booked, 201\);/);
  assert.match(
    read("src/app/api/admin/consultations/route.ts"),
    /if \(input\.action !== "seen"\) revalidateConsultations\(\);/,
  );
  assert.match(read("src/app/api/commerce/catalog/route.ts"), /json\(await cachedCatalog\(\)\)/);
  assert.match(
    read("src/app/api/commerce/webhook/route.ts"),
    /await handleStripeEvent\(event\);\s+revalidateCatalog\(\);/,
  );
  const publishing = read("src/lib/publishing-cache.ts");
  assert.match(
    publishing,
    /revalidateTag\("ws-consultations-public", \{ expire: 0 \}\);\s+revalidateTag\("ws-commerce-catalog", \{ expire: 0 \}\);/,
  );
  assert.match(
    read("src/lib/server/public-widgets.ts"),
    /consultationsTag = "ws-consultations-public";\s+export const catalogTag = "ws-commerce-catalog";/,
  );
});

test("probes of the agent endpoints read on/off from the cached discovery, not from Postgres", () => {
  // /api/mcp answers 404 while agent access is off and takes the origin from the cached discovery; the consent page too.
  const mcp = read("src/app/api/mcp/route.ts");
  const gate = mcp.indexOf("await agentDiscovery()"),
    off = mcp.search(/if \(!discovery\.enabled\)\s+return Response\.json/),
    handler = mcp.indexOf("return agentHttp(");
  assert.ok(gate > 0 && off > gate && handler > off, "on/off is checked before the MCP handler runs");
  assert.match(mcp, /origin: async \(\) => discovery\.origin/);
  assert.doesNotMatch(mcp, /getSettings\(/);
  const consent = read("src/lib/server/agents/consent.ts");
  assert.match(
    consent,
    /const discovery = await agentDiscovery\(\),\s+origin = discovery\.origin;\n\s+if \(!discovery\.enabled \|\|[^\n]*\n[^\n]*\n\s+const session = await request\.session\(\);/,
  );
  assert.doesNotMatch(consent, /getSettings\(|agentAccess\.control\(\)/);
  assert.match(
    read("src/app/admin/agents/authorize/page.tsx"),
    /\{\s+session: getSession,\s+host:/,
    "the session is read only after the gate",
  );
  // Requests without a well-formed key or token stop before the Postgres rate limit.
  const transport = read("src/lib/server/agents/transport.ts");
  assert.ok(
    transport.indexOf("if (!BEARER.test(") > 0 &&
      transport.indexOf("if (!BEARER.test(") < transport.indexOf('await deps.limit("request")'),
  );
  assert.match(
    transport,
    /try \{\s+await access\.check\(grant, scope\);\s+await limitCall\?\.\(grant, name\);\s+const value = await run\(/,
  );
});
