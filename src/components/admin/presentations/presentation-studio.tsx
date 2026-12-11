"use client";

import {
  Archive,
  ArchiveRestore,
  AtSign,
  Copy,
  Download,
  FilePlus2,
  Link2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  Presentation,
  Sparkles,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import { Suspense, lazy, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button, Field, Input, Modal, Notice, SearchField, api, errorMessage } from "../admin-ui";
import type { MediaAsset } from "@/lib/types";
import type { AiConnection, Person, PresentationSummary } from "@/lib/presentations/model";
import { AiGuide, OfflineStudioLink } from "./ai-guide";
import { CreateDialog, type CreateRequest } from "./create-dialog";
import { menuKeys } from "./menu-keys";
import { usePresentationText } from "./i18n";
import styles from "./presentations.module.css";

const PresentationEditor = lazy(() => import("./presentation-editor"));

export type PresentationStudioProps = {
  media: MediaAsset[];
  initialId?: string;
  createRequest?: string;
  toast: (message: string, error?: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  websiteLanguage: "de" | "en";
  /** Opens the AI connections of the CMS ("KI verbinden", /admin/agents with an optional anchor); only for people who may manage them (the owner). */
  onOpenAgents?: (anchor?: string) => void;
};

type Filter = "all" | "mine" | "mentions" | "archive";
export type Directory = {
  presentations: PresentationSummary[];
  people: Person[];
  me: Person;
  siteRole: string;
  ai?: AiConnection;
  /** Language of the website as the server reads it (German unless the site has English texts and puts them first). */
  language?: "de" | "en";
};

/** Overview of presentations; the editor opens in the same place (address /admin/presentations/<id>). */
const MENU_ABOVE: CSSProperties = { right: 0, bottom: "calc(100% + 4px)" };

/**
 * The card menu is long (ten entries). It opens towards the side with more
 * room between the CMS header and the lower edge or the phone dock, and
 * scrolls inside itself when neither side fits it whole.
 */
function placeCardMenu(button: HTMLElement): CSSProperties {
  const rect = button.getBoundingClientRect();
  const edge = (selector: string) => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box && box.width > 0 && box.height > 0 ? box : null;
  };
  const ceiling = Math.max(0, edge(".cms-app-header")?.bottom ?? 0) + 8;
  const floor = Math.min(window.innerHeight, edge(".cms-mobile-dock")?.top ?? window.innerHeight) - 8;
  const lower = Math.min(rect.top - 4, floor);
  const upper = Math.max(rect.bottom + 4, ceiling);
  const above = lower - ceiling;
  const below = floor - upper;
  if (above >= 470 || above >= below) return { right: 0, bottom: rect.bottom - lower, maxHeight: Math.max(176, above) };
  return { right: 0, top: upper - rect.top, maxHeight: Math.max(176, below) };
}

export default function PresentationStudio({
  media,
  initialId,
  createRequest,
  toast,
  onDirtyChange,
  websiteLanguage,
  onOpenAgents,
}: PresentationStudioProps) {
  const { t, when } = usePresentationText();
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(initialId ?? null);
  const [openOptions, setOpenOptions] = useState<{ present?: boolean; importFile?: File; export?: string }>({});
  const [creating, setCreating] = useState<CreateRequest | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [menuPlace, setMenuPlace] = useState<CSSProperties>(MENU_ABOVE);
  const [renaming, setRenaming] = useState<PresentationSummary | null>(null);
  const [deleting, setDeleting] = useState<PresentationSummary | null>(null);

  async function load() {
    try {
      setDirectory(await api<Directory>("/api/admin/presentations"));
      setError("");
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A connected AI creates presentations from its chat: coming back to this tab shows them (on the event, no polling).
  const loadedAt = useRef(0);
  useEffect(() => {
    if (openId) return;
    loadedAt.current = Date.now();
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - loadedAt.current > 15_000) {
        loadedAt.current = Date.now();
        void load();
      }
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (createRequest) setCreating({ source: "start" });
  }, [createRequest]);
  useEffect(() => {
    const present = new URLSearchParams(window.location.search).get("present") === "1";
    if (initialId && present) setOpenOptions({ present: true });
  }, [initialId]);
  useEffect(() => {
    const path = openId ? `/admin/presentations/${openId}` : "/admin/presentations";
    if (window.location.pathname !== path) window.history.replaceState(null, "", path);
  }, [openId]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest("[data-card-menu]")) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);

  const visible = useMemo(() => {
    if (!directory) return [];
    const needle = query.trim().toLocaleLowerCase();
    return directory.presentations.filter(entry => {
      if (filter === "archive" ? !entry.archivedAt : entry.archivedAt) return false;
      if (filter === "mine" && entry.createdBy.id !== directory.me.id && entry.updatedBy.id !== directory.me.id)
        return false;
      if (filter === "mentions" && !entry.mentions) return false;
      return (
        !needle ||
        entry.title.toLocaleLowerCase().includes(needle) ||
        entry.updatedBy.name.toLocaleLowerCase().includes(needle)
      );
    });
  }, [directory, filter, query]);
  const mentions =
    directory?.presentations.reduce((sum, entry) => sum + (entry.archivedAt ? 0 : entry.mentions), 0) ?? 0;
  const archived = directory?.presentations.filter(entry => entry.archivedAt).length ?? 0;

  async function patch(entry: PresentationSummary, body: Record<string, unknown>, message: string) {
    setMenu(null);
    try {
      await api("/api/admin/presentations", { method: "PATCH", body: JSON.stringify({ id: entry.id, ...body }) });
      toast(t(message, { name: entry.title }));
      await load();
    } catch (problem) {
      toast(errorMessage(problem, t), true);
    }
  }
  async function duplicate(entry: PresentationSummary) {
    setMenu(null);
    try {
      const { presentation } = await api<{ presentation: PresentationSummary }>("/api/admin/presentations/duplicate", {
        method: "POST",
        body: JSON.stringify({ id: entry.id, label: t("Kopie") }),
      });
      toast(t("„{name}“ wurde angelegt.", { name: presentation.title }));
      await load();
    } catch (problem) {
      toast(errorMessage(problem, t), true);
    }
  }

  if (openId)
    return (
      <div className={styles.root} data-presentation-editor="">
        <Suspense
          fallback={
            <p className={styles.loading} role="status" style={{ padding: 24 }}>
              <LoaderCircle className="cms-spin" size={20} aria-hidden="true" />
              {t("Studio wird geöffnet …")}
            </p>
          }
        >
          <PresentationEditor
            id={openId}
            media={media}
            toast={toast}
            options={openOptions}
            onDirtyChange={onDirtyChange}
            onOpenAgents={onOpenAgents}
            onClose={() => {
              setOpenId(null);
              setOpenOptions({});
              onDirtyChange?.(false);
              void load();
            }}
          />
        </Suspense>
      </div>
    );

  return (
    <div className={styles.root} data-presentation-studio="">
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1>{t("Präsentationen")}</h1>
            <p>
              {t(
                "Präsentationen im Look Ihrer Website erstellen, gemeinsam bearbeiten, präsentieren und als PDF, PowerPoint oder Offline-Datei laden. Farben, Schriften und Logo kommen aus dem Design.",
              )}
            </p>
          </div>
          <div className={styles.actions}>
            <OfflineStudioLink>
              <Download size={16} aria-hidden="true" />
              {t("Offline-Studio herunterladen")}
            </OfflineStudioLink>
            <Button onClick={() => setCreating({ source: "ai" })} data-help="presentation-ai">
              <Sparkles size={16} aria-hidden="true" />
              {t("Mit KI erstellen")}
            </Button>
            <Button variant="primary" onClick={() => setCreating({ source: "start" })} data-help="presentation-new">
              <FilePlus2 size={16} aria-hidden="true" />
              {t("Neue Präsentation")}
            </Button>
          </div>
        </header>
        {error && (
          <Notice tone="error">
            {error} <Button onClick={() => void load()}>{t("Erneut laden")}</Button>
          </Notice>
        )}
        {directory && (
          <AiGuide
            ai={directory.ai}
            empty={!directory.presentations.length}
            onOpenAgents={onOpenAgents}
            onImport={() => setCreating({ source: "script" })}
          />
        )}
        {!directory && !error && (
          <p className={styles.loading} role="status">
            <LoaderCircle className="cms-spin" size={20} aria-hidden="true" />
            {t("Präsentationen werden geladen …")}
          </p>
        )}
        {directory && directory.presentations.length > 0 && (
          <div className={styles.toolbar}>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder={t("Titel oder Person suchen …")}
              label={t("Präsentationen durchsuchen")}
            />
            <div className={styles.chips} role="group" aria-label={t("Filter")}>
              {(
                [
                  ["all", t("Alle")],
                  ["mine", t("Von mir")],
                  ["mentions", t("Erwähnungen")],
                  ["archive", t("Archiv")],
                ] as [Filter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={styles.chip}
                  aria-pressed={filter === key}
                  data-filter={key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                  {key === "mentions" && mentions > 0 && <span className={styles.count}>{mentions}</span>}
                  {key === "archive" && archived > 0 && <span className={styles.count}>{archived}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        {directory && !directory.presentations.length && (
          <section className={styles.empty}>
            <Presentation size={28} aria-hidden="true" />
            <h2>{t("Noch keine Präsentationen")}</h2>
            <p>
              {t(
                "Beginnen Sie mit der Startfolge (Titel, Ablauf, Kernaussage, Bausteine, nächste Schritte, Abschluss), mit einem Folienskript, einer PowerPoint-Datei oder lassen Sie eine KI den ersten Entwurf schreiben.",
              )}
            </p>
            <div className={styles.inline}>
              <Button variant="primary" onClick={() => setCreating({ source: "start" })}>
                <FilePlus2 size={16} aria-hidden="true" />
                {t("Erste Präsentation anlegen")}
              </Button>
              <Button onClick={() => setCreating({ source: "ai" })}>
                <Sparkles size={16} aria-hidden="true" />
                {t("Mit KI erstellen")}
              </Button>
            </div>
          </section>
        )}
        {directory && directory.presentations.length > 0 && !visible.length && (
          <p className={styles.hint}>{t("Keine Präsentation passt zu Suche und Filter.")}</p>
        )}
        {visible.length > 0 && (
          <ul className={styles.grid}>
            {visible.map(entry => (
              <li key={entry.id} className={styles.card} data-archived={entry.archivedAt ? "" : undefined}>
                <button
                  type="button"
                  className={styles.open}
                  onClick={() => setOpenId(entry.id)}
                  data-open-presentation={entry.title}
                >
                  <span className={styles.srOnly}>{t("{name} öffnen", { name: entry.title })}</span>
                  <div className={styles.thumb}>
                    {entry.thumbnail ? (
                      <img src={entry.thumbnail} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <div className={styles.placeholder}>
                        <strong>{entry.title}</strong>
                        <small>{t("{n} Folien", { n: entry.slides })}</small>
                      </div>
                    )}
                    <div className={styles.badges}>
                      <span className={styles.badge}>{t("{n} Folien", { n: entry.slides })}</span>
                      {entry.comments > 0 && (
                        <span className={styles.badge} title={t("Offene Kommentare")}>
                          <MessageSquare size={12} aria-hidden="true" />
                          {entry.comments}
                        </span>
                      )}
                      {entry.mentions > 0 && (
                        <span className={styles.badge} title={t("Erwähnungen für Sie")}>
                          <AtSign size={12} aria-hidden="true" />
                          {entry.mentions}
                        </span>
                      )}
                      {entry.links > 0 && (
                        <span className={styles.badge} title={t("Aktive Teilen-Links")}>
                          <Link2 size={12} aria-hidden="true" />
                          {entry.links}
                        </span>
                      )}
                      {entry.brand === "pinned" && (
                        <span className={styles.badge} title={t("Markenstand fixiert")}>
                          <Pin size={12} aria-hidden="true" />
                        </span>
                      )}
                      {entry.restricted && (
                        <span className={styles.badge} title={t("Nur für ausgewählte Personen")}>
                          <Lock size={12} aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
                <div className={styles.body}>
                  <div className={styles.text}>
                    <h2>{entry.title}</h2>
                    <p className={styles.meta}>
                      {t("Geändert {date} von {name}", { date: when(entry.updatedAt), name: entry.updatedBy.name })}
                    </p>
                    {entry.role === "view" && <p className={styles.meta}>{t("Nur ansehen")}</p>}
                  </div>
                  <div data-card-menu style={{ position: "relative" }}>
                    <button
                      type="button"
                      className={styles.tool}
                      aria-label={t("Aktionen für {name}", { name: entry.title })}
                      aria-haspopup="menu"
                      aria-expanded={menu === entry.id}
                      onClick={event => {
                        if (menu === entry.id) return setMenu(null);
                        setMenuPlace(placeCardMenu(event.currentTarget));
                        setMenu(entry.id);
                      }}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menu === entry.id && (
                      <div
                        className={styles.menu}
                        role="menu"
                        style={menuPlace}
                        onKeyDown={event => menuKeys(event, () => setMenu(null))}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          autoFocus
                          onClick={() => {
                            setMenu(null);
                            setOpenId(entry.id);
                          }}
                        >
                          <Pencil size={16} aria-hidden="true" />
                          {entry.role === "view" ? t("Ansehen") : t("Öffnen")}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenu(null);
                            setOpenOptions({ present: true });
                            setOpenId(entry.id);
                          }}
                        >
                          <Play size={16} aria-hidden="true" />
                          {t("Präsentieren")}
                        </button>
                        {entry.role !== "view" && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenu(null);
                              setRenaming(entry);
                            }}
                          >
                            <Pencil size={16} aria-hidden="true" />
                            {t("Umbenennen")}
                          </button>
                        )}
                        <button type="button" role="menuitem" onClick={() => void duplicate(entry)}>
                          <Copy size={16} aria-hidden="true" />
                          {t("Duplizieren")}
                        </button>
                        <hr />
                        <small>{t("Herunterladen")}</small>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenu(null);
                            setOpenOptions({ export: "pptx" });
                            setOpenId(entry.id);
                          }}
                        >
                          <Download size={16} aria-hidden="true" />
                          {t("PowerPoint (.pptx)")}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenu(null);
                            setOpenOptions({ export: "pdf" });
                            setOpenId(entry.id);
                          }}
                        >
                          <Download size={16} aria-hidden="true" />
                          {t("PDF")}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenu(null);
                            setOpenOptions({ export: "html" });
                            setOpenId(entry.id);
                          }}
                        >
                          <Download size={16} aria-hidden="true" />
                          {t("Offline-Datei (.html)")}
                        </button>
                        <a
                          role="menuitem"
                          href={`/api/admin/presentations/export?id=${entry.id}&format=md`}
                          download
                          onClick={() => setMenu(null)}
                        >
                          <Download size={16} aria-hidden="true" />
                          {t("Folienskript (.md)")}
                        </a>
                        {entry.role === "owner" && (
                          <>
                            <hr />
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() =>
                                void patch(
                                  entry,
                                  { archived: !entry.archivedAt },
                                  entry.archivedAt
                                    ? "„{name}“ ist wieder in der Übersicht."
                                    : "„{name}“ wurde archiviert.",
                                )
                              }
                            >
                              {entry.archivedAt ? (
                                <ArchiveRestore size={16} aria-hidden="true" />
                              ) : (
                                <Archive size={16} aria-hidden="true" />
                              )}
                              {entry.archivedAt ? t("Aus dem Archiv holen") : t("Archivieren")}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              data-danger
                              onClick={() => {
                                setMenu(null);
                                setDeleting(entry);
                              }}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                              {t("Löschen …")}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {creating && (
        <CreateDialog
          request={creating}
          websiteLanguage={directory?.language ?? websiteLanguage}
          ai={directory?.ai}
          onOpenAgents={
            onOpenAgents
              ? () => {
                  setCreating(null);
                  onOpenAgents();
                }
              : undefined
          }
          onClose={() => setCreating(null)}
          onCreated={(id, options) => {
            setCreating(null);
            setOpenOptions(options);
            setOpenId(id);
          }}
        />
      )}
      {renaming && (
        <RenameDialog
          entry={renaming}
          onClose={() => setRenaming(null)}
          onDone={() => {
            setRenaming(null);
            toast(t("Der Titel wurde geändert."));
            void load();
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          entry={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            const name = deleting.title;
            setDeleting(null);
            toast(t("„{name}“ wurde gelöscht.", { name }));
            void load();
          }}
        />
      )}
    </div>
  );
}

/**
 * A dialog opens after React has applied `autoFocus`, and then hands the focus
 * to its close button. The field asks for the caret again once it is open.
 */
function useDialogField(select = false) {
  const id = useId();
  useEffect(() => {
    const field = document.getElementById(id) as HTMLInputElement | null;
    field?.focus({ preventScroll: true });
    if (select) field?.select();
  }, [id, select]);
  return id;
}

function RenameDialog({
  entry,
  onClose,
  onDone,
}: {
  entry: PresentationSummary;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = usePresentationText();
  const [title, setTitle] = useState(entry.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useDialogField(true);
  async function save() {
    setBusy(true);
    try {
      await api("/api/admin/presentations", { method: "PATCH", body: JSON.stringify({ id: entry.id, title }) });
      onDone();
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t("Präsentation umbenennen")}
      onClose={onClose}
      busy={busy}
      dirty={title !== entry.title}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" busy={busy} disabled={!title.trim()} onClick={() => void save()}>
            {t("Umbenennen")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label={t("Titel")} hint={t("Der Titel steht auch im Kopfblock der Präsentation.")}>
          <Input id={field} value={title} maxLength={140} autoFocus onChange={event => setTitle(event.target.value)} />
        </Field>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}

function DeleteDialog({
  entry,
  onClose,
  onDone,
}: {
  entry: PresentationSummary;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = usePresentationText();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useDialogField();
  async function remove() {
    setBusy(true);
    try {
      await api("/api/admin/presentations", { method: "DELETE", body: JSON.stringify({ id: entry.id, confirm }) });
      onDone();
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t("Präsentation löschen?")}
      description={t(
        "„{name}“ wird mit allen Versionen, Kommentaren und Teilen-Links endgültig gelöscht. Heruntergeladene Dateien bleiben erhalten.",
        { name: entry.title },
      )}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button
            variant="danger"
            busy={busy}
            disabled={confirm.trim() !== entry.title.trim()}
            onClick={() => void remove()}
          >
            {t("Endgültig löschen")}
          </Button>
        </>
      }
    >
      <Field label={t("Zur Bestätigung den Titel eingeben")}>
        <Input
          id={field}
          value={confirm}
          autoFocus
          onChange={event => setConfirm(event.target.value)}
          placeholder={entry.title}
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}
