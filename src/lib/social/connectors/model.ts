import { z } from "zod";

export const CONNECTOR_PROVIDERS = [
  "instagram",
  "facebook",
  "threads",
  "linkedin",
  "pinterest",
  "tiktok",
  "youtube",
  "bluesky",
] as const;
export type ConnectorProvider = (typeof CONNECTOR_PROVIDERS)[number];
export const connectorLinkSupported = (platform: string, kind: string) =>
  platform === "pinterest" || (kind === "text" && ["facebook", "threads", "linkedin"].includes(platform));
export const connectorProviderSchema = z.enum(CONNECTOR_PROVIDERS);
export const connectorPostOptionsSchema = z
  .object({
    title: z.string().trim().min(1).max(100).optional(),
    madeForKids: z.boolean().optional(),
    categoryId: z
      .string()
      .regex(/^\d{1,3}$/)
      .optional(),
    link: z
      .url({ protocol: /^https$/ })
      .max(2048)
      .optional(),
  })
  .strict();
export type ConnectorPostOptions = z.infer<typeof connectorPostOptionsSchema>;
export type InstagramLoginMode = "unified" | "instagram";
export const INSTAGRAM_UNIFIED_SCOPES = ["instagram_basic", "instagram_content_publish"];
export const instagramLoginMode = (
  record?: { revision?: number; instagramLoginMode?: InstagramLoginMode } | null,
): InstagramLoginMode => record?.instagramLoginMode ?? (record?.revision ? "instagram" : "unified");
export type ConnectorAppView = {
  platform: ConnectorProvider;
  revision: number;
  clientId: string;
  secretSet: boolean;
  configured: boolean;
  redirectUri: string;
  updatedAt: string | null;
  organizationsEnabled: boolean;
  instagramLoginMode?: InstagramLoginMode;
  configurationId?: string;
};
export type ConnectorTarget = {
  id: string;
  label: string;
  kind: "profile" | "page" | "organization" | "board" | "channel";
  username?: string;
  profileUrl?: string;
};
export type ConnectorAccountView = {
  id: string;
  revision: number;
  platform: ConnectorProvider;
  connectionMode?: "native";
  brandKey: string;
  label: string;
  accountId: string;
  username: string;
  targetKind: ConnectorTarget["kind"];
  status: "connected" | "expired" | "disconnected";
  scopes: string[];
  expiresAt: string | null;
  generation: number;
  checkedAt: string | null;
  lastError: string | null;
  renewable: boolean;
  nonExpiring: boolean;
};
export type ConnectorFlowView = {
  id: string;
  platform: ConnectorProvider;
  brandKey: string;
  status: "pending" | "ready" | "connected" | "failed" | "expired";
  message: string;
  choices: { choiceId: string; target: ConnectorTarget }[];
  expiresAt: string;
};
export type ConnectorWorkspace = {
  apps: ConnectorAppView[];
  accounts: ConnectorAccountView[];
  flow: ConnectorFlowView | null;
};
export const connectorAppSaveSchema = z
  .object({
    idempotencyKey: z.uuid(),
    platform: connectorProviderSchema,
    baseRevision: z.number().int().nonnegative(),
    clientId: z.string().trim().min(1).max(300),
    clientSecret: z.string().min(1).max(3000).optional(),
    organizationsEnabled: z.boolean().optional(),
    instagramLoginMode: z.enum(["unified", "instagram"]).optional(),
    configurationId: z
      .string()
      .trim()
      .regex(/^\d{5,40}$/, "Bitte die numerische Konfigurations-ID von Meta eintragen.")
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.platform !== "instagram" &&
      (value.instagramLoginMode !== undefined || value.configurationId !== undefined)
    )
      ctx.addIssue({ code: "custom", message: "Instagram-Einstellungen gehören nur zu Instagram." });
    if (value.instagramLoginMode === "unified" && !value.configurationId)
      ctx.addIssue({
        code: "custom",
        path: ["configurationId"],
        message: "Für Unified Login fehlt die Konfigurations-ID.",
      });
    if (value.instagramLoginMode !== "unified" && value.configurationId)
      ctx.addIssue({
        code: "custom",
        path: ["configurationId"],
        message: "Der bisherige Instagram-Login verwendet keine Konfigurations-ID.",
      });
  });
export const connectorAuthorizeSchema = z
  .object({
    idempotencyKey: z.uuid(),
    platform: connectorProviderSchema,
    brandKey: z.string().min(1).max(80),
    appRevision: z.number().int().nonnegative(),
  })
  .strict();
export const connectorChooseSchema = z
  .object({
    idempotencyKey: z.uuid(),
    flowId: z.uuid(),
    choiceId: z.uuid(),
    label: z.string().trim().min(1).max(100).optional(),
  })
  .strict();
export const connectorAccountActionSchema = z
  .object({ idempotencyKey: z.uuid(), id: z.uuid(), baseRevision: z.number().int().positive() })
  .strict();
