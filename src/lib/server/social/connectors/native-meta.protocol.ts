import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createFacebookClient } from "./facebook";
import { createThreadsClient } from "./threads";
import { createLinkedinClient } from "./linkedin";
import { createPinterestClient } from "./pinterest";
import {
  ConnectorError,
  type ProviderContext,
  type ProviderFactoryOptions,
  type ProviderSession,
} from "./provider-contract";

type Step = (url: URL, init: RequestInit) => Response | Promise<Response>;
type Case = { name: string; run: () => void | Promise<void> };
const AT = "2026-11-01T12:00:00.000Z",
  SECRET = "NEVER-LOG-PROVIDER-SECRET",
  TOKEN = "NEVER-LOG-PROVIDER-TOKEN",
  APP = { clientId: "12345", clientSecret: SECRET },
  SCOPES = {
    facebook: ["pages_show_list", "pages_read_engagement", "pages_manage_posts"],
    threads: ["threads_basic", "threads_content_publish"],
    linkedin: ["openid", "profile", "w_member_social"],
    pinterest: ["user_accounts:read", "boards:read", "boards:write", "pins:read", "pins:write"],
  };
const factories = {
  facebook: createFacebookClient,
  threads: createThreadsClient,
  linkedin: createLinkedinClient,
  pinterest: createPinterestClient,
};
const response = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
const body = (init: RequestInit) => JSON.parse(String(init.body));
const form = (init: RequestInit) => new URLSearchParams(String(init.body));
const headers = (init: RequestInit) => new Headers(init.headers);
function network(...steps: Step[]) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal);
    const step = steps.shift();
    assert.ok(step, "Unexpected provider request: " + url.origin + url.pathname);
    return step(url, init);
  }) as typeof globalThis.fetch;
  return {
    calls,
    options: { fetch, now: () => AT } satisfies ProviderFactoryOptions,
    done: () => assert.equal(steps.length, 0),
  };
}
function session(provider: keyof typeof factories): ProviderSession {
  return {
    accessToken: TOKEN,
    expiresAt: "2026-12-01T12:00:00.000Z",
    issuedAt: "2026-10-28T12:00:00.000Z",
    subject: provider === "linkedin" ? "urn:li:person:person1" : provider === "pinterest" ? "22222" : "12345",
    scopes: [...SCOPES[provider]],
  };
}
function context(provider: keyof typeof factories, kind: "text" | "image" | "reel" = "image"): ProviderContext {
  const account = session(provider),
    ctx: ProviderContext = {
      app: APP,
      session: account,
      target: {
        id: provider === "pinterest" ? "33333" : account.subject,
        label: "Confirmed destination",
        kind:
          provider === "linkedin" || provider === "threads" ? "profile" : provider === "pinterest" ? "board" : "page",
      },
      post: {
        id: "fixture",
        generation: 1,
        kind,
        caption: "Approved caption",
        altText: "Approved alt text",
        title: "Approved title",
        scheduledAt: AT,
      },
      media:
        kind === "text"
          ? null
          : {
              bytes: kind === "reel" ? new Uint8Array(100000) : new Uint8Array([1, 2, 3, 4]),
              mimeType: kind === "reel" ? "video/mp4" : "image/jpeg",
              width: 1080,
              height: kind === "reel" ? 1920 : 1350,
              durationMs: kind === "reel" ? 10000 : undefined,
              sha256: "a".repeat(64),
            },
      mediaUrl: "https://owned.example/api/media?proof=private",
      now: AT,
      key: "publication-fixture-1",
      state: {},
      checkpoint: async state => {
        ctx.state = structuredClone(state);
      },
    };
  return ctx;
}
async function errorKind(work: () => unknown | Promise<unknown>, kind: string) {
  await assert.rejects(
    async () => work(),
    (error: unknown) =>
      error instanceof ConnectorError &&
      error.kind === kind &&
      !error.message.includes(SECRET) &&
      !error.message.includes(TOKEN) &&
      !error.message.includes("RAW-ERROR"),
  );
}
const debugFacebook = (extra: Record<string, unknown> = {}) => ({
  data: {
    is_valid: true,
    app_id: APP.clientId,
    user_id: "12345",
    scopes: SCOPES.facebook,
    expires_at: 0,
    data_access_expires_at: 0,
    ...extra,
  },
});
const debugThreads = (extra: Record<string, unknown> = {}) => ({
  data: { is_valid: true, user_id: "12345", scopes: SCOPES.threads, ...extra },
});
const introspect = (extra: Record<string, unknown> = {}) => ({
  active: true,
  client_id: APP.clientId,
  scope: SCOPES.linkedin.join(","),
  ...extra,
});
const identityPinterest = { id: "22222", username: "owner" };
const pinUpload = {
  media_id: "44444",
  upload_url: "https://pinterest-media-upload.s3-accelerate.amazonaws.com/",
  upload_parameters: {
    "Content-Type": "multipart/form-data",
    key: "uploads/video",
    policy: "signed-policy",
    "x-amz-signature": "signed-secret",
  },
};

export const nativeMetaProtocolCases: Case[] = [];
const test = (name: string, run: Case["run"]) => nativeMetaProtocolCases.push({ name, run });

