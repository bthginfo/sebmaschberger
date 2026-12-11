import {
  ConnectorError,
  checkedUploadUrl,
  expiresIn,
  providerFetch,
  providerJson,
  requiredString,
  type ProviderClient,
  type ProviderContext,
  type ProviderFactoryOptions,
  type ProviderMedia,
  type ProviderPost,
  type ProviderReceipt,
  type ProviderSession,
  type ProviderState,
} from "./provider-contract";

const API = "https://www.googleapis.com/youtube/v3/";
const TOKEN = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
const PENDING = "youtube:unselected";
const now = (options: ProviderFactoryOptions) => options.now?.() ?? new Date().toISOString();
const title = (post: ProviderPost) => post.providerOptions?.title ?? post.title;
const category = (post: ProviderPost) => post.providerOptions?.categoryId ?? "22";
async function save(context: ProviderContext, state: ProviderState) {
  await context.checkpoint(state);
  context.state = state;
}
function uploadUrl(value: unknown) {
  const url = checkedUploadUrl(value, host => host === "www.googleapis.com");
  if (new URL(url).pathname !== "/upload/youtube/v3/videos")
    throw new ConnectorError("Google hat keine passende Video-Upload-Adresse bestaetigt.");
  return url;
}
async function oauthJson(response: Response) {
  let raw: string;
  try {
    raw = await response.text();
  } catch {
    throw new ConnectorError("Die Google-Anmeldung konnte nicht bestaetigt werden.", "transient");
  }
  let data: Record<string, any>;
  try {
    if (raw.length > 1_000_000) throw new Error();
    data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
  } catch {
    throw new ConnectorError("Die Google-Anmeldung ist nicht eindeutig.");
  }
  if (!response.ok || data.error) {
    const kind =
      data.error === "invalid_grant"
        ? "expired"
        : ["invalid_client", "unauthorized_client"].includes(data.error)
          ? "configuration"
          : ["access_denied", "invalid_scope"].includes(data.error) || response.status === 403
            ? "permission"
            : response.status === 401
              ? "expired"
              : response.status === 429
                ? "quota"
                : response.status >= 500
                  ? "transient"
                  : "invalid";
    throw new ConnectorError(
      "Google hat den Zugang nicht bestaetigt. Bitte die App-Einstellungen pruefen oder erneut verbinden.",
      kind,
    );
  }
  return data;
}
function validate(post: ProviderPost, media: ProviderMedia | null) {
  if (
    post.kind !== "reel" ||
    !media ||
    media.mimeType !== "video/mp4" ||
    !media.bytes.length ||
    media.bytes.length > 4 * 1024 * 1024
  )
    throw new ConnectorError("YouTube benoetigt ein eigenes vorbereitetes MP4-Video.");
  if (typeof post.providerOptions?.madeForKids !== "boolean")
    throw new ConnectorError("Bitte ausdruecklich angeben, ob das Video fuer Kinder bestimmt ist.", "configuration");
  if (
    !title(post).trim() ||
    title(post).length > 100 ||
    /[<>]/.test(title(post)) ||
    new TextEncoder().encode(post.caption).length > 5000 ||
    /[<>]/.test(post.caption) ||
    !/^\d{1,3}$/.test(category(post))
  )
    throw new ConnectorError("Bitte YouTube-Titel (bis 100 Zeichen), Beschreibung und Kategorie pruefen.");
}
function bound(context: ProviderContext) {
  if (context.session.subject !== context.target.id || context.target.kind !== "channel")
    throw new ConnectorError("Der YouTube-Zugang gehoert zu einem anderen Kanal.", "configuration");
  if (
    (context.state.youtubeTarget && context.state.youtubeTarget !== context.target.id) ||
    (context.state.youtubeMediaHash && context.state.youtubeMediaHash !== context.media?.sha256)
  )
    throw new ConnectorError("Der YouTube-Upload gehoert zu einem anderen freigegebenen Stand.", "configuration");
}

