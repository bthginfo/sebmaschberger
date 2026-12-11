import { oauthRoutes } from "@/lib/server/agents/oauth-routes";
// RFC 9728 protected resource metadata of /api/mcp (path form first, root form as fallback); 404 while agent access is off.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = oauthRoutes.resourceMetadata;
