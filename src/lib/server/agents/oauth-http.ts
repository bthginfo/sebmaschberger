import type { McpScope } from "../../agents/model";
import { limitedBody, BodyLimitError } from "../../business/request-body";
import { OAuthError, authorizationServerMetadata, protectedResourceMetadata, type AgentOAuth } from "./oauth";

/**
 * HTTP side of the authorization server (route handlers stay one line). Every endpoint answers only on the canonical
 * host and only while agent access is on; otherwise 404, like /api/mcp. `discovery` is a cached read (bots probing
 * /.well-known do not wake the database).
 */
export type OAuthDiscovery = { enabled: boolean; origin: string; scopes: McpScope[]; name: string };
export type OAuthHttpDeps = {
  oauth: AgentOAuth;
  discovery: () => Promise<OAuthDiscovery>;
  limit: (key: "token" | "register" | "revoke") => Promise<void>;
};
const noStore = {
  "Cache-Control": "no-store",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const publicJson = { ...noStore, "Access-Control-Allow-Origin": "*" };
const notFound = () => Response.json({ error: "not_found" }, { status: 404, headers: noStore });

/** The discovery state when this request may be served, else null (agent access off or a host other than the site URL). */
export async function servedDiscovery(
  request: Request,
  discovery: OAuthHttpDeps["discovery"],
): Promise<OAuthDiscovery | null> {
  const state = await discovery();
  const host = (request.headers.get("host") || new URL(request.url).host).toLowerCase();
  return state.enabled && host === new URL(state.origin).host.toLowerCase() ? state : null;
}
function oauthError(error: unknown, basic = false) {
  if (error instanceof OAuthError)
    return Response.json(
      { error: error.error, error_description: error.message },
      {
        status: error.status,
        headers: {
          ...noStore,
          ...(error.status === 401 && basic ? { "WWW-Authenticate": 'Basic realm="CMS MCP"' } : {}),
        },
      },
    );
  if (error instanceof Error && "status" in error && (error as { status: number }).status === 429)
    return Response.json(
      { error: "invalid_request", error_description: "Too many requests; try again later" },
      { status: 429, headers: { ...noStore, "Retry-After": "60" } },
    );
  console.error("[mcp-oauth] " + (error instanceof Error ? error.name : "UnknownError"));
  return Response.json(
    { error: "server_error", error_description: "The request could not be processed" },
    { status: 500, headers: noStore },
  );
}
async function body(request: Request, max: number) {
  try {
    return new TextDecoder().decode(await limitedBody(request, max));
  } catch (error) {
    if (error instanceof BodyLimitError) throw new OAuthError("invalid_request", "The request is too large", 413);
    throw error;
  }
}
async function form(request: Request) {
  if (!/^application\/x-www-form-urlencoded\b/i.test(request.headers.get("content-type") ?? ""))
    throw new OAuthError("invalid_request", "Use application/x-www-form-urlencoded");
  return new URLSearchParams(await body(request, 16 * 1024));
}

export async function resourceMetadataHttp(request: Request, deps: Pick<OAuthHttpDeps, "discovery">) {
  const state = await servedDiscovery(request, deps.discovery);
  if (!state) return notFound();
  return Response.json(protectedResourceMetadata(state.origin, state.scopes, state.name), { headers: publicJson });
}
export async function serverMetadataHttp(request: Request, deps: Pick<OAuthHttpDeps, "discovery">) {
  const state = await servedDiscovery(request, deps.discovery);
  if (!state) return notFound();
  return Response.json(authorizationServerMetadata(state.origin, state.scopes), { headers: publicJson });
}
export async function tokenHttp(request: Request, deps: OAuthHttpDeps) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...noStore, Allow: "POST" } });
  try {
    const state = await servedDiscovery(request, deps.discovery);
    if (!state) return notFound();
    await deps.limit("token");
    return Response.json(
      await deps.oauth.token(await form(request), request.headers.get("authorization"), state.origin),
      { headers: noStore },
    );
  } catch (error) {
    return oauthError(error, /^Basic /i.test(request.headers.get("authorization") ?? ""));
  }
}
export async function registerHttp(request: Request, deps: OAuthHttpDeps) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...noStore, Allow: "POST" } });
  try {
    const state = await servedDiscovery(request, deps.discovery);
    if (!state) return notFound();
    if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? ""))
      throw new OAuthError("invalid_client_metadata", "Use application/json");
    await deps.limit("register");
    let input: unknown;
    try {
      input = JSON.parse(await body(request, 16 * 1024));
    } catch (error) {
      if (error instanceof OAuthError) throw error;
      throw new OAuthError("invalid_client_metadata", "The body is not valid JSON");
    }
    return Response.json(await deps.oauth.register(input), { status: 201, headers: noStore });
  } catch (error) {
    return oauthError(error);
  }
}
export async function revokeHttp(request: Request, deps: OAuthHttpDeps) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...noStore, Allow: "POST" } });
  try {
    const state = await servedDiscovery(request, deps.discovery);
    if (!state) return notFound();
    await deps.limit("revoke");
    await deps.oauth.revokeToken(await form(request), request.headers.get("authorization"));
    return new Response(null, { status: 200, headers: noStore });
  } catch (error) {
    return oauthError(error, /^Basic /i.test(request.headers.get("authorization") ?? ""));
  }
}
