"use client";

import { Check, Copy, CornerDownRight, Link2, RotateCcw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type MutableRefObject } from "react";
import { Button, Field, Input, Modal, Notice, Select, Textarea, Toggle, api, errorMessage } from "../admin-ui";
import type { MediaAsset } from "@/lib/types";
import type {
  Person,
  PresentationComment,
  PresentationRole,
  PresentationView,
  ShareLink,
  VersionSummary,
} from "@/lib/presentations/model";
import type { Conflict } from "@/components/presentations/studio-bridge";
import { usePresentationText } from "./i18n";
import styles from "./presentations.module.css";

export const personHue = (id: string) =>
  [...String(id)].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 360, 17);
export const initials = (name: string) =>
  String(name || "?")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]!.toUpperCase())
    .join("") || "?";
const base = "/api/admin/presentations";

function PanelFrame({
  title,
  onClose,
  children,
  help,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  help?: string;
}) {
  const { t } = usePresentationText();
  return (
    <aside className={styles.panel} aria-label={title} data-help={help}>
      <div className={styles.panelHead}>
        <h2>{title}</h2>
        <button type="button" className={styles.tool} aria-label={t("Schließen")} onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <div className={styles.panelBody}>{children}</div>
    </aside>
  );
}

// ---- Comments --------------------------------------------------------------------------------------------------------

