import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createInstagramClient } from "./instagram";
import { ConnectorError, type ProviderContext, type ProviderSession } from "./provider-contract";
import { connectorAppSaveSchema, instagramLoginMode, INSTAGRAM_UNIFIED_SCOPES } from "../../../social/connectors/model";

export const unifiedInstagramCases: { name: string; run: () => void | Promise<void> }[] = [];
const test = (name: string, run: () => void | Promise<void>) => unifiedInstagramCases.push({ name, run });
const at = "2026-11-02T12:00:00.000Z",
  appId = "1511276847505999",
  configId = "1641781684336999",
  accountId = "17841400000000123",
  systemId = "100000000001234",
  businessId = "1850320162648999";
function fixture() {
  const calls: { url: URL; init: RequestInit }[] = [],
    state = {
      portfolio: false,
      type: "SYSTEM_USER",
      refreshSwap: false,
      quotaDenied: false,
      quotaMalformed: false,
      valid: true,
      appId,
      systemId,
      businessId,
      scopes: [...INSTAGRAM_UNIFIED_SCOPES],
      expiresAt: Math.floor(Date.parse(at) / 1000) + 5184000,
      dataAccessExpiresAt: 0,
      accounts: [
        { id: accountId, username: "own_brand" },
        { id: "17841400000000456", username: "another_brand" },
      ],
      profileId: accountId,
      accountType: "BUSINESS",
      pagination: false,
      failFinal: false,
      container: "FINISHED",
    };
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    assert.equal(url.hostname, "graph.facebook.com");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    if (url.pathname.endsWith("/oauth/access_token")) {
      if (url.searchParams.get("grant_type") === "fb_exchange_token") {
        assert.equal(url.searchParams.get("set_token_expires_in_60_days"), "true");
        assert.equal(url.searchParams.get("fb_exchange_token"), "fixture-system-token-private");
        state.expiresAt += 5184000;
        if (state.refreshSwap) state.systemId = "100000000009999";
        return Response.json({ access_token: "fixture-renewed-token-private", expires_in: 5184000 });
      }
      return Response.json({ access_token: "fixture-system-token-private", token_type: "bearer" });
    }
    if (url.pathname.endsWith("/debug_token"))
      return Response.json({
        data: {
          type: state.type,
          is_valid: state.valid,
          app_id: state.appId,
          user_id: state.systemId,
          scopes: state.scopes,
          expires_at: state.expiresAt,
          data_access_expires_at: state.dataAccessExpiresAt,
        },
      });
    if (url.pathname.endsWith("/me")) {
      assert.equal(url.searchParams.get("fields"), state.portfolio ? "id" : "client_business_id");
      return Response.json({ id: systemId, ...(state.portfolio ? {} : { client_business_id: state.businessId }) });
    }
    if (url.pathname.endsWith("/assigned_instagram_accounts"))
      return Response.json({
        data: state.pagination ? [] : state.accounts,
        ...(state.pagination
          ? {
              paging: {
                next: "https://untrusted.invalid/?access_token=do-not-follow",
                cursors: { after: "repeated-cursor" },
              },
            }
          : {}),
      });
    if (url.pathname.endsWith("/" + accountId)) {
      assert.equal(url.searchParams.get("fields"), "id,username");
      return Response.json({ id: state.profileId, username: "own_brand" });
    }
    if (url.pathname.endsWith("/content_publishing_limit"))
      return state.quotaDenied
        ? Response.json({ error: { message: "private fixture detail" } }, { status: 403 })
        : Response.json({ data: state.quotaMalformed ? [] : [{ quota_usage: 0, config: { quota_total: 100 } }] });
    if (url.pathname.endsWith("/media_publish")) {
      if (state.failFinal) throw new Error("private provider detail");
      return Response.json({ id: "18000000000000123" });
    }
    if (url.pathname.endsWith("/media")) return Response.json({ id: "18000000000000999" });
    if (url.pathname.endsWith("/18000000000000999")) return Response.json({ status_code: state.container });
    throw new Error("Unexpected fixture request " + url.pathname);
  };
  const client = createInstagramClient({ fetch: fetcher, now: () => at }),
    app = {
      clientId: appId,
      clientSecret: "fixture-meta-secret-private",
      instagramLoginMode: "unified" as const,
      configurationId: configId,
    },
    session: ProviderSession = {
      accessToken: "fixture-system-token-private",
      subject: accountId,
      issuedAt: at,
      expiresAt: "2027-01-01T12:00:00.000Z",
      scopes: [...INSTAGRAM_UNIFIED_SCOPES],
      extra: {
        instagramLoginMode: "unified",
        configurationId: configId,
        systemUserId: systemId,
        clientBusinessId: businessId,
      },
    };
  const exchange = () =>
    client.exchange!({
      app,
      redirectUri: "https://owned.example/api/social/connectors/callback/instagram",
      code: "one-use-code",
      verifier: "unused",
    });
  return { calls, state, client, app, session, exchange };
}
test("Unified Login defaults only new app forms; persisted legacy records retain their original protocol", () => {
  assert.equal(instagramLoginMode(), "unified");
  assert.equal(instagramLoginMode({ revision: 0 }), "unified");
  assert.equal(instagramLoginMode({ revision: 1 }), "instagram");
  assert.equal(instagramLoginMode({ revision: 1, instagramLoginMode: "unified" }), "unified");
});
test("Unified Login requires an explicit numeric configuration belonging only to Instagram", () => {
  const base = {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    baseRevision: 0,
    clientId: appId,
    clientSecret: "own-secret",
    instagramLoginMode: "unified",
  };
  assert.equal(connectorAppSaveSchema.safeParse(base).success, false);
  assert.equal(
    connectorAppSaveSchema.safeParse({ ...base, configurationId: "https://untrusted.example" }).success,
    false,
  );
  assert.equal(connectorAppSaveSchema.safeParse({ ...base, configurationId: configId }).success, true);
  assert.equal(
    connectorAppSaveSchema.safeParse({ ...base, configurationId: configId, platform: "threads" }).success,
    false,
  );
  assert.equal(
    connectorAppSaveSchema.safeParse({ ...base, configurationId: configId, instagramLoginMode: "instagram" }).success,
    false,
  );
});
test("Unified Login authorization uses config_id, exact callback and state without app secrets or legacy scopes", () => {
  const f = fixture(),
    url = new URL(
      f.client.authorization!({
        app: f.app,
        redirectUri: "https://owned.example/callback",
        state: "unguessable-state",
        challenge: "unused",
      }),
    );
  assert.equal(url.origin, "https://www.facebook.com");
  assert.equal(url.pathname, "/dialog/oauth");
  assert.equal(url.searchParams.get("config_id"), configId);
  assert.equal(url.searchParams.get("prompt"), "login");
  assert.equal(url.searchParams.get("state"), "unguessable-state");
  assert.equal(url.searchParams.get("redirect_uri"), "https://owned.example/callback");
  assert.equal(url.searchParams.get("scope"), null);
  assert.ok(!url.href.includes(f.app.clientSecret));
});
test("Unified code exchange verifies app, scopes, expiry, portfolio and system user before discovering Instagram targets", async () => {
  const f = fixture(),
    session = await f.exchange();
  assert.equal(session.subject, systemId);
  assert.equal(session.extra?.clientBusinessId, businessId);
  assert.equal(session.extra?.configurationId, configId);
  assert.equal(session.nonExpiring, false);
  const choices = await f.client.discover({ app: f.app, session });
  assert.equal(choices.length, 2);
  assert.deepEqual(
    choices.map(x => x.target.username),
    ["own_brand", "another_brand"],
  );
  assert.equal(choices[0].session.subject, accountId);
  assert.equal(choices[0].session.extra?.systemUserId, systemId);
  assert.ok(
    f.calls.every(
      call =>
        !call.url.pathname.endsWith("/access_token") ||
        call.url.searchParams.get("client_secret") === f.app.clientSecret,
    ),
  );
  assert.ok(!JSON.stringify(choices.map(x => x.target)).includes("private"));
});
test("Unified Login rejects wrong app, incomplete permissions, invalid or expired access and mismatched system identity", async () => {
  for (const patch of [
    { appId: "1511276847505000" },
    { scopes: [INSTAGRAM_UNIFIED_SCOPES[0]] },
    { valid: false },
    { expiresAt: 1 },
    { systemId: "100000000009999" },
    { businessId: "" },
  ]) {
    const f = fixture();
    Object.assign(f.state, patch);
    await assert.rejects(f.exchange, ConnectorError);
  }
});
test("Unified Login accepts non-expiring access only when Meta explicitly confirms it and respects data-access expiry", async () => {
  const f = fixture();
  f.state.expiresAt = 0;
  const session = await f.exchange();
  assert.equal(session.nonExpiring, true);
  assert.equal(session.expiresAt, null);
  f.state.dataAccessExpiresAt = Math.floor(Date.parse(at) / 1000) + 86400;
  const limited = await f.exchange();
  assert.equal(limited.nonExpiring, false);
  assert.equal(limited.expiresAt, "2026-11-03T12:00:00.000Z");
});
test("Unified account checks reject removed assets, changed portfolios and substituted Instagram IDs", async () => {
  for (const patch of [{ accounts: [] }, { businessId: "1850320162648000" }, { profileId: "17841400000000999" }]) {
    const f = fixture();
    Object.assign(f.state, patch);
    await assert.rejects(
      () =>
        f.client.check({ app: f.app, session: f.session, target: { id: accountId, kind: "profile", label: "Own" } }),
      ConnectorError,
    );
  }
});
test("Unified pagination stays on the trusted Graph host and rejects repeating or incomplete account lists", async () => {
  const f = fixture();
  f.state.pagination = true;
  await assert.rejects(() => f.client.discover({ app: f.app, session: f.session }), ConnectorError);
  assert.ok(f.calls.every(call => call.url.hostname === "graph.facebook.com"));
  assert.equal(f.calls.filter(call => call.url.pathname.endsWith("/assigned_instagram_accounts")).length, 2);
});
test("Unified sessions cannot be reused with a changed login protocol or configuration", async () => {
  const f = fixture();
  for (const app of [
    { ...f.app, configurationId: "1641781684336000" },
    { ...f.app, instagramLoginMode: "instagram" as const },
  ])
    await assert.rejects(
      () => f.client.check({ app, session: f.session, target: { id: accountId, kind: "profile", label: "Own" } }),
      ConnectorError,
    );
  assert.equal(f.calls.length, 0);
});
test("Unified system-user access never goes through legacy Instagram token refresh", async () => {
  const f = fixture();
  await assert.rejects(
    () => f.client.refresh!({ app: f.app, session: f.session }),
    error => error instanceof ConnectorError && error.kind === "expired",
  );
  assert.equal(f.calls.length, 0);
});
test("Unified media uses explicit Instagram paths and Graph Facebook for prepare, poll, publish and read-only recovery", async () => {
  const f = fixture(),
    context = {
      app: f.app,
      session: f.session,
      now: at,
      key: "fixture-job",
      target: { id: accountId, kind: "profile", label: "Own" },
      post: {
        id: randomUUID(),
        generation: 1,
        kind: "image",
        caption: "Approved content",
        altText: "Own image",
        title: "Own",
        scheduledAt: at,
      },
      media: { bytes: new Uint8Array(100), mimeType: "image/jpeg", width: 1080, height: 1350, sha256: "a".repeat(64) },
      mediaUrl: "https://owned.example/signed-media",
      state: {},
      checkpoint: async value => {
        context.state = value;
      },
    } as ProviderContext;
  assert.equal((await f.client.prepare(context)).ready, false);
  assert.equal((await f.client.poll(context)).ready, true);
  assert.equal((await f.client.publish(context)).outcome, "published");
  f.state.container = "PUBLISHED";
  assert.equal((await f.client.reconcile(context))?.outcome, "published");
  assert.equal(f.calls.filter(x => x.url.pathname.endsWith("/media_publish")).length, 1);
  assert.ok(f.calls.some(x => x.url.pathname === "/v26.0/" + accountId + "/media"));
  assert.ok(f.calls.every(x => x.url.hostname === "graph.facebook.com"));
});
test("Unified ambiguous publishing stays unconfirmed and never discloses provider error details", async () => {
  const f = fixture();
  f.state.failFinal = true;
  const context = {
    app: f.app,
    session: f.session,
    now: at,
    key: "fixture",
    target: { id: accountId, kind: "profile", label: "Own" },
    post: {
      id: randomUUID(),
      generation: 1,
      kind: "image",
      caption: "Own",
      altText: "",
      title: "Own",
      scheduledAt: at,
    },
    media: { bytes: new Uint8Array(100), mimeType: "image/jpeg", width: 1080, height: 1350, sha256: "a".repeat(64) },
    mediaUrl: "https://owned.example/file",
    state: { instagramReady: true, instagramContainerId: "18000000000000999" },
    checkpoint: async () => {},
  } as ProviderContext;
  await assert.rejects(
    () => f.client.publish(context),
    error => error instanceof ConnectorError && error.kind === "ambiguous" && !error.message.includes("private"),
  );
  assert.equal(f.calls.filter(x => x.url.pathname.endsWith("/media_publish")).length, 1);
});

