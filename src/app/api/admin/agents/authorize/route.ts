import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { AppError, getDraftConfig, getSettings, rateLimit } from "@/lib/db";
import { handler, ipKey, json, readJson, sameOrigin } from "@/lib/http";
import { offeredMcpScopes } from "@/lib/agents/model";
import { pickAuthorizationParams } from "@/lib/agents/oauth";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
import { workspaceRoles } from "@/lib/team/permissions";
import { agentOAuth } from "@/lib/server/agents/access-store";
import { OAuthError, validConsentProof } from "@/lib/server/agents/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Decision of the consent page: same origin, CMS session, the page's proof for exactly these parameters; approving needs the owner. */
const decisionSchema = z
  .object({
    params: z.record(z.string(), z.string().max(4096)),
    proof: z.string().max(200),
    decision: z.enum(["approve", "deny"]),
    scopes: z.array(z.string().max(40)).max(10).optional(),
    lifetime: z.string().max(10).optional(),
    label: z.string().max(200).optional(),
    confirmed: z.boolean().optional(),
  })
  .strict();
export const POST = handler(async (request: Request) => {
  sameOrigin(request);
  const session = await requireAdmin(workspaceRoles);
  await rateLimit(ipKey(request, "agent-consent"), 20, 60);
  const body = decisionSchema.parse(await readJson(request, 24000)),
    params = pickAuthorizationParams(body.params);
  if (!validConsentProof(session.id, params, body.proof))
    throw new AppError("Diese Freigabeseite ist abgelaufen. Bitte die Verbindung im Client erneut starten.", 409);
  if (body.decision === "approve" && session.role !== "owner")
    throw new AppError("Nur der Inhaber kann Agenten verbinden.", 403);
  const [settings, config] = await Promise.all([getSettings(), getDraftConfig()]);
  try {
    const result = await agentOAuth.decide(
      params,
      {
        approve: body.decision === "approve",
        scopes: body.scopes,
        lifetime: body.lifetime,
        label: body.label,
        confirmed: body.confirmed,
        owner: "admin",
      },
      { origin: new URL(settings.siteUrl).origin, offered: offeredMcpScopes(presentationStudioEnabledIn(config)) },
    );
    return json({ ok: true, redirect: result.redirect });
  } catch (error) {
    if (error instanceof OAuthError)
      throw new AppError(error.message, [404, 409].includes(error.status) ? error.status : 400);
    throw error;
  }
});
