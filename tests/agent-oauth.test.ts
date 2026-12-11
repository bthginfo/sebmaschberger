import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
  discoverOAuthServerInfo,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  type StoredOAuthClientInformation,
  type StoredOAuthTokens,
} from "@modelcontextprotocol/client";
import { createAgentAccess, type AgentAudit } from "../src/lib/server/agents/access";
import { agentHttp, type AgentToolAdapter } from "../src/lib/server/agents/transport";
import {
  createAgentOAuth,
  consentClient,
  consentProof,
  consentScopes,
  validConsentProof,
  OAUTH_COLLECTIONS,
  type RecordStore,
} from "../src/lib/server/agents/oauth";
import {
  registerHttp,
  resourceMetadataHttp,
  revokeHttp,
  serverMetadataHttp,
  tokenHttp,
  type OAuthHttpDeps,
} from "../src/lib/server/agents/oauth-http";
import {
  ClientMetadataError,
  clientMetadataUrlProblem,
  fetchClientMetadataDocument,
  parseClientMetadataDocument,
  publicAddress,
  redirectMatches,
  redirectUriProblem,
  vendorClaim,
  type ClientMetadataDocument,
} from "../src/lib/server/agents/client-metadata";
import { createConsentGuard } from "../src/lib/agents/consent-guard";
import { readFileSync } from "node:fs";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import {
  defaultMcpControl,
  MCP_OAUTH_LIFETIMES,
  offeredMcpScopes,
  type McpControl,
  type McpScope,
} from "../src/lib/agents/model";
import { consentReturnPath, MCP_OAUTH_PATHS, pickAuthorizationParams } from "../src/lib/agents/oauth";

const origin = "https://cms.test",
  resource = origin + "/api/mcp";
const claude = "https://claude.ai/oauth/mcp-oauth-client-metadata",
  claudeCode = "https://claude.ai/oauth/claude-code-client-metadata",
  chatgpt = "https://chatgpt.com/oauth/client.json";
const documents: Record<string, unknown> = {
  [claude]: {
    client_id: claude,
    client_name: "Claude",
    client_uri: "https://claude.ai",
    redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
    grant_types: ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:jwt-bearer"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  },
  // As published by OpenAI: private_key_jwt as preference, "none" among the supported methods.
  [chatgpt]: {
    client_id: chatgpt,
    client_uri: "https://chatgpt.com/",
    redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"],
    token_endpoint_auth_method: "private_key_jwt",
    token_endpoint_auth_methods_supported: ["none", "private_key_jwt"],
    grant_types: ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:jwt-bearer"],
    response_types: ["code"],
    client_name: "ChatGPT",
    jwks_uri: "https://chatgpt.com/oauth/jwks.json",
  },
  [claudeCode]: {
    client_id: claudeCode,
    client_name: "Claude Code",
    redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  },
};

function memoryRecords() {
  const data = new Map<string, unknown>(),
    key = (collection: string, id: string) => collection + ":" + id;
  const store: RecordStore = {
    get: async <T>(collection: string, id: string) =>
      data.has(key(collection, id)) ? (structuredClone(data.get(key(collection, id))) as T) : null,
    set: async (collection, id, value) => {
      data.set(key(collection, id), structuredClone(value));
    },
    update: async <T>(collection: string, id: string, update: (current: T) => T) => {
      const k = key(collection, id);
      if (!data.has(k)) return null;
      const next = update(structuredClone(data.get(k)) as T);
      data.set(k, structuredClone(next));
      return structuredClone(next);
    },
    remove: async (collection, id) => {
      data.delete(key(collection, id));
    },
    list: async <T>(collection: string) =>
      [...data.entries()]
        .filter(([k]) => k.startsWith(collection + ":"))
        .map(([, value]) => structuredClone(value) as T),
    prune: async (collection, before, field) => {
      for (const [k, value] of data)
        if (k.startsWith(collection + ":") && String((value as Record<string, unknown>)[field]) < before)
          data.delete(k);
    },
  };
  return { data, store };
}

/** Agent access and authorization server as in production, with memory storage, a movable clock and the HTTP handlers as fetch. */
function fixture({ presentations = false } = {}) {
  let control: McpControl = defaultMcpControl(),
    time = Date.parse("2026-12-01T10:00:00Z");
  const audits: AgentAudit[] = [],
    records = memoryRecords(),
    now = () => new Date(time).toISOString();
  const repo = {
    readControl: async () => structuredClone(control),
    mutateControl: async (update: (previous: McpControl | null) => McpControl) => {
      control = update(structuredClone(control));
      return structuredClone(control);
    },
    audit: async (entry: AgentAudit) => {
      audits.push(entry);
    },
    lastUsage: async () => ({}),
  };
  const access = createAgentAccess(
    { ...repo, oauthAccess: (keyId, token, at) => oauth.accessToken(keyId, token, at) },
    now,
  );
  const metadataFetches: string[] = [];
  const oauth = createAgentOAuth({
    access,
    records: records.store,
    audit: repo.audit,
    now,
    clientMetadata: async clientId => {
      metadataFetches.push(clientId);
      if (!documents[clientId])
        throw new (await import("../src/lib/server/agents/client-metadata")).ClientMetadataError("not found");
      return parseClientMetadataDocument(clientId, documents[clientId]);
    },
  });
  const offered = () => offeredMcpScopes(presentations);
  const discovery = async () => ({ enabled: control.enabled, origin, scopes: offered(), name: "Test" });
  const deps: OAuthHttpDeps = { oauth, discovery, limit: async () => {} };
  let reads = 0;
  const adapter: AgentToolAdapter = {
    workspace: async () => {
      reads++;
      return { revision: 3, pages: [] };
    },
    page: async () => ({}),
    help: async () => ({}),
    updateText: async () => ({ saved: "draft" }),
    createPage: async () => ({ saved: "draft" }),
    createSocial: async () => ({}),
    analytics: async () => ({}),
  };
  const mcp = (request: Request) =>
    agentHttp(request, {
      access,
      adapter,
      origin: async () => origin,
      limit: async () => {},
      safeError: () => "Rejected",
      challenge: async () =>
        control.enabled
          ? { resourceMetadata: origin + MCP_OAUTH_PATHS.resourceMetadata, scope: "cms:read cms:draft" }
          : null,
    });
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input instanceof Request ? input : String(input), init),
      path = new URL(request.url).pathname;
    if (path === "/.well-known/oauth-protected-resource/api/mcp" || path === "/.well-known/oauth-protected-resource")
      return resourceMetadataHttp(request, deps);
    if (path === "/.well-known/oauth-authorization-server") return serverMetadataHttp(request, deps);
    if (path === MCP_OAUTH_PATHS.token) return tokenHttp(request, deps);
    if (path === MCP_OAUTH_PATHS.register) return registerHttp(request, deps);
    if (path === MCP_OAUTH_PATHS.revoke) return revokeHttp(request, deps);
    if (path === "/api/mcp") return mcp(request);
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  const enable = async () => {
    await access.admin({ action: "settings", baseRevision: control.revision, enabled: true }, "admin");
  };
  const approve = (
    params: URLSearchParams | Record<string, string>,
    scopes: McpScope[] = ["cms:read", "cms:draft"],
    lifetime = "30",
    confirmed = true,
  ) =>
    oauth.decide(
      pickAuthorizationParams(params instanceof URLSearchParams ? params : new URLSearchParams(params)),
      { approve: true, scopes, lifetime, label: "Claude (claude.ai)", confirmed, owner: "admin" },
      { origin, offered: offered() },
    );
  const token = (form: Record<string, string>, headers: Record<string, string> = {}) =>
    fetcher(origin + MCP_OAUTH_PATHS.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams(form),
    });
  return {
    access,
    oauth,
    records,
    audits,
    fetcher,
    enable,
    approve,
    token,
    deps,
    mcp,
    metadataFetches,
    get control() {
      return control;
    },
    get reads() {
      return reads;
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}
type Fixture = ReturnType<typeof fixture>;

const verifier = "v".repeat(20) + "-verifier-with-enough-entropy-1234567890";
const challenge = createHash("sha256").update(verifier).digest("base64url");
async function registerClient(f: Fixture, metadata: Record<string, unknown> = {}) {
  const response = await f.fetcher(origin + MCP_OAUTH_PATHS.register, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "Test Agent",
      redirect_uris: ["https://agent.test/callback"],
      token_endpoint_auth_method: "none",
      ...metadata,
    }),
  });
  return { status: response.status, body: (await response.json()) as Record<string, string> };
}
const authorizeParams = (clientId: string, extra: Record<string, string> = {}) => ({
  response_type: "code",
  client_id: clientId,
  redirect_uri: "https://agent.test/callback",
  code_challenge: challenge,
  code_challenge_method: "S256",
  state: "s1",
  scope: "cms:read cms:draft",
  resource,
  ...extra,
});
async function codeFor(f: Fixture, clientId: string, extra: Record<string, string> = {}, scopes?: McpScope[]) {
  const { redirect } = await f.approve(authorizeParams(clientId, extra), scopes);
  return new URL(redirect).searchParams.get("code")!;
}
async function tokensFor(f: Fixture, clientId: string, scopes?: McpScope[]) {
  const code = await codeFor(f, clientId, {}, scopes);
  const response = await f.token({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: "https://agent.test/callback",
    client_id: clientId,
    resource,
  });
  assert.equal(response.status, 200);
  return (await response.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
    token_type: string;
  };
}
const mcpCall = (f: Fixture, headers: Record<string, string>) =>
  f.fetcher(resource, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });

