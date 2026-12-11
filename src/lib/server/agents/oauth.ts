import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import {
  MCP_OAUTH_LIFETIMES,
  MCP_SCOPES,
  mcpScopesSchema,
  type McpControl,
  type McpKey,
  type McpLifetime,
  type McpScope,
} from "../../agents/model";
import {
  ACCESS_TOKEN_SECONDS,
  AUTHORIZATION_PARAMS,
  CODE_SECONDS,
  MCP_OAUTH_PATHS,
  MCP_RESOURCE_PATH,
  type AuthorizationParams,
  type VendorClaim,
} from "../../agents/oauth";
import { AgentAccessError, type AgentAudit, type createAgentAccess } from "./access";
import {
  ClientMetadataError,
  clientName,
  loopbackRedirect,
  redirectMatches,
  redirectUriProblem,
  vendorClaim,
  type ClientMetadataDocument,
} from "./client-metadata";

/**
 * The CMS as OAuth 2.1 authorization server for its own MCP endpoint (MCP authorization 2026-07-28):
 * authorization code + PKCE S256 only, resource indicators bound to <origin>/api/mcp, public clients by Client ID
 * Metadata Document (preferred, e.g. claude.ai) or Dynamic Client Registration (deprecated in MCP, still used by many
 * clients). Every approval becomes an ordinary connection in „KI & Agenten“ (an McpKey with `oauth`), so scopes,
 * lifetime, the limit of 20, revocation, audit and the owner check stay in one place (access.ts).
 *
 * Clients: Client ID Metadata Documents (claude.ai, ChatGPT), Dynamic Client Registration, or OAuth apps the owner
 * creates in „KI & Agenten“ with client ID and secret (Gemini Enterprise, Copilot Studio and other consoles without
 * DCR). Redirect URIs are matched exactly against what the client registered; no host list.
 *
 * Tokens: an access token lives one hour. A public client's refresh token is rotated on every use (OAuth 2.1 §4.3.1);
 * the last 50 replaced ones are remembered, and presenting any of them again revokes the whole connection (audited as
 * REFRESH_REUSED). The one exception is idempotent: within 60 seconds after a rotation, the replaced token gets exactly
 * the response of that rotation again (a lost response or two parallel refreshes), never a second branch of tokens.
 * That response is kept sealed with a key derived from the replaced token and the server secret, so the stored
 * record alone reveals nothing. A confidential client (client secret) keeps its refresh token, as Google's account
 * linking expects; the secret binds it. Every refresh token ends with the connection. Codes, tokens and client secrets
 * are stored as SHA-256 hashes; nothing secret is kept in the CMS document. PKCE S256 is required for every client.
 */
export class OAuthError extends Error {
  constructor(
    public error: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export type RecordStore = {
  get: <T>(collection: string, id: string) => Promise<T | null>;
  set: (collection: string, id: string, data: unknown) => Promise<void>;
  /** Compare-and-swap on an existing record; null when it does not exist. The updater may run more than once. */
  update: <T>(collection: string, id: string, update: (current: T) => T) => Promise<T | null>;
  remove: (collection: string, id: string) => Promise<void>;
  list: <T>(collection: string) => Promise<T[]>;
  prune: (collection: string, before: string, field: "createdAt") => Promise<void>;
};
export type OAuthClientAuth = "none" | "client_secret_post" | "client_secret_basic";
export type RegisteredClient = {
  clientId: string;
  name: string;
  redirectUris: string[];
  authMethod: OAuthClientAuth;
  secretHash: string | null;
  createdAt: string;
  usedAt: string | null;
  /** An OAuth app created by the owner in „KI & Agenten“: never removed automatically, revocable. */
  manual?: { createdBy: string; operationId: string; revokedAt: string | null };
};
export type OAuthClientKind = "metadata" | "dynamic" | "manual";
export type OAuthClient = {
  clientId: string;
  name: string;
  redirectUris: string[];
  secretHash: string | null;
  metadataHost: string | null;
  kind: OAuthClientKind;
};
export type OAuthAppView = {
  clientId: string;
  name: string;
  redirectUris: string[];
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  status: "active" | "revoked";
  connections: number;
};
export type AuthorizationRequest = {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string | null;
  scopes: McpScope[];
  resource: string;
};
type CodeRecord = {
  clientId: string;
  redirectUri: string;
  challenge: string;
  scopes: McpScope[];
  resource: string;
  lifetime: McpLifetime;
  label: string;
  owner: string;
  client: string;
  host: string;
  kind: OAuthClientKind;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  keyId: string | null;
  /** A second redemption with valid bindings; the first one revokes what it issued when it sees this. */
  reusedAt?: string | null;
};
type GrantRecord = {
  keyId: string;
  clientId: string;
  resource: string;
  access: { hash: string; expiresAt: string }[];
  refresh: string;
  /** Refresh tokens rotated out (the newest RETIRED_REFRESH_TOKENS): presenting one again revokes the connection. */
  retired?: { hash: string; at: string }[];
  /** The response of the last rotation, sealed with the replaced token (see seal): a retry within 60 seconds gets exactly it. */
  replay?: { hash: string; at: string; sealed: string } | null;
  createdAt: string;
  refreshedAt: string;
};
export type TokenResponse = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
};
type Access = ReturnType<typeof createAgentAccess>;

export const OAUTH_COLLECTIONS = {
  clients: "mcp-oauth-clients",
  codes: "mcp-oauth-codes",
  grants: "mcp-oauth-grants",
} as const;
const REFRESH_RETRY_MS = 60_000,
  RETIRED_REFRESH_TOKENS = 50,
  MAX_CLIENTS = 200,
  UNUSED_CLIENT_MS = 15 * 60_000,
  MAX_APPS = 20,
  PKCE = /^[A-Za-z0-9._~-]{43,128}$/;
const sha = (kind: string, value: string) =>
  createHash("sha256")
    .update("cms-mcp-oauth-" + kind + "-v1\0" + value)
    .digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const s256 = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
const compact = (id: string) => id.replaceAll("-", "");
const keyIdOf = (value: string) =>
  [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join("-");
const expired = (key: McpKey, at: string) => Boolean(key.expiresAt && Date.parse(key.expiresAt) <= Date.parse(at));
const registeredClientId = /^mcpc_[a-f0-9]{32}$/;

/**
 * The server secret (AUTH_SECRET) for keys that must not follow from stored data alone; without one (local development), a
 * random value per process. On Vercel a missing or short secret is an error: every instance would pick its own value, and
 * consent proofs and refresh replays would fail at random.
 *
 * The fallback lives on globalThis, not in this module: the dev server can load this file once per route bundle, and the
 * consent page and its decision route would otherwise each draw their own value and reject each other's proofs.
 */
const fallbackSecrets = globalThis as typeof globalThis & { wsOauthFallbackSecret?: string };
export const oauthServerSecret = () => {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.VERCEL) throw new Error("AUTH_SECRET fehlt oder ist zu kurz (mindestens 32 Zeichen).");
  return (fallbackSecrets.wsOauthFallbackSecret ??= randomBytes(32).toString("base64url"));
};
/** AES-256-GCM with a key from the refresh token that was just replaced and the server secret; the grant id is bound as associated data. */
const sealKey = (refreshToken: string) =>
  createHmac("sha256", "cms-mcp-oauth-replay-v1\0" + oauthServerSecret())
    .update(refreshToken)
    .digest();
function seal(refreshToken: string, keyId: string, value: unknown) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", sealKey(refreshToken), iv);
  cipher.setAAD(Buffer.from(keyId));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}
