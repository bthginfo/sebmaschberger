import { createHash } from "node:crypto";
import { blueskyLinkFacets } from "./bluesky-text";
import {
  ConnectorError,
  checkedUploadUrl,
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
  type ProviderStep,
  type JsonValue,
} from "./provider-contract";

const ENTRY = "https://bsky.social";
const VIDEO = "https://video.bsky.app";
const COLLECTION = "app.bsky.feed.post";
const object = (value: unknown): value is Record<string, any> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const hosted = (host: string) => host === "bsky.social" || host.endsWith(".host.bsky.network");
const now = (options: ProviderFactoryOptions) => options.now?.() ?? new Date().toISOString();
const handle = (value: unknown) =>
  typeof value === "string" &&
  value.length <= 253 &&
  /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(value) &&
  !value.endsWith(".invalid");
const did = (value: unknown) =>
  typeof value === "string" &&
  value.length <= 2048 &&
  (/^(did:plc:[a-z2-7]{24})$/.test(value) || /^did:web:[a-zA-Z0-9.-]+$/.test(value));
async function save(context: ProviderContext, state: ProviderState) {
  await context.checkpoint(state);
  context.state = state;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (object(value))
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map(key => JSON.stringify(key) + ":" + canonical(value[key]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
function pdsUrl(value: unknown) {
  const url = new URL(checkedUploadUrl(value, hosted));
  if (url.pathname !== "/" || url.search || url.hash)
    throw new ConnectorError("Bitte einen bestaetigten Bluesky-Server ohne Pfad verwenden.", "configuration");
  return url.origin;
}
function mapping(data: Record<string, any>, previous?: ProviderSession) {
  if (!did(data.did) || !handle(data.handle) || (previous && data.did !== previous.subject))
    throw new ConnectorError("Bluesky hat keine passende Kontoidentitaet bestaetigt.", "configuration");
  if (data.active === false || data.status)
    throw new ConnectorError("Das Bluesky-Konto ist derzeit nicht aktiv.", "permission");
  const doc = data.didDoc;
  if (
    !object(doc) ||
    doc.id !== data.did ||
    !Array.isArray(doc.alsoKnownAs) ||
    !doc.alsoKnownAs.includes("at://" + data.handle) ||
    !Array.isArray(doc.service)
  )
    throw new ConnectorError("Bluesky hat die Zuordnung von Handle und Konto nicht bestaetigt.", "configuration");
  const service = doc.service.find(
    (value: any) =>
      object(value) &&
      [data.did + "#atproto_pds", "#atproto_pds"].includes(value.id) &&
      value.type === "AtprotoPersonalDataServer",
  );
  if (!service) throw new ConnectorError("Bluesky hat keinen eigenen Kontoserver bestaetigt.", "configuration");
  return {
    did: data.did as string,
    handle: data.handle as string,
    pds: pdsUrl(service.serviceEndpoint),
    emailConfirmed: data.emailConfirmed === true,
  };
}
function pds(session: ProviderSession) {
  if (!did(session.subject))
    throw new ConnectorError("Die gespeicherte Bluesky-Kennung ist ungueltig.", "configuration");
  return pdsUrl(session.extra?.pds);
}
function validate(post: ProviderPost, media: ProviderMedia | null) {
  const graphemes = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(post.caption)).length;
  if (graphemes > 300 || new TextEncoder().encode(post.caption).length > 3000)
    throw new ConnectorError("Bluesky erlaubt bis zu 300 sichtbare Zeichen und 3000 UTF-8-Bytes.");
  if (post.kind === "text") {
    if (media || !post.caption.trim()) throw new ConnectorError("Bitte einen eigenen Text fuer Bluesky vorbereiten.");
    return;
  }
  if (
    !media ||
    !media.bytes.length ||
    media.bytes.length > 4 * 1024 * 1024 ||
    !Number.isInteger(media.width) ||
    !Number.isInteger(media.height) ||
    media.width < 1 ||
    media.height < 1
  )
    throw new ConnectorError("Bitte eigene vorbereitete Medien fuer Bluesky verwenden.");
  if (
    post.kind === "image" &&
    (media.mimeType !== "image/jpeg" || media.bytes.length > 2_000_000 || media.width > 4000 || media.height > 4000)
  )
    throw new ConnectorError("Bluesky-Bilder duerfen bis zu 2 MB und 4000 Pixel je Seite gross sein.");
  if (post.kind === "reel" && media.mimeType !== "video/mp4")
    throw new ConnectorError("Bluesky benoetigt ein vorbereitetes MP4-Video.");
}
function binding(context: ProviderContext) {
  return createHash("sha256")
    .update(
      canonical({
        key: context.key,
        id: context.post.id,
        generation: context.post.generation,
        did: context.target.id,
        kind: context.post.kind,
        caption: context.post.caption,
        alt: context.post.altText,
        media: context.media
          ? { sha256: context.media.sha256, width: context.media.width, height: context.media.height }
          : null,
      }),
    )
    .digest("hex");
}
function bound(context: ProviderContext) {
  pds(context.session);
  if (context.target.id !== context.session.subject || context.target.kind !== "profile")
    throw new ConnectorError("Der Bluesky-Zugang gehoert zu einem anderen Konto.", "configuration");
  if (context.state.blueskyBinding && context.state.blueskyBinding !== binding(context))
    throw new ConnectorError(
      "Der vorbereitete Bluesky-Beitrag gehoert zu einem anderen freigegebenen Stand.",
      "configuration",
    );
}
/** A stable TID is allocated once per approved delivery; retries never allocate a new record. */
function recordKey(context: ProviderContext) {
  const milliseconds = Date.parse(context.post.scheduledAt);
  if (!Number.isFinite(milliseconds) || milliseconds < 0)
    throw new ConnectorError("Der freigegebene Bluesky-Termin ist ungueltig.");
  const clock =
    createHash("sha256")
      .update(context.key + ":" + context.post.id + ":" + context.post.generation)
      .digest()
      .readUInt16BE(0) & 1023;
  let value = ((BigInt(milliseconds) * 1000n) << 10n) | BigInt(clock),
    key = "";
  const alphabet = "234567abcdefghijklmnopqrstuvwxyz";
  for (let index = 0; index < 13; index++) {
    key = alphabet[Number(value & 31n)] + key;
    value >>= 5n;
  }
  return key;
}
function blob(value: unknown, mime: "image/jpeg" | "video/mp4") {
  if (
    !object(value) ||
    value.$type !== "blob" ||
    !object(value.ref) ||
    typeof value.ref.$link !== "string" ||
    value.ref.$link.length > 256 ||
    !value.ref.$link ||
    value.mimeType !== mime ||
    !Number.isSafeInteger(value.size) ||
    value.size < 1 ||
    value.size > (mime === "image/jpeg" ? 2_000_000 : 300_000_000)
  )
    throw new ConnectorError("Bluesky hat keine passende Mediendatei bestaetigt.");
  return value as { [key: string]: JsonValue };
}

export function createBlueskyClient(options: ProviderFactoryOptions): ProviderClient {
  async function call(session: ProviderSession, method: string, body?: unknown) {
    return providerJson(
      await providerFetch(options, pds(session) + "/xrpc/" + method, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          Authorization: "Bearer " + session.accessToken,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      "Bluesky-Anfrage",
    );
  }
  function tokens(data: Record<string, any>, at: string, previous?: ProviderSession): ProviderSession {
    const identity = mapping(data, previous);
    return {
      accessToken: requiredString(data.accessJwt, "Zugang", 16384),
      refreshToken: requiredString(data.refreshJwt, "Erneuerung", 16384),
      subject: identity.did,
      scopes: [],
      issuedAt: at,
      expiresAt: new Date(Date.parse(at) + 10 * 60 * 1000).toISOString(),
      extra: { pds: identity.pds, handle: identity.handle, emailConfirmed: String(identity.emailConfirmed) },
    };
  }
  async function identity(session: ProviderSession) {
    const data = await call(session, "com.atproto.server.getSession");
    const account = mapping(data, session);
    if (account.pds !== pds(session))
      throw new ConnectorError("Das Bluesky-Konto ist umgezogen. Bitte erneut verbinden.", "expired");
    return account;
  }
  async function serviceAuth(context: ProviderContext, aud: string, lxm: string, long = false) {
    const query = new URLSearchParams({
      aud,
      lxm,
      ...(long ? { exp: String(Math.floor(Date.parse(context.now) / 1000) + 1800) } : {}),
    });
    const data = await call(context.session, "com.atproto.server.getServiceAuth?" + query.toString());
    return requiredString(data.token, "Dienstzugang", 16384);
  }
  async function freeze(context: ProviderContext) {
    const facets = blueskyLinkFacets(context.post.caption),
      record: Record<string, JsonValue> = {
        $type: COLLECTION,
        text: context.post.caption,
        createdAt: requiredString(context.state.blueskyCreatedAt, "Zeitpunkt", 100),
        ...(facets.length ? { facets } : {}),
      };
    if (context.post.kind === "image")
      record.embed = {
        $type: "app.bsky.embed.images",
        images: [
          {
            image: blob(context.state.blueskyBlob, "image/jpeg"),
            alt: context.post.altText,
            aspectRatio: { width: context.media!.width, height: context.media!.height },
          },
        ],
      };
    if (context.post.kind === "reel")
      record.embed = {
        $type: "app.bsky.embed.video",
        video: blob(context.state.blueskyBlob, "video/mp4"),
        alt: context.post.altText,
        aspectRatio: { width: context.media!.width, height: context.media!.height },
      };
    await save(context, { ...context.state, blueskyRecord: record });
    return { ready: true };
  }
  async function jobResponse(response: Response) {
    let raw: string;
    try {
      raw = await response.text();
    } catch {
      throw new ConnectorError("Der Bluesky-Videostatus konnte nicht gelesen werden.", "transient");
    }
    let data: any;
    try {
      if (raw.length > 1_000_000) throw new Error();
      data = JSON.parse(raw);
      if (!object(data)) throw new Error();
    } catch {
      throw new ConnectorError("Der Bluesky-Videostatus ist nicht eindeutig.");
    }
    const job = object(data.jobStatus) ? data.jobStatus : data;
    if (
      !response.ok &&
      !(
        response.status === 409 &&
        (data.error === "already_exists" || job.error === "already_exists") &&
        (job.blob || job.jobId)
      )
    )
      throw new ConnectorError(
        "Bluesky hat die Videoverarbeitung nicht bestaetigt.",
        response.status === 401
          ? "expired"
          : response.status === 429
            ? "quota"
            : response.status >= 500
              ? "transient"
              : "invalid",
      );
    return job;
  }
  async function acceptJob(context: ProviderContext, job: Record<string, any>) {
    if (job.did !== context.session.subject)
      throw new ConnectorError("Der Bluesky-Videostatus gehoert zu einem anderen Konto.", "permission");
    const id = requiredString(job.jobId, "Videoauftrag", 256);
    requiredString(job.state, "Videostatus", 100);
    await save(context, { ...context.state, blueskyVideoJob: id });
    if (job.blob) {
      await save(context, { ...context.state, blueskyBlob: blob(job.blob, "video/mp4") });
      return freeze(context);
    }
    if (job.state === "JOB_STATE_FAILED") throw new ConnectorError("Bluesky konnte das Video nicht verarbeiten.");
    return { ready: false, retryAfterMs: 3000 };
  }
  async function poll(context: ProviderContext): Promise<ProviderStep> {
    validate(context.post, context.media);
    bound(context);
    if (context.state.blueskyRecord) return { ready: true };
    if (context.state.blueskyBlob) return freeze(context);
    if (context.state.blueskyVideoJob) {
      const url =
        VIDEO +
        "/xrpc/app.bsky.video.getJobStatus?" +
        new URLSearchParams({ jobId: requiredString(context.state.blueskyVideoJob, "Videoauftrag", 256) });
      return acceptJob(context, await jobResponse(await providerFetch(options, url)));
    }
    return prepare(context);
  }
  async function prepare(context: ProviderContext): Promise<ProviderStep> {
    validate(context.post, context.media);
    bound(context);
    if (context.state.blueskyRecord) return { ready: true };
    if (!context.state.blueskyRkey)
      await save(context, {
        ...context.state,
        blueskyBinding: binding(context),
        blueskyRkey: recordKey(context),
        blueskyCreatedAt: context.now,
      });
    if (context.post.kind === "text") return freeze(context);
    if (context.state.blueskyBlob) return freeze(context);
    if (context.state.blueskyVideoJob) return poll(context);
    if (context.post.kind === "image") {
      await save(context, { ...context.state, blueskyMediaUploadStarted: true });
      const data = await providerJson(
        await providerFetch(options, pds(context.session) + "/xrpc/com.atproto.repo.uploadBlob", {
          method: "POST",
          headers: { Authorization: "Bearer " + context.session.accessToken, "Content-Type": "image/jpeg" },
          body: new Uint8Array(context.media!.bytes).buffer,
        }),
        "Bluesky-Bildupload",
      );
      await save(context, { ...context.state, blueskyBlob: blob(data.blob, "image/jpeg") });
      return freeze(context);
    }
    const account = await identity(context.session);
    if (!account.emailConfirmed)
      throw new ConnectorError(
        "Bitte die E-Mail-Adresse im Bluesky-Konto bestaetigen, bevor Videos hochgeladen werden.",
        "permission",
      );
    const limitToken = await serviceAuth(context, "did:web:video.bsky.app", "app.bsky.video.getUploadLimits");
    const limits = await providerJson(
      await providerFetch(options, VIDEO + "/xrpc/app.bsky.video.getUploadLimits", {
        headers: { Authorization: "Bearer " + limitToken },
      }),
      "Bluesky-Videolimit",
    );
    if (
      limits.canUpload !== true ||
      (typeof limits.remainingDailyVideos === "number" && limits.remainingDailyVideos < 1) ||
      (typeof limits.remainingDailyBytes === "number" && limits.remainingDailyBytes < context.media!.bytes.length)
    )
      throw new ConnectorError("Bluesky erlaubt aktuell keinen weiteren Videoupload. Bitte spaeter pruefen.", "quota");
    const token = await serviceAuth(
      context,
      "did:web:" + new URL(pds(context.session)).hostname,
      "com.atproto.repo.uploadBlob",
      true,
    );
    await save(context, { ...context.state, blueskyMediaUploadStarted: true });
    const url =
      VIDEO +
      "/xrpc/app.bsky.video.uploadVideo?" +
      new URLSearchParams({ did: context.session.subject, name: context.state.blueskyRkey + ".mp4" });
    return acceptJob(
      context,
      await jobResponse(
        await providerFetch(options, url, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "video/mp4",
            "Content-Length": String(context.media!.bytes.length),
          },
          body: new Uint8Array(context.media!.bytes).buffer,
        }),
      ),
    );
  }
  function frozen(context: ProviderContext) {
    bound(context);
    const value = context.state.blueskyRecord;
    if (!object(value))
      throw new ConnectorError("Der freigegebene Bluesky-Beitrag wurde nicht vollstaendig vorbereitet.");
    const record = value as { [key: string]: JsonValue };
    if (
      record.$type !== COLLECTION ||
      record.text !== context.post.caption ||
      record.createdAt !== context.state.blueskyCreatedAt
    )
      throw new ConnectorError("Der freigegebene Bluesky-Beitrag wurde nicht vollstaendig vorbereitet.");
    const key = requiredString(context.state.blueskyRkey, "Beitragskennung", 13);
    if (!/^[234567a-z]{13}$/.test(key) || key !== recordKey(context))
      throw new ConnectorError("Die Bluesky-Beitragskennung gehoert zu einem anderen Stand.", "configuration");
    return { record, key, uri: "at://" + context.target.id + "/" + COLLECTION + "/" + key };
  }
  async function reconcile(context: ProviderContext): Promise<ProviderReceipt | null> {
    if (!context.state.blueskyRecord) return null;
    const value = frozen(context),
      query = new URLSearchParams({ repo: context.target.id, collection: COLLECTION, rkey: value.key });
    const response = await providerFetch(options, pds(context.session) + "/xrpc/com.atproto.repo.getRecord?" + query);
    let data: any;
    try {
      const raw = await response.text();
      if (raw.length > 1_000_000) throw new Error();
      data = JSON.parse(raw);
      if (!object(data)) throw new Error();
    } catch {
      throw new ConnectorError("Der bestehende Bluesky-Beitrag konnte nicht bestaetigt werden.", "transient");
    }
    if (data.error === "RecordNotFound") return null;
    if (!response.ok || data.error)
      throw new ConnectorError(
        "Der bestehende Bluesky-Beitrag konnte nicht geprueft werden.",
        response.status === 401
          ? "expired"
          : response.status === 429
            ? "quota"
            : response.status >= 500
              ? "transient"
              : "invalid",
      );
    if (data.uri !== value.uri || canonical(data.value) !== canonical(value.record))
      throw new ConnectorError(
        "Unter der gespeicherten Bluesky-Kennung steht ein anderer Beitrag. Bitte manuell pruefen.",
        "ambiguous",
      );
    requiredString(data.cid, "Beitragssignatur", 256);
    return { outcome: "published", id: value.uri };
  }
  return {
    id: "bluesky",
    pkce: false,
    async login({ identifier, appPassword }) {
      const normalized = identifier.trim().replace(/^@/, "");
      if (!handle(normalized) && !did(normalized))
        throw new ConnectorError("Bitte Ihren Bluesky-Handle oder Ihre DID verwenden.", "configuration");
      if (!/^[a-zA-Z0-9]{4}(?:-[a-zA-Z0-9]{4}){3}$/.test(appPassword))
        throw new ConnectorError("Bitte ein eigenes Bluesky-App-Passwort verwenden.", "configuration");
      const data = await providerJson(
        await providerFetch(options, ENTRY + "/xrpc/com.atproto.server.createSession", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: normalized, password: appPassword }),
        }),
        "Bluesky-Anmeldung",
      );
      const session = tokens(data, now(options));
      if (
        did(normalized)
          ? session.subject !== normalized
          : session.extra?.handle.toLowerCase() !== normalized.toLowerCase()
      )
        throw new ConnectorError("Bluesky hat ein anderes Konto bestaetigt.", "configuration");
      return session;
    },
    async discover({ session }) {
      const account = await identity(session);
      return [
        {
          session,
          target: {
            id: account.did,
            label: account.handle,
            username: account.handle,
            kind: "profile",
            profileUrl: "https://bsky.app/profile/" + encodeURIComponent(account.did),
          },
        },
      ];
    },
    async check({ session, target }) {
      if (target.id !== session.subject || target.kind !== "profile")
        throw new ConnectorError("Bitte das bestaetigte Bluesky-Profil verwenden.", "configuration");
      const account = await identity(session);
      return {
        id: account.did,
        label: account.handle,
        username: account.handle,
        kind: "profile",
        profileUrl: "https://bsky.app/profile/" + encodeURIComponent(account.did),
      };
    },
    async refresh({ session }) {
      if (!session.refreshToken) throw new ConnectorError("Bitte Bluesky erneut verbinden.", "expired");
      let data: Record<string, any>;
      try {
        data = await providerJson(
          await providerFetch(options, pds(session) + "/xrpc/com.atproto.server.refreshSession", {
            method: "POST",
            headers: { Authorization: "Bearer " + session.refreshToken },
          }),
          "Bluesky-Erneuerung",
        );
      } catch (error) {
        if (error instanceof ConnectorError && error.kind === "invalid")
          throw new ConnectorError("Bitte Bluesky erneut verbinden.", "expired");
        throw error;
      }
      return tokens(data, now(options), session);
    },
    validate,
    prepare,
    poll,
    async publish(context) {
      validate(context.post, context.media);
      const value = frozen(context);
      if (context.state.blueskySendAttempted) {
        const receipt = await reconcile(context);
        if (receipt) return receipt;
        throw new ConnectorError(
          "Die Bluesky-Uebergabe wurde bereits begonnen. Bitte die gespeicherte Beitragskennung pruefen.",
          "ambiguous",
        );
      }
      await save(context, { ...context.state, blueskySendAttempted: true });
      const data = await providerJson(
        await providerFetch(
          options,
          pds(context.session) + "/xrpc/com.atproto.repo.createRecord",
          {
            method: "POST",
            headers: { Authorization: "Bearer " + context.session.accessToken, "Content-Type": "application/json" },
            body: JSON.stringify({
              repo: context.target.id,
              collection: COLLECTION,
              rkey: value.key,
              validate: true,
              record: value.record,
            }),
          },
          true,
        ),
        "Bluesky-Veroeffentlichung",
        true,
      );
      if (data.uri !== value.uri || typeof data.cid !== "string" || !data.cid)
        throw new ConnectorError(
          "Bluesky hat die Veroeffentlichung nicht eindeutig bestaetigt. Bitte die gespeicherte Beitragskennung pruefen.",
          "ambiguous",
        );
      return { outcome: "published", id: value.uri };
    },
    reconcile,
  };
}
