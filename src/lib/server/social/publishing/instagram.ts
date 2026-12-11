import { INSTAGRAM_API_VERSION } from "@/lib/social/publishing/model";
export type InstagramCredentials = { accountId: string; accessToken: string; loginMode?: "unified" | "instagram" };
export type InstagramContainerStatus = "IN_PROGRESS" | "FINISHED" | "ERROR" | "EXPIRED" | "PUBLISHED";
export class InstagramError extends Error {
  constructor(
    message: string,
    public kind: "configuration" | "expired" | "permission" | "quota" | "transient" | "ambiguous" | "invalid",
    public providerCode?: number,
  ) {
    super(message);
  }
}
export type InstagramDriver = {
  checkAccount: (credentials: InstagramCredentials) => Promise<{ id: string; username: string; accountType: string }>;
  quota: (credentials: InstagramCredentials) => Promise<{ usage: number; total: number | null }>;
  createImage: (
    credentials: InstagramCredentials,
    input: { url: string; caption: string; altText: string; carouselItem?: boolean },
  ) => Promise<string>;
  createCarousel: (
    credentials: InstagramCredentials,
    input: { children: string[]; caption: string },
  ) => Promise<string>;
  createReel: (credentials: InstagramCredentials, input: { url: string; caption: string }) => Promise<string>;
  status: (credentials: InstagramCredentials, containerId: string) => Promise<InstagramContainerStatus>;
  publish: (credentials: InstagramCredentials, containerId: string) => Promise<string>;
  refresh: (accessToken: string) => Promise<{ accessToken: string; expiresIn: number }>;
};
const identifier = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{5,40}$/.test(value))
    throw new InstagramError("Instagram hat keine gültige Kennung zurückgegeben.", "invalid");
  return value;
};
export function createInstagramDriver(options: { fetch: typeof fetch; timeoutMs?: number }): InstagramDriver {
  async function call(
    path: string,
    credentials: InstagramCredentials | null,
    method: "GET" | "POST",
    fields: Record<string, string> = {},
    finalPublish = false,
  ): Promise<Record<string, unknown>> {
    const url = new URL(
      (credentials?.loginMode === "unified" ? "https://graph.facebook.com/" : "https://graph.instagram.com/") +
        (path.startsWith("refresh_access_token") ? path : INSTAGRAM_API_VERSION + "/" + path),
    );
    const headers: Record<string, string> = {};
    if (credentials) headers.Authorization = "Bearer " + credentials.accessToken;
    const request: RequestInit = {
      method,
      headers,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
    };
    if (method === "GET") for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, value);
    else {
      headers["Content-Type"] = "application/json";
      request.body = JSON.stringify(fields);
    }
    let response: Response;
    try {
      response = await options.fetch(url, request);
    } catch {
      throw new InstagramError(
        finalPublish
          ? "Instagram könnte den Beitrag bereits übernommen haben. Bitte den Status prüfen, bevor ein neuer Versuch gestartet wird."
          : "Instagram ist gerade nicht erreichbar. Der Entwurf bleibt gespeichert.",
        finalPublish ? "ambiguous" : "transient",
      );
    }
    let raw: string;
    try {
      raw = await response.text();
    } catch {
      throw new InstagramError(
        "Die Instagram-Antwort konnte nicht vollständig bestätigt werden.",
        finalPublish ? "ambiguous" : "transient",
      );
    }
    if (raw.length > 100000)
      throw new InstagramError(
        "Die Instagram-Antwort ist nicht eindeutig. Bitte den Status prüfen.",
        finalPublish ? "ambiguous" : "invalid",
      );
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new InstagramError(
        "Die Instagram-Antwort konnte nicht bestätigt werden.",
        finalPublish ? "ambiguous" : "transient",
      );
    }
    const error = data.error as { code?: number } | undefined;
    if (!response.ok || error) {
      const code = error?.code;
      const kind =
        code === 190
          ? "expired"
          : code === 10 || code === 200
            ? "permission"
            : code === 4 || code === 32 || code === 613
              ? "quota"
              : response.status >= 500
                ? finalPublish
                  ? "ambiguous"
                  : "transient"
                : "invalid";
      throw new InstagramError(
        kind === "expired"
          ? "Der Instagram-Zugang ist abgelaufen. Bitte erneut verbinden."
          : kind === "permission"
            ? "Die Instagram-Freigabe reicht für diese Aktion nicht aus. Bitte die App-Berechtigungen prüfen."
            : kind === "quota"
              ? "Instagram lässt aktuell keine weitere Veröffentlichung zu. Bitte später prüfen."
              : kind === "ambiguous"
                ? "Die Veröffentlichung ist nicht eindeutig bestätigt. Bitte den Instagram-Status prüfen."
                : "Instagram hat die Anfrage abgelehnt. Prüfen Sie Konto, Medien und Berechtigungen.",
        kind,
        code,
      );
    }
    return data;
  }
  return {
    async checkAccount(c) {
      const result = await call(c.loginMode === "unified" ? identifier(c.accountId) : "me", c, "GET", {
        fields: c.loginMode === "unified" ? "id,username" : "user_id,username,account_type",
      });
      const id = identifier(result.user_id ?? result.id);
      if (id !== c.accountId)
        throw new InstagramError("Der Zugang gehört zu einem anderen Instagram-Konto.", "configuration");
      const type = c.loginMode === "unified" ? "PROFESSIONAL" : String(result.account_type || "");
      if (c.loginMode !== "unified" && !["BUSINESS", "MEDIA_CREATOR", "CREATOR"].includes(type))
        throw new InstagramError(
          "Bitte ein Instagram-Professional-Konto verwenden (Business oder Creator).",
          "configuration",
        );
      return { id, username: String(result.username || "").slice(0, 100), accountType: type };
    },
    async quota(c) {
      const result = await call(identifier(c.accountId) + "/content_publishing_limit", c, "GET", {
        fields: "quota_usage,config",
      });
      const row = (result.data as { quota_usage?: number; config?: { quota_total?: number } }[] | undefined)?.[0];
      if (!row || !Number.isFinite(row.quota_usage))
        throw new InstagramError("Das Instagram-Veröffentlichungslimit konnte nicht geprüft werden.", "invalid");
      return {
        usage: row.quota_usage!,
        total: typeof row.config?.quota_total === "number" ? row.config.quota_total : null,
      };
    },
    async createImage(c, input) {
      const result = await call(identifier(c.accountId) + "/media", c, "POST", {
        image_url: input.url,
        ...(input.carouselItem ? { is_carousel_item: "true" } : { caption: input.caption }),
        ...(input.altText ? { alt_text: input.altText } : {}),
      });
      return identifier(result.id);
    },
    async createCarousel(c, input) {
      if (
        input.children.length < 2 ||
        input.children.length > 20 ||
        new Set(input.children).size !== input.children.length
      )
        throw new InstagramError("Ein Carousel benötigt 2 bis 20 eindeutige Bilder.", "invalid");
      const result = await call(identifier(c.accountId) + "/media", c, "POST", {
        media_type: "CAROUSEL",
        children: input.children.map(identifier).join(","),
        caption: input.caption,
      });
      return identifier(result.id);
    },
    async createReel(c, input) {
      const result = await call(identifier(c.accountId) + "/media", c, "POST", {
        media_type: "REELS",
        video_url: input.url,
        caption: input.caption,
        share_to_feed: "true",
      });
      return identifier(result.id);
    },
    async status(c, id) {
      const result = await call(identifier(id), c, "GET", { fields: "status_code,status" });
      const state = String(result.status_code);
      if (!["IN_PROGRESS", "FINISHED", "ERROR", "EXPIRED", "PUBLISHED"].includes(state))
        throw new InstagramError("Der Container-Status von Instagram ist noch nicht eindeutig.", "invalid");
      return state as InstagramContainerStatus;
    },
    async publish(c, id) {
      const result = await call(
        identifier(c.accountId) + "/media_publish",
        c,
        "POST",
        { creation_id: identifier(id) },
        true,
      );
      try {
        return identifier(result.id);
      } catch {
        throw new InstagramError(
          "Die Veröffentlichung wurde nicht eindeutig bestätigt. Bitte den Status prüfen.",
          "ambiguous",
        );
      }
    },
    async refresh(token) {
      const result = await call("refresh_access_token", null, "GET", {
        grant_type: "ig_refresh_token",
        access_token: token,
      });
      if (typeof result.access_token !== "string" || typeof result.expires_in !== "number" || result.expires_in < 1)
        throw new InstagramError(
          "Der Instagram-Zugang konnte nicht verlängert werden. Bitte erneut verbinden.",
          "expired",
        );
      return { accessToken: result.access_token, expiresIn: result.expires_in };
    },
  };
}
