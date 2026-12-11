import { requireAdmin } from "@/lib/auth";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import { AppError, getDraftConfig, rateLimit } from "@/lib/db";
import { MCP_PRESENTATION_CAPABILITY } from "@/lib/agents/model";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
import { agentAccess, agentEndpoint } from "@/lib/server/agents/store";
import { revalidateAgentDiscovery } from "@/lib/server/agents/access-store";
import { AgentAccessError } from "@/lib/server/agents/access";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const route = handler(async (request: Request) => {
  if (request.method !== "GET") sameOrigin(request);
  await requireAdmin();
  if (request.method === "POST") {
    await rateLimit(ipKey(request, "agent-settings"), 20, 60);
    try {
      const result = await agentAccess.admin(await readJson(request, 12000), "admin");
      revalidateAgentDiscovery();
      return json({ ok: true, result });
    } catch (e) {
      if (e instanceof AgentAccessError) throw new AppError(e.message, e.status);
      throw e;
    }
  }
  return json({
    ok: true,
    result: await agentAccess.workspace(
      await agentEndpoint(),
      {
        configured: Boolean(
          process.env.CMS_AI_MODEL &&
          ((process.env.CMS_AI_PROVIDER === "openai" && process.env.OPENAI_API_KEY) ||
            (process.env.CMS_AI_PROVIDER === "anthropic" && process.env.ANTHROPIC_API_KEY)),
        ),
        provider: process.env.CMS_AI_PROVIDER || "openai",
        model: process.env.CMS_AI_MODEL || null,
      },
      presentationStudioEnabledIn(await getDraftConfig()) ? [MCP_PRESENTATION_CAPABILITY] : [],
    ),
  });
});
export { route as GET, route as POST };