for (const provider of Object.keys(factories) as (keyof typeof factories)[]) {
  test(provider + " OAuth keeps state and secrets on the server", () => {
    const client = factories[provider](network().options),
      url = new URL(
        client.authorization!({
          app: APP,
          redirectUri: "https://owned.example/callback",
          state: "one-use-csrf",
          challenge: "unused",
        }),
      );
    assert.equal(client.pkce, false);
    assert.equal(url.searchParams.get("state"), "one-use-csrf");
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("redirect_uri"), "https://owned.example/callback");
    assert.ok(!url.toString().includes(SECRET));
    assert.ok(!url.searchParams.has("code_challenge"));
    for (const scope of SCOPES[provider]) assert.ok(url.searchParams.get("scope")!.includes(scope));
  });
  test(provider + " validates malformed or oversized media before any network call", async () => {
    const net = network(),
      client = factories[provider](net.options),
      ctx = context(provider);
    ctx.media!.bytes = new Uint8Array(4 * 1024 * 1024 + 1);
    await errorKind(() => client.prepare(ctx), "invalid");
    await errorKind(() => client.publish(ctx), "invalid");
    assert.equal(net.calls.length, 0);
  });
  test(provider + " final transport failures redact token, URL and raw provider diagnostics", async () => {
    const net = network(() => {
        throw new Error("RAW-ERROR " + TOKEN + " " + SECRET);
      }),
      client = factories[provider](net.options),
      ctx = context(provider, provider === "pinterest" ? "image" : "text");
    if (provider === "threads") ctx.state = { threadsContainerId: "44444", threadsReady: true };
    await errorKind(() => client.publish(ctx), "ambiguous");
    assert.equal(net.calls.length, 1);
  });
  test(provider + " does not invent reconciliation without a known resource ID", async () => {
    const net = network(),
      client = factories[provider](net.options);
    assert.equal(await client.reconcile(context(provider)), null);
    assert.equal(net.calls.length, 0);
  });
}

test("Facebook exchanges a code for long-lived user access and verifies real app scopes", async () => {
  const net = network(
    (url, init) => {
      assert.equal(url.pathname, "/v26.0/oauth/access_token");
      assert.equal(url.searchParams.get("code"), "one-use-code");
      assert.equal(url.searchParams.get("client_secret"), SECRET);
      assert.ok(!headers(init).has("authorization"));
      return response({ access_token: "short-token" });
    },
    url => {
      assert.equal(url.searchParams.get("grant_type"), "fb_exchange_token");
      assert.equal(url.searchParams.get("fb_exchange_token"), "short-token");
      return response({ access_token: "long-token", expires_in: 5184000 });
    },
    (url, init) => {
      assert.equal(url.pathname, "/v26.0/debug_token");
      assert.equal(url.searchParams.get("input_token"), "long-token");
      assert.equal(headers(init).get("authorization"), "Bearer " + APP.clientId + "|" + SECRET);
      return response(debugFacebook());
    },
    url => {
      assert.equal(url.pathname, "/v26.0/me");
      return response({ id: "12345", name: "Owner" });
    },
  );
  const result = await createFacebookClient(net.options).exchange!({
    app: APP,
    redirectUri: "https://owned.example/callback",
    code: "one-use-code",
    verifier: "",
  });
  assert.equal(result.subject, "12345");
  assert.equal(result.extra?.facebookLongLived, "true");
  assert.deepEqual(result.scopes, SCOPES.facebook);
  assert.equal(result.expiresAt, "2026-12-31T12:00:00.000Z");
  net.done();
});
test("Facebook discovery selects only actual publishable Pages and preserves non-expiry", async () => {
  const account = { ...session("facebook"), extra: { facebookLongLived: "true" } },
    net = network(
      () => response(debugFacebook()),
      url => {
        assert.equal(url.pathname, "/v26.0/me/accounts");
        assert.equal(url.searchParams.get("fields"), "id,name,access_token,tasks");
        return response({
          data: [
            { id: "55555", name: "Old Page", access_token: "page-token-one", tasks: ["CREATE_CONTENT"] },
            { id: "66666", name: "New Page", access_token: "page-token-two", tasks: ["PROFILE_PLUS_CREATE_CONTENT"] },
            { id: "77777", name: "No publishing", access_token: "none", tasks: ["ANALYZE"] },
          ],
        });
      },
      () => response(debugFacebook()),
      () => response(debugFacebook()),
    );
  const accounts = await createFacebookClient(net.options).discover({ app: APP, session: account });
  assert.deepEqual(
    accounts.map(row => row.target.id),
    ["55555", "66666"],
  );
  assert.ok(accounts.every(row => row.session.nonExpiring && row.session.expiresAt === null));
  assert.equal(accounts[0].session.subject, "55555");
  net.done();
});
test("Facebook connection check uses provider identity and actual posting permission", async () => {
  const net = network(
    () => response(debugFacebook()),
    url => {
      assert.equal(url.searchParams.get("fields"), "id,name,can_post");
      return response({ id: "12345", name: "Actual page", can_post: false });
    },
  );
  await errorKind(
    () =>
      createFacebookClient(net.options).check({
        app: APP,
        session: session("facebook"),
        target: context("facebook").target,
      }),
    "permission",
  );
  net.done();
});
test("Facebook rejects cross-app tokens and missing granted publishing scopes", async () => {
  for (const data of [debugFacebook({ app_id: "other" }), debugFacebook({ scopes: ["pages_show_list"] })]) {
    const net = network(() => response(data));
    await errorKind(
      () => createFacebookClient(net.options).discover({ app: APP, session: session("facebook") }),
      data.data.app_id === "other" ? "configuration" : "permission",
    );
    net.done();
  }
});
test("Facebook text preparation is inert and final feed POST returns the post ID", async () => {
  const ctx = context("facebook", "text"),
    net = network((url, init) => {
      assert.equal(url.pathname, "/v26.0/12345/feed");
      assert.equal(init.method, "POST");
      assert.equal(body(init).message, "Approved caption");
      return response({ id: "12345_99999" });
    }),
    client = createFacebookClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, true);
  assert.equal(net.calls.length, 0);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "12345_99999" });
  assert.equal(ctx.state.facebookPostId, "12345_99999");
  net.done();
});
test("Facebook JPEG publishing uses actual owned bytes and the separate post_id receipt", async () => {
  const ctx = context("facebook"),
    net = network(async (url, init) => {
      assert.equal(url.pathname, "/v26.0/12345/photos");
      assert.ok(init.body instanceof FormData);
      const fields = init.body as FormData;
      assert.equal(fields.get("alt_text_custom"), "Approved alt text");
      assert.equal(fields.get("published"), "true");
      assert.deepEqual(new Uint8Array(await (fields.get("source") as Blob).arrayBuffer()), ctx.media!.bytes);
      return response({ id: "88888", post_id: "12345_99999" });
    });
  assert.deepEqual(await createFacebookClient(net.options).publish(ctx), { outcome: "published", id: "12345_99999" });
  net.done();
});
test("Facebook Reel checkpoints capabilities before upload and confirms asynchronously without republishing", async () => {
  const ctx = context("facebook", "reel"),
    net = network(
      (url, init) => {
        assert.equal(body(init).upload_phase, "start");
        return response({ video_id: "44444", upload_url: "https://rupload.facebook.com/video-upload/v26.0/44444" });
      },
      (url, init) => {
        assert.equal(ctx.state.facebookVideoId, "44444");
        assert.equal(ctx.state.facebookUploadUrl, url.toString());
        assert.equal(headers(init).get("authorization"), "OAuth " + TOKEN);
        assert.equal(headers(init).get("offset"), "0");
        assert.equal(headers(init).get("file_size"), "100000");
        assert.equal(init.body, ctx.media!.bytes);
        return response({ success: true });
      },
      () => response({ status: { video_status: "ready" } }),
      (url, init) => {
        assert.equal(body(init).upload_phase, "finish");
        assert.equal(body(init).video_state, "PUBLISHED");
        return response({ success: true });
      },
      () => response({ status: { video_status: "processing", publishing_phase: { publish_status: "draft" } } }),
      () => response({ status: { video_status: "ready", publishing_phase: { publish_status: "published" } } }),
    ),
    client = createFacebookClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.deepEqual(await client.publish(ctx), { outcome: "pending", id: "44444" });
  assert.deepEqual(await client.reconcile(ctx), { outcome: "published", id: "44444" });
  assert.equal(
    net.calls.filter(call => call.init.method === "POST" && call.url.hostname === "graph.facebook.com").length,
    2,
  );
  net.done();
});
test("Facebook never sends provider credentials to an untrusted returned upload host", async () => {
  const ctx = context("facebook", "reel"),
    net = network(() =>
      response({ video_id: "44444", upload_url: "https://rupload.facebook.com.attacker.example/video-upload/44444" }),
    );
  await errorKind(() => createFacebookClient(net.options).prepare(ctx), "invalid");
  assert.equal(net.calls.length, 1);
  assert.equal(ctx.state.facebookVideoId, undefined);
  net.done();
});
test("Facebook Graph token code190 is expired even on HTTP400, and final malformed success is ambiguous", async () => {
  let net = network(() => response({ error: { code: 190, message: "RAW-ERROR " + TOKEN } }, 400));
  await errorKind(
    () => createFacebookClient(net.options).discover({ app: APP, session: session("facebook") }),
    "expired",
  );
  net = network(() => new Response("<html>RAW-ERROR " + TOKEN + "</html>"));
  await errorKind(() => createFacebookClient(net.options).publish(context("facebook", "text")), "ambiguous");
  net = network(() => response({ id: "photo-only" }));
  await errorKind(() => createFacebookClient(net.options).publish(context("facebook")), "ambiguous");
});

