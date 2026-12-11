import { Buffer } from "node:buffer";
import type { ConnectorTarget } from "../../../social/connectors/model";
import {
  ConnectorError,
  bearer,
  checkedUploadUrl,
  expiresIn,
  providerFetch,
  providerJson,
  requiredString,
  type ProviderClient,
  type ProviderContext,
  type ProviderFactoryOptions,
  type ProviderPost,
  type ProviderMedia,
  type ProviderSession,
  type ProviderState,
} from "./provider-contract";

const BASE = "https://api.pinterest.com/v5/",
  SCOPES = ["user_accounts:read", "boards:read", "boards:write", "pins:read", "pins:write"];
const id = (value: unknown) => {
  const result = requiredString(value, "Pinterest-Kennung", 40);
  if (!/^\d+$/.test(result)) throw new ConnectorError("Pinterest hat keine gültige Kennung bestätigt.");
  return result;
};
const uploadUrl = (value: unknown) =>
  checkedUploadUrl(
    value,
    host =>
      host === "pinterest-media-upload.s3-accelerate.amazonaws.com" ||
      host === "pinterest-media-upload.s3.amazonaws.com",
  );
function validate(post: ProviderPost, media: ProviderMedia | null) {
  const title = post.providerOptions?.title ?? post.title;
  if (
    typeof title !== "string" ||
    [...title].length > 100 ||
    typeof post.caption !== "string" ||
    [...post.caption].length > 800 ||
    typeof post.altText !== "string" ||
    [...post.altText].length > 500
  )
    throw new ConnectorError(
      "Pinterest erlaubt höchstens 100 Titelzeichen, 800 Beschreibungszeichen und 500 Zeichen Alternativtext.",
    );
  if (!["image", "reel"].includes(post.kind))
    throw new ConnectorError("Pinterest benötigt einen Bild- oder Video-Pin.");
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
    throw new ConnectorError("Die geprüfte Pinterest-Mediendatei fehlt oder ist zu groß.");
  if (post.kind === "image" && media.mimeType !== "image/jpeg")
    throw new ConnectorError("Pinterest-Bilder müssen als JPEG vorbereitet sein.");
  if (
    post.kind === "reel" &&
    (media.mimeType !== "video/mp4" ||
      !media.durationMs ||
      media.durationMs < 4000 ||
      media.durationMs > 90000 ||
      media.width / media.height < 0.5 ||
      media.width / media.height > 1.91)
  )
    throw new ConnectorError(
      "Pinterest benötigt ein MP4 mit 4 bis 90 Sekunden und einem Seitenverhältnis zwischen 1:2 und 1,91:1.",
    );
  if (post.providerOptions?.link) {
    let url: URL;
    try {
      url = new URL(post.providerOptions.link);
    } catch {
      throw new ConnectorError("Der Pinterest-Ziellink ist ungültig.");
    }
    if (url.protocol !== "https:" || url.username || url.password || post.providerOptions.link.length > 2048)
      throw new ConnectorError("Pinterest benötigt einen gültigen HTTPS-Ziellink.");
  }
}
export function createPinterestClient(options: ProviderFactoryOptions): ProviderClient {
  const now = () => options.now?.() ?? new Date().toISOString();
  async function json(response: Response, final = false) {
    let data: Record<string, any>;
    try {
      data = await providerJson(response, "Die Pinterest-Anfrage", final);
    } catch (error) {
      if (error instanceof ConnectorError) throw error;
      throw new ConnectorError("Die Pinterest-Antwort ist nicht eindeutig.", final ? "ambiguous" : "invalid");
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new ConnectorError("Pinterest hat keine gültige Antwort bestätigt.", final ? "ambiguous" : "invalid");
    return data;
  }
  async function api(path: string, session: ProviderSession, method = "GET", body?: unknown, final = false) {
    return json(
      await providerFetch(
        options,
        BASE + path,
        {
          method,
          headers: { ...bearer(session), ...(body ? { "Content-Type": "application/json" } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        },
        final,
      ),
      final,
    );
  }
  async function token(app: { clientId: string; clientSecret: string }, fields: Record<string, string>) {
    return json(
      await providerFetch(options, BASE + "oauth/token", {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(app.clientId + ":" + app.clientSecret).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(fields),
      }),
    );
  }
  function scopes(value: unknown) {
    if (typeof value !== "string")
      throw new ConnectorError("Pinterest hat keine gültigen Berechtigungen bestätigt.", "permission");
    const result = value.split(/[\s,]+/).filter(Boolean);
    if (SCOPES.some(scope => !result.includes(scope)))
      throw new ConnectorError("Die Pinterest-Pin- oder Pinnwandrechte fehlen.", "permission");
    return result;
  }
  async function identity(session: ProviderSession) {
    if (SCOPES.some(scope => !session.scopes.includes(scope)))
      throw new ConnectorError("Die Pinterest-Pin- oder Pinnwandrechte fehlen.", "permission");
    const data = await api("user_account", session);
    if (id(data.id) !== session.subject)
      throw new ConnectorError("Der Pinterest-Zugang gehört zu einem anderen Konto.", "configuration");
    return { ...data, username: requiredString(data.username, "Kontonamen", 100) };
  }
  async function ownedBoard(session: ProviderSession, target: ConnectorTarget) {
    if (target.kind !== "board")
      throw new ConnectorError("Bitte eine geprüfte Pinterest-Pinnwand auswählen.", "configuration");
    const user = await identity(session),
      data = await api("boards/" + id(target.id), session);
    if (
      id(data.id) !== target.id ||
      data.owner?.username !== user.username ||
      data.privacy !== "PUBLIC" ||
      data.is_ads_only === true
    )
      throw new ConnectorError("Bitte eine eigene öffentliche Pinterest-Pinnwand auswählen.", "permission");
    return {
      id: target.id,
      label: requiredString(data.name, "Pinnwandnamen", 300),
      kind: "board" as const,
      username: user.username,
    };
  }
  async function save(context: ProviderContext, patch: ProviderState) {
    await context.checkpoint({ ...context.state, ...patch });
  }
  function targetId(context: ProviderContext) {
    if (context.target.kind !== "board")
      throw new ConnectorError("Die geprüfte Pinterest-Pinnwand fehlt.", "configuration");
    return id(context.target.id);
  }
  return {
    id: "pinterest",
    pkce: false,
    authorization(input) {
      const url = new URL("https://www.pinterest.com/oauth/");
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
      const data = await token(input.app, {
          grant_type: "authorization_code",
          code: input.code,
          redirect_uri: input.redirectUri,
          continuous_refresh: "true",
        }),
        at = now(),
        expiresAt = expiresIn(data.expires_in, at);
      if (!expiresAt) throw new ConnectorError("Pinterest hat keine gültige Zugangsdauer bestätigt.");
      const session: ProviderSession = {
        accessToken: requiredString(data.access_token, "Zugang", 12000),
        refreshToken: requiredString(data.refresh_token, "Verlängerungszugang", 12000),
        expiresAt,
        refreshExpiresAt: expiresIn(data.refresh_token_expires_in, at),
        scopes: scopes(data.scope),
        subject: "",
        issuedAt: at,
      };
      const user = await api("user_account", session);
      return { ...session, subject: id(user.id) };
    },
    async discover({ session }) {
      const user = await identity(session),
        accounts: Awaited<ReturnType<ProviderClient["discover"]>> = [];
      let bookmark: string | undefined;
      for (let page = 0; page < 20; page++) {
        const query = new URLSearchParams({ page_size: "100", privacy: "PUBLIC", ...(bookmark ? { bookmark } : {}) }),
          data = await api("boards?" + query, session);
        if (!Array.isArray(data.items))
          throw new ConnectorError("Pinterest hat keine gültige Pinnwandliste bestätigt.");
        for (const board of data.items) {
          if (
            !board ||
            board.owner?.username !== user.username ||
            board.privacy !== "PUBLIC" ||
            board.is_ads_only === true
          )
            continue;
          accounts.push({
            target: {
              id: id(board.id),
              label: requiredString(board.name, "Pinnwandnamen", 300),
              kind: "board",
              username: user.username,
            },
            session,
          });
        }
        if (data.bookmark === null || data.bookmark === undefined || data.bookmark === "") break;
        if (typeof data.bookmark !== "string" || data.bookmark === bookmark || page === 19)
          throw new ConnectorError("Die Pinterest-Pinnwandliste ist nicht vollständig prüfbar.");
        bookmark = data.bookmark;
      }
      return accounts;
    },
    async check({ session, target }) {
      return ownedBoard(session, target);
    },
    async refresh({ app, session }) {
      if (
        !session.refreshToken ||
        (session.refreshExpiresAt && Date.parse(session.refreshExpiresAt) <= Date.parse(now()))
      )
        throw new ConnectorError(
          "Der Pinterest-Verlängerungszugang ist abgelaufen. Bitte erneut verbinden.",
          "expired",
        );
      const data = await token(app, {
          grant_type: "refresh_token",
          refresh_token: session.refreshToken,
          continuous_refresh: "true",
        }),
        at = now(),
        expiresAt = expiresIn(data.expires_in, at);
      if (!expiresAt) throw new ConnectorError("Pinterest hat keine gültige Zugangsdauer bestätigt.");
      const next = {
        ...session,
        accessToken: requiredString(data.access_token, "Zugang", 12000),
        refreshToken: requiredString(data.refresh_token, "Verlängerungszugang", 12000),
        expiresAt,
        refreshExpiresAt: expiresIn(data.refresh_token_expires_in, at),
        scopes: scopes(data.scope),
        issuedAt: at,
      };
      await identity(next);
      return next;
    },
    validate,
    async prepare(context) {
      validate(context.post, context.media);
      targetId(context);
      if (context.post.kind === "image") return { ready: true };
      if (!context.state.pinterestMediaId) {
        const data = await api("media", context.session, "POST", { media_type: "video" });
        if (
          !data.upload_parameters ||
          typeof data.upload_parameters !== "object" ||
          Array.isArray(data.upload_parameters)
        )
          throw new ConnectorError("Pinterest hat keine gültigen Upload-Parameter bestätigt.");
        const parameters: Record<string, string> = {};
        for (const [key, value] of Object.entries(data.upload_parameters)) {
          if (
            typeof value !== "string" ||
            value.length > 16000 ||
            !/^(Content-Type|key|policy|x-amz-[a-z-]+)$/.test(key)
          )
            throw new ConnectorError("Pinterest hat ungültige Upload-Parameter bestätigt.");
          parameters[key] = value;
        }
        if (!parameters.key || !parameters.policy || !parameters["x-amz-signature"])
          throw new ConnectorError("Die Pinterest-Uploadfreigabe ist unvollständig.");
        await save(context, {
          pinterestMediaId: id(data.media_id),
          pinterestUploadUrl: uploadUrl(data.upload_url),
          pinterestUploadParameters: parameters,
        });
      }
      if (context.state.pinterestUploaded !== true) {
        const parameters = context.state.pinterestUploadParameters;
        if (!parameters || typeof parameters !== "object" || Array.isArray(parameters))
          throw new ConnectorError("Die Pinterest-Uploadfreigabe fehlt.");
        const body = new FormData();
        for (const [key, value] of Object.entries(parameters)) {
          if (typeof value !== "string") throw new ConnectorError("Die Pinterest-Uploadfreigabe ist ungültig.");
          body.set(key, value);
        }
        body.set("file", new Blob([new Uint8Array(context.media!.bytes)], { type: "video/mp4" }), "video.mp4");
        const response = await providerFetch(options, uploadUrl(context.state.pinterestUploadUrl), {
          method: "POST",
          body,
        });
        if (!response.ok)
          throw new ConnectorError(
            "Pinterest hat den Video-Upload nicht bestätigt.",
            response.status >= 500 ? "transient" : "invalid",
          );
        await save(context, { pinterestUploaded: true });
      }
      return { ready: false, retryAfterMs: 60000 };
    },
    async poll(context) {
      validate(context.post, context.media);
      if (context.post.kind === "image") return { ready: true };
      const data = await api("media/" + id(context.state.pinterestMediaId), context.session);
      if (
        id(data.media_id) !== context.state.pinterestMediaId ||
        !["registered", "processing", "succeeded", "failed"].includes(data.status)
      )
        throw new ConnectorError("Pinterest hat keinen gültigen Videostatus bestätigt.");
      if (data.status === "failed") throw new ConnectorError("Pinterest konnte das Video nicht verarbeiten.");
      if (data.status === "succeeded") await save(context, { pinterestReady: true });
      return { ready: data.status === "succeeded", retryAfterMs: 60000 };
    },
    async publish(context) {
      validate(context.post, context.media);
      const board = targetId(context);
      if (context.post.kind === "reel" && context.state.pinterestReady !== true)
        throw new ConnectorError("Das Pinterest-Video ist noch nicht bereit.", "configuration");
      const media =
        context.post.kind === "image"
          ? {
              source_type: "image_base64",
              content_type: "image/jpeg",
              data: Buffer.from(context.media!.bytes).toString("base64"),
            }
          : { source_type: "video_id", media_id: id(context.state.pinterestMediaId), cover_image_key_frame_time: 0 };
      const data = await api(
        "pins",
        context.session,
        "POST",
        {
          board_id: board,
          title: context.post.providerOptions?.title ?? context.post.title,
          description: context.post.caption,
          alt_text: context.post.altText,
          ...(context.post.providerOptions?.link ? { link: context.post.providerOptions.link } : {}),
          media_source: media,
        },
        true,
      );
      let receipt: string;
      try {
        receipt = id(data.id);
      } catch {
        throw new ConnectorError("Die Pinterest-Veröffentlichung ist nicht eindeutig bestätigt.", "ambiguous");
      }
      if (data.board_id !== undefined && data.board_id !== board)
        throw new ConnectorError("Pinterest hat die Zielpinnwand nicht eindeutig bestätigt.", "ambiguous");
      await save(context, { pinterestPinId: receipt });
      return { outcome: "published", id: receipt };
    },
    async reconcile(context) {
      if (typeof context.state.pinterestPinId !== "string") return null;
      const data = await api("pins/" + id(context.state.pinterestPinId), context.session);
      return data.id === context.state.pinterestPinId && data.board_id === targetId(context)
        ? { outcome: "published", id: data.id }
        : null;
    },
  };
}