export function createYoutubeClient(options: ProviderFactoryOptions): ProviderClient {
  async function call(path: string, session: ProviderSession, init: RequestInit = {}, final = false) {
    return providerJson(
      await providerFetch(
        options,
        API + path,
        { ...init, headers: { Authorization: "Bearer " + session.accessToken, ...init.headers } },
        final,
      ),
      "YouTube-Anfrage",
      final,
    );
  }
  function tokens(data: Record<string, any>, at: string, previous?: ProviderSession): ProviderSession {
    const scopes = typeof data.scope === "string" ? data.scope.split(/\s+/).filter(Boolean) : (previous?.scopes ?? []);
    if (!scopes.includes(SCOPE))
      throw new ConnectorError(
        "Bitte die YouTube-Verwaltung fuer die geplante Veroeffentlichung erlauben.",
        "permission",
      );
    const expiresAt = expiresIn(data.expires_in, at);
    if (!expiresAt) throw new ConnectorError("Google hat keine gueltige Zugangsdauer bestaetigt.", "expired");
    const refreshToken =
      data.refresh_token === undefined
        ? previous?.refreshToken
        : requiredString(data.refresh_token, "Erneuerung", 8192);
    const refreshExpiresAt =
      data.refresh_token_expires_in === undefined
        ? previous?.refreshExpiresAt
        : expiresIn(data.refresh_token_expires_in, at);
    if (data.refresh_token_expires_in !== undefined && !refreshExpiresAt)
      throw new ConnectorError("Google hat keine gültige Dauer für die Zugangserneuerung bestätigt.", "expired");
    return {
      accessToken: requiredString(data.access_token, "Zugang", 8192),
      ...(refreshToken ? { refreshToken } : {}),
      ...(refreshExpiresAt ? { refreshExpiresAt } : {}),
      subject: previous?.subject ?? PENDING,
      scopes,
      expiresAt,
      issuedAt: at,
    };
  }
  async function channels(session: ProviderSession) {
    const data = await call("channels?part=id,snippet&mine=true&maxResults=50", session);
    if (!Array.isArray(data.items) || !data.items.length)
      throw new ConnectorError("Google hat keinen eigenen YouTube-Kanal bestaetigt.", "configuration");
    return data.items.map((item: any) => ({
      id: requiredString(item.id, "Kanal", 128),
      label: typeof item.snippet?.title === "string" ? item.snippet.title.slice(0, 100) : "YouTube",
      kind: "channel" as const,
      profileUrl: "https://www.youtube.com/channel/" + encodeURIComponent(requiredString(item.id, "Kanal", 128)),
    }));
  }
  async function video(context: ProviderContext) {
    bound(context);
    const id = requiredString(context.state.youtubeVideoId, "Video", 128),
      data = await call("videos?part=snippet,status,processingDetails&id=" + encodeURIComponent(id), context.session),
      item = Array.isArray(data.items) ? data.items.find((value: any) => value.id === id) : null;
    if (!item) throw new ConnectorError("Das vorbereitete YouTube-Video konnte nicht bestaetigt werden.");
    if (item.snippet?.channelId !== context.target.id)
      throw new ConnectorError("Das YouTube-Video gehoert zu einem anderen Kanal.", "permission");
    if (
      item.snippet.title !== title(context.post) ||
      item.snippet.description !== context.post.caption ||
      String(item.snippet.categoryId) !== category(context.post)
    )
      throw new ConnectorError("Die YouTube-Metadaten wurden ausserhalb dieses freigegebenen Stands geaendert.");
    return item;
  }
  async function acceptUpload(context: ProviderContext, response: Response) {
    const data = await providerJson(response, "Privater YouTube-Upload");
    let id: string;
    try {
      id = requiredString(data.id, "Video", 128);
    } catch {
      throw new ConnectorError(
        "Der private YouTube-Upload ist noch nicht eindeutig bestaetigt. Bitte den bestehenden Upload pruefen.",
        "ambiguous",
      );
    }
    await save(context, { ...context.state, youtubeVideoId: id, youtubePrivateUploaded: true });
    if (data.snippet?.channelId !== context.target.id)
      throw new ConnectorError("YouTube hat den Upload nicht fuer den ausgewaehlten Kanal bestaetigt.", "permission");
  }
  async function upload(context: ProviderContext) {
    const media = context.media!,
      url = uploadUrl(context.state.youtubeUploadUrl);
    let offset = 0;
    if (context.state.youtubeUploadAttempted) {
      const probe = await providerFetch(options, url, {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + context.session.accessToken,
          "Content-Length": "0",
          "Content-Range": "bytes */" + media.bytes.length,
        },
      });
      if (probe.status === 200 || probe.status === 201) {
        await acceptUpload(context, probe);
        return;
      }
      if (probe.status === 404)
        throw new ConnectorError(
          "Der bestehende YouTube-Upload ist abgelaufen. Bitte vor einem neuen Upload in YouTube pruefen.",
          "ambiguous",
        );
      if (probe.status !== 308) {
        await providerJson(probe, "YouTube-Uploadstatus");
        throw new ConnectorError("Der YouTube-Uploadstatus ist nicht eindeutig.");
      }
      const range = probe.headers.get("Range");
      if (range) {
        const match = /^bytes=0-(\d+)$/.exec(range);
        if (!match) throw new ConnectorError("YouTube hat keinen gueltigen Uploadfortschritt bestaetigt.");
        offset = Number(match[1]) + 1;
        if (!Number.isSafeInteger(offset) || offset > media.bytes.length)
          throw new ConnectorError("Der YouTube-Uploadfortschritt ist ungueltig.");
      }
      if (offset === media.bytes.length) return;
    }
    await save(context, { ...context.state, youtubeUploadAttempted: true });
    const response = await providerFetch(options, url, {
      method: "PUT",
      headers: {
        Authorization: "Bearer " + context.session.accessToken,
        "Content-Type": "video/mp4",
        "Content-Length": String(media.bytes.length - offset),
        "Content-Range": `bytes ${offset}-${media.bytes.length - 1}/${media.bytes.length}`,
      },
      body: new Uint8Array(media.bytes.subarray(offset)).buffer,
    });
    if (response.status === 308) return;
    await acceptUpload(context, response);
  }
  async function prepared(context: ProviderContext) {
    validate(context.post, context.media);
    bound(context);
    if (!context.state.youtubeVideoId) {
      await upload(context);
      return { ready: false, retryAfterMs: 3000 };
    }
    const item = await video(context),
      state = item.status?.uploadStatus,
      processing = item.processingDetails?.processingStatus;
    if (["failed", "rejected", "deleted"].includes(state) || processing === "failed")
      throw new ConnectorError("YouTube konnte das private Video nicht verarbeiten.");
    if (item.status?.privacyStatus !== "private" || item.status?.publishAt)
      throw new ConnectorError("Das YouTube-Video ist nicht mehr ausschliesslich privat vorbereitet.");
    return processing === "succeeded" || state === "processed" ? { ready: true } : { ready: false, retryAfterMs: 5000 };
  }
  async function reconcile(context: ProviderContext): Promise<ProviderReceipt | null> {
    if (!context.state.youtubeVideoId) return null;
    const item = await video(context);
    return item.status?.privacyStatus === "public" ? { outcome: "published", id: item.id } : null;
  }
  return {
    id: "youtube",
    pkce: true,
    authorization({ app, redirectUri, state, challenge }) {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: app.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: SCOPE,
        access_type: "offline",
        prompt: "consent",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      }).toString();
      return url.toString();
    },
    async exchange({ app, redirectUri, code, verifier }) {
      const data = await oauthJson(
        await providerFetch(options, TOKEN, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: app.clientId,
            client_secret: app.clientSecret,
            code,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
            code_verifier: verifier,
          }),
        }),
      );
      return tokens(data, now(options));
    },
    async discover({ session }) {
      return (await channels(session)).map(target => ({ target, session: { ...session, subject: target.id } }));
    },
    async check({ session, target }) {
      if (session.subject !== target.id || target.kind !== "channel")
        throw new ConnectorError("Bitte den bestaetigten YouTube-Kanal verwenden.", "configuration");
      const found = (await channels(session)).find(value => value.id === target.id);
      if (!found)
        throw new ConnectorError("Dieser YouTube-Kanal ist nicht mehr fuer den Zugang freigegeben.", "permission");
      return found;
    },
    async refresh({ app, session }) {
      if (!session.refreshToken)
        throw new ConnectorError("Bitte Google erneut mit Offline-Zugriff verbinden.", "expired");
      const data = await oauthJson(
        await providerFetch(options, TOKEN, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: app.clientId,
            client_secret: app.clientSecret,
            refresh_token: session.refreshToken,
            grant_type: "refresh_token",
          }),
        }),
      );
      const next = tokens(data, now(options), session);
      if (session.subject !== PENDING && !(await channels(next)).some(target => target.id === session.subject))
        throw new ConnectorError("Der erneuerte Google-Zugang gehoert nicht zum gespeicherten Kanal.", "permission");
      return next;
    },
    validate,
    async prepare(context) {
      validate(context.post, context.media);
      bound(context);
      if (context.state.youtubeVideoId) return prepared(context);
      if (!context.state.youtubeUploadUrl) {
        const response = await providerFetch(
          options,
          "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + context.session.accessToken,
              "Content-Type": "application/json; charset=UTF-8",
              "X-Upload-Content-Length": String(context.media!.bytes.length),
              "X-Upload-Content-Type": "video/mp4",
            },
            body: JSON.stringify({
              snippet: {
                title: title(context.post),
                description: context.post.caption,
                categoryId: category(context.post),
              },
              status: { privacyStatus: "private", selfDeclaredMadeForKids: context.post.providerOptions!.madeForKids },
            }),
          },
        );
        if (!response.ok) await providerJson(response, "Privater YouTube-Upload");
        const url = uploadUrl(response.headers.get("Location"));
        await save(context, {
          ...context.state,
          youtubeUploadUrl: url,
          youtubeTarget: context.target.id,
          youtubeMediaHash: context.media!.sha256,
        });
      }
      return prepared(context);
    },
    poll: prepared,
    async publish(context) {
      validate(context.post, context.media);
      bound(context);
      if (context.state.youtubeVisibilityAttempted) {
        const receipt = await reconcile(context);
        if (receipt) return receipt;
        throw new ConnectorError(
          "Die Sichtbarkeit wurde bereits angefragt. Bitte den bestehenden YouTube-Status pruefen.",
          "ambiguous",
        );
      }
      const item = await video(context);
      if (
        item.status?.privacyStatus !== "private" ||
        item.status?.publishAt ||
        item.processingDetails?.processingStatus === "failed" ||
        (item.status?.uploadStatus !== "processed" && item.processingDetails?.processingStatus !== "succeeded")
      )
        throw new ConnectorError("YouTube hat kein fertig verarbeitetes privates Video bestaetigt.");
      const status: Record<string, unknown> = {
        privacyStatus: "public",
        selfDeclaredMadeForKids: context.post.providerOptions!.madeForKids,
      };
      for (const key of ["embeddable", "license", "publicStatsViewable", "containsSyntheticMedia"])
        if (item.status[key] !== undefined) status[key] = item.status[key];
      await save(context, { ...context.state, youtubeVisibilityAttempted: true });
      const data = await call(
        "videos?part=status",
        context.session,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, status }),
        },
        true,
      );
      if (data.id !== item.id || data.status?.privacyStatus !== "public")
        throw new ConnectorError(
          "Die YouTube-Sichtbarkeit wurde nicht eindeutig bestaetigt. Bitte den bestehenden Video-Status pruefen.",
          "ambiguous",
        );
      return { outcome: "published", id: item.id };
    },
    reconcile,
  };
}
