import "server-only";
import type { AdminSession } from "@/lib/auth";
import { getDraftConfig } from "@/lib/db";
import { offeredMcpScopes } from "@/lib/agents/model";
import {
  authorizationQuery,
  MCP_OAUTH_PATHS,
  type AgentConsentView,
  type AuthorizationParams,
} from "@/lib/agents/oauth";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
import { agentDiscovery, agentOAuth } from "./access-store";
import { loopbackRedirect } from "./client-metadata";
import { consentClient, consentProof, consentScopes } from "./oauth";

export type AgentConsentPage =
  | { kind: "not-found" }
  | { kind: "bounce"; url: string }
  | { kind: "login"; url: string }
  | { kind: "redirect"; url: string }
  | { kind: "error"; message: string; detail?: string; back?: { url: string; host: string } }
  | { kind: "consent"; view: AgentConsentView };

/**
 * The authorization endpoint (consent page). Order: agent access on and canonical host (from the cached discovery, so
 * probes never wake the database), then the CMS session (read only then), then the client (a Client ID Metadata
 * Document is fetched only for a signed-in user), then the consent.
 * The session cookie is SameSite=Strict, so the browser leaves it out when claude.ai opens this page; a single
 * same-origin hop (meta refresh) brings it along without a second sign-in. Only without a session does the login follow.
 * Because the hop also works in a window another site opened, the page itself guards the approval (agent-consent.tsx):
 * only „Seiten lesen“ starts checked, the button arms after a second of visible, focused use with a real interaction,
 * and self-registered or metadata-document clients need an extra confirmation. Errors of such clients never redirect.
 */
export async function agentConsentPage(
  params: AuthorizationParams & { repeated?: string[] },
  request: {
    session: () => Promise<AdminSession | null>;
    host: string | null;
    fetchSite: string | null;
    hop?: boolean;
  },
): Promise<AgentConsentPage> {
  // On/off and origin from the cached discovery (switching access revalidates it): probes never wake the database.
  const discovery = await agentDiscovery(),
    origin = discovery.origin;
  if (!discovery.enabled || (request.host && request.host.toLowerCase() !== new URL(origin).host.toLowerCase()))
    return { kind: "not-found" };
  const session = await request.session();
  const { repeated: _repeated, ...known } = params;
  void _repeated;
  const here = MCP_OAUTH_PATHS.authorize + "?" + authorizationQuery(known);
  if (!session) {
    // One hop at most (ws_hop marks it), so a browser without the expected Sec-Fetch-Site cannot loop.
    if (!request.hop && request.fetchSite && request.fetchSite !== "same-origin")
      return { kind: "bounce", url: here + "&ws_hop=1" };
    return { kind: "login", url: "/admin/login?next=" + encodeURIComponent(here) };
  }
  const check = await agentOAuth.validateAuthorization(params, origin);
  if (!check.ok)
    return check.redirect !== null
      ? { kind: "redirect", url: check.redirect }
      : { kind: "error", message: check.message, detail: check.detail, back: check.back };
  const config = await getDraftConfig(),
    offered = offeredMcpScopes(presentationStudioEnabledIn(config));
  const redirect = new URL(check.request.redirectUri),
    client = check.client,
    shown = consentClient(client, check.request.redirectUri);
  return {
    kind: "consent",
    view: {
      params: known,
      proof: consentProof(session.id, known),
      siteName: config.name || "Website",
      client: {
        name: client.name,
        metadataHost: client.metadataHost,
        kind: client.kind,
        host: shown.host,
        claim: shown.claim,
      },
      redirect: {
        uri: check.request.redirectUri,
        host: redirect.host,
        loopback: loopbackRedirect(check.request.redirectUri),
      },
      // Requested rights are marked, not pre-checked: one click grants read access at most.
      scopes: consentScopes(offered, check.request.scopes),
      lifetime: "30",
      label: shown.label,
      confirm: shown.confirm,
      canApprove: session.role === "owner",
    },
  };
}
