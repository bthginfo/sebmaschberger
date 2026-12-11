import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CONNECTOR_PROVIDERS, type ConnectorProvider } from "../../../social/connectors/model";
import { newPublication, publicationContentKey } from "../../../social/publishing/state";
import type { PublicationRecord } from "../../../social/publishing/model";
import { createConnectorCrypto, connectorHash } from "./crypto";
import { createConnectorService } from "./service";
import { createNativePipeline } from "./pipeline";
import { completeHandoff, nativeApprovalValid } from "./publication-state";
import { callbackDocument } from "./callback-document";
import { ConnectorError, providerJson, type ProviderClient, type ProviderSession } from "./provider-contract";
import type { ConnectorKind, ConnectorRecordMap, ConnectorRepository, ConnectorActor } from "./records";

type Case = { name: string; run: () => void | Promise<void> };
export const nativeCoreCases: Case[] = [];
const test = (name: string, run: Case["run"]) => nativeCoreCases.push({ name, run });
const START = "2026-11-01T12:00:00.000Z",
  APP_SECRET = "fixture-app-secret-private",
  ACCESS = "fixture-token-private",
  actor: ConnectorActor = { id: "owner", sessionId: "own-session" };
function memory() {
  const values = new Map<string, unknown>();
  let lock = Promise.resolve();
  const repo: ConnectorRepository = {
    get: async <K extends ConnectorKind>(kind: K, id: string) =>
      structuredClone(values.get(kind + ":" + id) ?? null) as ConnectorRecordMap[K] | null,
    list: async <K extends ConnectorKind>(kind: K) =>
      [...values.entries()]
        .filter(([id]) => id.startsWith(kind + ":"))
        .map(([, value]) => structuredClone(value)) as ConnectorRecordMap[K][],
    mutate: async <K extends ConnectorKind>(
      kind: K,
      id: string,
      update: (previous: ConnectorRecordMap[K] | null) => ConnectorRecordMap[K],
    ) => {
      let release!: () => void;
      const wait = lock;
      lock = new Promise<void>(resolve => (release = resolve));
      await wait;
      try {
        const next = update(structuredClone(values.get(kind + ":" + id) ?? null) as ConnectorRecordMap[K] | null);
        values.set(kind + ":" + id, structuredClone(next));
        return structuredClone(next);
      } finally {
        release();
      }
    },
  };
  return repo;
}
function fixture() {
  const repo = memory(),
    cipher = createConnectorCrypto(() => "fixture-namespace-secret-".repeat(3), "fixture"),
    state = {
      now: START,
      enabled: true,
      active: true,
      exchanges: 0,
      publishes: 0,
      reconciles: 0,
      paused: [] as string[],
    },
    session: ProviderSession = {
      accessToken: ACCESS,
      refreshToken: "fixture-refresh",
      expiresAt: "2026-12-01T12:00:00.000Z",
      scopes: ["test"],
      subject: "own-account",
      issuedAt: START,
    };
  const client: ProviderClient = {
    id: "threads",
    pkce: true,
    authorization: input =>
      "https://provider.example/authorize?state=" + encodeURIComponent(input.state) + "&challenge=" + input.challenge,
    exchange: async () => {
      state.exchanges++;
      return session;
    },
    discover: async () => [{ target: { id: "own-account", label: "Own profile", kind: "profile" }, session }],
    check: async input => input.target,
    refresh: async () => ({ ...session, accessToken: "fixture-refreshed" }),
    validate: () => {},
    prepare: async () => ({ ready: true }),
    poll: async () => ({ ready: true }),
    publish: async ctx => {
      state.publishes++;
      await ctx.checkpoint({ ...ctx.state, knownId: "provider-post" });
      return { outcome: "published", id: "provider-post" };
    },
    reconcile: async () => {
      state.reconciles++;
      return { outcome: "published", id: "provider-post" };
    },
  };
  const clients = Object.fromEntries(CONNECTOR_PROVIDERS.map(id => [id, { ...client, id }])) as Record<
    ConnectorProvider,
    ProviderClient
  >;
  const service = createConnectorService({
    repo,
    cipher,
    clients,
    now: () => state.now,
    enabled: async () => state.enabled,
    actorActive: async value => state.active && value.id === actor.id && value.sessionId === actor.sessionId,
    origin: async () => "https://owned.example",
    brandAllowed: brand => brand === "default",
    pauseAccount: async id => {
      state.paused.push(id);
    },
  });
  async function app() {
    return service.saveApp(actor, {
      idempotencyKey: randomUUID(),
      platform: "threads",
      baseRevision: 0,
      clientId: "own-app",
      clientSecret: APP_SECRET,
    });
  }
  async function flow() {
    await app();
    const opened = await service.authorize(actor, {
      idempotencyKey: randomUUID(),
      platform: "threads",
      brandKey: "default",
      appRevision: 1,
    });
    return {
      opened,
      query: new URLSearchParams({ state: new URL(opened.url).searchParams.get("state")!, code: "one-use-code" }),
    };
  }
  async function connect() {
    const { opened, query } = await flow();
    await service.callback("threads", query, opened.cookie.value);
    const staged = await service.workspace(actor, opened.flow.id);
    return service.choose(actor, {
      idempotencyKey: randomUUID(),
      flowId: opened.flow.id,
      choiceId: staged.flow!.choices[0].choiceId,
    });
  }
  return { repo, cipher, state, session, client, clients, service, app, flow, connect };
}
async function pipelineFixture(platform: ConnectorProvider = "threads", kind: "text" | "reel" = "text") {
  const f = fixture();
  await f.app();
  const accountId = randomUUID();
  await f.repo.mutate("accounts", accountId, () => ({
    view: {
      id: accountId,
      revision: 1,
      platform,
      brandKey: "default",
      label: "Own target",
      accountId: "own-account",
      username: "owner",
      targetKind: "profile",
      status: "connected",
      scopes: ["test"],
      expiresAt: f.session.expiresAt,
      generation: 1,
      checkedAt: START,
      lastError: null,
      renewable: true,
      nonExpiring: false,
    },
    target: { id: "own-account", kind: "profile", label: "Own target" },
    appRevision: platform === "bluesky" ? 0 : 1,
    sessionCiphertext: f.cipher.seal("account", accountId, f.session),
    receipts: [],
    refreshLease: null,
    sendLease: null,
  }));
  if (platform !== "threads" && platform !== "bluesky")
    await f.repo.mutate("apps", platform, () => ({
      platform,
      revision: 1,
      clientId: "own-app",
      secretCiphertext: f.cipher.seal("app", platform, { secret: APP_SECRET }),
      organizationsEnabled: false,
      updatedAt: START,
      receipts: [],
      leases: [],
    }));
  const hash = "a".repeat(64),
    media =
      kind === "reel"
        ? {
            id: randomUUID(),
            sha256: hash,
            sourceHash: hash,
            kind: "reel" as const,
            slideIndex: 0,
            mimeType: "video/mp4" as const,
            width: 1080,
            height: 1920,
            bytes: 100,
            durationMs: 10000,
            createdAt: START,
          }
        : null;
  let entry = newPublication(
    {
      id: randomUUID(),
      source:
        kind === "text"
          ? {
              origin: "reference",
              formatId: "reference",
              title: "Own note",
              brandKey: "default",
              brandLabel: "Own brand",
              kind: "note",
              slides: 1,
              url: null,
              snapshotHash: hash,
            }
          : {
              origin: "upload",
              formatId: "upload",
              uploadId: media!.id,
              filename: "own.mp4",
              title: "Own video",
              brandKey: "default",
              brandLabel: "Own brand",
              kind: "reel",
              slides: 1,
              snapshotHash: hash,
            },
      kind,
      slideIndex: 0,
      caption: "Approved copy",
      altText: "Own image",
      accountId,
      scheduledAt: "2026-11-01T12:20:00.000Z",
      timeZone: "Europe/Berlin",
      platform,
      ...(platform === "instagram" ? { connectionMode: "native" as const } : {}),
      delivery: platform === "tiktok" ? "handoff" : "automatic",
    },
    START,
  );
  if (media) entry = { ...entry, media, status: "prepared" };
  const controls = { epoch: true, ready: true, media: true, dispatches: 0 };
  const pipeline = createNativePipeline({
    repo: f.repo,
    cipher: f.cipher,
    clients: f.clients,
    service: f.service,
    now: () => f.state.now,
    ready: async () => controls.ready,
    epochValid: async () => controls.epoch,
    load: async () => structuredClone(entry),
    update: async (_id, work) => {
      entry = work(structuredClone(entry));
      return structuredClone(entry);
    },
    media: async value => {
      if (!controls.media) throw new ConnectorError("Own file mismatch");
      return value.media ? { ...value.media, bytes: new Uint8Array(100) } : null;
    },
    mediaUrl: async () => "https://owned.example/private-media?signature=proof",
    dispatch: async () => {
      controls.dispatches++;
    },
  });
  return {
    ...f,
    pipeline,
    controls,
    entry: () => structuredClone(entry),
    set: (value: PublicationRecord) => {
      entry = structuredClone(value);
    },
    approve: async () => {
      entry = await pipeline.approved(entry, actor.id);
    },
    due: () => {
      f.state.now = entry.nextActionAt!;
    },
    tick: () => pipeline.tick(entry.id, entry.generation),
  };
}

