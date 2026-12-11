import "server-only";
import { getDraftConfig, getRecord } from "@/lib/db";
import type { AiConnection } from "./model";

// What the two "Mit KI" dialogs (Präsentationen → Neue Präsentation → Mit KI, Studio → KI) show about an AI connected to
// the CMS (Claude, ChatGPT, Gemini … through the agent access in "KI & Agenten"):
// - `connected`: the access is switched on and at least one connection may write presentations (not revoked, not expired);
// - `manage`: this person may connect one (the owner; the agents area and its API are owner-only);
// - `site`: the website's name for the example sentences.

type StoredControl = { enabled?: unknown; keys?: unknown };
type StoredKey = { revokedAt?: unknown; expiresAt?: unknown; scopes?: unknown };

/** Reads the stored agent settings loosely: a newer or unreadable format counts as "not connected", never as an error. */
export function connectedIn(control: StoredControl | null | undefined, at = Date.now()) {
  if (!control || control.enabled !== true || !Array.isArray(control.keys)) return false;
  return (control.keys as StoredKey[]).some(
    key =>
      key &&
      !key.revokedAt &&
      !(typeof key.expiresAt === "string" && Date.parse(key.expiresAt) <= at) &&
      Array.isArray(key.scopes) &&
      key.scopes.includes("presentations:write"),
  );
}

export async function aiConnection(siteRole: string): Promise<AiConnection> {
  const [control, config] = await Promise.all([
    getRecord<StoredControl>("mcp-control", "main").catch(() => null),
    getDraftConfig(),
  ]);
  return { connected: connectedIn(control), manage: siteRole === "owner", site: config.name || "Website" };
}
