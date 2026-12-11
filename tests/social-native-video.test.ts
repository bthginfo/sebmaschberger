import test from "node:test";
import assert from "node:assert/strict";
import { createTiktokClient } from "../src/lib/server/social/connectors/tiktok";
import { createYoutubeClient } from "../src/lib/server/social/connectors/youtube";
import { createBlueskyClient } from "../src/lib/server/social/connectors/bluesky";
import {
  ConnectorError,
  type ProviderContext,
  type ProviderFactoryOptions,
} from "../src/lib/server/social/connectors/provider-contract";

const AT = "2026-11-01T10:00:00.000Z",
  DUE = "2026-11-01T10:10:00.000Z";
const DID = "did:plc:" + "a".repeat(24),
  PDS = "https://fixture.us-east.host.bsky.network",
  HANDLE = "fixture.bsky.social";
const ACCESS = "fixture-access-do-not-log",
  REFRESH = "fixture-refresh-do-not-log";
const APP = { clientId: "fixture-client", clientSecret: "fixture-secret-do-not-log" };
const YT_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
type Call = { url: string; init: RequestInit };
type Reply = (call: Call) => Response | Promise<Response>;
function json(value: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", ...headers } });
}
function fake(...replies: Reply[]) {
  const calls: Call[] = [];
  const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call = { url: String(input), init };
    calls.push(call);
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    const next = replies.shift();
    assert.ok(next, "Unexpected provider request: " + call.url);
    return next(call);
  }) as typeof globalThis.fetch;
  return { calls, options: { fetch, now: () => AT } satisfies ProviderFactoryOptions, remaining: () => replies.length };
}
const body = (call: Call) => JSON.parse(String(call.init.body));
const headers = (call: Call) => new Headers(call.init.headers);
const kind = (expected: ConnectorError["kind"]) => (error: unknown) =>
  error instanceof ConnectorError && error.kind === expected;
function context(
  platform: "tiktok" | "youtube" | "bluesky",
  format: "text" | "image" | "reel" = "reel",
): ProviderContext & { checkpoints: ProviderContext["state"][] } {
  const subject = platform === "bluesky" ? DID : platform === "youtube" ? "channel-fixture" : "open-fixture";
  const checkpoints: ProviderContext["state"][] = [];
  const value: ProviderContext & { checkpoints: ProviderContext["state"][] } = {
    app: APP,
    session: {
      accessToken: ACCESS,
      refreshToken: REFRESH,
      subject,
      expiresAt: "2026-11-02T10:00:00.000Z",
      issuedAt: AT,
      scopes: platform === "youtube" ? [YT_SCOPE] : platform === "tiktok" ? ["user.info.basic", "video.upload"] : [],
      ...(platform === "bluesky" ? { extra: { pds: PDS, handle: HANDLE } } : {}),
    },
    target: { id: subject, label: "Fixture", kind: platform === "youtube" ? "channel" : "profile" },
    post: {
      id: "11111111-1111-4111-8111-111111111111",
      generation: 1,
      kind: format,
      caption: "Freigegebener Text",
      altText: "Beschreibung",
      title: "Freigegebenes Video",
      scheduledAt: DUE,
      providerOptions: { madeForKids: false },
    },
    media:
      format === "text"
        ? null
        : {
            bytes: new Uint8Array([1, 2, 3, 4, 5]),
            mimeType: format === "image" ? "image/jpeg" : "video/mp4",
            width: 1080,
            height: 1920,
            durationMs: 10000,
            sha256: "a".repeat(64),
          },
    mediaUrl: "https://external-reference.invalid/never-fetch",
    now: AT,
    key: "fixture-delivery:1",
    state: {},
    checkpoint: async state => {
      checkpoints.push(structuredClone(state));
      value.state = state;
    },
    checkpoints,
  };
  return value;
}
function bskyIdentity(overrides: Record<string, unknown> = {}) {
  return {
    did: DID,
    handle: HANDLE,
    active: true,
    emailConfirmed: true,
    didDoc: {
      id: DID,
      alsoKnownAs: ["at://" + HANDLE],
      service: [{ id: "#atproto_pds", type: "AtprotoPersonalDataServer", serviceEndpoint: PDS }],
    },
    ...overrides,
  };
}
function bskyTokens(overrides: Record<string, unknown> = {}) {
  return { ...bskyIdentity(), accessJwt: "fixture-next-access", refreshJwt: "fixture-next-refresh", ...overrides };
}
function bskyBlob(mimeType = "video/mp4") {
  return { $type: "blob", ref: { $link: "bafyfixturecid" }, mimeType, size: 5 };
}
function ytVideo(ctx: ProviderContext, privacy = "private") {
  return {
    id: "video-fixture",
    snippet: { channelId: ctx.target.id, title: ctx.post.title, description: ctx.post.caption, categoryId: "22" },
    status: {
      privacyStatus: privacy,
      uploadStatus: "processed",
      selfDeclaredMadeForKids: false,
      embeddable: true,
      license: "youtube",
      publicStatsViewable: true,
    },
    processingDetails: { processingStatus: "succeeded" },
  };
}
function tiktokPrepared(ctx: ProviderContext) {
  ctx.state = {
    tiktokPublishId: "v_inbox_file~fixture",
    tiktokUploadUrl: "https://open-upload.tiktokapis.com/video/?upload_id=fixture&upload_token=fixture-secret",
    tiktokTarget: ctx.target.id,
    tiktokMediaHash: ctx.media!.sha256,
  };
}

