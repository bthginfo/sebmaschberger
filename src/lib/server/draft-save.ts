import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { AppError, getState, saveDraft } from "@/lib/db";
import {
  draftConflictMessage,
  mergeDraft,
  type DraftConflict,
  type DraftPart,
  type DraftSignatures,
} from "@/lib/draft-merge";
import { editorialDraft } from "@/lib/team/editor-draft";
import type { CmsState, WebsiteContent } from "@/lib/types";
import { websiteSchema } from "@/lib/validation";

const fingerprint = z.string().regex(/^[0-9a-f]{64}$/);
const key = z.string().min(1).max(200);
const listed = (max: number) => z.array(z.tuple([key, fingerprint])).max(max);
/** Fingerprints of the draft an editor started from, part by part (see src/lib/draft-merge.ts). */
export const draftBaseSchema: z.ZodType<DraftSignatures> = z
  .object({
    v: z.literal(1),
    config: z.record(key, fingerprint),
    modules: z.record(key, fingerprint),
    pages: listed(200),
    posts: listed(400),
    templates: z.record(key, fingerprint),
  })
  .strict()
  .refine(base => [base.config, base.modules, base.templates].every(record => Object.keys(record).length <= 100));

export const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** The same part was changed here and in the stored draft; nothing was written. */
export class DraftConflictError extends AppError {
  constructor(
    public conflicts: DraftConflict[],
    public revision: number,
  ) {
    super(draftConflictMessage(conflicts), 409);
  }
}

const ATTEMPTS = 4;

/**
 * Saves a draft that may have started from an older stored state: parts the editor did not touch keep what others
 * saved meanwhile, parts only the editor touched are taken from `incoming`, a part both changed is a conflict.
 *
 * Stateless and atomic: every attempt reads the stored draft, merges onto it, validates the result and writes it with
 * a compare-and-swap on the revision it read. A save that slips in between starts the next attempt. A document that
 * fails validation is never written.
 *
 * `incoming` is the content as the client sent it (already validated as a whole): its untouched parts must hash like
 * the client's base, which a schema that drops unknown keys would break.
 */
export async function saveMergedDraft(
  input: { incoming: WebsiteContent; base: DraftSignatures; editor?: boolean },
  store: {
    getState: () => Promise<CmsState>;
    saveDraft: (content: WebsiteContent, revision: number) => Promise<CmsState>;
  } = {
    getState,
    saveDraft,
  },
): Promise<{ state: CmsState; adopted: DraftPart[] }> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const current = await store.getState();
    const merged = mergeDraft({ base: input.base, ours: input.incoming, theirs: current.draft, sign: sha256 });
    if (!merged.content) throw new DraftConflictError(merged.conflicts, current.revision);
    const checked = websiteSchema.safeParse(merged.content);
    if (!checked.success) {
      const detail = checked.error.issues[0]?.message;
      throw new DraftConflictError(
        [{ part: "document", kind: "document", reason: "invalid", detail }],
        current.revision,
      );
    }
    // The role's limits apply to the merged result: what an editor may not change must equal the stored state.
    const draft = input.editor ? editorialDraft(websiteSchema.parse(current.draft), checked.data) : checked.data;
    try {
      return { state: await store.saveDraft(draft, current.revision), adopted: merged.adopted };
    } catch (error) {
      if (!(error instanceof AppError) || error.status !== 409) throw error;
    }
  }
  throw new AppError(
    "Der Entwurf wird gerade an mehreren Stellen gespeichert. Bitte speichern Sie in einem Moment erneut.",
    503,
  );
}
