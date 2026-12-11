import test from "node:test";
import assert from "node:assert/strict";
import { startFirstPartyAnalytics, clearFirstPartyAnalytics } from "../src/lib/analytics/client";
test("disabled statistics have no side effects; server withdrawal stops timers and clears identifiers", async () => {
  const keys = ["window", "document", "location", "localStorage", "sessionStorage", "fetch"] as const,
    original = new Map(keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const memory = () => {
    const values = new Map<string, string>();
    return {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
      get size() {
        return values.size;
      },
    };
  };
  const local = memory(),
    session = memory(),
    documentMock = Object.assign(new EventTarget(), { referrer: "", visibilityState: "visible", hasFocus: () => true });
  let calls = 0;
  const fakeFetch = async () => {
    calls++;
    return calls === 1
      ? Response.json({ token: "signed-test-token", expiresAt: new Date(Date.now() + 1800000).toISOString() })
      : Response.json({ error: "Statistics disabled" }, { status: 409 });
  };
  for (const [k, value] of Object.entries({
    window: new EventTarget(),
    document: documentMock,
    location: new URL("https://own.test/websites"),
    localStorage: local,
    sessionStorage: session,
    fetch: fakeFetch,
  }))
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  let stop = () => {};
  try {
    const config = { enabled: false, everEnabled: true, generation: 2, retentionDays: 90 as const, goals: [] };
    stop = startFirstPartyAnalytics(config);
    assert.equal(calls, 0);
    assert.equal(local.size, 0);
    location.pathname = "/admin";
    stop = startFirstPartyAnalytics({ ...config, enabled: true });
    assert.equal(local.size, 0);
    assert.equal(calls, 0);
    location.pathname = "/websites";
    stop = startFirstPartyAnalytics({ ...config, enabled: true });
    assert.equal(local.size, 1);
    assert.equal(session.size, 1);
    for (let n = 0; n < 20 && local.size; n++) await new Promise(r => setTimeout(r, 10));
    assert.equal(calls, 2);
    assert.equal(local.size, 0);
    assert.equal(session.size, 0);
    await new Promise(r => setTimeout(r, 550));
    assert.equal(calls, 2);
    stop();
    clearFirstPartyAnalytics();
  } finally {
    stop();
    for (const k of keys) {
      const descriptor = original.get(k);
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});