test("TikTok web OAuth uses approved inbox scopes, confidential form exchange and rotating refresh tokens", async () => {
  const token = {
    open_id: "open-fixture",
    scope: "user.info.basic,video.upload",
    access_token: ACCESS,
    refresh_token: REFRESH,
    expires_in: 86400,
    refresh_expires_in: 31536000,
  };
  const h = fake(
    call => {
      assert.equal(call.url, "https://open.tiktokapis.com/v2/oauth/token/");
      const form = new URLSearchParams(String(call.init.body));
      assert.equal(form.get("client_secret"), APP.clientSecret);
      assert.equal(form.get("grant_type"), "authorization_code");
      assert.equal(form.has("code_verifier"), false);
      return json(token);
    },
    call => {
      assert.equal(new URLSearchParams(String(call.init.body)).get("grant_type"), "refresh_token");
      return json({ ...token, access_token: "next-access", refresh_token: "next-refresh" });
    },
  );
  const client = createTiktokClient(h.options),
    url = new URL(
      client.authorization!({
        app: APP,
        redirectUri: "https://owned.invalid/callback",
        state: "one-time-state",
        challenge: "challenge",
      }),
    );
  assert.equal(client.pkce, false);
  assert.equal(url.searchParams.get("scope"), "user.info.basic,video.upload");
  assert.equal(url.searchParams.get("state"), "one-time-state");
  assert.ok(!url.toString().includes(APP.clientSecret));
  const session = await client.exchange!({
    app: APP,
    redirectUri: "https://owned.invalid/callback",
    code: "code",
    verifier: "unused",
  });
  assert.equal(session.subject, "open-fixture");
  assert.equal((await client.refresh!({ app: APP, session })).refreshToken, "next-refresh");
});

test("TikTok connection check verifies token subject with real profile response", async () => {
  const ctx = context("tiktok"),
    h = fake(call => {
      assert.equal(new URL(call.url).searchParams.get("fields"), "open_id,display_name");
      assert.equal(headers(call).get("Authorization"), "Bearer " + ACCESS);
      return json({ data: { user: { open_id: ctx.target.id, display_name: "Creator" } }, error: { code: "ok" } });
    });
  const target = await createTiktokClient(h.options).check(ctx);
  assert.equal(target.label, "Creator");
});

test("TikTok pulls server-held video only at final delivery and reports pending then confirmed handoff", async () => {
  const ctx = context("tiktok");
  ctx.mediaUrl = "https://owned.invalid/api/social/publishing-media/own?signature=fixture";
  const h = fake(
    call => {
      assert.equal(ctx.state.tiktokInitAttempted, true);
      assert.equal(call.url, "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/");
      assert.deepEqual(body(call), { source_info: { source: "PULL_FROM_URL", video_url: ctx.mediaUrl } });
      return json({ data: { publish_id: "v_inbox_url~fixture" }, error: { code: "ok" } });
    },
    () => json({ data: { status: "PROCESSING_DOWNLOAD" }, error: { code: "ok" } }),
    () => json({ data: { status: "SEND_TO_USER_INBOX" }, error: { code: "ok" } }),
  );
  const client = createTiktokClient(h.options);
  assert.deepEqual(await client.prepare(ctx), { ready: true });
  assert.equal(h.calls.length, 0);
  assert.deepEqual(await client.publish(ctx), { outcome: "pending", id: "v_inbox_url~fixture" });
  assert.deepEqual(await client.reconcile(ctx), { outcome: "handoff", id: "v_inbox_url~fixture" });
  assert.equal(h.calls.filter(call => call.init.method === "PUT").length, 0);
  assert.equal(h.calls.filter(call => call.url.includes("inbox/video/init")).length, 1);
});

