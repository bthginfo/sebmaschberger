import { z } from "zod";

// Presentation Studio (CMS module): records, limits and the shapes the API, the studio host and the MCP tools share.
// Pure (no server-only imports), so the admin bundle, the API routes and the tests use the same definitions.

/** Deck script of one presentation (the text the studio, the AI guide and the MCP tools exchange). */
export const MAX_SCRIPT_BYTES = 600_000;
export const MAX_SLIDES = 150;
/** One embedded image or video. Uploaded one by one, so every request stays below the 4.5 MB body limit of Vercel. */
export const MAX_ASSET_BYTES = 3 * 1024 * 1024;
/**
 * Every file a presentation stored (current state, versions, merge bases, uploads not saved yet) counts towards its quota,
 * also after it is no longer used, until the cleanup releases it. With a private Blob store (or locally):
 */
export const MAX_PRESENTATION_ASSET_BYTES = 60 * 1024 * 1024;
/** Without a private Blob store the files live in the database (Neon Free has 0.5 GB): much less per presentation … */
export const MAX_RECORD_ASSET_BYTES = 25 * 1024 * 1024;
/** … and for all presentations of the website together. */
export const MAX_RECORD_ASSET_TOTAL_BYTES = 100 * 1024 * 1024;
/** Names (images and videos) in one state of a presentation. */
export const MAX_ASSETS = 200;
/** Different files one presentation keeps at a time (see the quota above). */
export const MAX_STORED_FILES = 1000;
/** An upload stays this long without a save that uses it: someone else's save in between must not drop it. */
export const PENDING_ASSET_MS = 30 * 60_000;
/** Assets up to this total (raw bytes) are part of the studio document; the rest follows through the host after the first slide. */
export const INLINE_ASSET_BYTES = 1_500_000;
/** Responses stay below the 4.5 MB limit of Vercel Functions (data: URLs counted as sent, the kit included). */
export const RESPONSE_BUDGET_BYTES = 4_300_000;
/** Length of a file as data: URL (base64), as it is sent to the browser. */
export const dataUrlLength = (type: string, size: number) => `data:${type};base64,`.length + Math.ceil(size / 3) * 4;
export const MAX_THUMBNAIL_BYTES = 60_000;
export const MAX_VERSIONS = 50;
export const MERGE_BASES = 40;
export const MAX_COMMENTS = 500;
export const MAX_LINKS = 30;
/** Presence without a new event for this long counts as gone (there is no heartbeat, see docs/presentation-studio.md). */
export const PRESENCE_TTL_MS = 10 * 60_000;
/** A new automatic version after this pause or when someone else saves. */
export const AUTO_VERSION_MS = 15 * 60_000;

export const presentationIdSchema = z.uuid();
export const titleSchema = z
  .string()
  .trim()
  .min(1)
  .max(140)
  .transform(value => value.replace(/\s+/g, " "));
export const assetNameSchema = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const slideIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const scriptSchema = z
  .string()
  .max(MAX_SCRIPT_BYTES)
  .refine(value => new TextEncoder().encode(value).length <= MAX_SCRIPT_BYTES, "Die Präsentation ist zu groß.");
export const dataUrlSchema = z
  .string()
  .max(Math.ceil((MAX_ASSET_BYTES * 4) / 3) + 120)
  .regex(
    /^data:(image\/(?:png|jpeg|gif|webp|avif|svg\+xml)|video\/(?:mp4|webm|ogg|quicktime))(?:;charset=utf-8)?(?:;base64)?,/i,
    "Nur eingebettete Bilder oder Videos verwenden.",
  );

export type PresentationRole = "owner" | "edit" | "view";
export const PRESENTATION_ROLES: readonly PresentationRole[] = ["owner", "edit", "view"];
export const roleRank: Record<PresentationRole, number> = { view: 1, edit: 2, owner: 3 };
export const atLeast = (role: PresentationRole | null | undefined, wanted: PresentationRole) =>
  Boolean(role) && roleRank[role!] >= roleRank[wanted];

export type Person = { id: string; name: string };
/** `uploadedAt`: set on upload; an unsaved upload is kept PENDING_ASSET_MS even when no saved script uses it yet. */
export type AssetRef = { hash: string; type: string; size: number; uploadedAt?: string };

/** Website design the presentation follows ("live"), or a stored copy of it ("pinned"). */
export type PinnedBrand = {
  mode: "pinned";
  at: string;
  by: string;
  config: PinnedBrandConfig;
  /** Logo variants as data URLs at the time of pinning (the media library file may change). */
  logo?: { light?: string; dark?: string };
};
export type PresentationBrand = { mode: "live" } | PinnedBrand;
export type PinnedBrandConfig = {
  name: string;
  legalName?: string;
  city?: string;
  tagline?: string;
  email?: string;
  defaultWebsiteLanguage?: "de" | "en";
  designVariant?: number;
  theme: Record<string, unknown>;
};

export type ShareLink = {
  id: string;
  role: "view" | "edit";
  name: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  createdBy: string;
};
export type StoredShareLink = ShareLink & { hash: string };

export type PresentationAccess = { restricted: boolean; members: Record<string, PresentationRole> };