function unseal<T>(refreshToken: string, keyId: string, sealed: string): T | null {
  try {
    const raw = Buffer.from(sealed, "base64url"),
      decipher = createDecipheriv("aes-256-gcm", sealKey(refreshToken), raw.subarray(0, 12));
    decipher.setAAD(Buffer.from(keyId));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** The canonical resource of this site's MCP endpoint; scheme and host case and a trailing slash are tolerated. */
export function sameResource(value: string, canonical: string): boolean {
  try {
    const url = new URL(value);
    return (
      !url.hash &&
      !url.search &&
      !url.username &&
      !url.password &&
      url.origin + url.pathname.replace(/\/+$/, "") === canonical
    );
  } catch {
    return false;
  }
}
export const requestedScopes = (scope: string | undefined) => {
  const values = new Set((scope ?? "").split(/\s+/).filter(Boolean));
  return MCP_SCOPES.filter(value => values.has(value));
};

export function protectedResourceMetadata(origin: string, scopes: readonly McpScope[], name: string) {
  return {
    resource: origin + MCP_RESOURCE_PATH,
    authorization_servers: [origin],
    scopes_supported: [...scopes],
    bearer_methods_supported: ["header"],
    resource_name: clientName(name + " CMS", "Website-CMS"),
  };
}
export function authorizationServerMetadata(origin: string, scopes: readonly McpScope[]) {
  const methods = ["none", "client_secret_post", "client_secret_basic"];
  return {
    issuer: origin,
    authorization_endpoint: origin + MCP_OAUTH_PATHS.authorize,
    token_endpoint: origin + MCP_OAUTH_PATHS.token,
    registration_endpoint: origin + MCP_OAUTH_PATHS.register,
    revocation_endpoint: origin + MCP_OAUTH_PATHS.revoke,
    scopes_supported: [...scopes],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: methods,
    revocation_endpoint_auth_methods_supported: methods,
    code_challenge_methods_supported: ["S256"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}

/**
 * The consent page proves on approval that it was shown in this session for exactly these parameters (CSRF), for 15
 * minutes. The key mixes the server secret into the session id, so knowing a session id alone cannot forge a proof.
 */
const canonicalParams = (params: AuthorizationParams) =>
  JSON.stringify(AUTHORIZATION_PARAMS.map(name => [name, params[name] ?? null]));
export function consentProof(
  sessionId: string,
  params: AuthorizationParams,
  at = Date.now(),
  secret = oauthServerSecret(),
) {
  const issued = String(Math.floor(at / 1000));
  return (
    issued +
    "." +
    createHmac("sha256", "cms-mcp-consent-v2\0" + secret + "\0" + sessionId)
      .update(issued + "\0" + canonicalParams(params))
      .digest("base64url")
  );
}
export function validConsentProof(
  sessionId: string,
  params: AuthorizationParams,
  proof: unknown,
  at = Date.now(),
  secret = oauthServerSecret(),
) {
  if (typeof proof !== "string" || !/^\d{1,12}\.[A-Za-z0-9_-]{43}$/.test(proof)) return false;
  const issued = Number(proof.split(".")[0]) * 1000;
  if (!(issued <= at + 60_000 && at - issued <= 15 * 60_000)) return false;
  return same(proof, consentProof(sessionId, params, issued, secret));
}

/**
 * How the consent page presents a client. The verified host leads (the metadata document's host, else the redirect
 * host); the name is the client's own claim except for OAuth apps of the owner. A name that claims a known AI vendor
 * whose hosts it does not use is flagged; the connection is named after the host, not after the claim. Self-registered
 * and metadata-document clients need an extra confirmation.
 */
/** The rights on the consent page: only „Seiten lesen“ starts checked (and stays on); what the client asked for is marked, not granted. */
export function consentScopes(offered: readonly McpScope[], requested: readonly McpScope[]) {
  const asked = new Set(requested);
  if (asked.has("presentations:write")) asked.add("presentations:read");
  return offered.map(scope => ({
    scope,
    checked: scope === "cms:read",
    locked: scope === "cms:read",
    requested: asked.has(scope),
  }));
}
export function consentClient(
  client: OAuthClient,
  redirectUri: string,
): { host: string; claim: VendorClaim | null; label: string; confirm: boolean } {
  const redirectHost = new URL(redirectUri).host,
    host = client.metadataHost ?? redirectHost,
    manual = client.kind === "manual";
  return {
    host,
    claim: manual ? null : vendorClaim(client.name, host),
    label: (manual ? client.name + " (" + redirectHost + ")" : host).slice(0, 80),
    confirm: !manual,
  };
}

/** Where the authorization response goes: the requested redirect URI plus the parameters, iss always included (RFC 9207). */
export function responseUrl(redirectUri: string, values: Record<string, string | null | undefined>) {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(values))
    if (value !== null && value !== undefined) url.searchParams.set(key, value);
  return url.href;
}

const appSchema = z
  .object({ name: z.string().max(400), redirectUris: z.array(z.string().max(2000)).max(10), operationId: z.uuid() })
  .strict();
const appView = (client: RegisteredClient, connections = 0): OAuthAppView => ({
  clientId: client.clientId,
  name: client.name,
  redirectUris: client.redirectUris,
  createdAt: client.createdAt,
  revokedAt: client.manual?.revokedAt ?? null,
  lastUsedAt: client.usedAt,
  status: client.manual?.revokedAt ? "revoked" : "active",
  connections,
});
const registrationSchema = z.object({
  redirect_uris: z.array(z.string().max(2000)).min(1).max(5),
  client_name: z.string().max(400).optional(),
  grant_types: z.array(z.string().max(200)).max(10).optional(),
  response_types: z.array(z.string().max(200)).max(10).optional(),
  token_endpoint_auth_method: z.string().max(100).optional(),
});

/**
 * `redirect`: an error response to send the browser to at once (RFC 6749 §4.1.2.1), only for OAuth apps of the owner.
 * `back`: the same response as a plain link for self-registered and metadata-document clients, whose redirect URI anyone
 * can choose; the page shows the error and the host, and the person decides whether to follow it.
 */
export type AuthorizationCheck =
  | { ok: true; request: AuthorizationRequest; client: OAuthClient }
  | { ok: false; redirect: null; error: string; message: string; detail?: string; back?: { url: string; host: string } }
  | { ok: false; redirect: string; error: string; message: string };

export function createAgentOAuth(deps: {
  access: Access;
  records: RecordStore;
  audit: (entry: AgentAudit) => Promise<void>;
  clientMetadata: (clientId: string) => Promise<ClientMetadataDocument>;
  now?: () => string;
}) {
  const { access, records } = deps,
    now = deps.now ?? (() => new Date().toISOString());
  const audit = async (keyId: string, tool: string, outcome: AgentAudit["outcome"], code = "") => {
    try {
      await deps.audit({ id: randomUUID(), keyId, tool, at: now(), outcome, code });
    } catch {
      /* the audit never undoes a token response */
    }
  };

  async function resolveClient(clientId: string): Promise<OAuthClient | null> {
    if (registeredClientId.test(clientId)) {
      const client = await records.get<RegisteredClient>(OAUTH_COLLECTIONS.clients, clientId);
      return client && !client.manual?.revokedAt
        ? {
            clientId,
            name: client.name,
            redirectUris: client.redirectUris,
            secretHash: client.secretHash,
            metadataHost: null,
            kind: client.manual ? "manual" : "dynamic",
          }
        : null;
    }
    if (!clientId.startsWith("https://")) return null;
    const doc = await deps.clientMetadata(clientId);
    return {
      clientId,
      name: doc.name,
      redirectUris: doc.redirectUris,
      secretHash: null,
      metadataHost: doc.host,
      kind: "metadata",
    };
  }

  /** Errors about the client or its redirect URI are shown on the page; all others go back to the client (RFC 6749 §4.1.2.1), automatically only for OAuth apps of the owner. */
  async function validateAuthorization(
    params: AuthorizationParams & { repeated?: string[] },
    origin: string,
  ): Promise<AuthorizationCheck> {
    const fail = (error: string, message: string, detail?: string): AuthorizationCheck => ({
      ok: false,
      redirect: null,
      error,
      message,
      ...(detail ? { detail } : {}),
    });
    if (params.repeated?.some(name => name === "client_id" || name === "redirect_uri"))
      return fail("invalid_request", "Die Anfrage enthält Angaben doppelt.");
    const clientId = params.client_id ?? "";
    if (!clientId || clientId.length > 1000) return fail("invalid_client", "Die Anfrage nennt keinen Client.");
    let client: OAuthClient | null;
    try {
      client = await resolveClient(clientId);
    } catch (error) {
      return error instanceof ClientMetadataError
        ? fail("invalid_client", "Die Angaben des Clients konnten nicht geprüft werden.", error.message)
        : fail(
            "invalid_client",
            "Die Angaben des Clients konnten gerade nicht geladen werden. Bitte erneut versuchen.",
          );
    }
    if (!client)
      return fail(
        "invalid_client",
        "Dieser Client ist nicht registriert oder seine Registrierung ist abgelaufen. Bitte die Verbindung im Client neu starten.",
      );
    const redirectUri = params.redirect_uri ?? "";
    if (
      !redirectUri ||
      redirectUriProblem(redirectUri) ||
      !client.redirectUris.some(uri => redirectMatches(uri, redirectUri))
    )
      return fail(
        "invalid_request",
        "Die Rückleitungsadresse gehört nicht zu diesem Client. Aus Sicherheitsgründen wird nicht weitergeleitet.",
      );
    const state = params.state ?? null;
    const back = (error: string, message: string, description: string): AuthorizationCheck => {
      const url = responseUrl(redirectUri, { error, error_description: description, state, iss: origin });
      return client.kind === "manual"
        ? { ok: false, redirect: url, error, message }
        : { ok: false, redirect: null, error, message, back: { url, host: new URL(redirectUri).host } };
    };
    if (params.repeated?.length)
      return back("invalid_request", "Die Anfrage enthält Angaben doppelt.", "Repeated authorization parameters");
    if (params.response_type !== "code")
      return back(
        "unsupported_response_type",
        "Nur der Ablauf mit Autorisierungscode wird unterstützt.",
        "Only response_type=code is supported",
      );
    if (params.code_challenge_method !== "S256" || !PKCE.test(params.code_challenge ?? ""))
      return back(
        "invalid_request",
        "PKCE mit S256 ist erforderlich.",
        "PKCE with code_challenge_method=S256 is required",
      );
    if (state !== null && state.length > 2048)
      return back("invalid_request", "Der state-Wert ist zu lang.", "state is too long");
    const resource = origin + MCP_RESOURCE_PATH;
    if (params.resource !== undefined && !sameResource(params.resource, resource))
      return back("invalid_target", "Die Anfrage gilt einem anderen Dienst.", "The resource is not this MCP server");
    return {
      ok: true,
      client,
      request: {
        clientId,
        redirectUri,
        codeChallenge: params.code_challenge!,
        state,
        scopes: requestedScopes(params.scope),
        resource,
      },
    };
  }

  /** The owner's decision on the consent page; returns where the browser goes next. */
  async function decide(
    params: AuthorizationParams & { repeated?: string[] },
    input: {
      approve: boolean;
      scopes?: unknown;
      lifetime?: unknown;
      label?: unknown;
      confirmed?: unknown;
      owner: string;
    },
    ctx: { origin: string; offered: readonly McpScope[] },
  ): Promise<{ redirect: string }> {
    const check = await validateAuthorization(params, ctx.origin);
    if (!check.ok) {
      if (check.redirect) return { redirect: check.redirect };
      throw new OAuthError(check.error, check.message);
    }
    const { request, client } = check;
    if (!input.approve)
      return {
        redirect: responseUrl(request.redirectUri, {
          error: "access_denied",
          error_description: "The CMS owner denied access",
          state: request.state,
          iss: ctx.origin,
        }),
      };
    if (consentClient(client, request.redirectUri).confirm && input.confirmed !== true)
      throw new OAuthError(
        "invalid_request",
        "Bitte bestätigen Sie, dass Sie diese Anwendung kennen und die Verbindung selbst gestartet haben.",
      );
    const scopes = mcpScopesSchema.safeParse(input.scopes);
    if (!scopes.success || scopes.data.some(scope => !ctx.offered.includes(scope)))
      throw new OAuthError("invalid_scope", "Bitte nur angebotene Rechte wählen; „Seiten lesen“ ist immer dabei.");
    const lifetime = z.enum(MCP_OAUTH_LIFETIMES).safeParse(input.lifetime);
    if (!lifetime.success)
      throw new OAuthError("invalid_request", "Bitte eine Gültigkeit von höchstens 365 Tagen wählen.");
    const label = clientName(input.label, "");
    if (!label) throw new OAuthError("invalid_request", "Bitte einen Namen für die Verbindung angeben.");
    const control = await access.control(),
      at = now();
    if (!control.enabled) throw new OAuthError("access_denied", "Der MCP-Zugang ist ausgeschaltet.", 404);
    if (control.keys.filter(k => !k.revokedAt && !expired(k, at)).length >= 20)
      throw new OAuthError(
        "access_denied",
        "Es sind bereits 20 aktive Schlüssel und Verbindungen vorhanden. Widerrufen Sie zuerst einen nicht mehr benötigten unter „KI & Agenten“.",
        409,
      );
    const code = randomBytes(32).toString("base64url"),
      host = new URL(request.redirectUri).host;
    const record: CodeRecord = {
      clientId: request.clientId,
      redirectUri: request.redirectUri,
      challenge: request.codeChallenge,
      scopes: scopes.data,
      resource: request.resource,
      lifetime: lifetime.data,
      label,
      owner: input.owner,
      client: client.name,
      host,
      kind: client.kind,
      createdAt: at,
      expiresAt: new Date(Date.parse(at) + CODE_SECONDS * 1000).toISOString(),
      usedAt: null,
      keyId: null,
    };
    await records.set(OAUTH_COLLECTIONS.codes, sha("code", code), record);
    return { redirect: responseUrl(request.redirectUri, { code, state: request.state, iss: ctx.origin }) };
  }

  /**
   * Client authentication at the token and revocation endpoints: public clients send client_id, registered confidential
   * clients their secret with the method they registered (RFC 7591); OAuth apps of the owner may use either secret method,
   * because consoles differ. Only one method per request (RFC 6749 §2.3).
   */
  async function authenticateClient(form: URLSearchParams, authorization: string | null) {
    let clientId = form.get("client_id"),
      secret = form.get("client_secret"),
      method: OAuthClientAuth = secret ? "client_secret_post" : "none";
    const basic = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(authorization ?? "");
    if (basic) {
      if (form.has("client_secret"))
        throw new OAuthError("invalid_request", "Use only one client authentication method");
      let decoded: string[];
      try {
        decoded = Buffer.from(basic[1], "base64").toString("utf8").split(":");
        decoded = [decodeURIComponent(decoded[0] ?? ""), decodeURIComponent(decoded.slice(1).join(":"))];
      } catch {
        throw new OAuthError("invalid_client", "Malformed client credentials", 401);
      }
      if (clientId && clientId !== decoded[0])
        throw new OAuthError("invalid_request", "client_id does not match the credentials");
      clientId = decoded[0];
      secret = decoded[1];
      method = secret ? "client_secret_basic" : "none";
    }
    if (!clientId) throw new OAuthError("invalid_client", "client_id is required", 401);
    if (registeredClientId.test(clientId)) {
      const client = await records.get<RegisteredClient>(OAUTH_COLLECTIONS.clients, clientId);
      if (!client || client.manual?.revokedAt) throw new OAuthError("invalid_client", "Unknown or revoked client", 401);
      if (client.secretHash ? !secret || !same(sha("client", secret), client.secretHash) : Boolean(secret))
        throw new OAuthError("invalid_client", "Client authentication failed", 401);
      if (client.secretHash && !client.manual && method !== client.authMethod)
        throw new OAuthError(
          "invalid_client",
          "Use the registered token_endpoint_auth_method (" + client.authMethod + ")",
          401,
        );
      return { clientId, registered: client };
    }
    if (!clientId.startsWith("https://") || clientId.length > 1000 || secret)
      throw new OAuthError("invalid_client", "Unknown client", 401);
    return { clientId, registered: null };
  }

  function newTokens(key: McpKey, at: string) {
    const accessToken = "cmsoat_" + compact(key.id) + "." + randomBytes(32).toString("base64url"),
      refreshToken = "cmsort_" + compact(key.id) + "." + randomBytes(32).toString("base64url");
    const until = Math.min(
      Date.parse(at) + ACCESS_TOKEN_SECONDS * 1000,
      key.expiresAt ? Date.parse(key.expiresAt) : Infinity,
    );
    const response: TokenResponse = {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: Math.max(1, Math.floor((until - Date.parse(at)) / 1000)),
      refresh_token: refreshToken,
      scope: key.scopes.join(" "),
    };
    return {
      response,
      access: { hash: sha("token", accessToken), expiresAt: new Date(until).toISOString() },
      refresh: sha("token", refreshToken),
    };
  }
  const single = (form: URLSearchParams) => {
    for (const name of new Set(form.keys()))
      if (form.getAll(name).length > 1)
        throw new OAuthError("invalid_request", "Repeated parameter " + name.replace(/[^a-z_]/gi, "").slice(0, 40));
  };
  /** A reused code or refresh token: the connection ends at once, its token records go, the audit names why. */
  async function endConnection(keyId: string, code: "CODE_REUSED" | "REFRESH_REUSED") {
    await access.revoke(keyId);
    await records.remove(OAUTH_COLLECTIONS.grants, keyId);
    await audit(keyId, "oauth_token", "rejected", code);
  }

  async function exchangeCode(
    form: URLSearchParams,
    authorization: string | null,
    origin: string,
  ): Promise<TokenResponse> {
    const code = form.get("code") ?? "",
      verifier = form.get("code_verifier") ?? "",
      redirectUri = form.get("redirect_uri");
    const { clientId, registered } = await authenticateClient(form, authorization);
    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) throw new OAuthError("invalid_grant", "Invalid authorization code");
    const resource = origin + MCP_RESOURCE_PATH;
    if (form.has("resource") && !sameResource(form.get("resource")!, resource))
      throw new OAuthError("invalid_target", "The resource is not this MCP server");
    const at = now(),
      hash = sha("code", code),
      proof = PKCE.test(verifier) ? s256(verifier) : "";
    const mismatch = (record: CodeRecord) =>
      record.clientId !== clientId
        ? new OAuthError("invalid_grant", "The authorization code was issued to another client")
        : redirectUri !== record.redirectUri
          ? new OAuthError("invalid_grant", "redirect_uri does not match the authorization request")
          : !proof || !same(proof, record.challenge)
            ? new OAuthError("invalid_grant", "PKCE verification failed")
            : record.resource !== resource
              ? new OAuthError("invalid_target", "The resource is not this MCP server")
              : null;
    // Single use, decided atomically: only a redemption that matches client, redirect URI, PKCE and resource spends the
    // code, so whoever merely saw a code cannot burn it. A second matching redemption is reuse and ends the connection.
    let verdict = null as OAuthError | "redeem" | "reused" | "expired" | null;
    const record = await records.update<CodeRecord>(OAUTH_COLLECTIONS.codes, hash, current => {
      const problem = mismatch(current);
      if (problem) {
        verdict = problem;
        return current;
      }
      if (current.usedAt) {
        verdict = "reused";
        return current.reusedAt ? current : { ...current, reusedAt: at };
      }
      if (Date.parse(current.expiresAt) <= Date.parse(at)) {
        verdict = "expired";
        return current;
      }
      verdict = "redeem";
      return { ...current, usedAt: at };
    });
    if (!record || verdict === null) throw new OAuthError("invalid_grant", "Invalid or expired authorization code");
    if (verdict instanceof OAuthError) throw verdict;
    if (verdict === "reused") {
      if (record.keyId) await endConnection(record.keyId, "CODE_REUSED");
      throw new OAuthError("invalid_grant", "The authorization code was already used");
    }
    if (verdict === "expired") throw new OAuthError("invalid_grant", "The authorization code has expired");
    let key: McpKey;
    try {
      key = await access.connect({
        label: record.label,
        scopes: record.scopes,
        lifetime: record.lifetime,
        owner: record.owner,
        oauth: { client: record.client, host: record.host, kind: record.kind },
        reference: hash,
      });
    } catch (error) {
      if (error instanceof AgentAccessError)
        throw new OAuthError(
          "invalid_grant",
          error.code === "AGENT_LIMIT"
            ? "The CMS already has 20 active connections"
            : error.code === "AGENT_DISABLED"
              ? "Agent access is switched off"
              : "The connection could not be created",
        );
      throw error;
    }
    const tokens = newTokens(key, at);
    await records.set(OAUTH_COLLECTIONS.grants, key.id, {
      keyId: key.id,
      clientId,
      resource,
      access: [tokens.access],
      refresh: tokens.refresh,
      retired: [],
      replay: null,
      createdAt: at,
      refreshedAt: at,
    } satisfies GrantRecord);
    // A second redemption between the update above and this one has marked the code: one of the two always sees the other.
    const linked = await records.update<CodeRecord>(OAUTH_COLLECTIONS.codes, hash, current => ({
      ...current,
      keyId: key.id,
    }));
    if (linked?.reusedAt) {
      await endConnection(key.id, "CODE_REUSED");
      throw new OAuthError("invalid_grant", "The authorization code was already used");
    }
    if (registered && !registered.usedAt)
      await records.update<RegisteredClient>(OAUTH_COLLECTIONS.clients, clientId, current => ({
        ...current,
        usedAt: at,
      }));
    await audit(key.id, "oauth_token", "success", "AUTHORIZATION_CODE");
    return tokens.response;
  }

  async function refresh(form: URLSearchParams, authorization: string | null, origin: string): Promise<TokenResponse> {
    const value = form.get("refresh_token") ?? "",
      match = /^cmsort_([a-f0-9]{32})\.[A-Za-z0-9_-]{43}$/.exec(value);
    const { clientId, registered } = await authenticateClient(form, authorization),
      confidential = Boolean(registered?.secretHash);
    if (!match) throw new OAuthError("invalid_grant", "Invalid refresh token");
    const keyId = keyIdOf(match[1]),
      control: McpControl = await access.control(),
      at = now(),
      key = control.keys.find(k => k.id === keyId),
      resource = origin + MCP_RESOURCE_PATH;
    if (!control.enabled || !key?.oauth || key.revokedAt || expired(key, at))
      throw new OAuthError("invalid_grant", "The connection was revoked or has expired");
    if (form.has("resource") && !sameResource(form.get("resource")!, resource))
      throw new OAuthError("invalid_target", "The resource is not this MCP server");
    if (form.has("scope") && requestedScopes(form.get("scope")!).some(scope => !key.scopes.includes(scope)))
      throw new OAuthError("invalid_scope", "A refresh cannot add scopes");
    const hash = sha("token", value),
      tokens = newTokens(key, at),
      sealed = confidential ? "" : seal(value, keyId, { ...tokens.response, expiresAt: tokens.access.expiresAt });
    let outcome = "unknown" as "rotated" | "replay" | "reused" | "kept" | "unknown";
    const grant = await records.update<GrantRecord>(OAUTH_COLLECTIONS.grants, keyId, current => {
      outcome = "unknown";
      if (current.clientId !== clientId || current.resource !== resource) return current;
      const live = current.access.filter(entry => Date.parse(entry.expiresAt) > Date.parse(at)).slice(0, 1);
      // Confidential clients keep their refresh token (bound by the client secret); only the access token is new.
      if (confidential) {
        if (!same(current.refresh, hash)) return current;
        outcome = "kept";
        return { ...current, access: [tokens.access, ...live], refreshedAt: at };
      }
      if (same(current.refresh, hash)) {
        outcome = "rotated";
        return {
          ...current,
          access: [tokens.access, ...live],
          refresh: tokens.refresh,
          retired: [...(current.retired ?? []), { hash, at }].slice(-RETIRED_REFRESH_TOKENS),
          replay: { hash, at, sealed },
          refreshedAt: at,
        };
      }
      // The token replaced by the last rotation, again within 60 seconds: the same response, nothing new is issued.
      if (
        current.replay &&
        same(current.replay.hash, hash) &&
        Date.parse(at) - Date.parse(current.replay.at) <= REFRESH_RETRY_MS
      ) {
        outcome = "replay";
        return current;
      }
      if (current.retired?.some(entry => same(entry.hash, hash))) outcome = "reused";
      return current;
    });
    if (grant && outcome === "reused") {
      await endConnection(keyId, "REFRESH_REUSED");
      throw new OAuthError("invalid_grant", "The refresh token was already used; the connection has been revoked");
    }
    if (!grant || outcome === "unknown") throw new OAuthError("invalid_grant", "Invalid refresh token");
    if (outcome === "replay") {
      const previous = grant.replay
        ? unseal<TokenResponse & { expiresAt: string }>(value, keyId, grant.replay.sealed)
        : null;
      if (!previous) throw new OAuthError("invalid_grant", "Invalid refresh token");
      const { expiresAt, ...response } = previous;
      await audit(keyId, "oauth_token", "success", "REFRESH_REPLAY");
      return { ...response, expires_in: Math.max(1, Math.floor((Date.parse(expiresAt) - Date.parse(at)) / 1000)) };
    }
    await audit(keyId, "oauth_token", "success", "REFRESH");
    return outcome === "kept" ? { ...tokens.response, refresh_token: value } : tokens.response;
  }

  async function token(form: URLSearchParams, authorization: string | null, origin: string): Promise<TokenResponse> {
    single(form);
    const grantType = form.get("grant_type");
    if (grantType === "authorization_code") return exchangeCode(form, authorization, origin);
    if (grantType === "refresh_token") return refresh(form, authorization, origin);
    throw new OAuthError("unsupported_grant_type", "Only authorization_code and refresh_token are supported");
  }

  /** RFC 7009: a client ends its own connection (access or refresh token). Unknown tokens are not an error. */
  async function revokeToken(form: URLSearchParams, authorization: string | null) {
    single(form);
    const { clientId } = await authenticateClient(form, authorization),
      value = form.get("token") ?? "",
      match = /^cms(?:oat|ort)_([a-f0-9]{32})\.[A-Za-z0-9_-]{43}$/.exec(value);
    if (!match) return;
    const keyId = keyIdOf(match[1]),
      grant = await records.get<GrantRecord>(OAUTH_COLLECTIONS.grants, keyId),
      hash = sha("token", value);
    if (
      !grant ||
      grant.clientId !== clientId ||
      !(same(grant.refresh, hash) || grant.access.some(entry => same(entry.hash, hash)))
    )
      return;
    await access.revoke(keyId);
    await records.remove(OAUTH_COLLECTIONS.grants, keyId);
    await audit(keyId, "oauth_revoke", "success", "CLIENT");
  }

  /** For access.ts: is `token` a current access token of connection `keyId`? */
  async function accessToken(keyId: string, token: string, at: string) {
    const grant = await records.get<GrantRecord>(OAUTH_COLLECTIONS.grants, keyId),
      hash = sha("token", token);
    const entry = grant?.access.find(candidate => same(candidate.hash, hash));
    return grant && entry && Date.parse(entry.expiresAt) > Date.parse(at)
      ? { expiresAt: entry.expiresAt, resource: grant.resource }
      : null;
  }

  /**
   * RFC 7591 Dynamic Client Registration: minimal records, https or loopback redirect URIs. At most 200 registrations,
   * and a new one never fails for lack of room: the oldest unused registration gives way (then the one whose connections
   * ended longest ago); a registration behind an active connection stays. Inserting first and trimming afterwards keeps
   * parallel registrations safe: they may overshoot for a moment, and each one trims again.
   */
  async function register(body: unknown) {
    const parsed = registrationSchema.safeParse(body);
    if (!parsed.success)
      throw new OAuthError("invalid_client_metadata", "redirect_uris (1-5) are required; other fields must be strings");
    const input = parsed.data,
      problem = input.redirect_uris.map(redirectUriProblem).find(Boolean);
    if (problem) throw new OAuthError("invalid_redirect_uri", problem);
    if (input.grant_types && !input.grant_types.includes("authorization_code"))
      throw new OAuthError("invalid_client_metadata", "grant_types must include authorization_code");
    if (input.response_types && !input.response_types.includes("code"))
      throw new OAuthError("invalid_client_metadata", "response_types must include code");
    const method = (input.token_endpoint_auth_method ?? "client_secret_basic") as OAuthClientAuth;
    if (!["none", "client_secret_post", "client_secret_basic"].includes(method))
      throw new OAuthError(
        "invalid_client_metadata",
        "token_endpoint_auth_method must be none, client_secret_post or client_secret_basic",
      );
    const at = now(),
      clientId = "mcpc_" + randomBytes(16).toString("hex"),
      secret = method === "none" ? null : "cmsmcs_" + randomBytes(32).toString("base64url");
    const client: RegisteredClient = {
      clientId,
      name: clientName(input.client_name),
      redirectUris: [...new Set(input.redirect_uris)],
      authMethod: method,
      secretHash: secret ? sha("client", secret) : null,
      createdAt: at,
      usedAt: null,
    };
    await records.set(OAUTH_COLLECTIONS.clients, clientId, client);
    await makeRoom(at, clientId);
    return {
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.parse(at) / 1000),
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: method,
      ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    };
  }

  /** Registrations behind an active connection: never removed. */
  async function referencedClients(at: string) {
    const [grants, control] = await Promise.all([
      records.list<GrantRecord>(OAUTH_COLLECTIONS.grants),
      access.control(),
    ]);
    const active = new Set(control.keys.filter(k => k.oauth && !k.revokedAt && !expired(k, at)).map(k => k.id));
    return new Set(grants.filter(g => active.has(g.keyId)).map(g => g.clientId));
  }
  /** Trims the registrations to MAX_CLIENTS after an insert: unused ones first (oldest first), then used ones by last use. */
  async function makeRoom(at: string, keep: string) {
    const dynamic = (await records.list<RegisteredClient>(OAUTH_COLLECTIONS.clients)).filter(client => !client.manual);
    if (dynamic.length <= MAX_CLIENTS) return;
    const referenced = await referencedClients(at);
    const candidates = dynamic
      .filter(client => client.clientId !== keep && !referenced.has(client.clientId))
      .sort(
        (a, b) =>
          Number(Boolean(a.usedAt)) - Number(Boolean(b.usedAt)) ||
          (a.usedAt ?? a.createdAt).localeCompare(b.usedAt ?? b.createdAt),
      );
    for (const client of candidates.slice(0, dynamic.length - MAX_CLIENTS))
      await records.remove(OAUTH_COLLECTIONS.clients, client.clientId);
  }
  /** Unused registrations go after 15 minutes (at the next cleanup); used ones 30 days after their last connection ended. */
  async function cleanupClients(at: string) {
    const [clients, referenced] = await Promise.all([
      records.list<RegisteredClient>(OAUTH_COLLECTIONS.clients),
      referencedClients(at),
    ]);
    for (const client of clients) {
      if (client.manual) {
        if (client.manual.revokedAt && Date.parse(at) - Date.parse(client.manual.revokedAt) > 90 * 86400_000)
          await records.remove(OAUTH_COLLECTIONS.clients, client.clientId);
        continue;
      }
      const age = Date.parse(at) - Date.parse(client.usedAt ?? client.createdAt);
      if (client.usedAt ? !referenced.has(client.clientId) && age > 30 * 86400_000 : age > UNUSED_CLIENT_MS)
        await records.remove(OAUTH_COLLECTIONS.clients, client.clientId);
    }
  }
  /** OAuth apps of the owner (for consoles that need a client ID and secret): the secret is returned once and stored as a hash. */
  async function createApp(
    input: unknown,
    owner: string,
  ): Promise<{ app: OAuthAppView; clientSecret: string | null; replayed: boolean }> {
    const parsed = appSchema.safeParse(input);
    if (!parsed.success)
      throw new OAuthError("invalid_request", "Bitte einen Namen und höchstens zehn Rückleitungsadressen angeben.");
    const name = clientName(parsed.data.name, "");
    if (!name) throw new OAuthError("invalid_request", "Bitte einen Namen angeben.");
    // Some consoles (Copilot Studio) show their callback address only after client ID and secret were entered: then it is added later.
    const redirectUris = checkedRedirects(parsed.data.redirectUris);
    if (!(await access.control()).enabled)
      throw new OAuthError("access_denied", "Erlauben Sie zuerst KI-Verbindungen.", 409);
    const clients = await records.list<RegisteredClient>(OAUTH_COLLECTIONS.clients),
      previous = clients.find(client => client.manual?.operationId === parsed.data.operationId);
    if (previous) return { app: appView(previous), clientSecret: null, replayed: true };
    if (clients.filter(client => client.manual && !client.manual.revokedAt).length >= MAX_APPS)
      throw new OAuthError(
        "access_denied",
        "Es gibt bereits 20 aktive OAuth-Apps. Widerrufen Sie zuerst eine nicht mehr benötigte.",
        409,
      );
    const clientId = "mcpc_" + randomBytes(16).toString("hex"),
      secret = "cmsmcs_" + randomBytes(32).toString("base64url");
    const client: RegisteredClient = {
      clientId,
      name,
      redirectUris,
      authMethod: "client_secret_basic",
      secretHash: sha("client", secret),
      createdAt: now(),
      usedAt: null,
      manual: { createdBy: owner, operationId: parsed.data.operationId, revokedAt: null },
    };
    await records.set(OAUTH_COLLECTIONS.clients, clientId, client);
    return { app: appView(client), clientSecret: secret, replayed: false };
  }
  function checkedRedirects(values: string[]) {
    const uris = [...new Set(values.map(uri => uri.trim()).filter(Boolean))];
    if (uris.length > 10 || uris.some(uri => redirectUriProblem(uri)))
      throw new OAuthError(
        "invalid_redirect_uri",
        "Jede Rückleitungsadresse muss vollständig mit https:// beginnen (oder mit http://localhost für ein Programm auf diesem Gerät) und darf keinen #-Teil enthalten.",
      );
    return uris;
  }
  /** The owner adds or corrects the callback addresses of an app (exact match at the consent page). */
  async function updateApp(clientId: string, redirectUris: string[]): Promise<OAuthAppView> {
    const uris = checkedRedirects(redirectUris);
    const updated = registeredClientId.test(clientId)
      ? await records.update<RegisteredClient>(OAUTH_COLLECTIONS.clients, clientId, client =>
          client.manual && !client.manual.revokedAt ? { ...client, redirectUris: uris } : client,
        )
      : null;
    if (!updated?.manual || updated.manual.revokedAt)
      throw new OAuthError("invalid_request", "Diese OAuth-App wurde nicht gefunden oder ist widerrufen.", 404);
    return appView(updated);
  }
  /** Revoking an app ends every connection approved for it at once. */
  async function revokeApp(clientId: string): Promise<OAuthAppView> {
    const at = now(),
      updated = registeredClientId.test(clientId)
        ? await records.update<RegisteredClient>(OAUTH_COLLECTIONS.clients, clientId, client =>
            client.manual && !client.manual.revokedAt
              ? { ...client, manual: { ...client.manual, revokedAt: at } }
              : client,
          )
        : null;
    if (!updated?.manual) throw new OAuthError("invalid_request", "Diese OAuth-App wurde nicht gefunden.", 404);
    for (const grant of await records.list<GrantRecord>(OAUTH_COLLECTIONS.grants))
      if (grant.clientId === clientId) {
        await access.revoke(grant.keyId);
        await records.remove(OAUTH_COLLECTIONS.grants, grant.keyId);
        await audit(grant.keyId, "oauth_revoke", "success", "APP_REVOKED");
      }
    return appView(updated);
  }
  async function listApps(): Promise<OAuthAppView[]> {
    const at = now(),
      [clients, grants, control] = await Promise.all([
        records.list<RegisteredClient>(OAUTH_COLLECTIONS.clients),
        records.list<GrantRecord>(OAUTH_COLLECTIONS.grants),
        access.control(),
      ]);
    const active = new Set(control.keys.filter(k => k.oauth && !k.revokedAt && !expired(k, at)).map(k => k.id));
    return clients
      .filter(client => client.manual)
      .map(client =>
        appView(client, grants.filter(grant => grant.clientId === client.clientId && active.has(grant.keyId)).length),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  /** Daily: expired codes, grants of ended connections, sealed retry responses past their minute, unused registrations. */
  async function cleanup() {
    const at = now(),
      control = await access.control(),
      live = new Set(control.keys.filter(k => k.oauth && !k.revokedAt && !expired(k, at)).map(k => k.id));
    const before = new Date(Date.parse(at) - 10 * 60_000).toISOString();
    await records.prune(OAUTH_COLLECTIONS.codes, before, "createdAt");
    const stale = (replay: GrantRecord["replay"]) =>
      Boolean(replay && Date.parse(at) - Date.parse(replay.at) > REFRESH_RETRY_MS);
    for (const grant of await records.list<GrantRecord>(OAUTH_COLLECTIONS.grants)) {
      if (!live.has(grant.keyId)) await records.remove(OAUTH_COLLECTIONS.grants, grant.keyId);
      else if (stale(grant.replay))
        await records.update<GrantRecord>(OAUTH_COLLECTIONS.grants, grant.keyId, current =>
          stale(current.replay) ? { ...current, replay: null } : current,
        );
    }
    await cleanupClients(at);
  }

  return {
    validateAuthorization,
    decide,
    token,
    revokeToken,
    accessToken,
    register,
    cleanup,
    resolveClient,
    createApp,
    updateApp,
    revokeApp,
    listApps,
    loopbackRedirect,
  };
}
export type AgentOAuth = ReturnType<typeof createAgentOAuth>;