test("TikTok ambiguous URL initialization cannot be repeated or fabricated as published", async () => {
  const ctx = context("tiktok"),
    h = fake(() => {
      throw Error("lost final response with private details");
    }),
    client = createTiktokClient(h.options);
  await client.prepare(ctx);
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  assert.equal(await client.reconcile(ctx), null);
  assert.equal(h.calls.length, 1);
  assert.equal(ctx.state.tiktokInitAttempted, true);
});

test("TikTok missing URL-initialization receipt is ambiguous and cannot create another upload", async () => {
  const ctx = context("tiktok"),
    h = fake(() => json({ data: {}, error: { code: "ok" } })),
    client = createTiktokClient(h.options);
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  assert.equal(h.calls.length, 1);
});

test("TikTok PUBLISH_COMPLETE remains an inbox handoff and never claims public publication", async () => {
  const ctx = context("tiktok");
  tiktokPrepared(ctx);
  const h = fake(() =>
    json({ data: { status: "PUBLISH_COMPLETE", publicaly_available_post_id: [] }, error: { code: "ok" } }),
  );
  assert.deepEqual(await createTiktokClient(h.options).reconcile(ctx), {
    outcome: "handoff",
    id: "v_inbox_file~fixture",
  });
});

test("TikTok uncertain final transfer keeps saved ID and never repeats PUT", async () => {
  const ctx = context("tiktok");
  tiktokPrepared(ctx);
  const h = fake(
    () => {
      throw new Error("network with secret");
    },
    () => json({ data: { status: "PROCESSING_UPLOAD" }, error: { code: "ok" } }),
    () => json({ data: { status: "SEND_TO_USER_INBOX" }, error: { code: "ok" } }),
  );
  const client = createTiktokClient(h.options);
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  assert.equal(ctx.state.tiktokUploadAttempted, true);
  assert.equal(await client.reconcile(ctx), null);
  assert.equal((await client.publish(ctx)).outcome, "handoff");
  assert.equal(h.calls.filter(call => call.init.method === "PUT").length, 1);
});

test("TikTok rejects foreign legacy upload hosts and sanitizes success-envelope API errors", async () => {
  const ctx = context("tiktok");
  tiktokPrepared(ctx);
  ctx.state.tiktokUploadUrl = "https://tiktokapis.com.attacker.invalid/video?token=private";
  const h = fake(() => json({ error: { code: "scope_not_authorized", message: APP.clientSecret } })),
    client = createTiktokClient(h.options);
  await assert.rejects(client.prepare(ctx), kind("invalid"));
  await assert.rejects(
    client.check(ctx),
    error =>
      error instanceof ConnectorError && error.kind === "permission" && !error.message.includes(APP.clientSecret),
  );
  assert.equal(h.calls.length, 1);
});

test("TikTok URL transfer rejects insecure or credential-bearing media URLs before any provider call", async () => {
  for (const url of [
    "http://owned.invalid/video",
    "https://user:private@owned.invalid/video",
    "https://owned.invalid:8443/video",
    "https://owned.invalid/video#fragment",
    "not a url",
  ]) {
    const ctx = context("tiktok");
    ctx.mediaUrl = url;
    const h = fake();
    await assert.rejects(createTiktokClient(h.options).prepare(ctx), kind("configuration"));
    assert.equal(h.calls.length, 0);
  }
});

test("TikTok rejects changed refresh identity, insufficient scopes and non-video formats", async () => {
  const ctx = context("tiktok"),
    h = fake(() =>
      json({
        open_id: "another-open-id",
        scope: "user.info.basic,video.upload",
        access_token: ACCESS,
        refresh_token: REFRESH,
        expires_in: 86400,
        refresh_expires_in: 31536000,
      }),
    );
  const client = createTiktokClient(h.options);
  await assert.rejects(client.refresh!({ app: APP, session: ctx.session }), kind("configuration"));
  assert.throws(() => client.validate({ ...ctx.post, kind: "image" }, { ...ctx.media!, mimeType: "image/jpeg" }));
  assert.throws(() => client.validate(ctx.post, { ...ctx.media!, width: 359 }));
});