test("connector crypto binds ciphertext to namespace, record kind and exact id", () => {
  const f = fixture(),
    sealed = f.cipher.seal("account", "one", { token: ACCESS });
  assert.ok(!sealed.includes(ACCESS));
  assert.deepEqual(f.cipher.open("account", "one", sealed), { token: ACCESS });
  assert.throws(() => f.cipher.open("app", "one", sealed), ConnectorError);
  assert.throws(() => f.cipher.open("account", "two", sealed), ConnectorError);
  assert.throws(() => createConnectorCrypto(() => "short", "other").seal("a", "b", {}), ConnectorError);
});
test("malformed provider JSON is sanitized, including ambiguous final null and arrays", async () => {
  for (const value of ["null", "[]", "false", '"secret"'])
    await assert.rejects(
      () => providerJson(new Response(value), "Final", true),
      (error: unknown) => error instanceof ConnectorError && error.kind === "ambiguous",
    );
});
test("unconfigured workspace exposes exact callbacks before any app has been registered", async () => {
  const f = fixture(),
    workspace = await f.service.workspace(actor);
  assert.equal(workspace.apps.length, 8);
  assert.equal(workspace.apps[0].redirectUri, "https://owned.example/api/social/connectors/callback/instagram");
  assert.ok(workspace.apps.filter(a => a.platform !== "bluesky").every(a => !a.configured && !a.secretSet));
  assert.equal(workspace.accounts.length, 0);
});
test("app configuration is encrypted, CAS guarded and idempotent without roundtripping secrets", async () => {
  const f = fixture(),
    key = randomUUID(),
    input = {
      idempotencyKey: key,
      platform: "threads",
      baseRevision: 0,
      clientId: "own-app",
      clientSecret: APP_SECRET,
    },
    one = await f.service.saveApp(actor, input);
  assert.equal(one.secretSet, true);
  assert.deepEqual(await f.service.saveApp(actor, input), one);
  await assert.rejects(() => f.service.saveApp(actor, { ...input, idempotencyKey: randomUUID() }));
  await assert.rejects(() =>
    f.service.saveApp(actor, {
      ...input,
      idempotencyKey: randomUUID(),
      baseRevision: 1,
      clientId: "changed",
      clientSecret: undefined,
    }),
  );
  assert.ok(!JSON.stringify(await f.service.workspace(actor)).includes(APP_SECRET));
});
test("OAuth state, scoped callback cookie, expiry and one-use exchange are all required", async () => {
  const f = fixture(),
    { opened, query } = await f.flow();
  await assert.rejects(() => f.service.callback("threads", query, opened.cookie.value + "wrong"));
  assert.equal(f.state.exchanges, 0);
  const bad = new URLSearchParams(query);
  bad.set("state", query.get("state")! + "wrong");
  await assert.rejects(() => f.service.callback("threads", bad, opened.cookie.value));
  await f.service.callback("threads", query, opened.cookie.value);
  await assert.rejects(() => f.service.callback("threads", query, opened.cookie.value));
  assert.equal(f.state.exchanges, 1);
});
test("callback checks the original live session without relying on a Strict admin cookie", async () => {
  const f = fixture(),
    { opened, query } = await f.flow();
  f.state.active = false;
  await assert.rejects(() => f.service.callback("threads", query, opened.cookie.value));
  assert.equal(f.state.exchanges, 0);
});
test("expired and app-revision-changed OAuth flows cannot exchange a code", async () => {
  for (const condition of ["expired", "changed"]) {
    const f = fixture(),
      { opened, query } = await f.flow();
    if (condition === "expired") f.state.now = "2026-11-01T12:11:00.000Z";
    else
      await f.service.saveApp(actor, {
        idempotencyKey: randomUUID(),
        platform: "threads",
        baseRevision: 1,
        clientId: "own-app",
        clientSecret: "changed-secret",
      });
    await assert.rejects(() => f.service.callback("threads", query, opened.cookie.value));
    assert.equal(f.state.exchanges, 0);
  }
});
test("staged choices reveal no access or refresh token and require the initiating session", async () => {
  const f = fixture(),
    { opened, query } = await f.flow();
  await f.service.callback("threads", query, opened.cookie.value);
  const visible = await f.service.workspace(actor, opened.flow.id),
    raw = JSON.stringify(visible);
  assert.equal(visible.flow!.choices.length, 1);
  for (const secret of [ACCESS, APP_SECRET, "fixture-refresh"]) assert.ok(!raw.includes(secret));
  await assert.rejects(() => f.service.workspace({ ...actor, sessionId: "other" }, opened.flow.id));
  await assert.rejects(() =>
    f.service.choose(actor, { idempotencyKey: randomUUID(), flowId: opened.flow.id, choiceId: randomUUID() }),
  );
});
test("parallel target selection creates one account and same-key retries recover that account", async () => {
  const f = fixture(),
    { opened, query } = await f.flow();
  await f.service.callback("threads", query, opened.cookie.value);
  const staged = await f.service.workspace(actor, opened.flow.id),
    input = { idempotencyKey: randomUUID(), flowId: opened.flow.id, choiceId: staged.flow!.choices[0].choiceId },
    results = await Promise.allSettled([
      f.service.choose(actor, input),
      f.service.choose(actor, { ...input, idempotencyKey: randomUUID() }),
    ]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal((await f.repo.list("accounts")).length, 1);
  const saved = results.find(r => r.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>;
  assert.equal((await f.service.choose(actor, input)).id, saved.value.id);
});
test("app and account send leases fence disconnect and credential edits during final I/O", async () => {
  const f = fixture(),
    account = await f.connect(),
    lease = randomUUID();
  await f.service.acquireSend(account.id, "post", lease);
  await assert.rejects(() =>
    f.service.check(actor, { idempotencyKey: randomUUID(), id: account.id, baseRevision: account.revision }),
  );
  await assert.rejects(() =>
    f.service.disconnect(actor, { idempotencyKey: randomUUID(), id: account.id, baseRevision: account.revision }),
  );
  await assert.rejects(() =>
    f.service.saveApp(actor, {
      idempotencyKey: randomUUID(),
      platform: "threads",
      baseRevision: 1,
      clientId: "own-app",
      clientSecret: "changed",
    }),
  );
  await f.service.releaseSend(account.id, lease);
  const gone = await f.service.disconnect(actor, {
    idempotencyKey: randomUUID(),
    id: account.id,
    baseRevision: account.revision,
  });
  assert.equal(gone.status, "disconnected");
  assert.equal((await f.repo.get("accounts", account.id))!.sessionCiphertext, "");
  assert.ok(f.state.paused.includes(account.id));
});
test("a token refresh cannot resurrect an account disconnected during its network request", async () => {
  const f = fixture(),
    account = await f.connect();
  f.state.now = "2026-12-01T12:01:00.000Z";
  let release!: (value: ProviderSession) => void, started!: () => void;
  const wait = new Promise<void>(resolve => (started = resolve));
  f.clients.threads.refresh = async () => {
    started();
    return new Promise<ProviderSession>(resolve => (release = resolve));
  };
  const refreshing = f.service.access(account.id);
  await wait;
  await f.service.disconnect(actor, { idempotencyKey: randomUUID(), id: account.id, baseRevision: account.revision });
  release({ ...f.session, expiresAt: "2027-01-01T00:00:00.000Z" });
  await assert.rejects(() => refreshing);
  assert.equal((await f.repo.get("accounts", account.id))!.view.status, "disconnected");
});
test("permission failures are visible and pause future account approvals", async () => {
  const f = fixture(),
    account = await f.connect();
  f.clients.threads.check = async () => {
    throw new ConnectorError("Permission withdrawn", "permission");
  };
  await assert.rejects(() =>
    f.service.check(actor, { idempotencyKey: randomUUID(), id: account.id, baseRevision: account.revision }),
  );
  const view = (await f.service.workspace(actor)).accounts[0];
  assert.equal(view.status, "expired");
  assert.equal(view.lastError, "Permission withdrawn");
  assert.ok(f.state.paused.includes(account.id));
});
test("callback document clears code/query and posts only to the exact own origin", async () => {
  const response = callbackDocument({
      origin: "https://owned.example",
      provider: "threads",
      flowId: randomUUID(),
      success: true,
      plannerPath: "/admin/social/planner",
    }),
    html = await response.text();
  assert.ok(response.headers.get("content-security-policy")!.includes("default-src 'none'"));
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.ok(html.includes("history.replaceState"));
  assert.ok(html.includes("https://owned.example"));
  assert.ok(!html.includes("postMessage('*'"));
  assert.ok(!html.includes(ACCESS));
});
test("native text approvals freeze account, copy and provider options without fabricating a media file", async () => {
  const f = await pipelineFixture();
  await f.approve();
  assert.ok(nativeApprovalValid(f.entry()));
  assert.equal(f.entry().approval!.mediaHash, connectorHash("social-connector-no-media-v1"));
  assert.equal(f.entry().media, null);
  const edited = { ...f.entry(), providerOptions: { title: "Changed" } };
  assert.ok(!nativeApprovalValid(edited));
  assert.notEqual(connectorHash(publicationContentKey(edited, null)), f.entry().approval!.contentHash);
});
test("native phases wait for due time and deliver exactly one final request across duplicate wakes", async () => {
  const f = await pipelineFixture();
  await f.approve();
  await f.tick();
  assert.equal(f.state.publishes, 0);
  f.due();
  await f.tick();
  assert.equal(f.entry().process.phase, "publish");
  assert.equal(f.state.publishes, 0);
  f.due();
  await f.tick();
  await f.tick();
  assert.equal(f.state.publishes, 1);
  assert.equal(f.entry().status, "published");
  assert.ok(f.entry().process.confirmedAt);
});
test("changed account generation, module epoch or immutable media prevents final publishing", async () => {
  for (const reason of ["account", "epoch", "media"]) {
    const f = await pipelineFixture();
    await f.approve();
    f.due();
    await f.tick();
    if (reason === "account")
      await f.repo.mutate("accounts", f.entry().accountId!, a => ({ ...a!, view: { ...a!.view, generation: 2 } }));
    else if (reason === "epoch") f.controls.epoch = false;
    else f.controls.media = false;
    f.due();
    await f.tick();
    assert.equal(f.state.publishes, 0);
    assert.equal(f.entry().status, "needs_review");
  }
});
test("tampered approved content pauses instead of silently retaining a queued state", async () => {
  const f = await pipelineFixture();
  await f.approve();
  f.set({ ...f.entry(), caption: "Changed after approval" });
  f.due();
  await f.tick();
  assert.equal(f.entry().status, "needs_review");
  assert.equal(f.state.publishes, 0);
});
test("ambiguous final responses stop and explicit reconciliation never calls publish again", async () => {
  const f = await pipelineFixture();
  f.clients.threads.publish = async ctx => {
    f.state.publishes++;
    await ctx.checkpoint({ knownId: "provider-post" });
    throw new ConnectorError("Unknown final result", "ambiguous");
  };
  await f.approve();
  f.due();
  await f.tick();
  f.due();
  await f.tick();
  assert.equal(f.entry().status, "needs_review");
  await f.tick();
  assert.equal(f.state.publishes, 1);
  const reconciled = await f.pipeline.reconcile(f.entry());
  assert.equal(reconciled.status, "published");
  assert.equal(f.state.reconciles, 1);
  assert.equal(f.state.publishes, 1);
});
test("acknowledged asynchronous completion polls read-only until provider confirmation", async () => {
  const f = await pipelineFixture();
  f.clients.threads.publish = async ctx => {
    f.state.publishes++;
    await ctx.checkpoint({ knownId: "pending" });
    return { outcome: "pending", id: "pending" };
  };
  await f.approve();
  f.due();
  await f.tick();
  f.due();
  await f.tick();
  assert.equal(f.entry().process.phase, "review");
  assert.equal(f.entry().status, "processing");
  assert.ok(f.entry().approval);
  f.due();
  await f.tick();
  assert.equal(f.entry().status, "published");
  assert.equal(f.state.publishes, 1);
  assert.equal(f.state.reconciles, 1);
});
test("TikTok confirmed inbox delivery stays distinct from provider-confirmed publication", async () => {
  const f = await pipelineFixture("tiktok", "reel");
  f.clients.tiktok.publish = async () => {
    f.state.publishes++;
    return { outcome: "handoff", id: "inbox-upload" };
  };
  await f.approve();
  f.due();
  await f.tick();
  f.due();
  await f.tick();
  assert.equal(f.entry().status, "awaiting_platform");
  assert.equal(f.entry().process.confirmedAt, null);
  assert.equal(f.entry().approval, null);
  await f.tick();
  assert.equal(f.state.publishes, 1);
  const marked = completeHandoff(f.entry(), "owner", f.state.now);
  assert.equal(marked.status, "manual_completed");
  assert.equal(marked.process.confirmedAt, null);
});
test("Bluesky does not stage unattached blobs until its actual scheduled time", async () => {
  const f = await pipelineFixture("bluesky");
  await f.approve();
  assert.equal(f.entry().nextActionAt, f.entry().scheduledAt);
});

for (const platform of CONNECTOR_PROVIDERS)
  test(platform + " native delivery waits for its date and survives duplicate queue wakes", async () => {
    const f = await pipelineFixture(platform, "reel");
    f.clients[platform].publish = async () => {
      f.state.publishes++;
      return { outcome: platform === "tiktok" ? "handoff" : "published", id: platform + "-confirmed-receipt" };
    };
    await f.approve();
    await f.tick();
    assert.equal(f.state.publishes, 0);
    f.due();
    await f.tick();
    assert.equal(f.entry().process.phase, "publish");
    assert.equal(f.state.publishes, 0);
    if (Date.parse(f.state.now) < Date.parse(f.entry().scheduledAt!)) {
      await f.tick();
      assert.equal(f.state.publishes, 0);
    }
    f.due();
    await Promise.all([f.tick(), f.tick()]);
    assert.equal(f.entry().status, platform === "tiktok" ? "awaiting_platform" : "published");
    assert.equal(f.entry().process.mediaId, platform + "-confirmed-receipt");
    assert.equal(f.entry().approval, null);
    assert.equal(f.state.publishes, 1);
    await f.tick();
    assert.equal(f.state.publishes, 1);
  });
test("an old started request with an expired publication lease never repeats final I/O", async () => {
  const f = await pipelineFixture();
  await f.approve();
  f.due();
  await f.tick();
  f.due();
  const entry = f.entry();
  f.set({
    ...entry,
    status: "processing",
    lease: { token: randomUUID(), until: START },
    process: { ...entry.process, publishStartedAt: START },
  });
  await f.tick();
  assert.equal(f.entry().status, "needs_review");
  assert.equal(f.state.publishes, 0);
});
test("manual and legacy Instagram records cannot enter the native dispatcher", async () => {
  const f = await pipelineFixture();
  await f.approve();
  for (const patch of [{ delivery: "manual" as const }, { platform: "instagram" as const }]) {
    f.set({ ...f.entry(), ...patch });
    await f.tick();
    assert.equal(f.state.publishes, 0);
  }
});
test("reconciliation rejects a changed provider-options binding and never publishes", async () => {
  const f = await pipelineFixture();
  f.clients.threads.publish = async ctx => {
    f.state.publishes++;
    await ctx.checkpoint({ knownId: "post" });
    throw new ConnectorError("Unknown", "ambiguous");
  };
  await f.approve();
  f.due();
  await f.tick();
  f.due();
  await f.tick();
  f.set({ ...f.entry(), providerOptions: { title: "Changed after send" } });
  await assert.rejects(() => f.pipeline.reconcile(f.entry()));
  assert.equal(f.state.reconciles, 0);
  assert.equal(f.state.publishes, 1);
});

test("maintenance refreshes near-expiry sessions and clears expired OAuth credentials", async () => {
  const f = fixture(),
    account = await f.connect(),
    { opened } = await f.service
      .authorize(actor, { idempotencyKey: randomUUID(), platform: "threads", brandKey: "default", appRevision: 1 })
      .then(opened => ({ opened }));
  f.state.now = "2026-11-30T13:00:00.000Z";
  f.clients.threads.refresh = async () => ({
    ...f.session,
    expiresAt: "2027-01-28T12:00:00.000Z",
    issuedAt: f.state.now,
  });
  const result = await f.service.maintain();
  assert.equal(result.renewed, 1);
  assert.equal((await f.repo.get("accounts", account.id))!.view.generation, 1);
  assert.equal((await f.repo.get("flows", opened.flow.id))!.privateCiphertext, "");
});
test("unsupported provider options are rejected rather than silently dropped", async () => {
  for (const platform of ["bluesky", "youtube", "tiktok"] as const) {
    const f = await pipelineFixture(platform, platform === "bluesky" ? "text" : "reel");
    f.set({ ...f.entry(), providerOptions: { link: "https://owned.example/target" } });
    await assert.rejects(() => f.approve(), /nicht unterstützt/);
    assert.equal(f.state.publishes, 0);
  }
});

test("explicit OAuth Instagram records use the native durable dispatcher", async () => {
  const f = await pipelineFixture("instagram", "reel");
  await f.approve();
  for (let i = 0; i < 4 && f.entry().status !== "published"; i++) {
    f.due();
    await f.tick();
  }
  assert.equal(f.entry().status, "published");
  assert.equal(f.state.publishes, 1);
  await f.tick();
  assert.equal(f.state.publishes, 1);
});

test("Unified app settings retain private secrets, expose the correct configuration and invalidate older flows", async () => {
  const f = fixture(),
    saved = await f.service.saveApp(actor, {
      idempotencyKey: randomUUID(),
      platform: "instagram",
      baseRevision: 0,
      clientId: "1511276847505999",
      clientSecret: APP_SECRET,
      instagramLoginMode: "unified",
      configurationId: "1641781684336999",
    });
  assert.equal(saved.instagramLoginMode, "unified");
  assert.equal(saved.configurationId, "1641781684336999");
  assert.ok(!JSON.stringify(saved).includes(APP_SECRET));
  assert.deepEqual(
    (await f.service.workspace(actor)).apps.find(a => a.platform === "instagram"),
    saved,
  );
  const privateApp = await f.service.app("instagram");
  assert.deepEqual(privateApp.value.scopes, ["instagram_basic", "instagram_content_publish"]);
  assert.equal(privateApp.value.configurationId, saved.configurationId);
  const opened = await f.service.authorize(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    brandKey: "default",
    appRevision: 1,
  });
  await f.service.saveApp(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    baseRevision: 1,
    clientId: saved.clientId,
    instagramLoginMode: "unified",
    configurationId: "1641781684336000",
  });
  assert.equal((await f.repo.get("flows", opened.flow.id))?.status, "failed");
  await assert.rejects(
    () =>
      f.service.callback(
        "instagram",
        new URLSearchParams({ state: new URL(opened.url).searchParams.get("state")!, code: "old-code" }),
        opened.cookie.value,
      ),
    ConnectorError,
  );
  assert.equal(f.state.exchanges, 0);
});
test("Unified chosen accounts cannot renew via legacy Instagram and expire without a provider retry", async () => {
  const f = fixture();
  Object.assign(f.session, {
    refreshToken: undefined,
    extra: { instagramLoginMode: "unified" },
    scopes: ["instagram_basic", "instagram_content_publish"],
  });
  await f.service.saveApp(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    baseRevision: 0,
    clientId: "1511276847505999",
    clientSecret: APP_SECRET,
    instagramLoginMode: "unified",
    configurationId: "1641781684336999",
  });
  const opened = await f.service.authorize(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    brandKey: "default",
    appRevision: 1,
  });
  await f.service.callback(
    "instagram",
    new URLSearchParams({ state: new URL(opened.url).searchParams.get("state")!, code: "own-code" }),
    opened.cookie.value,
  );
  const flow = (await f.service.workspace(actor, opened.flow.id)).flow!;
  const account = await f.service.choose(actor, {
    idempotencyKey: randomUUID(),
    flowId: flow.id,
    choiceId: flow.choices[0].choiceId,
  });
  assert.equal(account.renewable, false);
  f.state.now = "2026-12-02T12:00:00.000Z";
  let refreshed = 0;
  f.clients.instagram.refresh = async () => {
    refreshed++;
    return f.session;
  };
  await assert.rejects(
    () => f.service.access(account.id),
    error => error instanceof ConnectorError && error.kind === "expired",
  );
  assert.equal(refreshed, 0);
  assert.equal((await f.service.workspace(actor)).accounts[0].status, "expired");
});
test("Legacy Instagram app records stay on their original scopes and require a new secret when switching login modes", async () => {
  const f = fixture();
  const saved = await f.service.saveApp(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    baseRevision: 0,
    clientId: "1511276847505999",
    clientSecret: APP_SECRET,
  });
  assert.equal(saved.instagramLoginMode, "instagram");
  assert.deepEqual((await f.service.app("instagram")).value.scopes, [
    "instagram_business_basic",
    "instagram_business_content_publish",
  ]);
  await assert.rejects(
    () =>
      f.service.saveApp(actor, {
        idempotencyKey: randomUUID(),
        platform: "instagram",
        baseRevision: 1,
        clientId: saved.clientId,
        instagramLoginMode: "unified",
        configurationId: "1641781684336999",
      }),
    ConnectorError,
  );
});