test("Threads OAuth uses form body, exchanges long-lived access and verifies scopes", async () => {
  const net = network(
    (url, init) => {
      assert.equal(url.toString(), "https://graph.threads.com/oauth/access_token");
      assert.equal(form(init).get("code"), "one-use");
      assert.equal(form(init).get("client_secret"), SECRET);
      return response({ access_token: "short", user_id: 12345 });
    },
    url => {
      assert.equal(url.searchParams.get("grant_type"), "th_exchange_token");
      assert.equal(url.searchParams.get("access_token"), "short");
      return response({ access_token: "long", expires_in: 5184000 });
    },
    () => response(debugThreads()),
  );
  const result = await createThreadsClient(net.options).exchange!({
    app: APP,
    redirectUri: "https://owned.example/callback",
    code: "one-use",
    verifier: "",
  });
  assert.equal(result.subject, "12345");
  assert.equal(result.accessToken, "long");
  assert.deepEqual(result.scopes, SCOPES.threads);
  net.done();
});
test("Threads destination discovery validates debugger identity before returning profile", async () => {
  const net = network(
    () => response(debugThreads()),
    url => {
      assert.equal(url.pathname, "/v1.0/me");
      return response({ id: "12345", username: "owner", name: "Actual profile" });
    },
  );
  const result = await createThreadsClient(net.options).discover({ app: APP, session: session("threads") });
  assert.equal(result[0].target.username, "owner");
  assert.equal(result[0].target.id, "12345");
  net.done();
  const wrong = network(() => response(debugThreads({ user_id: "77777" })));
  await errorKind(
    () => createThreadsClient(wrong.options).discover({ app: APP, session: session("threads") }),
    "configuration",
  );
});
test("Threads creates a container without auto_publish and publishes only after ready status", async () => {
  const ctx = context("threads", "text"),
    net = network(
      url => {
        assert.equal(url.pathname, "/v1.0/12345/threads_publishing_limit");
        return response({ data: [{ quota_usage: 0, config: { quota_total: 250 } }] });
      },
      (url, init) => {
        assert.equal(url.pathname, "/v1.0/12345/threads");
        assert.equal(form(init).get("media_type"), "TEXT");
        assert.equal(form(init).get("text"), "Approved caption");
        assert.equal(form(init).get("auto_publish_text"), null);
        return response({ id: "44444" });
      },
      () => response({ status: "IN_PROGRESS" }),
      () => response({ status: "FINISHED" }),
      (url, init) => {
        assert.equal(ctx.state.threadsContainerId, "44444");
        assert.equal(form(init).get("creation_id"), "44444");
        return response({ id: "99999" });
      },
    ),
    client = createThreadsClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "99999" });
  net.done();
});
test("Threads IMAGE and VIDEO use only supplied owned HTTPS media URLs", async () => {
  for (const kind of ["image", "reel"] as const) {
    const ctx = context("threads", kind),
      net = network(
        () => response({ data: [{ quota_usage: 0, config: { quota_total: 250 } }] }),
        (url, init) => {
          const fields = form(init);
          assert.equal(fields.get(kind === "image" ? "image_url" : "video_url"), ctx.mediaUrl);
          assert.equal(fields.get("media_type"), kind === "image" ? "IMAGE" : "VIDEO");
          assert.equal(fields.get("alt_text"), ctx.post.altText);
          return response({ id: "44444" });
        },
      );
    await createThreadsClient(net.options).prepare(ctx);
    assert.equal(net.calls.length, 2);
    net.done();
  }
});
test("Threads quota exhaustion prevents container creation", async () => {
  const net = network(() => response({ data: [{ quota_usage: 250, config: { quota_total: 250 } }] }));
  await errorKind(() => createThreadsClient(net.options).prepare(context("threads", "text")), "quota");
  assert.equal(net.calls.length, 1);
  net.done();
});
test("Threads final ambiguity reconciles the exact known container and never fabricates a public ID", async () => {
  const ctx = context("threads", "text");
  ctx.state = { threadsContainerId: "44444", threadsReady: true };
  const net = network(
      () => {
        throw new Error("RAW-ERROR " + TOKEN);
      },
      () => response({ id: "44444", status: "PUBLISHED" }),
    ),
    client = createThreadsClient(net.options);
  await errorKind(() => client.publish(ctx), "ambiguous");
  assert.deepEqual(await client.reconcile(ctx), { outcome: "published", id: null });
  net.done();
});
test("Threads refresh renews valid older access but refuses expired or too-young access", async () => {
  const account = session("threads"),
    net = network(
      url => {
        assert.equal(url.pathname, "/refresh_access_token");
        assert.equal(url.searchParams.get("grant_type"), "th_refresh_token");
        return response({ access_token: "renewed", expires_in: 5184000 });
      },
      () => response(debugThreads()),
    );
  const client = createThreadsClient(net.options),
    result = await client.refresh!({ app: APP, session: account });
  assert.equal(result.accessToken, "renewed");
  assert.equal(result.issuedAt, AT);
  net.done();
  await errorKind(
    () => createThreadsClient(network().options).refresh!({ app: APP, session: { ...account, issuedAt: AT } }),
    "configuration",
  );
  await errorKind(
    () =>
      createThreadsClient(network().options).refresh!({
        app: APP,
        session: { ...account, expiresAt: "2026-10-30T00:00:00Z" },
      }),
    "expired",
  );
});
test("Threads rejects over-budget UTF8 captions and unknown status shapes", async () => {
  const ctx = context("threads", "text");
  ctx.post.caption = "😀".repeat(126);
  assert.throws(() => createThreadsClient(network().options).validate(ctx.post, null), ConnectorError);
  const net = network(() => response({ status: "unexpected", message: TOKEN }));
  ctx.post.caption = "Allowed";
  ctx.state.threadsContainerId = "44444";
  await errorKind(() => createThreadsClient(net.options).poll(ctx), "invalid");
  net.done();
});