export const connectorInstagramSystemSchema = z
  .object({
    idempotencyKey: z.uuid(),
    brandKey: z.string().min(1).max(80),
    appRevision: z.number().int().positive(),
    accountId: z
      .string()
      .regex(/^\d{5,40}$/, "Bitte die numerische Instagram-Konto-ID aus Meta verwenden.")
      .optional(),
    accessToken: z
      .string()
      .trim()
      .min(20)
      .max(8000)
      .regex(/^[A-Za-z0-9._~-]+$/, "Bitte das vollständige Systemnutzer-Token ohne Leerzeichen einfügen."),
  })
  .strict();
export const connectorBlueskySchema = z
  .object({
    idempotencyKey: z.uuid(),
    brandKey: z.string().min(1).max(80),
    identifier: z.string().trim().min(3).max(250),
    appPassword: z
      .string()
      .regex(/^[a-zA-Z0-9]{4}(?:-[a-zA-Z0-9]{4}){3}$/, "Bitte ein Bluesky-App-Passwort verwenden."),
    label: z.string().trim().min(1).max(100),
  })
  .strict();
export const CONNECTOR_SPECS: Record<
  ConnectorProvider,
  {
    label: string;
    formats: readonly ("text" | "image" | "reel")[];
    delivery: "automatic" | "handoff";
    appRequired: boolean;
    hint: string;
    scopes: string[];
    documentation: string;
  }
> = {
  instagram: {
    label: "Instagram",
    formats: ["image", "reel"],
    delivery: "automatic",
    appRequired: true,
    hint: "Business- oder Creator-Konto über Meta verbinden. Neue Apps verwenden Unified Login mit Business-Portfolio; eine Facebook-Seite ist nicht nötig. Bestehende Apps können den bisherigen Instagram-Login behalten.",
    scopes: ["instagram_business_basic", "instagram_business_content_publish"],
    documentation: "https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/",
  },
  facebook: {
    label: "Facebook",
    formats: ["text", "image", "reel"],
    delivery: "automatic",
    appRequired: true,
    hint: "Für verwaltete Facebook-Seiten. Nach der Anmeldung wählen Sie die passende Seite.",
    scopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts"],
    documentation: "https://developers.facebook.com/docs/pages-api/",
  },
  threads: {
    label: "Threads",
    formats: ["text", "image", "reel"],
    delivery: "automatic",
    appRequired: true,
    hint: "Eigener Threads-Zugang. Instagram-Zugänge werden dafür nicht übernommen.",
    scopes: ["threads_basic", "threads_content_publish"],
    documentation: "https://developers.facebook.com/docs/threads/",
  },
  linkedin: {
    label: "LinkedIn",
    formats: ["text", "image", "reel"],
    delivery: "automatic",
    appRequired: true,
    hint: "Eigenes Profil; Unternehmensseiten benötigen zusätzliche freigegebene Community-Management-Rechte.",
    scopes: ["openid", "profile", "w_member_social"],
    documentation: "https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin",
  },
  pinterest: {
    label: "Pinterest",
    formats: ["image", "reel"],
    delivery: "automatic",
    appRequired: true,
    hint: "Eine eigene Pinnwand auswählen. Im Trial-Zugang angelegte Pins sehen nur Sie selbst; reguläre Sichtbarkeit braucht Standard-Zugriff.",
    scopes: ["user_accounts:read", "boards:read", "boards:write", "pins:read", "pins:write"],
    documentation: "https://developers.pinterest.com/docs/key-concepts/access-tiers/",
  },
  tiktok: {
    label: "TikTok",
    formats: ["reel"],
    delivery: "handoff",
    appRequired: true,
    hint: "Video zur TikTok-Inbox übergeben. Caption, Sichtbarkeit und Veröffentlichung schließen Sie in TikTok ab.",
    scopes: ["user.info.basic", "video.upload"],
    documentation: "https://developers.tiktok.com/docs/en/content-posting-api-get-started-upload-content",
  },
  youtube: {
    label: "YouTube",
    formats: ["reel"],
    delivery: "automatic",
    appRequired: true,
    hint: "Videos werden privat vorbereitet und erst zum freigegebenen Zeitpunkt sichtbar gestellt. Für Kinder bestimmte Inhalte bitte ausdrücklich angeben.",
    scopes: ["https://www.googleapis.com/auth/youtube.force-ssl"],
    documentation: "https://developers.google.com/youtube/data/reference/rest/v3/videos/insert",
  },
  bluesky: {
    label: "Bluesky",
    formats: ["text", "image", "reel"],
    delivery: "automatic",
    appRequired: false,
    hint: "Mit Ihrem Bluesky-Handle und einem eigenen App-Passwort verbinden. Das App-Passwort wird nur zum Verbindungsaufbau verwendet.",
    scopes: [],
    documentation: "https://atproto.com/specs/xrpc#authentication",
  },
};
