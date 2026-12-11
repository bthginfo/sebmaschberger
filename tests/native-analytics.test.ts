import { analyticsFiltersSchema, cleanDimension } from "../src/lib/analytics/model";
import test from "node:test";
import assert from "node:assert/strict";
import { createAnalyticsService } from "../src/lib/server/analytics/service";
import {
  analyticsPrivacy,
  defaultAnalyticsFilters,
  safeAnalyticsPath,
  type AnalyticsSession,
  type AnalyticsSettings,
} from "../src/lib/analytics/model";
import { buildAnalyticsReport } from "../src/lib/analytics/report";
function fixture() {
  let settings: AnalyticsSettings | null = null,
    time = Date.parse("2026-11-04T10:00:00Z");
  const sessions = new Map<string, AnalyticsSession>();
  const service = createAnalyticsService(
    {
      readSettings: async () => settings,
      mutateSettings: async update => (settings = update(settings)),
      mutateSession: async (id, expected, update) => {
        assert.deepEqual(settings, expected);
        sessions.set(id, update(sessions.get(id) ?? null));
      },
      sessions: async () => [...sessions.values()],
      cleanup: async before => {
        for (const [id, s] of sessions) if (s.startedAt < before) sessions.delete(id);
      },
      clear: async () => {
        sessions.clear();
      },
    },
    () => new Date(time),
  );
  return {
    service,
    sessions,
    advance: (ms: number) => {
      time += ms;
    },
  };
}
test("off by default, signed opt-in required, revocation fences events and privacy follows actual settings", async () => {
  const f = fixture();
  assert.equal((await f.service.publicConfig()).enabled, false);
  assert.equal(analyticsPrivacy(await f.service.publicConfig()), null);
  const consent = {
    visitor: crypto.randomUUID(),
    session: crypto.randomUUID(),
    generation: 1,
    policy: "first-party-v1",
  };
  await assert.rejects(() => f.service.consent(consent));
  const initial = await f.service.admin();
  const settings = await f.service.configure({
    baseRevision: initial.revision,
    enabled: true,
    retentionDays: 30,
    goals: [{ id: "kontakt", label: "Kontakt erreicht", path: "/kontakt" }],
  });
  const { token } = await f.service.consent({ ...consent, generation: settings.generation });
  const pageId = crypto.randomUUID(),
    event = {
      token,
      pageId,
      path: "/kontakt?email=secret",
      engagedMs: 0,
      source: "instagram.com",
      campaign: "neu",
      medium: "social",
      goal: "kontakt",
    };
  await f.service.ingest(event, { userAgent: "Mobile Safari/1", country: "DE" });
  const stored = [...f.sessions.values()][0];
  assert.equal(stored.pages[0].path, "/kontakt");
  assert.notEqual(stored.visitor, consent.visitor);
  assert.notEqual(stored.id, consent.session);
  assert(!JSON.stringify(stored).includes("secret"));
  f.advance(20000);
  await f.service.ingest({ ...event, engagedMs: 20000 }, { userAgent: "Safari", country: "DE" });
  await f.service.ingest({ ...event, engagedMs: 15000 }, { userAgent: "Safari", country: "DE" });
  assert.equal(stored.pages[0].engagedMs, 20000);
  assert.deepEqual(stored.pages[0].goals, ["kontakt"]);
  assert.equal(stored.pages.length, 1);
  await assert.rejects(() =>
    f.service.ingest({ ...event, token: token.slice(0, -1) + "x" }, { userAgent: "x", country: "" }),
  );
  const disclosure = analyticsPrivacy(await f.service.publicConfig());
  assert(disclosure?.paragraphs.join(" ").includes("30 Tagen"));
  await f.service.configure({ baseRevision: settings.revision, enabled: false, retentionDays: 30, goals: [] });
  await assert.rejects(() => f.service.ingest(event, { userAgent: "x", country: "" }));
  assert(analyticsPrivacy(await f.service.publicConfig()));
});
test("expired tokens, bots and private routes do not create analytics sessions", async () => {
  const f = fixture(),
    s = await f.service.admin(),
    config = await f.service.configure({ baseRevision: s.revision, enabled: true, retentionDays: 90, goals: [] }),
    { token } = await f.service.consent({
      visitor: crypto.randomUUID(),
      session: crypto.randomUUID(),
      generation: config.generation,
      policy: "first-party-v1",
    }),
    event = { token, pageId: crypto.randomUUID(), path: "/", engagedMs: 0 };
  await f.service.ingest(event, { userAgent: "Googlebot", country: "" });
  assert.equal(f.sessions.size, 0);
  await f.service.ingest({ ...event, path: "/admin/social" }, { userAgent: "Safari", country: "" });
  assert.equal(f.sessions.size, 0);
  f.advance(31 * 60000);
  await assert.rejects(() => f.service.ingest(event, { userAgent: "Safari", country: "" }));
  for (const path of [
    "/admin",
    "/api/token",
    "/portal/private",
    "/checkout",
    "/demo/name",
    "/magic/secret",
    "https://evil.test/path",
  ])
    assert.equal(safeAnalyticsPath(path), null);
  assert.equal(safeAnalyticsPath("/websites?utm_source=test#foo"), "/websites");
});
test("report deduplicates visitors and views, aligns comparison and applies dimensions and retention", () => {
  const now = new Date("2026-11-04T12:00:00Z"),
    make = (id: string, day: string, device: "mobile" | "desktop" = "mobile"): AnalyticsSession => ({
      id,
      visitor: "same-browser",
      startedAt: day + "T10:00:00.000Z",
      updatedAt: day + "T10:01:00.000Z",
      generation: 1,
      device,
      browser: "Safari",
      country: "DE",
      source: "direkt",
      campaign: "",
      medium: "",
      pages: [{ id: "view-" + id, path: "/", enteredAt: day + "T10:00:00.000Z", engagedMs: 20000, goals: [] }],
    }),
    sessions = [
      make("one", "2026-11-04"),
      make("two", "2026-11-04", "desktop"),
      make("previous", "2026-11-03"),
      make("old", "2026-01-01"),
    ],
    filters = { ...defaultAnalyticsFilters(now), from: "2026-11-04", to: "2026-11-04" },
    report = buildAnalyticsReport(sessions, filters, 90, now);
  assert.equal(report.current.visitors, 1);
  assert.equal(report.current.visits, 2);
  assert.equal(report.current.views, 2);
  assert.equal(report.current.engagedSeconds, 20);
  assert.equal(report.current.bounceRate, 0);
  assert.equal(report.previous?.views, 1);
  assert.equal(report.days[0].previousViews, 1);
  assert.equal(buildAnalyticsReport(sessions, { ...filters, device: "mobile" }, 90, now).current.visits, 1);
  assert.equal(buildAnalyticsReport(sessions, { ...filters, path: "/not-there" }, 90, now).current.views, 0);
  assert.throws(() => buildAnalyticsReport(sessions, { ...filters, from: "2025-01-01" }, 90, now));
});

test("invalid dates and incomplete prior periods cannot produce plausible comparison rates", () => {
  const filters = {
    ...defaultAnalyticsFilters(new Date("2026-11-04T12:00:00Z")),
    from: "2026-11-01",
    to: "2026-11-04",
  };
  assert.equal(analyticsFiltersSchema.safeParse({ ...filters, from: "2026-99-99" }).success, false);
  assert.equal(buildAnalyticsReport([], filters, 30, new Date("2026-11-04T12:00:00Z")).previous?.views, 0);
  assert.equal(
    buildAnalyticsReport([], { ...filters, from: "2026-10-10" }, 30, new Date("2026-11-04T12:00:00Z")).previous,
    null,
  );
  assert.equal(cleanDimension("person@example.test"), "");
  assert.equal(cleanDimension("123456789"), "");
});