test("LinkedIn requests organizational scopes only when explicitly enabled and allowlisted", () => {
  const client = createLinkedinClient(network().options),
    input = {
      app: { ...APP, scopes: ["r_organization_admin", "w_organization_social", "arbitrary-secret-scope"] },
      redirectUri: "https://owned.example/callback",
      state: "csrf",
      challenge: "",
    },
    url = new URL(client.authorization!(input)),
    scope = url.searchParams.get("scope")!;
  assert.ok(scope.includes("w_organization_social"));
  assert.ok(scope.includes("r_organization_admin"));
  assert.ok(!scope.includes("arbitrary-secret-scope"));
  assert.ok(
    !new URL(client.authorization!({ ...input, app: APP })).searchParams
      .get("scope")!
      .includes("w_organization_social"),
  );
});
test("LinkedIn OAuth checks actual token introspection and OIDC identity", async () => {
  const net = network(
    (url, init) => {
      assert.equal(url.pathname, "/oauth/v2/accessToken");
      assert.equal(form(init).get("client_secret"), SECRET);
      assert.equal(form(init).get("code"), "one-use");
      return response({ access_token: "linkedin-access", expires_in: 5184000 });
    },
    (url, init) => {
      assert.equal(url.pathname, "/oauth/v2/introspectToken");
      assert.equal(form(init).get("token"), "linkedin-access");
      return response(introspect());
    },
    url => {
      assert.equal(url.pathname, "/v2/userinfo");
      return response({ sub: "person1", name: "Actual profile" });
    },
  );
  const result = await createLinkedinClient(net.options).exchange!({
    app: APP,
    redirectUri: "https://owned.example/callback",
    code: "one-use",
    verifier: "",
  });
  assert.equal(result.subject, "urn:li:person:person1");
  assert.equal(result.refreshToken, undefined);
  net.done();
});
test("LinkedIn discovery uses approved actual ACL roles and ignores viewer or requested organizations", async () => {
  const account = session("linkedin"),
    granted = [...SCOPES.linkedin, "r_organization_admin", "w_organization_social"],
    net = network(
      () => response(introspect({ scope: granted.join(" ") })),
      () => response({ sub: "person1", name: "Profile" }),
      url => {
        assert.equal(url.searchParams.get("q"), "roleAssignee");
        assert.equal(url.searchParams.get("state"), "APPROVED");
        return response({
          elements: [
            {
              organization: "urn:li:organization:55555",
              roleAssignee: account.subject,
              role: "CONTENT_ADMINISTRATOR",
              state: "APPROVED",
            },
            {
              organization: "urn:li:organization:66666",
              roleAssignee: account.subject,
              role: "ANALYST",
              state: "APPROVED",
            },
            {
              organization: "urn:li:organization:77777",
              roleAssignee: account.subject,
              role: "ADMINISTRATOR",
              state: "REQUESTED",
            },
          ],
        });
      },
      () => response({ localizedName: "Actual organization" }),
    );
  const result = await createLinkedinClient(net.options).discover({ app: APP, session: account });
  assert.deepEqual(
    result.map(row => row.target.id),
    [account.subject, "urn:li:organization:55555"],
  );
  net.done();
});
test("LinkedIn image upload checkpoints its URN, sends Bearer only to approved image host and permits write-only publishing", async () => {
  const ctx = context("linkedin"),
    net = network(
      (url, init) => {
        assert.equal(url.pathname, "/rest/images");
        assert.equal(url.searchParams.get("action"), "initializeUpload");
        assert.equal(body(init).initializeUploadRequest.owner, ctx.target.id);
        assert.equal(headers(init).get("linkedin-version"), "202610");
        assert.equal(headers(init).get("x-restli-protocol-version"), "2.0.0");
        return response({
          value: {
            image: "urn:li:image:image1",
            uploadUrl: "https://www.linkedin.com/dms-uploads/image1?signature=private",
            uploadUrlExpiresAt: Date.parse(AT) + 3600000,
          },
        });
      },
      (url, init) => {
        assert.equal(ctx.state.linkedinMediaId, "urn:li:image:image1");
        assert.equal(init.method, "PUT");
        assert.equal(headers(init).get("authorization"), "Bearer " + TOKEN);
        return new Response(null, { status: 201 });
      },
      (url, init) => {
        assert.equal(url.pathname, "/rest/posts");
        assert.equal(body(init).content.media.altText, "Approved alt text");
        assert.equal(body(init).author, ctx.target.id);
        assert.equal(body(init).lifecycleState, "PUBLISHED");
        return new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:share:99999" } });
      },
    ),
    client = createLinkedinClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, true);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.equal(net.calls.length, 2);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "urn:li:share:99999" });
  assert.equal(await client.reconcile(ctx), null);
  assert.equal(net.calls.length, 3);
  net.done();
});
test("LinkedIn video uploads inclusive parts without OAuth, checkpoints ETags, finalizes and waits for AVAILABLE", async () => {
  const ctx = context("linkedin", "reel"),
    net = network(
      () =>
        response({
          value: {
            video: "urn:li:video:video1",
            uploadToken: "upload-token",
            uploadInstructions: [
              { uploadUrl: "https://www.linkedin.com/dms-uploads/part1?signature=one", firstByte: 0, lastByte: 49999 },
              {
                uploadUrl: "https://www.linkedin.com/dms-uploads/part2?signature=two",
                firstByte: 50000,
                lastByte: 99999,
              },
            ],
            uploadUrlsExpireAt: Date.parse(AT) + 3600000,
          },
        }),
      (url, init) => {
        assert.equal(ctx.state.linkedinMediaId, "urn:li:video:video1");
        assert.ok(!headers(init).has("authorization"));
        assert.equal((init.body as Uint8Array).length, 50000);
        return new Response(null, { status: 200, headers: { etag: "etag-one" } });
      },
      (url, init) => {
        assert.deepEqual(ctx.state.linkedinPartIds, ["etag-one"]);
        assert.ok(!headers(init).has("authorization"));
        return new Response(null, { status: 200, headers: { etag: "etag-two" } });
      },
      (url, init) => {
        assert.equal(url.searchParams.get("action"), "finalizeUpload");
        assert.deepEqual(body(init).finalizeUploadRequest, {
          video: "urn:li:video:video1",
          uploadToken: "upload-token",
          uploadedPartIds: ["etag-one", "etag-two"],
        });
        assert.equal(ctx.state.linkedinFinalizing, true);
        return new Response(null, { status: 204 });
      },
      () => response({ id: "urn:li:video:video1", status: "PROCESSING" }),
      () => response({ id: "urn:li:video:video1", status: "AVAILABLE" }),
      (url, init) => {
        assert.equal(body(init).content.media.id, "urn:li:video:video1");
        assert.equal(body(init).content.media.title, "Approved title");
        return new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:ugcPost:99999" } });
      },
    ),
    client = createLinkedinClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "urn:li:ugcPost:99999" });
  net.done();
});
test("LinkedIn rejects foreign upload hosts and non-contiguous video upload ranges before uploading", async () => {
  for (const bad of [
    {
      video: "urn:li:video:video1",
      uploadToken: "",
      uploadInstructions: [
        { uploadUrl: "https://www.linkedin.com.attacker.example/dms-uploads", firstByte: 0, lastByte: 99999 },
      ],
    },
    {
      video: "urn:li:video:video1",
      uploadToken: "",
      uploadInstructions: [{ uploadUrl: "https://www.linkedin.com/dms-uploads", firstByte: 1, lastByte: 99999 }],
    },
  ]) {
    const net = network(() => response({ value: bad }));
    await errorKind(() => createLinkedinClient(net.options).prepare(context("linkedin", "reel")), "invalid");
    assert.equal(net.calls.length, 1);
    net.done();
  }
});
test("LinkedIn final success requires x-restli-id and never retries a lost or malformed receipt", async () => {
  const net = network(() => new Response(null, { status: 201 }));
  await errorKind(() => createLinkedinClient(net.options).publish(context("linkedin", "text")), "ambiguous");
  assert.equal(net.calls.length, 1);
  net.done();
});
test("LinkedIn refresh exists only for actually issued refresh tokens and validates the same subject", async () => {
  const account = { ...session("linkedin"), refreshToken: "old-refresh", refreshExpiresAt: "2027-01-01T00:00:00Z" },
    net = network(
      (url, init) => {
        assert.equal(form(init).get("grant_type"), "refresh_token");
        assert.equal(form(init).get("refresh_token"), "old-refresh");
        return response({
          access_token: "new-access",
          expires_in: 5184000,
          refresh_token: "new-refresh",
          refresh_token_expires_in: 8640000,
        });
      },
      () => response(introspect()),
      () => response({ sub: "person1", name: "Profile" }),
    );
  const result = await createLinkedinClient(net.options).refresh!({ app: APP, session: account });
  assert.equal(result.refreshToken, "new-refresh");
  assert.equal(result.subject, account.subject);
  net.done();
  await errorKind(
    () => createLinkedinClient(network().options).refresh!({ app: APP, session: session("linkedin") }),
    "expired",
  );
});
test("LinkedIn read reconciliation is optional and matches author plus published lifecycle", async () => {
  const ctx = context("linkedin", "text");
  ctx.state.linkedinPostId = "urn:li:share:99999";
  ctx.session.scopes.push("r_member_social");
  const net = network(url => {
    assert.equal(url.pathname, "/rest/posts/urn%3Ali%3Ashare%3A99999");
    return response({ id: "urn:li:share:99999", author: ctx.target.id, lifecycleState: "PUBLISHED" });
  });
  assert.deepEqual(await createLinkedinClient(net.options).reconcile(ctx), {
    outcome: "published",
    id: "urn:li:share:99999",
  });
  net.done();
});