export type PresentationRecord = {
  id: string;
  title: string;
  script: string;
  assets: Record<string, AssetRef>;
  revision: number;
  slides: number;
  lang: string;
  createdAt: string;
  updatedAt: string;
  createdBy: Person;
  updatedBy: Person;
  archivedAt?: string | null;
  brand: PresentationBrand;
  access: PresentationAccess;
  links: StoredShareLink[];
  /** Only in records of early 1.56 builds: the preview picture now has its own record (see store.ts). */
  thumbnail?: string;
  thumbnailRevision?: number;
  lastVersion?: { at: string; by: string };
  source?: "blank" | "start" | "script" | "pptx" | "ai" | "agent" | "duplicate";
};

/**
 * What the two "Mit KI" dialogs show about an AI connected to the CMS (src/lib/presentations/connection.ts): whether one
 * may write presentations, whether this person may connect one, and the website's name for the example sentences.
 */
export type AiConnection = { connected: boolean; manage: boolean; site: string };

export type PresentationSummary = Pick<
  PresentationRecord,
  "id" | "title" | "revision" | "slides" | "lang" | "createdAt" | "updatedAt" | "createdBy" | "updatedBy" | "archivedAt"
> & {
  /** Address of the preview picture (loaded on its own, so the overview stays small), if there is one. */
  thumbnail?: string;
  role: PresentationRole;
  brand: "live" | "pinned";
  restricted: boolean;
  comments: number;
  mentions: number;
  links: number;
};

export type PresentationView = PresentationSummary & {
  script: string;
  assets: Record<string, AssetRef>;
  access: PresentationAccess;
  pinnedAt?: string;
};

export type VersionKind = "auto" | "manual" | "restore" | "overwrite" | "agent" | "created" | "import" | "merge";
export type PresentationVersion = {
  id: string;
  presentationId: string;
  revision: number;
  title: string;
  script: string;
  assets: Record<string, AssetRef>;
  label: string;
  kind: VersionKind;
  at: string;
  by: Person;
  slides: number;
};
export type VersionSummary = Omit<PresentationVersion, "script" | "assets">;

export type PresenceEntry = {
  tab: string;
  person: string;
  name: string;
  slide: string;
  index: number;
  editing: boolean;
  at: string;
  guest?: boolean;
};

export type PresentationComment = {
  id: string;
  slide: string;
  parent?: string;
  text: string;
  author: Person;
  mentions: string[];
  createdAt: string;
  editedAt?: string;
  resolvedAt?: string | null;
  resolvedBy?: string;
};

export type MergeConflict = {
  id: string;
  index: number;
  kind: "both" | "mine-deleted" | "theirs-deleted" | "head";
  mine?: string;
  theirs?: string;
  base?: string;
};
export type ConflictChoice = "mine" | "theirs" | "both";

export const createSchema = z
  .object({
    title: titleSchema,
    source: z.enum(["blank", "start", "script", "pptx", "ai"]),
    script: scriptSchema.optional(),
    lang: z.enum(["de", "en"]).optional(),
  })
  .strict();

export const saveSchema = z
  .object({
    id: presentationIdSchema,
    base: z.number().int().min(0),
    script: scriptSchema,
    assets: z.array(assetNameSchema).max(MAX_ASSETS),
    slide: slideIdSchema.optional(),
    resolve: z
      .object({
        expect: z.number().int().min(1),
        choices: z.record(z.string().max(40), z.enum(["mine", "theirs", "both"])),
      })
      .strict()
      .optional(),
    force: z.boolean().optional(),
  })
  .strict();

export const assetUploadSchema = z
  .object({ id: presentationIdSchema, name: assetNameSchema, data: dataUrlSchema })
  .strict();

export const presenceSchema = z
  .object({
    id: presentationIdSchema,
    tab: z.string().regex(/^[a-z0-9-]{8,40}$/),
    event: z.enum(["open", "focus", "slide", "save", "leave"]),
    slide: z.string().max(40).optional(),
    index: z.number().int().min(0).max(MAX_SLIDES).optional(),
    editing: z.boolean().optional(),
  })
  .strict();

export const commentInputSchema = z
  .object({
    id: presentationIdSchema,
    slide: z.string().max(40),
    parent: z.uuid().optional(),
    text: z.string().trim().min(1).max(2000),
    mentions: z.array(z.string().max(80)).max(10).optional(),
  })
  .strict();

export const linkInputSchema = z
  .object({
    id: presentationIdSchema,
    role: z.enum(["view", "edit"]),
    name: z.string().trim().min(1).max(80),
    days: z.union([z.literal(1), z.literal(7), z.literal(30), z.literal(90)]),
  })
  .strict();

export const accessInputSchema = z
  .object({
    id: presentationIdSchema,
    restricted: z.boolean(),
    members: z.record(z.string().max(80), z.enum(["owner", "edit", "view"])),
  })
  .strict();

/** People are addressed by stable ids: the site owner is "owner", team accounts "staff:<login>". */
export const personIdFor = (session: { accountId?: string }) =>
  session.accountId ? `staff:${session.accountId}` : "owner";