/** An OAuth client provider like a real MCP client keeps it (memory only). */
class TestProvider implements OAuthClientProvider {
  info?: StoredOAuthClientInformation;
  saved?: StoredOAuthTokens;
  verifier = "";
  discovery?: OAuthDiscoveryState;
  authorizationUrl?: URL;
  constructor(
    public redirect = "https://agent.test/callback",
    public clientMetadataUrl?: string,
  ) {}
  get redirectUrl() {
    return this.redirect;
  }
  get clientMetadata() {
    return {
      client_name: "SDK Test Agent",
      redirect_uris: [this.redirect],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  state() {
    return "sdk-state";
  }
  clientInformation() {
    return this.info;
  }
  saveClientInformation(info: StoredOAuthClientInformation) {
    this.info = info;
  }
  tokens() {
    return this.saved;
  }
  saveTokens(tokens: StoredOAuthTokens) {
    this.saved = tokens;
  }
  redirectToAuthorization(url: URL) {
    this.authorizationUrl = url;
  }
  saveCodeVerifier(value: string) {
    this.verifier = value;
  }
  codeVerifier() {
    return this.verifier;
  }
  saveDiscoveryState(state: OAuthDiscoveryState) {
    this.discovery = state;
  }
  discoveryState() {
    return this.discovery;
  }
}
/** The whole sign-in as an MCP client runs it: 401, discovery, registration (or CIMD), consent, callback, connect. */
async function sdkSignIn(f: Fixture, provider: TestProvider, scopes?: McpScope[]) {
  const first = new Client({ name: "sdk-test", version: "1.0.0" });
  await assert.rejects(
    () =>
      first.connect(new StreamableHTTPClientTransport(new URL(resource), { authProvider: provider, fetch: f.fetcher })),
    (error: unknown) => error instanceof UnauthorizedError,
  );
  assert.ok(provider.authorizationUrl, "the client was sent to the consent page");
  assert.equal(
    provider.authorizationUrl.origin + provider.authorizationUrl.pathname,
    origin + MCP_OAUTH_PATHS.authorize,
  );
  const { redirect } = await f.approve(provider.authorizationUrl.searchParams, scopes);
  const callback = new URL(redirect);
  const transport = new StreamableHTTPClientTransport(new URL(resource), { authProvider: provider, fetch: f.fetcher });
  await transport.finishAuth(callback.searchParams);
  const client = new Client({ name: "sdk-test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(resource), { authProvider: provider, fetch: f.fetcher }),
  );
  return { client, callback };
}

test("discovery: protected resource and authorization server metadata, validated by the official client; 404 while agent access is off", async () => {
  const f = fixture({ presentations: true });
  for (const path of ["/.well-known/oauth-protected-resource/api/mcp", "/.well-known/oauth-authorization-server"])
    assert.equal((await f.fetcher(origin + path)).status, 404, path + " while off");
  await f.enable();
  const prm = await (await f.fetcher(origin + "/.well-known/oauth-protected-resource/api/mcp")).json();
  assert.equal(prm.resource, resource);
  assert.deepEqual(prm.authorization_servers, [origin]);
  assert.deepEqual(prm.bearer_methods_supported, ["header"]);
  assert.ok(prm.scopes_supported.includes("presentations:write"), "presentation scopes while the studio is on");
  assert.ok(!prm.scopes_supported.includes("offline_access"));
  const info = await discoverOAuthServerInfo(resource, { fetchFn: f.fetcher });
  const as = info.authorizationServerMetadata!;
  assert.equal(as.issuer, origin);
  assert.equal(as.authorization_endpoint, origin + "/admin/agents/authorize");
  assert.equal(as.token_endpoint, origin + "/api/mcp/oauth/token");
  assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
  assert.deepEqual(as.response_types_supported, ["code"]);
  assert.equal(as.client_id_metadata_document_supported, true);
  assert.ok(as.token_endpoint_auth_methods_supported!.includes("none"), 'claude.ai uses CIMD only with "none"');
  assert.equal(as.authorization_response_iss_parameter_supported, true);
  assert.ok(as.registration_endpoint);
  const other = await resourceMetadataHttp(
    new Request("https://preview.vercel.test/.well-known/oauth-protected-resource/api/mcp"),
    f.deps,
  );
  assert.equal(other.status, 404, "only the canonical host");
  assert.equal(
    (await serverMetadataHttp(new Request(origin + "/.well-known/oauth-authorization-server"), f.deps)).headers.get(
      "access-control-allow-origin",
    ),
    "*",
  );
});

test("401 from /api/mcp names the resource metadata and default scopes; an invalid token adds the error; 404 while off", async () => {
  const f = fixture();
  assert.equal((await mcpCall(f, {})).status, 404, "agent access off: no OAuth challenge");
  await f.enable();
  const anonymous = await mcpCall(f, {});
  assert.equal(anonymous.status, 401);
  assert.equal(
    anonymous.headers.get("www-authenticate"),
    'Bearer realm="CMS MCP", resource_metadata="https://cms.test/.well-known/oauth-protected-resource/api/mcp", scope="cms:read cms:draft"',
  );
  const invalid = await mcpCall(f, { authorization: "Bearer cmsoat_" + "a".repeat(32) + "." + "b".repeat(43) });
  assert.equal(invalid.status, 401);
  assert.match(invalid.headers.get("www-authenticate")!, /, error="invalid_token"$/);
  assert.equal(f.reads, 0, "no tool reads before a valid token");
});

test("full PKCE flow with the official SDK client: registration, consent, iss check, tools, refresh with rotation", async () => {
  const f = fixture();
  await f.enable();
  const provider = new TestProvider();
  const { client, callback } = await sdkSignIn(f, provider);
  const url = provider.authorizationUrl!;
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("resource"), resource);
  assert.equal(url.searchParams.get("scope"), "cms:read cms:draft", "scope from the 401 challenge");
  assert.match(url.searchParams.get("client_id")!, /^mcpc_[a-f0-9]{32}$/);
  assert.equal(callback.searchParams.get("state"), "sdk-state");
  assert.equal(callback.searchParams.get("iss"), origin);
  const tokens = provider.saved!;
  assert.match(tokens.access_token, /^cmsoat_/);
  assert.match(tokens.refresh_token!, /^cmsort_/);
  assert.equal(tokens.expires_in, 3600);
  assert.equal(tokens.scope, "cms:read cms:draft");
  // Stored as hashes only, as a normal connection in „KI & Agenten“.
  assert.ok(
    ![...f.records.data.values()].some(
      value =>
        JSON.stringify(value).includes(tokens.access_token) || JSON.stringify(value).includes(tokens.refresh_token!),
    ),
  );
  const key = f.control.keys.at(-1)!;
  assert.deepEqual(key.oauth, { client: "SDK Test Agent", host: "agent.test", kind: "dynamic" });
  assert.equal(key.label, "Claude (claude.ai)");
  assert.deepEqual(key.scopes, ["cms:read", "cms:draft"]);
  const view = await f.access.workspace(resource, { configured: false, provider: null, model: null });
  assert.equal(view.keys.at(-1)!.status, "active");
  assert.ok(!JSON.stringify(view).includes("cmsoat_"));
  try {
    assert.deepEqual(
      (await client.listTools()).tools.map(tool => tool.name),
      ["cms_workspace", "cms_read_page", "cms_help", "cms_update_text", "cms_create_page"],
    );
    assert.equal(
      JSON.parse(
        ((await client.callTool({ name: "cms_workspace", arguments: {} })).content as Array<{ text: string }>)[0].text,
      ).revision,
      3,
    );
    // An hour later the access token has expired: the client refreshes on the 401 and retries.
    f.advance(3600_000 + 1000);
    const before = provider.saved!.refresh_token;
    assert.equal(
      JSON.parse(
        ((await client.callTool({ name: "cms_workspace", arguments: {} })).content as Array<{ text: string }>)[0].text,
      ).revision,
      3,
    );
    assert.notEqual(provider.saved!.refresh_token, before, "refresh token rotated");
    assert.notEqual(provider.saved!.access_token, tokens.access_token);
    assert.ok(
      f.audits.some(entry => entry.keyId === key.id && entry.tool === "oauth_token" && entry.code === "REFRESH"),
    );
  } finally {
    await client.close();
  }
});

test("Client ID Metadata Documents: claude.ai without registration, loopback redirects of Claude Code on any port", async () => {
  const f = fixture();
  await f.enable();
  const provider = new TestProvider("https://claude.ai/api/mcp/auth_callback", claude);
  const { client } = await sdkSignIn(f, provider);
  try {
    assert.equal(provider.info!.client_id, claude, "the client used its metadata URL, not DCR");
    assert.equal((await f.records.store.list(OAUTH_COLLECTIONS.clients)).length, 0, "no registration stored");
    assert.deepEqual(f.control.keys.at(-1)!.oauth, { client: "Claude", host: "claude.ai", kind: "metadata" });
    assert.ok((await client.listTools()).tools.length > 0);
  } finally {
    await client.close();
  }
  const check = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams(authorizeParams(claudeCode, { redirect_uri: "http://localhost:3118/callback" })),
    ),
    origin,
  );
  assert.ok(check.ok && check.client.metadataHost === "claude.ai");
  for (const redirect of [
    "http://localhost:3118/other",
    "http://evil.test:3118/callback",
    "https://localhost/callback",
  ]) {
    const rejected = await f.oauth.validateAuthorization(
      pickAuthorizationParams(new URLSearchParams(authorizeParams(claudeCode, { redirect_uri: redirect }))),
      origin,
    );
    assert.ok(!rejected.ok && rejected.redirect === null, redirect + " is never redirected to");
  }
  const unknown = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams("https://unknown.test/client.json"))),
    origin,
  );
  assert.ok(!unknown.ok && unknown.redirect === null);
  // A public CIMD client cannot authenticate with a secret.
  const code = await codeFor(f, claude, { redirect_uri: "https://claude.ai/api/mcp/auth_callback" });
  const withSecret = await f.token({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: "https://claude.ai/api/mcp/auth_callback",
    client_id: claude,
    client_secret: "x",
  });
  assert.equal(withSecret.status, 401);
  assert.equal((await withSecret.json()).error, "invalid_client");
});

