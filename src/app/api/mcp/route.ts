import { AppError, rateLimit } from "@/lib/db";
import { ipKey } from "@/lib/http";
import { agentAccess, agentToolsNow } from "@/lib/server/agents/store";
import { agentChallenge, agentDiscovery } from "@/lib/server/agents/access-store";
import { AgentAccessError } from "@/lib/server/agents/access";
import { agentHttp } from "@/lib/server/agents/transport";
// MCP endpoint of the agent access (docs/mcp-agent-access.md): 404 while it is off, 401 with the OAuth challenge without
// a valid key or token. Rate limits: 120 requests a minute per network; per key or connection 60 requests and 60 tool
// calls a minute (a JSON-RPC batch counts each call) and 2000 tool calls a day.
// On/off and the canonical origin come from the cached discovery, so probes of this address never wake the database.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const limited = async (run: () => Promise<void>) => {
  try {
    await run();
  } catch (error) {
    if (error instanceof AppError && error.status === 429)
      throw new AgentAccessError("Zu viele Anfragen. Bitte in einer Minute erneut versuchen.", 429, "AGENT_RATE_LIMIT");
    throw error;
  }
};
const route = async (request: Request) => {
  const discovery = await agentDiscovery().catch(() => null);
  if (!discovery)
    return Response.json(
      { error: "Der Agentenzugang ist gerade nicht erreichbar. Bitte gleich erneut versuchen." },
      { status: 503, headers },
    );
  if (!discovery.enabled)
    return Response.json({ error: "Der MCP-Zugang ist ausgeschaltet." }, { status: 404, headers });
  return agentHttp(request, {
    access: agentAccess,
    adapter: agentToolsNow,
    origin: async () => discovery.origin,
    limit: key =>
      limited(() =>
        rateLimit(key === "request" ? ipKey(request, "mcp") : "mcp:" + key, key === "request" ? 120 : 60, 60),
      ),
    limitCall: grant =>
      limited(async () => {
        await rateLimit("mcp-call:" + grant.keyId, 60, 60);
        await rateLimit("mcp-day:" + grant.keyId, 2000, 86400);
      }),
    safeError: e =>
      e instanceof Error && "status" in e
        ? e.message
        : "Die Aufgabe konnte nicht ausgeführt werden. Bitte den aktuellen CMS-Stand prüfen.",
    challenge: agentChallenge,
  });
};
export { route as POST, route as GET, route as DELETE };
