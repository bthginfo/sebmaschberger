import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createInstagramClient } from "./instagram";
import { ConnectorError, type ProviderSession, type ProviderContext } from "./provider-contract";
import { publicationContentKey, newPublication, savePublication } from "../../../social/publishing/state";
import { isAutomaticInstagram } from "../../../social/publishing/model";
import { isNativeDelivery } from "./publication-state";
import { CONNECTOR_SETUP, APP_OWNERSHIP_HELP } from "../../../social/connectors/setup-guide";
import { CONNECTOR_PROVIDERS } from "../../../social/connectors/model";

export const nativeInstagramCases: { name: string; run: () => void | Promise<void> }[] = [];
const test = (name: string, run: () => void | Promise<void>) => nativeInstagramCases.push({ name, run });
const at = "2026-11-02T12:00:00.000Z",
  accountId = "17841400000000123",
  access = "fixture-long-private",
  scopes = ["instagram_business_basic", "instagram_business_content_publish"];
function fixture(
  options: {
    permissions?: string[];
    profileId?: string;
    accountType?: string;
    malformed?: boolean;
    failFinal?: boolean;
  } = {},
) {
  const calls: { url: string; init: RequestInit }[] = [];
  let container = "FINISHED",
    clock = at;
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.href, init });
    if (url.hostname === "api.instagram.com")
      return Response.json(
        options.malformed
          ? { user_id: accountId, permissions: scopes }
          : { access_token: "fixture-short-private", user_id: accountId, permissions: options.permissions ?? scopes },
      );
    if (url.pathname === "/access_token") return Response.json({ access_token: access, expires_in: 5184000 });
    if (url.pathname === "/refresh_access_token")
      return Response.json({ access_token: "fixture-renewed-private", expires_in: 5184000 });
    if (url.pathname.endsWith("/me"))
      return Response.json({
        user_id: options.profileId ?? accountId,
        username: "own_brand",
        account_type: options.accountType ?? "BUSINESS",
      });
    if (url.pathname.endsWith("/content_publishing_limit"))
      return Response.json({ data: [{ quota_usage: 0, config: { quota_total: 100 } }] });
    if (url.pathname.endsWith("/media_publish")) {
      if (options.failFinal) throw new Error("fixture secret from network");
      return Response.json({ id: "18000000000000123" });
    }
    if (url.pathname.endsWith("/media")) return Response.json({ id: "18000000000000999" });
    if (url.pathname.endsWith("/18000000000000999")) return Response.json({ status_code: container });
    throw new Error("Unexpected fixture request " + url.pathname);
  };
  const client = createInstagramClient({ fetch: fetcher, now: () => clock }),
    app = { clientId: "fixture-instagram-app", clientSecret: "fixture-app-secret" };
  const session: ProviderSession = {
    accessToken: access,
    subject: accountId,
    scopes,
    issuedAt: at,
    expiresAt: "2027-01-01T12:00:00.000Z",
  };
  return {
    client,
    app,
    session,
    calls,
    setContainer: (value: string) => (container = value),
    setClock: (value: string) => (clock = value),
    exchange: () =>
      client.exchange!({
        app,
        redirectUri: "https://owned.example/api/social/connectors/callback/instagram",
        code: "one-use-code",
        verifier: "unused",
      }),
  };
}
test("Instagram OAuth uses the exact callback and required scopes without exposing the secret", () => {
  const f = fixture(),
    url = new URL(
      f.client.authorization!({
        app: f.app,
        redirectUri: "https://owned.example/callback",
        state: "unguessable-state",
        challenge: "unused",
      }),
    );
  assert.equal(url.origin, "https://www.instagram.com");
  assert.equal(url.searchParams.get("redirect_uri"), "https://owned.example/callback");
  assert.equal(url.searchParams.get("state"), "unguessable-state");
  assert.equal(url.searchParams.get("scope"), scopes.join(","));
  assert.equal(url.searchParams.get("force_authentication"), "1");
  assert.ok(!url.href.includes(f.app.clientSecret));
});
test("Instagram exchanges a one-use code, checks granted scopes and confirms the exact professional profile", async () => {
  const f = fixture(),
    session = await f.exchange();
  assert.equal(session.subject, accountId);
  assert.deepEqual(session.scopes, scopes);
  assert.equal(session.accessToken, access);
  assert.equal(f.calls[0].init.method, "POST");
  assert.equal(new URLSearchParams(String(f.calls[0].init.body)).get("client_secret"), f.app.clientSecret);
  const targets = await f.client.discover({ app: f.app, session });
  assert.equal(targets.length, 1);
  assert.equal(targets[0].target.username, "own_brand");
  assert.equal(targets[0].target.id, accountId);
});
test("Instagram refuses partial permission grants, malformed exchanges and a different or personal profile", async () => {
  for (const value of [
    { permissions: [scopes[0]] },
    { malformed: true },
    { profileId: "17841400000000456" },
    { accountType: "PERSONAL" },
  ])
    await assert.rejects(() => fixture(value).exchange(), ConnectorError);
});
test("Instagram cannot choose another profile after the provider return", async () => {
  const f = fixture();
  await assert.rejects(
    () =>
      f.client.check({
        app: f.app,
        session: f.session,
        target: { id: "17841400000000456", label: "Other", kind: "profile" },
      }),
    ConnectorError,
  );
});
test("Instagram renewal respects the 24-hour floor and refuses already expired tokens", async () => {
  const f = fixture();
  await assert.rejects(() => f.client.refresh!({ app: f.app, session: f.session }), ConnectorError);
  assert.equal(f.calls.length, 0);
  f.setClock("2026-11-04T12:00:00.000Z");
  const next = await f.client.refresh!({ app: f.app, session: f.session });
  assert.equal(next.subject, accountId);
  assert.equal(next.accessToken, "fixture-renewed-private");
  await assert.rejects(
    () => f.client.refresh!({ app: f.app, session: { ...f.session, expiresAt: at } }),
    ConnectorError,
  );
});
test("Instagram media preparation, provider status, final receipt and reconciliation remain separate", async () => {
  const f = fixture();
  const context = {
    app: f.app,
    session: f.session,
    now: at,
    key: "fixture-job",
    target: { id: accountId, kind: "profile", label: "Own" },
    post: {
      id: randomUUID(),
      generation: 1,
      kind: "image",
      caption: "Own content",
      altText: "Own image",
      title: "Own",
      scheduledAt: at,
    },
    media: { bytes: new Uint8Array(100), mimeType: "image/jpeg", width: 1080, height: 1350, sha256: "a".repeat(64) },
    mediaUrl: "https://owned.example/api/social/publishing-media/file?signature=own",
    state: {},
    checkpoint: async value => {
      context.state = value;
    },
  } as ProviderContext;
  assert.equal((await f.client.prepare(context)).ready, false);
  assert.ok(context.state.instagramContainerId);
  assert.equal((await f.client.poll(context)).ready, true);
  const receipt = await f.client.publish(context);
  assert.equal(receipt.outcome, "published");
  assert.equal(receipt.id, "18000000000000123");
  f.setContainer("PUBLISHED");
  assert.equal((await f.client.reconcile(context))?.outcome, "published");
  assert.equal(f.calls.filter(call => new URL(call.url).pathname.endsWith("/media_publish")).length, 1);
});
test("Instagram ambiguous final network failures never expose provider bodies or appear confirmed", async () => {
  const f = fixture({ failFinal: true }),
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
    (error: unknown) =>
      error instanceof ConnectorError && error.kind === "ambiguous" && !error.message.includes("fixture"),
  );
});
test("native Instagram has an explicit transport, preserves old approval hashes and clears it on switching back", () => {
  const hash = "a".repeat(64),
    legacy = newPublication(
      {
        id: randomUUID(),
        source: {
          projectId: "own",
          projectRevision: 1,
          title: "Own",
          brandKey: "default",
          brandLabel: "Own",
          formatId: "square",
          kind: "post",
          slides: 1,
          snapshotHash: hash,
        },
        kind: "image",
        slideIndex: 0,
        caption: "Own",
        altText: "",
        accountId: null,
        scheduledAt: null,
        timeZone: "Europe/Berlin",
        platform: "instagram",
        delivery: "automatic",
      },
      at,
    ),
    native = { ...legacy, connectionMode: "native" as const };
  assert.equal(isNativeDelivery(legacy), false);
  assert.equal(isAutomaticInstagram(legacy), true);
  assert.equal(isNativeDelivery(native), true);
  assert.equal(isAutomaticInstagram(native), false);
  assert.equal(
    publicationContentKey(legacy, null),
    publicationContentKey({ ...legacy, connectionMode: undefined }, null),
  );
  assert.notEqual(publicationContentKey(legacy, null), publicationContentKey(native, null));
  const {
    revision,
    status,
    generation,
    media,
    approval,
    process,
    nextActionAt,
    lease,
    manualCompletion,
    createdAt,
    updatedAt,
    ...draft
  } = legacy;
  const saved = savePublication(native, draft, at);
  assert.equal(saved.connectionMode, undefined);
  assert.equal(isAutomaticInstagram(saved), true);
});
test("all eight platform guides identify their external setup and shared-app limits", () => {
  assert.equal(CONNECTOR_PROVIDERS.length, 8);
  for (const id of CONNECTOR_PROVIDERS) {
    assert.ok(CONNECTOR_SETUP[id].steps.length >= 4);
    assert.ok(CONNECTOR_SETUP[id].url.startsWith("https://"));
    assert.ok(CONNECTOR_SETUP[id].review.length > 60);
  }
  assert.match(APP_OWNERSHIP_HELP.customer, /Jedes Kundenkonto/);
  assert.match(APP_OWNERSHIP_HELP.installation, /zusätzliche zentrale Anbindung/);
});