test("codes: wrong verifier, reuse, wrong redirect, expiry, other client and plain PKCE are refused", async () => {
  const f = fixture();
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  const exchange = (code: string, overrides: Record<string, string> = {}) =>
    f.token({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: "https://agent.test/callback",
      client_id: clientId,
      resource,
      ...overrides,
    });
  const error = async (response: Response) => ({
    status: response.status,
    error: (await response.json()).error as string,
    cache: response.headers.get("cache-control"),
  });
  // Wrong verifier: refused; the code stays with whoever holds the verifier (it is only spent by a matching redemption).
  let code = await codeFor(f, clientId);
  assert.deepEqual(await error(await exchange(code, { code_verifier: "w".repeat(50) })), {
    status: 400,
    error: "invalid_grant",
    cache: "no-store",
  });
  assert.equal((await exchange(code)).status, 200, "a failed attempt does not burn the code");
  assert.equal(
    (await error(await exchange(code))).error,
    "invalid_grant",
    "single use after the successful redemption",
  );
  // Reuse after success: refused and the issued connection is revoked.
  code = await codeFor(f, clientId);
  const issued = await (await exchange(code)).json();
  assert.equal((await mcpCall(f, { authorization: "Bearer " + issued.access_token })).status, 200);
  assert.equal((await error(await exchange(code))).error, "invalid_grant");
  assert.ok(
    f.control.keys.find(key => key.oauth && key.revokedAt),
    "connection revoked after code reuse",
  );
  assert.equal((await mcpCall(f, { authorization: "Bearer " + issued.access_token })).status, 401);
  // Redirect URI must match exactly, at the consent page and at the token endpoint.
  const wrong = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams(authorizeParams(clientId, { redirect_uri: "https://agent.test/callback/other" })),
    ),
    origin,
  );
  assert.ok(!wrong.ok && wrong.redirect === null, "no redirect to an unregistered URI");
  code = await codeFor(f, clientId);
  assert.equal(
    (await error(await exchange(code, { redirect_uri: "https://agent.test/other" }))).error,
    "invalid_grant",
  );
  // Expiry after 60 seconds.
  code = await codeFor(f, clientId);
  f.advance(61_000);
  assert.equal((await error(await exchange(code))).error, "invalid_grant");
  // Bound to the client and to this resource.
  const {
    body: { client_id: otherClient },
  } = await registerClient(f);
  code = await codeFor(f, clientId);
  assert.equal((await error(await exchange(code, { client_id: otherClient }))).error, "invalid_grant");
  code = await codeFor(f, clientId);
  assert.equal((await error(await exchange(code, { resource: "https://other.test/api/mcp" }))).error, "invalid_target");
  // PKCE S256 is required: plain or missing challenges become errors for the client (as a link for a self-registered client).
  for (const extra of [
    { code_challenge_method: "plain" },
    { code_challenge: "" },
    { response_type: "token" },
    { resource: "https://other.test/api/mcp" },
  ] as Record<string, string>[]) {
    const check = await f.oauth.validateAuthorization(
      pickAuthorizationParams(new URLSearchParams(authorizeParams(clientId, extra))),
      origin,
    );
    assert.ok(!check.ok && check.redirect === null && check.back);
    const back = new URL(check.back.url);
    assert.equal(back.origin + back.pathname, "https://agent.test/callback");
    assert.equal(back.searchParams.get("state"), "s1");
    assert.equal(back.searchParams.get("iss"), origin);
    assert.ok(back.searchParams.get("error"));
  }
  // Denied consent goes back with access_denied and creates nothing.
  const keys = f.control.keys.length;
  const denied = new URL(
    (
      await f.oauth.decide(
        pickAuthorizationParams(new URLSearchParams(authorizeParams(clientId))),
        { approve: false, owner: "admin" },
        { origin, offered: offeredMcpScopes(false) },
      )
    ).redirect,
  );
  assert.equal(denied.searchParams.get("error"), "access_denied");
  assert.equal(f.control.keys.length, keys);
  assert.equal(
    (await error(await f.token({ grant_type: "password", username: "a", password: "b", client_id: clientId }))).error,
    "unsupported_grant_type",
  );
});

test("scopes: the token carries exactly the approved scopes; tools outside them are neither listed nor callable", async () => {
  const f = fixture({ presentations: false });
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  await assert.rejects(
    () => f.approve(authorizeParams(clientId), ["cms:read", "presentations:read"]),
    /angebotene Rechte/,
    "presentation scopes only while the studio is on",
  );
  await assert.rejects(
    () => f.approve(authorizeParams(clientId), ["cms:draft"]),
    /immer dabei/,
    "read access is always part of it",
  );
  const tokens = await tokensFor(f, clientId, ["cms:read"]);
  assert.equal(tokens.scope, "cms:read");
  const client = new Client({ name: "scoped", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(resource), {
      requestInit: { headers: { Authorization: "Bearer " + tokens.access_token } },
      fetch: f.fetcher,
    }),
  );
  try {
    assert.deepEqual(
      (await client.listTools()).tools.map(tool => tool.name),
      ["cms_workspace", "cms_read_page", "cms_help"],
    );
    const denied = await client.callTool({ name: "cms_create_page", arguments: {} }).catch(error => error);
    assert.ok(
      denied instanceof Error || (denied as { isError?: boolean }).isError,
      "no write tool for a read-only connection",
    );
  } finally {
    await client.close();
  }
  // A refresh cannot widen the grant.
  const widened = await f.token({
    grant_type: "refresh_token",
    refresh_token: tokens.refresh_token,
    client_id: clientId,
    scope: "cms:read cms:draft",
  });
  assert.equal((await widened.json()).error, "invalid_scope");
});

test("revocation, audience and refresh rotation: revoked connections stop at once, replayed refresh tokens revoke the connection", async () => {
  const f = fixture();
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  // Audience: the token is valid for this resource only.
  let tokens = await tokensFor(f, clientId);
  await assert.rejects(
    () => f.access.authenticate("Bearer " + tokens.access_token, "https://other.test/api/mcp"),
    /ungültig/,
  );
  assert.ok(await f.access.authenticate("Bearer " + tokens.access_token, resource));
  // Revoked in „KI & Agenten“: the next request and the next refresh fail.
  const keyId = f.control.keys.at(-1)!.id;
  await f.access.admin({ action: "revoke", baseRevision: f.control.revision, id: keyId }, "admin");
  const revoked = await mcpCall(f, { authorization: "Bearer " + tokens.access_token });
  assert.equal(revoked.status, 401);
  assert.match(revoked.headers.get("www-authenticate")!, /error="invalid_token"/);
  assert.equal(
    (
      await (
        await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })
      ).json()
    ).error,
    "invalid_grant",
  );
  // Rotation: a lost response may be retried within 60 seconds and gets exactly the same tokens; a replay later revokes the connection.
  tokens = await tokensFor(f, clientId);
  const first = await (
    await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })
  ).json();
  assert.match(first.refresh_token, /^cmsort_/);
  assert.notEqual(first.refresh_token, tokens.refresh_token);
  f.advance(5000);
  const retry = await (
    await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })
  ).json();
  assert.deepEqual(
    [retry.access_token, retry.refresh_token, retry.scope],
    [first.access_token, first.refresh_token, first.scope],
    "retry within 60 seconds: the same response",
  );
  assert.equal(retry.expires_in, first.expires_in - 5, "expires_in counts down from the first response");
  const second = await (
    await f.token({ grant_type: "refresh_token", refresh_token: first.refresh_token, client_id: clientId })
  ).json();
  assert.match(second.refresh_token, /^cmsort_/, "the only branch continues");
  f.advance(61_000);
  const replay = await (
    await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })
  ).json();
  assert.equal(replay.error, "invalid_grant");
  assert.ok(f.control.keys.at(-1)!.revokedAt, "replay revokes the connection");
  assert.equal((await mcpCall(f, { authorization: "Bearer " + second.access_token })).status, 401);
  assert.ok(f.audits.some(entry => entry.code === "REFRESH_REUSED"));
  // RFC 7009: the client ends its own connection.
  tokens = await tokensFor(f, clientId);
  const response = await f.fetcher(origin + MCP_OAUTH_PATHS.revoke, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: tokens.refresh_token, client_id: clientId }),
  });
  assert.equal(response.status, 200);
  assert.ok(f.control.keys.at(-1)!.revokedAt);
  // The lifetime chosen at the consent ends the connection, refresh or not.
  tokens = await tokensFor(f, clientId, undefined);
  f.advance(31 * 86400_000);
  assert.equal(
    (
      await (
        await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })
      ).json()
    ).error,
    "invalid_grant",
  );
});

test("agent access switched off: every OAuth endpoint answers 404, existing tokens stop working, consent refuses", async () => {
  const f = fixture();
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  const tokens = await tokensFor(f, clientId);
  await f.access.admin({ action: "settings", baseRevision: f.control.revision, enabled: false }, "admin");
  for (const path of [
    "/.well-known/oauth-protected-resource/api/mcp",
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-authorization-server",
  ])
    assert.equal((await f.fetcher(origin + path)).status, 404, path);
  assert.equal(
    (await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })).status,
    404,
  );
  assert.equal((await registerClient(f)).status, 404);
  assert.equal((await mcpCall(f, {})).status, 404);
  assert.equal((await mcpCall(f, { authorization: "Bearer " + tokens.access_token })).status, 404);
  await assert.rejects(() => f.approve(authorizeParams(clientId)), /ausgeschaltet/);
});

