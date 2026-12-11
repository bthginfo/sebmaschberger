import { randomBytes, randomUUID, createHash } from "node:crypto";
import {
  CONNECTOR_PROVIDERS,
  CONNECTOR_SPECS,
  INSTAGRAM_UNIFIED_SCOPES,
  connectorAppSaveSchema,
  connectorAuthorizeSchema,
  connectorChooseSchema,
  connectorBlueskySchema,
  connectorInstagramSystemSchema,
  connectorAccountActionSchema,
  type ConnectorProvider,
  type ConnectorAppView,
  type ConnectorWorkspace,
  type ConnectorFlowView,
  type ConnectorAccountView,
} from "../../../social/connectors/model";
import { ConnectorError, type ProviderClient, type ProviderApp, type ProviderSession } from "./provider-contract";
import { connectorHash, constantHashEquals } from "./crypto";
import type {
  ConnectorActor,
  ConnectorRepository,
  ConnectorCipher,
  ConnectorFlowRecord,
  ConnectorFlowPrivate,
  ConnectorAccountRecord,
  ConnectorAppRecord,
  ConnectorReceipt,
  AccessLease,
} from "./records";

export type ConnectorDependencies = {
  repo: ConnectorRepository;
  cipher: ConnectorCipher;
  clients: Record<ConnectorProvider, ProviderClient>;
  now: () => string;
  origin: () => Promise<string>;
  enabled: () => Promise<boolean>;
  actorActive: (actor: ConnectorActor) => Promise<boolean>;
  brandAllowed: (brand: string) => boolean;
  pauseAccount: (id: string, reason: string) => Promise<void>;
};
const receipt = (items: ConnectorReceipt[], key: string, hash: string) => {
  const old = items.find(x => x.key === key);
  if (old && old.hash !== hash) throw new ConnectorError("Diese Vorgangskennung gehört zu einer anderen Änderung.");
  return Boolean(old);
};
const withReceipt = (items: ConnectorReceipt[], key: string, hash: string) => [...items.slice(-159), { key, hash }];
const aliveLease = (lease: { until: string } | null | undefined, at: string) =>
  Boolean(lease && Date.parse(lease.until) > Date.parse(at));
const actorSame = (a: ConnectorActor, b: ConnectorActor) => a.id === b.id && a.sessionId === b.sessionId;
const activeSession = (session: ProviderSession, at: string) =>
  (session.nonExpiring === true && session.expiresAt === null) ||
  Boolean(session.expiresAt && Date.parse(session.expiresAt) > Date.parse(at) + 30000);

const renewableSession = (platform: ConnectorProvider, session: ProviderSession) =>
  Boolean(
    session.refreshToken ||
    platform === "threads" ||
    (platform === "instagram" &&
      (session.extra?.instagramLoginMode !== "unified" ||
        session.extra?.instagramTokenSource === "portfolio-system-user")),
  );

