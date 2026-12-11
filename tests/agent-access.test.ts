import test from "node:test";
import assert from "node:assert/strict";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createAgentAccess, assertAgentGrant, type AgentAudit } from "../src/lib/server/agents/access";
import { agentHttp, type AgentToolAdapter } from "../src/lib/server/agents/transport";
import { defaultMcpControl, type McpControl } from "../src/lib/agents/model";
import { agentTextTargets, patchAgentText } from "../src/lib/agents/text";
function fixture() {
  let control: McpControl = defaultMcpControl(),
    time = Date.parse("2026-11-04T10:00:00Z");
  const audits: AgentAudit[] = [];
  const access = createAgentAccess(
    {
      readControl: async () => structuredClone(control),
      mutateControl: async update => {
        control = update(structuredClone(control));
        return control;
      },
      audit: async e => {
        audits.push(e);
      },
      lastUsage: async () => Object.fromEntries(audits.map(a => [a.keyId, a.at])),
    },
    () => new Date(time).toISOString(),
  );
  return {
    access,
    get: () => control,
    advance: (days: number) => {
      time += days * 86400000;
    },
  };
}
test("keys are one-time, hashed, bounded, revocable, scoped and can explicitly be endless", async () => {
  const f = fixture();
  await f.access.admin({ action: "settings", baseRevision: 0, enabled: true }, "owner");
  const request = {
    action: "create",
    baseRevision: 1,
    operationId: crypto.randomUUID(),
    label: "Agent",
    lifetime: "1",
    scopes: ["cms:read"],
  };
  const issued = await f.access.admin(request, "owner");
  assert(issued.key);
  assert(!JSON.stringify(f.get()).includes(issued.key));
  assert.equal((await f.access.admin(request, "owner")).key, null);
  await assert.rejects(() => f.access.admin({ ...request, label: "Different" }, "owner"));
  const grant = await f.access.authenticate("Bearer " + issued.key);
  assert.throws(() => assertAgentGrant(f.get(), grant, "cms:draft"));
  const view = await f.access.workspace("https://cms.test/api/mcp", { configured: false, provider: null, model: null });
  assert(!JSON.stringify(view).includes("requestHash"));
  assert(!JSON.stringify(view).includes("createdBy"));
  f.advance(2);
  await assert.rejects(() => f.access.authenticate("Bearer " + issued.key));
  const endless = await f.access.admin(
    { ...request, operationId: crypto.randomUUID(), baseRevision: 2, lifetime: "endless" },
    "owner",
  );
  assert(endless.key);
  const active = await f.access.authenticate("Bearer " + endless.key);
  assert.equal(f.get().keys.at(-1)!.expiresAt, null);
  await f.access.admin({ action: "revoke", baseRevision: 3, id: active.keyId }, "owner");
  await assert.rejects(() => f.access.check(active));
  await assert.rejects(() => f.access.authenticate("Bearer " + endless.key));
});
test("text patches cannot escape approved plain-text leaves or overwrite a changed value", () => {
  const source = {
    heading: "Hallo",
    primaryHref: "https://safe.test",
    items: [{ id: "one", title: "Titel" }],
    html: { text: "Code" },
  };
  assert.deepEqual(
    agentTextTargets(source).map(x => x.path),
    [["heading"], ["items", 0, "title"]],
  );
  assert.deepEqual(
    patchAgentText(source, { path: ["items", 0, "title"], previousText: "Titel", text: "Neu" }).items[0].title,
    "Neu",
  );
  assert.equal(source.items[0].title, "Titel");
  assert.throws(() =>
    patchAgentText(source, { path: ["primaryHref"], previousText: "https://safe.test", text: "javascript:alert(1)" }),
  );
  assert.throws(() => patchAgentText(source, { path: ["heading"], previousText: "Alt", text: "Neu" }));
  assert.throws(() => patchAgentText(source, { path: ["__proto__", "text"], previousText: "", text: "x" }));
});
test("official HTTP client initializes, lists only authorized tools and reads through actual MCP protocol", async () => {
  const f = fixture();
  await f.access.admin({ action: "settings", baseRevision: 0, enabled: true }, "owner");
  const { key } = await f.access.admin(
    {
      action: "create",
      baseRevision: 1,
      operationId: crypto.randomUUID(),
      label: "Client",
      lifetime: "30",
      scopes: ["cms:read"],
    },
    "owner",
  );
  let reads = 0;
  const adapter: AgentToolAdapter = {
    workspace: async () => {
      reads++;
      return { revision: 7, pages: [] };
    },
    page: async () => ({}),
    help: async () => ({}),
    updateText: async () => {
      throw Error("No write");
    },
    createPage: async () => ({}),
    createSocial: async () => ({}),
    analytics: async () => ({}),
  };
  const fetcher: typeof fetch = async (url, init) =>
    agentHttp(new Request(typeof url === "string" ? url : url instanceof URL ? url.href : url, init), {
      access: f.access,
      adapter,
      origin: async () => "https://cms.test",
      limit: async () => {},
      safeError: () => "Rejected",
    });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("https://cms.test/api/mcp"), {
    requestInit: { headers: { Authorization: "Bearer " + key } },
    fetch: fetcher,
  });
  try {
    await client.connect(transport);
    const tools = await client.listTools();
    assert.deepEqual(
      tools.tools.map(t => t.name),
      ["cms_workspace", "cms_read_page", "cms_help"],
    );
    const result = await client.callTool({ name: "cms_workspace", arguments: {} });
    assert.equal(reads, 1);
    assert.equal(JSON.parse((result.content as Array<{ text: string }>)[0].text).revision, 7);
    const denied = await client.callTool({ name: "cms_create_page", arguments: {} }).catch(e => e);
    assert(denied);
    const foreign = await fetcher("https://cms.test/api/mcp", {
      method: "POST",
      headers: { origin: "https://evil.test", authorization: "Bearer " + key },
    });
    assert.equal(foreign.status, 403);
    const unauthorized = await fetcher("https://cms.test/api/mcp", { method: "POST" });
    assert.equal(unauthorized.status, 401);
    await f.access.admin({ action: "settings", baseRevision: 2, enabled: false }, "owner");
    await assert.rejects(() => client.callTool({ name: "cms_workspace", arguments: {} }));
  } finally {
    await client.close();
  }
});
test("the tool list is read only after origin, key and rate limit; a failing read answers cleanly; script sizes match the body limit", async () => {
  const f = fixture();
  await f.access.admin({ action: "settings", baseRevision: 0, enabled: true }, "owner");
  const { key } = await f.access.admin(
    {
      action: "create",
      baseRevision: 1,
      operationId: crypto.randomUUID(),
      label: "Lazy",
      lifetime: "30",
      scopes: ["cms:read"],
    },
    "owner",
  );
  let reads = 0;
  const tools: AgentToolAdapter = {
    workspace: async () => ({ revision: 1, pages: [] }),
    page: async () => ({}),
    help: async () => ({}),
    updateText: async () => ({}),
    createPage: async () => ({}),
    createSocial: async () => ({}),
    analytics: async () => ({}),
  };
  const send = (adapter: () => Promise<AgentToolAdapter>, headers: Record<string, string>, limit = async () => {}) =>
    agentHttp(
      new Request("https://cms.test/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      { access: f.access, adapter, origin: async () => "https://cms.test", limit, safeError: () => "Rejected" },
    );
  const lazy = async () => {
    reads++;
    return tools;
  };
  assert.equal((await send(lazy, { origin: "https://evil.test", authorization: "Bearer " + key })).status, 403);
  assert.equal((await send(lazy, {})).status, 401);
  assert.equal(
    (
      await send(lazy, { authorization: "Bearer " + key }, async () => {
        throw new Error("limited");
      })
    ).status,
    500,
  );
  assert.equal(reads, 0, "no database read before origin, key and rate limit");
  const failing = await send(
    async () => {
      throw new Error("database down");
    },
    { authorization: "Bearer " + key },
  );
  assert.equal(failing.status, 503);
  assert.match((await failing.json()).error, /nicht erreichbar/);
  const { MCP_MAX_REQUEST_BYTES, agentPresentationCreateSchema, agentPresentationUpdateSchema } =
    await import("../src/lib/server/agents/transport");
  const { MAX_SCRIPT_BYTES } = await import("../src/lib/presentations/model");
  assert(
    MCP_MAX_REQUEST_BYTES >= MAX_SCRIPT_BYTES * 1.2 && MCP_MAX_REQUEST_BYTES < 4_500_000,
    "a full script fits into one request, below the platform limit",
  );
  const operationId = crypto.randomUUID();
  assert.equal(
    agentPresentationCreateSchema.safeParse({ operationId, title: "X", script: "ä".repeat(MAX_SCRIPT_BYTES / 2) })
      .success,
    true,
  );
  assert.equal(
    agentPresentationCreateSchema.safeParse({ operationId, title: "X", script: "ä".repeat(MAX_SCRIPT_BYTES / 2 + 1) })
      .success,
    false,
    "bytes, not characters",
  );
  assert.equal(
    agentPresentationUpdateSchema.safeParse({
      operationId,
      id: crypto.randomUUID(),
      baseRevision: 1,
      replace: Array.from({ length: 20 }, (_, i) => ({ id: "s" + i, script: "x".repeat(40000) })),
    }).success,
    false,
    "slide scripts together within the script limit",
  );
});

test("every tool call counts, also inside a JSON-RPC batch; malformed keys stop before any rate-limit write", async () => {
  const f = fixture();
  await f.access.admin({ action: "settings", baseRevision: 0, enabled: true }, "owner");
  const { key } = await f.access.admin(
    {
      action: "create",
      baseRevision: 1,
      operationId: crypto.randomUUID(),
      label: "Batch",
      lifetime: "30",
      scopes: ["cms:read"],
    },
    "owner",
  );
  const adapter: AgentToolAdapter = {
    workspace: async () => ({ revision: 1, pages: [] }),
    page: async () => ({}),
    help: async () => ({}),
    updateText: async () => ({}),
    createPage: async () => ({}),
    createSocial: async () => ({}),
    analytics: async () => ({}),
  };
  let requests = 0,
    calls = 0;
  const tools: string[] = [];
  const batch = Array.from({ length: 5 }, (_, index) => ({
    jsonrpc: "2.0",
    id: index + 1,
    method: "tools/call",
    params: { name: "cms_workspace", arguments: {} },
  }));
  const send = (authorization: string | null, limitCall: (grant: unknown, tool: string) => Promise<void>) =>
    agentHttp(
      new Request("https://cms.test/api/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-03-26",
          ...(authorization ? { authorization } : {}),
        },
        body: JSON.stringify(batch),
      }),
      {
        access: f.access,
        adapter,
        origin: async () => "https://cms.test",
        limit: async () => {
          requests++;
        },
        limitCall,
        safeError: e => (e instanceof Error ? e.message : "Rejected"),
      },
    );
  const answers = async (response: Response) =>
    (await response.text())
      .split("\n")
      .filter(line => line.startsWith("data: "))
      .map(line => JSON.parse(line.slice(6)))
      .flat();
  const all = await answers(
    await send("Bearer " + key, async (_grant, tool) => {
      calls++;
      tools.push(tool);
    }),
  );
  assert.equal(requests, 2, "one HTTP request: the network and the key limit once each");
  assert.equal(calls, 5, "five tool calls in one batch count five times");
  assert.deepEqual([...new Set(tools)], ["cms_workspace"]);
  assert.equal(all.filter(answer => answer.result && !answer.result.isError).length, 5);
  // Over the per-call limit: the call is refused with the rate-limit code, the tool does not run.
  const { AgentAccessError } = await import("../src/lib/server/agents/access");
  let limitedCalls = 0;
  const refused = await answers(
    await send("Bearer " + key, async () => {
      if (++limitedCalls > 3) throw new AgentAccessError("Zu viele Anfragen.", 429, "AGENT_RATE_LIMIT");
    }),
  );
  assert.equal(refused.filter(answer => answer.result && !answer.result.isError).length, 3);
  assert.equal(
    refused.filter(answer => answer.result?.isError && /AGENT_RATE_LIMIT/.test(answer.result.content[0].text)).length,
    2,
  );
  // No key, a malformed key, another scheme: 401 without touching the rate limit (no database write for probes).
  requests = 0;
  assert.equal((await send(null, async () => {})).status, 401);
  assert.equal((await send("Bearer nonsense", async () => {})).status, 401);
  assert.equal((await send("Bearer cmsmcp_" + "0".repeat(32) + ".short", async () => {})).status, 401);
  assert.equal((await send("Basic " + Buffer.from("a:b").toString("base64"), async () => {})).status, 401);
  assert.equal(requests, 0);
});

