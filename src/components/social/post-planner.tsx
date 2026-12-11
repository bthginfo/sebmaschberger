"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CircleHelp,
  Palette,
  ArrowRight,
  Check,
  ChevronLeft,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Instagram,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Unplug,
  Upload,
} from "lucide-react";
import {
  api,
  Button,
  Field,
  IconButton,
  Input,
  Modal,
  Notice,
  Select,
  Textarea,
  Toggle,
} from "@/components/admin/admin-ui";
import {
  effectiveDelivery,
  effectivePlatform,
  isReferenceSource,
  isUploadedSource,
  PLATFORM_IDS,
  PUBLICATION_LABELS,
  type ConnectionView,
  type PlannerWorkspace,
  type PublicationDraft,
  type PublicationPlatform,
  type PublicationRecord,
  type StudioPublicationSource,
} from "@/lib/social/publishing/model";
import { carouselItemsReady, MAX_CAROUSEL_ITEMS } from "@/lib/social/publishing/carousel";
import { buildReferenceSource } from "@/lib/social/publishing/reference";
import { plannerExport } from "@/lib/social/publishing/export";
import { platformGuide } from "@/lib/social/publishing/platforms";
import { formatPlannedTime, localWallTime, resolveWallTime } from "@/lib/social/publishing/time";
import type { SocialProject } from "@/lib/social/model";
import { downloadBlob, exportProgressText } from "@/lib/social/export";
import { CanvasPreview } from "./canvas-preview";
import { FinishedPostUpload, type UploadTarget } from "./finished-post-upload";
import { SocialWorkflowNav, type SocialNavigationGuard } from "./social-workflow-nav";
import { ConnectorSetup } from "./connector-setup";
import { PlannerBoard } from "./planner-board";
import { CONNECTOR_SPECS, connectorLinkSupported, type ConnectorPostOptions } from "@/lib/social/connectors/model";
import "@/styles/post-planner.css";
import { useAdminLanguage } from "@/components/admin/admin-language";

type Props = {
  initial: PlannerWorkspace;
  initialProjectId?: string;
  connectionRequest?: string;
  onDirtyChange: (dirty: boolean) => void;
  onOpenSource: (id: string) => void;
  onBack: () => void;
  onGuardReady?: (guard: SocialNavigationGuard | null) => void;
};
const uid = () => crypto.randomUUID();
const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const zones = [
  "Europe/Berlin",
  "Europe/Vienna",
  "Europe/Zurich",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "UTC",
];
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin";
const editable = (entry: PublicationRecord | null) =>
  !entry ||
  (entry.status !== "published" &&
    entry.status !== "awaiting_platform" &&
    !entry.lease &&
    !entry.process.publishStartedAt);
async function request<T>(path: string, body?: unknown) {
  const response = await api<{ ok: true; result: T }>(
    "/api/admin/social/" + path,
    body === undefined ? undefined : { method: "POST", body: JSON.stringify(body) },
  );
  return response.result;
}
function draftOf(entry: PublicationRecord): PublicationDraft {
  return {
    id: entry.id,
    source: entry.source,
    kind: entry.kind,
    slideIndex: entry.slideIndex,
    caption: entry.caption,
    altText: entry.altText,
    accountId: entry.accountId,
    scheduledAt: entry.scheduledAt,
    timeZone: entry.timeZone,
    ...(entry.carousel
      ? { carousel: true as const, ...(entry.carouselAltTexts ? { carouselAltTexts: entry.carouselAltTexts } : {}) }
      : {}),
    ...(entry.platform === undefined ? {} : { platform: entry.platform }),
    ...(entry.connectionMode ? { connectionMode: entry.connectionMode } : {}),
    ...(entry.delivery === undefined ? {} : { delivery: entry.delivery }),
    ...(entry.targetLabel === undefined ? {} : { targetLabel: entry.targetLabel }),
    ...(entry.providerOptions === undefined ? {} : { providerOptions: entry.providerOptions }),
  };
}
function newDraft(
  source: StudioPublicationSource,
  at: string | null = null,
  timeZone = zone(),
  platform: PublicationPlatform = "instagram",
): PublicationDraft {
  return {
    id: uid(),
    source,
    kind: source.kind === "reel" ? "reel" : "image",
    slideIndex: 0,
    caption: "",
    altText: "",
    accountId: null,
    scheduledAt: at,
    timeZone,
    platform,
    delivery: "manual",
    targetLabel: "",
  };
}

