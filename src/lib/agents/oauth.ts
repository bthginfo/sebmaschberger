import type { McpOAuthLifetime, McpScope } from "./model";

/**
 * OAuth for the MCP agent access (claude.ai custom connectors and other OAuth-only MCP clients). The site is its own
 * authorization server: issuer = the canonical origin, resource = origin + MCP_RESOURCE_PATH. Server code lives in
 * src/lib/server/agents/oauth.ts; this file holds what the consent page and the login return share with the server.
 */
export const MCP_RESOURCE_PATH = "/api/mcp";
export const MCP_OAUTH_PATHS = {
  authorize: "/admin/agents/authorize",
  token: "/api/mcp/oauth/token",
  register: "/api/mcp/oauth/register",
  revoke: "/api/mcp/oauth/revoke",
  resourceMetadata: "/.well-known/oauth-protected-resource" + MCP_RESOURCE_PATH,
  serverMetadata: "/.well-known/oauth-authorization-server",
} as const;
/** What a console without discovery asks for (Copilot Studio, Gemini with manual client): the endpoints of this site. */
export function oauthEndpoints(origin: string) {
  return {
    issuer: origin,
    resource: origin + MCP_RESOURCE_PATH,
    authorization: origin + MCP_OAUTH_PATHS.authorize,
    token: origin + MCP_OAUTH_PATHS.token,
    revocation: origin + MCP_OAUTH_PATHS.revoke,
    registration: origin + MCP_OAUTH_PATHS.register,
    serverMetadata: origin + MCP_OAUTH_PATHS.serverMetadata,
    resourceMetadata: origin + MCP_OAUTH_PATHS.resourceMetadata,
  };
}
export type OAuthEndpoints = ReturnType<typeof oauthEndpoints>;
/** An OAuth app as „KI & Agenten“ lists it (no secret). */
export type OAuthAppSummary = {
  clientId: string;
  name: string;
  redirectUris: string[];
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  status: "active" | "revoked";
  connections: number;
};
/** Access tokens live one hour and are renewed with a rotating refresh token; the connection itself lives as long as the owner chose. */
export const ACCESS_TOKEN_SECONDS = 3600;
export const CODE_SECONDS = 60;
/** The parameters of an authorization request the consent page carries (anything else is ignored). */
export const AUTHORIZATION_PARAMS = [
  "response_type",
  "client_id",
  "redirect_uri",
  "code_challenge",
  "code_challenge_method",
  "scope",
  "state",
  "resource",
] as const;
export type AuthorizationParams = Partial<Record<(typeof AUTHORIZATION_PARAMS)[number], string>>;

/** First value of each known parameter, each at most 4096 characters; a repeated parameter is kept as a list so validation rejects it. */
export function pickAuthorizationParams(
  source: URLSearchParams | Record<string, string | string[] | undefined>,
): AuthorizationParams & { repeated?: string[] } {
  const result: AuthorizationParams & { repeated?: string[] } = {},
    repeated: string[] = [];
  for (const name of AUTHORIZATION_PARAMS) {
    const values =
      source instanceof URLSearchParams ? source.getAll(name) : ([] as string[]).concat(source[name] ?? []);
    if (!values.length) continue;
    if (values.length > 1) repeated.push(name);
    result[name] = String(values[0]).slice(0, 4096);
  }
  if (repeated.length) result.repeated = repeated;
  return result;
}
export function authorizationQuery(params: AuthorizationParams): string {
  const query = new URLSearchParams();
  for (const name of AUTHORIZATION_PARAMS) {
    const value = params[name];
    if (value !== undefined) query.set(name, value);
  }
  return query.toString();
}
/** The login returns only to the consent page of this site (no open redirect). */
export function consentReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 9000 || /[\\\s]/.test(value)) return null;
  try {
    const url = new URL(value, "https://cms.invalid");
    return url.origin === "https://cms.invalid" &&
      url.pathname === MCP_OAUTH_PATHS.authorize &&
      value.startsWith(MCP_OAUTH_PATHS.authorize)
      ? url.pathname + url.search
      : null;
  } catch {
    return null;
  }
}

/** A name that claims a known AI vendor while the verified host does not belong to it (see client-metadata.ts). */
export type VendorClaim = { vendor: string; hosts: string[] };
/** What the consent page shows; built on the server after the request and the client were validated. */
export type AgentConsentView = {
  params: AuthorizationParams;
  proof: string;
  siteName: string;
  /** `host`: the verified address that leads the page (metadata document host, else the redirect host); `name` is self-declared unless `kind` is manual. */
  client: {
    name: string;
    metadataHost: string | null;
    kind: "metadata" | "dynamic" | "manual";
    host: string;
    claim: VendorClaim | null;
  };
  redirect: { uri: string; host: string; loopback: boolean };
  /** Only `cms:read` starts checked; `requested` marks what the client asked for. */
  scopes: { scope: McpScope; checked: boolean; locked: boolean; requested: boolean }[];
  lifetime: McpOAuthLifetime;
  label: string;
  /** Self-registered and metadata-document clients need the extra „Ich kenne diese Anwendung“ confirmation. */
  confirm: boolean;
  canApprove: boolean;
};
