import { adminMetadata } from "@/lib/admin-i18n/server";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminLogin } from "@/components/admin/admin-login";
import { publishedContent } from "@/lib/content";
import { staffLogin } from "@/lib/team/model";
import { brandCandidates, cmsAccentVariables, deriveCmsAccent } from "@/lib/cms-accent";
import { consentReturnPath } from "@/lib/agents/oauth";
import { databaseReadOnly } from "@/lib/db";

export function generateMetadata() {
  return adminMetadata("/admin/login");
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ konto?: string | string[]; next?: string | string[] }>;
}) {
  const query = await searchParams;
  // Only the consent page of an agent connection may be the way back (docs/mcp-agent-access.md); no open redirect.
  const returnTo = consentReturnPath(Array.isArray(query.next) ? query.next[0] : query.next) ?? undefined;
  if (await getSession()) redirect(returnTo ?? "/admin");
  const config = await publishedContent()
    .then(content => content.config)
    .catch(() => undefined);
  const siteName = config?.name;
  const accentStyle = cmsAccentVariables(
    deriveCmsAccent(config ? brandCandidates(config.theme, config.designVariant ?? 1) : []),
  );
  const login = staffLogin.safeParse(query.konto);
  return (
    <AdminLogin
      siteName={siteName}
      accentStyle={accentStyle}
      teamLogin={login.success ? login.data : undefined}
      returnTo={returnTo}
      unavailable={databaseReadOnly()}
    />
  );
}
