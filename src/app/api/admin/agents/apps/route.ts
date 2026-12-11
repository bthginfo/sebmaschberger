import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { AppError, getDraftConfig, getSettings, rateLimit } from "@/lib/db";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import { offeredMcpScopes } from "@/lib/agents/model";
import { oauthEndpoints } from "@/lib/agents/oauth";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
import { agentOAuth } from "@/lib/server/agents/access-store";
import { OAuthError } from "@/lib/server/agents/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** OAuth apps of the owner („KI & Agenten“): for consoles that need a client ID and secret instead of discovery. */
const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("create"),
      operationId: z.uuid(),
      name: z.string().max(400),
      redirectUris: z.array(z.string().max(2000)).max(10),
    })
    .strict(),
  z
    .object({
      action: z.literal("update"),
      clientId: z.string().max(80),
      redirectUris: z.array(z.string().max(2000)).max(10),
    })
    .strict(),
  z.object({ action: z.literal("revoke"), clientId: z.string().max(80) }).strict(),
]);
const route = handler(async (request: Request) => {
  if (request.method !== "GET") sameOrigin(request);
  await requireAdmin();
  if (request.method === "POST") {
    await rateLimit(ipKey(request, "agent-apps"), 20, 60);
    const body = actionSchema.parse(await readJson(request, 24000));
    try {
      if (body.action === "create")
        return json({
          ok: true,
          result: await agentOAuth.createApp(
            { operationId: body.operationId, name: body.name, redirectUris: body.redirectUris },
            "admin",
          ),
        });
      if (body.action === "update")
        return json({ ok: true, result: { app: await agentOAuth.updateApp(body.clientId, body.redirectUris) } });
      return json({ ok: true, result: { app: await agentOAuth.revokeApp(body.clientId) } });
    } catch (error) {
      if (error instanceof OAuthError)
        throw new AppError(error.message, [404, 409].includes(error.status) ? error.status : 400);
      throw error;
    }
  }
  const [settings, config, apps] = await Promise.all([getSettings(), getDraftConfig(), agentOAuth.listApps()]);
  return json({
    ok: true,
    result: {
      apps,
      endpoints: oauthEndpoints(new URL(settings.siteUrl).origin),
      scopes: offeredMcpScopes(presentationStudioEnabledIn(config)),
    },
  });
});
export { route as GET, route as POST };