export function createConnectorService(deps: ConnectorDependencies) {
  const { repo, cipher } = deps;
  const callbackUri = async (platform: ConnectorProvider) =>
    (await deps.origin()) + "/api/social/connectors/callback/" + platform;
  async function requireActor(actor: ConnectorActor) {
    if (!(await deps.enabled()) || !(await deps.actorActive(actor)))
      throw new ConnectorError("Bitte den aktiven Administrationszugang und Post-Planer verwenden.", "permission");
  }
  function appScopes(record: ConnectorAppRecord) {
    return [
      ...(record.platform === "instagram" && record.instagramLoginMode === "unified"
        ? INSTAGRAM_UNIFIED_SCOPES
        : CONNECTOR_SPECS[record.platform].scopes),
      ...(record.platform === "linkedin" && record.organizationsEnabled
        ? ["r_organization_admin", "w_organization_social", "r_organization_social"]
        : []),
    ];
  }
  async function app(platform: ConnectorProvider): Promise<{ record: ConnectorAppRecord | null; value: ProviderApp }> {
    if (platform === "bluesky") return { record: null, value: { clientId: "", clientSecret: "" } };
    const record = await repo.get("apps", platform);
    if (!record?.secretCiphertext)
      throw new ConnectorError("Bitte zuerst die eigene Entwickler-App speichern.", "configuration");
    const secret = cipher.open<{ secret: string }>("app", platform, record.secretCiphertext);
    return {
      record,
      value: {
        clientId: record.clientId,
        clientSecret: secret.secret,
        scopes: appScopes(record),
        instagramLoginMode: record.instagramLoginMode ?? "instagram",
        configurationId: record.configurationId,
      },
    };
  }
  function recordView(
    platform: ConnectorProvider,
    r: ConnectorAppRecord | null | undefined,
    redirectUri: string,
  ): ConnectorAppView {
    return {
      platform,
      revision: r?.revision ?? 0,
      clientId: r?.clientId ?? "",
      secretSet: Boolean(r?.secretCiphertext),
      configured:
        platform === "bluesky" ||
        Boolean(
          r?.clientId &&
          r.secretCiphertext &&
          (platform !== "instagram" || r.instagramLoginMode !== "unified" || r.configurationId),
        ),
      redirectUri,
      updatedAt: r?.updatedAt ?? null,
      organizationsEnabled: r?.organizationsEnabled ?? false,
      ...(platform === "instagram"
        ? {
            instagramLoginMode: r?.instagramLoginMode ?? (r ? "instagram" : "unified"),
            configurationId: r?.configurationId ?? "",
          }
        : {}),
    };
  }
  async function appView(platform: ConnectorProvider): Promise<ConnectorAppView> {
    return recordView(platform, await repo.get("apps", platform), await callbackUri(platform));
  }
  function accountView(record: ConnectorAccountRecord): ConnectorAccountView {
    const v = record.view,
      expired = v.expiresAt && Date.parse(v.expiresAt) <= Date.parse(deps.now());
    return {
      ...v,
      connectionMode: "native",
      status: v.status === "connected" && expired && !v.renewable ? "expired" : v.status,
    };
  }
  function flowPrivate(record: ConnectorFlowRecord) {
    return cipher.open<ConnectorFlowPrivate & { state: string; cookie: string }>(
      "flow",
      record.id,
      record.privateCiphertext,
    );
  }
  function flowView(record: ConnectorFlowRecord): ConnectorFlowView {
    const expired = Date.parse(record.expiresAt) <= Date.parse(deps.now()),
      secret = record.status === "ready" && !expired ? flowPrivate(record) : null;
    return {
      id: record.id,
      platform: record.platform,
      brandKey: record.brandKey,
      status: expired ? "expired" : record.status === "exchanging" ? "pending" : record.status,
      message: record.message,
      choices: secret?.choices?.map(c => ({ choiceId: c.choiceId, target: c.target })) ?? [],
      expiresAt: record.expiresAt,
    };
  }
  async function workspace(actor: ConnectorActor, flowId?: string): Promise<ConnectorWorkspace> {
    await requireActor(actor);
    const [flow, apps, accounts, origin] = await Promise.all([
      flowId ? repo.get("flows", flowId) : null,
      repo.list("apps"),
      repo.list("accounts"),
      deps.origin(),
    ]);
    if (flow && !actorSame(flow.actor, actor))
      throw new ConnectorError("Dieser Verbindungsvorgang gehört zu einer anderen Sitzung.", "permission");
    return {
      apps: CONNECTOR_PROVIDERS.map(platform => {
        const r = apps.find(a => a.platform === platform);
        return recordView(platform, r, origin + "/api/social/connectors/callback/" + platform);
      }),
      accounts: accounts.map(accountView),
      flow: flow ? flowView(flow) : null,
    };
  }
  async function saveApp(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorAppSaveSchema.parse(input);
    if (p.platform === "bluesky") throw new ConnectorError("Bluesky benötigt keine Entwickler-App.");
    const at = deps.now(),
      old = await repo.get("apps", p.platform),
      hash = connectorHash({ ...p, clientSecret: p.clientSecret ? connectorHash(p.clientSecret) : undefined });
    if (old && receipt(old.receipts, p.idempotencyKey, hash)) return appView(p.platform);
    if (
      !p.clientSecret &&
      (!old?.secretCiphertext ||
        old.clientId !== p.clientId ||
        (p.platform === "instagram" &&
          p.instagramLoginMode !== undefined &&
          p.instagramLoginMode !== (old.instagramLoginMode ?? "instagram")))
    )
      throw new ConnectorError("Bitte das App-Geheimnis für diese App-ID eingeben.", "configuration");
    const encrypted = p.clientSecret
      ? cipher.seal("app", p.platform, { secret: p.clientSecret })
      : old!.secretCiphertext;
    await repo.mutate("apps", p.platform, current => {
      if (current && receipt(current.receipts, p.idempotencyKey, hash)) return current;
      if ((current?.revision ?? 0) !== p.baseRevision)
        throw new ConnectorError("Die App-Einrichtung wurde inzwischen geändert. Bitte neu laden.");
      if (current?.leases.some(l => aliveLease(l, at)))
        throw new ConnectorError("Ein Beitrag wird gerade über diese App übergeben. Bitte dessen Status abwarten.");
      return {
        platform: p.platform,
        revision: p.baseRevision + 1,
        clientId: p.clientId,
        secretCiphertext: encrypted,
        organizationsEnabled: p.platform === "linkedin" && p.organizationsEnabled === true,
        ...(p.platform === "instagram"
          ? {
              instagramLoginMode: p.instagramLoginMode ?? current?.instagramLoginMode ?? "instagram",
              configurationId:
                (p.instagramLoginMode ?? current?.instagramLoginMode) === "unified"
                  ? (p.configurationId ?? current?.configurationId)
                  : undefined,
            }
          : {}),
        updatedAt: at,
        receipts: withReceipt(current?.receipts ?? [], p.idempotencyKey, hash),
        leases: [],
      };
    });
    for (const account of await repo.list("accounts"))
      if (account.view.platform === p.platform && account.view.status !== "disconnected")
        await invalidate(account.view.id, "Die Entwickler-App wurde geändert. Bitte das Konto erneut verbinden.");
    for (const flow of await repo.list("flows"))
      if (
        flow.platform === p.platform &&
        flow.appRevision !== p.baseRevision + 1 &&
        ["pending", "exchanging", "ready"].includes(flow.status)
      )
        await repo.mutate("flows", flow.id, current =>
          current && current.appRevision !== p.baseRevision + 1
            ? {
                ...current,
                status: "failed",
                privateCiphertext: "",
                message: "Die Entwickler-App wurde geändert. Bitte die Anmeldung neu starten.",
              }
            : (current ?? flow),
        );
    return appView(p.platform);
  }
  async function authorize(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorAuthorizeSchema.parse(input);
    if (!deps.brandAllowed(p.brandKey)) throw new ConnectorError("Diese Marke ist hier nicht verfügbar.", "permission");
    const client = deps.clients[p.platform];
    if (!client.authorization || !client.exchange)
      throw new ConnectorError("Dieser Kanal verwendet die Anmeldung mit einem App-Passwort.");
    const a = await app(p.platform);
    if (a.record?.revision !== p.appRevision)
      throw new ConnectorError("Bitte zuerst den aktuellen App-Stand speichern oder laden.");
    const id = p.idempotencyKey,
      at = deps.now(),
      state = id + "." + randomBytes(32).toString("base64url"),
      cookie = randomBytes(32).toString("base64url"),
      verifier = randomBytes(48).toString("base64url"),
      hash = connectorHash({ p, actor }),
      encrypted = cipher.seal("flow", id, { verifier, state, cookie });
    const record = await repo.mutate("flows", id, current => {
      if (current) {
        if (!actorSame(current.actor, actor) || !receipt(current.receipts, p.idempotencyKey, hash))
          throw new ConnectorError("Diese Verbindung wurde bereits anders gestartet.");
        if (Date.parse(current.expiresAt) <= Date.parse(at))
          throw new ConnectorError("Dieser Verbindungsvorgang ist abgelaufen. Bitte neu starten.");
        return current;
      }
      return {
        id,
        platform: p.platform,
        brandKey: p.brandKey,
        actor,
        appRevision: p.appRevision,
        stateHash: connectorHash(state),
        cookieHash: connectorHash(cookie),
        privateCiphertext: encrypted,
        status: "pending",
        message: "Anmeldung beim Anbieter abschließen.",
        createdAt: at,
        expiresAt: new Date(Date.parse(at) + 600000).toISOString(),
        selectedAccountId: null,
        receipts: [{ key: p.idempotencyKey, hash }],
      };
    });
    const secret = flowPrivate(record),
      challenge = createHash("sha256").update(secret.verifier).digest("base64url");
    const url =
      record.status === "pending"
        ? client.authorization({
            app: a.value,
            redirectUri: await callbackUri(p.platform),
            state: secret.state,
            challenge,
          })
        : (await deps.origin()) +
          "/admin/social/" +
          (deps.brandAllowed("default") ? "planner" : "planer") +
          "?connection_flow=" +
          id;
    return {
      flow: flowView(record),
      url,
      cookie: {
        name: "kq_connector_" + p.platform,
        value: id + "." + secret.cookie,
        path: "/api/social/connectors/callback/" + p.platform,
        maxAge: 600,
      },
    };
  }
  async function callback(platform: ConnectorProvider, query: URLSearchParams, cookieValue: string) {
    const state = query.get("state") ?? "",
      id = state.split(".")[0],
      cookie = cookieValue.split(".");
    if (!/^[a-f0-9-]{36}$/i.test(id)) throw new ConnectorError("Die Anbieter-Rückkehr konnte nicht zugeordnet werden.");
    const record = await repo.get("flows", id);
    if (
      !record ||
      record.platform !== platform ||
      record.status !== "pending" ||
      Date.parse(record.expiresAt) <= Date.parse(deps.now()) ||
      cookie[0] !== id ||
      cookie.length !== 2 ||
      !constantHashEquals(record.stateHash, connectorHash(state)) ||
      !constantHashEquals(record.cookieHash, connectorHash(cookie[1]))
    )
      throw new ConnectorError(
        "Die sichere Rückkehr ist ungültig oder wurde bereits verwendet. Bitte neu verbinden.",
        "permission",
      );
    await requireActor(record.actor);
    const a = await app(platform);
    if (a.record?.revision !== record.appRevision)
      throw new ConnectorError("Die Entwickler-App wurde inzwischen geändert. Bitte neu verbinden.");
    await repo.mutate("flows", id, current => {
      if (current?.status !== "pending" || current.stateHash !== record.stateHash)
        throw new ConnectorError("Diese Rückkehr wurde bereits verwendet.");
      return { ...current, status: "exchanging", message: "Kontozugriff wird geprüft." };
    });
    try {
      if (query.get("error"))
        throw new ConnectorError("Die Anmeldung wurde beim Anbieter nicht freigegeben.", "permission");
      const code = query.get("code");
      if (!code || code.length > 4096)
        throw new ConnectorError("Der Anbieter hat keinen gültigen Bestätigungscode gesendet.");
      const secret = flowPrivate(record),
        client = deps.clients[platform],
        session = await client.exchange!({
          app: a.value,
          redirectUri: await callbackUri(platform),
          code,
          verifier: secret.verifier,
        }),
        choices = await client.discover({ app: a.value, session });
      if (!choices.length || choices.length > 200)
        throw new ConnectorError(
          "Es wurde kein geeignetes eigenes Konto gefunden. Bitte Kontorechte und App-Freigaben prüfen.",
          "permission",
        );
      await requireActor(record.actor);
      const latest = await app(platform);
      if (latest.record?.revision !== record.appRevision)
        throw new ConnectorError("Die App-Einrichtung hat sich während der Anmeldung geändert.");
      const nextPrivate = { ...secret, choices: choices.map(c => ({ choiceId: randomUUID(), ...c })) },
        sealed = cipher.seal("flow", id, nextPrivate);
      await repo.mutate("flows", id, current => {
        if (current?.status !== "exchanging")
          throw new ConnectorError("Dieser Verbindungsvorgang ist inzwischen beendet.");
        return {
          ...current,
          status: "ready",
          privateCiphertext: sealed,
          message: "Bitte das Zielkonto ausdrücklich auswählen.",
        };
      });
      return { id, platform, success: true };
    } catch (error) {
      await repo.mutate("flows", id, current => ({
        ...current!,
        status: "failed",
        privateCiphertext: "",
        message:
          error instanceof ConnectorError
            ? error.message
            : "Die Anmeldung konnte nicht bestätigt werden. Bitte neu starten.",
      }));
      return { id, platform, success: false };
    }
  }
  async function choose(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorChooseSchema.parse(input),
      hash = connectorHash(p),
      id = p.idempotencyKey;
    const flow = await repo.mutate("flows", p.flowId, current => {
      if (!current || !actorSame(current.actor, actor) || Date.parse(current.expiresAt) <= Date.parse(deps.now()))
        throw new ConnectorError(
          "Diese Kontoauswahl ist abgelaufen oder gehört zu einer anderen Sitzung.",
          "permission",
        );
      if (current.status === "connected" && current.selectedAccountId === id && receipt(current.receipts, id, hash))
        return current;
      if (current.status !== "ready" || (current.selectedAccountId && current.selectedAccountId !== id))
        throw new ConnectorError("Diese Kontoauswahl wurde bereits abgeschlossen oder wird gerade gespeichert.");
      if (current.selectedAccountId === id) receipt(current.receipts, id, hash);
      return { ...current, selectedAccountId: id, receipts: withReceipt(current.receipts, id, hash) };
    });
    const existing = await repo.get("accounts", id);
    if (existing && receipt(existing.receipts, id, hash)) {
      await repo.mutate("flows", flow.id, current => ({
        ...current!,
        status: "connected",
        privateCiphertext: "",
        message: "Konto verbunden und geprüft.",
      }));
      return accountView(existing);
    }
    try {
      if (flow.status !== "ready") throw new ConnectorError("Bitte die Anmeldung zuerst abschließen.");
      const choice = flowPrivate(flow).choices?.find(c => c.choiceId === p.choiceId);
      if (!choice) throw new ConnectorError("Dieses Ziel wurde nicht vom Anbieter bestätigt.");
      const a = await app(flow.platform);
      if (a.record?.revision !== flow.appRevision)
        throw new ConnectorError("Die App-Einrichtung wurde geändert. Bitte neu verbinden.");
      const target = await deps.clients[flow.platform].check({
        app: a.value,
        session: choice.session,
        target: choice.target,
      });
      if (target.id !== choice.target.id || target.kind !== choice.target.kind)
        throw new ConnectorError("Das bestätigte Zielkonto hat sich geändert.", "permission");
      await requireActor(actor);
      if ((await app(flow.platform)).record?.revision !== flow.appRevision)
        throw new ConnectorError("Die App-Einrichtung wurde inzwischen geändert.");
      const at = deps.now(),
        sealed = cipher.seal("account", id, choice.session);
      const account = await repo.mutate("accounts", id, current => {
        if (current) {
          if (receipt(current.receipts, id, hash)) return current;
          throw new ConnectorError("Diese Verbindungskennung wird bereits verwendet.");
        }
        return {
          view: {
            id,
            revision: 1,
            platform: flow.platform,
            brandKey: flow.brandKey,
            label: p.label || target.label,
            accountId: target.id,
            username: target.username ?? "",
            targetKind: target.kind,
            status: "connected",
            scopes: choice.session.scopes,
            expiresAt: choice.session.expiresAt,
            generation: 1,
            checkedAt: at,
            lastError: null,
            renewable: renewableSession(flow.platform, choice.session),
            nonExpiring: choice.session.nonExpiring === true,
          },
          target,
          appRevision: flow.appRevision,
          sessionCiphertext: sealed,
          receipts: [{ key: id, hash }],
          refreshLease: null,
          sendLease: null,
        };
      });
      await repo.mutate("flows", flow.id, current => {
        if (
          !current ||
          current.selectedAccountId !== id ||
          !actorSame(current.actor, actor) ||
          current.status !== "ready"
        )
          throw new ConnectorError("Der Verbindungsvorgang wurde inzwischen beendet.");
        return { ...current, status: "connected", privateCiphertext: "", message: "Konto verbunden und geprüft." };
      });
      return accountView(account);
    } catch (error) {
      const created = await repo.get("accounts", id);
      if (created && (await app(flow.platform)).record?.revision !== flow.appRevision)
        await invalidate(id, "Die Entwickler-App wurde während der Kontoauswahl geändert. Bitte neu verbinden.");
      if (!created)
        await repo.mutate("flows", flow.id, current =>
          current?.status === "ready" && current.selectedAccountId === id
            ? { ...current, selectedAccountId: null }
            : current!,
        );
      throw error;
    }
  }
  async function instagramSystem(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorInstagramSystemSchema.parse(input);
    if (!deps.brandAllowed(p.brandKey)) throw new ConnectorError("Diese Marke ist hier nicht verfügbar.", "permission");
    const id = p.idempotencyKey,
      hash = connectorHash({ ...p, accessToken: connectorHash(p.accessToken), actor }),
      previous = await repo.get("flows", id);
    if (previous) {
      if (
        !actorSame(previous.actor, actor) ||
        !receipt(previous.receipts, id, hash) ||
        Date.parse(previous.expiresAt) <= Date.parse(deps.now())
      )
        throw new ConnectorError(
          "Dieser Systemnutzer-Vorgang ist abgelaufen oder wurde anders verwendet. Bitte neu starten.",
          "permission",
        );
      return flowView(previous);
    }
    const a = await app("instagram");
    if (a.record?.revision !== p.appRevision || a.value.instagramLoginMode !== "unified")
      throw new ConnectorError(
        "Bitte zuerst die aktuelle Meta-App mit Unified Login speichern oder laden.",
        "configuration",
      );
    const client = deps.clients.instagram;
    if (!client.importPortfolioAccess)
      throw new ConnectorError("Dieser Zugang wird hier nicht unterstützt.", "configuration");
    const session = await client.importPortfolioAccess({
        app: a.value,
        accessToken: p.accessToken,
        accountId: p.accountId,
      }),
      choices = await client.discover({ app: a.value, session });
    if (!choices.length || choices.length > 200)
      throw new ConnectorError(
        "Meta hat diesem Systemnutzer kein geeignetes Instagram-Profil zugewiesen. Bitte unter Systemnutzer → Assets zuweisen das eigene Instagram-Konto und die eigene App prüfen.",
        "permission",
      );
    await requireActor(actor);
    if ((await app("instagram")).record?.revision !== p.appRevision)
      throw new ConnectorError("Die Meta-App wurde während der Prüfung geändert. Bitte erneut verbinden.");
    const at = deps.now(),
      secret = {
        verifier: randomBytes(48).toString("base64url"),
        state: randomBytes(32).toString("base64url"),
        cookie: randomBytes(32).toString("base64url"),
        choices: choices.map(choice => ({ choiceId: randomUUID(), ...choice })),
      },
      sealed = cipher.seal("flow", id, secret);
    const saved = await repo.mutate("flows", id, current => {
      if (current) {
        if (!actorSame(current.actor, actor) || !receipt(current.receipts, id, hash))
          throw new ConnectorError("Diese Vorgangskennung wurde schon anders verwendet.");
        return current;
      }
      return {
        id,
        platform: "instagram",
        brandKey: p.brandKey,
        actor,
        appRevision: p.appRevision,
        stateHash: connectorHash(secret.state),
        cookieHash: connectorHash(secret.cookie),
        privateCiphertext: sealed,
        status: "ready",
        message: "Systemnutzer geprüft. Bitte das gewünschte Instagram-Profil auswählen.",
        createdAt: at,
        expiresAt: new Date(Date.parse(at) + 600000).toISOString(),
        selectedAccountId: null,
        receipts: [{ key: id, hash }],
      };
    });
    return flowView(saved);
  }
  async function bluesky(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorBlueskySchema.parse(input);
    if (!deps.brandAllowed(p.brandKey)) throw new ConnectorError("Diese Marke ist hier nicht verfügbar.", "permission");
    const id = p.idempotencyKey,
      hash = connectorHash({ ...p, appPassword: connectorHash(p.appPassword) }),
      old = await repo.get("accounts", id);
    if (old && receipt(old.receipts, p.idempotencyKey, hash)) return accountView(old);
    const client = deps.clients.bluesky,
      session = await client.login!({ identifier: p.identifier, appPassword: p.appPassword }),
      choices = await client.discover({ app: { clientId: "", clientSecret: "" }, session });
    if (choices.length !== 1) throw new ConnectorError("Bluesky hat das eigene Konto nicht eindeutig bestätigt.");
    const target = await client.check({ app: { clientId: "", clientSecret: "" }, session, target: choices[0].target });
    await requireActor(actor);
    const at = deps.now(),
      sealed = cipher.seal("account", id, session),
      saved = await repo.mutate("accounts", id, current => {
        if (current) {
          if (receipt(current.receipts, p.idempotencyKey, hash)) return current;
          throw new ConnectorError("Diese Vorgangskennung wurde schon anders verwendet.");
        }
        return {
          view: {
            id,
            revision: 1,
            platform: "bluesky",
            brandKey: p.brandKey,
            label: p.label,
            accountId: target.id,
            username: target.username ?? "",
            targetKind: target.kind,
            status: "connected",
            scopes: session.scopes,
            expiresAt: session.expiresAt,
            generation: 1,
            checkedAt: at,
            lastError: null,
            renewable: Boolean(session.refreshToken),
            nonExpiring: false,
          },
          target,
          appRevision: 0,
          sessionCiphertext: sealed,
          receipts: [{ key: p.idempotencyKey, hash }],
          refreshLease: null,
          sendLease: null,
        };
      });
    return accountView(saved);
  }
  async function access(id: string, forceRefresh = false) {
    let account = await repo.get("accounts", id);
    if (!account || account.view.status !== "connected" || !account.sessionCiphertext)
      throw new ConnectorError("Das Zielkonto ist nicht verbunden.", "expired");
    const a = await app(account.view.platform);
    if ((a.record?.revision ?? 0) !== account.appRevision)
      throw new ConnectorError("Die App-Einrichtung dieser Verbindung ist nicht mehr aktuell.", "expired");
    let session = cipher.open<ProviderSession>("account", id, account.sessionCiphertext);
    if (activeSession(session, deps.now()) && !forceRefresh) return { account, app: a.value, session };
    const client = deps.clients[account.view.platform];
    if (
      !client.refresh ||
      !renewableSession(account.view.platform, session) ||
      (session.refreshExpiresAt && Date.parse(session.refreshExpiresAt) <= Date.parse(deps.now()))
    )
      throw new ConnectorError("Der Kontozugang ist abgelaufen. Bitte erneut anmelden.", "expired");
    const token = randomUUID(),
      at = deps.now(),
      generation = account.view.generation;
    const locked = await repo.mutate("accounts", id, current => {
      if (!current || current.view.status !== "connected" || current.view.generation !== generation)
        throw new ConnectorError("Der Kontozugang wurde inzwischen geändert.", "expired");
      if (aliveLease(current.refreshLease, at))
        throw new ConnectorError("Der Zugang wird gerade erneuert. Bitte kurz danach erneut prüfen.", "transient");
      return { ...current, refreshLease: { token, until: new Date(Date.parse(at) + 60000).toISOString() } };
    });
    try {
      const fresh = await client.refresh({ app: a.value, session });
      if (fresh.subject !== session.subject)
        throw new ConnectorError("Der erneuerte Zugang gehört zu einem anderen Konto.", "permission");
      session = fresh;
      const encrypted = cipher.seal("account", id, session);
      account = await repo.mutate("accounts", id, current => {
        if (
          !current ||
          current.view.status !== "connected" ||
          current.view.generation !== generation ||
          current.refreshLease?.token !== token
        )
          throw new ConnectorError("Dieser Zugang wurde während der Erneuerung getrennt.", "expired");
        return {
          ...current,
          sessionCiphertext: encrypted,
          refreshLease: null,
          view: {
            ...current.view,
            revision: current.view.revision + 1,
            expiresAt: session.expiresAt,
            scopes: session.scopes,
            lastError: null,
          },
        };
      });
      return { account, app: a.value, session };
    } catch (error) {
      await repo.mutate("accounts", id, current =>
        current?.refreshLease?.token === token
          ? {
              ...current,
              refreshLease: null,
              view: {
                ...current.view,
                revision: current.view.revision + 1,
                ...(error instanceof ConnectorError && ["expired", "permission"].includes(error.kind)
                  ? { status: "expired" as const }
                  : {}),
                lastError:
                  error instanceof ConnectorError ? error.message : "Der Zugang konnte gerade nicht erneuert werden.",
              },
            }
          : (current ?? locked),
      );
      throw error;
    }
  }
  async function check(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorAccountActionSchema.parse(input),
      old = await repo.get("accounts", p.id),
      hash = connectorHash(p);
    if (!old) throw new ConnectorError("Diese Verbindung fehlt.");
    if (receipt(old.receipts, p.idempotencyKey, hash)) return accountView(old);
    if (old.view.revision !== p.baseRevision)
      throw new ConnectorError("Die Verbindung wurde inzwischen geändert. Bitte neu laden.");
    if (aliveLease(old.sendLease, deps.now()))
      throw new ConnectorError(
        "Mit diesem Konto wird gerade ein Beitrag übergeben. Bitte zuerst den Versandstatus abwarten.",
        "transient",
      );
    try {
      const a = await access(p.id),
        target = await deps.clients[a.account.view.platform].check({
          app: a.app,
          session: a.session,
          target: a.account.target,
        });
      if (target.id !== old.target.id || target.kind !== old.target.kind)
        throw new ConnectorError("Das bestätigte Zielkonto hat sich geändert.", "permission");
      const saved = await repo.mutate("accounts", p.id, current => {
        if (!current || current.view.generation !== old.view.generation || current.view.status !== "connected")
          throw new ConnectorError("Die Verbindung wurde inzwischen getrennt.");
        return {
          ...current,
          target,
          view: { ...current.view, revision: current.view.revision + 1, checkedAt: deps.now(), lastError: null },
          receipts: withReceipt(current.receipts, p.idempotencyKey, hash),
        };
      });
      return accountView(saved);
    } catch (error) {
      const invalid = error instanceof ConnectorError && ["permission", "expired"].includes(error.kind),
        message =
          error instanceof ConnectorError ? error.message : "Die Verbindung konnte gerade nicht geprüft werden.";
      await repo.mutate("accounts", p.id, current =>
        !current || current.view.generation !== old.view.generation || current.view.status === "disconnected"
          ? (current ?? old)
          : {
              ...current,
              view: {
                ...current.view,
                revision: current.view.revision + 1,
                ...(invalid ? { status: "expired" as const } : {}),
                lastError: message,
              },
            },
      );
      if (invalid) await deps.pauseAccount(p.id, message);
      throw error;
    }
  }
  async function invalidate(id: string, reason: string, expected?: number, key?: string, hash?: string) {
    const at = deps.now(),
      saved = await repo.mutate("accounts", id, current => {
        if (!current) throw new ConnectorError("Diese Verbindung fehlt.");
        if (key && hash && receipt(current.receipts, key, hash)) return current;
        if (expected !== undefined && current.view.revision !== expected)
          throw new ConnectorError("Die Verbindung wurde inzwischen geändert. Bitte neu laden.");
        if (aliveLease(current.sendLease, at))
          throw new ConnectorError(
            "Ein Beitrag wird mit diesem Zugang gerade übergeben. Bitte dessen Status abwarten.",
          );
        return {
          ...current,
          sessionCiphertext: "",
          refreshLease: null,
          sendLease: null,
          view: {
            ...current.view,
            revision: current.view.revision + 1,
            generation: current.view.generation + 1,
            status: "disconnected",
            lastError: reason,
          },
          receipts: key && hash ? withReceipt(current.receipts, key, hash) : current.receipts,
        };
      });
    await deps.pauseAccount(id, reason);
    return accountView(saved);
  }
  async function disconnect(actor: ConnectorActor, input: unknown) {
    await requireActor(actor);
    const p = connectorAccountActionSchema.parse(input);
    return invalidate(
      p.id,
      "Diese Verbindung wurde getrennt. Künftige Übergaben brauchen eine neue Anmeldung und Freigabe.",
      p.baseRevision,
      p.idempotencyKey,
      connectorHash(p),
    );
  }
  async function acquireSend(id: string, publicationId: string, leaseToken: string) {
    const at = deps.now(),
      account = await repo.get("accounts", id);
    if (!account || account.view.status !== "connected")
      throw new ConnectorError("Das Zielkonto ist inzwischen getrennt.", "expired");
    const lease: AccessLease = {
      token: leaseToken,
      accountId: id,
      publicationId,
      until: new Date(Date.parse(at) + 120000).toISOString(),
    };
    if (account.view.platform !== "bluesky")
      await repo.mutate("apps", account.view.platform, current => {
        if (!current || current.revision !== account.appRevision)
          throw new ConnectorError("Die Entwickler-App wurde geändert.", "expired");
        return {
          ...current,
          leases: [...current.leases.filter(x => aliveLease(x, at) && x.token !== leaseToken), lease],
        };
      });
    await repo.mutate("accounts", id, current => {
      if (!current || current.view.status !== "connected" || current.view.generation !== account.view.generation)
        throw new ConnectorError("Die Verbindung wurde geändert.", "expired");
      if (aliveLease(current.sendLease, at) && current.sendLease?.token !== leaseToken)
        throw new ConnectorError("Mit diesem Konto wird gerade ein anderer Beitrag übergeben.", "transient");
      return { ...current, sendLease: lease };
    });
  }
  async function releaseSend(id: string, token: string) {
    const account = await repo.get("accounts", id);
    if (!account) return;
    await repo.mutate("accounts", id, current =>
      current?.sendLease?.token === token ? { ...current, sendLease: null } : current!,
    );
    if (account.view.platform !== "bluesky")
      await repo.mutate("apps", account.view.platform, current => ({
        ...current!,
        leases: (current?.leases ?? []).filter(x => x.token !== token),
      }));
  }
  async function maintain() {
    if (!(await deps.enabled())) return { checked: 0, renewed: 0, needsAttention: 0 };
    let checked = 0,
      renewed = 0,
      needsAttention = 0;
    const at = deps.now();
    for (const record of await repo.list("accounts")) {
      if (
        aliveLease(record.sendLease, at) ||
        record.view.status !== "connected" ||
        !record.view.renewable ||
        !record.view.expiresAt ||
        Date.parse(record.view.expiresAt) > Date.parse(at) + 86400000
      )
        continue;
      checked++;
      try {
        await access(record.view.id, true);
        renewed++;
      } catch (error) {
        needsAttention++;
        if (error instanceof ConnectorError && ["expired", "permission"].includes(error.kind))
          await deps.pauseAccount(record.view.id, error.message);
      }
    }
    for (const flow of await repo.list("flows"))
      if (flow.privateCiphertext && Date.parse(flow.expiresAt) <= Date.parse(at))
        await repo.mutate("flows", flow.id, current =>
          current && Date.parse(current.expiresAt) <= Date.parse(at)
            ? {
                ...current,
                privateCiphertext: "",
                status: "failed",
                message: "Die Anmeldung ist abgelaufen. Bitte neu starten.",
              }
            : (current ?? flow),
        );
    return { checked, renewed, needsAttention };
  }
  return {
    workspace,
    saveApp,
    authorize,
    callback,
    choose,
    instagramSystem,
    bluesky,
    check,
    disconnect,
    access,
    app,
    accountView,
    acquireSend,
    releaseSend,
    callbackUri,
    maintain,
  };
}
