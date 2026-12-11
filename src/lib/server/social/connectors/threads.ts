import {
  ConnectorError,
  expiresIn,
  providerFetch,
  requiredString,
  type ProviderClient,
  type ProviderContext,
  type ProviderFactoryOptions,
  type ProviderPost,
  type ProviderMedia,
  type ProviderSession,
  type ProviderState,
} from "./provider-contract";

const HOST = "https://graph.threads.com/",
  BASE = HOST + "v1.0/",
  SCOPES = ["threads_basic", "threads_content_publish"];
const id = (value: unknown) => {
  const result = requiredString(value, "Threads-Kennung", 40);
  if (!/^\d+$/.test(result)) throw new ConnectorError("Threads hat keine gültige Kennung bestätigt.");
  return result;
};
function validate(post: ProviderPost, media: ProviderMedia | null) {
  if (
    typeof post.caption !== "string" ||
    new TextEncoder().encode(post.caption).length > 500 ||
    typeof post.altText !== "string" ||
    post.altText.length > 1000
  )
    throw new ConnectorError("Threads erlaubt hier höchstens 500 Textzeichen; Emojis zählen als UTF-8-Bytes.");
  if (post.providerOptions?.link) {
    let link: URL;
    try {
      link = new URL(post.providerOptions.link);
    } catch {
      throw new ConnectorError("Der Threads-Ziellink ist ungültig.");
    }
    if (link.protocol !== "https:" || link.username || link.password || post.providerOptions.link.length > 2048)
      throw new ConnectorError("Threads benötigt einen gültigen HTTPS-Ziellink.");
  }
  const links = new Set(post.caption.match(/https?:\/\/[^\s]+/gi) ?? []);
  if (post.providerOptions?.link) links.add(post.providerOptions.link);
  if (links.size > 5) throw new ConnectorError("Ein Threads-Beitrag darf höchstens fünf verschiedene Links enthalten.");
  if (post.kind === "text") {
    if (!post.caption.trim() && !post.providerOptions?.link)
      throw new ConnectorError("Bitte einen Text für Threads ergänzen.");
    if (media) throw new ConnectorError("Ein Textbeitrag darf keine Mediendatei enthalten.");
    return;
  }
  if (
    !media ||
    !(media.bytes instanceof Uint8Array) ||
    !media.bytes.length ||
    media.bytes.length > 4 * 1024 * 1024 ||
    !Number.isInteger(media.width) ||
    !Number.isInteger(media.height) ||
    media.width < 1 ||
    media.height < 1 ||
    media.width > 4096 ||
    media.height > 4096
  )
    throw new ConnectorError("Die geprüfte Threads-Mediendatei fehlt oder ist zu groß.");
  if (post.kind === "image" && (media.mimeType !== "image/jpeg" || media.width / media.height > 10))
    throw new ConnectorError("Threads benötigt ein JPEG mit einem unterstützten Seitenverhältnis.");
  if (
    post.kind === "reel" &&
    (media.mimeType !== "video/mp4" ||
      !media.durationMs ||
      media.durationMs <= 0 ||
      media.durationMs > 90000 ||
      media.width > 1920 ||
      media.width / media.height > 10 ||
      media.width / media.height < 0.01)
  )
    throw new ConnectorError(
      "Threads benötigt ein vorbereitetes MP4 mit höchstens 1920 Pixeln Breite und 90 Sekunden.",
    );
  if (!["image", "reel"].includes(post.kind)) throw new ConnectorError("Dieses Threads-Format wird nicht unterstützt.");
}
function mediaUrl(value: unknown) {
  if (typeof value !== "string") throw new ConnectorError("Die private Medienadresse fehlt.");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConnectorError("Die private Medienadresse ist ungültig.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw new ConnectorError("Threads benötigt eine geschützte HTTPS-Medienadresse.");
  return url.toString();
}
export function createThreadsClient(options: ProviderFactoryOptions): ProviderClient {
  const now = () => options.now?.() ?? new Date().toISOString();
  async function call(
    path: string,
    token: string,
    method = "GET",
    fields: Record<string, string> = {},
    final = false,
    versioned = true,
  ) {
    const url = new URL((versioned ? BASE : HOST) + path),
      headers: Record<string, string> = {};
    if (token) headers.Authorization = "Bearer " + token;
    let body: URLSearchParams | undefined;
    if (method === "GET") for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, value);
    else {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = new URLSearchParams(fields);
    }
    const response = await providerFetch(options, url.toString(), { method, headers, body }, final);
    let data: any;
    try {
      const raw = await response.text();
      if (raw.length > 2_000_000) throw new Error();
      data = JSON.parse(raw);
    } catch {
      throw new ConnectorError("Die Threads-Antwort ist nicht eindeutig.", final ? "ambiguous" : "invalid");
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new ConnectorError("Threads hat keine gültige Antwort bestätigt.", final ? "ambiguous" : "invalid");
    if (!response.ok || data.error || data.error_type) {
      const code = data.error?.code ?? data.code;
      throw new ConnectorError(
        "Threads hat die Anfrage nicht bestätigt. Bitte Verbindung, Berechtigungen und Inhalt prüfen.",
        code === 190 || response.status === 401
          ? "expired"
          : code === 10 || code === 200 || response.status === 403
            ? "permission"
            : response.status === 429 || [4, 17, 32, 613].includes(code)
              ? "quota"
              : response.status >= 500
                ? final
                  ? "ambiguous"
                  : "transient"
                : "invalid",
      );
    }
    return data;
  }
  async function inspect(app: { clientId: string; clientSecret: string }, session: ProviderSession) {
    const data = (
      await call("debug_token", "TH|" + app.clientId + "|" + app.clientSecret, "GET", {
        input_token: session.accessToken,
      })
    ).data;
    if (!data || data.is_valid !== true)
      throw new ConnectorError("Der Threads-Zugang ist nicht mehr gültig.", "expired");
    if (!Array.isArray(data.scopes) || SCOPES.some(scope => !data.scopes.includes(scope)))
      throw new ConnectorError("Die Threads-Veröffentlichungsrechte fehlen.", "permission");
    if (id(data.user_id) !== session.subject)
      throw new ConnectorError("Der Threads-Zugang gehört zu einem anderen Profil.", "configuration");
    return data;
  }
  async function profile(app: { clientId: string; clientSecret: string }, session: ProviderSession) {
    await inspect(app, session);
    const data = await call("me", session.accessToken, "GET", { fields: "id,username,name" });
    if (id(data.id) !== session.subject)
      throw new ConnectorError("Threads hat ein anderes Profil bestätigt.", "configuration");
    const username = requiredString(data.username, "Profilnamen", 100);
    return {
      id: session.subject,
      label: typeof data.name === "string" && data.name ? data.name : username,
      kind: "profile" as const,
      username,
      profileUrl: "https://www.threads.com/@" + encodeURIComponent(username),
    };
  }
  async function save(context: ProviderContext, patch: ProviderState) {
    await context.checkpoint({ ...context.state, ...patch });
  }
  return {
    id: "threads",
    pkce: false,
    authorization(input) {
      const url = new URL("https://threads.com/oauth/authorize");
      for (const [key, value] of Object.entries({
        client_id: input.app.clientId,
        redirect_uri: input.redirectUri,
        state: input.state,
        response_type: "code",
        scope: SCOPES.join(","),
      }))
        url.searchParams.set(key, value);
      return url.toString();
    },
    async exchange(input) {
      const short = await call(
          "oauth/access_token",
          "",
          "POST",
          {
            client_id: input.app.clientId,
            client_secret: input.app.clientSecret,
            grant_type: "authorization_code",
            redirect_uri: input.redirectUri,
            code: input.code,
          },
          false,
          false,
        ),
        subject = id(String(short.user_id ?? ""));
      const long = await call(
        "access_token",
        "",
        "GET",
        {
          grant_type: "th_exchange_token",
          client_secret: input.app.clientSecret,
          access_token: requiredString(short.access_token, "Zugang", 8000),
        },
        false,
        false,
      );
      const at = now(),
        expiresAt = expiresIn(long.expires_in, at);
      if (!expiresAt) throw new ConnectorError("Threads hat keine gültige Zugangsdauer bestätigt.");
      const session: ProviderSession = {
        accessToken: requiredString(long.access_token, "Zugang", 8000),
        subject,
        expiresAt,
        issuedAt: at,
        scopes: [],
      };
      const checked = await inspect(input.app, session);
      return { ...session, scopes: checked.scopes };
    },
    async discover({ app, session }) {
      return [{ target: await profile(app, session), session }];
    },
    async check({ app, session, target }) {
      if (target.kind !== "profile" || id(target.id) !== session.subject)
        throw new ConnectorError("Bitte das autorisierte Threads-Profil auswählen.", "configuration");
      return profile(app, session);
    },
    async refresh({ app, session }) {
      if (Date.parse(session.issuedAt) > Date.parse(now()) - 86400000)
        throw new ConnectorError(
          "Der Threads-Zugang kann frühestens nach 24 Stunden verlängert werden.",
          "configuration",
        );
      if (!session.expiresAt || Date.parse(session.expiresAt) <= Date.parse(now()))
        throw new ConnectorError("Der Threads-Zugang ist abgelaufen. Bitte erneut verbinden.", "expired");
      const data = await call(
          "refresh_access_token",
          "",
          "GET",
          { grant_type: "th_refresh_token", access_token: session.accessToken },
          false,
          false,
        ),
        at = now(),
        expiresAt = expiresIn(data.expires_in, at);
      if (!expiresAt) throw new ConnectorError("Threads hat keine gültige Zugangsdauer bestätigt.");
      const next = {
        ...session,
        accessToken: requiredString(data.access_token, "Zugang", 8000),
        expiresAt,
        issuedAt: at,
      };
      const checked = await inspect(app, next);
      return { ...next, scopes: checked.scopes };
    },
    validate,
    async prepare(context) {
      validate(context.post, context.media);
      if (context.target.kind !== "profile" || id(context.target.id) !== context.session.subject)
        throw new ConnectorError("Das autorisierte Threads-Profil fehlt.", "configuration");
      if (context.post.kind !== "text") mediaUrl(context.mediaUrl);
      if (context.state.threadsContainerId) return { ready: false, retryAfterMs: 60000 };
      const quota = await call(
          id(context.target.id) + "/threads_publishing_limit",
          context.session.accessToken,
          "GET",
          { fields: "quota_usage,config" },
        ),
        row = quota.data?.[0];
      if (!row || !Number.isFinite(row.quota_usage) || !Number.isFinite(row.config?.quota_total))
        throw new ConnectorError("Das Threads-Veröffentlichungslimit konnte nicht geprüft werden.");
      if (row.quota_usage >= row.config.quota_total)
        throw new ConnectorError("Das Threads-Veröffentlichungslimit ist erreicht.", "quota");
      const fields: Record<string, string> = {
        media_type: context.post.kind === "text" ? "TEXT" : context.post.kind === "image" ? "IMAGE" : "VIDEO",
        text: context.post.caption,
      };
      if (context.post.kind !== "text") {
        fields[context.post.kind === "image" ? "image_url" : "video_url"] = mediaUrl(context.mediaUrl);
        if (context.post.altText) fields.alt_text = context.post.altText;
      } else if (context.post.providerOptions?.link) fields.link_attachment = context.post.providerOptions.link;
      const created = await call(id(context.target.id) + "/threads", context.session.accessToken, "POST", fields);
      await save(context, { threadsContainerId: id(created.id) });
      return { ready: false, retryAfterMs: 60000 };
    },
    async poll(context) {
      validate(context.post, context.media);
      const data = await call(id(context.state.threadsContainerId), context.session.accessToken, "GET", {
        fields: "status,error_message",
      });
      if (!["FINISHED", "IN_PROGRESS", "PUBLISHED", "ERROR", "EXPIRED"].includes(data.status))
        throw new ConnectorError("Threads hat keinen gültigen Containerstatus bestätigt.");
      if (data.status === "ERROR" || data.status === "EXPIRED")
        throw new ConnectorError("Threads konnte den vorbereiteten Beitrag nicht verarbeiten.");
      if (data.status === "FINISHED" || data.status === "PUBLISHED")
        await save(context, { threadsReady: true, ...(data.status === "PUBLISHED" ? { threadsConfirmed: true } : {}) });
      return { ready: data.status === "FINISHED" || data.status === "PUBLISHED", retryAfterMs: 60000 };
    },
    async publish(context) {
      validate(context.post, context.media);
      if (context.target.kind !== "profile" || id(context.target.id) !== context.session.subject)
        throw new ConnectorError("Das autorisierte Threads-Profil fehlt.", "configuration");
      if (context.state.threadsConfirmed === true)
        return {
          outcome: "published",
          id: typeof context.state.threadsPostId === "string" ? context.state.threadsPostId : null,
        };
      if (context.state.threadsReady !== true)
        throw new ConnectorError("Der Threads-Beitrag ist noch nicht bereit.", "configuration");
      const data = await call(
        id(context.target.id) + "/threads_publish",
        context.session.accessToken,
        "POST",
        { creation_id: id(context.state.threadsContainerId) },
        true,
      );
      let receipt: string;
      try {
        receipt = id(data.id);
      } catch {
        throw new ConnectorError("Die Threads-Veröffentlichung ist nicht eindeutig bestätigt.", "ambiguous");
      }
      await save(context, { threadsPostId: receipt, threadsConfirmed: true });
      return { outcome: "published", id: receipt };
    },
    async reconcile(context) {
      if (!context.state.threadsContainerId) return null;
      const data = await call(id(context.state.threadsContainerId), context.session.accessToken, "GET", {
        fields: "status,error_message",
      });
      return data.status === "PUBLISHED"
        ? {
            outcome: "published",
            id: typeof context.state.threadsPostId === "string" ? context.state.threadsPostId : null,
          }
        : null;
    },
  };
}