test("YouTube uses S256 offline OAuth, discovers actual channel and preserves refresh token", async () => {
  const ctx = context("youtube"),
    h = fake(
      call => {
        const form = new URLSearchParams(String(call.init.body));
        assert.equal(form.get("code_verifier"), "verifier");
        assert.equal(form.get("client_secret"), APP.clientSecret);
        return json({ access_token: ACCESS, refresh_token: REFRESH, expires_in: 3600, scope: YT_SCOPE });
      },
      () => json({ items: [{ id: ctx.target.id, snippet: { title: "My channel" } }] }),
      call => {
        assert.equal(new URLSearchParams(String(call.init.body)).get("grant_type"), "refresh_token");
        return json({ access_token: "next-access", expires_in: 3600 });
      },
      () => json({ items: [{ id: ctx.target.id, snippet: { title: "My channel" } }] }),
    );
  const client = createYoutubeClient(h.options),
    url = new URL(
      client.authorization!({
        app: APP,
        redirectUri: "https://owned.invalid/callback",
        state: "state",
        challenge: "challenge",
      }),
    );
  assert.equal(client.pkce, true);
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), "challenge");
  const session = await client.exchange!({
    app: APP,
    redirectUri: "https://owned.invalid/callback",
    code: "code",
    verifier: "verifier",
  });
  const [{ session: chosen }] = await client.discover({ app: APP, session });
  assert.equal(chosen.subject, ctx.target.id);
  const renewed = await client.refresh!({ app: APP, session: chosen });
  assert.equal(renewed.refreshToken, REFRESH);
  assert.equal(renewed.accessToken, "next-access");
});

test("YouTube private upload checkpoints session, polls processing and publishes public only at final operation", async () => {
  const ctx = context("youtube"),
    h = fake(
      call => {
        assert.equal(call.init.method, "POST");
        assert.equal(new URL(call.url).searchParams.get("uploadType"), "resumable");
        assert.equal(body(call).status.privacyStatus, "private");
        assert.equal(body(call).status.selfDeclaredMadeForKids, false);
        assert.equal(body(call).status.publishAt, undefined);
        assert.equal(headers(call).get("X-Upload-Content-Length"), "5");
        return new Response(null, {
          status: 200,
          headers: { Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=private" },
        });
      },
      call => {
        assert.ok(ctx.checkpoints.some(state => state.youtubeUploadUrl));
        assert.equal(ctx.state.youtubeUploadAttempted, true);
        assert.equal(headers(call).get("Content-Range"), "bytes 0-4/5");
        return json(ytVideo(ctx), 201);
      },
      () => json({ items: [ytVideo(ctx)] }),
      () => json({ items: [ytVideo(ctx)] }),
      call => {
        assert.equal(ctx.state.youtubeVisibilityAttempted, true);
        assert.equal(call.init.method, "PUT");
        assert.equal(call.url, "https://www.googleapis.com/youtube/v3/videos?part=status");
        assert.equal(body(call).status.privacyStatus, "public");
        assert.equal(body(call).status.embeddable, true);
        assert.equal(body(call).status.uploadStatus, undefined);
        assert.equal(body(call).status.publishAt, undefined);
        return json({ id: "video-fixture", status: { privacyStatus: "public" } });
      },
    );
  const client = createYoutubeClient(h.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "video-fixture" });
  assert.ok(h.calls.every(call => !call.url.includes("external-reference")));
});

test("YouTube resumes the same private upload after uncertain bytes and never starts a duplicate insert", async () => {
  const ctx = context("youtube"),
    h = fake(
      () =>
        new Response(null, {
          status: 200,
          headers: { Location: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=private" },
        }),
      () => {
        throw new Error("lost private upload response");
      },
      call => {
        assert.equal(headers(call).get("Content-Range"), "bytes */5");
        return new Response(null, { status: 308, headers: { Range: "bytes=0-1" } });
      },
      call => {
        assert.equal(headers(call).get("Content-Range"), "bytes 2-4/5");
        assert.deepEqual(Array.from(new Uint8Array(call.init.body as ArrayBuffer)), [3, 4, 5]);
        return json(ytVideo(ctx), 201);
      },
    );
  const client = createYoutubeClient(h.options);
  await assert.rejects(client.prepare(ctx), kind("transient"));
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal(ctx.state.youtubeVideoId, "video-fixture");
  assert.equal(h.calls.filter(call => call.init.method === "POST").length, 1);
});

test("YouTube completed-upload probe recovers lost final resource without sending bytes again", async () => {
  const ctx = context("youtube");
  ctx.state = {
    youtubeUploadUrl: "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=saved",
    youtubeUploadAttempted: true,
    youtubeTarget: ctx.target.id,
    youtubeMediaHash: ctx.media!.sha256,
  };
  const h = fake(call => {
    assert.equal(headers(call).get("Content-Length"), "0");
    return json(ytVideo(ctx), 201);
  });
  assert.equal((await createYoutubeClient(h.options).prepare(ctx)).ready, false);
  assert.equal(ctx.state.youtubeVideoId, "video-fixture");
  assert.equal(h.calls.length, 1);
});

test("YouTube final timeout reconciles the same video and cannot repeat visibility update", async () => {
  const ctx = context("youtube");
  ctx.state = { youtubeVideoId: "video-fixture" };
  const h = fake(
    () => json({ items: [ytVideo(ctx)] }),
    () => {
      throw new Error("secret network");
    },
    () => json({ items: [ytVideo(ctx, "public")] }),
  );
  const client = createYoutubeClient(h.options);
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  assert.equal(ctx.state.youtubeVisibilityAttempted, true);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "video-fixture" });
  assert.equal(h.calls.filter(call => call.init.method === "PUT").length, 1);
});

