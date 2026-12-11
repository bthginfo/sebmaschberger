"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Link2, LoaderCircle, RefreshCw, Unplug, X, MessageSquareText } from "lucide-react";
import {
  CONNECTOR_PROVIDERS,
  CONNECTOR_SPECS,
  INSTAGRAM_UNIFIED_SCOPES,
  instagramLoginMode as savedLoginMode,
  type InstagramLoginMode,
  type ConnectorAccountView,
  type ConnectorAppView,
  type ConnectorFlowView,
  type ConnectorProvider,
  type ConnectorWorkspace,
} from "@/lib/social/connectors/model";
import "@/styles/connector-setup.css";
import { CONNECTOR_SETUP, APP_OWNERSHIP_HELP } from "@/lib/social/connectors/setup-guide";
import {
  CONNECTION_SETUP_STEPS,
  connectionNextStep,
  type ConnectionHelp,
} from "@/lib/social/connectors/setup-assistant";
import { ConnectionWalkthrough } from "./connection-walkthrough";
import { INSTAGRAM_PORTFOLIO_SETUP as portfolioSetup } from "@/lib/social/connectors/portfolio-setup";
import { AssistantLoader } from "@/components/assistant/assistant-loader";
import { useAdminLanguage } from "@/components/admin/admin-language";

type Props = {
  active: boolean;
  brands: { key: string; label: string }[];
  defaultBrand?: string;
  disabled?: boolean;
  canManage?: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onChanged: () => Promise<void> | void;
  onGuard: (action: () => void) => void;
  onClose: () => void;
  onResetReady?: (reset: (() => void) | null) => void;
};
const uid = () => crypto.randomUUID();
const APP_SETUP = CONNECTOR_SETUP;
const validFlow = (value: string | null) =>
  value && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value) ? value : undefined;