test("dynamic client registration: https or loopback redirects, confidential clients authenticate, unused registrations are removed", async () => {
  const f = fixture();
  await f.enable();
  for (const uri of [
    "http://agent.test/callback",
    "javascript:alert(1)",
    "https://agent.test/cb#x",
    "https://user:pw@agent.test/cb",
    "custom-scheme:/cb",
  ]) {
    const result = await registerClient(f, { redirect_uris: [uri] });
    assert.equal(result.status, 400, uri);
    assert.equal(result.body.error, "invalid_redirect_uri");
  }
  assert.equal((await registerClient(f, { redirect_uris: ["http://127.0.0.1:4567/callback"] })).status, 201);
  assert.equal(
    (await registerClient(f, { grant_types: ["client_credentials"] })).body.error,
    "invalid_client_metadata",
  );
  const named = await registerClient(f, { client_name: "Evil‮etadot\u0000 Agent ".repeat(10) });
  assert.ok(!/[‮\u0000]/.test(named.body.client_name) && named.body.client_name.length <= 80);
  // Without token_endpoint_auth_method a client is confidential (RFC 7591): the secret is required at the token endpoint.
  const confidential = await registerClient(f, { token_endpoint_auth_method: undefined });
  assert.equal(confidential.body.token_endpoint_auth_method, "client_secret_basic");
  assert.match(confidential.body.client_secret, /^cmsmcs_/);
  assert.ok(
    ![...f.records.data.values()].some(value => JSON.stringify(value).includes(confidential.body.client_secret)),
    "secret stored as hash",
  );
  const code = await codeFor(f, confidential.body.client_id);
  const form = {
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: "https://agent.test/callback",
  };
  const noSecret = await f.token({ ...form, client_id: confidential.body.client_id });
  assert.equal(noSecret.status, 401);
  const basic =
    "Basic " + Buffer.from(confidential.body.client_id + ":" + confidential.body.client_secret).toString("base64");
  const code2 = await codeFor(f, confidential.body.client_id);
  assert.equal((await f.token({ ...form, code: code2 }, { authorization: basic })).status, 200);
  // Garbage collection: unused registrations after 15 minutes; the used one stays while its connection lives.
  f.advance(2 * 86400_000);
  await f.oauth.cleanup();
  const left = await f.records.store.list<{ clientId: string }>(OAUTH_COLLECTIONS.clients);
  assert.deepEqual(
    left.map(client => client.clientId),
    [confidential.body.client_id],
  );
  assert.equal((await f.records.store.list(OAUTH_COLLECTIONS.codes)).length, 0, "expired codes removed");
});

test("client metadata documents and redirect URIs: SSRF guard, exact client_id, loopback matching", async () => {
  for (const address of [
    "10.0.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.5.4",
    "192.168.1.1",
    "100.64.0.1",
    "0.0.0.0",
    "::",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:a00:1",
    "::a00:1",
    "64:ff9b::a00:1",
    "224.0.0.1",
    "ff02::1",
  ])
    assert.equal(publicAddress(address), false, address);
  for (const address of ["160.79.104.10", "8.8.8.8", "2606:4700::6810:84e5"])
    assert.equal(publicAddress(address), true, address);
  for (const url of [
    "http://claude.ai/x",
    "https://127.0.0.1/x",
    "https://[::1]/x",
    "https://claude.ai",
    "https://claude.ai/",
    "https://claude.ai:8443/x",
    "https://intranet/x",
    "https://printer.local/x",
    "https://user@claude.ai/x",
    "https://claude.ai/x#f",
    "https://CLAUDE.ai/x",
  ])
    assert.ok(clientMetadataUrlProblem(url), url);
  assert.equal(clientMetadataUrlProblem(claude), null);
  // Resolved to a private address: refused before any connection.
  let downloads = 0;
  await assert.rejects(
    () =>
      fetchClientMetadataDocument("https://rebind.example.com/client.json", {
        resolve: async () => [
          { address: "93.184.216.34", family: 4 },
          { address: "10.1.2.3", family: 4 },
        ],
        download: async () => {
          downloads++;
          return { status: 200, cacheControl: "", body: "{}" };
        },
      }),
    /public/,
  );
  assert.equal(downloads, 0);
  // The checked address is the one used; the document must name exactly its URL.
  let used = "";
  const doc = await fetchClientMetadataDocument("https://agents.example.com/client.json", {
    resolve: async () => [{ address: "93.184.216.34", family: 4 }],
    download: async (_url, target) => {
      used = target.address;
      return {
        status: 200,
        cacheControl: "max-age=300",
        body: JSON.stringify({
          client_id: "https://agents.example.com/client.json",
          client_name: "Agent",
          redirect_uris: ["https://agents.example.com/cb"],
        }),
      };
    },
  });
  assert.equal(used, "93.184.216.34");
  assert.equal(doc.host, "agents.example.com");
  assert.throws(
    () =>
      parseClientMetadataDocument(claude, { ...(documents[claude] as object), client_id: "https://claude.ai/other" }),
    /different client_id/,
  );
  assert.throws(
    () => parseClientMetadataDocument(claude, { ...(documents[claude] as object), client_secret: "x" }),
    /secret/,
  );
  assert.throws(
    () =>
      parseClientMetadataDocument(claude, {
        ...(documents[claude] as object),
        token_endpoint_auth_method: "private_key_jwt",
      }),
    /public clients/,
  );
  assert.throws(
    () =>
      parseClientMetadataDocument(claude, { ...(documents[claude] as object), redirect_uris: ["http://claude.ai/cb"] }),
    /redirect_uris/,
  );
  const parsed: ClientMetadataDocument = parseClientMetadataDocument(claude, documents[claude]);
  assert.equal(parsed.name, "Claude");
  assert.equal(redirectMatches("http://127.0.0.1/callback", "http://127.0.0.1:50123/callback"), true);
  assert.equal(redirectMatches("http://localhost/callback", "http://127.0.0.1:50123/callback"), false);
  assert.equal(
    redirectMatches("https://claude.ai/api/mcp/auth_callback", "https://claude.ai:8443/api/mcp/auth_callback"),
    false,
    "no port freedom for https",
  );
  assert.equal(
    redirectMatches("https://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback?x=1"),
    false,
  );
  assert.equal(redirectUriProblem("http://[::1]:8080/cb"), null);
});