test("Pinterest OAuth uses confidential Basic auth, continuous refresh and actual account identity", async () => {
  const net = network(
    (url, init) => {
      assert.equal(url.pathname, "/v5/oauth/token");
      assert.equal(
        headers(init).get("authorization"),
        "Basic " + Buffer.from(APP.clientId + ":" + SECRET).toString("base64"),
      );
      assert.equal(form(init).get("continuous_refresh"), "true");
      assert.equal(form(init).get("code"), "one-use");
      return response({
        access_token: "pina-access",
        refresh_token: "pinr-refresh",
        expires_in: 2592000,
        refresh_token_expires_in: 5184000,
        scope: SCOPES.pinterest.join(" "),
      });
    },
    () => response(identityPinterest),
  );
  const result = await createPinterestClient(net.options).exchange!({
    app: APP,
    redirectUri: "https://owned.example/callback",
    code: "one-use",
    verifier: "",
  });
  assert.equal(result.subject, "22222");
  assert.equal(result.refreshExpiresAt, "2026-12-31T12:00:00.000Z");
  net.done();
});
test("Pinterest board discovery returns only own public non-ad boards and follows safe bookmark pagination", async () => {
  const net = network(
    () => response(identityPinterest),
    url => {
      assert.equal(url.searchParams.get("privacy"), "PUBLIC");
      return response({
        items: [
          { id: "33333", name: "Owned", owner: { username: "owner" }, privacy: "PUBLIC" },
          { id: "55555", name: "Foreign group", owner: { username: "someone" }, privacy: "PUBLIC" },
          { id: "66666", name: "Private", owner: { username: "owner" }, privacy: "SECRET" },
          { id: "77777", name: "Ad board", owner: { username: "owner" }, privacy: "PUBLIC", is_ads_only: true },
        ],
        bookmark: "opaque-next",
      });
    },
    url => {
      assert.equal(url.searchParams.get("bookmark"), "opaque-next");
      assert.equal(url.hostname, "api.pinterest.com");
      return response({ items: [], bookmark: null });
    },
  );
  const result = await createPinterestClient(net.options).discover({ app: APP, session: session("pinterest") });
  assert.deepEqual(
    result.map(row => row.target.id),
    ["33333"],
  );
  net.done();
});
test("Pinterest connection check rejects a forged foreign board despite valid account access", async () => {
  const net = network(
    () => response(identityPinterest),
    () => response({ id: "33333", name: "Foreign", owner: { username: "other" }, privacy: "PUBLIC" }),
  );
  await errorKind(
    () =>
      createPinterestClient(net.options).check({
        app: APP,
        session: session("pinterest"),
        target: context("pinterest").target,
      }),
    "permission",
  );
  net.done();
});
test("Pinterest image preparation is inert and final base64 Pin uses exact bytes plus explicit board", async () => {
  const ctx = context("pinterest");
  ctx.post.providerOptions = { link: "https://owned.example/article" };
  const net = network((url, init) => {
      assert.equal(url.pathname, "/v5/pins");
      assert.deepEqual(body(init).media_source, {
        source_type: "image_base64",
        content_type: "image/jpeg",
        data: "AQIDBA==",
      });
      assert.equal(body(init).board_id, "33333");
      assert.equal(body(init).link, "https://owned.example/article");
      assert.equal(body(init).alt_text, "Approved alt text");
      return response({ id: "99999", board_id: "33333" }, 201);
    }),
    client = createPinterestClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, true);
  assert.equal(net.calls.length, 0);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "99999" });
  net.done();
});
test("Pinterest video checkpoints S3 capability, uploads multipart without Bearer and publishes keyframe cover0", async () => {
  const ctx = context("pinterest", "reel"),
    net = network(
      (url, init) => {
        assert.equal(url.pathname, "/v5/media");
        assert.deepEqual(body(init), { media_type: "video" });
        return response(pinUpload);
      },
      async (url, init) => {
        assert.equal(ctx.state.pinterestMediaId, "44444");
        assert.equal(ctx.state.pinterestUploadUrl, url.toString());
        assert.ok(!headers(init).has("authorization"));
        assert.ok(!headers(init).has("content-type"));
        assert.ok(init.body instanceof FormData);
        const data = init.body as FormData;
        assert.equal(data.get("x-amz-signature"), "signed-secret");
        assert.equal((await (data.get("file") as Blob).arrayBuffer()).byteLength, 100000);
        return new Response(null, { status: 204 });
      },
      () => response({ media_id: "44444", media_type: "video", status: "processing" }),
      () => response({ media_id: "44444", media_type: "video", status: "succeeded" }),
      (url, init) => {
        assert.deepEqual(body(init).media_source, {
          source_type: "video_id",
          media_id: "44444",
          cover_image_key_frame_time: 0,
        });
        return response({ id: "99999", board_id: "33333" });
      },
    ),
    client = createPinterestClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  assert.deepEqual(await client.publish(ctx), { outcome: "published", id: "99999" });
  net.done();
});
test("Pinterest rejects untrusted upload destinations and incomplete signed parameters before file transfer", async () => {
  for (const value of [
    { ...pinUpload, upload_url: "https://pinterest-media-upload.s3-accelerate.amazonaws.com.attacker.example/" },
    { ...pinUpload, upload_parameters: { key: "video" } },
  ]) {
    const net = network(() => response(value));
    await errorKind(() => createPinterestClient(net.options).prepare(context("pinterest", "reel")), "invalid");
    assert.equal(net.calls.length, 1);
    net.done();
  }
});
test("Pinterest refresh rotates both tokens and confirms the original account", async () => {
  const account = { ...session("pinterest"), refreshToken: "old-refresh" },
    net = network(
      (url, init) => {
        assert.equal(form(init).get("grant_type"), "refresh_token");
        assert.equal(form(init).get("refresh_token"), "old-refresh");
        return response({
          access_token: "new-access",
          refresh_token: "new-refresh",
          expires_in: 2592000,
          refresh_token_expires_in: 5184000,
          scope: SCOPES.pinterest.join(","),
        });
      },
      () => response(identityPinterest),
    );
  const result = await createPinterestClient(net.options).refresh!({ app: APP, session: account });
  assert.equal(result.refreshToken, "new-refresh");
  assert.equal(result.subject, "22222");
  net.done();
});
test("Pinterest missing permission scopes are rejected before destination discovery", async () => {
  const net = network();
  await errorKind(
    () =>
      createPinterestClient(net.options).discover({
        app: APP,
        session: { ...session("pinterest"), scopes: ["pins:write"] },
      }),
    "permission",
  );
  assert.equal(net.calls.length, 0);
});
test("Pinterest ambiguous final data never invents a Pin ID or a board match", async () => {
  for (const data of [{}, { id: "99999", board_id: "55555" }, null]) {
    const net = network(() => response(data));
    await errorKind(() => createPinterestClient(net.options).publish(context("pinterest")), "ambiguous");
    assert.equal(net.calls.length, 1);
    net.done();
  }
});
test("Pinterest exact known Pin ID can be reconciled only on the chosen board", async () => {
  const ctx = context("pinterest");
  ctx.state.pinterestPinId = "99999";
  const net = network(() => response({ id: "99999", board_id: "33333" }));
  assert.deepEqual(await createPinterestClient(net.options).reconcile(ctx), { outcome: "published", id: "99999" });
  net.done();
});
test("Pinterest rejects title/description/alt-text limits before preparation or final upload", async () => {
  for (const field of ["title", "caption", "altText"] as const) {
    const ctx = context("pinterest"),
      net = network();
    ctx.post[field] = "x".repeat(field === "title" ? 101 : field === "caption" ? 801 : 501);
    const client = createPinterestClient(net.options);
    await errorKind(() => client.prepare(ctx), "invalid");
    await errorKind(() => client.publish(ctx), "invalid");
    assert.equal(net.calls.length, 0);
  }
});

