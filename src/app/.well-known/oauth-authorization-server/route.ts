import { oauthRoutes } from "@/lib/server/agents/oauth-routes";
// RFC 8414 authorization server metadata of the CMS (issuer = site URL); 404 while agent access is off.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = oauthRoutes.serverMetadata;
