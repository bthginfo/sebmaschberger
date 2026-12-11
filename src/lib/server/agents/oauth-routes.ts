import "server-only";
import { rateLimit } from "@/lib/db";
import { ipKey } from "@/lib/http";
import { agentDiscovery, agentOAuth } from "./access-store";
import {
  registerHttp,
  resourceMetadataHttp,
  revokeHttp,
  serverMetadataHttp,
  tokenHttp,
  type OAuthHttpDeps,
} from "./oauth-http";

/** Route handlers of the OAuth endpoints (src/app/.well-known/… and src/app/api/mcp/oauth/…). */
const limits = { token: [60, 60], register: [10, 3600], revoke: [30, 60] } as const;
const deps = (request: Request): OAuthHttpDeps => ({
  oauth: agentOAuth,
  discovery: agentDiscovery,
  limit: key => rateLimit(ipKey(request, "mcp-oauth-" + key), limits[key][0], limits[key][1]),
});
export const oauthRoutes = {
  resourceMetadata: (request: Request) => resourceMetadataHttp(request, { discovery: agentDiscovery }),
  serverMetadata: (request: Request) => serverMetadataHttp(request, { discovery: agentDiscovery }),
  token: (request: Request) => tokenHttp(request, deps(request)),
  register: (request: Request) => registerHttp(request, deps(request)),
  revoke: (request: Request) => revokeHttp(request, deps(request)),
};
