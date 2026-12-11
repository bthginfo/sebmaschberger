import {
  MCP_LIFETIMES,
  MCP_SCOPES,
  MCP_SCOPE_LABELS,
  mcpConnectionExample,
  type McpKeyView,
  type McpScope,
  type McpWorkspace,
} from "../agents/model";
import type { OAuthAppSummary, OAuthEndpoints } from "../agents/oauth";
import { button, detail, dialog, download, field, input, node, request, status } from "./panel";
import type { WorkspaceCopy, WorkspacePanel } from "./panel";

/**
 * „KI & Agenten“ (/admin/agents): providers first. One switch allows AI connections at all; a tile per provider opens
 * its step-by-step guide; connected AIs are listed in plain language. Keys, server details and snippets live under
 * „Für Entwickler“. Deep links: /admin/agents#claude, #chatgpt, #gemini, #copilot, #entwickler (AGENT_PROVIDERS).
 * No polling: the page reloads its data when it becomes visible again (after a consent in another tab).
 */
export type AgentProviderId = "claude" | "chatgpt" | "gemini" | "copilot" | "entwickler";
export const AGENT_PROVIDERS: { id: AgentProviderId; name: string; note: string }[] = [
  { id: "claude", name: "Claude", note: "claude.ai, Desktop- und Smartphone-App" },
  { id: "chatgpt", name: "ChatGPT", note: "ChatGPT im Browser" },
  { id: "gemini", name: "Gemini", note: "Gemini Enterprise" },
  { id: "copilot", name: "Microsoft Copilot", note: "Copilot Studio" },
  { id: "entwickler", name: "Andere / Entwickler", note: "Claude Code, API, eigene Agenten" },
];
type Apps = { apps: OAuthAppSummary[]; endpoints: OAuthEndpoints; scopes: McpScope[] };