test("YouTube never updates a wrong channel or externally edited metadata", async () => {
  const ctx = context("youtube");
  ctx.state = { youtubeVideoId: "video-fixture" };
  const h = fake(
    () => json({ items: [{ ...ytVideo(ctx), snippet: { ...ytVideo(ctx).snippet, channelId: "wrong-channel" } }] }),
    () => json({ items: [{ ...ytVideo(ctx), snippet: { ...ytVideo(ctx).snippet, title: "Edited externally" } }] }),
  );
  const client = createYoutubeClient(h.options);
  await assert.rejects(client.publish(ctx), kind("permission"));
  await assert.rejects(client.publish(ctx));
  assert.equal(h.calls.filter(call => call.init.method === "PUT").length, 0);
});

test("YouTube validates made-for-kids, title, description and upload host without network fallback", async () => {
  const ctx = context("youtube"),
    h = fake(
      () =>
        new Response(null, {
          status: 200,
          headers: { Location: "https://www.googleapis.com.attacker.invalid/upload" },
        }),
    );
  const client = createYoutubeClient(h.options);
  assert.throws(() => client.validate({ ...ctx.post, providerOptions: {} }, ctx.media));
  assert.throws(() => client.validate({ ...ctx.post, title: "x".repeat(101) }, ctx.media));
  assert.throws(() => client.validate({ ...ctx.post, title: "<unsafe>" }, ctx.media));
  assert.throws(() => client.validate({ ...ctx.post, caption: "😀".repeat(1300) }, ctx.media));
  await assert.rejects(client.prepare(ctx));
  assert.equal(h.calls.length, 1);
});

test("YouTube public-update malformed response is ambiguous and raw secret errors remain private", async () => {
  const ctx = context("youtube");
  ctx.state = { youtubeVideoId: "video-fixture" };
  const h = fake(
    () => json({ items: [ytVideo(ctx)] }),
    () => new Response("not-json " + APP.clientSecret, { status: 200 }),
  );
  await assert.rejects(
    createYoutubeClient(h.options).publish(ctx),
    error => error instanceof ConnectorError && error.kind === "ambiguous" && !error.message.includes(APP.clientSecret),
  );
});

test("YouTube expired OAuth refresh and invalid app configuration are classified without raw provider errors", async () => {
  const ctx = context("youtube"),
    h = fake(
      () => json({ error: "invalid_grant", error_description: REFRESH }, 400),
      () => json({ error: "invalid_client", error_description: APP.clientSecret }, 400),
    );
  const client = createYoutubeClient(h.options);
  await assert.rejects(
    client.refresh!({ app: APP, session: ctx.session }),
    error => kind("expired")(error) && !(error as Error).message.includes(REFRESH),
  );
  await assert.rejects(
    client.exchange!({ app: APP, redirectUri: "https://owned.invalid/callback", code: "code", verifier: "verifier" }),
    error => kind("configuration")(error) && !(error as Error).message.includes(APP.clientSecret),
  );
});

test("YouTube will not send video bytes to another Google API path", async () => {
  const ctx = context("youtube"),
    h = fake(
      () => new Response(null, { status: 200, headers: { Location: "https://www.googleapis.com/storage/v1/foreign" } }),
    );
  await assert.rejects(createYoutubeClient(h.options).prepare(ctx));
  assert.equal(h.calls.length, 1);
});