test("consent page helpers: proof bound to session and parameters for 15 minutes, login returns only to the consent page", () => {
  const params = pickAuthorizationParams(
    new URLSearchParams({ ...authorizeParams("mcpc_" + "a".repeat(32)), extra: "ignored" }),
  );
  assert.equal("extra" in params, false);
  const at = Date.parse("2026-12-01T10:00:00Z"),
    proof = consentProof("session-a", params, at);
  assert.equal(validConsentProof("session-a", params, proof, at + 60_000), true);
  assert.equal(validConsentProof("session-b", params, proof, at + 60_000), false, "other session");
  assert.equal(
    validConsentProof("session-a", { ...params, redirect_uri: "https://evil.test/cb" }, proof, at + 60_000),
    false,
    "other parameters",
  );
  assert.equal(validConsentProof("session-a", params, proof, at + 16 * 60_000), false, "expired");
  assert.equal(validConsentProof("session-a", params, "123.abc", at), false);
  // The key mixes in the server secret: a known session id alone cannot forge a proof.
  const secret = "s".repeat(40);
  assert.equal(validConsentProof("session-a", params, consentProof("session-a", params, at, secret), at, secret), true);
  assert.equal(
    validConsentProof("session-a", params, consentProof("session-a", params, at, secret), at, "t".repeat(40)),
    false,
    "other server secret",
  );
  const saved = process.env.AUTH_SECRET;
  try {
    process.env.AUTH_SECRET = "a".repeat(40);
    const signed = consentProof("session-a", params, at);
    process.env.AUTH_SECRET = "b".repeat(40);
    assert.equal(validConsentProof("session-a", params, signed, at), false, "AUTH_SECRET is part of the key");
    process.env.AUTH_SECRET = "short";
    assert.equal(
      validConsentProof("session-a", params, consentProof("session-a", params, at), at),
      true,
      "local development without AUTH_SECRET: a secret per process",
    );
  } finally {
    if (saved === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = saved;
  }
  const repeated = pickAuthorizationParams(new URLSearchParams("client_id=a&client_id=b&state=x"));
  assert.deepEqual(repeated.repeated, ["client_id"]);
  assert.equal(
    consentReturnPath("/admin/agents/authorize?client_id=x&state=y"),
    "/admin/agents/authorize?client_id=x&state=y",
  );
  for (const value of [
    "/admin",
    "//evil.test/admin/agents/authorize",
    "https://evil.test/admin/agents/authorize",
    "/admin/agents/authorize/../../admin",
    "/\\evil.test",
    " /admin/agents/authorize",
    null,
    42,
  ])
    assert.equal(consentReturnPath(value), null, String(value));
});

test("three ways to register: Client ID Metadata Document (ChatGPT), dynamic registration (ChatGPT callback ids), OAuth app of the owner", async () => {
  const f = fixture();
  await f.enable();
  // ChatGPT by CIMD: its document prefers private_key_jwt but lists "none"; the stable redirect needs iss, which this server sends.
  const viaDocument = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams(
        authorizeParams(chatgpt, { redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect" }),
      ),
    ),
    origin,
  );
  assert.ok(
    viaDocument.ok &&
      viaDocument.client.kind === "metadata" &&
      viaDocument.client.name === "ChatGPT" &&
      viaDocument.client.metadataHost === "chatgpt.com",
  );
  let code = await codeFor(f, chatgpt, { redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect" });
  const response = await f.token({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect",
    client_id: chatgpt,
    resource,
  });
  assert.equal(response.status, 200, "public client with PKCE only");
  assert.deepEqual(f.control.keys.at(-1)!.oauth, { client: "ChatGPT", host: "chatgpt.com", kind: "metadata" });
  // ChatGPT by DCR with a callback-id redirect: matched exactly, no host list.
  const callbackId = "https://chatgpt.com/connector/oauth/AbC123xyz";
  const { body: dynamic } = await registerClient(f, { client_name: "ChatGPT", redirect_uris: [callbackId] });
  assert.ok(
    (
      await f.oauth.validateAuthorization(
        pickAuthorizationParams(new URLSearchParams(authorizeParams(dynamic.client_id, { redirect_uri: callbackId }))),
        origin,
      )
    ).ok,
  );
  const other = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams(
        authorizeParams(dynamic.client_id, { redirect_uri: "https://chatgpt.com/connector/oauth/other" }),
      ),
    ),
    origin,
  );
  assert.ok(!other.ok && other.redirect === null, "another callback id of the same host is refused");
  // OAuth app created by the owner (Gemini, Copilot Studio): secret once, hash only, replay without secret.
  await assert.rejects(
    () =>
      f.oauth.createApp(
        { operationId: crypto.randomUUID(), name: "Gemini", redirectUris: ["http://evil.test/cb"] },
        "admin",
      ),
    /https/,
  );
  const operationId = crypto.randomUUID();
  const created = await f.oauth.createApp(
    { operationId, name: "Gemini", redirectUris: ["https://oauth-redirect.googleusercontent.com/r/my-project"] },
    "admin",
  );
  assert.match(created.clientSecret!, /^cmsmcs_/);
  assert.match(created.app.clientId, /^mcpc_[a-f0-9]{32}$/);
  assert.ok(![...f.records.data.values()].some(value => JSON.stringify(value).includes(created.clientSecret!)));
  const replay = await f.oauth.createApp(
    { operationId, name: "Gemini", redirectUris: ["https://oauth-redirect.googleusercontent.com/r/my-project"] },
    "admin",
  );
  assert.equal(replay.clientSecret, null);
  assert.equal(replay.replayed, true);
  assert.equal((await f.oauth.listApps()).length, 1);
  const app = created.app,
    redirect = "https://oauth-redirect.googleusercontent.com/r/my-project";
  const check = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams(app.clientId, { redirect_uri: redirect }))),
    origin,
  );
  assert.ok(check.ok && check.client.kind === "manual");
  // client_secret_post …
  code = await codeFor(f, app.clientId, { redirect_uri: redirect });
  const form = { grant_type: "authorization_code", code_verifier: verifier, redirect_uri: redirect, resource };
  assert.equal((await f.token({ ...form, code, client_id: app.clientId })).status, 401, "secret required");
  // Client authentication comes first: a caller without the secret cannot spend the code.
  const post = await (
    await f.token({ ...form, code, client_id: app.clientId, client_secret: created.clientSecret! })
  ).json();
  assert.match(post.access_token, /^cmsoat_/);
  assert.equal(f.control.keys.at(-1)!.oauth!.kind, "manual");
  // … and client_secret_basic (URL-encoded per RFC 6749 §2.3.1).
  code = await codeFor(f, app.clientId, { redirect_uri: redirect });
  const basic =
    "Basic " +
    Buffer.from(encodeURIComponent(app.clientId) + ":" + encodeURIComponent(created.clientSecret!)).toString("base64");
  const viaBasic = await (await f.token({ ...form, code }, { authorization: basic })).json();
  assert.match(viaBasic.refresh_token, /^cmsort_/);
  const wrongSecret = await f.token(
    { ...form, code: await codeFor(f, app.clientId, { redirect_uri: redirect }) },
    { authorization: "Basic " + Buffer.from(app.clientId + ":wrong").toString("base64") },
  );
  assert.equal(wrongSecret.status, 401);
  assert.match(wrongSecret.headers.get("www-authenticate")!, /^Basic/);
  // Confidential clients keep their refresh token (Google account linking); the access token is new.
  const refreshed = await (
    await f.token({ grant_type: "refresh_token", refresh_token: viaBasic.refresh_token }, { authorization: basic })
  ).json();
  assert.equal(refreshed.refresh_token, viaBasic.refresh_token);
  assert.notEqual(refreshed.access_token, viaBasic.access_token);
  assert.equal((await mcpCall(f, { authorization: "Bearer " + refreshed.access_token })).status, 200);
  f.advance(5 * 60_000);
  assert.equal(
    (await f.token({ grant_type: "refresh_token", refresh_token: viaBasic.refresh_token }, { authorization: basic }))
      .status,
    200,
    "still valid later, bound by the secret",
  );
  assert.equal(
    (await f.token({ grant_type: "refresh_token", refresh_token: viaBasic.refresh_token, client_id: app.clientId }))
      .status,
    401,
    "never without the secret",
  );
  assert.equal((await f.oauth.listApps())[0].connections, 2);
});

test("revoking an OAuth app ends its connections at once; redirect addresses can be added later", async () => {
  const f = fixture();
  await f.enable();
  const { app, clientSecret } = await f.oauth.createApp(
    { operationId: crypto.randomUUID(), name: "Copilot Studio", redirectUris: [] },
    "admin",
  );
  const redirect = "https://global.consent.azure-apim.net/redirect/abc";
  const before = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams(app.clientId, { redirect_uri: redirect }))),
    origin,
  );
  assert.ok(!before.ok && before.redirect === null, "no redirect address yet");
  await f.oauth.updateApp(app.clientId, [redirect]);
  const code = await codeFor(f, app.clientId, { redirect_uri: redirect });
  const tokens = await (
    await f.token({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: redirect,
      client_id: app.clientId,
      client_secret: clientSecret!,
    })
  ).json();
  assert.equal((await mcpCall(f, { authorization: "Bearer " + tokens.access_token })).status, 200);
  const revoked = await f.oauth.revokeApp(app.clientId);
  assert.equal(revoked.status, "revoked");
  assert.equal(
    (await mcpCall(f, { authorization: "Bearer " + tokens.access_token })).status,
    401,
    "connection ended with the app",
  );
  assert.ok(f.control.keys.at(-1)!.revokedAt);
  assert.equal(
    (
      await f.token({
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: app.clientId,
        client_secret: clientSecret!,
      })
    ).status,
    401,
    "invalid_client after revocation",
  );
  const after = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams(app.clientId, { redirect_uri: redirect }))),
    origin,
  );
  assert.ok(!after.ok && after.redirect === null, "a revoked app cannot start a new consent");
  await assert.rejects(() => f.oauth.updateApp(app.clientId, [redirect]), /widerrufen/);
  f.advance(31 * 86400_000);
  await f.oauth.cleanup();
  assert.equal((await f.oauth.listApps()).length, 1, "apps of the owner are not garbage-collected like registrations");
});

test("iss (RFC 9207) on every authorization response: success, error and denial carry the exact issuer", async () => {
  const f = fixture();
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  const success = new URL((await f.approve(authorizeParams(clientId))).redirect);
  assert.equal(success.searchParams.get("iss"), origin);
  assert.equal(success.searchParams.get("state"), "s1");
  const error = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams(clientId, { code_challenge_method: "plain" }))),
    origin,
  );
  assert.ok(!error.ok && error.redirect === null && error.back);
  assert.equal(new URL(error.back.url).searchParams.get("iss"), origin);
  const denied = new URL(
    (
      await f.oauth.decide(
        pickAuthorizationParams(new URLSearchParams(authorizeParams(clientId))),
        { approve: false, owner: "admin" },
        { origin, offered: offeredMcpScopes(false) },
      )
    ).redirect,
  );
  assert.equal(denied.searchParams.get("iss"), origin);
  const metadata = await (await f.fetcher(origin + "/.well-known/oauth-authorization-server")).json();
  assert.equal(metadata.authorization_response_iss_parameter_supported, true);
  assert.equal(metadata.issuer, origin);
  assert.deepEqual(metadata.token_endpoint_auth_methods_supported, [
    "none",
    "client_secret_post",
    "client_secret_basic",
  ]);
});

// Regression tests of the security review (December 2026). Each names its finding.

/** A public DCR client with one approved connection, driven through oauth.token as the token endpoint does. */
async function publicConnection(f: Fixture) {
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  const tokens = await tokensFor(f, clientId, ["cms:read"]);
  const refresh = (token: string) =>
    f.oauth.token(
      new URLSearchParams({ grant_type: "refresh_token", refresh_token: token, client_id: clientId }),
      null,
      origin,
    );
  const failure = (token: string) =>
    refresh(token).then(
      () => null,
      (error: { error?: string }) => error.error ?? "thrown",
    );
  return { clientId, tokens, refresh, failure, keyId: f.control.keys.at(-1)!.id };
}

test("finding 1: a refresh token replayed within 60 s gets the same tokens, never a second branch; retired tokens revoke later", async () => {
  // Reviewer's race.mts: legit rotates R0 → R1, an attacker presents the stolen R0 30 s later.
  const f = fixture();
  await f.enable();
  const { tokens, refresh, failure, keyId } = await publicConnection(f);
  const legit = await refresh(tokens.refresh_token);
  f.advance(30_000);
  const attacker = await refresh(tokens.refresh_token);
  assert.deepEqual(
    [attacker.refresh_token, attacker.access_token],
    [legit.refresh_token, legit.access_token],
    "the replay gets exactly the rotated pair, nothing new",
  );
  assert.ok(
    f.audits.some(entry => entry.keyId === keyId && entry.code === "REFRESH_REPLAY"),
    "the replay is audited",
  );
  // The client's R1 is not displaced: it keeps working.
  const next = await refresh(legit.refresh_token);
  assert.match(next.refresh_token, /^cmsort_/);
  assert.equal(f.control.keys.at(-1)!.revokedAt, null);
  // An hour later the attacker uses R1 (retired by the client's rotation): reuse, the connection ends, audited.
  f.advance(3600_000);
  assert.equal(await failure(attacker.refresh_token), "invalid_grant");
  assert.ok(f.control.keys.at(-1)!.revokedAt, "reuse of a retired token revokes the connection");
  assert.ok(f.audits.some(entry => entry.keyId === keyId && entry.code === "REFRESH_REUSED"));
  assert.equal(await failure(next.refresh_token), "invalid_grant", "the current token ends with the connection");
  assert.equal((await mcpCall(f, { authorization: "Bearer " + next.access_token })).status, 401);
  assert.equal(await f.records.store.get(OAUTH_COLLECTIONS.grants, keyId), null, "token records removed");
});