test("a known refresh expiry before the planned post rejects approval and expired refresh is never sent", async () => {
  const f = await pipelineFixture();
  await f.repo.mutate("accounts", f.entry().accountId!, a => ({
    ...a!,
    sessionCiphertext: f.cipher.seal("account", a!.view.id, {
      ...f.session,
      expiresAt: "2026-11-01T12:05:00.000Z",
      refreshExpiresAt: "2026-11-01T12:10:00.000Z",
    }),
  }));
  await assert.rejects(
    () => f.approve(),
    (error: unknown) => error instanceof ConnectorError && error.kind === "expired",
  );
  assert.equal(f.state.publishes, 0);
  let refreshes = 0;
  f.clients.threads.refresh = async () => {
    refreshes++;
    return f.session;
  };
  f.state.now = "2026-11-01T12:11:00.000Z";
  await assert.rejects(() => f.service.access(f.entry().accountId!), ConnectorError);
  assert.equal(refreshes, 0);
});

test("Portfolio token imports keep credentials encrypted and choices session-bound until explicit selection", async () => {
  const f = fixture();
  f.clients.instagram.importPortfolioAccess = async () => ({
    ...f.session,
    refreshToken: undefined,
    extra: { instagramLoginMode: "unified", instagramTokenSource: "portfolio-system-user" },
  });
  f.clients.instagram.discover = async ({ session }) => [
    { target: { id: "own-account", label: "Own profile", kind: "profile" }, session },
  ];
  await f.service.saveApp(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    baseRevision: 0,
    clientId: "1511276847505999",
    clientSecret: APP_SECRET,
    instagramLoginMode: "unified",
    configurationId: "1641781684336999",
  });
  const input = {
      idempotencyKey: randomUUID(),
      brandKey: "default",
      appRevision: 1,
      accessToken: "fixture-token-private-long-enough",
    },
    flow = await f.service.instagramSystem(actor, input);
  assert.equal(flow.status, "ready");
  assert.equal((await f.repo.list("accounts")).length, 0);
  assert.ok(!JSON.stringify(flow).includes(ACCESS));
  assert.ok(!(await f.repo.get("flows", flow.id))!.privateCiphertext.includes(ACCESS));
  assert.deepEqual(await f.service.instagramSystem(actor, input), flow);
  await assert.rejects(() =>
    f.service.instagramSystem(actor, { ...input, accessToken: "another-secret-token-private" }),
  );
  await assert.rejects(() =>
    f.service.choose(
      { ...actor, sessionId: "other" },
      { idempotencyKey: randomUUID(), flowId: flow.id, choiceId: flow.choices[0].choiceId },
    ),
  );
  const account = await f.service.choose(actor, {
    idempotencyKey: randomUUID(),
    flowId: flow.id,
    choiceId: flow.choices[0].choiceId,
  });
  assert.equal(account.status, "connected");
  assert.equal(account.renewable, true);
  assert.equal((await f.repo.get("flows", flow.id))!.privateCiphertext, "");
});
test("Portfolio imports reject other brands, stale app revisions, inactive admins and empty provider assignments", async () => {
  const f = fixture();
  let imports = 0;
  f.clients.instagram.importPortfolioAccess = async () => {
    imports++;
    return f.session;
  };
  await f.service.saveApp(actor, {
    idempotencyKey: randomUUID(),
    platform: "instagram",
    baseRevision: 0,
    clientId: "1511276847505999",
    clientSecret: APP_SECRET,
    instagramLoginMode: "unified",
    configurationId: "1641781684336999",
  });
  const input = {
    idempotencyKey: randomUUID(),
    brandKey: "default",
    appRevision: 1,
    accessToken: "fixture-token-private-long-enough",
  };
  await assert.rejects(() => f.service.instagramSystem(actor, { ...input, brandKey: "another-customer" }));
  await assert.rejects(() => f.service.instagramSystem(actor, { ...input, appRevision: 99 }));
  f.state.active = false;
  await assert.rejects(() => f.service.instagramSystem(actor, input));
  assert.equal(imports, 0);
  f.state.active = true;
  f.clients.instagram.discover = async () => [];
  await assert.rejects(() => f.service.instagramSystem(actor, input));
  assert.equal((await f.repo.list("flows")).length, 0);
  assert.equal((await f.repo.list("accounts")).length, 0);
});