test("Bluesky app-password login keeps only identity-bound session tokens and uses canonical hosted PDS", async () => {
  const password = "abcd-efgh-ijkl-mnop";
  const h = fake(
    call => {
      assert.equal(call.url, "https://bsky.social/xrpc/com.atproto.server.createSession");
      assert.deepEqual(body(call), { identifier: HANDLE, password });
      return json(bskyTokens());
    },
    call => {
      assert.equal(call.url, PDS + "/xrpc/com.atproto.server.getSession");
      assert.equal(headers(call).get("Authorization"), "Bearer fixture-next-access");
      return json(bskyIdentity());
    },
  );
  const client = createBlueskyClient(h.options),
    session = await client.login!({ identifier: "@" + HANDLE, appPassword: password });
  assert.ok(!JSON.stringify(session).includes(password));
  assert.equal(session.extra?.pds, PDS);
  assert.equal(session.subject, DID);
  assert.equal(session.expiresAt, "2026-11-01T10:10:00.000Z");
  assert.equal((await client.discover({ app: APP, session }))[0].target.id, DID);
});

test("Bluesky refuses ordinary passwords and non-handle identifiers before any request", async () => {
  const h = fake(),
    client = createBlueskyClient(h.options);
  await assert.rejects(client.login!({ identifier: HANDLE, appPassword: "ordinary password" }), kind("configuration"));
  await assert.rejects(
    client.login!({ identifier: "owner@example.org", appPassword: "abcd-efgh-ijkl-mnop" }),
    kind("configuration"),
  );
  assert.equal(h.calls.length, 0);
});

test("Bluesky login rejects foreign PDS, credentials in URL and mismatched DID documents", async () => {
  for (const endpoint of [
    "https://evil.invalid",
    "https://fixture.host.bsky.network.attacker.invalid",
    "https://user:password@fixture.host.bsky.network",
    "http://fixture.host.bsky.network",
    "https://fixture.host.bsky.network/path",
  ]) {
    const identity = bskyTokens();
    identity.didDoc.service[0].serviceEndpoint = endpoint;
    const h = fake(() => json(identity));
    await assert.rejects(
      createBlueskyClient(h.options).login!({ identifier: HANDLE, appPassword: "abcd-efgh-ijkl-mnop" }),
    );
    assert.equal(h.calls.length, 1);
  }
  const h = fake(() =>
    json(bskyTokens({ didDoc: { id: "did:plc:" + "b".repeat(24), alsoKnownAs: ["at://" + HANDLE], service: [] } })),
  );
  await assert.rejects(
    createBlueskyClient(h.options).login!({ identifier: HANDLE, appPassword: "abcd-efgh-ijkl-mnop" }),
    kind("configuration"),
  );
});

test("Bluesky refresh sends refresh JWT only to validated PDS and refuses changed identity", async () => {
  const ctx = context("bluesky"),
    h = fake(
      call => {
        assert.equal(call.url, PDS + "/xrpc/com.atproto.server.refreshSession");
        assert.equal(headers(call).get("Authorization"), "Bearer " + REFRESH);
        assert.equal(call.init.body, undefined);
        return json(bskyTokens());
      },
      () => json(bskyTokens({ did: "did:plc:" + "b".repeat(24) })),
    );
  const client = createBlueskyClient(h.options),
    next = await client.refresh!({ app: APP, session: ctx.session });
  assert.equal(next.refreshToken, "fixture-next-refresh");
  assert.equal(next.subject, DID);
  await assert.rejects(client.refresh!({ app: APP, session: ctx.session }), kind("configuration"));
  const bad = { ...ctx.session, extra: { pds: "https://127.0.0.1" } };
  await assert.rejects(client.refresh!({ app: APP, session: bad }));
  assert.equal(h.calls.length, 2);
});

test("Bluesky freezes deterministic text record before final send and reconciles exact record", async () => {
  const ctx = context("bluesky", "text"),
    h = fake(
      call => {
        assert.ok(ctx.checkpoints.some(state => state.blueskyRecord));
        assert.equal(ctx.state.blueskySendAttempted, true);
        assert.equal(call.url, PDS + "/xrpc/com.atproto.repo.createRecord");
        const data = body(call);
        assert.equal(data.repo, DID);
        assert.equal(data.collection, "app.bsky.feed.post");
        assert.equal(data.validate, true);
        assert.equal(data.rkey, ctx.state.blueskyRkey);
        assert.match(data.rkey, /^[234567a-z]{13}$/);
        assert.equal(data.record.embed, undefined);
        return json({ uri: `at://${DID}/app.bsky.feed.post/${data.rkey}`, cid: "bafy-post" });
      },
      call => {
        const url = new URL(call.url);
        assert.equal(url.searchParams.get("rkey"), ctx.state.blueskyRkey);
        return json({
          uri: `at://${DID}/app.bsky.feed.post/${ctx.state.blueskyRkey}`,
          cid: "bafy-post",
          value: ctx.state.blueskyRecord,
        });
      },
    );
  const client = createBlueskyClient(h.options);
  assert.equal((await client.prepare(ctx)).ready, true);
  const receipt = await client.publish(ctx);
  assert.equal(receipt.outcome, "published");
  assert.deepEqual(await client.reconcile(ctx), receipt);
  const another = context("bluesky", "text");
  await createBlueskyClient(fake().options).prepare(another);
  assert.equal(another.state.blueskyRkey, ctx.state.blueskyRkey);
});