export function PostPlanner({
  initial,
  initialProjectId,
  connectionRequest,
  onDirtyChange,
  onOpenSource,
  onBack,
  onGuardReady,
}: Props) {
  const { t } = useAdminLanguage();
  const [previewIndex, setPreviewIndex] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  function composerUpload() {
    if (isBusy()) return;
    if (composerDirty && !window.confirm(t("Die noch nicht übernommenen Eingaben verwerfen und eine Datei wählen?")))
      return;
    setComposerOpen(false);
    setComposerTitle("");
    setComposerCaption("");
    setComposerUrl("");
    setUploadTarget({ id: uid(), baseRevision: 0, title: "" });
    setError("");
  }
  const [workspace, setWorkspace] = useState(initial),
    [calendarZone] = useState(zone),
    [brand, setBrand] = useState("all"),
    [channel, setChannel] = useState("all");
  const [draft, setDraft] = useState<PublicationDraft | null>(null),
    [saved, setSaved] = useState(""),
    [entry, setEntry] = useState<PublicationRecord | null>(null),
    [project, setProject] = useState<SocialProject | null>(null),
    [wall, setWall] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [conflict, setConflict] = useState(false),
    [approveOpen, setApproveOpen] = useState(false),
    [approvalChecked, setApprovalChecked] = useState(false),
    [setupOpen, setSetupOpen] = useState(false),
    [connectionEdit, setConnectionEdit] = useState<ConnectionView | null | undefined>(undefined);
  const [nativeDirty, setNativeDirty] = useState(false),
    [nativeBusy, setNativeBusy] = useState(false);
  const nativeReset = useRef<(() => void) | null>(null),
    nativeBusyRef = useRef(false);
  const registerNativeReset = useCallback((reset: (() => void) | null) => {
    nativeReset.current = reset;
  }, []);
  const updateNativeBusy = useCallback((value: boolean) => {
    nativeBusyRef.current = value;
    setNativeBusy(value);
  }, []);
  const [uploadTarget, setUploadTarget] = useState<UploadTarget | null>(null),
    [uploadDirty, setUploadDirty] = useState(false);
  const [connectionForm, setConnectionForm] = useState({
    id: uid(),
    label: "Mein Instagram",
    accountId: "",
    accessToken: "",
    expiresAt: "",
    confirmed: false,
  });
  const [composerOpen, setComposerOpen] = useState(false),
    [sourceMode, setSourceMode] = useState<"studio" | "note" | "post" | "reel">("studio"),
    [composerSource, setComposerSource] = useState(workspace.sources[0]?.projectId ?? ""),
    [composerChannel, setComposerChannel] = useState<PublicationPlatform>("instagram"),
    [composerTitle, setComposerTitle] = useState(""),
    [composerCaption, setComposerCaption] = useState(""),
    [composerUrl, setComposerUrl] = useState(""),
    [composerDay, setComposerDay] = useState<Date | undefined>();
  const [copyOpen, setCopyOpen] = useState(false),
    [copyChannel, setCopyChannel] = useState<PublicationPlatform>("instagram"),
    [copyTarget, setCopyTarget] = useState(""),
    [pendingLeave, setPendingLeave] = useState<{ action: () => void; secondary: boolean } | null>(null);
  const [progress, setProgress] = useState(""),
    abort = useRef<AbortController | null>(null),
    sequence = useRef(0),
    initialOpened = useRef(false),
    actions = useRef<() => void>(() => {}),
    draftRef = useRef<PublicationDraft | null>(null),
    savedRef = useRef(""),
    busyRef = useRef(""),
    navigationRef = useRef<SocialNavigationGuard>(() => {}),
    copyRequest = useRef<{ fingerprint: string; idempotencyKey: string; newId: string } | null>(null);
  const connectionDirty =
    connectionEdit !== undefined &&
    Boolean(
      connectionForm.accessToken ||
      connectionForm.confirmed ||
      connectionForm.label !== (connectionEdit?.label ?? "Mein Instagram") ||
      connectionForm.accountId !== (connectionEdit?.accountId ?? "") ||
      connectionForm.expiresAt !== (connectionEdit?.expiresAt ? localWallTime(connectionEdit.expiresAt, "UTC") : ""),
    );
  const composerDirty = composerOpen && Boolean(composerTitle || composerCaption || composerUrl),
    secondaryDirty = nativeDirty || connectionDirty || uploadDirty || composerDirty;
  const locked = Boolean(busy) || nativeBusy;
  const uploaded = Boolean(draft && isUploadedSource(draft.source)),
    reference = draft && isReferenceSource(draft.source) ? draft.source : null,
    studioSource = draft && !isUploadedSource(draft.source) && !isReferenceSource(draft.source) ? draft.source : null;
  const dirty = Boolean(draft && JSON.stringify(draft) !== saved),
    writable = editable(entry),
    choices = draft && wall ? resolveWallTime(wall, draft.timeZone) : [],
    timeInvalid = Boolean(wall && (!choices.length || !draft?.scheduledAt));
  const brands = [
    ...new Map(
      [...workspace.sources, ...workspace.entries.map(value => value.source)].map(source => [
        source.brandKey,
        source.brandLabel,
      ]),
    ).entries(),
  ];
  const connections = workspace.connections.filter(
      connection =>
        (!draft || connection.brandKey === draft.source.brandKey) &&
        (connection.platform ?? "instagram") === (draft ? effectivePlatform(draft) : "instagram"),
    ),
    selectedConnection = connections.find(connection => connection.id === draft?.accountId);
  const selectedPlatform = draft ? effectivePlatform(draft) : "instagram",
    manual = Boolean(draft && effectiveDelivery(draft) === "manual"),
    handoff = Boolean(draft && effectiveDelivery(draft) === "handoff"),
    selectedGuide = platformGuide(selectedPlatform),
    selectedSpec = selectedPlatform === "instagram" ? null : CONNECTOR_SPECS[selectedPlatform];
  const executable = Boolean(
      draft &&
      (!reference || draft.kind === "text") &&
      (selectedPlatform === "instagram" ? draft.kind !== "text" : selectedSpec?.formats.includes(draft.kind)),
    ),
    optionsReady =
      selectedPlatform !== "youtube" ||
      Boolean(draft?.providerOptions?.title?.trim() && typeof draft.providerOptions.madeForKids === "boolean");
  const filtered = useMemo(
    () =>
      workspace.entries.filter(
        item =>
          (brand === "all" || item.source.brandKey === brand) &&
          (channel === "all" || effectivePlatform(item) === channel),
      ),
    [workspace.entries, brand, channel],
  );
  draftRef.current = draft;
  savedRef.current = saved;
  function working(value: string) {
    busyRef.current = value;
    setBusy(value);
  }
  function isBusy() {
    return Boolean(busyRef.current || nativeBusyRef.current);
  }
  function replaceDraft(value: PublicationDraft | null) {
    draftRef.current = value;
    setDraft(value);
  }
  useEffect(() => {
    onDirtyChange(dirty || secondaryDirty || locked);
    return () => onDirtyChange(false);
  }, [dirty, secondaryDirty, locked, onDirtyChange]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.has("connect")) setSetupOpen(true);
    if (
      [query.get("connection_flow"), query.get("flow")].some(
        value => value && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value),
      )
    )
      setSetupOpen(true);
  }, []);
  useEffect(() => {
    if (connectionRequest) setSetupOpen(true);
  }, [connectionRequest]);
  useEffect(() => {
    onGuardReady?.(action => navigationRef.current(action));
    return () => onGuardReady?.(null);
  }, [onGuardReady]);
  useEffect(() => {
    if (!initialProjectId || initialOpened.current) return;
    initialOpened.current = true;
    const source = initial.sources.find(value => value.projectId === initialProjectId);
    if (source) void beginStudio(source);
    else
      setError(
        "Dieser Quellentwurf ist nicht mehr verfügbar. Wählen Sie einen anderen gespeicherten Entwurf oder legen Sie einen Textbeitrag an.",
      );
  }, [initialProjectId, initial.sources]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (draft && dirty && connectionEdit === undefined && !busy) actions.current();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [draft, dirty, connectionEdit, busy]);
  actions.current = () => void save();
  function message(reason: unknown) {
    setError(
      reason instanceof Error
        ? reason.message
        : "Der Vorgang konnte nicht abgeschlossen werden. Bitte erneut versuchen.",
    );
    if (reason && typeof reason === "object" && "status" in reason && reason.status === 409) setConflict(true);
  }
  function store(next: PublicationRecord) {
    if (entry?.id !== next.id) setPreviewIndex(0);
    const value = draftOf(next);
    setEntry(next);
    replaceDraft(value);
    savedRef.current = JSON.stringify(value);
    setSaved(savedRef.current);
    setWorkspace(previous => ({
      ...previous,
      entries: previous.entries.some(item => item.id === next.id)
        ? previous.entries.map(item => (item.id === next.id ? next : item))
        : [next, ...previous.entries],
    }));
    setWall(next.scheduledAt ? localWallTime(next.scheduledAt, next.timeZone) : "");
    setConflict(false);
    setCopyOpen(false);
  }
  function runGuard(action: () => void) {
    if (isBusy()) {
      setError("Bitte den laufenden Vorgang abschließen oder die Medienvorbereitung abbrechen.");
      return;
    }
    if (secondaryDirty || (draftRef.current && JSON.stringify(draftRef.current) !== savedRef.current)) {
      setPendingLeave({ action, secondary: secondaryDirty });
      return;
    }
    action();
  }
  navigationRef.current = runGuard;
  function clearEditor() {
    setPreviewIndex(0);
    replaceDraft(null);
    setProject(null);
    setEntry(null);
    setError("");
    savedRef.current = "";
    setSaved("");
    setCopyOpen(false);
  }
  function closeEditor() {
    runGuard(() => {
      clearEditor();
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(".planner-new-button")?.focus({ preventScroll: true }),
      );
    });
  }
  function openUpload(replace = false) {
    if (isBusy()) return;
    if (replace && (!entry || dirty || !writable)) {
      setError("Bitte zuerst die aktuellen Änderungen speichern, bevor Sie die Datei ersetzen.");
      return;
    }
    const open = () => {
      setError("");
      setUploadTarget({
        id: replace ? entry!.id : uid(),
        baseRevision: replace ? entry!.revision : 0,
        title: replace ? entry!.source.title : "",
      });
    };
    if (replace) open();
    else
      runGuard(() => {
        clearEditor();
        open();
      });
  }
  async function loadProject(source: StudioPublicationSource) {
    const response = await api<{ ok: true; result: { project: SocialProject } }>(
      "/api/admin/social/projects/" + encodeURIComponent(source.projectId),
    );
    return response.result.project;
  }
  async function beginStudio(source: StudioPublicationSource, day?: Date, platform: PublicationPlatform = "instagram") {
    const serial = ++sequence.current;
    working("load");
    setError("");
    setNotice("");
    setEntry(null);
    savedRef.current = "";
    setSaved("");
    setProject(null);
    const next = newDraft(source, null, calendarZone, platform);
    if (day) {
      const value = dateKey(day) + "T10:00";
      next.scheduledAt = resolveWallTime(value, next.timeZone)[0]?.instant ?? null;
      setWall(value);
    } else setWall("");
    replaceDraft(next);
    try {
      const loaded = await loadProject(source);
      if (serial !== sequence.current) return;
      setProject(loaded);
      replaceDraft({ ...next, caption: loaded.caption });
      if (initialProjectId === source.projectId && window.location.pathname === "/admin/social/planner") {
        const params = new URLSearchParams({ source: source.projectId });
        window.history.replaceState(null, "", "/admin/social/planner?" + params);
      }
    } catch (reason) {
      message(reason);
    } finally {
      if (serial === sequence.current) working("");
    }
  }
  function openComposer(day?: Date) {
    runGuard(() => {
      clearEditor();
      setComposerOpen(true);
      setComposerDay(day);
      setComposerChannel(channel === "all" ? "instagram" : (channel as PublicationPlatform));
      setComposerTitle("");
      setComposerCaption("");
      setComposerUrl("");
      setSourceMode(workspace.sources.length ? "studio" : "note");
      setComposerSource(workspace.sources[0]?.projectId ?? "");
    });
  }
  function closeComposer() {
    if (locked) return;
    if (composerDirty && !window.confirm(t("Die noch nicht übernommene Idee verwerfen?"))) return;
    setComposerOpen(false);
    setComposerTitle("");
    setComposerCaption("");
    setComposerUrl("");
  }
  async function createComposed() {
    if (isBusy()) return;
    if (sourceMode === "studio") {
      const source = workspace.sources.find(value => value.projectId === composerSource);
      if (!source) {
        setError("Bitte einen gespeicherten Entwurf auswählen.");
        return;
      }
      setComposerOpen(false);
      await beginStudio(source, composerDay, composerChannel);
      return;
    }
    working("new-reference");
    setError("");
    try {
      const source = await buildReferenceSource({
        title: composerTitle,
        brandKey: "default",
        brandLabel: workspace.sources[0]?.brandLabel || "Meine Marke",
        kind: sourceMode,
        url: sourceMode === "note" ? undefined : composerUrl,
      });
      const next: PublicationDraft = {
        id: uid(),
        source,
        kind: sourceMode === "note" ? "text" : sourceMode === "reel" ? "reel" : "image",
        slideIndex: 0,
        caption: composerCaption,
        altText: "",
        accountId: null,
        scheduledAt: null,
        timeZone: calendarZone,
        platform: composerChannel,
        delivery: "manual",
        targetLabel: "",
      };
      if (composerDay) {
        const value = dateKey(composerDay) + "T10:00";
        next.scheduledAt = resolveWallTime(value, next.timeZone)[0]?.instant ?? null;
        setWall(value);
      } else setWall("");
      replaceDraft(next);
      setEntry(null);
      setProject(null);
      savedRef.current = "";
      setSaved("");
      setComposerOpen(false);
      setComposerTitle("");
      setComposerCaption("");
      setComposerUrl("");
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  async function loadExisting(id: string) {
    const serial = ++sequence.current;
    working("load");
    setError("");
    setNotice("");
    try {
      const result = await request<{ entry: PublicationRecord; project: SocialProject | null }>("planner/" + id);
      if (serial !== sequence.current) return;
      store(result.entry);
      setProject(result.project);
    } catch (reason) {
      message(reason);
    } finally {
      if (serial === sequence.current) working("");
    }
  }
  function openExisting(id: string) {
    runGuard(() => void loadExisting(id));
  }
  async function changeSource(id: string) {
    const source = workspace.sources.find(value => value.projectId === id);
    if (!source || !draft || isBusy()) return;
    working("source");
    setError("");
    try {
      const loaded = await loadProject(source);
      setProject(loaded);
      replaceDraft({
        ...draft,
        source,
        kind: source.kind === "reel" ? "reel" : "image",
        slideIndex: 0,
        caption: loaded.caption,
      });
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  function patchOptions(value: Partial<ConnectorPostOptions>) {
    const next = { ...draftRef.current?.providerOptions, ...value };
    for (const key of Object.keys(next) as (keyof ConnectorPostOptions)[])
      if (next[key] === undefined) delete next[key];
    patch({ providerOptions: Object.keys(next).length ? next : undefined });
  }
  function discardSecondary() {
    nativeReset.current?.();
    setConnectionEdit(undefined);
    setConnectionForm(previous => ({ ...previous, accessToken: "" }));
    setUploadTarget(null);
    setUploadDirty(false);
    setComposerOpen(false);
    setComposerTitle("");
    setComposerCaption("");
    setComposerUrl("");
  }
  function patch(value: Partial<PublicationDraft>) {
    const current = draftRef.current;
    if (current && writable && !isBusy()) replaceDraft({ ...current, ...value });
  }
  function changeCarousel(enabled: boolean) {
    if (!draft) return;
    setPreviewIndex(0);
    patch({
      carousel: enabled ? true : undefined,
      carouselAltTexts: enabled
        ? Array.from(
            { length: draft.source.slides },
            (_, index) =>
              project?.slides[index]?.elements
                .filter(e => e.type === "text")
                .map(e => e.text)
                .join(" ")
                .slice(0, 1000) || "",
          )
        : undefined,
      slideIndex: 0,
      ...(enabled && effectiveDelivery(draft) !== "manual"
        ? {
            connectionMode: "native" as const,
            accountId: selectedConnection?.connectionMode === "native" ? draft.accountId : null,
          }
        : {}),
    });
  }
  function changeTime(value: string, nextZone = draft?.timeZone) {
    if (!draft || !nextZone) return;
    setWall(value);
    const resolved = value ? resolveWallTime(value, nextZone) : [];
    patch({ timeZone: nextZone, scheduledAt: resolved.length === 1 ? resolved[0].instant : null });
  }
  async function save(): Promise<boolean> {
    const submitted = draftRef.current;
    if (!submitted || isBusy() || timeInvalid || !writable) return false;
    working("save");
    setError("");
    try {
      const result = await request<PublicationRecord>("planner/save", {
        idempotencyKey: uid(),
        baseRevision: entry?.revision ?? 0,
        draft: submitted,
      });
      if (JSON.stringify(draftRef.current) !== JSON.stringify(submitted)) {
        setError("Es gibt weitere Änderungen. Bitte speichern Sie den aktuellen Stand erneut.");
        setEntry(result);
        return false;
      }
      store(result);
      setNotice("Planung gespeichert. Es wurde noch nichts veröffentlicht.");
      return true;
    } catch (reason) {
      message(reason);
      return false;
    } finally {
      working("");
    }
  }
  async function prepare() {
    if (!draft || !entry || !project || dirty || isBusy() || reference || draft.kind === "text") return;
    working("prepare");
    setError("");
    setProgress("Den gespeicherten Entwurf rendern …");
    const controller = new AbortController();
    abort.current = controller;
    try {
      const frozen = await request<{ entry: PublicationRecord; project: SocialProject | null }>("planner/" + entry.id);
      if (!frozen.project || frozen.entry.revision !== entry.revision)
        throw new Error("Die Planung wurde inzwischen geändert. Bitte neu laden.");
      const render = await import("@/lib/social/export");
      if (entry.carousel) {
        let current = entry;
        for (let index = 0; index < entry.source.slides; index++) {
          controller.signal.throwIfAborted();
          setProgress(t("Folie {0} von {1} rendern …", { 0: index + 1, 1: entry.source.slides }));
          const blob = await render.imageBlob(frozen.project, index, "jpeg");
          if (blob.size > 4 * 1024 * 1024)
            throw new Error(
              t("Folie {0} ist größer als 4 MB. Bitte die Bilder im Studio verkleinern.", { 0: index + 1 }),
            );
          current = await uploadPrepared(blob, current, index);
        }
        setNotice(
          "Alle Folien sind geprüft und privat gespeichert. Prüfen Sie die Reihenfolge und geben Sie anschließend den gesamten Beitrag frei.",
        );
        return;
      }
      let blob: Blob;
      if (entry.kind === "image") blob = await render.imageBlob(frozen.project, entry.slideIndex, "jpeg");
      else {
        const video = await render.videoBlob(frozen.project, {
          signal: controller.signal,
          onProgress: value => setProgress(value.label),
        });
        if (video.extension !== "mp4")
          throw new Error(
            "Dieser Browser hat WebM erzeugt. Für Instagram bitte in einem Browser mit H.264-MP4-Export vorbereiten oder ein fertiges MP4 hochladen.",
          );
        blob = video.blob;
      }
      if (controller.signal.aborted) return;
      if (blob.size > 4 * 1024 * 1024)
        throw new Error(
          "Die Datei ist größer als 4 MB. Exportieren Sie größere Originalmedien im Studio und planen Sie sie als Medien-Link.",
        );
      await uploadPrepared(blob, entry);
      setNotice("Diese Mediendatei wurde geprüft und privat gespeichert. Es wurde nichts veröffentlicht.");
    } catch (reason) {
      if (!controller.signal.aborted) message(reason);
    } finally {
      abort.current = null;
      working("");
      setProgress("");
    }
  }
  async function uploadPrepared(blob: Blob, current: PublicationRecord, slideIndex?: number) {
    const form = new FormData();
    form.set("id", current.id);
    form.set("baseRevision", String(current.revision));
    form.set("idempotencyKey", uid());
    form.set("file", new File([blob], current.kind === "image" ? "post.jpg" : "reel.mp4", { type: blob.type }));
    if (slideIndex !== undefined) form.set("slideIndex", String(slideIndex));
    setProgress(
      slideIndex === undefined
        ? "Medien prüfen und geschützt speichern …"
        : t("Folie {0} von {1} geschützt speichern …", { 0: slideIndex + 1, 1: current.source.slides }),
    );
    const result = await api<{ ok: true; result: PublicationRecord }>(
      "/api/admin/social/planner/" + (slideIndex === undefined ? "prepare" : "prepare-carousel-item"),
      { method: "POST", body: form, signal: abort.current?.signal },
    );
    store(result.result);
    return result.result;
  }
  async function uploadFile(file: File | undefined) {
    if (!file || !entry || dirty || isBusy()) return;
    working("prepare");
    setError("");
    try {
      if (file.size > 4 * 1024 * 1024)
        throw new Error("Bitte eine Datei bis 4 MB auswählen oder die Originaldatei als Medien-Link planen.");
      await uploadPrepared(file, entry);
    } catch (reason) {
      message(reason);
    } finally {
      working("");
      setProgress("");
    }
  }
  async function act(action: "approve" | "cancel" | "reconcile" | "complete" | "reopen") {
    if (!entry || isBusy() || dirty) return;
    if (
      action === "cancel" &&
      !window.confirm(
        t(
          "Noch nicht begonnene Veröffentlichungsschritte stoppen? Bereits an den Anbieter übergebene Beiträge werden dadurch nicht zurückgeholt.",
        ),
      )
    )
      return;
    working(action);
    setError("");
    try {
      const result = await request<PublicationRecord>("planner/" + action, {
        id: entry.id,
        baseRevision: entry.revision,
        idempotencyKey: uid(),
      });
      store(result);
      setApproveOpen(false);
      setApprovalChecked(false);
      setNotice(
        action === "complete"
          ? result.status === "awaiting_platform"
            ? "Von Ihnen als in TikTok veröffentlicht bestätigt. Keine öffentliche API-Bestätigung."
            : "Als von Ihnen veröffentlicht markiert. Es wurde nichts über eine API gesendet."
          : action === "reopen"
            ? "Die manuelle Planung ist wieder offen."
            : action === "approve"
              ? result.status === "scheduled"
                ? "Freigabe und Warteschlange bestätigt. Der Versand erfolgt zum geplanten Zeitpunkt."
                : "Freigabe gespeichert. Bitte den aktuellen Status beachten."
              : action === "cancel"
                ? "Die Planung wurde gestoppt."
                : "Der aktuelle Stand wurde geprüft.",
      );
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  async function copyPlan() {
    if (!entry || dirty || isBusy()) return;
    working("copy");
    setError("");
    const fingerprint = JSON.stringify({
      id: entry.id,
      revision: entry.revision,
      platform: copyChannel,
      target: copyTarget,
    });
    if (copyRequest.current?.fingerprint !== fingerprint)
      copyRequest.current = { fingerprint, idempotencyKey: uid(), newId: uid() };
    const key = copyRequest.current;
    try {
      const next = await request<PublicationRecord>("planner/copy", {
        id: entry.id,
        baseRevision: entry.revision,
        idempotencyKey: key.idempotencyKey,
        newId: key.newId,
        platform: copyChannel,
        targetLabel: copyTarget,
      });
      const result = await request<{ entry: PublicationRecord; project: SocialProject | null }>("planner/" + next.id);
      store(result.entry);
      setProject(result.project);
      copyRequest.current = null;
      setNotice("Eigene Kopie angelegt. Caption und Termin können Sie für diesen Kanal unabhängig ändern.");
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  function exportPlans(format: "text" | "csv" | "ics", entries = filtered) {
    try {
      const output = plannerExport(entries, format);
      downloadBlob(new Blob([output.content], { type: output.mimeType }), output.filename);
      setNotice("Export heruntergeladen. Es wurde nichts veröffentlicht.");
    } catch (reason) {
      message(reason);
    }
  }
  async function downloadMedia() {
    const media = draft?.carousel ? entry?.mediaItems?.find(item => item.slideIndex === previewIndex) : entry?.media;
    if (!entry || !media || isBusy()) return;
    working("download");
    setError("");
    try {
      const response = await fetch("/api/admin/social/planner/media/" + media.id, { credentials: "same-origin" });
      if (!response.ok) throw new Error("Die geschützte Datei konnte nicht geladen werden. Bitte erneut versuchen.");
      downloadBlob(
        await response.blob(),
        `${entry.id}${draft?.carousel ? "-" + (previewIndex + 1) : ""}.${media.kind === "image" ? "jpg" : "mp4"}`,
      );
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  async function downloadDesign() {
    if (!entry || !studioSource || dirty || isBusy()) return;
    working("design-download");
    setError("");
    const controller = new AbortController();
    abort.current = controller;
    try {
      const frozen = await request<{ entry: PublicationRecord; project: SocialProject | null }>("planner/" + entry.id);
      if (!frozen.project || frozen.entry.revision !== entry.revision)
        throw new Error("Die Planung wurde inzwischen geändert. Bitte den aktuellen Stand neu laden.");
      const render = await import("@/lib/social/export");
      await render.exportBundle([{ ...frozen.project, caption: entry.caption }], {
        signal: controller.signal,
        imageFormat: "png",
        includeVideo: entry.kind === "reel",
        filename: render.safeFilename(entry.source.title),
        onProgress: value => setProgress(value.label),
      });
      if (!controller.signal.aborted)
        setNotice(
          "Design mit Ihrer aktuellen Planungs-Caption heruntergeladen. Der Export wird nicht an eine Plattform gesendet.",
        );
    } catch (reason) {
      if (!controller.signal.aborted) message(reason);
    } finally {
      abort.current = null;
      working("");
      setProgress("");
    }
  }
  async function copyCaption() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.caption);
      setNotice("Caption kopiert.");
    } catch {
      setError("Die Zwischenablage ist nicht verfügbar. Markieren und kopieren Sie den Text im Caption-Feld.");
    }
  }
  async function reload() {
    if (isBusy()) return;
    if (dirty || secondaryDirty) {
      setError(
        "Bitte zuerst speichern oder die offenen Änderungen bewusst schließen. Ihr lokaler Stand bleibt erhalten.",
      );
      return;
    }
    working("reload");
    setError("");
    try {
      setWorkspace(await request<PlannerWorkspace>("planner"));
      if (entry) {
        const loaded = await request<{ entry: PublicationRecord; project: SocialProject | null }>(
          "planner/" + entry.id,
        );
        store(loaded.entry);
        setProject(loaded.project);
      }
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  function openConnection(value: ConnectionView | null) {
    if (isBusy()) return;
    {
      setConnectionEdit(value);
      setConnectionForm({
        id: value?.id ?? uid(),
        label: value?.label ?? "Mein Instagram",
        accountId: value?.accountId ?? "",
        accessToken: "",
        expiresAt: value?.expiresAt ? localWallTime(value.expiresAt, "UTC") : "",
        confirmed: false,
      });
      setError("");
    }
  }
  function closeConnection() {
    if (locked) return;
    if (connectionDirty && !window.confirm(t("Den noch nicht gespeicherten Zugang verwerfen?"))) return;
    setConnectionEdit(undefined);
    setConnectionForm(value => ({ ...value, accessToken: "" }));
  }
  function connectionChanged(value: ConnectionView) {
    setWorkspace(previous => ({
      ...previous,
      connections: previous.connections.some(item => item.id === value.id)
        ? previous.connections.map(item => (item.id === value.id ? value : item))
        : [...previous.connections, value],
    }));
  }
  async function refreshConnections() {
    try {
      const latest = await request<PlannerWorkspace>("planner");
      setWorkspace(latest);
      const current = entry && latest.entries.find(value => value.id === entry.id);
      if (current && current.revision !== entry?.revision) {
        if (dirty) setConflict(true);
        else store(current);
      }
    } catch {
      setError(
        "Der Zugang wurde gespeichert. Die Übersicht konnte gerade nicht aktualisiert werden. Bitte den aktuellen Stand erneut laden.",
      );
    }
  }
  async function saveConnection() {
    if (isBusy() || !connectionForm.confirmed) return;
    const expiry = resolveWallTime(connectionForm.expiresAt, "UTC");
    if (expiry.length !== 1) {
      setError("Bitte das tatsächliche Ablaufdatum und die Uhrzeit in UTC auswählen.");
      return;
    }
    working("connection-save");
    setError("");
    try {
      const value = await request<ConnectionView>("connections/save", {
        id: connectionForm.id,
        idempotencyKey: uid(),
        baseRevision: connectionEdit?.revision ?? 0,
        brandKey: "default",
        label: connectionForm.label,
        accountId: connectionForm.accountId,
        accessToken: connectionForm.accessToken,
        expiresAt: expiry[0].instant,
        permissionsConfirmed: true,
      });
      connectionChanged(value);
      await refreshConnections();
      setConnectionEdit(undefined);
      setConnectionForm(previous => ({ ...previous, accessToken: "" }));
      setNotice(
        "Zugang verschlüsselt gespeichert. Prüfen Sie jetzt die Kontoverbindung. Betroffene Beiträge brauchen danach eine neue Freigabe.",
      );
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  async function connectionAction(action: "check" | "disconnect", value: ConnectionView) {
    if (isBusy()) return;
    if (
      action === "disconnect" &&
      !window.confirm(t("Diese Verbindung trennen und bisherige Veröffentlichungsfreigaben stoppen?"))
    )
      return;
    working("connection-" + action);
    setError("");
    try {
      const checked = await request<ConnectionView>("connections/" + action, {
        id: value.id,
        baseRevision: value.revision,
        idempotencyKey: uid(),
      });
      connectionChanged(checked);
      await refreshConnections();
      if (checked.lastError) setError(checked.lastError);
      setNotice(action === "disconnect" ? "Die Verbindung wurde getrennt." : "Der Kontostatus wurde geprüft.");
    } catch (reason) {
      message(reason);
    } finally {
      working("");
    }
  }
  const canApprove = Boolean(
    entry &&
    draft &&
    !manual &&
    effectiveDelivery(draft) === (selectedSpec?.delivery ?? "automatic") &&
    executable &&
    optionsReady &&
    (draft.kind === "text" || (draft.carousel ? carouselItemsReady(entry) : entry.media)) &&
    entry.accountId &&
    entry.scheduledAt &&
    !entry.process.publishStartedAt &&
    ["draft", "prepared", "failed", "cancelled"].includes(entry.status) &&
    selectedConnection?.status === "connected" &&
    workspace.readiness.enabled &&
    workspace.readiness.queue &&
    workspace.readiness.media &&
    workspace.readiness.publicOrigin &&
    workspace.readiness.credentials !== false &&
    !dirty &&
    !locked,
  );
  function returnToStudio() {
    runGuard(() => {
      if (studioSource) onOpenSource(studioSource.projectId);
      else onBack();
    });
  }

  return (
    <div className="post-planner planner-product">
      <header className="planner-heading">
        <div>
          <SocialWorkflowNav
            current="planner"
            disabled={locked}
            onStudio={returnToStudio}
            onChannels={() => runGuard(() => setSetupOpen(true))}
          />
          <h1>{setupOpen ? t("Kanäle") : t("Post-Planer")}</h1>
          <p>
            {setupOpen
              ? t("Konten verbinden und bestehende Zugänge verwalten.")
              : t("Ihre Inhalte. Ihr Kalender. Alles an einem Ort.")}
          </p>
        </div>
        <div className="planner-heading-actions">
          {setupOpen ? (
            <Button
              disabled={locked}
              onClick={() =>
                runGuard(() => {
                  nativeReset.current?.();
                  setSetupOpen(false);
                })
              }
            >
              <ChevronLeft size={16} />
              {t("Zum Kalender")}
            </Button>
          ) : (
            <Button variant="primary" className="planner-new-button" disabled={locked} onClick={() => openComposer()}>
              <Plus size={17} />
              {t("Beitrag planen")}
            </Button>
          )}
          <IconButton label={t("Übersicht aktualisieren")} disabled={locked} onClick={() => void reload()}>
            <RefreshCw size={18} />
          </IconButton>
          <IconButton label={t("Hilfe zum Post-Planer")} onClick={() => setHelpOpen(true)}>
            <CircleHelp size={19} />
          </IconButton>
        </div>
      </header>
      {error && !draft && connectionEdit === undefined && !composerOpen && <Notice tone="error">{t(error)}</Notice>}
      {notice && !draft && <Notice tone="success">{t(notice)}</Notice>}
      <ConnectorSetup
        active={setupOpen}
        brands={[{ key: "default", label: workspace.sources[0]?.brandLabel || "Meine Website" }]}
        defaultBrand="default"
        disabled={Boolean(busy)}
        onDirtyChange={setNativeDirty}
        onBusyChange={updateNativeBusy}
        onResetReady={registerNativeReset}
        onChanged={refreshConnections}
        onGuard={runGuard}
        onClose={() => setSetupOpen(false)}
      />
      {setupOpen && (
        <details className="planner-legacy-setup">
          <summary>{t("Instagram · erweitertes Token-Setup")}</summary>
          <div className="planner-connections">
            <div>
              <h3>{t("Instagram-Zugänge")}</h3>
              <Button onClick={() => openConnection(null)} disabled={locked}>
                <Plus size={15} />
                {t("Zugang hinzufügen")}
              </Button>
            </div>
            {workspace.connections
              .filter(value => (value.platform ?? "instagram") === "instagram" && value.connectionMode !== "native")
              .map(value => (
                <article key={value.id}>
                  <div>
                    <Instagram size={20} />
                    <span>
                      <strong>{value.label}</strong>
                      <small>{value.username ? "@" + value.username : t("Kontoverbindung noch prüfen")}</small>
                    </span>
                    <b className={`planner-connection-status status-${value.status}`}>
                      {
                        (
                          {
                            connected: "Verbunden",
                            configured: "Zugang gespeichert",
                            expired: "Abgelaufen",
                            disconnected: "Getrennt",
                            unconfigured: "Nicht eingerichtet",
                          } as const
                        )[value.status]
                      }
                    </b>
                  </div>
                  {value.expiresAt && (
                    <p>
                      {t("Gültig bis") + " "}
                      {new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(
                        new Date(value.expiresAt),
                      )}
                    </p>
                  )}
                  {value.lastError && <p role="status">{value.lastError}</p>}
                  <footer>
                    <button
                      type="button"
                      disabled={locked || value.status === "disconnected"}
                      onClick={() => void connectionAction("check", value)}
                    >
                      <RefreshCw size={14} />
                      {t("Konto prüfen")}
                    </button>
                    <button type="button" disabled={locked} onClick={() => openConnection(value)}>
                      {t("Zugang ersetzen")}
                    </button>
                    <button
                      type="button"
                      disabled={locked || value.status === "disconnected"}
                      onClick={() => void connectionAction("disconnect", value)}
                    >
                      <Unplug size={14} />
                      {t("Trennen")}
                    </button>
                  </footer>
                </article>
              ))}
            <details>
              <summary>{t("Technische Voraussetzungen für den Versand")}</summary>
              {workspace.readiness.messages.map(value => (
                <p key={value}>{value}</p>
              ))}
              <p>
                {t(
                  "JPEG-Bilder und H.264-MP4 bis 4 MB. Freigaben gelten für genau einen Inhalt, eine Datei, ein Konto und einen Zeitpunkt. Die Warteschlange arbeitet auch bei geschlossenem Browser.",
                )}
              </p>
            </details>
          </div>
        </details>
      )}

      {!setupOpen && (
        <PlannerBoard
          entries={workspace.entries}
          connections={workspace.connections}
          brand={brand}
          brands={brands.map(([key, label]) => ({ key, label }))}
          onBrandChange={setBrand}
          onPlatformChange={setChannel}
          onOpen={openExisting}
          onCreate={day => openComposer(day ? new Date(day + "T12:00:00") : undefined)}
          onExport={exportPlans}
          onChannels={() => runGuard(() => setSetupOpen(true))}
          disabled={locked}
        />
      )}
      {composerOpen && (
        <Modal
          title={t("Was möchten Sie planen?")}
          description={t("Jeder Kanal bekommt eine eigene Planung. Text und Termin bleiben unabhängig bearbeitbar.")}
          onClose={closeComposer}
          footer={
            <>
              <Button disabled={locked} onClick={closeComposer}>
                {t("Abbrechen")}
              </Button>
              <Button
                variant="primary"
                busy={busy === "new-reference"}
                disabled={
                  locked ||
                  (sourceMode === "studio" && !composerSource) ||
                  (sourceMode !== "studio" && !composerTitle.trim()) ||
                  (sourceMode !== "studio" && sourceMode !== "note" && !composerUrl.trim())
                }
                onClick={() => void createComposed()}
              >
                <ArrowRight size={16} />
                {t("Weiter zur Planung")}
              </Button>
            </>
          }
        >
          {error && <Notice tone="error">{t(error)}</Notice>}
          <div className="planner-source-shortcuts">
            <button
              type="button"
              aria-pressed={sourceMode === "studio"}
              disabled={!workspace.sources.length || locked}
              onClick={() => setSourceMode("studio")}
            >
              <Palette size={21} />
              <strong>{t("Aus dem Studio")}</strong>
              <span>{t("Gespeichertes Design")}</span>
            </button>
            <button type="button" disabled={locked} onClick={composerUpload}>
              <Upload size={21} />
              <strong>{t("Datei hochladen")}</strong>
              <span>{t("Fertiges Bild oder MP4")}</span>
            </button>
            <button
              type="button"
              aria-pressed={sourceMode === "note"}
              disabled={locked}
              onClick={() => setSourceMode("note")}
            >
              <FileText size={21} />
              <strong>{t("Text oder Idee")}</strong>
              <span>{t("Zunächst vormerken")}</span>
            </button>
          </div>
          <Field label={t("Kanal")}>
            <Select
              value={composerChannel}
              disabled={locked}
              onChange={event => setComposerChannel(event.target.value as PublicationPlatform)}
            >
              {PLATFORM_IDS.map(id => (
                <option key={id} value={id}>
                  {platformGuide(id).label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("Inhalt")}>
            <Select
              value={sourceMode}
              disabled={locked}
              onChange={event => setSourceMode(event.target.value as typeof sourceMode)}
            >
              {workspace.sources.length > 0 && <option value="studio">{t("Design aus dem Studio")}</option>}
              <option value="note">{t("Text oder Idee")}</option>
              <option value="post">{t("Bild oder fertiger Beitrag als Link")}</option>
              <option value="reel">{t("Originalvideo als Link")}</option>
            </Select>
          </Field>
          {sourceMode === "studio" ? (
            <Field label={t("Studio-Design")}>
              <Select
                value={composerSource}
                disabled={locked}
                onChange={event => setComposerSource(event.target.value)}
              >
                {workspace.sources.map(source => (
                  <option key={source.projectId} value={source.projectId}>
                    {source.title} · {source.kind === "reel" ? "Reel" : "Post"}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <>
              <Field label={t("Titel der Planung")}>
                <Input
                  value={composerTitle}
                  maxLength={140}
                  disabled={locked}
                  onChange={event => setComposerTitle(event.target.value)}
                  placeholder={
                    sourceMode === "note"
                      ? t("Zum Beispiel: Einblick ins nächste Projekt")
                      : t("Zum Beispiel: Neues Video zur Produktidee")
                  }
                />
              </Field>
              {sourceMode !== "note" && (
                <Field
                  label={t("HTTPS-Link zur Originaldatei oder eigenen Ablage")}
                  hint={t(
                    "Wir merken uns nur den Link. Die Datei wird weder abgerufen noch zu einer Plattform hochgeladen.",
                  )}
                >
                  <Input
                    type="url"
                    value={composerUrl}
                    maxLength={2000}
                    disabled={locked}
                    onChange={event => setComposerUrl(event.target.value)}
                    placeholder="https://…"
                  />
                </Field>
              )}
              <Field label={t("Text oder erste Notizen")}>
                <Textarea
                  rows={4}
                  value={composerCaption}
                  maxLength={2200}
                  disabled={locked}
                  onChange={event => setComposerCaption(event.target.value)}
                />
              </Field>
            </>
          )}
          <p className="planner-hint">
            {t(
              "Fertige JPG-, PNG- oder MP4-Dateien bis 4 MB können Sie über „Beitrag hochladen“ privat ablegen. Größere Videos bleiben als Medien-Link in Ihrer eigenen Ablage.",
            )}
          </p>
        </Modal>
      )}
      {helpOpen && (
        <Modal title={t("Vom Entwurf zum Beitrag.")} onClose={() => setHelpOpen(false)}>
          <div className="planner-quick-help">
            <ol>
              <li>
                <strong>{t("Inhalt wählen")}</strong>
                <p>{t("Ein Design aus dem Studio, eine fertige Datei oder eine neue Textidee.")}</p>
              </li>
              <li>
                <strong>{t("Text & Termin ergänzen")}</strong>
                <p>
                  {t(
                    "Kanal wählen, Caption prüfen und Datum festlegen. Sie können die Planung zunächst als Entwurf speichern.",
                  )}
                </p>
              </li>
              <li>
                <strong>{t("Bewusst freigeben")}</strong>
                <p>
                  {t(
                    "Für automatisches Senden ein verbundenes Konto auswählen, die Medien vorbereiten und die Veröffentlichung freigeben. TikTok wird zur abschließenden Veröffentlichung an Ihre TikTok-Inbox übergeben.",
                  )}
                </p>
              </li>
            </ol>
            <details>
              <summary>{t("Was bedeuten die Statuswerte?")}</summary>
              <p>
                {t(
                  "Entwurf: noch in Arbeit. Freigegeben: Versand vorgemerkt. Geplant: von der Warteschlange übernommen. Veröffentlicht: vom Anbieter bestätigt. Manuelle Abschlüsse sind separat gekennzeichnet.",
                )}
              </p>
              <p>
                {t("Ein unklarer, bereits begonnener Versand wird zur Prüfung angehalten und nicht blind wiederholt.")}
              </p>
            </details>
            <Button
              onClick={() => {
                setHelpOpen(false);
                runGuard(() => setSetupOpen(true));
              }}
            >
              <Link2 size={16} />
              {t("Kanäle verwalten")}
            </Button>
          </div>
        </Modal>
      )}
      {draft && (
        <Modal
          title={entry ? t("Planung bearbeiten") : t("Neue Planung")}
          description={`${entry ? t(PUBLICATION_LABELS[entry.status]) + " · Version " + entry.revision : t("Noch nicht gespeichert")} · ${selectedGuide.label}`}
          wide
          onClose={closeEditor}
          footer={
            <div className="planner-editor-footer">
              <span>
                {dirty
                  ? t("Ungespeicherte Änderungen")
                  : entry
                    ? t("Planung gespeichert")
                    : t("Noch nicht gespeichert")}
              </span>
              <Button onClick={closeEditor} disabled={locked}>
                {t("Schließen")}
              </Button>
              {writable && (
                <Button
                  variant="primary"
                  busy={busy === "save"}
                  disabled={!dirty || locked || timeInvalid}
                  onClick={() => void save()}
                >
                  <Save size={16} />
                  {t("Planung speichern")}
                </Button>
              )}
            </div>
          }
        >
          {error && <Notice tone="error">{t(error)}</Notice>}
          {notice && <Notice tone="success">{t(notice)}</Notice>}
          {conflict && (
            <Button onClick={() => openExisting(draft.id)} disabled={locked}>
              <RefreshCw size={15} />
              {t("Aktuellen Stand laden")}
            </Button>
          )}
          <div className="planner-editor-layout">
            <div className="planner-editor-preview">
              {entry?.media && (!draft.carousel || entry.mediaItems?.some(item => item.slideIndex === previewIndex)) ? (
                <div className="planner-current-media">
                  {entry.media.kind === "image" ? (
                    <img
                      src={
                        "/api/admin/social/planner/media/" +
                        (draft.carousel
                          ? (entry.mediaItems?.find(item => item.slideIndex === previewIndex) ?? entry.media).id
                          : entry.media.id)
                      }
                      alt={
                        (draft.carousel ? draft.carouselAltTexts?.[previewIndex] : "") ||
                        draft.altText ||
                        t("Vorbereiteter Beitrag")
                      }
                    />
                  ) : (
                    <video
                      src={"/api/admin/social/planner/media/" + entry.media.id}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  )}
                </div>
              ) : reference ? (
                <div className="planner-reference-preview">
                  <FileText size={28} />
                  <strong>{reference.title}</strong>
                  <span>{reference.kind === "note" ? t("Text und Idee") : t("Originaldatei in eigener Ablage")}</span>
                  {reference.url && (
                    <a href={reference.url} target="_blank" rel="noopener noreferrer">
                      {t("Original öffnen") + " "}
                      <ExternalLink size={15} />
                    </a>
                  )}
                  <p>{draft.caption || t("Hier ist Platz für Ihren Beitrag.")}</p>
                </div>
              ) : uploaded && entry?.media ? (
                <div className="planner-upload-saved-preview">
                  {entry.media.kind === "image" ? (
                    <img
                      src={"/api/admin/social/planner/media/" + entry.media.id}
                      alt={draft.altText || t("Fertiger Beitrag")}
                    />
                  ) : (
                    <video src={"/api/admin/social/planner/media/" + entry.media.id} controls preload="metadata" />
                  )}
                  <strong>{t("Fertiger Beitrag")}</strong>
                  <span>{isUploadedSource(draft.source) && draft.source.filename}</span>
                  <small>
                    {entry.media.width} × {entry.media.height} px · {(entry.media.bytes / 1024 / 1024).toFixed(1)} MB
                  </small>
                </div>
              ) : project ? (
                <CanvasPreview
                  project={{
                    ...project,
                    slides: [project.slides[draft.carousel ? previewIndex : draft.slideIndex] || project.slides[0]],
                  }}
                  label={t("Eingefrorener Quellentwurf")}
                />
              ) : (
                <div className="planner-preview-loading" role="status">
                  <LoaderCircle size={22} />
                  {t("Quellentwurf laden …")}
                </div>
              )}
              {draft.carousel && (
                <>
                  <nav className="pp-carousel-slides" aria-label={t("Carousel-Folien prüfen")}>
                    {Array.from({ length: draft.source.slides }, (_, index) => (
                      <button
                        key={index}
                        type="button"
                        aria-label={"Folie " + (index + 1) + " anzeigen"}
                        aria-pressed={previewIndex === index}
                        onClick={() => setPreviewIndex(index)}
                      >
                        {index + 1}
                      </button>
                    ))}
                  </nav>
                  <p>
                    {entry?.mediaItems?.length ?? 0}
                    {" " + t("von") + " "}
                    {draft.source.slides}
                    {" " + t("Folien vorbereitet · ein gemeinsamer Beitrag.")}
                  </p>
                </>
              )}
              <p>
                {reference ? (
                  t(
                    "Text und Verweis bleiben in dieser Planung. Es wird kein Inhalt von der verlinkten Website geladen.",
                  )
                ) : uploaded ? (
                  t("Die geprüfte Datei bleibt unverändert gespeichert. Caption und Termin bearbeiten Sie daneben.")
                ) : (
                  <>
                    {t("Quelle:") + " "}
                    {draft.source.title}
                    {studioSource ? " · Version " + (studioSource.projectRevision || "Vorlage") : ""}
                    {t(". Änderungen im Studio verändern diesen gespeicherten Planungsstand nicht.")}
                  </>
                )}
              </p>
              {studioSource && (
                <Button
                  variant="quiet"
                  onClick={() => runGuard(() => onOpenSource(studioSource.projectId))}
                  disabled={locked}
                >
                  <ExternalLink size={15} />
                  {t("Im Studio bearbeiten")}
                </Button>
              )}
              {entry?.media &&
                (!draft.carousel || entry.mediaItems?.some(item => item.slideIndex === previewIndex)) && (
                  <div className="planner-prepared">
                    <h3>
                      <ShieldCheck size={16} />
                      {t("Geprüfte Datei")}
                    </h3>
                    <span>
                      {entry.media.mimeType === "image/jpeg" ? "JPEG" : "MP4"} · {entry.media.width} ×{" "}
                      {entry.media.height} px · {(entry.media.bytes / 1024 / 1024).toFixed(1)} MB
                    </span>
                    <Button onClick={() => void downloadMedia()} disabled={locked}>
                      <Download size={15} />
                      {t("Datei herunterladen")}
                    </Button>
                  </div>
                )}
            </div>
            <div className="planner-editor-fields">
              <Field
                label={draft.kind === "text" ? t("Beitragstext") : "Caption"}
                hint={t("{0} / 2.200 Zeichen im Planer. Die Grenzen des Zielkanals vor dem Veröffentlichen prüfen.", {
                  0: draft.caption.length,
                })}
              >
                <Textarea
                  rows={5}
                  maxLength={2200}
                  disabled={!writable || locked}
                  value={draft.caption}
                  onChange={event => patch({ caption: event.target.value })}
                />
              </Field>
              <div className="cms-form-grid">
                <Field label={t("Kanal")}>
                  <Select
                    value={selectedPlatform}
                    disabled={!writable || locked}
                    onChange={event =>
                      patch({
                        platform: event.target.value as PublicationPlatform,
                        delivery: "manual",
                        accountId: null,
                        connectionMode: undefined,
                        providerOptions: undefined,
                        carousel: undefined,
                        carouselAltTexts: undefined,
                      })
                    }
                  >
                    {PLATFORM_IDS.map(id => (
                      <option key={id} value={id}>
                        {platformGuide(id).label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("Veröffentlichung")}>
                  <Select
                    value={effectiveDelivery(draft)}
                    disabled={!writable || locked}
                    onChange={event =>
                      patch({
                        delivery: event.target.value as "manual" | "automatic" | "handoff",
                        accountId: null,
                        connectionMode: draft.carousel && event.target.value === "automatic" ? "native" : undefined,
                      })
                    }
                  >
                    <option value="manual">{t("Selbst veröffentlichen")}</option>
                    {executable && (
                      <option value={selectedSpec?.delivery ?? "automatic"}>
                        {selectedSpec?.delivery === "handoff"
                          ? t("TikTok · zur Inbox übergeben")
                          : selectedGuide.label + " · nach Freigabe senden"}
                      </option>
                    )}
                  </Select>
                </Field>
              </div>
              <details className="planner-channel-help">
                <summary>
                  {t("Hinweise zum Versand auf") + " "}
                  {selectedGuide.label}
                </summary>
                <p>
                  {manual
                    ? t(selectedGuide.manualHint)
                    : handoff
                      ? t(
                          "Nach Ihrer Freigabe wird das Video zum Termin an die TikTok-Inbox übergeben. Sie veröffentlichen abschließend in TikTok.",
                        )
                      : t(
                          "Erst eine ausdrückliche Freigabe mit geprüftem Konto, Inhalt und Termin startet den Versand.",
                        )}
                </p>
                <details>
                  <summary>
                    {t("Was ist bei") + " "}
                    {selectedGuide.label}
                    {" " + t("möglich?")}
                  </summary>
                  <p>{selectedSpec?.hint ?? selectedGuide.apiSummary}</p>
                  <p>
                    {selectedSpec
                      ? t("Unter „Kanäle verbinden“ eigene App, Konto und Ziel einrichten.")
                      : selectedGuide.connectionHint}
                  </p>
                  {selectedGuide.documentation.map(link => (
                    <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label} <ExternalLink size={13} />
                    </a>
                  ))}
                </details>
              </details>
              {manual ? (
                <Field
                  label={t("Zielkonto oder Kanalbezeichnung")}
                  hint={t(
                    "Zum Beispiel @IhrName, Ihre Unternehmensseite oder eine Pinterest-Pinnwand. Das ist eine Notiz, keine Kontoverbindung.",
                  )}
                >
                  <Input
                    value={draft.targetLabel ?? ""}
                    maxLength={100}
                    disabled={!writable || locked}
                    onChange={event => patch({ targetLabel: event.target.value })}
                  />
                </Field>
              ) : (
                <>
                  <Field label={selectedGuide.label + " · verbundenes Ziel"}>
                    <Select
                      value={draft.accountId || ""}
                      disabled={!writable || locked}
                      onChange={event =>
                        patch({
                          accountId: event.target.value || null,
                          connectionMode: connections.find(value => value.id === event.target.value)?.connectionMode,
                        })
                      }
                    >
                      <option value="">{t("Später auswählen")}</option>
                      {connections.map(value => (
                        <option
                          key={value.id}
                          value={value.id}
                          disabled={
                            value.status !== "connected" || Boolean(draft.carousel && value.connectionMode !== "native")
                          }
                        >
                          {value.label} · {value.status === "connected" ? t("verbunden") : t("noch nicht sendebereit")}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {!connections.length && (
                    <p className="planner-hint">
                      {t(
                        "Noch kein passendes Ziel verbunden. Unter „Kanäle verbinden“ einrichten; die Planung können Sie bereits speichern.",
                      )}
                    </p>
                  )}
                </>
              )}
              {studioSource && (
                <details className="planner-optional-fields">
                  <summary>{t("Design & Format")}</summary>
                  <Field label={t("Studio-Design")}>
                    <Select
                      value={studioSource.projectId}
                      disabled={!writable || locked}
                      onChange={event => void changeSource(event.target.value)}
                    >
                      {!workspace.sources.some(value => value.projectId === studioSource.projectId) && (
                        <option value={studioSource.projectId}>
                          {draft.source.title}
                          {" " + t("· eingefrorener Stand")}
                        </option>
                      )}
                      {workspace.sources.map(value => (
                        <option key={value.projectId} value={value.projectId}>
                          {value.title} · {value.kind === "reel" ? "Reel" : "Post"}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {writable &&
                    workspace.sources.some(
                      value =>
                        value.projectId === studioSource.projectId && value.snapshotHash !== draft.source.snapshotHash,
                    ) && (
                      <Button disabled={locked} onClick={() => void changeSource(studioSource.projectId)}>
                        <RefreshCw size={15} />
                        {t("Aktuellen Quellstand übernehmen")}
                      </Button>
                    )}
                  <div className="cms-form-grid">
                    <Field label="Format">
                      <Select
                        value={draft.kind}
                        disabled={!writable || locked}
                        onChange={event =>
                          patch({
                            kind: event.target.value as "image" | "reel",
                            slideIndex: 0,
                            carousel: undefined,
                            carouselAltTexts: undefined,
                          })
                        }
                      >
                        <option value="image">{t("Einzelbild")}</option>
                        {studioSource.kind === "reel" && <option value="reel">{t("Reel · gesamte Timeline")}</option>}
                      </Select>
                    </Field>
                    {draft.kind === "image" &&
                      selectedPlatform === "instagram" &&
                      draft.source.slides >= 2 &&
                      draft.source.slides <= MAX_CAROUSEL_ITEMS && (
                        <Field label={t("Beitragsformat")}>
                          <Select
                            value={draft.carousel ? "carousel" : "single"}
                            disabled={!writable || locked}
                            onChange={event => changeCarousel(event.target.value === "carousel")}
                          >
                            <option value="single">{t("Einzelbild")}</option>
                            <option value="carousel">
                              {t("Carousel · alle") + " "}
                              {draft.source.slides}
                              {" " + t("Folien")}
                            </option>
                          </Select>
                        </Field>
                      )}
                    {draft.kind === "image" && !draft.carousel && (
                      <Field label={t("Folie")}>
                        <Select
                          value={draft.slideIndex}
                          disabled={!writable || locked}
                          onChange={event => patch({ slideIndex: Number(event.target.value) })}
                        >
                          {Array.from({ length: draft.source.slides }, (_, index) => (
                            <option key={index} value={index}>
                              Slide {index + 1}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    )}
                  </div>
                </details>
              )}
              {uploaded && (
                <section className="planner-upload-source">
                  <h3>
                    {t("Fertiger") + " "}
                    {draft.kind === "reel" ? t("MP4-Beitrag") : t("Bildbeitrag")}
                  </h3>
                  <p>
                    {t(
                      "Die Datei ist privat gespeichert und geprüft. Der Planer nimmt JPEG und H.264-MP4 bis 4 MB an. Die Eignung für den gewählten Anbieter wird vor der Freigabe zusätzlich geprüft.",
                    )}
                  </p>
                  <Button disabled={!writable || dirty || locked} onClick={() => openUpload(true)}>
                    <Upload size={15} />
                    {t("Datei ersetzen")}
                  </Button>
                  {dirty && <p>{t("Vor dem Ersetzen bitte Änderungen speichern.")}</p>}
                </section>
              )}
              {draft.kind === "image" && draft.carousel && draft.carouselAltTexts ? (
                <details className="pp-carousel-alt">
                  <summary>
                    {t("Bildbeschreibungen für") + " "}
                    {draft.source.slides}
                    {" " + t("Folien")}
                  </summary>
                  <p>
                    {t("Beschreiben Sie die Aussage jeder Folie. Das hilft Menschen, die einen Screenreader nutzen.")}
                  </p>
                  {draft.carouselAltTexts.map((text, index) => (
                    <Field key={index} label={"Folie " + (index + 1)}>
                      <Textarea
                        rows={2}
                        maxLength={1000}
                        value={text}
                        disabled={!writable || locked}
                        onChange={event =>
                          patch({
                            carouselAltTexts: draft.carouselAltTexts!.map((value, i) =>
                              i === index ? event.target.value : value,
                            ),
                          })
                        }
                      />
                    </Field>
                  ))}
                </details>
              ) : (
                draft.kind === "image" && (
                  <details className="planner-optional-fields">
                    <summary>{t("Bildbeschreibung")}</summary>
                    <Field
                      label={t("Bildbeschreibung")}
                      hint={t(
                        "Beschreiben Sie den wesentlichen Bildinhalt. Die Zielplattform kann andere Textgrenzen haben.",
                      )}
                    >
                      <Textarea
                        rows={2}
                        maxLength={1000}
                        value={draft.altText}
                        disabled={!writable || locked}
                        onChange={event => patch({ altText: event.target.value })}
                      />
                    </Field>
                  </details>
                )
              )}
              {!manual && selectedSpec && (
                <section className="planner-provider-options">
                  <h3>
                    {selectedGuide.label}
                    {" " + t("· Beitragsangaben")}
                  </h3>
                  {["youtube", "pinterest"].includes(selectedPlatform) && (
                    <Field label={selectedPlatform === "youtube" ? t("Videotitel · erforderlich") : t("Pin-Titel")}>
                      <Input
                        value={draft.providerOptions?.title ?? ""}
                        maxLength={100}
                        disabled={!writable || locked}
                        onChange={event => patchOptions({ title: event.target.value || undefined })}
                      />
                    </Field>
                  )}
                  {selectedPlatform === "youtube" && (
                    <>
                      <Field
                        label={t("Ist dieses Video speziell für Kinder bestimmt?")}
                        hint={t("Wählen Sie ausdrücklich eine Antwort. Diese Angabe wird an YouTube übergeben.")}
                      >
                        <Select
                          value={
                            draft.providerOptions?.madeForKids === undefined
                              ? ""
                              : String(draft.providerOptions.madeForKids)
                          }
                          disabled={!writable || locked}
                          onChange={event =>
                            patchOptions({
                              madeForKids: event.target.value === "" ? undefined : event.target.value === "true",
                            })
                          }
                        >
                          <option value="">{t("Bitte ausdrücklich auswählen …")}</option>
                          <option value="false">{t("Nein, nicht speziell für Kinder")}</option>
                          <option value="true">{t("Ja, speziell für Kinder")}</option>
                        </Select>
                      </Field>
                      <Field label={t("YouTube-Kategorie-ID · optional")}>
                        <Input
                          value={draft.providerOptions?.categoryId ?? ""}
                          inputMode="numeric"
                          pattern="[0-9]{1,3}"
                          maxLength={3}
                          disabled={!writable || locked}
                          onChange={event => patchOptions({ categoryId: event.target.value || undefined })}
                        />
                      </Field>
                      <p>
                        {t(
                          "Der Upload wird privat vorbereitet. Die Freigabe gilt für den gewählten Veröffentlichungszeitpunkt und diese Zielgruppenangabe.",
                        )}
                      </p>
                    </>
                  )}
                  {connectorLinkSupported(selectedPlatform, draft.kind) && (
                    <Field
                      label={t("Ziel-Link · optional")}
                      hint={t("Eine HTTPS-Adresse zum Beitrag. Dieser Link wird nicht als Mediendatei geladen.")}
                    >
                      <Input
                        type="url"
                        value={draft.providerOptions?.link ?? ""}
                        maxLength={2048}
                        disabled={!writable || locked}
                        onChange={event => patchOptions({ link: event.target.value || undefined })}
                      />
                    </Field>
                  )}
                  {handoff && (
                    <p>
                      {t(
                        "Caption, Musik, Sichtbarkeit und Veröffentlichung prüfen und bestätigen Sie später in TikTok. Die Übergabe ist noch keine öffentliche Veröffentlichung.",
                      )}
                    </p>
                  )}
                </section>
              )}
              <div className="cms-form-grid">
                <Field label={t("Datum und Uhrzeit")}>
                  <Input
                    type="datetime-local"
                    value={wall}
                    disabled={!writable || locked}
                    onChange={event => changeTime(event.target.value)}
                  />
                </Field>
                <Field label={t("Zeitzone")}>
                  <Select
                    value={draft.timeZone}
                    disabled={!writable || locked}
                    onChange={event => changeTime(wall, event.target.value)}
                  >
                    {[...new Set([draft.timeZone, ...zones])].map(value => (
                      <option key={value}>{value}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              {wall && choices.length === 0 && (
                <Notice tone="error">
                  {t(
                    "Diese Ortszeit ist ungültig oder liegt in einer Zeitumstellung. Bitte eine andere Uhrzeit wählen.",
                  )}
                </Notice>
              )}
              {choices.length > 1 && (
                <Field label={t("Diese Uhrzeit kommt zweimal vor. Welcher Zeitpunkt ist gemeint?")}>
                  <Select
                    value={draft.scheduledAt || ""}
                    onChange={event => patch({ scheduledAt: event.target.value || null })}
                    disabled={!writable || locked}
                  >
                    <option value="">{t("UTC-Abstand ausdrücklich wählen")}</option>
                    {choices.map(value => (
                      <option key={value.instant} value={value.instant}>
                        {value.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {draft.scheduledAt && (
                <p className="planner-hint">
                  <Clock3 size={14} />
                  {formatPlannedTime(draft.scheduledAt, draft.timeZone)}
                </p>
              )}
              {studioSource && !manual && (
                <section className="planner-media-actions">
                  <h3>{t("Die tatsächliche Datei vorbereiten.")}</h3>
                  <p>
                    {draft.kind === "image"
                      ? t(
                          "Das Studio rendert die gewählte Slide als JPEG. Transparente Flächen erhalten einen weißen Hintergrund. Es wird nicht automatisch beschnitten.",
                        )
                      : t(
                          "Das Studio rendert die gesamte Timeline als H.264-MP4, wenn Ihr Browser das unterstützt. WebM wird nicht an den Anbieter gesendet.",
                        )}
                    {" " + t("Maximal 4 MB.")}
                  </p>
                  <div>
                    <Button
                      onClick={() => void prepare()}
                      disabled={!entry || dirty || !writable || locked || !project}
                    >
                      <ImageIcon size={15} />
                      {entry?.media ? t("Medien neu vorbereiten") : t("Aus Studio vorbereiten")}
                    </Button>
                    <label
                      className={`cms-button${!entry || dirty || !writable || locked ? " planner-upload-disabled" : ""}`}
                    >
                      {t("Eigene Datei wählen")}
                      <input
                        type="file"
                        accept={draft.kind === "image" ? "image/jpeg,image/png,image/webp" : "video/mp4"}
                        disabled={!entry || dirty || !writable || locked}
                        onChange={event => {
                          void uploadFile(event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {(!entry || dirty) && <p className="planner-hint">{t("Bitte zuerst die Planung speichern.")}</p>}
                  {busy === "prepare" && (
                    <p className="planner-progress" role="status">
                      <LoaderCircle size={16} className="cms-spin" />
                      {exportProgressText(progress, t)}
                      {abort.current && (
                        <button type="button" onClick={() => abort.current?.abort()}>
                          {t("Abbrechen")}
                        </button>
                      )}
                    </p>
                  )}
                </section>
              )}
              <details className="planner-handoff">
                <summary>{t("Weitere Aktionen & Export")}</summary>
                {busy === "design-download" && (
                  <p className="planner-progress" role="status">
                    <LoaderCircle size={16} className="cms-spin" />
                    {exportProgressText(progress, t) || t("Design exportieren …")}
                    <button type="button" onClick={() => abort.current?.abort()}>
                      {t("Abbrechen")}
                    </button>
                  </p>
                )}
                <div>
                  <Button onClick={() => void copyCaption()} disabled={locked}>
                    <Copy size={15} />
                    {t("Text kopieren")}
                  </Button>
                  {studioSource && entry && (
                    <Button
                      disabled={dirty || locked}
                      busy={busy === "design-download"}
                      onClick={() => void downloadDesign()}
                    >
                      <Download size={15} />
                      {t("Design herunterladen")}
                    </Button>
                  )}
                  {entry && (
                    <Button disabled={dirty || locked} onClick={() => exportPlans("text", [entry])}>
                      <Download size={15} />
                      {t("Planung exportieren")}
                    </Button>
                  )}
                  {entry && !uploaded && (
                    <Button
                      disabled={dirty || locked}
                      onClick={() => {
                        setCopyChannel(selectedPlatform);
                        setCopyTarget("");
                        setCopyOpen(!copyOpen);
                      }}
                      aria-expanded={copyOpen}
                    >
                      <Copy size={15} />
                      {t("Für weiteren Kanal kopieren")}
                    </Button>
                  )}
                </div>
                {uploaded && (
                  <p>
                    {t(
                      "Eine eigene Planung für einen anderen Kanal legen Sie mit einem erneuten Upload an. So bleibt jede Datei ihrem geprüften Stand zugeordnet.",
                    )}
                  </p>
                )}
                {copyOpen && (
                  <div className="planner-copy-fields">
                    <Field label={t("Kanal der Kopie")}>
                      <Select
                        value={copyChannel}
                        onChange={event => setCopyChannel(event.target.value as PublicationPlatform)}
                        disabled={locked}
                      >
                        {PLATFORM_IDS.map(id => (
                          <option key={id} value={id}>
                            {platformGuide(id).label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t("Zielkonto der Kopie")}>
                      <Input
                        value={copyTarget}
                        maxLength={100}
                        disabled={locked}
                        onChange={event => setCopyTarget(event.target.value)}
                      />
                    </Field>
                    <Button disabled={dirty || locked} busy={busy === "copy"} onClick={() => void copyPlan()}>
                      {t("Eigene Kopie anlegen")}
                    </Button>
                    <p>
                      {t("Die Kopie bekommt keinen Termin und keine Versandfreigabe. Das Original bleibt unverändert.")}
                    </p>
                  </div>
                )}
              </details>
              {entry &&
                (manual ? (
                  <section className="planner-send-actions">
                    <h3>
                      {entry.status === "manual_completed"
                        ? t("Von Ihnen als veröffentlicht markiert.")
                        : t("Veröffentlichen Sie den Beitrag selbst.")}
                    </h3>
                    {entry.status === "manual_completed" ? (
                      <>
                        <p>
                          {entry.manualCompletion?.at &&
                            new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(
                              new Date(entry.manualCompletion.at),
                            )}
                          {" " + t("· Manueller Abschluss, keine API-Bestätigung.")}
                        </p>
                        <Button disabled={dirty || locked} onClick={() => void act("reopen")}>
                          <RefreshCw size={15} />
                          {t("Wieder als offen markieren")}
                        </Button>
                      </>
                    ) : (
                      <>
                        <p>
                          {t("Text und Medien in") + " "}
                          {selectedGuide.label}
                          {" " +
                            t(
                              "prüfen und dort veröffentlichen. Erst danach den Beitrag hier abschließen. Der Termin löst keinen Versand aus.",
                            )}
                        </p>
                        <Button disabled={dirty || locked} onClick={() => void act("complete")}>
                          <Check size={16} />
                          {t("Als von mir veröffentlicht markieren")}
                        </Button>
                        {dirty && <p>{t("Bitte zuerst die Änderungen speichern.")}</p>}
                      </>
                    )}
                  </section>
                ) : entry.status === "awaiting_platform" ? (
                  <section className="planner-send-actions planner-handoff-receipt">
                    <h3>{t("An die TikTok-Inbox übergeben.")}</h3>
                    <p>
                      {t(
                        "Die Upload-Übergabe wurde bestätigt. Öffnen Sie TikTok, prüfen Sie Caption, Musik und Sichtbarkeit und schließen Sie die Veröffentlichung dort ab. Dies ist keine Bestätigung einer öffentlichen Veröffentlichung.",
                      )}
                    </p>
                    {entry.manualCompletion ? (
                      <p>
                        {t("Von Ihnen am") + " "}
                        {new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(
                          new Date(entry.manualCompletion.at),
                        )}
                        {" " + t("als in TikTok veröffentlicht bestätigt. Keine öffentliche API-Bestätigung.")}
                      </p>
                    ) : (
                      <Button disabled={locked || dirty} onClick={() => void act("complete")}>
                        <Check size={16} />
                        {t("In TikTok selbst veröffentlicht bestätigen")}
                      </Button>
                    )}
                  </section>
                ) : (
                  <section className="planner-send-actions">
                    <h3>
                      {entry.status === "published"
                        ? t("Von {0} bestätigt.", { 0: selectedGuide.label })
                        : handoff
                          ? t("Sie geben die TikTok-Übergabe frei.")
                          : t("Sie geben den Versand frei.")}
                    </h3>
                    {entry.process.lastError && (
                      <Notice tone={entry.status === "failed" ? "error" : "info"}>{entry.process.lastError}</Notice>
                    )}
                    {entry.status === "published" ? (
                      <p>
                        {t("Bestätigt am") + " "}
                        {entry.process.confirmedAt &&
                          new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(
                            new Date(entry.process.confirmedAt),
                          )}
                        {t(". Dieser Veröffentlichungsversuch bleibt unverändert erhalten.")}
                      </p>
                    ) : (
                      <>
                        <p>
                          {handoff
                            ? t(
                                "Die Freigabe startet zum Termin die Übergabe in Ihre TikTok-Inbox. Die öffentliche Veröffentlichung schließen Sie selbst in TikTok ab.",
                              )
                            : t(
                                "Ein Termin allein sendet nichts. Ein geprüftes Zielkonto, geeigneter Inhalt und die eingerichtete Warteschlange sind nötig. Änderungen heben eine bisherige Freigabe auf.",
                              )}
                        </p>
                        <div>
                          {entry.status === "needs_review" && !entry.process.publishStartedAt && (
                            <Button disabled={dirty || locked || !writable} onClick={() => void save()}>
                              <RefreshCw size={15} />
                              {t("Als Entwurf neu prüfen")}
                            </Button>
                          )}
                          <Button
                            variant="primary"
                            disabled={!canApprove}
                            onClick={() => {
                              setApproveOpen(true);
                              setApprovalChecked(false);
                            }}
                          >
                            <ShieldCheck size={16} />
                            {t("Freigabe prüfen")}
                          </Button>
                          {entry.status === "scheduling" && entry.approval && (
                            <Button disabled={dirty || locked} onClick={() => void act("reconcile")}>
                              <RefreshCw size={15} />
                              {t("Queue erneut vormerken")}
                            </Button>
                          )}
                          {entry.status === "needs_review" && entry.process.publishStartedAt && (
                            <Button disabled={dirty || locked} onClick={() => void act("reconcile")}>
                              <RefreshCw size={15} />
                              {selectedGuide.label}
                              {t("-Status prüfen")}
                            </Button>
                          )}
                          {!["draft", "cancelled", "published", "manual_planned", "manual_completed"].includes(
                            entry.status,
                          ) && (
                            <Button
                              disabled={dirty || locked || Boolean(entry.process.publishStartedAt)}
                              onClick={() => void act("cancel")}
                            >
                              {t("Planung stoppen")}
                            </Button>
                          )}
                        </div>
                        {!canApprove && (
                          <p className="planner-hint">
                            {dirty
                              ? t("Zuerst die Änderungen speichern.")
                              : !executable
                                ? t(
                                    "Dieses Format wird für den gewählten Kanal manuell geplant. Verlinkte Medien werden nicht geladen.",
                                  )
                                : !optionsReady
                                  ? t("Bitte Videotitel und die ausdrückliche YouTube-Zielgruppenangabe ergänzen.")
                                  : !workspace.readiness.enabled ||
                                      !workspace.readiness.queue ||
                                      !workspace.readiness.media ||
                                      !workspace.readiness.publicOrigin ||
                                      workspace.readiness.credentials === false
                                    ? t("Der Versand ist noch nicht vollständig eingerichtet.")
                                    : draft.carousel && !carouselItemsReady(entry)
                                      ? t("Bitte alle Carousel-Folien vorbereiten und die Reihenfolge prüfen.")
                                      : draft.kind !== "text" && !entry.media
                                        ? t("Bitte die tatsächlichen Medien vorbereiten.")
                                        : selectedConnection?.status !== "connected"
                                          ? t("Bitte ein verbundenes Zielkonto für diesen Kanal auswählen.")
                                          : !entry.scheduledAt
                                            ? t("Bitte Datum, Uhrzeit und Zeitzone festlegen.")
                                            : entry.process.publishStartedAt
                                              ? t(
                                                  "Dieser bereits begonnene Versuch muss zuerst geprüft werden. Er wird nicht wiederholt.",
                                                )
                                              : t(
                                                  "Diese Planung ist bereits freigegeben oder muss bewusst neu vorbereitet werden.",
                                                )}
                          </p>
                        )}
                      </>
                    )}
                  </section>
                ))}
            </div>
          </div>
        </Modal>
      )}
      {uploadTarget && (
        <FinishedPostUpload
          target={uploadTarget}
          onDirtyChange={setUploadDirty}
          onClose={() => {
            setUploadTarget(null);
            setUploadDirty(false);
          }}
          onStored={next => {
            store(next);
            setProject(null);
            setUploadTarget(null);
            setUploadDirty(false);
            setError("");
            setNotice(
              "Datei geprüft und privat gespeichert. Ergänzen Sie Kanal, Caption und Termin. Es wurde nichts gesendet.",
            );
          }}
        />
      )}
      {pendingLeave && (
        <Modal
          title={t("Änderungen behalten?")}
          description={
            pendingLeave.secondary
              ? t("Es sind noch Eingaben oder eine Dateiauswahl offen.")
              : t("Ihre Planung enthält ungespeicherte Änderungen.")
          }
          onClose={() => {
            if (!locked) setPendingLeave(null);
          }}
          footer={
            <>
              <Button
                disabled={locked}
                onClick={() => {
                  const action = pendingLeave.action;
                  setPendingLeave(null);
                  discardSecondary();
                  action();
                }}
              >
                {t("Verwerfen & wechseln")}
              </Button>
              {!pendingLeave.secondary && (
                <Button
                  variant="primary"
                  busy={busy === "save"}
                  disabled={locked || timeInvalid}
                  onClick={() =>
                    void (async () => {
                      if ((await save()) && JSON.stringify(draftRef.current) === savedRef.current) {
                        const action = pendingLeave.action;
                        setPendingLeave(null);
                        discardSecondary();
                        action();
                      }
                    })()
                  }
                >
                  {t("Speichern & wechseln")}
                </Button>
              )}
              <Button variant="quiet" disabled={locked} onClick={() => setPendingLeave(null)}>
                {t("Hier bleiben")}
              </Button>
            </>
          }
        >
          <p>
            {pendingLeave.secondary
              ? t(
                  "Zugänge, Uploads und noch nicht übernommene Ideen werden nicht stillschweigend gespeichert. Bleiben Sie hier, um diese Eingaben abzuschließen.",
                )
              : t("Bei einem Speicherfehler bleiben Ihre Eingaben erhalten.")}
          </p>
          {error && <Notice tone="error">{t(error)}</Notice>}
        </Modal>
      )}
      {approveOpen && entry && draft && (
        <Modal
          title={
            handoff
              ? t("Video an die TikTok-Inbox übergeben?")
              : "Diesen Beitrag an " + selectedGuide.label + " senden?"
          }
          description={t("Die Freigabe gilt nur für diesen Inhalt, das gewählte Ziel und diesen Zeitpunkt.")}
          onClose={() => {
            if (!locked) setApproveOpen(false);
          }}
          footer={
            <>
              <Button onClick={() => setApproveOpen(false)} disabled={locked}>
                {t("Zurück")}
              </Button>
              <Button
                variant="primary"
                disabled={!approvalChecked || !canApprove}
                busy={busy === "approve"}
                onClick={() => void act("approve")}
              >
                <ShieldCheck size={16} />
                {handoff ? t("Inbox-Übergabe freigeben") : t("Verbindlich freigeben")}
              </Button>
            </>
          }
        >
          <div className="planner-approval-summary">
            <dl>
              <div>
                <dt>{t("Beitrag")}</dt>
                <dd>{draft.providerOptions?.title || draft.source.title}</dd>
              </div>
              <div>
                <dt>{t("Zielkonto")}</dt>
                <dd>
                  {selectedConnection?.label}
                  {selectedConnection?.username ? " · @" + selectedConnection.username : ""}
                </dd>
              </div>
              <div>
                <dt>{t("Zeitpunkt")}</dt>
                <dd>{formatPlannedTime(draft.scheduledAt, draft.timeZone)}</dd>
              </div>
              <div>
                <dt>{t("Inhalt")}</dt>
                <dd>
                  {draft.carousel
                    ? t("Carousel · alle {0} geprüften Folien in der angezeigten Reihenfolge", {
                        0: draft.source.slides,
                      })
                    : draft.kind === "text"
                      ? t("Textbeitrag")
                      : entry.media?.mimeType === "image/jpeg"
                        ? t("Geprüftes JPEG-Einzelbild")
                        : t("Geprüftes MP4-Video")}
                </dd>
              </div>
              {["facebook", "youtube"].includes(selectedPlatform) && (
                <div>
                  <dt>{t("Sichtbarkeit")}</dt>
                  <dd>
                    {selectedPlatform === "facebook"
                      ? t("Öffentlich auf der gewählten Facebook-Seite")
                      : t("Öffentlich")}
                  </dd>
                </div>
              )}
              {selectedPlatform === "youtube" && (
                <div>
                  <dt>{t("Speziell für Kinder")}</dt>
                  <dd>{draft.providerOptions?.madeForKids ? t("Ja") : t("Nein")}</dd>
                </div>
              )}
              {draft.providerOptions?.link && (
                <div>
                  <dt>{t("Ziel-Link")}</dt>
                  <dd>{draft.providerOptions.link}</dd>
                </div>
              )}
            </dl>
            <p>{draft.caption || t("Ohne Caption")}</p>
            {handoff && (
              <Notice>
                {t(
                  "Die Übergabe endet in der TikTok-Inbox. Sie prüfen und veröffentlichen den Beitrag anschließend selbst in TikTok.",
                )}
              </Notice>
            )}
            <Toggle
              checked={approvalChecked}
              onChange={setApprovalChecked}
              label={
                handoff
                  ? t("Inhalt, TikTok-Konto und Zeitpunkt stimmen. Ich gebe die Inbox-Übergabe frei.")
                  : t("Inhalt, Zielkonto und Zeitpunkt stimmen. Ich gebe diese Veröffentlichung frei.")
              }
              hint={t("Ein bereits an den Anbieter übergebener Vorgang kann hier nicht zurückgeholt werden.")}
            />
          </div>
        </Modal>
      )}
      {connectionEdit !== undefined && (
        <Modal
          title={t("Eigener Instagram-Zugang")}
          description={t("Erweiterte Einrichtung für den Betreiber. Der Zugang bleibt verschlüsselt auf dem Server.")}
          onClose={closeConnection}
          footer={
            <>
              <Button onClick={closeConnection} disabled={locked}>
                {t("Abbrechen")}
              </Button>
              <Button
                variant="primary"
                disabled={!connectionForm.confirmed || locked}
                busy={busy === "connection-save"}
                onClick={() => void saveConnection()}
              >
                {t("Verschlüsselt speichern")}
              </Button>
            </>
          }
        >
          {error && <Notice tone="error">{t(error)}</Notice>}
          <p className="planner-hint">
            {t(
              "Verwenden Sie Ihr eigenes Business- oder Creator-Konto mit Instagram Login. Ein gespeicherter Zugang allein gibt noch keinen Beitrag frei.",
            )}
          </p>
          <Field label={t("Bezeichnung")}>
            <Input
              className="planner-credential-input"
              value={connectionForm.label}
              disabled={locked}
              onChange={event => setConnectionForm({ ...connectionForm, label: event.target.value })}
            />
          </Field>
          <Field label={t("Instagram-Konto-ID")}>
            <Input
              className="planner-credential-input"
              autoComplete="off"
              inputMode="numeric"
              value={connectionForm.accountId}
              disabled={locked}
              onChange={event => setConnectionForm({ ...connectionForm, accountId: event.target.value })}
            />
          </Field>
          <Field
            label={t("Eigener langlebiger Zugriffstoken")}
            hint={t(
              "Der Token wird nach dem Speichern nicht wieder angezeigt. Zum Ersetzen einen neuen eigenen Zugang eintragen.",
            )}
          >
            <Input
              className="planner-credential-input"
              type="password"
              autoComplete="new-password"
              value={connectionForm.accessToken}
              disabled={locked}
              onChange={event => setConnectionForm({ ...connectionForm, accessToken: event.target.value })}
            />
          </Field>
          <Field
            label={t("Ablaufdatum und Uhrzeit · UTC")}
            hint={t(
              "Die tatsächliche UTC-Ablaufzeit aus Meta übernehmen. Der Zugang muss mindestens eine Stunde über den geplanten Beitrag hinaus gültig sein.",
            )}
          >
            <Input
              className="planner-credential-input"
              type="datetime-local"
              value={connectionForm.expiresAt}
              disabled={locked}
              autoComplete="off"
              onChange={event => setConnectionForm({ ...connectionForm, expiresAt: event.target.value })}
            />
          </Field>
          <p className="planner-hint">
            <a
              href="https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Offizielle Meta-Anleitung öffnen") + " "}
              <ExternalLink size={14} />
            </a>
            {" " + t("· Tokens vor Ablauf manuell ersetzen.")}
          </p>
          <details className="cms-details">
            <summary>{t("Berechtigungen und Kundenkonten")}</summary>
            <p className="planner-hint">
              {t(
                "Ihre Meta-App benötigt instagram_business_basic und instagram_business_content_publish. Für fremde Kundenkonten kann eine Meta-App-Prüfung erforderlich sein.",
              )}
            </p>
          </details>
          <Toggle
            checked={connectionForm.confirmed}
            onChange={confirmed => setConnectionForm({ ...connectionForm, confirmed })}
            label={t("Eigene App, Professional-Konto und erforderliche Berechtigungen sind eingerichtet.")}
          />
        </Modal>
      )}
    </div>
  );
}
