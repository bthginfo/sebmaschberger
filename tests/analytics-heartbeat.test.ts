import test, { afterEach, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { startFirstPartyAnalytics } from "../src/lib/analytics/client";

// Every statistics event is a Postgres write, and Neon only sleeps after five quiet minutes. An open tab nobody reads
// must stay silent, a reader sends at most one heartbeat per minute of focused reading, and leaving sends the final time.
const keys = ["window", "document", "location", "localStorage", "sessionStorage", "fetch"] as const;
const original = new Map(keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
let events: { pageId: string; path: string; engagedMs: number }[] = [],
  focused = true;
let documentMock: EventTarget & { referrer: string; visibilityState: string; hasFocus: () => boolean };
const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => void values.set(k, v),
    removeItem: (k: string) => void values.delete(k),
  };
};
const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
};
async function advance(ms: number) {
  for (let left = ms; left > 0; left -= 500) {
    mock.timers.tick(Math.min(500, left));
    await flush();
  }
}
beforeEach(() => {
  mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: Date.parse("2026-11-28T10:00:00Z") });
  events = [];
  focused = true;
  documentMock = Object.assign(new EventTarget(), {
    referrer: "",
    visibilityState: "visible",
    hasFocus: () => focused,
  });
  const fakeFetch = async (url: string, init: RequestInit) => {
    if (url === "/api/analytics/consent")
      return Response.json({ token: "token", expiresAt: new Date(Date.now() + 3600000).toISOString() });
    events.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  };
  for (const [k, value] of Object.entries({
    window: new EventTarget(),
    document: documentMock,
    location: new URL("https://own.test/websites"),
    localStorage: memory(),
    sessionStorage: memory(),
    fetch: fakeFetch,
  }))
    Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
});
afterEach(() => {
  mock.timers.reset();
  for (const [k, descriptor] of original) {
    if (descriptor) Object.defineProperty(globalThis, k, descriptor);
    else delete (globalThis as Record<string, unknown>)[k];
  }
});
const config = { enabled: true, everEnabled: true, generation: 1, retentionDays: 90 as const, goals: [] };

test("an open tab without focus sends only the page view", async () => {
  focused = false;
  const stop = startFirstPartyAnalytics(config);
  await advance(20 * 60000);
  stop();
  assert.equal(events.length, 1);
  assert.equal(events[0].engagedMs, 0);
});

test("focused reading sends at most one heartbeat per minute and the final time when hidden", async () => {
  const stop = startFirstPartyAnalytics(config);
  await advance(5 * 60000);
  assert.ok(events.length >= 5 && events.length <= 6, `events: ${events.length}`);
  const before = events.length;
  await advance(20000);
  Object.assign(documentMock, { visibilityState: "hidden" });
  documentMock.dispatchEvent(new Event("visibilitychange"));
  await flush();
  assert.equal(events.length, before + 1, "final engaged time when the tab is hidden");
  await advance(10 * 60000);
  stop();
  assert.equal(events.length, before + 1, "nothing while hidden");
});

test("navigating sends the final time of the old page and the new page view", async () => {
  const stop = startFirstPartyAnalytics(config);
  await advance(30000);
  (location as unknown as URL).pathname = "/kontakt";
  await advance(1000);
  stop();
  assert.deepEqual(
    events.map(e => e.path),
    ["/websites", "/websites", "/kontakt"],
  );
  assert.ok(events[1].engagedMs >= 15000);
});