test("Bluesky final timeout preserves key and only reconciles instead of sending another post", async () => {
  const ctx = context("bluesky", "text"),
    h = fake(
      () => {
        throw new Error("lost final response");
      },
      () => json({ error: "RecordNotFound" }, 400),
      () =>
        json({
          uri: `at://${DID}/app.bsky.feed.post/${ctx.state.blueskyRkey}`,
          cid: "bafy-post",
          value: ctx.state.blueskyRecord,
        }),
    );
  const client = createBlueskyClient(h.options);
  await client.prepare(ctx);
  const key = ctx.state.blueskyRkey;
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  await assert.rejects(client.publish(ctx), kind("ambiguous"));
  assert.equal(ctx.state.blueskyRkey, key);
  assert.equal((await client.reconcile(ctx))?.outcome, "published");
  assert.equal(h.calls.filter(call => call.init.method === "POST").length, 1);
});

test("Bluesky image upload uses owned bytes and returned blob object with alt text", async () => {
  const ctx = context("bluesky", "image"),
    h = fake(call => {
      assert.equal(ctx.state.blueskyMediaUploadStarted, true);
      assert.equal(call.url, PDS + "/xrpc/com.atproto.repo.uploadBlob");
      assert.equal(headers(call).get("Content-Type"), "image/jpeg");
      assert.equal(headers(call).get("Authorization"), "Bearer " + ACCESS);
      assert.deepEqual(Array.from(new Uint8Array(call.init.body as ArrayBuffer)), [1, 2, 3, 4, 5]);
      return json({ blob: bskyBlob("image/jpeg") });
    });
  assert.equal((await createBlueskyClient(h.options).prepare(ctx)).ready, true);
  const record = ctx.state.blueskyRecord as any;
  assert.equal(record.embed.$type, "app.bsky.embed.images");
  assert.deepEqual(record.embed.images[0].image, bskyBlob("image/jpeg"));
  assert.equal(record.embed.images[0].alt, "Beschreibung");
  assert.ok(!h.calls.some(call => call.url.includes("external-reference")));
});

test("Bluesky enforces graphemes, UTF-8 bytes and 2 MB images without silent mutation", () => {
  const ctx = context("bluesky", "image"),
    client = createBlueskyClient(fake().options);
  assert.throws(() => client.validate(ctx.post, { ...ctx.media!, bytes: new Uint8Array(2_000_001) }));
  assert.throws(() => client.validate({ ...ctx.post, kind: "text", caption: "x".repeat(301) }, null));
  assert.doesNotThrow(() => client.validate({ ...ctx.post, kind: "text", caption: "👨‍👩‍👧‍👦".repeat(100) }, null));
  assert.throws(() => client.validate({ ...ctx.post, kind: "text", caption: "👨‍👩‍👧‍👦".repeat(130) }, null));
});

function videoReplies(ctx: ProviderContext, upload: Reply): Reply[] {
  return [
    () => json(bskyIdentity()),
    call => {
      const url = new URL(call.url);
      assert.equal(url.searchParams.get("aud"), "did:web:video.bsky.app");
      assert.equal(url.searchParams.get("lxm"), "app.bsky.video.getUploadLimits");
      return json({ token: "limits-service-token" });
    },
    call => {
      assert.equal(call.url, "https://video.bsky.app/xrpc/app.bsky.video.getUploadLimits");
      assert.equal(headers(call).get("Authorization"), "Bearer limits-service-token");
      return json({ canUpload: true, remainingDailyVideos: 10, remainingDailyBytes: 1000 });
    },
    call => {
      const url = new URL(call.url);
      assert.equal(url.searchParams.get("aud"), "did:web:" + new URL(PDS).hostname);
      assert.equal(url.searchParams.get("lxm"), "com.atproto.repo.uploadBlob");
      assert.equal(url.searchParams.get("exp"), String(Math.floor(Date.parse(AT) / 1000) + 1800));
      return json({ token: "upload-service-token" });
    },
    call => {
      assert.equal(ctx.state.blueskyMediaUploadStarted, true);
      const url = new URL(call.url);
      assert.equal(url.origin, "https://video.bsky.app");
      assert.equal(url.searchParams.get("did"), DID);
      assert.equal(headers(call).get("Authorization"), "Bearer upload-service-token");
      assert.equal(headers(call).get("Content-Type"), "video/mp4");
      assert.equal(headers(call).get("Content-Length"), "5");
      assert.ok(!String(call.init.headers).includes(ACCESS));
      return upload(call);
    },
  ];
}

