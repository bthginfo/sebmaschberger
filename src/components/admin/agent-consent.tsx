"use client";
import "@/lib/zod-csp";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { MCP_OAUTH_LIFETIMES, MCP_SCOPE_LABELS, type McpOAuthLifetime, type McpScope } from "@/lib/agents/model";
import { createConsentGuard, type ConsentGuard } from "@/lib/agents/consent-guard";
import type { AgentConsentView } from "@/lib/agents/oauth";
import { AdminLanguageSwitch, useAdminLanguage } from "./admin-language";
import { Button, Field, Input, Notice, Select, ShieldCheck, Toggle } from "./admin-ui";
import styles from "./agent-consent.module.css";

function Frame({
  siteName = "Website",
  accentStyle,
  children,
}: {
  siteName?: string;
  accentStyle?: Record<string, string>;
  children: React.ReactNode;
}) {
  const { t } = useAdminLanguage();
  return (
    <main
      className="cms-root cms-login cms-app--glass"
      data-scheme="auto"
      style={accentStyle as React.CSSProperties | undefined}
    >
      <span className="cms-login-brand">
        {siteName} <span>CMS</span>
        <span className="cms-brand-sub">{t("Verwaltung")}</span>
      </span>
      <AdminLanguageSwitch className="cms-login-language" />
      <section className={`cms-login-panel ${styles.panel}`}>
        <div className="cms-login-mark">
          <ShieldCheck size={27} strokeWidth={1.4} />
        </div>
        {children}
      </section>
    </main>
  );
}

/**
 * A message instead of the consent: a client or redirect address that cannot be trusted, or the hop that brings the
 * session cookie along. `back`: the error response of a self-registered or metadata-document client, offered as a plain
 * link with its host instead of an automatic redirect (anyone can register such a redirect address).
 */
export function AgentConsentNotice({
  siteName,
  accentStyle,
  message,
  detail,
  continueUrl,
  back,
}: {
  siteName?: string;
  accentStyle?: Record<string, string>;
  message?: string;
  detail?: string;
  continueUrl?: string;
  back?: { url: string; host: string };
}) {
  const { t } = useAdminLanguage();
  return (
    <Frame siteName={siteName} accentStyle={accentStyle}>
      <h1>{t("KI-Agent verbinden")}</h1>
      {message ? (
        <Notice tone="error">
          {t(message)}
          {detail && (
            <>
              <br />
              <small lang="en">{detail}</small>
            </>
          )}
        </Notice>
      ) : (
        <p>{t("Die Freigabe wird geöffnet …")}</p>
      )}
      {back && (
        <p className={styles.back}>
          {t(
            "Die Anfrage wird nicht automatisch zurückgeleitet. Wenn Sie diese Verbindung selbst gestartet haben, können Sie die Fehlermeldung an {0} übergeben:",
            { 0: back.host },
          )}{" "}
          <a className="cms-text-link" href={back.url} rel="noopener noreferrer">
            {t("Zurück zu {0}", { 0: back.host })}
          </a>
        </p>
      )}
      {continueUrl ? (
        <a className="cms-text-link" href={continueUrl}>
          {t("Weiter zur Freigabe")}
        </a>
      ) : (
        <a className="cms-text-link" href="/admin/agents">
          {t("Zu „KI & Agenten“")}
        </a>
      )}
    </Frame>
  );
}

/** Arms „Zugriff erlauben“ after a second of visible, focused use with a real interaction (src/lib/agents/consent-guard.ts). */
function useConsentGuard() {
  const [armed, setArmed] = useState(false);
  const guard = useRef<ConsentGuard | null>(null);
  useEffect(() => {
    const current = createConsentGuard({
      visible: document.visibilityState === "visible",
      focused: document.hasFocus(),
      schedule: (run, ms) => window.setTimeout(run, ms),
      cancel: handle => window.clearTimeout(handle as number),
      onChange: setArmed,
    });
    guard.current = current;
    // By position as well as by target: browsers hand a press on a disabled button to the document, not to the button.
    const onApprove = (event: Event) => {
      const button = document.querySelector<HTMLElement>("[data-consent-approve]");
      if (!button) return false;
      if (event.target instanceof Node && button.contains(event.target)) return true;
      if (!(event instanceof MouseEvent)) return false;
      const box = button.getBoundingClientRect();
      return (
        event.clientX >= box.left - 4 &&
        event.clientX <= box.right + 4 &&
        event.clientY >= box.top - 4 &&
        event.clientY <= box.bottom + 4
      );
    };
    const windowEvent = (type: "focus" | "blur") => (event: Event) => {
      if (event.target === window) current.handle({ type });
    };
    const listeners: [Window | Document, string, (event: Event) => void, boolean][] = [
      [window, "focus", windowEvent("focus"), false],
      [window, "blur", windowEvent("blur"), false],
      [
        document,
        "visibilitychange",
        () => current.handle({ type: document.visibilityState === "visible" ? "visible" : "hidden" }),
        false,
      ],
      [
        window,
        "pointermove",
        event => {
          const pointer = event as PointerEvent;
          current.handle({ type: "pointermove", x: pointer.clientX, y: pointer.clientY, trusted: pointer.isTrusted });
        },
        true,
      ],
      [
        window,
        "pointerdown",
        event => current.handle({ type: "pointerdown", trusted: event.isTrusted, onApprove: onApprove(event) }),
        true,
      ],
      [
        window,
        "keydown",
        event => current.handle({ type: "keydown", trusted: event.isTrusted, onApprove: onApprove(event) }),
        true,
      ],
    ];
    for (const [target, type, listener, capture] of listeners)
      target.addEventListener(type, listener, { capture, passive: true });
    return () => {
      for (const [target, type, listener, capture] of listeners)
        target.removeEventListener(type, listener, { capture });
      current.dispose();
      guard.current = null;
    };
  }, []);
  return { armed, isArmed: () => guard.current?.armed() ?? false };
}