test("First-party portfolio tokens verify their own app, system identity and assigned accounts without pretending to be BISU client tokens", async () => {
  const f = fixture();
  f.state.portfolio = true;
  const session = await f.client.importPortfolioAccess!({ app: f.app, accessToken: "fixture-system-token-private" });
  assert.equal(session.extra?.instagramTokenSource, "portfolio-system-user");
  assert.equal(session.extra?.clientBusinessId, undefined);
  assert.equal(session.subject, systemId);
  const targets = await f.client.discover({ app: f.app, session });
  assert.equal(targets.length, 2);
  assert.equal(
    (await f.client.check({ app: f.app, session: targets[0].session, target: targets[0].target })).id,
    accountId,
  );
  assert.ok(f.calls.some(call => call.url.pathname.endsWith("/assigned_instagram_accounts")));
  assert.ok(f.calls.every(call => !call.url.pathname.endsWith("/me") || call.url.searchParams.get("fields") === "id"));
});
test("First-party import refuses user tokens, wrong apps, missing publishing permission, expiry and identity substitution", async () => {
  for (const patch of [
    { type: "USER" },
    { appId: "1511276847505000" },
    { scopes: [INSTAGRAM_UNIFIED_SCOPES[0]] },
    { expiresAt: 1 },
    { systemId: "100000000009999" },
  ]) {
    const f = fixture();
    f.state.portfolio = true;
    Object.assign(f.state, patch);
    await assert.rejects(
      () => f.client.importPortfolioAccess!({ app: f.app, accessToken: "fixture-system-token-private" }),
      ConnectorError,
    );
  }
  const f = fixture();
  await assert.rejects(
    () =>
      f.client.importPortfolioAccess!({
        app: { ...f.app, instagramLoginMode: "instagram" },
        accessToken: "fixture-system-token-private",
      }),
    ConnectorError,
  );
  assert.equal(f.calls.length, 0);
});
test("Empty OAuth assignments never switch to first-party access or guess an account ID", async () => {
  const f = fixture(),
    session = await f.exchange();
  f.state.accounts = [];
  assert.deepEqual(await f.client.discover({ app: f.app, session }), []);
  assert.equal(f.calls.filter(call => call.url.pathname.endsWith("/" + accountId)).length, 0);
});
test("First-party refresh uses the official 60-day system-user renewal and rechecks assignment before returning credentials", async () => {
  const f = fixture();
  f.state.portfolio = true;
  const imported = await f.client.importPortfolioAccess!({ app: f.app, accessToken: "fixture-system-token-private" }),
    choice = (await f.client.discover({ app: f.app, session: imported }))[0],
    renewed = await f.client.refresh!({ app: f.app, session: choice.session });
  assert.equal(renewed.subject, accountId);
  assert.equal(renewed.extra?.systemUserId, systemId);
  assert.equal(renewed.accessToken, "fixture-renewed-token-private");
  assert.ok(Date.parse(renewed.expiresAt!) > Date.parse(imported.expiresAt!));
  assert.equal(renewed.nonExpiring, false);
  const revoked = fixture();
  revoked.state.portfolio = true;
  const raw = await revoked.client.importPortfolioAccess!({
      app: revoked.app,
      accessToken: "fixture-system-token-private",
    }),
    chosen = (await revoked.client.discover({ app: revoked.app, session: raw }))[0];
  revoked.state.accounts = [];
  await assert.rejects(() => revoked.client.refresh!({ app: revoked.app, session: chosen.session }), ConnectorError);
});