test("finding 1: older retired tokens are reuse too; parallel refreshes share one result; unknown tokens are only refused", async () => {
  const f = fixture();
  await f.enable();
  // An older token (two rotations back) inside the minute of its own rotation: not the last rotation, so it is reuse.
  let c = await publicConnection(f);
  const r1 = await c.refresh(c.tokens.refresh_token),
    r2 = await c.refresh(r1.refresh_token);
  assert.match(r2.refresh_token, /^cmsort_/);
  assert.equal(await c.failure(c.tokens.refresh_token), "invalid_grant");
  assert.ok(f.control.keys.find(key => key.id === c.keyId)!.revokedAt, "R0 after R1 was used revokes");
  // Two parallel refreshes with the same token (a client with two workers): both get the same pair, the connection lives.
  c = await publicConnection(f);
  const [a, b] = await Promise.all([c.refresh(c.tokens.refresh_token), c.refresh(c.tokens.refresh_token)]);
  assert.equal(a.refresh_token, b.refresh_token);
  assert.equal(a.access_token, b.access_token);
  assert.equal((await mcpCall(f, { authorization: "Bearer " + a.access_token })).status, 200);
  assert.match((await c.refresh(a.refresh_token)).refresh_token, /^cmsort_/, "the shared token continues the chain");
  // The retry window is one minute: after it, the replaced token is reuse.
  c = await publicConnection(f);
  await c.refresh(c.tokens.refresh_token);
  f.advance(61_000);
  assert.equal(await c.failure(c.tokens.refresh_token), "invalid_grant");
  assert.ok(f.control.keys.find(key => key.id === c.keyId)!.revokedAt);
  // A token that was never issued (right connection id, random rest) is refused without revoking: no revocation by guessing.
  c = await publicConnection(f);
  const forged = "cmsort_" + c.keyId.replaceAll("-", "") + "." + "A".repeat(43);
  assert.equal(await c.failure(forged), "invalid_grant");
  assert.equal(
    f.control.keys.find(key => key.id === c.keyId)!.revokedAt,
    null,
    "an unknown token does not end the connection",
  );
  // The stored retry response is sealed: neither token appears in the records, and it is dropped after its minute.
  const rotated = await c.refresh(c.tokens.refresh_token);
  assert.ok(
    ![...f.records.data.values()].some(
      value =>
        JSON.stringify(value).includes(rotated.refresh_token) || JSON.stringify(value).includes(rotated.access_token),
    ),
  );
  f.advance(61_000);
  await f.oauth.cleanup();
  assert.equal(
    (await f.records.store.get<{ replay: unknown }>(OAUTH_COLLECTIONS.grants, c.keyId))!.replay,
    null,
    "cleanup removes the sealed response",
  );
  // Only the newest 50 retired tokens are kept.
  let current = rotated.refresh_token;
  for (let i = 0; i < 55; i++) {
    f.advance(61_000);
    current = (await c.refresh(current)).refresh_token;
  }
  assert.equal(
    (await f.records.store.get<{ retired: unknown[] }>(OAUTH_COLLECTIONS.grants, c.keyId))!.retired.length,
    50,
  );
});

test("finding 5: a redemption with wrong bindings does not burn the code; a fast second redemption still revokes", async () => {
  const f = fixture();
  await f.enable();
  // Reviewer's misc3.mts: a third party presents the code with another client_id, then with a wrong verifier and redirect.
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  const exchange = (code: string, overrides: Record<string, string> = {}) =>
    f.oauth.token(
      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri: "https://agent.test/callback",
        client_id: clientId,
        ...overrides,
      }),
      null,
      origin,
    );
  const failure = (promise: Promise<unknown>) =>
    promise.then(
      () => null,
      (error: { error?: string; message?: string }) => error.message,
    );
  let code = await codeFor(f, clientId);
  assert.match(
    (await failure(
      exchange(code, {
        client_id: "https://x.example/c",
        redirect_uri: "https://x.example/",
        code_verifier: "w".repeat(50),
      }),
    ))!,
    /another client/,
  );
  assert.match((await failure(exchange(code, { code_verifier: "w".repeat(50) })))!, /PKCE/);
  assert.match((await failure(exchange(code, { redirect_uri: "https://agent.test/other" })))!, /redirect_uri/);
  assert.match((await exchange(code)).access_token, /^cmsoat_/, "the legitimate client still redeems it");
  // After the redemption, a mismatching second attempt is only refused (no revocation by a mere observer) …
  const keyId = f.control.keys.at(-1)!.id;
  assert.ok(await failure(exchange(code, { code_verifier: "w".repeat(50) })));
  assert.equal(f.control.keys.find(key => key.id === keyId)!.revokedAt, null);
  // … while a matching one (code and verifier known) is reuse and ends the connection.
  assert.match((await failure(exchange(code)))!, /already used/);
  assert.ok(f.control.keys.find(key => key.id === keyId)!.revokedAt);
  // Race: the second redemption arrives while the first is still creating the connection (before the code knows its key).
  code = await codeFor(f, clientId);
  const connect = f.access.connect;
  let second: Promise<string | null | undefined> | undefined;
  f.access.connect = async input => {
    second = failure(exchange(code));
    await second;
    return connect(input);
  };
  const first = await failure(exchange(code));
  f.access.connect = connect;
  assert.match((await second)!, /already used/);
  assert.match(first!, /already used/, "the first redemption sees the second and withdraws");
  const raced = f.control.keys.at(-1)!;
  assert.ok(raced.revokedAt, "the connection created by the first redemption is revoked");
  assert.ok(f.audits.some(entry => entry.keyId === raced.id && entry.code === "CODE_REUSED"));
  assert.equal(await f.records.store.get(OAUTH_COLLECTIONS.grants, raced.id), null);
});

test("client authentication follows the registered token_endpoint_auth_method; one method per request", async () => {
  const f = fixture();
  await f.enable();
  const basicOf = (id: string, secret: string) =>
    "Basic " + Buffer.from(encodeURIComponent(id) + ":" + encodeURIComponent(secret)).toString("base64");
  const exchange = async (clientId: string, auth: { secret?: string; basic?: string }) => {
    const code = await codeFor(f, clientId);
    return f.token(
      {
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        redirect_uri: "https://agent.test/callback",
        ...(auth.basic ? {} : { client_id: clientId }),
        ...(auth.secret ? { client_secret: auth.secret } : {}),
      },
      auth.basic ? { authorization: auth.basic } : {},
    );
  };
  const post = (await registerClient(f, { token_endpoint_auth_method: "client_secret_post" })).body;
  assert.equal(
    (await exchange(post.client_id, { basic: basicOf(post.client_id, post.client_secret) })).status,
    401,
    "registered for post: Basic is refused",
  );
  assert.equal((await exchange(post.client_id, { secret: post.client_secret })).status, 200, "post works");
  const basic = (await registerClient(f, { token_endpoint_auth_method: "client_secret_basic" })).body;
  assert.equal(
    (await exchange(basic.client_id, { secret: basic.client_secret })).status,
    401,
    "registered for Basic: secret in the body is refused",
  );
  const refused = await exchange(basic.client_id, { secret: basic.client_secret });
  assert.equal((await refused.json()).error, "invalid_client");
  assert.equal(
    (await exchange(basic.client_id, { basic: basicOf(basic.client_id, basic.client_secret) })).status,
    200,
    "Basic works",
  );
  // Two methods in one request.
  const code = await codeFor(f, basic.client_id);
  const both = await f.token(
    {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: "https://agent.test/callback",
      client_secret: basic.client_secret,
    },
    { authorization: basicOf(basic.client_id, basic.client_secret) },
  );
  assert.equal(both.status, 400);
  assert.equal((await both.json()).error, "invalid_request");
});

test("finding 3: errors of self-registered and metadata-document clients are never redirected automatically; OAuth apps keep RFC behaviour", async () => {
  const f = fixture();
  await f.enable();
  // Reviewer's misc3.mts: a DCR client registers an arbitrary redirect and sends a broken request.
  const {
    body: { client_id: evil },
  } = await registerClient(f, { client_name: "Claude", redirect_uris: ["https://evil.example/phish"] });
  const check = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams({
        client_id: evil,
        redirect_uri: "https://evil.example/phish",
        response_type: "token",
        state: "x",
      }),
    ),
    origin,
  );
  assert.ok(!check.ok && check.redirect === null, "no automatic redirect to a self-registered address");
  assert.ok(check.back, "a plain link instead");
  assert.equal(check.back.host, "evil.example");
  const back = new URL(check.back.url);
  assert.equal(back.origin + back.pathname, "https://evil.example/phish");
  assert.equal(back.searchParams.get("error"), "unsupported_response_type");
  assert.equal(back.searchParams.get("state"), "x");
  // The same for a metadata-document client (Claude Code with a loopback redirect).
  const viaDocument = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams(
        authorizeParams(claudeCode, { redirect_uri: "http://localhost:4100/callback", code_challenge_method: "plain" }),
      ),
    ),
    origin,
  );
  assert.ok(!viaDocument.ok && viaDocument.redirect === null && viaDocument.back?.host === "localhost:4100");
  // A later decision with broken parameters is refused, not redirected.
  await assert.rejects(
    () =>
      f.oauth.decide(
        pickAuthorizationParams(
          new URLSearchParams({
            ...authorizeParams(evil, { redirect_uri: "https://evil.example/phish" }),
            response_type: "token",
          }),
        ),
        { approve: true, scopes: ["cms:read"], lifetime: "30", label: "x", confirmed: true, owner: "admin" },
        { origin, offered: offeredMcpScopes(false) },
      ),
    /Autorisierungscode/,
  );
  // An OAuth app the owner created keeps the RFC 6749 §4.1.2.1 redirect.
  const { app } = await f.oauth.createApp(
    {
      operationId: crypto.randomUUID(),
      name: "Gemini",
      redirectUris: ["https://oauth-redirect.googleusercontent.com/r/p"],
    },
    "admin",
  );
  const manual = await f.oauth.validateAuthorization(
    pickAuthorizationParams(
      new URLSearchParams(
        authorizeParams(app.clientId, {
          redirect_uri: "https://oauth-redirect.googleusercontent.com/r/p",
          code_challenge_method: "plain",
        }),
      ),
    ),
    origin,
  );
  assert.ok(!manual.ok && typeof manual.redirect === "string");
  assert.equal(new URL(manual.redirect).searchParams.get("error"), "invalid_request");
  // Unknown clients and foreign redirect URIs still get neither a redirect nor a link.
  const foreign = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams(evil, { redirect_uri: "https://other.example/cb" }))),
    origin,
  );
  assert.ok(!foreign.ok && foreign.redirect === null && !foreign.back);
});

