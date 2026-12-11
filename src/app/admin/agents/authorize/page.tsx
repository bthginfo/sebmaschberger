import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { adminMetadata } from "@/lib/admin-i18n/server";
import { getSession } from "@/lib/auth";
import { pickAuthorizationParams } from "@/lib/agents/oauth";
import { publishedContent } from "@/lib/content";
import { brandCandidates, cmsAccentVariables, deriveCmsAccent } from "@/lib/cms-accent";
import { agentConsentPage } from "@/lib/server/agents/consent";
import { AgentConsent, AgentConsentNotice } from "@/components/admin/agent-consent";

// OAuth authorization endpoint of the MCP agent access (docs/mcp-agent-access.md): consent of the CMS owner.
// Private like every /admin page (noindex, no-store, frame-ancestors 'none' and X-Frame-Options from next.config.ts).
export const dynamic = "force-dynamic";
export function generateMetadata() {
  return adminMetadata("/admin/agents/authorize");
}

export default async function AgentAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const request = await headers(),
    query = await searchParams;
  const page = await agentConsentPage(pickAuthorizationParams(query), {
    session: getSession,
    host: request.get("host"),
    fetchSite: request.get("sec-fetch-site"),
    hop: query.ws_hop === "1",
  });
  if (page.kind === "not-found") notFound();
  if (page.kind === "login" || page.kind === "redirect") redirect(page.url);
  const config = await publishedContent()
    .then(content => content.config)
    .catch(() => undefined);
  const accentStyle = cmsAccentVariables(
    deriveCmsAccent(config ? brandCandidates(config.theme, config.designVariant ?? 1) : []),
  );
  if (page.kind === "bounce")
    return (
      <>
        <meta httpEquiv="refresh" content={"0;url=" + page.url} />
        <AgentConsentNotice siteName={config?.name} accentStyle={accentStyle} continueUrl={page.url} />
      </>
    );
  if (page.kind === "error")
    return (
      <AgentConsentNotice
        siteName={config?.name}
        accentStyle={accentStyle}
        message={page.message}
        detail={page.detail}
        back={page.back}
      />
    );
  return <AgentConsent view={page.view} accentStyle={accentStyle} />;
}
