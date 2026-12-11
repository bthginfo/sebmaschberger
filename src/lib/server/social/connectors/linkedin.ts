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

const API = "https://api.linkedin.com/",
  VERSION = "202610",
  BASE_SCOPES = ["openid", "profile", "w_member_social"];
const OPTIONAL_SCOPES = [
  "r_organization_admin",
  "rw_organization_admin",
  "w_organization_social",
  "r_organization_social",
];
const person = (value: unknown) => {
  const result = requiredString(value, "Profilkennung", 150);
  if (!/^[A-Za-z0-9_-]+$/.test(result)) throw new ConnectorError("LinkedIn hat keine gültige Profilkennung bestätigt.");
  return "urn:li:person:" + result;
};
const urn = (value: unknown, type: "image" | "video" | "organization" | "post") => {
  const result = requiredString(value, "LinkedIn-Kennung", 250),
    pattern =
      type === "post"
        ? /^urn:li:(?:share|ugcPost):[A-Za-z0-9_-]+$/
        : new RegExp("^urn:li:" + type + ":[A-Za-z0-9_-]+$");
  if (!pattern.test(result)) throw new ConnectorError("LinkedIn hat keine gültige Kennung bestätigt.");
  return result;
};
const uploadUrl = (value: unknown) =>
  checkedUploadUrl(value, host => host === "www.linkedin.com" || host === "api.linkedin.com");
