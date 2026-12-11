/**
 * Browser-local recovery copy of unsaved CMS changes.
 *
 * The copy is written only while changes are unsaved and removed after saving. On the next visit it is offered for
 * restoring. It carries the fingerprints of the stored draft the changes started from (src/lib/draft-merge.ts), so
 * restoring works like saving: when the draft was saved elsewhere in the meantime, both sides are merged part by
 * part and only parts changed on both sides ask for a choice. A copy without fingerprints (written by an older
 * version, or when they did not fit into the browser's storage) cannot be merged; after a save elsewhere it is offered
 * as a download only, because restoring it could silently replace newer work.
 */
import { reconcileDraft, type DraftSignatures } from "./draft-merge";
import type { WebsiteContent } from "./types";

export const DRAFT_RECOVERY_KEY = "ws-admin-unsaved-draft-v1";
export const DRAFT_RECOVERY_MAX_AGE = 14 * 24 * 60 * 60 * 1000;

export interface DraftRecovery<T = unknown> {
  format: "ws-draft-recovery-v1";
  revision: number;
  savedAt: string;
  content: T;
  /** The base of the next save at the time of the copy: the stored draft the changes started from, part by part. */
  base?: DraftSignatures;
}

/**
 * `restore`: the stored draft is the one the changes started from. `merge`: it was saved elsewhere since, and the
 * copy can be merged into it. `outdated`: it was saved elsewhere since, and the copy cannot be merged.
 */
export type RecoveryDecision = "none" | "restore" | "merge" | "outdated";

export function recoveryRecord<T>(
  content: T,
  revision: number,
  now = new Date(),
  base?: DraftSignatures | null,
): DraftRecovery<T> {
  return { format: "ws-draft-recovery-v1", revision, savedAt: now.toISOString(), content, ...(base ? { base } : {}) };
}

function looksLikeSignatures(value: unknown): value is DraftSignatures {
  if (!value || typeof value !== "object") return false;
  const base = value as Partial<Record<keyof DraftSignatures, unknown>>;
  const record = (entry: unknown) =>
    Boolean(entry) &&
    typeof entry === "object" &&
    !Array.isArray(entry) &&
    Object.values(entry as object).every(signature => typeof signature === "string");
  const list = (entry: unknown) =>
    Array.isArray(entry) &&
    entry.every(
      item => Array.isArray(item) && item.length === 2 && typeof item[0] === "string" && typeof item[1] === "string",
    );
  return (
    base.v === 1 &&
    record(base.config) &&
    record(base.modules) &&
    record(base.templates) &&
    list(base.pages) &&
    list(base.posts)
  );
}

function looksLikeContent(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const content = value as { config?: unknown; pages?: unknown };
  return Boolean(content.config && typeof content.config === "object" && Array.isArray(content.pages));
}

export function parseRecovery(raw: string | null | undefined): DraftRecovery | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<DraftRecovery>;
    if (
      value?.format !== "ws-draft-recovery-v1" ||
      !Number.isInteger(value.revision) ||
      typeof value.savedAt !== "string" ||
      Number.isNaN(Date.parse(value.savedAt)) ||
      !looksLikeContent(value.content)
    )
      return null;
    // Unusable fingerprints do not make the copy worthless: it is then treated like one without them.
    if (!looksLikeSignatures(value.base)) delete value.base;
    return value as DraftRecovery;
  } catch {
    return null;
  }
}

export function recoveryDecision(
  record: DraftRecovery | null,
  serverRevision: number,
  serverDraft: unknown,
  now = Date.now(),
): RecoveryDecision {
  if (!record) return "none";
  if (now - Date.parse(record.savedAt) > DRAFT_RECOVERY_MAX_AGE) return "none";
  if (JSON.stringify(record.content) === JSON.stringify(serverDraft)) return "none";
  if (record.revision === serverRevision) return "restore";
  return record.base ? "merge" : "outdated";
}

/**
 * The content the editor holds after restoring a copy onto the stored draft: the copy's changes, the changes saved
 * elsewhere since, the parts both sides changed (`conflicts`, the copy's version stays until the person chooses) and
 * the base of the next save. Without fingerprints the copy replaces the content as it is; that is only offered while
 * the stored draft is unchanged.
 */
export function restoreRecovery(record: DraftRecovery<WebsiteContent>, serverDraft: WebsiteContent) {
  if (!record.base) return { content: record.content, conflicts: [], base: undefined };
  const { content, conflicts, base } = reconcileDraft({
    base: record.base,
    ours: record.content,
    theirs: serverDraft,
  });
  return { content, conflicts, base };
}