export function mountAgentsPanel(root: HTMLElement, initialCopy: WorkspaceCopy): WorkspacePanel {
  let copy = initialCopy;
  const t: WorkspaceCopy["t"] = (message, values) => copy.t(message, values);
  const locale = () => (copy.language === "en" ? "en-GB" : "de-DE");
  const day = (value: string) =>
    new Date(value).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
  root.classList.add("cm-workspace", "cm-ai");
  let disposed = false,
    busy = false,
    data: McpWorkspace | null = null,
    apps: Apps | null = null,
    secret = "",
    appSecret = "",
    loadedAt = 0;
  const fromHash = (): AgentProviderId | null => {
    const id = decodeURIComponent(location.hash.slice(1));
    return AGENT_PROVIDERS.some(entry => entry.id === id) ? (id as AgentProviderId) : null;
  };
  let provider = fromHash();

  async function load() {
    try {
      const [result, oauthApps] = await Promise.all([
        request<{ result: McpWorkspace }>("/api/admin/agents"),
        request<{ result: Apps }>("/api/admin/agents/apps").catch(() => null),
      ]);
      if (disposed) return;
      data = result.result;
      apps = oauthApps?.result ?? null;
      loadedAt = Date.now();
      render();
      if (!jumped) {
        jumped = true;
        jumpToHash();
      }
    } catch (e) {
      if (!disposed) status(root, t((e as Error).message), true);
    }
  }
  function lock(on: boolean) {
    busy = on;
    if (on) root.setAttribute("aria-busy", "true");
    else root.removeAttribute("aria-busy");
    root.querySelectorAll<HTMLButtonElement>("button").forEach(b => {
      if (on) b.dataset.wasDisabled = String(b.disabled);
      b.disabled = on || b.dataset.wasDisabled === "true";
    });
  }
  async function mutate(payload: Record<string, unknown>, noticeTarget: HTMLElement = root) {
    if (busy || !data) return null;
    lock(true);
    try {
      return await request<{ result: { key: string | null; replayed: boolean } }>("/api/admin/agents", {
        method: "POST",
        body: JSON.stringify({ ...payload, baseRevision: data.revision }),
      });
    } catch (e) {
      status(noticeTarget, t((e as Error).message), true);
      return null;
    } finally {
      lock(false);
    }
  }
  async function appsAction(payload: Record<string, unknown>, noticeTarget: HTMLElement = root) {
    if (busy) return null;
    lock(true);
    try {
      return await request<{ result: { app: OAuthAppSummary; clientSecret?: string | null; replayed?: boolean } }>(
        "/api/admin/agents/apps",
        { method: "POST", body: JSON.stringify(payload) },
      );
    } catch (e) {
      status(noticeTarget, t((e as Error).message), true);
      return null;
    } finally {
      lock(false);
    }
  }
  async function setEnabled(enabled: boolean) {
    const result = await mutate({ action: "settings", enabled });
    if (!result) return;
    await load();
    status(
      root,
      enabled
        ? t("KI-Verbindungen sind erlaubt. Wählen Sie jetzt Ihre KI.")
        : t("KI-Verbindungen sind ausgeschaltet. Alle Verbindungen sind pausiert."),
    );
  }
  const onVisible = () => {
    if (document.visibilityState === "visible" && !busy && data && Date.now() - loadedAt > 5000) void load();
  };
  // A deep link (/admin/agents#claude, #verbunden …) scrolls to its part: once the data is there, and on later hash changes.
  let jumped = false;
  function jumpToHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!/^[a-z-]{1,40}$/.test(id)) return;
    const target =
      provider && provider !== "entwickler" ? root.querySelector("#cm-ai-guide") : root.querySelector("#" + id);
    target?.scrollIntoView({ block: "start" });
  }
  const onHash = () => {
    const next = fromHash();
    if (next && next !== provider) {
      provider = next;
      render();
    }
    jumpToHash();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("hashchange", onHash);

  // ---- small building blocks ----
  const endpoint = () => data?.endpoint ?? "";
  function copyButton(value: string, fallback?: HTMLInputElement) {
    const b = button(
      t("Kopieren"),
      () =>
        void navigator.clipboard.writeText(value).then(
          () => {
            b.textContent = t("Kopiert");
            setTimeout(() => {
              b.textContent = t("Kopieren");
            }, 1600);
          },
          () => fallback?.select(),
        ),
    );
    return b;
  }
  function copyRow(label: string, value: string) {
    const el = node("div", "", "cm-field"),
      wrap = node("div", "", "cm-ai-copy"),
      box = input(value);
    box.readOnly = true;
    box.setAttribute("aria-label", label);
    wrap.append(box, copyButton(value, box));
    el.append(node("span", label), wrap);
    return el;
  }
  function snippet(label: string, code: string) {
    const box = node("div", "", "cm-ai-snippet"),
      head = node("div", "", "cm-row"),
      pre = node("pre");
    pre.append(node("code", code));
    head.append(node("strong", label), copyButton(code));
    box.append(head, pre);
    return box;
  }
  function steps(items: Array<string | [string, HTMLElement]>) {
    const ol = node("ol", "", "cm-steps cm-ai-steps");
    for (const item of items) {
      const li = node("li");
      if (typeof item === "string") li.append(node("p", t(item)));
      else li.append(node("p", t(item[0])), item[1]);
      ol.append(li);
    }
    return ol;
  }
  function way(key: McpKeyView) {
    if (!key.oauth) return t("API-Schlüssel");
    const host = key.oauth.host;
    if (key.oauth.kind === "manual") return t("OAuth-App „{0}“", { 0: key.oauth.client });
    if (/(^|\.)claude\.(ai|com)$/.test(host)) return t("Claude-Connector (claude.ai)");
    if (/(^|\.)(chatgpt|openai)\.com$/.test(host)) return t("ChatGPT (chatgpt.com)");
    if (/(^|\.)(googleusercontent|google)\.com$/.test(host)) return t("Gemini (Google)");
    if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return t("Programm auf diesem Gerät");
    return t("OAuth über {0}", { 0: host });
  }

  // ---- dialogs ----
  function showKey(value: string) {
    secret = value;
    const d = dialog(root, t("Schlüssel einmalig sichern"), t("Schließen")),
      key = input(value, "password");
    key.readOnly = true;
    key.autocomplete = "off";
    key.spellcheck = false;
    const actions = node("div", "", "cm-actions");
    actions.append(
      button(t("Anzeigen"), () => {
        key.type = key.type === "password" ? "text" : "password";
      }),
      button(
        t("Schlüssel kopieren"),
        () =>
          void navigator.clipboard.writeText(secret).then(
            () => status(d.body, t("Schlüssel kopiert.")),
            () => status(d.body, t("Bitte den Schlüssel markieren und manuell kopieren."), true),
          ),
        true,
      ),
    );
    d.body.append(
      node(
        "p",
        t(
          "Dieser Schlüssel wird nur jetzt vollständig angezeigt. Speichern Sie ihn im geschützten Schlüsselbereich Ihres Agenten.",
        ),
      ),
      field(t("API-Schlüssel"), key),
      actions,
      node(
        "p",
        t(
          "Er gehört nicht in öffentliche Chats, Screenshots oder ein Git-Repository. Bei Verlust einen neuen Schlüssel anlegen.",
        ),
        "cm-muted",
      ),
    );
    d.el.addEventListener("close", () => {
      secret = "";
      key.value = "";
    });
  }
  function createKey() {
    if (!data?.enabled) return;
    const d = dialog(root, t("API-Schlüssel erstellen"), t("Schließen")),
      form = node("form"),
      label = input("Mein Agent"),
      ttl = node("select");
    for (const v of MCP_LIFETIMES) {
      const o = node(
        "option",
        v === "endless" ? t("Endless – ohne Ablauf") : `${v} ${v === "1" ? t("Tag") : t("Tage")}`,
      );
      o.value = v;
      ttl.append(o);
    }
    ttl.value = "30";
    label.required = true;
    label.maxLength = 80;
    const scopes = node("fieldset", "", "cm-checks");
    scopes.append(node("legend", t("Erlaubte Rechte")));
    for (const scope of MCP_SCOPES) {
      if (scope === "social:draft" && !data.capabilities.some(c => c.includes("Social-Entwürfe"))) continue;
      if (scope.startsWith("presentations:") && !data.capabilities.some(c => c.includes("Präsentationen"))) continue;
      const box = input("", "checkbox");
      box.value = scope;
      box.checked = scope === "cms:read" || scope === "cms:draft";
      box.disabled = scope === "cms:read";
      box.addEventListener("change", () => {
        const read = scopes.querySelector<HTMLInputElement>('input[value="presentations:read"]'),
          write = scopes.querySelector<HTMLInputElement>('input[value="presentations:write"]');
        if (scope === "presentations:write" && box.checked && read) read.checked = true;
        if (scope === "presentations:read" && !box.checked && write) write.checked = false;
      });
      scopes.append(field(t(MCP_SCOPE_LABELS[scope]), box));
    }
    const submit = node("button", t("Schlüssel erstellen"), "cm-button cm-primary");
    submit.type = "submit";
    form.append(
      field("Name", label),
      field(t("Gültigkeit"), ttl),
      scopes,
      node(
        "p",
        t(
          "Mit „Endless“ bleibt der Schlüssel bis zum Widerruf gültig. Für gelegentliche Hilfe reichen meist 7 oder 30 Tage.",
        ),
        "cm-muted",
      ),
      submit,
    );
    d.body.append(form);
    const operationId = crypto.randomUUID();
    form.addEventListener("submit", event => {
      event.preventDefault();
      void (async () => {
        submit.disabled = true;
        const result = await mutate(
          {
            action: "create",
            operationId,
            label: label.value,
            lifetime: ttl.value,
            scopes: [
              "cms:read",
              ...Array.from(scopes.querySelectorAll<HTMLInputElement>("input:checked:not(:disabled)")).map(
                b => b.value,
              ),
            ],
          },
          d.body,
        );
        submit.disabled = false;
        if (result) {
          d.el.close();
          await load();
          if (result.result.key) showKey(result.result.key);
          else
            status(
              root,
              t(
                "Der Vorgang wurde bereits ausgeführt. Der Schlüssel wird aus Sicherheitsgründen nicht erneut angezeigt.",
              ),
            );
        }
      })();
    });
  }
  function showApp(app: OAuthAppSummary, clientSecret: string) {
    appSecret = clientSecret;
    const d = dialog(root, t("OAuth-App einmalig sichern"), t("Schließen")),
      value = input(clientSecret, "password");
    value.readOnly = true;
    value.autocomplete = "off";
    value.spellcheck = false;
    const actions = node("div", "", "cm-actions");
    actions.append(
      button(t("Anzeigen"), () => {
        value.type = value.type === "password" ? "text" : "password";
      }),
      button(
        t("Client-Secret kopieren"),
        () =>
          void navigator.clipboard.writeText(appSecret).then(
            () => status(d.body, t("Client-Secret kopiert.")),
            () => status(d.body, t("Bitte den Schlüssel markieren und manuell kopieren."), true),
          ),
        true,
      ),
    );
    d.body.append(
      node(
        "p",
        t(
          "Tragen Sie Client-ID und Client-Secret in der Oberfläche des Anbieters ein. Das Secret wird nur jetzt vollständig angezeigt.",
        ),
      ),
      copyRow(t("Client-ID"), app.clientId),
      field(t("Client-Secret"), value),
      actions,
      node(
        "p",
        t("Am Token-Endpunkt gilt client_secret_post oder client_secret_basic; PKCE mit S256 ist immer erforderlich."),
        "cm-muted",
      ),
    );
    d.el.addEventListener("close", () => {
      appSecret = "";
      value.value = "";
    });
  }
  function appForm(
    title: string,
    submitLabel: string,
    app: OAuthAppSummary | null,
    defaultName: string,
    run: (name: string, uris: string[], target: HTMLElement) => Promise<boolean>,
  ) {
    const d = dialog(root, title, t("Schließen")),
      form = node("form"),
      name = input(app?.name ?? defaultName),
      uris = node("textarea"),
      submit = node("button", submitLabel, "cm-button cm-primary");
    name.required = true;
    name.maxLength = 80;
    name.disabled = Boolean(app);
    uris.rows = 3;
    uris.placeholder = "https://…";
    uris.value = app?.redirectUris.join("\n") ?? "";
    submit.type = "submit";
    form.append(
      field("Name", name),
      field(t("Rückleitungsadressen (eine pro Zeile)"), uris),
      node(
        "p",
        t(
          "Die Rückleitungsadresse (Redirect- oder Callback-URL) nennt die Oberfläche des Anbieters; sie muss exakt übereinstimmen. Zeigt der Anbieter sie erst später an, lassen Sie das Feld leer und ergänzen es danach.",
        ),
        "cm-muted",
      ),
      submit,
    );
    d.body.append(form);
    form.addEventListener("submit", event => {
      event.preventDefault();
      void (async () => {
        submit.disabled = true;
        const done = await run(name.value, uris.value.split(/\s+/).filter(Boolean), d.body);
        submit.disabled = false;
        if (done) d.el.close();
      })();
    });
  }
  function createApp(defaultName: string) {
    if (!data?.enabled) return;
    const operationId = crypto.randomUUID();
    appForm(t("OAuth-App anlegen"), t("App anlegen"), null, defaultName, async (name, redirectUris, target) => {
      const result = await appsAction({ action: "create", operationId, name, redirectUris }, target);
      if (!result) return false;
      await load();
      if (result.result.clientSecret) showApp(result.result.app, result.result.clientSecret);
      else
        status(
          root,
          t("Der Vorgang wurde bereits ausgeführt. Das Secret wird aus Sicherheitsgründen nicht erneut angezeigt."),
        );
      return true;
    });
  }
  function editApp(app: OAuthAppSummary) {
    appForm(
      t("Rückleitungsadressen bearbeiten"),
      t("Speichern"),
      app,
      app.name,
      async (_name, redirectUris, target) => {
        const result = await appsAction({ action: "update", clientId: app.clientId, redirectUris }, target);
        if (!result) return false;
        await load();
        status(root, t("Rückleitungsadressen gespeichert."));
        return true;
      },
    );
  }

  // ---- sections ----
  function switchBox() {
    const box = node("div", "", "cm-ai-switch"),
      text = node("div"),
      label = node("span", t("KI-Verbindungen erlauben"), "cm-ai-switch-label"),
      toggle = node("button", "", "cm-ai-toggle");
    label.id = "cm-ai-switch-label";
    toggle.type = "button";
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-checked", String(data!.enabled));
    toggle.setAttribute("aria-labelledby", label.id);
    toggle.addEventListener("click", () => void setEnabled(!data!.enabled));
    text.append(
      label,
      node(
        "small",
        data!.enabled
          ? t(
              "An: Verbundene KIs arbeiten mit den freigegebenen Rechten. Ausschalten pausiert alle Verbindungen sofort.",
            )
          : t(
              "Aus: Keine KI kann auf Ihre Website zugreifen. Schalten Sie den Zugang ein, bevor Sie eine KI verbinden.",
            ),
      ),
    );
    box.append(text, toggle);
    return box;
  }
  function gate() {
    const box = node("div", "", "cm-ai-gate");
    box.append(
      node("p", t("Erlauben Sie zuerst KI-Verbindungen. Erst dann kann sich eine KI anmelden.")),
      button(t("Erlauben und fortfahren"), () => void setEnabled(true), true),
    );
    return box;
  }
  function endpointsDetails() {
    if (!apps) return node("span");
    const e = apps.endpoints,
      more = node("details", "", "cm-help");
    more.append(node("summary", t("Adressen für die manuelle Einrichtung")));
    for (const [label, value] of [
      [t("Autorisierungs-URL"), e.authorization],
      [t("Token-URL (auch für Refresh)"), e.token],
      [t("Widerrufs-URL"), e.revocation],
      [t("Aussteller (Issuer)"), e.issuer],
      [t("MCP-Serveradresse (Resource)"), e.resource],
      [t("Scopes"), apps.scopes.join(" ")],
    ] as const)
      more.append(copyRow(label, value));
    return more;
  }
  function appsBlock(defaultName: string) {
    const box = node("div", "", "cm-ai-apps"),
      head = node("div", "", "cm-row"),
      create = button(t("OAuth-App anlegen"), () => createApp(defaultName), true);
    create.disabled = !data!.enabled;
    head.append(node("h4", t("OAuth-Apps mit Client-ID und Secret")), create);
    box.append(head);
    const active = apps?.apps.filter(app => app.status === "active") ?? [];
    if (!active.length)
      box.append(
        node(
          "p",
          t("Noch keine OAuth-App angelegt. Nur nötig, wenn der Anbieter Client-ID und Secret verlangt."),
          "cm-muted",
        ),
      );
    for (const app of active) {
      const row = node("div", "", "cm-ai-connection"),
        info = node("div"),
        actions = node("div", "", "cm-actions");
      info.append(
        node("strong", app.name),
        copyRow(t("Client-ID"), app.clientId),
        node(
          "small",
          app.redirectUris.length ? app.redirectUris.join(" · ") : t("Rückleitungsadresse fehlt – bitte ergänzen."),
        ),
        node("small", t("Aktive Verbindungen: {0}", { 0: app.connections })),
      );
      actions.append(
        button(t("Rückleitungsadressen"), () => editApp(app)),
        button(t("Widerrufen"), () => {
          if (
            confirm(
              t("Die OAuth-App „{0}“ jetzt widerrufen? Alle damit freigegebenen Verbindungen enden sofort.", {
                0: app.name,
              }),
            )
          )
            void (async () => {
              if (await appsAction({ action: "revoke", clientId: app.clientId })) await load();
            })();
        }),
      );
      row.append(info, actions);
      box.append(row);
    }
    box.append(endpointsDetails());
    return box;
  }
  function guide(id: AgentProviderId): HTMLElement[] {
    const address = () => copyRow(t("Serveradresse"), endpoint());
    const done = "Fertig. Die Verbindung erscheint unter „Verbundene KIs“ und lässt sich dort jederzeit trennen.";
    switch (id) {
      case "claude":
        return [
          node("h3", t("Claude verbinden")),
          node(
            "p",
            t("Für claude.ai im Browser, die Desktop-App und die Smartphone-App. Sie brauchen keinen Schlüssel."),
            "cm-muted",
          ),
          steps([
            "Öffnen Sie claude.ai und wählen Sie „Anpassen“ → „Connectors“ (claude.ai/customize/connectors).",
            "Wählen Sie „+“ bzw. „Hinzufügen“ → „Benutzerdefinierten Connector hinzufügen“.",
            [
              "Geben Sie einen Namen ein, zum Beispiel den Ihrer Website, und fügen Sie diese Adresse ein. Client-ID und Secret bleiben leer.",
              address(),
            ],
            "Wählen Sie „Hinzufügen“ und dann „Verbinden“. Es öffnet sich ein Fenster dieses CMS: Melden Sie sich bei Bedarf an, wählen Sie die Rechte und dann „Zugriff erlauben“.",
            done + " Im Chat schalten Sie den Connector über „+“ → „Connectors“ ein.",
          ]),
          node(
            "p",
            t(
              "Team- und Enterprise-Tarife: Ein Inhaber fügt den Connector unter „Organisationseinstellungen“ → „Connectors“ hinzu, danach verbindet sich jede Person selbst. Claude Code: siehe „Für Entwickler“.",
            ),
            "cm-muted",
          ),
        ];
      case "chatgpt":
        return [
          node("h3", t("ChatGPT verbinden")),
          node(
            "p",
            t(
              "Eigene Verbindungen gibt es in ChatGPT im Browser, je nach Tarif im Entwicklermodus. Bezeichnungen können sich ändern; maßgeblich sind die Angaben von OpenAI.",
            ),
            "cm-muted",
          ),
          steps([
            "Öffnen Sie chatgpt.com im Browser. Falls nötig: „Einstellungen“ → „Apps“ → „Erweiterte Einstellungen“ → „Entwicklermodus“ einschalten.",
            "Legen Sie eine eigene App mit MCP-Server an („+“ bzw. „App erstellen“, je nach Oberfläche auch unter chatgpt.com/plugins).",
            [
              "Geben Sie einen Namen ein und als Server-Adresse diese Adresse. Authentifizierung: „OAuth“. Client-ID und Secret bleiben leer.",
              address(),
            ],
            "Bestätigen Sie den Hinweis und erstellen Sie die App. Wählen Sie „Verbinden“: Im Fenster dieses CMS wählen Sie die Rechte und dann „Zugriff erlauben“.",
            done + " Im Chat wählen Sie die App über „+“ oder „@“.",
          ]),
          node(
            "p",
            t(
              "ChatGPT fragt vor Änderungen nach Ihrer Bestätigung. Programme über die OpenAI-API: siehe „Für Entwickler“.",
            ),
            "cm-muted",
          ),
        ];
      case "gemini":
        return [
          node("h3", t("Gemini verbinden")),
          node(
            "p",
            t(
              "Eigene Verbindungen richtet bei Gemini Enterprise ein Administrator in der Google-Konsole ein. Gemini CLI und Gemini-API: siehe „Für Entwickler“.",
            ),
            "cm-muted",
          ),
          steps([
            "Öffnen Sie in der Google-Konsole die Einrichtung eigener Apps bzw. MCP-Server für Gemini.",
            ["Legen Sie eine Verbindung mit dieser Adresse an.", address()],
            "Findet Google die Anmeldung selbst, genügt die Adresse. Verlangt die Konsole Client-ID und Client-Secret, legen Sie unten eine OAuth-App an und tragen Sie dort die Weiterleitungsadresse (Redirect URI) aus der Google-Konsole ein.",
            "Tragen Sie Client-ID, Client-Secret und bei Bedarf die Adressen für die manuelle Einrichtung in Google ein.",
            "Beim ersten Verknüpfen öffnet sich dieses CMS: Rechte wählen und „Zugriff erlauben“. " + done,
          ]),
          appsBlock("Gemini"),
        ];
      case "copilot":
        return [
          node("h3", t("Microsoft Copilot verbinden")),
          node("p", t("Über Microsoft Copilot Studio in einem eigenen Agenten."), "cm-muted"),
          steps([
            "Öffnen Sie in Copilot Studio Ihren Agenten → „Tools“ → „Tool hinzufügen“ → „Neues Tool“ → „Model Context Protocol“.",
            ["Geben Sie Name und Beschreibung ein und als Server-URL diese Adresse.", address()],
            "Authentifizierung „OAuth 2.0“: Versuchen Sie zuerst die dynamische Ermittlung. Verlangt Copilot Studio Client-ID und Secret („Manuell“), legen Sie unten eine OAuth-App an und übernehmen Sie Client-ID, Client-Secret, Autorisierungs-URL, Token-URL (auch als Refresh-URL) und Scopes.",
            "Nach „Erstellen“ zeigt Copilot Studio eine Rückruf-URL. Tragen Sie sie bei der OAuth-App unter „Rückleitungsadressen“ ein.",
            "Beim ersten Verbinden öffnet sich dieses CMS: Rechte wählen und „Zugriff erlauben“. " + done,
          ]),
          node(
            "p",
            t(
              "Dieses CMS verlangt bei jeder Anmeldung PKCE (S256). Sendet ein Client kein PKCE, wird die Anmeldung abgelehnt.",
            ),
            "cm-muted",
          ),
          appsBlock("Copilot Studio"),
        ];
      case "entwickler": {
        const jump = button(t("Zu „Für Entwickler“"), () => {
          const dev = root.querySelector<HTMLDetailsElement>("#entwickler");
          if (dev) {
            dev.open = true;
            dev.scrollIntoView({ block: "start" });
          }
        });
        return [
          node("h3", t("Andere KIs und eigene Programme")),
          node(
            "p",
            t(
              "Programme, die die MCP-Anmeldung per OAuth beherrschen, brauchen nur die Adresse; die Freigabe erfolgt wie bei Claude in diesem CMS. Für Claude Code, Gemini CLI, die OpenAI- und Gemini-API und eigene Agenten erstellen Sie unter „Für Entwickler“ einen API-Schlüssel.",
            ),
          ),
          address(),
          jump,
        ];
      }
    }
  }
  function providersCard() {
    const card = node("section", "", "cm-card cm-ai-providers"),
      tiles = node("div", "", "cm-ai-tiles"),
      panel = node("div", "", "cm-ai-guide");
    card.append(node("h2", t("Mit welcher KI arbeiten Sie?")));
    tiles.setAttribute("role", "group");
    tiles.setAttribute("aria-label", t("Anbieter"));
    for (const entry of AGENT_PROVIDERS) {
      const tile = node("button", "", "cm-ai-tile"),
        mark = node("span", entry.name.slice(0, 1), "cm-ai-mark");
      tile.type = "button";
      tile.setAttribute("aria-pressed", String(provider === entry.id));
      tile.setAttribute("aria-controls", "cm-ai-guide");
      mark.setAttribute("aria-hidden", "true");
      tile.append(mark, node("strong", t(entry.name)), node("small", t(entry.note)));
      tile.addEventListener("click", () => choose(entry.id));
      tiles.append(tile);
    }
    panel.id = "cm-ai-guide";
    panel.setAttribute("aria-live", "polite");
    if (provider) {
      if (!data!.enabled) panel.append(gate());
      panel.append(...guide(provider));
    } else
      panel.append(
        node("p", t("Wählen Sie Ihre KI. Sie sehen dann genau die Schritte für dieses Produkt."), "cm-muted"),
      );
    card.append(tiles, panel);
    return card;
  }
  function choose(id: AgentProviderId) {
    provider = id;
    history.replaceState(history.state, "", location.pathname + location.search + "#" + id);
    render();
    if (id === "entwickler") {
      const dev = root.querySelector<HTMLDetailsElement>("#entwickler");
      if (dev) dev.open = true;
    }
    root.querySelector("#cm-ai-guide")?.scrollIntoView({ block: "nearest" });
  }
  function connectionRow(key: McpKeyView) {
    const row = node("div", "", "cm-ai-connection"),
      info = node("div"),
      title = node("div", "", "cm-ai-connection-title"),
      rights = node("ul", "", "cm-ai-rights");
    const via = way(key);
    title.append(node("strong", key.label));
    if (via !== key.label) title.append(node("span", via, "cm-ai-way"));
    for (const scope of key.scopes) rights.append(node("li", t(MCP_SCOPE_LABELS[scope])));
    const state = { active: "Aktiv", expired: "Abgelaufen", revoked: "Getrennt", paused: "Pausiert" }[key.status];
    info.append(
      title,
      rights,
      node(
        "small",
        t("{0} · verbunden seit {1} · zuletzt genutzt: {2} · {3}", {
          0: t(state),
          1: day(key.createdAt),
          2: key.lastUsedAt ? day(key.lastUsedAt) : t("noch nicht"),
          3: key.expiresAt ? t("gültig bis {0}", { 0: day(key.expiresAt) }) : t("ohne Ablauf"),
        }),
      ),
    );
    row.append(info);
    if (key.status === "active" || key.status === "paused")
      row.append(
        button(t("Trennen"), () => {
          if (confirm(t("„{0}“ jetzt trennen? Die KI verliert sofort den Zugriff.", { 0: key.label })))
            void (async () => {
              if (await mutate({ action: "revoke", id: key.id })) await load();
            })();
        }),
      );
    return row;
  }
  function connectedCard() {
    const card = node("section", "", "cm-card cm-ai-connected"),
      live = data!.keys.filter(k => k.status === "active" || k.status === "paused").reverse(),
      ended = data!.keys.filter(k => k.status === "revoked" || k.status === "expired").reverse();
    card.id = "verbunden";
    card.append(node("h2", t("Verbundene KIs")));
    if (!live.length) {
      const empty = node("div", "", "cm-ai-empty");
      empty.append(
        node("p", t("Noch keine KI verbunden.")),
        node(
          "p",
          data!.enabled
            ? t("Wählen Sie Ihre KI und folgen Sie den Schritten. Nach Ihrer Zustimmung erscheint die Verbindung hier.")
            : t("Erlauben Sie KI-Verbindungen und wählen Sie dann Ihre KI."),
          "cm-muted",
        ),
      );
      if (!provider) empty.append(button(t("KI auswählen"), () => choose("claude"), true));
      card.append(empty);
    }
    for (const key of live) card.append(connectionRow(key));
    if (ended.length) {
      const history = node("details", "", "cm-help");
      history.append(node("summary", t("Getrennte und abgelaufene Verbindungen ({0})", { 0: ended.length })));
      for (const key of ended) history.append(connectionRow(key));
      card.append(history);
    }
    return card;
  }
  function developerCard() {
    const card = node("details", "", "cm-card cm-ai-developer"),
      body = node("div", "", "cm-ai-developer-body"),
      actions = node("div", "", "cm-actions"),
      create = button(t("API-Schlüssel erstellen"), createKey, true),
      url = endpoint() || "https://…/api/mcp";
    card.id = "entwickler";
    card.open = provider === "entwickler";
    card.append(node("summary", t("Für Entwickler (Claude Code, API, eigene Agenten)")));
    create.disabled = !data!.enabled;
    actions.append(
      create,
      button(t("JSON-Vorlage herunterladen"), () =>
        download("cms-mcp.json", mcpConnectionExample(url), "application/json"),
      ),
    );
    body.append(
      node(
        "p",
        t(
          "Programme ohne Browser-Anmeldung verbinden sich mit einem API-Schlüssel als Bearer-Token. Er wird einmal angezeigt, gilt mit den gewählten Rechten und lässt sich unter „Verbundene KIs“ trennen. Programme mit OAuth-Unterstützung finden die Anmeldung selbst über die Serveradresse.",
        ),
        "cm-muted",
      ),
      copyRow(t("MCP-Serveradresse"), url),
      actions,
      snippet(
        "Claude Code",
        `claude mcp add --transport http website ${url} --header "Authorization: Bearer <API-KEY>"`,
      ),
      snippet(
        "Gemini CLI (settings.json)",
        JSON.stringify(
          { mcpServers: { website: { httpUrl: url, headers: { Authorization: "Bearer <API-KEY>" } } } },
          null,
          2,
        ),
      ),
      snippet(
        t("OpenAI Responses API (Werkzeug)"),
        JSON.stringify(
          {
            type: "mcp",
            server_label: "website",
            server_url: url,
            authorization: "<API-KEY>",
            require_approval: "always",
          },
          null,
          2,
        ),
      ),
      node(
        "p",
        t(
          "Gemini-API und andere SDKs: Öffnen Sie mit dem offiziellen MCP-SDK eine Sitzung zur Serveradresse mit dem Header „Authorization: Bearer <API-Schlüssel>“ und übergeben Sie deren Werkzeuge an das Modell.",
        ),
        "cm-muted",
      ),
      appsBlock("OAuth-App"),
      detail(
        t("Was darf eine verbundene KI genau?"),
        t(
          "{0}. Änderungen bleiben Entwürfe. Veröffentlichung, Versand, Zahlungen, Erstattungen, Zugangsdaten und OAuth-Freigaben werden weiterhin bewusst im CMS bzw. beim jeweiligen Anbieter vorgenommen.",
          { 0: data!.capabilities.map(value => t(value)).join(". ") },
        ),
      ),
      detail(
        t("Was wird an die KI übertragen?"),
        t(
          "Nur die Inhalte, die sie mit ihren Rechten abruft. Ihr KI-Anbieter kann diese Daten verarbeiten; prüfen Sie dessen Datenschutzbedingungen und geben Sie nur die benötigten Rechte frei. Das CMS speichert nur Hashes von Schlüsseln und Tokens und ein technisches Nutzungsprotokoll ohne Werkzeugargumente.",
        ),
      ),
    );
    card.append(body);
    return card;
  }
  function assistantNote() {
    if (!data!.apiAssistant.configured)
      return node(
        "p",
        t("Optional: KI direkt im CMS – benötigt einen eigenen KI-Anbieter, Einrichtung durch Ihre Websitebetreuung."),
        "cm-muted cm-ai-footnote",
      );
    const card = node("section", "", "cm-card cm-ai-assistant");
    card.append(
      node("h2", t("Assistent im CMS")),
      node(
        "p",
        t(
          "Fragen stellen, Texte überarbeiten und neue Seiten oder Social-Entwürfe vorbereiten – direkt im Arbeitsbereich.",
        ),
      ),
      node("p", t("KI-API ist hinterlegt. Verfügbarkeit und Kosten richten sich nach Ihrem Anbieter."), "cm-muted"),
    );
    return card;
  }
  function render() {
    if (!data) return;
    root.replaceChildren();
    const header = node("header", "", "cm-ai-header"),
      intro = node("div"),
      layout = node("div", "", "cm-ai-layout");
    intro.append(
      node("h1", t("KI verbinden")),
      node(
        "p",
        t(
          "Verbinden Sie Claude, ChatGPT, Gemini oder Copilot mit Ihrer Website. Die KI arbeitet nur mit den Rechten, die Sie freigeben, und veröffentlicht nie selbst.",
        ),
        "cm-ai-lead",
      ),
    );
    header.append(intro, switchBox());
    layout.append(providersCard(), connectedCard());
    root.append(header, layout, developerCard(), assistantNote());
  }
  status(root, t("Agenteneinstellungen werden geladen …"));
  void load();
  return {
    setCopy(next) {
      copy = next;
      render();
    },
    dispose() {
      disposed = true;
      secret = "";
      appSecret = "";
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("hashchange", onHash);
      root.replaceChildren();
    },
  };
}