const returnedFlow = (search: string) => {
  const query = new URLSearchParams(search);
  return validFlow(query.get("connection_flow")) ?? validFlow(query.get("flow"));
};
const targetLabel = {
  profile: "Profil",
  page: "Seite",
  organization: "Unternehmen",
  board: "Pinnwand",
  channel: "Kanal",
} as const;
async function connectorRequest<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch("/api/admin/social/connectors/" + path, {
    credentials: "same-origin",
    ...(body === undefined
      ? {}
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok)
    throw new Error(
      typeof result?.error === "string"
        ? result.error
        : "Die Verbindung konnte nicht aktualisiert werden. Bitte erneut versuchen.",
    );
  return result.result as T;
}

export function ConnectorSetup({
  active,
  brands,
  defaultBrand,
  disabled = false,
  canManage = true,
  onDirtyChange,
  onBusyChange,
  onChanged,
  onGuard,
  onClose,
  onResetReady,
}: Props) {
  const { t } = useAdminLanguage();
  const [assistantOpen, setAssistantOpen] = useState(false),
    [assistantSignal, setAssistantSignal] = useState(0);
  const [workspace, setWorkspace] = useState<ConnectorWorkspace | null>(null),
    [provider, setProvider] = useState<ConnectorProvider>("instagram"),
    [brand, setBrand] = useState(defaultBrand || brands[0]?.key || "default");
  const [portfolioToken, setPortfolioToken] = useState(""),
    [portfolioAccountId, setPortfolioAccountId] = useState("");
  const [loginMode, setLoginMode] = useState<InstagramLoginMode>("unified"),
    [configurationId, setConfigurationId] = useState("");
  const [clientId, setClientId] = useState(""),
    [clientSecret, setClientSecret] = useState(""),
    [appEditing, setAppEditing] = useState(false),
    [organizationsEnabled, setOrganizationsEnabled] = useState(false),
    [identifier, setIdentifier] = useState(""),
    [password, setPassword] = useState(""),
    [label, setLabel] = useState(""),
    [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [fallback, setFallback] = useState<{ url: string; flowId: string } | null>(null);
  const popup = useRef<Window | null>(null),
    expectedFlow = useRef<string | null>(null),
    loaded = useRef(false),
    resumeFlow = useRef<string | undefined>(undefined),
    actionRef = useRef<() => void>(() => {}),
    resetRef = useRef<() => void>(() => {}),
    callbacks = useRef({ onChanged, onDirtyChange, onBusyChange });
  callbacks.current = { onChanged, onDirtyChange, onBusyChange };
  const spec = CONNECTOR_SPECS[provider],
    setup = APP_SETUP[provider],
    app = workspace?.apps.find(value => value.platform === provider),
    flow = workspace?.flow?.platform === provider && workspace.flow.brandKey === brand ? workspace.flow : null,
    accounts = workspace?.accounts.filter(value => value.platform === provider && value.brandKey === brand) ?? [];
  const stage: ConnectionHelp["step"] =
    flow?.status === "ready"
      ? "target"
      : flow && flow.status !== "connected"
        ? "account"
        : spec.appRequired && !app?.configured
          ? "app"
          : accounts.some(value => value.status === "connected")
            ? "connected"
            : "account";
  const steps = spec.appRequired
      ? CONNECTION_SETUP_STEPS
      : ([
          { key: "account", label: "App-Passwort erstellen" },
          { key: "target", label: "Konto verbinden" },
        ] as const),
    stepIndex = stage === "connected" ? steps.length : steps.findIndex(value => value.key === stage),
    nextStep = connectionNextStep({ platform: provider, step: stage });
  const secretRequired =
    !app?.secretSet ||
    (Boolean(app?.configured) &&
      (clientId.trim() !== app?.clientId || (provider === "instagram" && loginMode !== savedLoginMode(app))));
  const effectiveLoginMode = appEditing ? loginMode : savedLoginMode(app),
    scopes = provider === "instagram" && effectiveLoginMode === "unified" ? INSTAGRAM_UNIFIED_SCOPES : spec.scopes,
    invalidConfiguration = provider === "instagram" && loginMode === "unified" && !/^\d{5,40}$/.test(configurationId);
  const dirty = Boolean(
      clientSecret ||
      (appEditing &&
        (clientId !== (app?.clientId ?? "") ||
          organizationsEnabled !== (app?.organizationsEnabled ?? false) ||
          (provider === "instagram" &&
            (loginMode !== savedLoginMode(app) || configurationId !== (app?.configurationId ?? ""))))) ||
      identifier ||
      password ||
      label ||
      choice ||
      portfolioToken ||
      portfolioAccountId,
    ),
    locked = disabled || Boolean(busy);
  function reset() {
    setPortfolioAccountId("");
    setPortfolioToken("");
    setAssistantOpen(false);
    setClientSecret("");
    setClientId(app?.clientId ?? "");
    setOrganizationsEnabled(app?.organizationsEnabled ?? false);
    setLoginMode(savedLoginMode(app));
    setConfigurationId(app?.configurationId ?? "");
    setAppEditing(false);
    setIdentifier("");
    setPassword("");
    setLabel("");
    setChoice("");
    setFallback(null);
    setError("");
    popup.current?.close();
    popup.current = null;
    expectedFlow.current = null;
  }
  resetRef.current = reset;
  useEffect(() => {
    onResetReady?.(() => resetRef.current());
    return () => onResetReady?.(null);
  }, [onResetReady]);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    onBusyChange(Boolean(busy));
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  async function refresh(flowId?: string) {
    const retained =
        workspace?.flow?.platform === provider && workspace.flow.brandKey === brand ? workspace.flow.id : undefined,
      requested =
        flowId ?? expectedFlow.current ?? resumeFlow.current ?? returnedFlow(window.location.search) ?? retained;
    const next = await connectorRequest<ConnectorWorkspace>(
      "workspace" + (requested ? "?flow=" + encodeURIComponent(requested) : ""),
    );
    setWorkspace(next);
    if (next.flow) {
      setProvider(next.flow.platform);
      setBrand(next.flow.brandKey);
    }
    return next;
  }
  function report(reason: unknown) {
    setError(
      reason instanceof Error
        ? reason.message
        : "Der Vorgang konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
    );
  }
  useEffect(() => {
    resumeFlow.current = returnedFlow(window.location.search);
    const requested = new URLSearchParams(window.location.search).get("connect");
    if (CONNECTOR_PROVIDERS.includes(requested as ConnectorProvider)) setProvider(requested as ConnectorProvider);
  }, []);
  useEffect(() => {
    if (!active || !canManage || loaded.current) return;
    loaded.current = true;
    setBusy("load");
    const flowId = resumeFlow.current ?? returnedFlow(window.location.search);
    void refresh(flowId)
      .then(() => {
        if (flowId) {
          const url = new URL(window.location.href);
          url.searchParams.delete("connection_flow");
          url.searchParams.delete("flow");
          resumeFlow.current = undefined;
          window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
          void callbacks.current.onChanged();
        }
      })
      .catch(reason => {
        loaded.current = false;
        report(reason);
      })
      .finally(() => setBusy(""));
  }, [active, canManage]);
  useEffect(() => {
    const complete = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== popup.current ||
        event.data?.type !== "kantiq.connector.complete" ||
        typeof event.data.flowId !== "string" ||
        event.data.flowId !== expectedFlow.current
      )
        return;
      const flowId = expectedFlow.current;
      if (!flowId) return;
      expectedFlow.current = null;
      popup.current = null;
      setBusy("return");
      setError("");
      void refresh(flowId)
        .then(() => callbacks.current.onChanged())
        .catch(report)
        .finally(() => setBusy(""));
    };
    window.addEventListener("message", complete);
    return () => {
      window.removeEventListener("message", complete);
      popup.current?.close();
      popup.current = null;
      expectedFlow.current = null;
    };
  }, []);
  function switchProvider(value: ConnectorProvider) {
    if (locked) return;
    if (dirty && !window.confirm(t("Die noch nicht gespeicherten Verbindungsdaten verwerfen und den Kanal wechseln?")))
      return;
    reset();
    setProvider(value);
    setLoginMode(savedLoginMode(workspace?.apps.find(item => item.platform === value)));
    setConfigurationId(workspace?.apps.find(item => item.platform === value)?.configurationId ?? "");
    setClientId(workspace?.apps.find(item => item.platform === value)?.clientId ?? "");
    setOrganizationsEnabled(workspace?.apps.find(item => item.platform === value)?.organizationsEnabled ?? false);
    setNotice("");
  }
  function switchBrand(value: string) {
    if (locked) return;
    if (dirty && !window.confirm(t("Die noch nicht gespeicherten Verbindungsdaten verwerfen und die Marke wechseln?")))
      return;
    reset();
    setBrand(value);
    setNotice("");
  }
  async function copyCallback() {
    if (!app?.redirectUri) return;
    try {
      await navigator.clipboard.writeText(app.redirectUri);
      setNotice("Rücksprungadresse kopiert. Fügen Sie sie unverändert beim Anbieter ein.");
    } catch {
      setError(
        "Kopieren ist in diesem Browser nicht verfügbar. Markieren und kopieren Sie die Rücksprungadresse im Feld.",
      );
    }
  }
  async function saveApp() {
    if (locked || invalidConfiguration || !clientId.trim() || (secretRequired && !clientSecret)) return;
    setBusy("app");
    setError("");
    try {
      await connectorRequest<ConnectorAppView>("app/save", {
        idempotencyKey: uid(),
        platform: provider,
        baseRevision: app?.revision ?? 0,
        clientId: clientId.trim(),
        ...(clientSecret ? { clientSecret } : {}),
        ...(provider === "linkedin" ? { organizationsEnabled } : {}),
        ...(provider === "instagram"
          ? { instagramLoginMode: loginMode, ...(loginMode === "unified" ? { configurationId } : {}) }
          : {}),
      });
      setClientSecret("");
      setAppEditing(false);
      await refresh();
      await onChanged();
      setNotice(
        "App-Daten gespeichert. Sie können sich jetzt beim Anbieter anmelden. Haben Sie einen bestehenden App-Zugang geändert, müssen betroffene Konten erneut freigegeben werden.",
      );
    } catch (reason) {
      report(reason);
    } finally {
      setBusy("");
    }
  }
  function requestAuthorization() {
    if (locked || dirty || !app?.configured) return;
    onGuard(() => actionRef.current());
  }
  async function authorize() {
    if (!app?.configured) return;
    popup.current?.close();
    popup.current = window.open("about:blank", "kantiq-connector-" + uid(), "popup,width=560,height=720");
    if (popup.current) {
      popup.current.document.title = "Beim Anbieter anmelden";
      popup.current.document.body.textContent = "Die Anmeldung beim Anbieter wird geöffnet …";
    }
    setBusy("authorize");
    setError("");
    setFallback(null);
    try {
      const result = await connectorRequest<{ flow: ConnectorFlowView; url: string }>("authorize", {
        idempotencyKey: uid(),
        platform: provider,
        brandKey: brand,
        appRevision: app.revision,
      });
      if (new URL(result.url).protocol !== "https:")
        throw new Error("Der Anbieter hat keine sichere Anmeldeadresse geliefert. Bitte die App-Einrichtung prüfen.");
      expectedFlow.current = result.flow.id;
      setWorkspace(previous => (previous ? { ...previous, flow: result.flow } : previous));
      setFallback({ url: result.url, flowId: result.flow.id });
      if (popup.current && !popup.current.closed) {
        popup.current.location.href = result.url;
        setNotice("Die Anmeldung ist in einem eigenen Fenster geöffnet. Danach wählen Sie hier das Ziel aus.");
      } else {
        popup.current = null;
        setFallback({ url: result.url, flowId: result.flow.id });
        setNotice("Das Anmeldefenster wurde blockiert. Sie können die Anmeldung bewusst in diesem Tab fortsetzen.");
      }
    } catch (reason) {
      popup.current?.close();
      popup.current = null;
      expectedFlow.current = null;
      report(reason);
    } finally {
      setBusy("");
    }
  }
  actionRef.current = () => void authorize();
  async function choose() {
    if (locked || !flow || !choice) return;
    setBusy("choose");
    setError("");
    try {
      await connectorRequest<ConnectorAccountView>("choose", {
        idempotencyKey: uid(),
        flowId: flow.id,
        choiceId: choice,
      });
      setChoice("");
      expectedFlow.current = null;
      popup.current?.close();
      popup.current = null;
      await refresh(flow.id);
      await onChanged();
      setNotice("Zielkonto verbunden und geprüft. Jeder Beitrag benötigt weiterhin Ihre eigene Freigabe.");
    } catch (reason) {
      report(reason);
    } finally {
      setBusy("");
    }
  }
  async function connectPortfolio() {
    if (
      locked ||
      !app?.configured ||
      !/^\d{5,40}$/.test(portfolioAccountId) ||
      !portfolioToken.trim() ||
      appEditing ||
      clientSecret ||
      identifier ||
      password ||
      label ||
      choice
    )
      return;
    setBusy("portfolio");
    setError("");
    setFallback(null);
    popup.current?.close();
    popup.current = null;
    expectedFlow.current = null;
    try {
      const staged = await connectorRequest<ConnectorFlowView>("instagram/system-user", {
        idempotencyKey: uid(),
        brandKey: brand,
        appRevision: app.revision,
        accessToken: portfolioToken.trim(),
        accountId: portfolioAccountId,
      });
      setPortfolioToken("");
      setPortfolioAccountId("");
      await refresh(staged.id);
      setNotice("Systemnutzer geprüft. Wählen Sie jetzt das gewünschte Instagram-Profil aus.");
    } catch (reason) {
      report(reason);
    } finally {
      setPortfolioToken("");
      setBusy("");
    }
  }
  async function connectBluesky() {
    if (locked) return;
    setBusy("bluesky");
    setError("");
    try {
      await connectorRequest<ConnectorAccountView>("bluesky", {
        idempotencyKey: uid(),
        brandKey: brand,
        identifier: identifier.trim(),
        appPassword: password,
        label: label.trim(),
      });
      setPassword("");
      setIdentifier("");
      setLabel("");
      await refresh();
      await onChanged();
      setNotice("Bluesky-Konto verbunden und geprüft. Das App-Passwort wird hier nicht wieder angezeigt.");
    } catch (reason) {
      report(reason);
    } finally {
      setPassword("");
      setBusy("");
    }
  }
  async function accountAction(action: "check" | "disconnect", account: ConnectorAccountView) {
    if (
      locked ||
      dirty ||
      (action === "disconnect" &&
        !window.confirm(
          t(
            "Diese Verbindung lokal trennen und künftige Versandfreigaben stoppen? Bereits übergebene Beiträge bleiben beim Anbieter.",
          ),
        ))
    )
      return;
    setBusy(action + account.id);
    setError("");
    try {
      const result = await connectorRequest<ConnectorAccountView>(action, {
        idempotencyKey: uid(),
        id: account.id,
        baseRevision: account.revision,
      });
      await refresh();
      await onChanged();
      setNotice(
        action === "disconnect"
          ? "Verbindung lokal getrennt. Die App-Freigabe können Sie zusätzlich beim Anbieter widerrufen."
          : result.status === "connected"
            ? "Identität und Kontozugriff wurden geprüft."
            : "Der Zugang braucht eine neue Autorisierung.",
      );
      if (result.lastError) setError(result.lastError);
    } catch (reason) {
      report(reason);
    } finally {
      setBusy("");
    }
  }
  function close() {
    if (locked) return;
    if (
      dirty &&
      !window.confirm(t("Die noch nicht gespeicherten Verbindungsdaten verwerfen und die Einrichtung schließen?"))
    )
      return;
    reset();
    onClose();
  }

  return (
    <section className="connector-setup" hidden={!active} aria-label={t("Kanäle verbinden")} aria-busy={Boolean(busy)}>
      <header className="connector-heading">
        <div>
          <h2>{t("Kanäle verbinden")}</h2>
          <p>
            {t(
              "Wählen Sie Ihren Kanal. Wir führen Sie durch die Einrichtung. Beiträge können Sie auch ohne Verbindung planen.",
            )}
          </p>
        </div>
        <button
          type="button"
          className="connector-icon"
          aria-label={t("Kanaleinrichtung schließen")}
          disabled={locked}
          onClick={close}
        >
          <X size={19} />
        </button>
      </header>
      {!canManage ? (
        <p>
          {t("Kontoverbindungen richtet die Inhaberin oder der Inhaber ein. Ihre manuelle Planung bleibt verfügbar.")}
        </p>
      ) : (
        <>
          <div className="connector-selectors">
            <label>
              {t("Kanal")}
              <select
                value={provider}
                disabled={locked}
                onChange={event => switchProvider(event.target.value as ConnectorProvider)}
              >
                {CONNECTOR_PROVIDERS.map(value => (
                  <option value={value} key={value}>
                    {CONNECTOR_SPECS[value].label}
                  </option>
                ))}
              </select>
            </label>
            {brands.length > 1 && (
              <label>
                {t("Marke")}
                <select value={brand} disabled={locked} onChange={event => switchBrand(event.target.value)}>
                  {brands.map(value => (
                    <option value={value.key} key={value.key}>
                      {value.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p>
              {provider === "instagram"
                ? t("Für Instagram brauchen Sie ein Business- oder Creator-Konto.")
                : provider === "bluesky"
                  ? t("Für Bluesky reicht ein eigenes App-Passwort.")
                  : t("Die Anmeldung bestätigen Sie direkt bei {0}.", { 0: spec.label })}
            </p>
          </div>
          <div className="connector-overview">
            <ol className="connector-progress" aria-label={t("Schritte zur Kontoverbindung")}>
              {steps.map((step, index) => (
                <li
                  key={step.key}
                  aria-current={stage === step.key ? "step" : undefined}
                  className={index < stepIndex ? "connector-progress--done" : undefined}
                >
                  <span aria-hidden="true">{index < stepIndex ? <Check size={14} /> : index + 1}</span>
                  {step.label}
                </li>
              ))}
            </ol>
            <div className="connector-next">
              <div>
                <h3>{nextStep.title}</h3>
                <p>{nextStep.text}</p>
              </div>
              <button
                type="button"
                aria-expanded={assistantOpen}
                disabled={locked}
                onClick={() => {
                  setAssistantOpen(value => !value);
                  setAssistantSignal(value => value + 1);
                }}
              >
                <MessageSquareText size={17} />
                {assistantOpen ? t("Hilfe schließen") : t("Mit Assistenten einrichten")}
              </button>
            </div>
          </div>
          {assistantOpen && (
            <section className="connector-assistant" aria-label={t("Hilfe zur Kanaleinrichtung")}>
              <AssistantLoader
                key={provider + ":" + stage}
                mode="real"
                presentation="inline"
                initialTask="help"
                taskControls={false}
                context={{
                  brandName: brands.find(value => value.key === brand)?.label || "Eigene Website",
                  pageTitle: spec.label + " verbinden",
                  helpTopic: "social",
                  connectionHelp: { platform: provider, step: stage },
                }}
                preset={{ kind: "help", prompt: nextStep.prompt, signal: assistantSignal }}
              />
            </section>
          )}
          <ConnectionWalkthrough key={provider} platform={provider} step={stage} />
          <div className="connector-guidance">
            <details>
              <summary>
                {t("So geht die Vorbereitung bei") + " "}
                {spec.label}
              </summary>
              <p>{spec.hint}</p>
              <ol>
                {setup.steps.map(step => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p>{setup.review}</p>
            </details>
            <details>
              <summary>{APP_OWNERSHIP_HELP.heading}</summary>
              <p>{APP_OWNERSHIP_HELP.app}</p>
              <p>{APP_OWNERSHIP_HELP.customer}</p>
              <p>{APP_OWNERSHIP_HELP.installation}</p>
              <p>{APP_OWNERSHIP_HELP.external}</p>
            </details>
          </div>
          {error && (
            <div className="connector-message connector-message--error" role="alert">
              {t(error)}
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  setBusy("load");
                  void refresh()
                    .catch(report)
                    .finally(() => setBusy(""));
                }}
              >
                {t("Aktuellen Stand laden")}
              </button>
            </div>
          )}
          {notice && (
            <p className="connector-message" role="status">
              {t(notice)}
            </p>
          )}
          {!workspace && busy ? (
            <p className="connector-loading" role="status">
              <LoaderCircle size={17} className="connector-spin" />
              {t("Verbindungsstatus laden …")}
            </p>
          ) : (
            workspace && (
              <div className="connector-layout">
                <div className="connector-steps">
                  {spec.appRequired ? (
                    <>
                      <section className="connector-step">
                        <div className="connector-step-title">
                          <h3>{t("Einmalige Vorbereitung")}</h3>
                          <span className={app?.configured ? "connector-state connector-state--ok" : "connector-state"}>
                            {app?.configured ? (
                              <>
                                <Check size={13} />
                                {t("App gespeichert")}
                              </>
                            ) : (
                              t("Noch nicht eingerichtet")
                            )}
                          </span>
                        </div>
                        <p>
                          {provider === "instagram" && effectiveLoginMode === "instagram"
                            ? t(
                                "Bestehende Meta-App mit Instagram Login. Die Instagram App-ID und das zugehörige Instagram App-Secret verwenden.",
                              )
                            : setup.product}
                        </p>
                        <div className="connector-app-links">
                          <a href={setup.url} target="_blank" rel="noopener noreferrer">
                            {t("Einrichtung bei") + " "}
                            {spec.label}
                            {" " + t("öffnen") + " "}
                            <ArrowUpRight size={14} />
                          </a>
                          <a href={spec.documentation} target="_blank" rel="noopener noreferrer">
                            {t("Einrichtung nachlesen") + " "}
                            <ArrowUpRight size={14} />
                          </a>
                        </div>
                        <details className="connector-scopes">
                          <summary>{t("Benötigte Berechtigungen")}</summary>
                          <ul>
                            {scopes.map(scope => (
                              <li key={scope}>
                                <code>{scope}</code>
                              </li>
                            ))}
                          </ul>
                        </details>
                        {app?.redirectUri && (
                          <div className="connector-callback">
                            <label>
                              {t("Rücksprungadresse")}
                              <input readOnly value={app.redirectUri} onFocus={event => event.currentTarget.select()} />
                              <small>
                                {t(
                                  "Diese Adresse beim Anbieter eintragen. Dort heißt das Feld meist „Redirect URI“ oder „Callback URL“.",
                                )}
                              </small>
                            </label>
                            <button type="button" disabled={locked} onClick={() => void copyCallback()}>
                              {t("Adresse kopieren")}
                            </button>
                          </div>
                        )}
                        <details
                          open={!app?.configured || appEditing}
                          onToggle={event => {
                            if (event.currentTarget.open && !appEditing) {
                              setClientId(app?.clientId ?? "");
                              setOrganizationsEnabled(app?.organizationsEnabled ?? false);
                              setLoginMode(savedLoginMode(app));
                              setConfigurationId(app?.configurationId ?? "");
                              setAppEditing(true);
                            }
                          }}
                        >
                          <summary>
                            {app?.configured ? t("App-Einstellungen bearbeiten") : t("App-Daten hinterlegen")}
                          </summary>
                          <form
                            onSubmit={event => {
                              event.preventDefault();
                              void saveApp();
                            }}
                          >
                            <fieldset disabled={locked}>
                              {provider === "instagram" && (
                                <>
                                  <label>
                                    {t("Instagram-Anmeldung")}
                                    <select
                                      value={loginMode}
                                      onChange={event => {
                                        setLoginMode(event.target.value as InstagramLoginMode);
                                        setAppEditing(true);
                                        if (event.target.value === "instagram") setConfigurationId("");
                                      }}
                                    >
                                      <option value="unified">{t("Unified Login · neue Meta-Apps")}</option>
                                      <option value="instagram">
                                        {t("Bisheriger Instagram-Login · bestehende Apps")}
                                      </option>
                                    </select>
                                    <small>
                                      {t(
                                        "Wählen Sie den Weg, den Ihr Meta-Dashboard anbietet. Bestehende Verbindungen werden nicht automatisch umgestellt.",
                                      )}
                                    </small>
                                  </label>
                                  {loginMode === "unified" && (
                                    <label>
                                      {t("Konfigurations-ID")}
                                      <input
                                        value={configurationId}
                                        onChange={event => {
                                          setConfigurationId(event.target.value);
                                          setAppEditing(true);
                                        }}
                                        inputMode="numeric"
                                        pattern="[0-9]{5,40}"
                                        required
                                        maxLength={40}
                                        autoComplete="off"
                                      />
                                      <small>
                                        {t(
                                          "In Facebook Login for Business eine Konfiguration mit Instagram-Konten, Systemnutzer-Token und den oben genannten Rechten anlegen. Die ID dieser Konfiguration hier eintragen.",
                                        )}
                                      </small>
                                    </label>
                                  )}
                                </>
                              )}
                              <label>
                                {provider === "instagram"
                                  ? loginMode === "unified"
                                    ? t("Meta App-ID")
                                    : t("Instagram App-ID")
                                  : setup.clientIdLabel}
                                <input
                                  value={clientId}
                                  autoComplete="off"
                                  required
                                  maxLength={300}
                                  onChange={event => {
                                    setClientId(event.target.value);
                                    setAppEditing(true);
                                  }}
                                />
                              </label>
                              <label>
                                {provider === "instagram" && loginMode === "unified"
                                  ? t("Meta App-Secret")
                                  : t("App-Secret")}
                                <input
                                  type="password"
                                  value={clientSecret}
                                  autoComplete="new-password"
                                  required={secretRequired}
                                  maxLength={3000}
                                  placeholder={app?.secretSet ? t("Gespeichertes Secret beibehalten") : ""}
                                  onChange={event => setClientSecret(event.target.value)}
                                />
                                <small>
                                  {secretRequired && app?.secretSet
                                    ? t(
                                        "Für eine andere App-ID oder Anmeldeart bitte das passende Secret neu eingeben.",
                                      )
                                    : app?.secretSet
                                      ? t("Ein Secret ist verschlüsselt gespeichert. Leer lassen, um es beizubehalten.")
                                      : t(
                                          "Das Secret bleibt verschlüsselt auf dem Server und wird nicht wieder angezeigt.",
                                        )}
                                </small>
                              </label>
                              {provider === "linkedin" && (
                                <label className="connector-checkbox">
                                  <input
                                    type="checkbox"
                                    checked={organizationsEnabled}
                                    onChange={event => {
                                      setOrganizationsEnabled(event.target.checked);
                                      setAppEditing(true);
                                    }}
                                  />
                                  <span>
                                    {t("Auch Unternehmensseiten verbinden")}
                                    <small>
                                      {t(
                                        "Erfordert genehmigte Community-Management-Rechte und eine passende Seitenrolle.",
                                      )}
                                    </small>
                                  </span>
                                </label>
                              )}
                              <button
                                type="submit"
                                className="connector-primary"
                                disabled={
                                  locked ||
                                  invalidConfiguration ||
                                  !clientId.trim() ||
                                  (secretRequired && !clientSecret)
                                }
                              >
                                <Link2 size={15} />
                                {busy === "app" ? t("App speichern …") : t("App-Daten speichern")}
                              </button>
                            </fieldset>
                          </form>
                        </details>
                      </section>
                      <section className="connector-step">
                        <h3>{t("Beim Anbieter anmelden")}</h3>
                        <p>
                          {provider === "instagram" && effectiveLoginMode === "unified"
                            ? t(
                                "Bei Meta mit Facebook oder Instagram anmelden. Prüfen Sie, dass Ihr eigenes Business-Portfolio und Ihr Instagram-Profil ausgewählt sind.",
                              )
                            : t("Das Passwort geben Sie nur bei {0} ein.", { 0: spec.label })}
                          {" " + t("Danach kehren Sie hierher zurück und wählen Ihr Konto aus.")}
                        </p>
                        <button
                          type="button"
                          className="connector-primary"
                          disabled={locked || dirty || !app?.configured}
                          onClick={requestAuthorization}
                        >
                          <ArrowUpRight size={15} />
                          {busy === "authorize" ? t("Anmeldung öffnen …") : t("Bei {0} anmelden", { 0: spec.label })}
                        </button>
                        {dirty && (
                          <p className="connector-small">
                            {t("Offene Verbindungsdaten zuerst speichern oder verwerfen.")}
                          </p>
                        )}
                        {fallback && (
                          <p className="connector-fallback">
                            <a
                              href={fallback.url}
                              onClick={event => {
                                event.preventDefault();
                                onGuard(() => window.location.assign(fallback.url));
                              }}
                            >
                              {t("Anmeldung in diesem Tab fortsetzen") + " "}
                              <ArrowUpRight size={14} />
                            </a>
                            <small>{t("Verlässt den Planer. Ungespeicherte Eingaben werden vorher geprüft.")}</small>
                          </p>
                        )}
                        {flow?.status === "pending" && (
                          <div className="connector-wait">
                            <p>{t("Autorisierung beim Anbieter noch offen.")}</p>
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => {
                                setBusy("return");
                                void refresh(flow.id)
                                  .catch(report)
                                  .finally(() => setBusy(""));
                              }}
                            >
                              <RefreshCw size={14} />
                              {t("Rückkehr prüfen")}
                            </button>
                          </div>
                        )}
                        {flow && ["failed", "expired"].includes(flow.status) && (
                          <p className="connector-message" role="status">
                            {flow.message || t("Die Anmeldung ist abgelaufen. Bitte erneut autorisieren.")}
                          </p>
                        )}
                      </section>
                      {provider === "instagram" && effectiveLoginMode === "unified" && (
                        <section className="connector-step">
                          <details>
                            <summary>
                              {portfolioSetup.title}
                              {" " + t("Systemnutzer verwenden")}
                            </summary>
                            <p>{portfolioSetup.intro}</p>
                            <ol>
                              {portfolioSetup.steps.map(step => (
                                <li key={step}>{step}</li>
                              ))}
                            </ol>
                            <div className="connector-app-links">
                              <a
                                href="https://business.facebook.com/latest/settings/system_users"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {t("Systemnutzer bei Meta öffnen") + " "}
                                <ArrowUpRight size={14} />
                              </a>
                              <a
                                href="https://developers.facebook.com/docs/business-management-apis/system-users/install-apps-and-generate-tokens"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {t("Offizielle Anleitung") + " "}
                                <ArrowUpRight size={14} />
                              </a>
                            </div>
                            <form
                              onSubmit={event => {
                                event.preventDefault();
                                void connectPortfolio();
                              }}
                            >
                              <fieldset disabled={locked}>
                                <label>
                                  {t("Instagram-Konto-ID")}
                                  <input
                                    value={portfolioAccountId}
                                    onChange={event => setPortfolioAccountId(event.target.value)}
                                    required
                                    inputMode="numeric"
                                    pattern="[0-9]{5,40}"
                                    maxLength={40}
                                    autoComplete="off"
                                  />
                                  <small>
                                    {t(
                                      "Die numerische Konto-ID Ihres Professional-Profils aus Meta kopieren. Keine App-ID oder Systemnutzer-ID verwenden. Wir prüfen Profilname und Veröffentlichungszugriff direkt bei Meta.",
                                    )}
                                  </small>
                                </label>
                                <label>
                                  {t("Eigenes Meta-Systemnutzer-Token")}
                                  <input
                                    type="password"
                                    value={portfolioToken}
                                    onChange={event => setPortfolioToken(event.target.value)}
                                    required
                                    minLength={20}
                                    maxLength={8000}
                                    autoComplete="new-password"
                                    spellCheck={false}
                                  />
                                  <small>{portfolioSetup.note}</small>
                                </label>
                                <button
                                  type="submit"
                                  className="connector-primary"
                                  disabled={
                                    locked ||
                                    !app?.configured ||
                                    !/^\d{5,40}$/.test(portfolioAccountId) ||
                                    !portfolioToken.trim() ||
                                    appEditing ||
                                    Boolean(clientSecret || identifier || password || label || choice)
                                  }
                                >
                                  <Link2 size={15} />
                                  {busy === "portfolio"
                                    ? t("Zugang prüfen …")
                                    : t("Systemnutzer prüfen und Profil auswählen")}
                                </button>
                              </fieldset>
                            </form>
                          </details>
                        </section>
                      )}
                      {flow?.status === "ready" && (
                        <section className="connector-step">
                          <h3>{t("Das gewünschte Konto auswählen")}</h3>
                          <p>{t("Nur dieses vom Anbieter bestätigte Ziel wird verbunden.")}</p>
                          <label>
                            {t("Profil, Seite, Pinnwand oder Kanal")}
                            <select value={choice} disabled={locked} onChange={event => setChoice(event.target.value)}>
                              <option value="">{t("Ziel auswählen …")}</option>
                              {flow.choices.map(value => (
                                <option key={value.choiceId} value={value.choiceId}>
                                  {value.target.label} · {targetLabel[value.target.kind]}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            className="connector-primary"
                            disabled={locked || !choice}
                            onClick={() => void choose()}
                          >
                            <Check size={15} />
                            {busy === "choose" ? t("Ziel prüfen …") : t("Ausgewähltes Konto verbinden")}
                          </button>
                        </section>
                      )}
                    </>
                  ) : (
                    <section className="connector-step">
                      <h3>{t("Bluesky mit App-Passwort verbinden")}</h3>
                      <p>
                        {t(
                          "Erstellen Sie in Bluesky unter Einstellungen → Datenschutz und Sicherheit ein eigenes App-Passwort für diesen Planer. Verwenden Sie Ihr Konto bei bsky.social.",
                        )}
                      </p>
                      <a href={setup.url} target="_blank" rel="noopener noreferrer">
                        {t("Bluesky-App-Passwort erstellen") + " "}
                        <ArrowUpRight size={14} />
                      </a>
                      <form
                        onSubmit={event => {
                          event.preventDefault();
                          void connectBluesky();
                        }}
                      >
                        <fieldset disabled={locked}>
                          <label>
                            {t("Bluesky-Handle")}
                            <input
                              value={identifier}
                              autoComplete="off"
                              required
                              maxLength={250}
                              placeholder="ihrname.bsky.social"
                              onChange={event => setIdentifier(event.target.value)}
                            />
                          </label>
                          <label>
                            {t("Eigenes App-Passwort")}
                            <input
                              type="password"
                              value={password}
                              autoComplete="new-password"
                              required
                              pattern="[a-zA-Z0-9]{4}(-[a-zA-Z0-9]{4}){3}"
                              placeholder="xxxx-xxxx-xxxx-xxxx"
                              onChange={event => setPassword(event.target.value)}
                            />
                            <small>
                              {t("Das App-Passwort wird nach dem Verbindungsversuch aus dem Formular entfernt.")}
                            </small>
                          </label>
                          <label>
                            {t("Bezeichnung im Planer")}
                            <input
                              value={label}
                              required
                              maxLength={100}
                              onChange={event => setLabel(event.target.value)}
                            />
                          </label>
                          <button
                            className="connector-primary"
                            type="submit"
                            disabled={locked || !identifier.trim() || !password || !label.trim()}
                          >
                            <Link2 size={15} />
                            {busy === "bluesky" ? t("Konto prüfen …") : t("Bluesky verbinden und prüfen")}
                          </button>
                        </fieldset>
                      </form>
                    </section>
                  )}
                </div>
                <aside className="connector-accounts">
                  <h3>{t("Ihre verbundenen Konten")}</h3>
                  <p className="connector-small">{t("Ein geprüftes Konto gibt noch keinen Beitrag frei.")}</p>
                  {accounts.length ? (
                    accounts.map(account => (
                      <article key={account.id}>
                        <div className="connector-account-heading">
                          <strong>{account.label}</strong>
                          <span
                            className={
                              account.status === "connected" ? "connector-state connector-state--ok" : "connector-state"
                            }
                          >
                            {account.status === "connected"
                              ? t("Verbunden")
                              : account.status === "expired"
                                ? t("Abgelaufen")
                                : t("Getrennt")}
                          </span>
                        </div>
                        <p>
                          {account.username ? "@" + account.username : account.accountId} ·{" "}
                          {targetLabel[account.targetKind]}
                        </p>
                        <small>
                          {account.nonExpiring
                            ? t("Kein festes Ablaufdatum")
                            : account.expiresAt
                              ? t("Gültig bis") +
                                " " +
                                new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(
                                  new Date(account.expiresAt),
                                )
                              : t("Gültigkeit beim Anbieter prüfen")}
                        </small>
                        {account.checkedAt && (
                          <small>
                            {t("Geprüft am") + " "}
                            {new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(
                              new Date(account.checkedAt),
                            )}
                          </small>
                        )}
                        {account.lastError && <p role="status">{account.lastError}</p>}
                        <div className="connector-account-actions">
                          <button
                            type="button"
                            disabled={locked || dirty || account.status === "disconnected"}
                            onClick={() => void accountAction("check", account)}
                          >
                            <RefreshCw size={14} />
                            {t("Verbindung prüfen")}
                          </button>
                          <button
                            type="button"
                            disabled={locked || dirty || account.status === "disconnected"}
                            onClick={() => void accountAction("disconnect", account)}
                          >
                            <Unplug size={14} />
                            {t("Trennen")}
                          </button>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="connector-empty">
                      <Link2 size={23} />
                      <p>
                        {t("Für") + " "}
                        {spec.label}
                        {" " + t("ist hier noch kein Ziel verbunden.")}
                      </p>
                      <small>{t("Manuell planen und exportieren funktioniert bereits.")}</small>
                    </div>
                  )}
                  <p className="connector-small connector-account-note">
                    {t(
                      "App gespeichert, Anmeldung offen und Konto verbunden sind unterschiedliche Zustände. Erst Identität und Zielprüfung bestätigen die Verbindung.",
                    )}
                  </p>
                </aside>
              </div>
            )
          )}
        </>
      )}
    </section>
  );
}