test("a new password ends the keys and OAuth connections of that account only, kept in the history", async () => {
  const f = fixture();
  await f.access.admin({ action: "settings", baseRevision: 0, enabled: true }, "admin");
  const first = await f.access.admin(
    {
      action: "create",
      baseRevision: 1,
      operationId: crypto.randomUUID(),
      label: "Eins",
      lifetime: "30",
      scopes: ["cms:read"],
    },
    "admin",
  );
  await f.access.admin(
    {
      action: "create",
      baseRevision: 2,
      operationId: crypto.randomUUID(),
      label: "Zwei",
      lifetime: "endless",
      scopes: ["cms:read"],
    },
    "admin",
  );
  const connection = await f.access.connect({
    label: "Claude",
    scopes: ["cms:read"],
    lifetime: "30",
    owner: "admin",
    oauth: { client: "Claude", host: "claude.ai", kind: "metadata" },
    reference: "ref",
  });
  const grant = await f.access.authenticate("Bearer " + first.key);
  assert.equal(await f.access.revokeAll("redaktion.beispiel"), 0, "a team account issues no keys");
  const revision = f.get().revision;
  assert.equal(await f.access.revokeAll("admin"), 3);
  assert.equal(f.get().enabled, true, "the switch stays as it was");
  assert.equal(f.get().revision, revision + 1);
  assert.ok(
    f.get().keys.every(entry => entry.revokedAt),
    "revoked, still listed",
  );
  assert.ok(f.get().keys.some(entry => entry.id === connection.id));
  await assert.rejects(() => f.access.check(grant));
  await assert.rejects(() => f.access.authenticate("Bearer " + first.key));
  assert.equal(await f.access.revokeAll("admin"), 0, "nothing left to end");
  assert.equal(f.get().revision, revision + 1, "no write without an active key");
});