function validate(post: ProviderPost, media: ProviderMedia | null) {
  if (
    typeof post.caption !== "string" ||
    [...post.caption].length > 3000 ||
    typeof post.altText !== "string" ||
    post.altText.length > 4086
  )
    throw new ConnectorError("Text oder Bildbeschreibung ist für LinkedIn zu lang.");
  if (post.providerOptions?.link) {
    let link: URL;
    try {
      link = new URL(post.providerOptions.link);
    } catch {
      throw new ConnectorError("Der LinkedIn-Ziellink ist ungültig.");
    }
    if (link.protocol !== "https:" || link.username || link.password || post.providerOptions.link.length > 2048)
      throw new ConnectorError("LinkedIn benötigt einen gültigen HTTPS-Ziellink.");
  }
  if (post.kind === "text") {
    if (!post.caption.trim()) throw new ConnectorError("Bitte einen Text für LinkedIn ergänzen.");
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
    media.width * media.height >= 36152320
  )
    throw new ConnectorError("Die geprüfte LinkedIn-Mediendatei fehlt oder ist zu groß.");
  if (post.kind === "image" && media.mimeType !== "image/jpeg")
    throw new ConnectorError("LinkedIn-Bilder müssen als JPEG vorbereitet sein.");
  if (
    post.kind === "reel" &&
    (media.mimeType !== "video/mp4" ||
      !media.durationMs ||
      media.durationMs < 3000 ||
      media.durationMs > 90000 ||
      media.bytes.length < 75000)
  )
    throw new ConnectorError("LinkedIn benötigt ein MP4 mit mindestens 75 KB und 3 bis 90 Sekunden.");
  if (!["image", "reel"].includes(post.kind))
    throw new ConnectorError("Dieses LinkedIn-Format wird nicht unterstützt.");
  const title = post.providerOptions?.title ?? post.title;
  if (typeof title !== "string" || title.length > 400)
    throw new ConnectorError("Der LinkedIn-Medientitel ist zu lang.");
}
export function createLinkedinClient(options: ProviderFactoryOptions): ProviderClient {
  const now = () => options.now?.() ?? new Date().toISOString();
  async function json(response: Response, final = false) {
    let data: Record<string, any>;
    try {
      data = await providerJson(response, "Die LinkedIn-Anfrage", final);
    } catch (error) {
      if (error instanceof ConnectorError) throw error;
      throw new ConnectorError("Die LinkedIn-Antwort ist nicht eindeutig.", final ? "ambiguous" : "invalid");
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new ConnectorError("LinkedIn hat keine gültige Antwort bestätigt.", final ? "ambiguous" : "invalid");
    return data;
  }
  async function api(path: string, session: ProviderSession, method = "GET", body?: unknown, final = false) {
    return json(
      await providerFetch(
        options,
        API + path,
        {
          method,
          headers: {
            ...bearer(session),
            "Linkedin-Version": VERSION,
            "X-Restli-Protocol-Version": "2.0.0",
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        },
        final,
      ),
      final,
    );
  }
  async function form(path: string, fields: Record<string, string>) {
    return json(
      await providerFetch(options, "https://www.linkedin.com/oauth/v2/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(fields),
      }),
    );
  }
  async function inspected(app: { clientId: string; clientSecret: string }, session: ProviderSession) {
    const data = await form("introspectToken", {
      client_id: app.clientId,
      client_secret: app.clientSecret,
      token: session.accessToken,
    });
    if (data.active !== true) throw new ConnectorError("Der LinkedIn-Zugang ist nicht mehr gültig.", "expired");
    if (data.client_id && data.client_id !== app.clientId)
      throw new ConnectorError("Der LinkedIn-Zugang gehört zu einer anderen App.", "configuration");
    if (typeof data.scope !== "string")
      throw new ConnectorError("LinkedIn hat keine gültigen Berechtigungen bestätigt.", "permission");
    return { data, scopes: data.scope.split(/[\s,]+/).filter(Boolean) };
  }
  async function currentProfile(session: ProviderSession) {
    const data = await api("v2/userinfo", session),
      author = person(data.sub);
    if (author !== session.subject)
      throw new ConnectorError("Der LinkedIn-Zugang gehört zu einem anderen Profil.", "configuration");
    return { id: author, label: requiredString(data.name, "Profilnamen", 300), kind: "profile" as const };
  }
  async function organizations(session: ProviderSession) {
    const results: { id: string; role: string }[] = [];
    for (let start = 0; start < 2000; start += 100) {
      const data = await api("rest/organizationAcls?q=roleAssignee&state=APPROVED&count=100&start=" + start, session);
      if (!Array.isArray(data.elements))
        throw new ConnectorError("LinkedIn hat keine gültige Unternehmensliste bestätigt.");
      for (const row of data.elements) {
        if (
          row &&
          row.state === "APPROVED" &&
          ["ADMINISTRATOR", "CONTENT_ADMINISTRATOR", "CONTENT_ADMIN"].includes(row.role) &&
          row.roleAssignee === session.subject
        )
          results.push({ id: urn(row.organization, "organization"), role: row.role });
      }
      if (data.elements.length < 100) break;
      if (start === 1900) throw new ConnectorError("Die LinkedIn-Unternehmensliste ist nicht vollständig prüfbar.");
    }
    return results;
  }
  function targetAllowed(session: ProviderSession, target: ConnectorTarget) {
    if (target.kind === "profile" && target.id === session.subject && /^urn:li:person:[A-Za-z0-9_-]+$/.test(target.id))
      return;
    if (target.kind === "organization") {
      urn(target.id, "organization");
      return;
    }
    throw new ConnectorError("Bitte ein autorisiertes LinkedIn-Profil oder Unternehmen auswählen.", "configuration");
  }
  async function save(context: ProviderContext, patch: ProviderState) {
    await context.checkpoint({ ...context.state, ...patch });
  }
  async function mediaStatus(context: ProviderContext) {
    const type = context.post.kind === "image" ? "images" : "videos",
      mediaId = urn(context.state.linkedinMediaId, context.post.kind === "image" ? "image" : "video"),
      data = await api("rest/" + type + "/" + encodeURIComponent(mediaId), context.session);
    if (data.id !== undefined && data.id !== mediaId)
      throw new ConnectorError("LinkedIn hat einen anderen Medienstatus zurückgegeben.");
    return data;
  }
  return {
    id: "linkedin",
    pkce: false,
    authorization(input) {
      const extra = input.app.scopes ?? [],
        scopes = [...BASE_SCOPES, ...extra.filter(scope => OPTIONAL_SCOPES.includes(scope))];
      const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
      for (const [key, value] of Object.entries({
        client_id: input.app.clientId,
        redirect_uri: input.redirectUri,
        state: input.state,
        response_type: "code",
        scope: [...new Set(scopes)].join(" "),
      }))
        url.searchParams.set(key, value);
      return url.toString();
    },
    async exchange(input) {
      const data = await form("accessToken", {
          grant_type: "authorization_code",
          client_id: input.app.clientId,
          client_secret: input.app.clientSecret,
          redirect_uri: input.redirectUri,
          code: input.code,
        }),
        at = now(),
        expiresAt = expiresIn(data.expires_in, at);
      if (!expiresAt) throw new ConnectorError("LinkedIn hat keine gültige Zugangsdauer bestätigt.");
      const session: ProviderSession = {
        accessToken: requiredString(data.access_token, "Zugang", 12000),
        expiresAt,
        issuedAt: at,
        subject: "",
        scopes: [],
        ...(typeof data.refresh_token === "string"
          ? {
              refreshToken: requiredString(data.refresh_token, "Verlängerungszugang", 12000),
              refreshExpiresAt: expiresIn(data.refresh_token_expires_in, at),
            }
          : {}),
      };
      const checked = await inspected(input.app, session),
        profile = await api("v2/userinfo", session);
      if (!checked.scopes.includes("openid") || !checked.scopes.includes("profile"))
        throw new ConnectorError("Die LinkedIn-Profilrechte fehlen.", "permission");
      return { ...session, subject: person(profile.sub), scopes: checked.scopes };
    },
    async discover({ app, session }) {
      const checked = await inspected(app, session),
        profile = await currentProfile(session),
        accounts: Awaited<ReturnType<ProviderClient["discover"]>> = [];
      if (checked.scopes.includes("w_member_social"))
        accounts.push({ target: profile, session: { ...session, scopes: checked.scopes } });
      if (
        checked.scopes.includes("w_organization_social") &&
        checked.scopes.some(scope => scope === "r_organization_admin" || scope === "rw_organization_admin")
      )
        for (const org of await organizations(session)) {
          const data = await api("rest/organizations/" + org.id.split(":").at(-1), session);
          accounts.push({
            target: {
              id: org.id,
              kind: "organization",
              label: requiredString(data.localizedName, "Unternehmensnamen", 300),
            },
            session: { ...session, scopes: checked.scopes },
          });
        }
      return accounts;
    },
    async check({ app, session, target }) {
      targetAllowed(session, target);
      const checked = await inspected(app, session);
      await currentProfile(session);
      if (target.kind === "profile") {
        if (!checked.scopes.includes("w_member_social"))
          throw new ConnectorError("Das LinkedIn-Veröffentlichungsrecht fehlt.", "permission");
        return currentProfile(session);
      }
      if (
        !checked.scopes.includes("w_organization_social") ||
        !checked.scopes.some(scope => scope === "r_organization_admin" || scope === "rw_organization_admin")
      )
        throw new ConnectorError("Die LinkedIn-Unternehmensrechte fehlen.", "permission");
      if (!(await organizations(session)).some(org => org.id === target.id))
        throw new ConnectorError("Für dieses LinkedIn-Unternehmen fehlt eine freigegebene Inhaltsrolle.", "permission");
      const data = await api("rest/organizations/" + target.id.split(":").at(-1), session);
      return {
        id: target.id,
        kind: "organization",
        label: requiredString(data.localizedName, "Unternehmensnamen", 300),
      };
    },
    async refresh({ app, session }) {
      if (!session.refreshToken)
        throw new ConnectorError("Dieser LinkedIn-Zugang muss erneut autorisiert werden.", "expired");
      if (session.refreshExpiresAt && Date.parse(session.refreshExpiresAt) <= Date.parse(now()))
        throw new ConnectorError("Der LinkedIn-Verlängerungszugang ist abgelaufen.", "expired");
      const data = await form("accessToken", {
          grant_type: "refresh_token",
          client_id: app.clientId,
          client_secret: app.clientSecret,
          refresh_token: session.refreshToken,
        }),
        at = now(),
        expiresAt = expiresIn(data.expires_in, at);
      if (!expiresAt) throw new ConnectorError("LinkedIn hat keine gültige Zugangsdauer bestätigt.");
      const next = {
        ...session,
        accessToken: requiredString(data.access_token, "Zugang", 12000),
        expiresAt,
        issuedAt: at,
        ...(typeof data.refresh_token === "string"
          ? { refreshToken: requiredString(data.refresh_token, "Verlängerungszugang", 12000) }
          : {}),
        ...(typeof data.refresh_token_expires_in === "number"
          ? { refreshExpiresAt: expiresIn(data.refresh_token_expires_in, at) }
          : {}),
      };
      const checked = await inspected(app, next);
      await currentProfile(next);
      return { ...next, scopes: checked.scopes };
    },
    validate,
    async prepare(context) {
      validate(context.post, context.media);
      targetAllowed(context.session, context.target);
      if (context.post.kind === "text") return { ready: true };
      if (!context.state.linkedinMediaId) {
        const video = context.post.kind === "reel",
          result = await api(
            "rest/" + (video ? "videos" : "images") + "?action=initializeUpload",
            context.session,
            "POST",
            {
              initializeUploadRequest: {
                owner: context.target.id,
                ...(video
                  ? { fileSizeBytes: context.media!.bytes.length, uploadCaptions: false, uploadThumbnail: false }
                  : {}),
              },
            },
          ),
          value = result.value;
        if (!value || typeof value !== "object")
          throw new ConnectorError("LinkedIn hat keinen gültigen Medien-Upload bestätigt.");
        if (video) {
          if (
            !Array.isArray(value.uploadInstructions) ||
            !value.uploadInstructions.length ||
            value.uploadInstructions.length > 10
          )
            throw new ConnectorError("LinkedIn hat keine gültigen Video-Teile bestätigt.");
          let offset = 0;
          const instructions = value.uploadInstructions.map((part: any, index: number) => {
            if (
              !part ||
              !Number.isSafeInteger(part.firstByte) ||
              !Number.isSafeInteger(part.lastByte) ||
              part.firstByte !== offset ||
              part.firstByte >= context.media!.bytes.length ||
              part.lastByte < part.firstByte ||
              (index < value.uploadInstructions.length - 1 && part.lastByte >= context.media!.bytes.length)
            )
              throw new ConnectorError("LinkedIn hat ungültige Video-Teilbereiche bestätigt.");
            const lastByte = Math.min(part.lastByte, context.media!.bytes.length - 1);
            offset = lastByte + 1;
            return { uploadUrl: uploadUrl(part.uploadUrl), firstByte: part.firstByte, lastByte };
          });
          if (offset !== context.media!.bytes.length)
            throw new ConnectorError("Die LinkedIn-Video-Teile decken die Datei nicht vollständig ab.");
          if (typeof value.uploadToken !== "string" || value.uploadToken.length > 8000)
            throw new ConnectorError("LinkedIn hat keinen gültigen Video-Uploadzugang bestätigt.");
          await save(context, {
            linkedinMediaId: urn(value.video, "video"),
            linkedinUploadToken: value.uploadToken,
            linkedinUploadInstructions: instructions,
            linkedinPartIds: [],
            linkedinUploadExpiresAt: typeof value.uploadUrlsExpireAt === "number" ? value.uploadUrlsExpireAt : null,
          });
        } else
          await save(context, {
            linkedinMediaId: urn(value.image, "image"),
            linkedinUploadUrl: uploadUrl(value.uploadUrl),
            linkedinUploadExpiresAt: typeof value.uploadUrlExpiresAt === "number" ? value.uploadUrlExpiresAt : null,
          });
      }
      if (
        typeof context.state.linkedinUploadExpiresAt === "number" &&
        context.state.linkedinUploadExpiresAt <= Date.parse(context.now)
      )
        throw new ConnectorError("Die LinkedIn-Uploadadresse ist abgelaufen. Bitte neu vorbereiten.");
      if (context.post.kind === "image") {
        if (context.state.linkedinUploaded !== true) {
          const response = await providerFetch(options, uploadUrl(context.state.linkedinUploadUrl), {
            method: "PUT",
            headers: { ...bearer(context.session), "Content-Type": "image/jpeg" },
            body: context.media!.bytes as BodyInit,
          });
          if (!response.ok) await json(response);
          await save(context, { linkedinUploaded: true });
        }
        return {
          ready:
            context.target.kind === "profile" &&
            !context.session.scopes.some(scope => ["rw_ads", "w_power_creators"].includes(scope)),
          retryAfterMs: 60000,
        };
      }
      const instructions = context.state.linkedinUploadInstructions;
      if (!Array.isArray(instructions)) throw new ConnectorError("Die vorbereiteten LinkedIn-Video-Teile fehlen.");
      let partIds = Array.isArray(context.state.linkedinPartIds) ? [...context.state.linkedinPartIds] : [];
      for (let index = partIds.length; index < instructions.length; index++) {
        const part = instructions[index];
        if (
          !part ||
          typeof part !== "object" ||
          Array.isArray(part) ||
          typeof part.firstByte !== "number" ||
          typeof part.lastByte !== "number"
        )
          throw new ConnectorError("Ein LinkedIn-Video-Teil ist ungültig.");
        const response = await providerFetch(options, uploadUrl(part.uploadUrl), {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: context.media!.bytes.slice(part.firstByte, part.lastByte + 1) as BodyInit,
        });
        if (!response.ok) await json(response);
        partIds = [...partIds, requiredString(response.headers.get("etag"), "Video-Teilbestätigung", 8000)];
        await save(context, { linkedinPartIds: partIds });
      }
      if (context.state.linkedinFinalized !== true) {
        await save(context, { linkedinFinalizing: true });
        await api("rest/videos?action=finalizeUpload", context.session, "POST", {
          finalizeUploadRequest: {
            video: urn(context.state.linkedinMediaId, "video"),
            uploadToken: context.state.linkedinUploadToken,
            uploadedPartIds: partIds,
          },
        });
        await save(context, { linkedinFinalized: true });
      }
      return { ready: false, retryAfterMs: 60000 };
    },
    async poll(context) {
      validate(context.post, context.media);
      if (context.post.kind === "text") return { ready: true };
      if (
        context.post.kind === "image" &&
        context.target.kind === "profile" &&
        !context.session.scopes.some(scope => ["rw_ads", "w_power_creators"].includes(scope))
      )
        return { ready: context.state.linkedinUploaded === true };
      const data = await mediaStatus(context);
      if (data.status === "PROCESSING_FAILED")
        throw new ConnectorError("LinkedIn konnte die Mediendatei nicht verarbeiten.");
      if (!["AVAILABLE", "PROCESSING", "WAITING_UPLOAD"].includes(data.status))
        throw new ConnectorError("LinkedIn hat keinen gültigen Medienstatus bestätigt.");
      if (data.status === "AVAILABLE") await save(context, { linkedinReady: true });
      return { ready: data.status === "AVAILABLE", retryAfterMs: 60000 };
    },
    async publish(context) {
      validate(context.post, context.media);
      targetAllowed(context.session, context.target);
      if (
        (context.post.kind === "image" && context.state.linkedinUploaded !== true) ||
        (context.post.kind === "reel" && context.state.linkedinReady !== true)
      )
        throw new ConnectorError("Die LinkedIn-Mediendatei ist noch nicht bereit.", "configuration");
      const payload: Record<string, unknown> = {
        author: context.target.id,
        commentary: context.post.caption,
        visibility: "PUBLIC",
        distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      };
      if (context.post.kind !== "text")
        payload.content = {
          media: {
            id: urn(context.state.linkedinMediaId, context.post.kind === "image" ? "image" : "video"),
            ...(context.post.kind === "image" && context.post.altText ? { altText: context.post.altText } : {}),
            ...(context.post.kind === "reel"
              ? { title: context.post.providerOptions?.title ?? context.post.title }
              : {}),
          },
        };
      if (context.post.kind === "text" && context.post.providerOptions?.link)
        payload.content = {
          article: {
            source: context.post.providerOptions.link,
            title: context.post.providerOptions.title ?? context.post.title,
          },
        };
      const response = await providerFetch(
        options,
        API + "rest/posts",
        {
          method: "POST",
          headers: {
            ...bearer(context.session),
            "Linkedin-Version": VERSION,
            "X-Restli-Protocol-Version": "2.0.0",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
        true,
      );
      if (response.status !== 201) {
        await json(response, true);
        throw new ConnectorError("Die LinkedIn-Veröffentlichung ist nicht eindeutig bestätigt.", "ambiguous");
      }
      let receipt: string;
      try {
        receipt = urn(response.headers.get("x-restli-id"), "post");
      } catch {
        throw new ConnectorError("LinkedIn hat keine eindeutige Beitragskennung bestätigt.", "ambiguous");
      }
      await save(context, { linkedinPostId: receipt });
      return { outcome: "published", id: receipt };
    },
    async reconcile(context) {
      if (
        typeof context.state.linkedinPostId !== "string" ||
        !context.session.scopes.includes(
          context.target.kind === "organization" ? "r_organization_social" : "r_member_social",
        )
      )
        return null;
      try {
        const data = await api(
          "rest/posts/" + encodeURIComponent(urn(context.state.linkedinPostId, "post")),
          context.session,
        );
        return data.id === context.state.linkedinPostId &&
          data.author === context.target.id &&
          data.lifecycleState === "PUBLISHED"
          ? { outcome: "published", id: data.id }
          : null;
      } catch (error) {
        if (error instanceof ConnectorError && error.kind === "permission") return null;
        throw error;
      }
    },
  };
}
