"use client";

import { ArrowLeft, Download, History, LoaderCircle, Maximize2, MessageSquare, Share2, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Notice, api, errorMessage } from "../admin-ui";
import type { MediaAsset } from "@/lib/types";
import type { Person, PresentationView } from "@/lib/presentations/model";
import { useStudioBridge, type SaveAnswer, type StudioApi } from "@/components/presentations/studio-bridge";
import { menuKeys } from "./menu-keys";
import { CommentsPanel, ConflictDialog, MediaDialog, SharePanel, VersionsPanel, personHue, initials } from "./panels";
import { usePresentationText } from "./i18n";
import styles from "./presentations.module.css";

type Options = { present?: boolean; importFile?: File; export?: string };
type Panel = "comments" | "versions" | "share" | null;

const tab = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`).toLowerCase();

/** ASCII file names like the studio's own exports (umlauts spelled out); Chromium saved a name with umlauts as "download", without extension. */
function fileStem(title: string) {
  const map: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", Ä: "Ae", Ö: "Oe", Ü: "Ue" };
  return (
    title
      .replace(/[äöüßÄÖÜ]/g, char => map[char])
      .normalize("NFKD")
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .replace(/[\s-]+/g, "-")
      .slice(0, 60) || "Folie"
  );
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function json<T>(
  url: string,
  init?: RequestInit & { keepalive?: boolean },
): Promise<{ status: number; body: T }> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string; reason?: string };
  if (response.status === 401)
    throw new Error(
      "Ihre Sitzung ist abgelaufen. Bitte melden Sie sich in einem anderen Tab erneut an und speichern Sie dann.",
    );
  // A 409 is an answer only when it names its reason (merge conflict, old base, missing files); otherwise an error.
  if (!response.ok && !(response.status === 409 && body.reason))
    throw new Error(body.error || "Die Anfrage konnte nicht ausgeführt werden.");
  return { status: response.status, body };
}

export default function PresentationEditor({
  id,
  media,
  toast,
  options,
  onClose,
  onDirtyChange,
  onOpenAgents,
}: {
  id: string;
  media: MediaAsset[];
  toast: (message: string, error?: boolean) => void;
  options: Options;
  onClose: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onOpenAgents?: (anchor?: string) => void;
}) {
  const { t } = usePresentationText();
  const [data, setData] = useState<{ presentation: PresentationView; people: Person[]; me: Person } | null>(null);
  const [error, setError] = useState("");
  const [studioKey, setStudioKey] = useState(0);
  useEffect(() => {
    api<{ presentation: PresentationView; people: Person[]; me: Person }>(
      `/api/admin/presentations/item?id=${encodeURIComponent(id)}&people=1`,
    )
      .then(setData)
      .catch(problem => setError(errorMessage(problem, t)));
  }, [id, studioKey, t]);
  if (error)
    return (
      <div className={styles.page}>
        <Notice tone="error">{error}</Notice>
        <div>
          <Button onClick={onClose}>
            <ArrowLeft size={16} aria-hidden="true" />
            {t("Alle Präsentationen")}
          </Button>
        </div>
      </div>
    );
  if (!data)
    return (
      <p className={styles.loading} role="status" style={{ padding: 24 }}>
        <LoaderCircle className="cms-spin" size={20} aria-hidden="true" />
        {t("Präsentation wird geladen …")}
      </p>
    );
  return (
    <Editor
      key={studioKey}
      {...data}
      media={media}
      toast={toast}
      options={options}
      onClose={onClose}
      onDirtyChange={onDirtyChange}
      onOpenAgents={onOpenAgents}
      onReload={() => setStudioKey(key => key + 1)}
    />
  );
}

function Editor({
  presentation,
  people,
  me,
  media,
  toast,
  options,
  onClose,
  onDirtyChange,
  onOpenAgents,
  onReload,
}: {
  presentation: PresentationView;
  people: Person[];
  me: Person;
  media: MediaAsset[];
  toast: (message: string, error?: boolean) => void;
  options: Options;
  onClose: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onOpenAgents?: (anchor?: string) => void;
  onReload: () => void;
}) {
  const { t, when } = usePresentationText();
  const readonly = presentation.role === "view";
  const tabId = useRef(tab());
  const [picker, setPicker] = useState<((value: { data: string; alt: string } | null) => void) | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState("");
  const [title, setTitle] = useState(presentation.title);
  const [comments, setComments] = useState(presentation.comments);
  const done = useRef(false);
  const base = "/api/admin/presentations";
  const studioApi: StudioApi = useMemo(
    () => ({
      save: async body => (await json<SaveAnswer>(`${base}/item`, { method: "PUT", body: JSON.stringify(body) })).body,
      uploadAsset: async (name, data) => {
        await json(`${base}/asset`, { method: "POST", body: JSON.stringify({ id: presentation.id, name, data }) });
      },
      assets: async names =>
        (
          await json<{ assets: Record<string, string>; later?: string[] }>(
            `${base}/assets?id=${presentation.id}&names=${encodeURIComponent(names.join(","))}`,
          )
        ).body,
      item: async () =>
        (await json<{ presentation: PresentationView }>(`${base}/item?id=${presentation.id}`)).body.presentation,
      presence: async (body, keepalive) =>
        (
          await json<{ presence: []; revision: number; updatedBy: string }>(`${base}/presence`, {
            method: "POST",
            keepalive,
            body: JSON.stringify({ id: presentation.id, tab: tabId.current, ...body }),
          })
        ).body,
      pickImage: () => new Promise(resolve => setPicker(() => resolve)),
      thumbnail: async (data, revision) => {
        await json(base, {
          method: "PATCH",
          body: JSON.stringify({ id: presentation.id, thumbnail: { data, revision } }),
        });
      },
    }),
    [presentation.id],
  );
  // The studio's dialog "Mit KI" asks the page to open the AI connections or to export the offline file.
  const requests = useRef<{ agents?: (anchor?: string) => void; download?: () => void }>({});
  const bridge = useStudioBridge({
    presentation,
    api: studioApi,
    readonly,
    requests: {
      navigate: (_to, anchor) => requests.current.agents?.(anchor),
      download: () => requests.current.download?.(),
    },
  });
  useEffect(() => {
    onDirtyChange?.(bridge.dirty || bridge.state === "saving" || bridge.state === "pending");
  }, [bridge.dirty, bridge.state, onDirtyChange]);

  const runExport = useCallback(
    async (format: string) => {
      setMenu(false);
      if (format === "md" || format === "txt") {
        await bridge.flush();
        window.location.assign(`${base}/export?id=${presentation.id}&format=${format}`);
        return;
      }
      setBusy(format);
      try {
        if (format === "pdf") {
          await bridge.print();
          return;
        }
        if (format === "png") {
          const blob = await bridge.capture(bridge.slide.index, 1920);
          download(blob, `${fileStem(presentation.title)}-${bridge.slide.index + 1}.png`);
          return;
        }
        const file = await bridge.exportFile(format as "pptx" | "html");
        download(file.blob, file.name);
        toast(
          t("{name} wurde heruntergeladen ({size}).", {
            name: file.name,
            size: `${(file.blob.size / 1048576).toFixed(1)} MB`,
          }),
        );
      } catch (problem) {
        toast(
          t("Der Export ist fehlgeschlagen: {error}", {
            error: problem instanceof Error ? problem.message : String(problem),
          }),
          true,
        );
      } finally {
        setBusy("");
      }
    },
    [bridge, presentation.id, presentation.title, t, toast],
  );

  // Requests from the overview: import a PowerPoint file or download once the studio and its images are there.
  useEffect(() => {
    if (!bridge.ready || done.current) return;
    if (options.importFile) {
      done.current = true;
      void bridge.importPptx(options.importFile);
    } else if (options.export && bridge.assetsLoaded) {
      done.current = true;
      void runExport(options.export);
    }
  }, [bridge, bridge.ready, bridge.assetsLoaded, options.export, options.importFile, runExport]);

  /** Saves pending changes first; `then` closes the editor or opens another area of the CMS. */
  async function leave(then: () => void = onClose) {
    // Always ask the studio: a text that is still being typed is only known there until it is committed.
    if (bridge.ready && !readonly) {
      setBusy("leave");
      const saved = await bridge.flush();
      setBusy("");
      if (!saved && !window.confirm(t("Die letzten Änderungen konnten nicht gespeichert werden. Trotzdem schließen?")))
        return;
    }
    then();
  }
  requests.current = {
    agents: onOpenAgents ? anchor => void leave(() => onOpenAgents(anchor)) : undefined,
    download: () => void runExport("html"),
  };
  async function present() {
    try {
      await bridge.setEdit(false);
    } catch {
      /* not ready yet */
    }
    const element = bridge.frame.current;
    try {
      await element?.requestFullscreen?.();
    } catch {
      /* the browser refuses: present in the window */
    }
    element?.focus();
  }

  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest("[data-card-menu]")) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const others = bridge.presence.filter(person => person.person !== me.id);
  const status =
    bridge.state === "saving"
      ? t("Wird gespeichert …")
      : bridge.state === "pending"
        ? t("Ungespeicherte Änderungen")
        : bridge.state === "error"
          ? bridge.error
            ? t(bridge.error)
            : t("Speichern fehlgeschlagen")
          : bridge.state === "conflict"
            ? t("Gleichzeitige Änderung – bitte entscheiden")
            : readonly
              ? t("Nur ansehen")
              : t("Gespeichert {when}", { when: when(bridge.savedAt) });
  const editParam = readonly || options.present ? "" : "&edit=1";
  return (
    <div className={styles.editor}>
      <div className={styles.bar}>
        <button
          type="button"
          className={styles.barButton}
          onClick={() => void leave()}
          disabled={busy === "leave"}
          aria-label={t("Alle Präsentationen")}
          title={t("Alle Präsentationen")}
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div className={styles.titleBox}>
          <strong title={title}>{title}</strong>
          <span className={styles.status} data-state={bridge.state} role="status" aria-live="polite">
            {status}
          </span>
        </div>
        <div className={styles.barTools}>
          {others.length > 0 && (
            <div className={styles.people} aria-label={t("Gerade dabei")}>
              {others.slice(0, 5).map(person => (
                <span
                  key={person.person + person.at}
                  className={styles.avatar}
                  style={{ ["--hue" as string]: personHue(person.person) }}
                  data-editing={person.editing ? "" : undefined}
                  title={`${person.name}${person.slide ? ` · ${t("Folie {n}", { n: person.index + 1 })}` : ""} · ${when(person.at)}`}
                >
                  {initials(person.name)}
                </span>
              ))}
              {others.length > 5 && (
                <span className={styles.avatar} style={{ ["--hue" as string]: 220 }}>
                  +{others.length - 5}
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            className={styles.barButton}
            onClick={() => void present()}
            disabled={!bridge.ready}
            data-help="presentation-present"
          >
            <Maximize2 size={17} aria-hidden="true" />
            <span className={styles.barLabel}>{t("Präsentieren")}</span>
          </button>
          {!readonly && (
            <button
              type="button"
              className={styles.barButton}
              onClick={bridge.openAi}
              disabled={!bridge.ready}
              title={t("Mit KI erstellen oder überarbeiten")}
            >
              <Sparkles size={17} aria-hidden="true" />
              <span className={styles.barLabel}>{t("KI")}</span>
            </button>
          )}
          <button
            type="button"
            className={styles.barButton}
            aria-pressed={panel === "comments"}
            onClick={() => setPanel(panel === "comments" ? null : "comments")}
            data-help="presentation-comments"
          >
            <MessageSquare size={17} aria-hidden="true" />
            <span className={styles.barLabel}>{t("Kommentare")}</span>
            {comments > 0 && <span className={styles.dot}>{comments}</span>}
          </button>
          <button
            type="button"
            className={styles.barButton}
            aria-pressed={panel === "versions"}
            onClick={() => setPanel(panel === "versions" ? null : "versions")}
          >
            <History size={17} aria-hidden="true" />
            <span className={styles.barLabel}>{t("Versionen")}</span>
          </button>
          {presentation.role === "owner" && (
            <button
              type="button"
              className={styles.barButton}
              aria-pressed={panel === "share"}
              onClick={() => setPanel(panel === "share" ? null : "share")}
              data-help="presentation-share"
            >
              <Share2 size={17} aria-hidden="true" />
              <span className={styles.barLabel}>{t("Teilen")}</span>
            </button>
          )}
        </div>
        <div style={{ position: "relative" }} data-card-menu>
          <button
            type="button"
            className={styles.barButton}
            data-primary=""
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            disabled={!bridge.ready || Boolean(busy)}
            data-help="presentation-download"
          >
            {busy && busy !== "leave" ? (
              <LoaderCircle className="cms-spin" size={17} aria-hidden="true" />
            ) : (
              <Download size={17} aria-hidden="true" />
            )}
            <span className={styles.barLabel}>{t("Herunterladen")}</span>
          </button>
          {menu && (
            <div
              className={styles.menu}
              role="menu"
              data-help="presentation-download-menu"
              style={{ right: 0, top: "calc(100% + 6px)" }}
              onKeyDown={event => menuKeys(event, () => setMenu(false))}
            >
              <button type="button" role="menuitem" autoFocus onClick={() => void runExport("pdf")}>
                {t("PDF (Drucken → Als PDF speichern)")}
              </button>
              <button type="button" role="menuitem" onClick={() => void runExport("pptx")}>
                {t("PowerPoint (.pptx)")}
              </button>
              <button type="button" role="menuitem" onClick={() => void runExport("html")}>
                {t("Offline-Datei (.html, mit Studio)")}
              </button>
              <button type="button" role="menuitem" onClick={() => void runExport("png")}>
                {t("Diese Folie als Bild (.png)")}
              </button>
              <hr />
              <button type="button" role="menuitem" onClick={() => void runExport("md")}>
                {t("Folienskript (.md)")}
              </button>
              <button type="button" role="menuitem" onClick={() => void runExport("txt")}>
                {t("Folienskript (.txt)")}
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={styles.workspace}>
        <div
          className={styles.frameWrap}
          data-help="presentation-studio-frame"
          data-ready={bridge.ready && bridge.assetsLoaded ? "" : undefined}
        >
          {bridge.key && (
            <iframe
              ref={bridge.frame}
              className={styles.frame}
              title={t("Präsentations-Studio: {name}", { name: title })}
              src={`/api/presentations/studio/${presentation.id}?k=${bridge.key}${editParam}`}
              sandbox="allow-scripts allow-popups allow-modals allow-downloads"
              allow="fullscreen; clipboard-write"
              allowFullScreen
              data-presentation-frame=""
            />
          )}
          {!bridge.ready && (
            <div className={styles.frameLoading} role="status">
              <span>
                <LoaderCircle className="cms-spin" size={20} aria-hidden="true" /> {t("Studio wird geöffnet …")}
              </span>
            </div>
          )}
        </div>
        {panel === "comments" && (
          <CommentsPanel
            presentation={presentation}
            people={people}
            me={me}
            slide={bridge.slide}
            onGoTo={slideId => void bridge.goTo(slideId)}
            onCount={setComments}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "versions" && (
          <VersionsPanel
            presentation={presentation}
            readonly={readonly}
            revision={bridge.revision}
            flush={bridge.flush}
            onRestored={() => {
              toast(t("Die Version wurde wiederhergestellt. Der vorige Stand liegt ebenfalls in den Versionen."));
              onReload();
            }}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "share" && (
          <SharePanel
            presentation={presentation}
            people={people}
            me={me}
            onBrandChanged={() => {
              toast(t("Der Markenlook wurde geändert."));
              onReload();
            }}
            onTitle={setTitle}
            onClose={() => setPanel(null)}
          />
        )}
      </div>
      {bridge.conflict && (
        <ConflictDialog
          conflict={bridge.conflict}
          onResolve={async choices => {
            const answer = await bridge.resolve(choices);
            if (answer?.ok) toast(t("Die Änderungen wurden zusammengeführt."));
          }}
        />
      )}
      {picker && (
        <MediaDialog
          media={media}
          presentationId={presentation.id}
          onDone={value => {
            picker(value);
            setPicker(null);
          }}
        />
      )}
      {bridge.error && bridge.state === "error" && (
        <div style={{ position: "absolute", left: 16, bottom: 16, maxWidth: 420, zIndex: 5 }}>
          <Notice tone="error">{t(bridge.error)}</Notice>
        </div>
      )}
    </div>
  );
}