/**
 * Consent of the CMS owner for an OAuth client (claude.ai and others). The verified host leads; the client's name is its
 * own claim. Only „Seiten lesen“ starts checked (requested rights are marked), the lifetime is at most 365 days, the
 * button arms after a second of real use, and self-registered or metadata-document clients need „Ich kenne diese Anwendung“.
 */
export function AgentConsent({ view, accentStyle }: { view: AgentConsentView; accentStyle?: Record<string, string> }) {
  const { t } = useAdminLanguage();
  const [scopes, setScopes] = useState(
    () => new Set(view.scopes.filter(entry => entry.checked).map(entry => entry.scope)),
  );
  const [lifetime, setLifetime] = useState<McpOAuthLifetime>(view.lifetime);
  const [label, setLabel] = useState(view.label);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<"approve" | "deny" | null>(null);
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const { armed, isArmed } = useConsentGuard();
  const { client, redirect } = view;
  const differentHosts = Boolean(client.metadataHost && !redirect.loopback && client.metadataHost !== redirect.host);
  const ready = view.canApprove && (!view.confirm || confirmed) && busy === null && !leaving && Boolean(label.trim());
  function toggle(scope: McpScope, on: boolean) {
    const next = new Set(scopes);
    if (on) {
      next.add(scope);
      if (scope === "presentations:write") next.add("presentations:read");
    } else {
      next.delete(scope);
      if (scope === "presentations:read") next.delete("presentations:write");
    }
    setScopes(next);
  }
  async function decide(decision: "approve" | "deny") {
    if (decision === "approve" && (!ready || !isArmed())) return;
    setBusy(decision);
    setError("");
    try {
      const response = await fetch("/api/admin/agents/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          params: view.params,
          proof: view.proof,
          decision,
          ...(decision === "approve"
            ? { scopes: [...scopes], lifetime, label, confirmed: view.confirm ? confirmed : undefined }
            : {}),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { redirect?: string; error?: string };
      if (response.status === 401) {
        window.location.assign(
          "/admin/login?next=" + encodeURIComponent(window.location.pathname + window.location.search),
        );
        return;
      }
      if (!response.ok || typeof result.redirect !== "string")
        throw new Error(result.error || "Die Freigabe konnte nicht gespeichert werden. Bitte erneut versuchen.");
      setLeaving(true);
      window.location.assign(result.redirect);
    } catch (problem) {
      setError(
        problem instanceof TypeError
          ? "Die Verbindung konnte nicht hergestellt werden. Bitte prüfen Sie Ihr Netz und versuchen Sie es erneut."
          : (problem as Error).message,
      );
      setBusy(null);
    }
  }
  const origin =
    client.kind === "manual"
      ? t("Im CMS angelegte OAuth-App")
      : client.metadataHost
        ? t("Name laut {0}, Angaben von dort geladen", { 0: client.metadataHost })
        : t("Selbst registriert, Name und Angaben nicht bestätigt");
  return (
    <Frame siteName={view.siteName} accentStyle={accentStyle}>
      <h1>{t("KI-Agent verbinden")}</h1>
      <p className={styles.lead}>
        <strong className={styles.host}>{client.host}</strong>{" "}
        {t("möchte mit den unten gewählten Rechten auf das CMS von {site} zugreifen.", { site: view.siteName })}
      </p>
      <dl className={styles.facts}>
        <div>
          <dt>{t("Weiterleitung an")}</dt>
          <dd>
            <strong>{redirect.host}</strong>
            <code className={styles.uri}>{redirect.uri}</code>
          </dd>
        </div>
        <div>
          <dt>{t("Anwendung")}</dt>
          <dd>
            <span>
              {client.name}
              {client.kind === "dynamic" && <span className={styles.unconfirmed}> · {t("nicht bestätigt")}</span>}
            </span>
            <small>{origin}</small>
          </dd>
        </div>
      </dl>
      {client.claim && (
        <Notice tone="error">
          {t(
            "Der Name nennt {vendor}, die Adresse {host} gehört aber nicht zu {vendor} ({hosts}). Erlauben Sie den Zugriff nur, wenn Sie diese Anwendung sicher kennen.",
            { vendor: client.claim.vendor, host: client.host, hosts: client.claim.hosts.join(", ") },
          )}
        </Notice>
      )}
      {redirect.loopback && (
        <Notice tone="error">
          {t(
            "Die Freigabe geht an ein Programm auf diesem Gerät ({0}). Erlauben Sie sie nur, wenn Sie die Verbindung gerade selbst gestartet haben.",
            { 0: redirect.host },
          )}
        </Notice>
      )}
      {differentHosts && (
        <Notice tone="error">
          {t(
            "Kennung ({0}) und Weiterleitung ({1}) gehören zu verschiedenen Adressen. Erlauben Sie die Freigabe nur, wenn Sie beiden vertrauen.",
            { 0: client.metadataHost!, 1: redirect.host },
          )}
        </Notice>
      )}
      <form
        className={styles.form}
        onSubmit={event => {
          event.preventDefault();
          void decide("approve");
        }}
      >
        <fieldset className={styles.scopes}>
          <legend>{t("Erlaubte Rechte")}</legend>
          {view.scopes.map(entry => (
            <Toggle
              key={entry.scope}
              label={t(MCP_SCOPE_LABELS[entry.scope])}
              hint={entry.requested && !entry.locked ? t("Vom Client angefragt") : undefined}
              checked={scopes.has(entry.scope)}
              disabled={entry.locked || !view.canApprove || busy !== null}
              onChange={on => toggle(entry.scope, on)}
            />
          ))}
        </fieldset>
        <Field label={t("Name unter „KI & Agenten“")}>
          <Input
            value={label}
            maxLength={80}
            required
            disabled={!view.canApprove}
            onChange={event => setLabel(event.target.value)}
          />
        </Field>
        <Field label={t("Gültigkeit")}>
          <Select
            value={lifetime}
            disabled={!view.canApprove}
            onChange={event => setLifetime(event.target.value as McpOAuthLifetime)}
          >
            {MCP_OAUTH_LIFETIMES.map(value => (
              <option key={value} value={value}>{`${value} ${value === "1" ? t("Tag") : t("Tage")}`}</option>
            ))}
          </Select>
        </Field>
        <p className={styles.note}>
          {t(
            "Die Verbindung erscheint unter „KI & Agenten“ und lässt sich dort jederzeit widerrufen. Der Agent arbeitet in Entwürfen; veröffentlicht wird weiterhin im CMS.",
          )}
        </p>
        {view.confirm && view.canApprove && (
          <label className={styles.confirm}>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy !== null || leaving}
              onChange={event => setConfirmed(event.target.checked)}
            />
            <span>
              {t("Ich kenne diese Anwendung ({0}) und habe die Verbindung gerade selbst gestartet.", {
                0: client.host,
              })}
            </span>
          </label>
        )}
        {!view.canApprove && (
          <Notice tone="error">
            {t("Nur der Inhaber kann Agenten verbinden. Melden Sie sich mit dem Inhaber-Zugang an oder lehnen Sie ab.")}
          </Notice>
        )}
        {error && <Notice tone="error">{t(error)}</Notice>}
        {leaving && <Notice tone="success">{t("Weiter zu {0} …", { 0: redirect.host })}</Notice>}
        {/* Hidden, not removed, once armed: the panel is centred, so removing it would move the control under a pressed pointer. */}
        {view.canApprove && !leaving && (
          <p
            className={`${styles.note} ${styles.arming}`}
            id="agent-consent-arming"
            data-armed={armed}
            aria-hidden={armed}
          >
            {t(
              "Schutz vor untergeschobenen Klicks: „Zugriff erlauben“ wird aktiv, sobald Sie diese Seite kurz benutzt haben (Maus bewegen, tippen oder eine Taste drücken).",
            )}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            data-consent-approve=""
            type="submit"
            variant="primary"
            busy={busy === "approve"}
            disabled={!ready || !armed}
            aria-describedby={!armed ? "agent-consent-arming" : undefined}
          >
            {t("Zugriff erlauben")}
          </Button>
          <Button
            type="button"
            busy={busy === "deny"}
            disabled={busy !== null || leaving}
            onClick={() => void decide("deny")}
          >
            {t("Ablehnen")}
          </Button>
        </div>
      </form>
    </Frame>
  );
}