test("An explicit first-party profile requires direct identity and publishing authorization even when Meta omits its assignment list", async () => {
  const f = fixture();
  f.state.portfolio = true;
  f.state.accounts = [];
  const imported = await f.client.importPortfolioAccess!({
      app: f.app,
      accessToken: "fixture-system-token-private",
      accountId,
    }),
    choices = await f.client.discover({ app: f.app, session: imported });
  assert.equal(choices.length, 1);
  assert.equal(choices[0].target.id, accountId);
  assert.equal(choices[0].target.username, "own_brand");
  assert.equal(
    (await f.client.check({ app: f.app, session: choices[0].session, target: choices[0].target })).id,
    accountId,
  );
  assert.ok(f.calls.some(call => call.url.pathname.endsWith("/" + accountId + "/content_publishing_limit")));
  assert.ok(!f.calls.some(call => call.url.pathname.endsWith("/assigned_instagram_accounts")));
});
test("An explicit portfolio profile is refused when publishing permission is denied or quota confirmation is malformed", async () => {
  for (const patch of [{ quotaDenied: true }, { quotaMalformed: true }, { profileId: "17841400000000999" }]) {
    const f = fixture();
    f.state.portfolio = true;
    Object.assign(f.state, patch);
    const session = await f.client.importPortfolioAccess!({
      app: f.app,
      accessToken: "fixture-system-token-private",
      accountId,
    });
    await assert.rejects(() => f.client.discover({ app: f.app, session }), ConnectorError);
  }
});
test("Direct first-party checks reject a substituted target and recheck revoked publishing rights", async () => {
  const f = fixture();
  f.state.portfolio = true;
  const session = await f.client.importPortfolioAccess!({
      app: f.app,
      accessToken: "fixture-system-token-private",
      accountId,
    }),
    chosen = (await f.client.discover({ app: f.app, session }))[0];
  await assert.rejects(
    () =>
      f.client.check({ app: f.app, session: chosen.session, target: { ...chosen.target, id: "17841400000000999" } }),
    ConnectorError,
  );
  f.state.quotaDenied = true;
  await assert.rejects(
    () => f.client.check({ app: f.app, session: chosen.session, target: chosen.target }),
    ConnectorError,
  );
});
test("Renewed explicit portfolio credentials are returned only after the same profile and publishing permission are confirmed again", async () => {
  const f = fixture();
  f.state.portfolio = true;
  f.state.accounts = [];
  const raw = await f.client.importPortfolioAccess!({
      app: f.app,
      accessToken: "fixture-system-token-private",
      accountId,
    }),
    chosen = (await f.client.discover({ app: f.app, session: raw }))[0],
    renewed = await f.client.refresh!({ app: f.app, session: chosen.session });
  assert.equal(renewed.subject, accountId);
  assert.equal(renewed.extra?.portfolioAccountId, accountId);
  assert.ok(f.calls.some(call => call.url.pathname.endsWith("/content_publishing_limit")));
  f.state.quotaDenied = true;
  await assert.rejects(() => f.client.refresh!({ app: f.app, session: chosen.session }), ConnectorError);
});
