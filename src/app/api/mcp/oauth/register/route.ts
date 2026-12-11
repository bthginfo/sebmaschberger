import { oauthRoutes } from "@/lib/server/agents/oauth-routes";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;
export const POST = oauthRoutes.register;