test("finding 4: the verified host leads, vendor names on foreign hosts are flagged, the connection is named after the host", () => {
  for (const [name, host] of [
    ["Claude", "evil.example"],
    ["Claude Connector", "claude.ai.evil.example"],
    ["Сlaude", "evil.example"],
    ["C1aude", "evil.example"],
    ["ChatGPT", "chatgpt.com.evil.example"],
    ["Chat GPT", "evil.example"],
    ["OpenAI Agent", "localhost:3000"],
    ["Gemini", "evil.googleusercontent.com"],
    ["Google Workspace", "evil.example"],
    ["Microsoft Copilot", "evil.azure-apim.net"],
    ["𝐂𝐥𝐚𝐮𝐝𝐞", "evil.example"],
  ] as const)
    assert.ok(vendorClaim(name, host), name + " at " + host);
  for (const [name, host] of [
    ["Claude", "claude.ai"],
    ["Claude Code", "claude.ai"],
    ["Claude", "mcp.claude.com"],
    ["Anthropic", "anthropic.com"],
    ["ChatGPT", "chatgpt.com"],
    ["OpenAI", "platform.openai.com"],
    ["Gemini", "gemini.google.com"],
    ["Gemini Enterprise", "oauth-redirect.googleusercontent.com"],
    ["Copilot Studio", "global.consent.azure-apim.net"],
    ["Microsoft Copilot", "copilotstudio.microsoft.com"],
    ["ChatGPT for Google Drive", "chatgpt.com"],
    ["Mein Agent", "agent.example"],
    ["Cursor", "cursor.com"],
  ] as const)
    assert.equal(vendorClaim(name, host), null, name + " at " + host);
  assert.deepEqual(vendorClaim("Claude", "evil.example"), {
    vendor: "Claude (Anthropic)",
    hosts: ["claude.ai", "claude.com", "anthropic.com"],
  });
  // Consent presentation: host first, label from the host, confirmation for everything but OAuth apps of the owner.
  const dynamic = consentClient(
    {
      clientId: "mcpc_" + "a".repeat(32),
      name: "Claude",
      redirectUris: [],
      secretHash: null,
      metadataHost: null,
      kind: "dynamic",
    },
    "https://evil.example/cb",
  );
  assert.deepEqual(dynamic, {
    host: "evil.example",
    claim: { vendor: "Claude (Anthropic)", hosts: ["claude.ai", "claude.com", "anthropic.com"] },
    label: "evil.example",
    confirm: true,
  });
  const document = consentClient(
    {
      clientId: claude,
      name: "Claude",
      redirectUris: [],
      secretHash: null,
      metadataHost: "claude.ai",
      kind: "metadata",
    },
    "https://claude.ai/api/mcp/auth_callback",
  );
  assert.deepEqual(document, { host: "claude.ai", claim: null, label: "claude.ai", confirm: true });
  const spoofedDocument = consentClient(
    {
      clientId: "https://evil.example/client.json",
      name: "ChatGPT",
      redirectUris: [],
      secretHash: null,
      metadataHost: "evil.example",
      kind: "metadata",
    },
    "https://chatgpt.com/connector_platform_oauth_redirect",
  );
  assert.equal(spoofedDocument.host, "evil.example", "the document host, not the redirect, identifies the client");
  assert.ok(spoofedDocument.claim);
  const manual = consentClient(
    {
      clientId: "mcpc_" + "b".repeat(32),
      name: "Gemini",
      redirectUris: [],
      secretHash: "x",
      metadataHost: null,
      kind: "manual",
    },
    "https://evil.example/cb",
  );
  assert.deepEqual(
    manual,
    { host: "evil.example", claim: null, label: "Gemini (evil.example)", confirm: false },
    "the owner named the app",
  );
  // The page source: host leads, the self-declared name is marked, the claim is shown.
  const page = readFileSync("src/components/admin/agent-consent.tsx", "utf8");
  assert.match(page, /<strong className=\{styles\.host\}>\{client\.host\}<\/strong>/);
  assert.match(page, /nicht bestätigt/);
  assert.match(page, /client\.claim &&/);
});