test("Facebook accepted Reel finish stays pending even if the immediate status read fails", async () => {
  const ctx = context("facebook", "reel");
  ctx.state = { facebookVideoId: "44444", facebookReady: true };
  const net = network(
    () => response({ success: true }),
    () => {
      throw new Error("RAW-ERROR " + TOKEN);
    },
  );
  assert.deepEqual(await createFacebookClient(net.options).publish(ctx), { outcome: "pending", id: "44444" });
  assert.equal(ctx.state.facebookPublishAccepted, true);
  net.done();
});
test("Threads invalid media URL is rejected before quota or creation requests", async () => {
  const ctx = context("threads"),
    net = network();
  ctx.mediaUrl = "http://127.0.0.1/private";
  await errorKind(() => createThreadsClient(net.options).prepare(ctx), "invalid");
  assert.equal(net.calls.length, 0);
});
test("LinkedIn explicit article links are sent without fetching the URL on this server", async () => {
  const ctx = context("linkedin", "text");
  ctx.post.providerOptions = { link: "https://owned.example/article", title: "Reviewed article" };
  const net = network((url, init) => {
    assert.equal(url.hostname, "api.linkedin.com");
    assert.deepEqual(body(init).content, {
      article: { source: "https://owned.example/article", title: "Reviewed article" },
    });
    return new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:share:99999" } });
  });
  assert.deepEqual(await createLinkedinClient(net.options).publish(ctx), {
    outcome: "published",
    id: "urn:li:share:99999",
  });
  net.done();
});
test("LinkedIn handles an advertised final chunk boundary beyond the actual small file", async () => {
  const ctx = context("linkedin", "reel"),
    net = network(
      () =>
        response({
          value: {
            video: "urn:li:video:video1",
            uploadToken: "",
            uploadInstructions: [
              { uploadUrl: "https://www.linkedin.com/dms-uploads/video", firstByte: 0, lastByte: 4194303 },
            ],
          },
        }),
      (url, init) => {
        assert.equal((init.body as Uint8Array).length, 100000);
        assert.deepEqual(ctx.state.linkedinUploadInstructions, [
          { uploadUrl: "https://www.linkedin.com/dms-uploads/video", firstByte: 0, lastByte: 99999 },
        ]);
        return new Response(null, { status: 200, headers: { etag: "single-part" } });
      },
      () => new Response(null, { status: 204 }),
    );
  assert.equal((await createLinkedinClient(net.options).prepare(ctx)).ready, false);
  net.done();
});
test("LinkedIn organization images wait for real media availability after upload", async () => {
  const ctx = context("linkedin");
  ctx.target = { id: "urn:li:organization:55555", kind: "organization", label: "Organization" };
  ctx.session.scopes.push("w_organization_social");
  const net = network(
      () =>
        response({ value: { image: "urn:li:image:image1", uploadUrl: "https://www.linkedin.com/dms-uploads/image1" } }),
      () => new Response(null, { status: 201 }),
      () => response({ id: "urn:li:image:image1", status: "PROCESSING" }),
      () => response({ id: "urn:li:image:image1", status: "AVAILABLE" }),
    ),
    client = createLinkedinClient(net.options);
  assert.equal((await client.prepare(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, false);
  assert.equal((await client.poll(ctx)).ready, true);
  net.done();
});
test("LinkedIn missing part ETag prevents finalize or public creation", async () => {
  const ctx = context("linkedin", "reel"),
    net = network(
      () =>
        response({
          value: {
            video: "urn:li:video:video1",
            uploadToken: "",
            uploadInstructions: [
              { uploadUrl: "https://www.linkedin.com/dms-uploads/video", firstByte: 0, lastByte: 99999 },
            ],
          },
        }),
      () => new Response(null, { status: 200 }),
    );
  await errorKind(() => createLinkedinClient(net.options).prepare(ctx), "invalid");
  assert.equal(net.calls.length, 2);
  assert.equal(ctx.state.linkedinFinalized, undefined);
  net.done();
});
test("LinkedIn inactive introspected tokens and mismatched OIDC subjects cannot connect", async () => {
  let net = network(() => response(introspect({ active: false })));
  await errorKind(
    () => createLinkedinClient(net.options).discover({ app: APP, session: session("linkedin") }),
    "expired",
  );
  net.done();
  net = network(
    () => response(introspect()),
    () => response({ sub: "someoneElse", name: "Other profile" }),
  );
  await errorKind(
    () => createLinkedinClient(net.options).discover({ app: APP, session: session("linkedin") }),
    "configuration",
  );
  net.done();
});
test("Pinterest unknown media state or mismatched ID never becomes ready", async () => {
  for (const data of [
    { media_id: "44444", status: "unexpected" },
    { media_id: "55555", status: "succeeded" },
  ]) {
    const ctx = context("pinterest", "reel");
    ctx.state.pinterestMediaId = "44444";
    const net = network(() => response(data));
    await errorKind(() => createPinterestClient(net.options).poll(ctx), "invalid");
    net.done();
  }
});
test("All optional destination links reject credentials and non-HTTPS schemes before network", async () => {
  for (const provider of Object.keys(factories) as (keyof typeof factories)[]) {
    const ctx = context(provider, provider === "pinterest" ? "image" : "text"),
      net = network();
    ctx.post.providerOptions = { link: "https://user:secret@attacker.example/" };
    const client = factories[provider](net.options);
    await errorKind(() => client.prepare(ctx), "invalid");
    await errorKind(() => client.publish(ctx), "invalid");
    assert.equal(net.calls.length, 0);
  }
});

test("Facebook Page token expiry is explicit and a finite data-access deadline is preserved", async () => {
  const until = Math.floor(Date.parse(AT) / 1000) + 86400,
    net = network(
      () => response(debugFacebook()),
      () => response({ data: [{ id: "55555", name: "Own", access_token: "page-private", tasks: ["CREATE_CONTENT"] }] }),
      () => response(debugFacebook({ expires_at: 0, data_access_expires_at: until })),
    );
  const values = await createFacebookClient(net.options).discover({
    app: APP,
    session: { ...session("facebook"), extra: { facebookLongLived: "true" } },
  });
  assert.equal(values[0].session.nonExpiring, false);
  assert.equal(values[0].session.expiresAt, "2026-11-02T12:00:00.000Z");
  net.done();
});