test("agent writes count against a daily quota and stop at 150 presentations; a new password ends the agent keys", async () => {
  const { readFileSync } = await import("node:fs");
  const source = (file: string) => readFileSync(file, "utf8");
  const store = source("src/lib/server/agents/store.ts");
  assert.match(store, /export const AGENT_WRITE_KB_PER_DAY = 20 \* 1024;/);
  assert.match(store, /export const AGENT_MAX_PRESENTATIONS = 150;/);
  assert.match(
    store,
    /consumeQuota\(\s+"mcp-write-kb:" \+ g\.keyId,\s+Buffer\.byteLength\(JSON\.stringify\(input\)\) \/ 1024,\s+AGENT_WRITE_KB_PER_DAY,\s+86400,\s+\)/,
  );
  assert.match(store, /create: async \(g, input\) => \{\s+await agentWriteQuota\(g, input\);/);
  assert.match(store, /update: async \(g, input\) => \{\s+await agentWriteQuota\(g, input\);/);
  assert.match(
    store,
    /if \(\(await countRecords\("presentations"\)\) >= AGENT_MAX_PRESENTATIONS\)\s+throw new AppError/,
  );
  const db = source("src/lib/db.ts");
  assert.match(
    db,
    /export async function rateLimit\(key: string, max: number, windowSeconds: number\): Promise<void> \{\s+return consumeQuota\(key, 1, max, windowSeconds\);\s+\}/,
  );
  assert.match(db, /export async function countRecords\(collection: string\): Promise<number>/);
  const route = source("src/app/api/admin/[...action]/route.ts");
  assert.match(
    route,
    /await changePassword\(verified, await hashPassword\(values\.newPassword\), session\.accountId\);\n(?:[^\n]*\/\/[^\n]*\n)+\s*const agentKeysEnded = await \(\s+await import\("@\/lib\/server\/agents\/access-store"\)\s+\)\.agentAccess\.revokeAll\(session\.accountId \?\? "admin"\);\n\s*return json\(\{ ok: true, agentKeysEnded \}\);/,
  );
  assert.match(
    source("src/components/admin/site-settings.tsx"),
    /agentKeysEnded > 0\s+\? " " \+\s+t\(\s+"Alle KI-Verbindungen und API-Schlüssel wurden getrennt\./,
  );
  assert.match(
    source("src/lib/server/agents/oauth.ts"),
    /if \(process\.env\.VERCEL\) throw new Error\("AUTH_SECRET fehlt oder ist zu kurz/,
  );
  // The local fallback is one value per process (globalThis), not one per loaded copy of the module (dev server bundles).
  assert.match(
    source("src/lib/server/agents/oauth.ts"),
    /return \(fallbackSecrets\.wsOauthFallbackSecret \?\?= randomBytes\(32\)/,
  );
  assert.doesNotMatch(source("src/lib/server/agents/oauth.ts"), /^const processSecret =/m);
  const mcp = source("src/app/api/mcp/route.ts");
  assert.match(
    mcp,
    /limitCall: grant =>\s+limited\(async \(\) => \{\s+await rateLimit\("mcp-call:" \+ grant\.keyId, 60, 60\);\s+await rateLimit\("mcp-day:" \+ grant\.keyId, 2000, 86400\);\s+\}\)/,
  );
});
