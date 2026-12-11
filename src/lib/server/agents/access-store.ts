import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import {
  databaseCacheNamespace,
  deleteRecord,
  getPublishedConfig,
  getRecord,
  getSettings,
  listRecords,
  moduleLastUsage,
  mutateRecord,
  pruneModuleRecords,
  setRecord,
  updateExistingRecord,
} from "@/lib/db";
import { defaultMcpControl, offeredMcpScopes, type McpControl } from "@/lib/agents/model";
import { MCP_OAUTH_PATHS } from "@/lib/agents/oauth";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
import { createAgentAccess, type AgentAudit } from "./access";
import { fetchClientMetadataDocument } from "./client-metadata";
import { createAgentOAuth } from "./oauth";
import type { OAuthDiscovery } from "./oauth-http";

/**
 * Persistence of the agent access: keys and OAuth connections in `mcp-control`, the audit in `mcp-audit`, OAuth
 * registrations, codes and token hashes in `mcp-oauth-*` (ws_records). Kept free of the tool modules, so the OAuth
 * endpoints stay small.
 */
const audit = (entry: AgentAudit) => setRecord("mcp-audit", entry.id, entry);
export const agentAccess = createAgentAccess({
  readControl: () => getRecord<McpControl>("mcp-control", "main"),
  mutateControl: update => mutateRecord("mcp-control", "main", defaultMcpControl(), p => update(p)),
  audit,
  lastUsage: () => moduleLastUsage("mcp-audit"),
  oauthAccess: (keyId, token, at) => agentOAuth.accessToken(keyId, token, at),
});
export const agentOAuth = createAgentOAuth({
  access: agentAccess,
  audit,
  clientMetadata: clientId => fetchClientMetadataDocument(clientId),
  records: {
    get: getRecord,
    set: setRecord,
    update: updateExistingRecord,
    remove: deleteRecord,
    list: listRecords,
    prune: pruneModuleRecords,
  },
});

const discoveryTag = "ws-mcp-discovery";
/**
 * Agent access on/off, canonical origin, offered scopes and site name for the public metadata and the 401 challenge.
 * Public, so it reads the published configuration only (never a draft name or an unpublished module); cached until agent
 * settings, site settings or a publication change it (ws-published, revalidatePublishedSite), at most an hour.
 */
export const agentDiscovery = unstable_cache(
  async (): Promise<OAuthDiscovery> => {
    const [control, settings, config] = await Promise.all([
      getRecord<McpControl>("mcp-control", "main"),
      getSettings(),
      getPublishedConfig(),
    ]);
    return {
      enabled: control?.enabled === true,
      origin: new URL(settings.siteUrl).origin,
      scopes: offeredMcpScopes(presentationStudioEnabledIn(config)),
      name: config.name || "Website",
    };
  },
  ["ws-mcp-discovery-v2", databaseCacheNamespace],
  { tags: [discoveryTag, "ws-settings", "ws-published"], revalidate: 3600 },
);
export function revalidateAgentDiscovery() {
  revalidateTag(discoveryTag, { expire: 0 });
}

/** The challenge of a 401 from /api/mcp: where OAuth clients find the metadata, and the scopes to ask for by default. */
export async function agentChallenge() {
  const state = await agentDiscovery();
  if (!state.enabled) return null;
  const scope = state.scopes.filter(
    scope => scope === "cms:read" || scope === "cms:draft" || scope.startsWith("presentations:"),
  );
  return { resourceMetadata: state.origin + MCP_OAUTH_PATHS.resourceMetadata, scope: scope.join(" ") };
}
export const cleanupAgentOAuth = () => agentOAuth.cleanup();