test("Bluesky preprocesses video with scoped service JWT, persists job and polls tokenless to freeze blob", async () => {
  const ctx = context("bluesky"),
    h = fake(
      ...videoReplies(ctx, () => json({ jobStatus: { jobId: "job-fixture", did: DID, state: "JOB_STATE_ENCODING" } })),
      call => {
        assert.equal(call.url, "https://video.bsky.app/xrpc/app.bsky.video.getJobStatus?jobId=job-fixture");
        assert.equal(headers(call).get("Authorization"), null);
        assert.equal(ctx.state.blueskyVideoJob, "job-fixture");
        return json({ jobStatus: { jobId: "job-fixture", did: DID, state: "JOB_STATE_COMPLETED", blob: bskyBlob() } });
      },
    );
  const client = createBlueskyClient(h.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.equal((ctx.state.blueskyRecord as any).embed.$type, "app.bsky.embed.video");
  assert.deepEqual((ctx.state.blueskyRecord as any).embed.video, bskyBlob());
});

test("Bluesky accepts documented bare already_exists video response with reusable blob", async () => {
  const ctx = context("bluesky"),
    h = fake(
      ...videoReplies(ctx, () =>
        json(
          { jobId: "job-existing", did: DID, state: "JOB_STATE_FAILED", error: "already_exists", blob: bskyBlob() },
          409,
        ),
      ),
    );
  assert.equal((await createBlueskyClient(h.options).prepare(ctx)).ready, true);
  assert.equal(ctx.state.blueskyVideoJob, "job-existing");
});

test("Bluesky video rejects unverified email and jobs from another DID", async () => {
  const ctx = context("bluesky"),
    unverified = fake(() => json(bskyIdentity({ emailConfirmed: false })));
  await assert.rejects(createBlueskyClient(unverified.options).prepare(ctx), kind("permission"));
  assert.equal(unverified.calls.length, 1);
  const other = context("bluesky"),
    h = fake(
      ...videoReplies(other, () =>
        json({ jobId: "wrong-job", did: "did:plc:" + "b".repeat(24), state: "JOB_STATE_COMPLETED", blob: bskyBlob() }),
      ),
    );
  await assert.rejects(createBlueskyClient(h.options).prepare(other), kind("permission"));
  assert.equal(other.state.blueskyBlob, undefined);
});

test("Bluesky reconciliation rejects a different record and sanitizes malformed final response", async () => {
  const ctx = context("bluesky", "text"),
    h = fake(
      () => new Response("not-json " + APP.clientSecret, { status: 200 }),
      () =>
        json({
          uri: `at://${DID}/app.bsky.feed.post/${ctx.state.blueskyRkey}`,
          cid: "bafy-post",
          value: { $type: "app.bsky.feed.post", text: "different" },
        }),
    );
  const client = createBlueskyClient(h.options);
  await client.prepare(ctx);
  await assert.rejects(
    client.publish(ctx),
    error => error instanceof ConnectorError && error.kind === "ambiguous" && !error.message.includes(APP.clientSecret),
  );
  await assert.rejects(client.reconcile(ctx), kind("ambiguous"));
});

test("Bluesky final records stay bound to approved content and exact destination", async () => {
  const ctx = context("bluesky", "text"),
    client = createBlueskyClient(fake().options);
  await client.prepare(ctx);
  ctx.post = { ...ctx.post, caption: "Changed after approval" };
  await assert.rejects(client.publish(ctx), kind("configuration"));
  const another = context("bluesky", "text");
  await client.prepare(another);
  another.target = { ...another.target, id: "did:plc:" + "b".repeat(24) };
  await assert.rejects(client.publish(another), kind("configuration"));
});
