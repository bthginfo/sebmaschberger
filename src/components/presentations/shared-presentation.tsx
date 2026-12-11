"use client";

import { Download, KeyRound, Maximize2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Person, PresentationView } from "@/lib/presentations/model";
import { useStudioBridge, type SaveAnswer, type StudioApi } from "./studio-bridge";
import styles from "./shared.module.css";

// Pages for people with a share link: no CMS, no account. The language follows the browser.
function useLocale() {
  const [de, setDe] = useState(true);
  useEffect(() => setDe(navigator.language.toLowerCase().startsWith("de")), []);
  return (german: string, english: string) => (de ? german : english);
}

async function call<T>(url: string, init?: RequestInit & { keepalive?: boolean }): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string };
  // A 409 is an answer only when it names its reason (merge conflict, old base, missing files); otherwise an error.
  if (!response.ok && !(response.status === 409 && body.reason)) throw new Error(body.error || String(response.status));
  return body as unknown as T;
}

/** Exchanges the secret of the link's address fragment for a cookie of this presentation, then opens it. */
export function PresentationAccess() {
  const t = useLocale();
  const token = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Runs once: the address fragment is read and removed (a second run, as in development, must not clear it).
    if (token.current !== null) return;
    token.current = window.location.hash.slice(1);
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
    setReady(true);
  }, []);
  async function open() {
    if (!token.current || busy) return;
    setBusy(true);
    setError("");
    try {
      const { path } = await call<{ path: string }>("/api/presentations/shared/access", {
        method: "POST",
        body: JSON.stringify({ token: token.current }),
      });
      if (!/^\/praesentation\/[a-f0-9-]{36}$/.test(path)) throw new Error("invalid");
      window.location.replace(path);
    } catch (problem) {
      setError(
        problem instanceof Error && problem.message !== "invalid"
          ? problem.message
          : t("Der Link ist ungültig.", "The link is not valid."),
      );
      setBusy(false);
    }
  }
  return (
    <main className={styles.page} style={{ display: "grid", gridTemplateRows: "1fr" }}>
      <div className={styles.card}>
        <KeyRound size={28} aria-hidden="true" />
        <h1>{t("Geteilte Präsentation", "Shared presentation")}</h1>
        <p>
          {ready && !token.current
            ? t("Bitte öffnen Sie den vollständigen Link erneut.", "Please open the complete link again.")
            : t(
                "Die Präsentation öffnet sich im Präsentations-Studio. Der Link gilt nur für eine begrenzte Zeit.",
                "The presentation opens in the Presentation Studio. The link is valid for a limited time only.",
              )}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {ready && token.current && (
          <button type="button" className={styles.button} disabled={busy} onClick={() => void open()}>
            {busy ? t("Wird geöffnet …", "Opening …") : t("Präsentation öffnen", "Open presentation")}
          </button>
        )}
      </div>
    </main>
  );
}

export function SharedPresentation({
  presentation,
  me,
  brand,
}: {
  presentation: PresentationView;
  me: Person;
  brand: string;
}) {
  const t = useLocale();
  const readonly = presentation.role === "view";
  const tab = useRef(
    (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`).toLowerCase(),
  );
  const base = "/api/presentations/shared";
  const api: StudioApi = useMemo(
    () => ({
      save: body => call<SaveAnswer>(`${base}/item`, { method: "PUT", body: JSON.stringify(body) }),
      uploadAsset: async (name, data) => {
        await call(`${base}/asset`, { method: "POST", body: JSON.stringify({ id: presentation.id, name, data }) });
      },
      assets: names =>
        call<{ assets: Record<string, string>; later?: string[] }>(
          `${base}/assets?id=${presentation.id}&names=${encodeURIComponent(names.join(","))}`,
        ),
      item: async () =>
        (await call<{ presentation: PresentationView }>(`${base}/item?id=${presentation.id}`)).presentation,
      presence: (body, keepalive) =>
        call(`${base}/presence`, {
          method: "POST",
          keepalive,
          body: JSON.stringify({ id: presentation.id, tab: tab.current, ...body }),
        }),
    }),
    [presentation.id],
  );
  const bridge = useStudioBridge({ presentation, api, readonly });
  const [busy, setBusy] = useState(false);
  async function exportPdf() {
    setBusy(true);
    try {
      await bridge.print();
    } finally {
      setBusy(false);
    }
  }
  async function present() {
    try {
      await bridge.setEdit(false);
    } catch {
      /* not ready */
    }
    try {
      await bridge.frame.current?.requestFullscreen?.();
    } catch {
      /* window only */
    }
    bridge.frame.current?.focus();
  }
  const state = readonly
    ? t("Ansehen und präsentieren", "View and present")
    : bridge.state === "saving"
      ? t("Wird gespeichert …", "Saving …")
      : bridge.state === "pending"
        ? t("Ungespeicherte Änderungen", "Unsaved changes")
        : bridge.state === "conflict"
          ? t("Gleichzeitig geändert – bitte neu laden", "Changed at the same time – please reload")
          : bridge.state === "error"
            ? t("Speichern fehlgeschlagen", "Saving failed")
            : t("Gespeichert", "Saved");
  return (
    <main className={styles.page}>
      <header className={styles.bar}>
        <div className={styles.title}>
          <strong>{presentation.title}</strong>
          <span className={styles.status} role="status">
            {brand} · {me.name.replace(/ \(Link\)$/, "")} · {state}
          </span>
        </div>
        <div className={styles.people}>
          {bridge.presence.slice(0, 4).map(person => (
            <span
              key={person.person + person.at}
              className={styles.avatar}
              title={person.name}
              style={{
                ["--hue" as string]: [...person.person].reduce(
                  (hash, char) => (hash * 31 + char.charCodeAt(0)) % 360,
                  17,
                ),
              }}
            >
              {person.name
                .split(/\s+/)
                .slice(0, 2)
                .map(part => part[0]?.toUpperCase())
                .join("")}
            </span>
          ))}
        </div>
        <button type="button" className={styles.button} onClick={() => void present()} disabled={!bridge.ready}>
          <Maximize2 size={16} aria-hidden="true" />
          <span className={styles.label}>{t("Präsentieren", "Present")}</span>
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => void exportPdf()}
          disabled={!bridge.ready || !bridge.assetsLoaded || busy}
        >
          <Download size={16} aria-hidden="true" />
          <span className={styles.label}>PDF</span>
        </button>
      </header>
      {bridge.key && (
        <iframe
          ref={bridge.frame}
          className={styles.frame}
          title={presentation.title}
          src={`/api/presentations/studio/${presentation.id}?k=${bridge.key}${readonly ? "" : "&edit=1"}`}
          sandbox="allow-scripts allow-popups allow-modals allow-downloads"
          allow="fullscreen; clipboard-write"
          allowFullScreen
        />
      )}
    </main>
  );
}