export function CommentsPanel({
  presentation,
  people,
  me,
  slide,
  onGoTo,
  onCount,
  onClose,
}: {
  presentation: PresentationView;
  people: Person[];
  me: Person;
  slide: { id: string; index: number };
  onGoTo: (slide: string) => void;
  onCount: (count: number) => void;
  onClose: () => void;
}) {
  const { t, when } = usePresentationText();
  const [comments, setComments] = useState<PresentationComment[] | null>(null);
  const [scope, setScope] = useState<"slide" | "open" | "all">("slide");
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const result = await api<{ comments: PresentationComment[] }>(`${base}/comments?id=${presentation.id}`);
      setComments(result.comments);
      setError("");
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }, [presentation.id, t]);
  // Comments are read when the panel opens and when the window gets the focus back (no polling).
  useEffect(() => {
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [load]);
  useEffect(() => {
    if (comments) onCount(comments.filter(entry => !entry.parent && !entry.resolvedAt).length);
  }, [comments, onCount]);
  const others = people.filter(person => person.id !== me.id);
  const threads = (comments ?? []).filter(
    entry => !entry.parent && (scope === "all" || (scope === "open" ? !entry.resolvedAt : entry.slide === slide.id)),
  );
  const replies = (id: string) => (comments ?? []).filter(entry => entry.parent === id);
  const name = (id: string) => people.find(person => person.id === id)?.name ?? id;
  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const parent = replyTo ? comments?.find(entry => entry.id === replyTo) : undefined;
      await api(`${base}/comments`, {
        method: "POST",
        body: JSON.stringify({
          id: presentation.id,
          slide: parent?.slide ?? slide.id,
          ...(parent ? { parent: parent.id } : {}),
          text,
          mentions,
        }),
      });
      setText("");
      setMentions([]);
      setReplyTo(null);
      await load();
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy(false);
    }
  }
  async function change(comment: PresentationComment, body: Record<string, unknown>, method = "PATCH") {
    try {
      const result = await api<{ comments: PresentationComment[] }>(`${base}/comments`, {
        method,
        body: JSON.stringify({ id: presentation.id, comment: comment.id, ...body }),
      });
      setComments(result.comments);
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }
  const view = (comment: PresentationComment, reply = false) => (
    <article
      key={comment.id}
      className={`${styles.comment} ${reply ? styles.reply : ""}`}
      data-resolved={comment.resolvedAt ? "" : undefined}
    >
      <header>
        <strong>{comment.author.name}</strong>
        <span>{when(comment.createdAt)}</span>
      </header>
      <p>
        {comment.mentions.length > 0 && (
          <span className={styles.mention}>{comment.mentions.map(id => `@${name(id)}`).join(" ")} </span>
        )}
        {comment.text}
      </p>
      {!reply && (
        <footer>
          {scope !== "slide" && (
            <Button variant="quiet" onClick={() => onGoTo(comment.slide)}>
              {t("Zur Folie")}
            </Button>
          )}
          <Button
            variant="quiet"
            onClick={() => {
              setReplyTo(comment.id);
              setText("");
            }}
          >
            <CornerDownRight size={14} aria-hidden="true" />
            {t("Antworten")}
          </Button>
          <Button variant="quiet" onClick={() => void change(comment, { resolved: !comment.resolvedAt })}>
            <Check size={14} aria-hidden="true" />
            {comment.resolvedAt ? t("Wieder öffnen") : t("Erledigt")}
          </Button>
          {(comment.author.id === me.id || presentation.role === "owner") && (
            <Button
              variant="quiet"
              aria-label={t("Kommentar löschen")}
              onClick={() => {
                if (window.confirm(t("Diesen Kommentar mit allen Antworten löschen?")))
                  void change(comment, {}, "DELETE");
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          )}
        </footer>
      )}
    </article>
  );
  return (
    <PanelFrame title={t("Kommentare")} onClose={onClose} help="presentation-comments-panel">
      <div className={styles.chips} role="group" aria-label={t("Kommentare zeigen")}>
        {(
          [
            ["slide", t("Diese Folie")],
            ["open", t("Offen")],
            ["all", t("Alle")],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={styles.chip}
            aria-pressed={scope === key}
            onClick={() => setScope(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {comments && !threads.length && (
        <p className={styles.hint}>
          {scope === "slide"
            ? t("Zu Folie {n} gibt es noch keinen Kommentar.", { n: slide.index + 1 })
            : t("Keine Kommentare.")}
        </p>
      )}
      {threads.map(thread => (
        <div key={thread.id} style={{ display: "grid", gap: 6 }}>
          {scope !== "slide" && (
            <small className={styles.meta}>
              {t("Folie {n}", { n: Math.max(1, slideNumber(presentation, thread.slide)) })}
            </small>
          )}
          {view(thread)}
          {replies(thread.id).map(entry => view(entry, true))}
        </div>
      ))}
      <form
        onSubmit={event => {
          event.preventDefault();
          void send();
        }}
        style={{ display: "grid", gap: 8 }}
      >
        <Field label={replyTo ? t("Antwort") : t("Kommentar zu Folie {n}", { n: slide.index + 1 })}>
          <Textarea value={text} rows={3} maxLength={2000} onChange={event => setText(event.target.value)} />
        </Field>
        {others.length > 0 && (
          <div className={styles.chips} role="group" aria-label={t("Erwähnen")}>
            {others.map(person => (
              <button
                key={person.id}
                type="button"
                className={styles.chip}
                aria-pressed={mentions.includes(person.id)}
                onClick={() =>
                  setMentions(current =>
                    current.includes(person.id) ? current.filter(id => id !== person.id) : [...current, person.id],
                  )
                }
              >
                @{person.name}
              </button>
            ))}
          </div>
        )}
        <div className={styles.inline}>
          <Button variant="primary" type="submit" busy={busy} disabled={!text.trim() || !slide.id}>
            {replyTo ? t("Antworten") : t("Kommentieren")}
          </Button>
          {replyTo && (
            <Button variant="quiet" onClick={() => setReplyTo(null)}>
              {t("Abbrechen")}
            </Button>
          )}
        </div>
        <p className={styles.hint} style={{ margin: 0 }}>
          {t("Erwähnte Personen sehen den Kommentar in der Übersicht unter „Erwähnungen“.")}
        </p>
      </form>
    </PanelFrame>
  );
}

const slideNumber = (presentation: PresentationView, id: string) => {
  const ids = [...presentation.script.matchAll(/^id:\s*(\S+)\s*$/gm)].map(match => match[1]);
  return ids.indexOf(id) + 1;
};

// ---- Versions --------------------------------------------------------------------------------------------------------

const kindLabel: Record<string, string> = {
  auto: "Automatisch",
  manual: "Gesichert",
  restore: "Vor dem Wiederherstellen",
  overwrite: "Vor dem Überschreiben",
  agent: "Vor KI-Änderung",
  created: "Angelegt",
  import: "Import",
  merge: "Zusammengeführt",
};
export function VersionsPanel({
  presentation,
  readonly,
  revision,
  flush,
  onRestored,
  onClose,
}: {
  presentation: PresentationView;
  readonly: boolean;
  revision: MutableRefObject<number>;
  flush: () => Promise<boolean>;
  onRestored: () => void;
  onClose: () => void;
}) {
  const { t, when } = usePresentationText();
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setVersions((await api<{ versions: VersionSummary[] }>(`${base}/versions?id=${presentation.id}`)).versions);
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }, [presentation.id, t]);
  useEffect(() => {
    void load();
  }, [load]);
  async function keep() {
    setBusy("save");
    try {
      await flush();
      await api(`${base}/versions`, {
        method: "POST",
        body: JSON.stringify({ id: presentation.id, label: label.trim() || t("Version") }),
      });
      setLabel("");
      await load();
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy("");
    }
  }
  async function restore(version: VersionSummary) {
    if (
      !window.confirm(
        t("Den Stand vom {date} wiederherstellen? Der aktuelle Stand bleibt als Version erhalten.", {
          date: when(version.at),
        }),
      )
    )
      return;
    setBusy(version.id);
    try {
      await flush();
      await api(`${base}/restore`, {
        method: "POST",
        body: JSON.stringify({ id: presentation.id, version: version.id, base: revision.current }),
      });
      onRestored();
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy("");
    }
  }
  return (
    <PanelFrame title={t("Versionen")} onClose={onClose} help="presentation-versions-panel">
      <p className={styles.hint} style={{ margin: 0 }}>
        {t(
          "Das Studio sichert automatisch nach Pausen von 15 Minuten, wenn jemand anderes speichert und vor jeder KI-Änderung. Bis zu 50 Versionen bleiben erhalten.",
        )}
      </p>
      {!readonly && (
        <form
          className={styles.copyRow}
          onSubmit={event => {
            event.preventDefault();
            void keep();
          }}
        >
          <Input
            value={label}
            maxLength={80}
            placeholder={t("Name der Version, z. B. „Vor dem Kundentermin“")}
            aria-label={t("Name der Version")}
            onChange={event => setLabel(event.target.value)}
          />
          <Button type="submit" busy={busy === "save"}>
            {t("Sichern")}
          </Button>
        </form>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {versions?.map(version => (
        <div key={version.id} className={styles.version}>
          <strong>{version.kind === "manual" ? version.label : t(kindLabel[version.kind] ?? version.kind)}</strong>
          <small>
            {t("{date} · {name} · {n} Folien · Revision {rev}", {
              date: when(version.at),
              name: version.by.name,
              n: version.slides,
              rev: version.revision,
            })}
          </small>
          {!readonly && (
            <Button
              variant="quiet"
              busy={busy === version.id}
              onClick={() => void restore(version)}
              aria-label={t("Wiederherstellen")}
              title={t("Wiederherstellen")}
            >
              <RotateCcw size={15} aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
    </PanelFrame>
  );
}

// ---- Share, access and brand -------------------------------------------------------------------------------------------

export function SharePanel({
  presentation,
  people,
  me,
  onBrandChanged,
  onTitle,
  onClose,
}: {
  presentation: PresentationView;
  people: Person[];
  me: Person;
  onBrandChanged: () => void;
  onTitle: (title: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = usePresentationText();
  // An expiry lies ahead, and "Fixiert am …" needs a date: both are shown as date and time, not as time that has passed.
  const dateTime = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  const [links, setLinks] = useState<ShareLink[] | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<"view" | "edit">("view");
  const [days, setDays] = useState("7");
  const [created, setCreated] = useState<string>("");
  const [restricted, setRestricted] = useState(presentation.access.restricted);
  const [members, setMembers] = useState<Record<string, PresentationRole>>(presentation.access.members);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const load = useCallback(async () => {
    try {
      setLinks((await api<{ links: ShareLink[] }>(`${base}/links?id=${presentation.id}`)).links);
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }, [presentation.id, t]);
  useEffect(() => {
    void load();
  }, [load]);
  void onTitle;
  async function create() {
    setBusy("link");
    try {
      const result = await api<{ path: string }>(`${base}/links`, {
        method: "POST",
        body: JSON.stringify({ id: presentation.id, role, name: name.trim() || t("Gast"), days: Number(days) }),
      });
      setCreated(new URL(result.path, window.location.origin).href);
      setName("");
      await load();
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy("");
    }
  }
  async function revoke(link: ShareLink) {
    if (
      !window.confirm(
        t("Den Link „{name}“ jetzt widerrufen? Wer ihn hat, kommt nicht mehr hinein.", { name: link.name }),
      )
    )
      return;
    try {
      await api(`${base}/links`, { method: "DELETE", body: JSON.stringify({ id: presentation.id, link: link.id }) });
      await load();
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }
  async function saveAccess() {
    setBusy("access");
    try {
      await api(`${base}/access`, {
        method: "PATCH",
        body: JSON.stringify({ id: presentation.id, restricted, members }),
      });
      setSaved(t("Zugriff gespeichert."));
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy("");
    }
  }
  async function brand(mode: "live" | "pinned") {
    setBusy("brand");
    try {
      await api(base, { method: "PATCH", body: JSON.stringify({ id: presentation.id, brand: mode }) });
      onBrandChanged();
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy("");
    }
  }
  const active = (links ?? []).filter(link => !link.revokedAt && Date.parse(link.expiresAt) > Date.now());
  const editors = people.filter(person => person.id !== "owner" && person.id !== me.id);
  return (
    <PanelFrame title={t("Teilen und Zugriff")} onClose={onClose} help="presentation-share-panel">
      {error && <Notice tone="error">{error}</Notice>}
      <h3>{t("Teilen-Links")}</h3>
      <p className={styles.hint} style={{ margin: 0 }}>
        {t(
          "Für Menschen ohne CMS-Zugang. Links laufen ab, sind für Suchmaschinen gesperrt und lassen sich jederzeit widerrufen. Die Adresse erscheint nur einmal.",
        )}
      </p>
      <form
        style={{ display: "grid", gap: 8 }}
        onSubmit={event => {
          event.preventDefault();
          void create();
        }}
      >
        <Field label={t("Für wen?")}>
          <Input
            value={name}
            maxLength={80}
            placeholder={t("z. B. Kundin Müller")}
            onChange={event => setName(event.target.value)}
          />
        </Field>
        <div className={styles.row}>
          <Field label={t("Recht")}>
            <Select value={role} onChange={event => setRole(event.target.value as "view" | "edit")}>
              <option value="view">{t("Ansehen und präsentieren")}</option>
              <option value="edit">{t("Mitbearbeiten")}</option>
            </Select>
          </Field>
          <Field label={t("Gültig")}>
            <Select value={days} onChange={event => setDays(event.target.value)}>
              {["1", "7", "30", "90"].map(value => (
                <option key={value} value={value}>
                  {value === "1" ? t("1 Tag") : t("{n} Tage", { n: value })}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" busy={busy === "link"}>
          <Link2 size={15} aria-hidden="true" />
          {t("Link erstellen")}
        </Button>
      </form>
      {created && (
        <div className={styles.linkRow} data-share-url={created}>
          <strong>{t("Neuer Link – jetzt kopieren")}</strong>
          <div className={styles.copyRow}>
            <input
              className="cms-input"
              readOnly
              value={created}
              onFocus={event => event.currentTarget.select()}
              aria-label={t("Teilen-Link")}
            />
            <Button onClick={() => void navigator.clipboard?.writeText(created)} aria-label={t("Kopieren")}>
              <Copy size={15} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
      {active.map(link => (
        <div key={link.id} className={styles.linkRow}>
          <strong>{link.name}</strong>
          <small>
            {link.role === "edit" ? t("Mitbearbeiten") : t("Ansehen und präsentieren")} ·{" "}
            {t("bis {date}", { date: dateTime(link.expiresAt) })} · {t("von {name}", { name: link.createdBy })}
          </small>
          <div>
            <Button variant="quiet" onClick={() => void revoke(link)}>
              {t("Widerrufen")}
            </Button>
          </div>
        </div>
      ))}
      <h3>{t("Wer im CMS mitarbeitet")}</h3>
      <Toggle
        label={t("Nur ausgewählte Personen")}
        hint={t("Aus: Alle aus der Redaktion können bearbeiten. Der Inhaber hat immer Zugriff.")}
        checked={restricted}
        onChange={setRestricted}
      />
      {editors.map(person => (
        <div key={person.id} className={styles.row}>
          <span>{person.name}</span>
          <Select
            aria-label={t("Recht für {name}", { name: person.name })}
            value={members[person.id] ?? (restricted ? "" : "edit")}
            onChange={event =>
              setMembers(current => {
                const next = { ...current };
                if (event.target.value) next[person.id] = event.target.value as PresentationRole;
                else delete next[person.id];
                return next;
              })
            }
          >
            {restricted && <option value="">{t("Kein Zugriff")}</option>}
            <option value="view">{t("Ansehen")}</option>
            <option value="edit">{t("Bearbeiten")}</option>
            <option value="owner">{t("Verwalten")}</option>
          </Select>
        </div>
      ))}
      {!editors.length && (
        <p className={styles.hint} style={{ margin: 0 }}>
          {t("Weitere Personen legen Sie unter „Team & Zugänge“ an.")}
        </p>
      )}
      <div className={styles.inline}>
        <Button onClick={() => void saveAccess()} busy={busy === "access"}>
          {t("Zugriff speichern")}
        </Button>
        {saved && <span className={styles.meta}>{saved}</span>}
      </div>
      <h3>{t("Markenlook")}</h3>
      {presentation.brand === "pinned" ? (
        <>
          <p className={styles.hint} style={{ margin: 0 }}>
            {t(
              "Fixiert am {date}: Farben, Schrift und Logo bleiben auf diesem Stand, auch wenn sich das Design der Website ändert.",
              { date: presentation.pinnedAt ? dateTime(presentation.pinnedAt) : "" },
            )}
          </p>
          <Button busy={busy === "brand"} onClick={() => void brand("live")}>
            {t("Wieder dem Website-Design folgen")}
          </Button>
        </>
      ) : (
        <>
          <p className={styles.hint} style={{ margin: 0 }}>
            {t(
              "Folgt dem Design der Website: Ändern sich Farben, Schrift oder Logo, ändert sich diese Präsentation mit.",
            )}
          </p>
          <Button busy={busy === "brand"} onClick={() => void brand("pinned")}>
            {t("Auf aktuellem Stand fixieren")}
          </Button>
        </>
      )}
    </PanelFrame>
  );
}

// ---- Dialogs ----------------------------------------------------------------------------------------------------------

export function ConflictDialog({
  conflict,
  onResolve,
}: {
  conflict: Conflict;
  onResolve: (choices: Record<string, "mine" | "theirs" | "both">) => Promise<void>;
}) {
  const { t } = usePresentationText();
  const [choices, setChoices] = useState<Record<string, "mine" | "theirs" | "both">>(() =>
    Object.fromEntries(conflict.conflicts.map(entry => [entry.id, entry.kind === "both" ? "both" : "mine"])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setChoices(current =>
      Object.fromEntries(
        conflict.conflicts.map(entry => [entry.id, current[entry.id] ?? (entry.kind === "both" ? "both" : "mine")]),
      ),
    );
  }, [conflict]);
  async function apply() {
    setBusy(true);
    try {
      await onResolve(choices);
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy(false);
    }
  }
  const describe = (entry: Conflict["conflicts"][number]) =>
    entry.kind === "head"
      ? t("Titel, Sprache oder Einstellungen der Präsentation")
      : entry.kind === "mine-deleted"
        ? t("Sie haben diese Folie gelöscht, {name} hat sie geändert.", { name: conflict.by })
        : entry.kind === "theirs-deleted"
          ? t("{name} hat diese Folie gelöscht, Sie haben sie geändert.", { name: conflict.by })
          : t("Sie und {name} haben dieselbe Folie geändert.", { name: conflict.by });
  return (
    <Modal
      title={t("Gleichzeitig geändert")}
      description={t(
        "Alle anderen Änderungen wurden zusammengeführt. Entscheiden Sie für diese Folien, welche Fassung gilt. „Beide behalten“ und Schließen verlieren nichts: Ihre Fassung steht dann als neue Folie direkt dahinter.",
      )}
      onClose={() =>
        void onResolve(
          Object.fromEntries(
            conflict.conflicts.map(entry => [
              entry.id,
              entry.kind === "head" ? "theirs" : entry.kind === "both" ? "both" : "mine",
            ]),
          ),
        )
      }
      wide
      busy={busy}
      help="presentation-conflict"
      footer={
        <Button variant="primary" busy={busy} onClick={() => void apply()}>
          {t("Übernehmen")}
        </Button>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        {conflict.conflicts.map(entry => (
          <div key={entry.id} className={styles.conflict}>
            <p>
              <strong>{entry.kind === "head" ? t("Kopfblock") : t("Folie {n}", { n: entry.index + 1 })}</strong> ·{" "}
              {describe(entry)}
            </p>
            <div className={styles.choice} role="radiogroup" aria-label={t("Fassung wählen")}>
              <label>
                <input
                  type="radio"
                  checked={choices[entry.id] === "mine"}
                  onChange={() => setChoices({ ...choices, [entry.id]: "mine" })}
                />
                {t("Meine Fassung")}
                {entry.mineLabel ? ` (${entry.mineLabel})` : entry.kind === "mine-deleted" ? ` (${t("gelöscht")})` : ""}
              </label>
              <label>
                <input
                  type="radio"
                  checked={choices[entry.id] === "theirs"}
                  onChange={() => setChoices({ ...choices, [entry.id]: "theirs" })}
                />
                {t("Fassung von {name}", { name: conflict.by })}
                {entry.theirsLabel
                  ? ` (${entry.theirsLabel})`
                  : entry.kind === "theirs-deleted"
                    ? ` (${t("gelöscht")})`
                    : ""}
              </label>
              {entry.kind !== "head" && (
                <label>
                  <input
                    type="radio"
                    checked={choices[entry.id] === "both"}
                    onChange={() => setChoices({ ...choices, [entry.id]: "both" })}
                  />
                  {t("Beide behalten")}
                </label>
              )}
            </div>
            {entry.kind === "both" && (
              <details>
                <summary>{t("Unterschied ansehen")}</summary>
                <div className={styles.row} style={{ alignItems: "start" }}>
                  <pre className={styles.pre}>{entry.mine}</pre>
                  <pre className={styles.pre}>{entry.theirs}</pre>
                </div>
              </details>
            )}
          </div>
        ))}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}

export function MediaDialog({
  media,
  presentationId,
  onDone,
}: {
  media: MediaAsset[];
  presentationId: string;
  onDone: (value: { data: string; alt: string } | null) => void;
}) {
  const { t } = usePresentationText();
  const images = useMemo(() => media.filter(asset => /^image\/(?:png|jpeg|webp|svg\+xml)$/.test(asset.type)), [media]);
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function insert(asset = selected) {
    if (!asset) return;
    setBusy(true);
    try {
      onDone(
        await api<{ data: string; alt: string }>(`${base}/media`, {
          method: "POST",
          body: JSON.stringify({ id: presentationId, src: asset.url }),
        }),
      );
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t("Bild aus der Medienbibliothek")}
      description={t(
        "Die Präsentation erhält eine eigene, private Kopie. Neue Bilder laden Sie im Bereich „Medien“ hoch oder im Studio vom Gerät.",
      )}
      onClose={() => onDone(null)}
      wide
      busy={busy}
      help="presentation-media"
      footer={
        <>
          <Button onClick={() => onDone(null)}>{t("Abbrechen")}</Button>
          <Button variant="primary" busy={busy} disabled={!selected} onClick={() => void insert()}>
            {t("Einsetzen")}
          </Button>
        </>
      }
    >
      {!images.length && <p className={styles.hint}>{t("Die Medienbibliothek enthält noch keine Bilder.")}</p>}
      <div className={styles.mediaGrid} role="radiogroup" aria-label={t("Bilder")}>
        {images.map(asset => (
          <button
            key={asset.id}
            type="button"
            role="radio"
            aria-checked={selected?.id === asset.id}
            className={styles.mediaItem}
            onClick={() => setSelected(asset)}
            onDoubleClick={() => {
              setSelected(asset);
              void insert(asset);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset.url} alt={asset.alt || ""} loading="lazy" />
            <span>{asset.alt || asset.name}</span>
          </button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}