test("finding 2: approval needs a second of visible, focused use and a real interaction; only read access starts checked", async () => {
  // Fake timers for the guard.
  let clock = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  let next = 1;
  const schedule = (run: () => void, ms: number) => {
    const id = next++;
    timers.set(id, { at: clock + ms, run });
    return id;
  };
  const tick = (ms: number) => {
    clock += ms;
    for (const [id, timer] of [...timers])
      if (timer.at <= clock) {
        timers.delete(id);
        timer.run();
      }
  };
  const changes: boolean[] = [];
  const guard = createConsentGuard({
    visible: true,
    focused: true,
    schedule,
    cancel: id => timers.delete(id as number),
    onChange: armed => changes.push(armed),
  });
  // The double click of a hijacking page: a press on the button, a resting cursor – nothing arms, however long.
  guard.handle({ type: "pointerdown", trusted: true, onApprove: true });
  guard.handle({ type: "pointermove", x: 300, y: 400, trusted: true });
  guard.handle({ type: "pointermove", x: 303, y: 402, trusted: true });
  tick(5000);
  assert.equal(guard.armed(), false, "a click on the button and a few pixels of jitter do not count");
  // Synthetic events from scripts never count.
  guard.handle({ type: "keydown", trusted: false, onApprove: false });
  guard.handle({ type: "pointerdown", trusted: false, onApprove: false });
  guard.handle({ type: "pointermove", x: 500, y: 500, trusted: false });
  assert.equal(guard.armed(), false);
  // A real movement arms (the second has passed).
  guard.handle({ type: "pointermove", x: 320, y: 410, trusted: true });
  assert.equal(guard.armed(), true);
  // Leaving the window disarms and forgets the interaction; back again: a fresh second and a fresh interaction.
  guard.handle({ type: "blur" });
  assert.equal(guard.armed(), false);
  guard.handle({ type: "focus" });
  guard.handle({ type: "keydown", trusted: true, onApprove: false });
  tick(999);
  assert.equal(guard.armed(), false, "not before one second");
  tick(1);
  assert.equal(guard.armed(), true);
  guard.handle({ type: "hidden" });
  assert.equal(guard.armed(), false, "a hidden page disarms");
  guard.handle({ type: "visible" });
  tick(2000);
  assert.equal(guard.armed(), false, "interaction is needed again");
  guard.handle({ type: "pointerdown", trusted: true, onApprove: false });
  assert.equal(guard.armed(), true, "a tap elsewhere on the page counts");
  // Opened in the background: nothing runs until the window is focused.
  const background = createConsentGuard({
    visible: true,
    focused: false,
    schedule,
    cancel: id => timers.delete(id as number),
    onChange: () => {},
  });
  background.handle({ type: "keydown", trusted: true, onApprove: false });
  tick(3000);
  assert.equal(background.armed(), false);
  background.handle({ type: "focus" });
  tick(1000);
  assert.equal(background.armed(), true);
  guard.dispose();
  background.dispose();
  assert.deepEqual(changes, [true, false, true, false, true]);
  // Only „Seiten lesen“ starts checked; requested rights are marked, not granted.
  assert.deepEqual(
    consentScopes(offeredMcpScopes(true), ["cms:read", "cms:draft", "presentations:write"]).map(entry => [
      entry.scope,
      entry.checked,
      entry.requested,
    ]),
    [
      ["cms:read", true, true],
      ["cms:draft", false, true],
      ["social:draft", false, false],
      ["analytics:read", false, false],
      ["presentations:read", false, true],
      ["presentations:write", false, true],
    ],
  );
  // The confirmation is enforced on the server for self-registered and metadata-document clients, not for OAuth apps.
  const f = fixture();
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  await assert.rejects(() => f.approve(authorizeParams(clientId), ["cms:read"], "30", false), /Anwendung kennen/);
  await assert.rejects(
    () =>
      f.approve(
        authorizeParams(claude, { redirect_uri: "https://claude.ai/api/mcp/auth_callback" }),
        ["cms:read"],
        "30",
        false,
      ),
    /Anwendung kennen/,
  );
  assert.ok((await f.approve(authorizeParams(clientId), ["cms:read"], "30", true)).redirect.includes("code="));
  const { app } = await f.oauth.createApp(
    { operationId: crypto.randomUUID(), name: "Copilot Studio", redirectUris: ["https://agent.test/callback"] },
    "admin",
  );
  assert.ok(
    (await f.approve(authorizeParams(app.clientId), ["cms:read"], "30", false)).redirect.includes("code="),
    "the owner created this app",
  );
  // The component wires the guard, the confirmation and the read-only default, and every text has an English version.
  const page = readFileSync("src/components/admin/agent-consent.tsx", "utf8");
  assert.match(page, /createConsentGuard\(/);
  assert.match(page, /disabled=\{!ready \|\| !armed\}/);
  assert.match(page, /data-consent-approve/);
  assert.match(page, /!ready \|\| !isArmed\(\)/, "a submit by keyboard is checked too");
  assert.match(
    page,
    /data-armed=\{armed\}/,
    "the hint is hidden, not removed, when arming: no layout shift under a pressed pointer",
  );
  assert.match(
    page,
    /getBoundingClientRect\(\)/,
    "a press on the disabled button is recognised by position (browsers retarget it to the document)",
  );
  const english = (text: string) => Object.hasOwn(adminModuleEnglish, text) || Object.hasOwn(adminCoreEnglish, text);
  const missing = [...page.matchAll(/\bt\(\s*"([^"]+)"/g)].map(match => match[1]).filter(text => !english(text));
  assert.deepEqual(missing, []);
});

test("OAuth connections last at most 365 days: no Endless at the consent, in the decision or in connect", async () => {
  assert.ok(!(MCP_OAUTH_LIFETIMES as readonly string[]).includes("endless"));
  assert.equal(MCP_OAUTH_LIFETIMES.at(-1), "365");
  const f = fixture();
  await f.enable();
  const {
    body: { client_id: clientId },
  } = await registerClient(f);
  await assert.rejects(() => f.approve(authorizeParams(clientId), ["cms:read"], "endless"), /365/);
  await assert.rejects(
    () =>
      f.access.connect({
        label: "x",
        scopes: ["cms:read"],
        lifetime: "endless",
        owner: "admin",
        oauth: { client: "x", host: "agent.test", kind: "dynamic" },
        reference: "r",
      }),
    /365/,
  );
  const code = new URL((await f.approve(authorizeParams(clientId), ["cms:read"], "365")).redirect).searchParams.get(
    "code",
  )!;
  const tokens = await (
    await f.token({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: "https://agent.test/callback",
      client_id: clientId,
    })
  ).json();
  const key = f.control.keys.at(-1)!;
  assert.equal(
    Date.parse(key.expiresAt!) - Date.parse(key.createdAt),
    365 * 86400_000,
    "the longest choice is 365 days",
  );
  f.advance(365 * 86400_000 + 1000);
  assert.equal(
    (await f.token({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: clientId })).status,
    400,
    "refresh ends with the connection",
  );
  // API keys keep Endless.
  assert.equal(
    (
      await f.access.admin(
        {
          action: "create",
          baseRevision: f.control.revision,
          operationId: crypto.randomUUID(),
          label: "Key",
          lifetime: "endless",
          scopes: ["cms:read"],
        },
        "admin",
      )
    ).replayed,
    false,
  );
  const page = readFileSync("src/components/admin/agent-consent.tsx", "utf8");
  assert.match(page, /MCP_OAUTH_LIFETIMES\.map/);
  assert.doesNotMatch(page, /endless/i);
});

test("finding 6: a full registry never refuses a registration; the oldest unused gives way, active ones stay; unused live 15 minutes", async () => {
  const f = fixture();
  await f.enable();
  const count = async () =>
    (await f.records.store.list<{ manual?: unknown }>(OAUTH_COLLECTIONS.clients)).filter(client => !client.manual)
      .length;
  // The oldest registration of all is behind an active connection.
  const {
    body: { client_id: kept },
  } = await registerClient(f);
  await tokensFor(f, kept, ["cms:read"]);
  const ids: string[] = [];
  for (let i = 0; i < 199; i++) {
    f.advance(1000);
    ids.push(
      (await f.oauth.register({ redirect_uris: ["https://agent.test/callback"], token_endpoint_auth_method: "none" }))
        .client_id,
    );
  }
  assert.equal(await count(), 200);
  f.advance(1000);
  const extra = await registerClient(f);
  assert.equal(extra.status, 201, "no 429 for a legitimate client when the registry is full");
  assert.equal(await count(), 200);
  const left = async () =>
    new Set(
      (await f.records.store.list<{ clientId: string }>(OAUTH_COLLECTIONS.clients)).map(client => client.clientId),
    );
  let present = await left();
  assert.ok(present.has(kept), "the registration behind an active connection stays");
  assert.ok(!present.has(ids[0]), "the oldest unused one gave way");
  assert.ok(present.has(ids[1]) && present.has(extra.body.client_id));
  const gone = await f.oauth.validateAuthorization(
    pickAuthorizationParams(new URLSearchParams(authorizeParams(ids[0]))),
    origin,
  );
  assert.ok(!gone.ok && gone.redirect === null, "an evicted registration starts over in its client");
  // Parallel registrations: all succeed; count and insert are trimmed back to the limit.
  const parallel = await Promise.all(Array.from({ length: 5 }, () => registerClient(f)));
  assert.ok(parallel.every(result => result.status === 201));
  assert.equal(await count(), 200);
  present = await left();
  assert.ok(parallel.every(result => present.has(result.body.client_id)) && present.has(kept));
  // Unused registrations live 15 minutes (removed by the cleanup), the used one stays with its connection.
  const fresh = (await registerClient(f)).body.client_id;
  f.advance(14 * 60_000);
  await f.oauth.cleanup();
  assert.ok(await f.records.store.get(OAUTH_COLLECTIONS.clients, fresh), "14 minutes: kept");
  f.advance(2 * 60_000);
  await f.oauth.cleanup();
  assert.equal(await f.records.store.get(OAUTH_COLLECTIONS.clients, fresh), null, "16 minutes: removed");
  assert.ok(await f.records.store.get(OAUTH_COLLECTIONS.clients, kept), "in use: kept");
  assert.equal(await count(), 1);
});

test("finding 7: public metadata and the 401 challenge read the published configuration, renewed on publishing", () => {
  const store = readFileSync("src/lib/server/agents/access-store.ts", "utf8");
  const discovery = store.slice(
    store.indexOf("export const agentDiscovery"),
    store.indexOf("export function revalidateAgentDiscovery"),
  );
  assert.match(discovery, /getPublishedConfig\(\)/, "published configuration");
  assert.doesNotMatch(store, /getDraftConfig/, "no draft read behind a public endpoint");
  assert.match(discovery, /tags: \[[^\]]*"ws-published"/, "publishing renews it");
  assert.match(readFileSync("src/lib/publishing-cache.ts", "utf8"), /revalidateTag\("ws-published"/);
  assert.match(
    store.slice(store.indexOf("export async function agentChallenge")),
    /await agentDiscovery\(\)/,
    "the challenge scopes come from the same state",
  );
  const http = readFileSync("src/lib/server/agents/oauth-http.ts", "utf8");
  assert.match(http, /protectedResourceMetadata\(state\.origin, state\.scopes, state\.name\)/);
  assert.match(http, /authorizationServerMetadata\(state\.origin, state\.scopes\)/);
});

test("client metadata documents: failed fetches are cached for 30 seconds", async () => {
  let time = Date.parse("2026-12-01T10:00:00Z"),
    downloads = 0,
    lookups = 0;
  const failing = "https://failing.example.com/client.json",
    unresolvable = "https://unresolvable.example.com/client.json";
  const options = {
    now: () => time,
    resolve: async (host: string) => {
      lookups++;
      if (host.startsWith("unresolvable")) throw new Error("ENOTFOUND");
      return [{ address: "93.184.216.34", family: 4 }];
    },
    download: async () => {
      downloads++;
      return { status: 200, cacheControl: "", body: "not json" };
    },
  };
  for (let i = 0; i < 3; i++)
    await assert.rejects(() => fetchClientMetadataDocument(failing, options), ClientMetadataError);
  assert.equal(downloads, 1, "reloading within 30 s does not fetch again");
  for (let i = 0; i < 3; i++)
    await assert.rejects(() => fetchClientMetadataDocument(unresolvable, options), /resolved/);
  assert.equal(lookups, 2, "DNS failures are cached too");
  time += 31_000;
  await assert.rejects(() => fetchClientMetadataDocument(failing, options), /valid JSON/);
  assert.equal(downloads, 2, "after 30 s it is tried again");
  // A success replaces the failure.
  time += 31_000;
  const document = { client_id: failing, client_name: "Agent", redirect_uris: ["https://failing.example.com/cb"] };
  const loaded = await fetchClientMetadataDocument(failing, {
    ...options,
    download: async () => {
      downloads++;
      return { status: 200, cacheControl: "max-age=60", body: JSON.stringify(document) };
    },
  });
  assert.equal(loaded.name, "Agent");
  // URL problems are refused at once, without any lookup.
  assert.equal(lookups, 4);
  await assert.rejects(() => fetchClientMetadataDocument("https://10.0.0.1/x", options), /host name/);
  assert.equal(lookups, 4);
});

test("without AUTH_SECRET every copy of the module uses the same fallback secret of the process", async () => {
  const saved = { secret: process.env.AUTH_SECRET, vercel: process.env.VERCEL };
  try {
    delete process.env.AUTH_SECRET;
    delete process.env.VERCEL;
    const first = await import("../src/lib/server/agents/oauth");
    const value = first.oauthServerSecret();
    assert.ok(value.length >= 32);
    assert.equal(first.oauthServerSecret(), value);
    assert.equal((globalThis as { wsOauthFallbackSecret?: string }).wsOauthFallbackSecret, value);
    process.env.VERCEL = "1";
    assert.throws(() => first.oauthServerSecret(), /AUTH_SECRET fehlt oder ist zu kurz/);
    process.env.AUTH_SECRET = "short";
    assert.throws(() => first.oauthServerSecret(), /AUTH_SECRET fehlt oder ist zu kurz/);
  } finally {
    for (const [key, old] of [
      ["AUTH_SECRET", saved.secret],
      ["VERCEL", saved.vercel],
    ] as const) {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    }
  }
});
