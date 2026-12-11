"use client";

import { filterStudioMedia, studioVideo, type StudioMediaFilter } from "@/lib/social/studio-media-search";
import "@/styles/studio-workflow.css";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  CalendarDays,
  AlignHorizontalDistributeCenter,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Group,
  ImagePlus,
  Layers3,
  LockKeyhole,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Palette,
  PanelsTopLeft,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Shapes,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  UnlockKeyhole,
  Upload,
  X,
} from "lucide-react";
import {
  api as adminApi,
  ApiError,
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
  ARTWORKS,
  brandSchema,
  durationOf,
  FORMATS,
  formatOf,
  projectSchema,
  SHAPES,
  summarize,
  type FormatId,
  type SocialAsset,
  type SocialBrandProfile,
  type SocialElement,
  type SocialProject,
  type SocialProjectSummary,
  type SocialSlide,
  type SocialSnapshot,
  type SocialWorkspace,
} from "@/lib/social/model";
import {
  createFormatVariant,
  ARTWORK_NAMES,
  clone,
  createElement,
  createProject,
  createSlide,
  duplicateProject,
  paletteOf,
  resizeProject,
  selectionBounds,
  SHAPE_NAMES,
  uid,
} from "@/lib/social/editing";
import { getSeedProjects } from "@/lib/social/catalog";
import { FONTS } from "@/lib/social/fonts";
import {
  downloadBlob,
  exportBundle,
  exportImages,
  exportProgressText,
  safeFilename,
  videoBlob,
  type ExportProgress,
} from "@/lib/social/export";
import { CanvasPreview } from "./canvas-preview";
import { AssistantLoader } from "@/components/assistant/assistant-loader";
import type { AssistantActionId, SocialSuggestion } from "@/lib/assistant/model";
import { socialProjectFromSuggestion } from "@/lib/social/assistant";
import { CanvasStage } from "./canvas-stage";
import { ColorField, SocialInspector } from "./social-inspector";
import { SocialWorkflowNav, type SocialNavigationGuard } from "./social-workflow-nav";
import { uploadStudioVideo } from "@/lib/social/video-upload";
import { isVideoAsset } from "@/lib/social/video-model";
import "@/styles/social-studio.css";
import { useAdminLanguage } from "@/components/admin/admin-language";

const tabs = [
  { id: "templates", label: "Vorlagen", icon: PanelsTopLeft },
  { id: "text", label: "Text", icon: Type },
  { id: "shapes", label: "Formen", icon: Shapes },
  { id: "images", label: "Medien", icon: ImagePlus },
  { id: "brand", label: "Marke", icon: Palette },
  { id: "layers", label: "Ebenen", icon: Layers3 },
  { id: "caption", label: "Caption", icon: MessageSquareText },
] as const;
type Tab = (typeof tabs)[number]["id"];
type ExportFormat = "png" | "jpeg" | "video" | "json";
type Props = {
  onAssistantNavigate?: (id: AssistantActionId) => void;
  onOpenPlanner?: (id?: string, contextId?: string) => void;
  onGuardReady?: (guard: SocialNavigationGuard | null) => void;
  requestedProject?: { id: string; requestId: string };
  assistantEnabled?: boolean;
  initialSuggestion?: { id: string; post: SocialSuggestion };
  initial: SocialWorkspace;
  onDirtyChange?: (dirty: boolean) => void;
};
function message(reason: unknown): string {
  if (reason instanceof TypeError && /fetch|network|load failed/i.test(reason.message))
    return "Die Verbindung ist gerade unterbrochen. Ihr Entwurf bleibt erhalten. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.";
  if (reason && typeof reason === "object" && "issues" in reason && Array.isArray(reason.issues)) {
    const issue = reason.issues.find((value: unknown) => value && typeof value === "object" && "message" in value);
    if (issue) return String(issue.message);
  }
  return reason instanceof Error
    ? reason.message
    : "Der Vorgang konnte nicht abgeschlossen werden. Bitte erneut versuchen.";
}

export function SocialStudio({
  initial,
  onDirtyChange,
  assistantEnabled = false,
  initialSuggestion,
  onOpenPlanner,
  onGuardReady,
  requestedProject,
  onAssistantNavigate,
}: Props) {
  const { t } = useAdminLanguage();
  const [project, setProject] = useState<SocialProject>(() =>
    clone(initial.initial?.project || createProject(initial.brand)),
  );
  const appliedSuggestion = useRef<string | undefined>(undefined);
  const openedPlannerSource = useRef<string | undefined>(undefined);
  const projectRef = useRef(project),
    revision = useRef(initial.initial?.revision || 0),
    savedKeyRef = useRef(initial.initial ? JSON.stringify(initial.initial.project) : "");
  const [savedKey, setSavedKey] = useState(savedKeyRef.current),
    [projects, setProjects] = useState(() => clone(initial.projects)),
    [assets, setAssets] = useState(() => clone(initial.assets));
  const [defaultBrand, setDefaultBrand] = useState(() => clone(initial.brand)),
    brandRevision = useRef(initial.brandRevision);
  const [tab, setTab] = useState<Tab>("templates"),
    [libraryOpen, setLibraryOpen] = useState(false),
    [inspectorOpen, setInspectorOpen] = useState(false),
    [showDrafts, setShowDrafts] = useState(false),
    [kind, setKind] = useState<"all" | "post" | "reel">("all"),
    [query, setQuery] = useState("");
  const [slideIndex, setSlideIndex] = useState(0),
    [selectedIds, setSelectedIds] = useState<string[]>([]);
  const undo = useRef<string[]>([]),
    redo = useRef<string[]>([]),
    clipboard = useRef<SocialElement[]>([]),
    lastEdit = useRef({ key: "", time: 0 }),
    [, updateHistoryView] = useState(0);
  const [saving, setSaving] = useState(false),
    savingRef = useRef(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [conflict, setConflict] = useState(false),
    [uploading, setUploading] = useState(false),
    [brandSaving, setBrandSaving] = useState(false);
  const [playing, setPlaying] = useState(false),
    [timeMs, setTimeMs] = useState(0),
    [safeGuides, setSafeGuides] = useState(false),
    [snapping, setSnapping] = useState(true),
    [fullscreen, setFullscreen] = useState(false),
    [boardSize, setBoardSize] = useState({ width: 600, height: 600 });
  const root = useRef<HTMLDivElement>(null),
    board = useRef<HTMLDivElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    videoInput = useRef<HTMLInputElement>(null),
    importInput = useRef<HTMLInputElement>(null),
    logoUpload = useRef(false);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [mediaQuery, setMediaQuery] = useState(""),
    [mediaKind, setMediaKind] = useState<StudioMediaFilter>("all"),
    [replacing, setReplacing] = useState<string>();
  const [formatCopy, setFormatCopy] = useState(false),
    [targetFormat, setTargetFormat] = useState<FormatId>("square"),
    [targetReel, setTargetReel] = useState(false);
  const [newDesignOpen, setNewDesignOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null),
    [exportOpen, setExportOpen] = useState(false),
    [exportFormat, setExportFormat] = useState<ExportFormat>("png"),
    [exportTransparent, setExportTransparent] = useState(false),
    [exporting, setExporting] = useState(false),
    [progress, setProgress] = useState<ExportProgress | null>(null),
    [exportError, setExportError] = useState("");
  const exportController = useRef<AbortController | null>(null),
    [batchKind, setBatchKind] = useState<"post" | "reel">("post");
  const projectKey = useMemo(() => JSON.stringify(project), [project]);
  const dirty = projectKey !== savedKey,
    readonly = saving || loading || exporting || brandSaving || uploading;
  const slide = project.slides[slideIndex] || project.slides[0],
    selected = slide.elements.filter(element => selectedIds.includes(element.id)),
    format = formatOf(project),
    duration = durationOf(project);
  const templates = useMemo(() => getSeedProjects(defaultBrand), [defaultBrand]);
  const draftPreviews = useMemo(
    () =>
      new Map(
        projects.map(item => [
          item.id,
          {
            id: item.id,
            brand: item.brand || { ...defaultBrand, name: item.brandName, logoSrc: undefined },
            kind: item.kind,
            title: item.title,
            caption: "",
            tags: item.tags,
            formatId: item.formatId,
            schemaVersion: 1 as const,
            slides: [item.cover],
          },
        ]),
      ),
    [projects, defaultBrand],
  );
  const savedDesigns = projects.filter(item => item.revision > 0);
  const needle = query.toLocaleLowerCase("de"),
    filteredTemplates = templates.filter(
      item =>
        (kind === "all" || item.kind === kind) &&
        (!needle || `${item.title} ${item.tags.join(" ")}`.toLocaleLowerCase("de").includes(needle)),
    ),
    filteredDrafts = savedDesigns.filter(
      item =>
        (kind === "all" || item.kind === kind) &&
        (!needle || `${item.title} ${item.tags.join(" ")}`.toLocaleLowerCase("de").includes(needle)),
    );
  const canvasWidth = Math.max(
    1,
    Math.min(Math.max(1, boardSize.width - 40), (Math.max(1, boardSize.height - 40) * format.width) / format.height),
  );

  const replacingLayer = slide.elements.find(item => item.id === replacing && !item.locked);
  const mediaFilter = replacingLayer ? (replacingLayer.type === "video" ? "video" : "image") : mediaKind;
  const visibleMedia = filterStudioMedia([...assets, ...initial.media], mediaQuery, mediaFilter);
  const replaceable =
    selected.length === 1 && !selected[0].locked && (selected[0].type === "image" || selected[0].type === "video");

  function openFormatCopy() {
    setPlaying(false);
    setTargetFormat(project.formatId === "square" ? "portrait" : "square");
    setTargetReel(false);
    setFormatCopy(true);
  }
  function makeFormatCopy() {
    if (readonly) return;
    const nextKind = targetReel ? "reel" : "post";
    setFormatCopy(false);
    guarded(() => {
      try {
        const copy = projectSchema.parse(createFormatVariant(projectRef.current, targetFormat, nextKind));
        applySnapshot({ project: copy, revision: 0, updatedAt: null }, true);
        setSafeGuides(true);
        setNotice(t("Formatkopie geöffnet. Bitte Ausschnitt und Textränder prüfen."));
      } catch (reason) {
        setError(message(reason));
      }
    });
  }
  function openReplacement() {
    if (!replaceable || readonly) return;
    setMediaQuery("");
    setReplacing(selected[0].id);
    openTab("images");
    setPlaying(false);
  }
  function useMedia(asset: SocialAsset) {
    if (!replacingLayer) {
      chooseAsset(asset);
      return;
    }
    if (readonly || studioVideo(asset) !== (replacingLayer.type === "video")) return;
    update(draft => {
      const layer = draft.slides[slideIndex].elements.find(item => item.id === replacingLayer.id);
      if (!layer || layer.locked) return;
      layer.src = asset.src;
      if (layer.type === "video") layer.clipStartMs = 0;
    });
    setReplacing(undefined);
    setLibraryOpen(false);
    setNotice(t("Medium ersetzt."));
  }

  function replace(value: SocialProject) {
    projectRef.current = value;
    setProject(value);
  }
  async function request<T>(path: string, body?: unknown): Promise<T> {
    try {
      const response = await adminApi<{ ok: boolean; result: T; error?: string }>(
        `/api/admin/social${path}`,
        body === undefined ? undefined : { method: "POST", body: JSON.stringify(body) },
      );
      if (!response.ok) throw new Error(response.error || "Der Vorgang konnte nicht abgeschlossen werden.");
      return response.result;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) setConflict(true);
      throw reason;
    }
  }
  function remember(key = "") {
    if (readonly) return;
    const now = Date.now();
    if (!key || key !== lastEdit.current.key || now - lastEdit.current.time > 650) {
      undo.current = [...undo.current.slice(-79), JSON.stringify(projectRef.current)];
      redo.current = [];
      updateHistoryView(value => value + 1);
    }
    lastEdit.current = { key, time: now };
    setNotice("");
  }
  function update(work: (draft: SocialProject) => void, key = "") {
    if (readonly) return;
    remember(key);
    const draft = clone(projectRef.current);
    work(draft);
    replace(draft);
  }
  function doUndo() {
    if (!undo.current.length || readonly) return;
    redo.current.push(JSON.stringify(projectRef.current));
    const next = JSON.parse(undo.current.pop()!) as SocialProject;
    replace(next);
    setSlideIndex(index => Math.min(index, next.slides.length - 1));
    setSelectedIds([]);
    setPlaying(false);
    lastEdit.current.key = "";
    updateHistoryView(value => value + 1);
  }
  function doRedo() {
    if (!redo.current.length || readonly) return;
    undo.current.push(JSON.stringify(projectRef.current));
    const next = JSON.parse(redo.current.pop()!) as SocialProject;
    replace(next);
    setSlideIndex(index => Math.min(index, next.slides.length - 1));
    setSelectedIds([]);
    setPlaying(false);
    lastEdit.current.key = "";
    updateHistoryView(value => value + 1);
  }
  function patchSelected(patch: Partial<SocialElement>, key = "") {
    update(draft => {
      for (const element of draft.slides[slideIndex].elements)
        if (
          selectedIds.includes(element.id) &&
          (!element.locked || Object.keys(patch).every(field => field === "locked" || field === "hidden"))
        )
          Object.assign(element, patch);
    }, key);
  }
  function patchSlide(patch: Partial<SocialSlide>) {
    update(draft => Object.assign(draft.slides[slideIndex], patch), Object.keys(patch).join(","));
  }
  function add(type: SocialElement["type"], patch: Partial<SocialElement> = {}) {
    if (readonly) return;
    if (slide.elements.length >= 100) {
      setError("Eine Slide kann höchstens 100 Ebenen enthalten. Legen Sie eine weitere Slide an.");
      return;
    }
    const darkBackground =
      slide.background !== "transparent" &&
      /^#/.test(slide.background) &&
      (() => {
        const hex = slide.background.slice(1),
          value =
            hex.length <= 4
              ? hex
                  .slice(0, 3)
                  .split("")
                  .map(letter => letter + letter)
                  .join("")
              : hex.slice(0, 6);
        return (
          parseInt(value.slice(0, 2), 16) * 0.299 +
            parseInt(value.slice(2, 4), 16) * 0.587 +
            parseInt(value.slice(4, 6), 16) * 0.114 <
          140
        );
      })();
    const element = createElement(type, project.brand, {
      ...(["text", "logo", "artwork"].includes(type)
        ? { color: darkBackground ? project.brand.paper : project.brand.ink }
        : {}),
      x: Math.round(format.width * 0.15),
      y: Math.round(format.height * 0.2),
      ...patch,
    });
    update(draft => draft.slides[slideIndex].elements.push(element));
    setSelectedIds([element.id]);
    if (window.innerWidth < 1100) {
      setInspectorOpen(true);
      setLibraryOpen(false);
    }
  }
  function duplicateSelected() {
    const next = selected
      .filter(item => !item.locked)
      .map(item => ({
        ...clone(item),
        id: uid(),
        groupId: undefined,
        name: `${item.name.slice(0, 91)} · Kopie`,
        x: item.x + 28,
        y: item.y + 28,
      }));
    if (!next.length || readonly) return;
    if (slide.elements.length + next.length > 100) {
      setError("Die Kopie passt nicht mehr auf diese Slide (maximal 100 Ebenen).");
      return;
    }
    update(draft => draft.slides[slideIndex].elements.push(...next));
    setSelectedIds(next.map(item => item.id));
  }
  function removeSelected() {
    if (!selected.length) return;
    update(draft => {
      draft.slides[slideIndex].elements = draft.slides[slideIndex].elements.filter(
        item => !selectedIds.includes(item.id) || item.locked,
      );
    });
    setSelectedIds([]);
  }
  function reorder(direction: "front" | "back") {
    update(draft => {
      const items = draft.slides[slideIndex].elements,
        a = items.filter(item => !selectedIds.includes(item.id) || item.locked),
        b = items.filter(item => selectedIds.includes(item.id) && !item.locked);
      draft.slides[slideIndex].elements = direction === "front" ? [...a, ...b] : [...b, ...a];
    });
  }
  function stepLayer(id: string, direction: number) {
    update(draft => {
      const items = draft.slides[slideIndex].elements,
        index = items.findIndex(item => item.id === id),
        target = index + direction;
      if (target < 0 || target >= items.length || items[index].locked) return;
      [items[index], items[target]] = [items[target], items[index]];
    });
  }
  function align(axis: string) {
    const items = selected.filter(item => !item.locked);
    if (!items.length) return;
    const bounds =
      items.length > 1 ? selectionBounds(items)! : { x: 0, y: 0, width: format.width, height: format.height };
    update(draft => {
      for (const item of draft.slides[slideIndex].elements) {
        if (!items.some(element => element.id === item.id)) continue;
        if (axis === "left") item.x = bounds.x;
        if (axis === "right") item.x = bounds.x + bounds.width - item.width;
        if (axis === "center-x") item.x = bounds.x + (bounds.width - item.width) / 2;
        if (axis === "center-y") item.y = bounds.y + (bounds.height - item.height) / 2;
      }
    });
  }
  function distribute() {
    const items = selected.filter(item => !item.locked).sort((a, b) => a.x - b.x);
    if (items.length < 3) return;
    const bounds = selectionBounds(items)!,
      gap = (bounds.width - items.reduce((sum, item) => sum + item.width, 0)) / (items.length - 1),
      positions = new Map<string, number>();
    let x = bounds.x;
    for (const item of items) {
      positions.set(item.id, x);
      x += item.width + gap;
    }
    update(draft => {
      for (const item of draft.slides[slideIndex].elements)
        if (positions.has(item.id)) item.x = positions.get(item.id)!;
    });
  }
  function select(ids: string[]) {
    if (readonly) return;
    if (replacing && !ids.includes(replacing)) setReplacing(undefined);
    setPlaying(false);
    const groups = new Set(
      slide.elements
        .filter(item => ids.includes(item.id))
        .map(item => item.groupId)
        .filter(Boolean),
    );
    setSelectedIds(
      groups.size
        ? [
            ...new Set([
              ...ids,
              ...slide.elements.filter(item => item.groupId && groups.has(item.groupId)).map(item => item.id),
            ]),
          ]
        : ids,
    );
  }
  function selectSlide(index: number) {
    setReplacing(undefined);
    setSlideIndex(index);
    setSelectedIds([]);
    setPlaying(false);
    setTimeMs(projectRef.current.slides.slice(0, index).reduce((sum, item) => sum + item.durationMs, 0));
  }
  function addSlide() {
    if (project.slides.length >= 30) return;
    const index = project.slides.length;
    update(draft => draft.slides.push(createSlide(project.brand)));
    selectSlide(index);
  }
  function copySlide() {
    if (project.slides.length >= 30) return;
    const next = clone(slide);
    next.id = uid();
    next.name = `${next.name.slice(0, 91)} · Kopie`;
    const groups = new Map<string, string>();
    next.elements.forEach(item => {
      item.id = uid();
      if (item.groupId) {
        if (!groups.has(item.groupId)) groups.set(item.groupId, uid());
        item.groupId = groups.get(item.groupId);
      }
    });
    update(draft => draft.slides.splice(slideIndex + 1, 0, next));
    selectSlide(slideIndex + 1);
  }
  function removeSlide() {
    if (project.slides.length === 1) return;
    update(draft => draft.slides.splice(slideIndex, 1));
    selectSlide(Math.max(0, slideIndex - 1));
  }
  function moveSlide(direction: number) {
    const next = slideIndex + direction;
    if (next < 0 || next >= project.slides.length) return;
    update(draft => {
      [draft.slides[slideIndex], draft.slides[next]] = [draft.slides[next], draft.slides[slideIndex]];
    });
    selectSlide(next);
  }
  function guarded(action: () => void) {
    if (readonly) return;
    if (JSON.stringify(projectRef.current) !== savedKeyRef.current) setPendingAction(() => action);
    else action();
  }
  function applySnapshot(snapshot: SocialSnapshot, unsaved = false) {
    setReplacing(undefined);
    setMediaQuery("");
    setMediaKind("all");
    replace(clone(snapshot.project));
    revision.current = snapshot.revision;
    savedKeyRef.current = unsaved ? "" : JSON.stringify(snapshot.project);
    setSavedKey(savedKeyRef.current);
    setSlideIndex(0);
    setSelectedIds([]);
    undo.current = [];
    redo.current = [];
    updateHistoryView(value => value + 1);
    setPlaying(false);
    setTimeMs(0);
    setError("");
    setConflict(false);
    lastEdit.current.key = "";
  }
  async function loadProject(id: string) {
    setLoading(true);
    setError("");
    try {
      applySnapshot(await request<SocialSnapshot>(`/projects/${encodeURIComponent(id)}`));
      setLibraryOpen(false);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setLoading(false);
    }
  }
  async function save(): Promise<boolean> {
    if (savingRef.current || loading || exporting || uploading || brandSaving) return false;
    savingRef.current = true;
    setSaving(true);
    setError("");
    const submitted = clone(projectRef.current);
    try {
      projectSchema.parse(submitted);
      const snapshot = await request<SocialSnapshot>("/save", {
        idempotencyKey: uid(),
        baseRevision: revision.current,
        project: submitted,
      });
      revision.current = snapshot.revision;
      const unchanged = JSON.stringify(projectRef.current) === JSON.stringify(submitted);
      if (unchanged) replace(clone(snapshot.project));
      else setError("Es gibt weitere Änderungen. Bitte speichern Sie den aktuellen Stand erneut.");
      savedKeyRef.current = JSON.stringify(snapshot.project);
      setSavedKey(savedKeyRef.current);
      const summary = summarize(snapshot);
      setProjects(items =>
        items.some(item => item.id === summary.id)
          ? items.map(item => (item.id === summary.id ? summary : item))
          : [summary, ...items],
      );
      setNotice(t("Gespeichert · Version {0}", { 0: snapshot.revision }));
      setConflict(false);
      return true;
    } catch (reason) {
      setError(message(reason));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  async function planCurrent() {
    if (readonly || !onOpenPlanner) return;
    const id = projectRef.current.id;
    if ((JSON.stringify(projectRef.current) !== savedKeyRef.current || revision.current === 0) && !(await save()))
      return;
    if (projectRef.current.id !== id || JSON.stringify(projectRef.current) !== savedKeyRef.current) {
      setError("Es gibt weitere Änderungen. Bitte speichern Sie den aktuellen Stand erneut.");
      return;
    }
    onOpenPlanner(id);
  }
  const guardRef = useRef<SocialNavigationGuard>(() => {});
  guardRef.current = guarded;
  useEffect(() => {
    onGuardReady?.(action => guardRef.current(action));
    return () => onGuardReady?.(null);
  }, [onGuardReady]);
  function createSuggestedPost(post: SocialSuggestion) {
    guarded(() => {
      applySnapshot(
        { project: socialProjectFromSuggestion(projectRef.current.brand, post), revision: 0, updatedAt: null },
        true,
      );
      setNotice("KI-Vorschlag als neuer ungespeicherter Post geöffnet. Prüfen und bearbeiten Sie die Inhalte.");
      setTab("caption");
    });
  }
  useEffect(() => {
    if (!initialSuggestion || appliedSuggestion.current === initialSuggestion.id) return;
    appliedSuggestion.current = initialSuggestion.id;
    createSuggestedPost(initialSuggestion.post);
  }, [initialSuggestion]);
  useEffect(() => {
    if (!requestedProject || openedPlannerSource.current === requestedProject.requestId) return;
    const first = openedPlannerSource.current === undefined;
    openedPlannerSource.current = requestedProject.requestId;
    if (first) void loadProject(requestedProject.id);
    else guarded(() => void loadProject(requestedProject.id));
  }, [requestedProject]);
  function makeNew(type: "post" | "carousel" | "reel") {
    setNewDesignOpen(false);
    guarded(() => {
      const next = createProject(defaultBrand, type === "reel" ? "reel" : "post");
      if (type === "carousel") {
        next.title = "Neues Carousel";
        next.slides.push(createSlide(next.brand));
      }
      applySnapshot({ project: next, revision: 0, updatedAt: null }, true);
      setTab("text");
      setShowDrafts(false);
      setLibraryOpen(false);
    });
  }
  function useTemplate(template: SocialProject) {
    guarded(() => {
      const next = duplicateProject(template);
      next.title = template.title;
      applySnapshot({ project: next, revision: 0, updatedAt: null }, true);
      setLibraryOpen(false);
      setNotice("Vorlage als eigene Kopie geöffnet. Passen Sie die Inhalte an und speichern Sie Ihren Entwurf.");
    });
  }
  function cloneCurrent() {
    guarded(() => {
      applySnapshot({ project: duplicateProject(projectRef.current), revision: 0, updatedAt: null }, true);
      setNotice("Eigene Kopie angelegt. Speichern Sie den Entwurf.");
    });
  }
  async function archive() {
    if (!revision.current || readonly) return;
    guarded(() => {
      if (!window.confirm(t("Diesen gespeicherten Social-Entwurf archivieren?"))) return;
      void (async () => {
        setLoading(true);
        try {
          const id = projectRef.current.id;
          await request("/archive", { idempotencyKey: uid(), baseRevision: revision.current, id });
          setProjects(items => items.filter(item => item.id !== id));
          applySnapshot({ project: createProject(defaultBrand), revision: 0, updatedAt: null }, true);
          setNotice("Entwurf archiviert.");
        } catch (reason) {
          setError(message(reason));
        } finally {
          setLoading(false);
        }
      })();
    });
  }
  function chooseAsset(asset: SocialAsset, logo = false) {
    if (logo) {
      update(draft => {
        draft.brand.logoSrc = asset.src;
      });
      return;
    }
    if (!isVideoAsset(asset)) {
      add("image", {
        name: asset.name.slice(0, 100),
        src: asset.src,
        width: 700,
        height: Math.min(1600, (700 * (asset.height || 1)) / (asset.width || 1)),
        fit: "cover",
      });
      return;
    }
    if (slide.elements.filter(item => item.type === "video").length >= 2) {
      setError("Diese Slide enthält bereits zwei Videos. Verwenden Sie eine weitere Slide.");
      return;
    }
    const ratio = asset.height / asset.width,
      width = Math.min(format.width * 0.72, (format.height * 0.65) / ratio),
      height = width * ratio;
    add("video", {
      name: asset.name.slice(0, 100),
      src: asset.src,
      x: (format.width - width) / 2,
      y: (format.height - height) / 2,
      width,
      height,
      fit: "contain",
    });
    setPlaying(false);
    setLibraryOpen(false);
    setNotice("Video eingefügt. Mit der Wiedergabe sehen Sie den Clip in Bewegung.");
  }
  async function uploadVideo(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget,
      file = input.files?.[0];
    if (!file || readonly) return;
    if (replacingLayer?.type !== "video" && slide.elements.filter(item => item.type === "video").length >= 2) {
      setError("Diese Slide enthält bereits zwei Videos. Verwenden Sie eine weitere Slide.");
      input.value = "";
      return;
    }
    setUploading(true);
    setVideoProgress(0);
    setError("");
    try {
      const asset = await uploadStudioVideo(file, setVideoProgress);
      setAssets(items => [asset, ...items]);
      // eslint-disable-next-line react-hooks/rules-of-hooks -- a plain function of this editor, no hook
      useMedia(asset);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setUploading(false);
      setVideoProgress(null);
      input.value = "";
    }
  }
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("idempotencyKey", uid());
      const response = await adminApi<{ ok: boolean; result: SocialAsset; error?: string }>(
        "/api/admin/social/assets",
        { method: "POST", body },
      );
      if (!response.ok) throw new Error(response.error || "Das Bild konnte nicht hochgeladen werden.");
      setAssets(items => [response.result, ...items]);
      if (logoUpload.current) chooseAsset(response.result, true);
      // eslint-disable-next-line react-hooks/rules-of-hooks -- a plain function of this editor, no hook
      else useMedia(response.result);
      if (!logoUpload.current) setTab("images");
    } catch (reason) {
      setError(message(reason));
    } finally {
      setUploading(false);
      event.target.value = "";
      logoUpload.current = false;
    }
  }
  async function importProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 1_200_000)
        throw new Error(
          "Die Projektdatei ist zu groß. Importieren Sie einen einzelnen Social-Entwurf mit maximal 1,2 MB.",
        );
      const parsed = projectSchema.parse(JSON.parse(await file.text()));
      guarded(() => {
        const next = duplicateProject(parsed);
        next.title = parsed.title;
        applySnapshot({ project: next, revision: 0, updatedAt: null }, true);
        setNotice(
          "Projekt importiert. Eigene Bilder müssen in dieser Website-Mediathek vorhanden sein. Speichern Sie den Entwurf als eigene Kopie.",
        );
      });
    } catch (reason) {
      setError(
        reason instanceof SyntaxError
          ? "Diese Datei enthält kein gültiges Social-Projekt. Wählen Sie eine exportierte .social.json-Datei."
          : message(reason),
      );
    } finally {
      event.target.value = "";
    }
  }
  async function saveBrand() {
    if (brandSaving) return;
    setBrandSaving(true);
    setError("");
    try {
      const brand = brandSchema.parse(clone(projectRef.current.brand)),
        result = await request<{ brand: SocialBrandProfile; revision: number }>("/brand", {
          idempotencyKey: uid(),
          baseRevision: brandRevision.current,
          brand,
        });
      brandRevision.current = result.revision;
      setDefaultBrand(clone(result.brand));
      setNotice(
        "Markenprofil gespeichert. Neue Entwürfe und Vorlagen verwenden es ab jetzt; bestehende Entwürfe behalten ihr Profil.",
      );
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBrandSaving(false);
    }
  }
  function changeFormat(next: FormatId) {
    if (project.kind === "reel" && next !== "story") return;
    remember();
    replace(resizeProject(projectRef.current, next));
    setSelectedIds([]);
  }
  function toggleKind() {
    if (readonly) return;
    if (project.kind === "post" && duration > 90000) {
      setError("Reels dürfen höchstens 90 Sekunden lang sein.");
      return;
    }
    update(draft => {
      draft.kind = draft.kind === "post" ? "reel" : "post";
    });
    if (projectRef.current.kind === "reel") replace(resizeProject(projectRef.current, "story"));
    setPlaying(false);
  }
  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(project.caption);
      setNotice("Caption kopiert.");
    } catch {
      setError("Die Zwischenablage ist gerade nicht verfügbar. Markieren und kopieren Sie den Text im Caption-Feld.");
    }
  }
  function thumbnail(item: SocialProjectSummary): SocialProject {
    return draftPreviews.get(item.id)!;
  }
  function openProjects(saved: boolean) {
    setShowDrafts(saved);
    setQuery("");
    setKind("all");
    setTab("templates");
    setLibraryOpen(true);
    setInspectorOpen(false);
    setPlaying(false);
  }
  function openTab(next: Tab) {
    if (next !== "images") setReplacing(undefined);
    if (next === "templates") {
      openProjects(false);
      return;
    }
    setTab(next);
    setLibraryOpen(true);
    setInspectorOpen(false);
  }
  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (fullscreen) setFullscreen(false);
    else
      try {
        await root.current?.requestFullscreen();
      } catch {
        setFullscreen(true);
      }
  }
  async function startExport(scope: "current" | "batch" = "current") {
    if (exporting) return;
    setExporting(true);
    setExportError("");
    setPlaying(false);
    const controller = new AbortController();
    exportController.current = controller;
    setProgress({ fraction: 0, label: "Export vorbereiten" });
    try {
      const value = projectSchema.parse(clone(projectRef.current)),
        options = { signal: controller.signal, onProgress: setProgress };
      if (scope === "batch") {
        // Only designs this website has saved: built-in templates (revision 0) are not part of a series.
        const selection = savedDesigns.filter(item => item.kind === batchKind);
        const docs: SocialProject[] = [];
        for (let index = 0; index < selection.length; index++) {
          if (controller.signal.aborted) throw new DOMException("Abgebrochen", "AbortError");
          setProgress({
            fraction: 0,
            label: t("Gespeicherte Entwürfe laden · {0}/{1}", { 0: index + 1, 1: selection.length }),
          });
          docs.push((await request<SocialSnapshot>(`/projects/${encodeURIComponent(selection[index].id)}`)).project);
        }
        if (!docs.length) throw new Error("Für diese Auswahl gibt es noch keine gespeicherten Entwürfe.");
        await exportBundle(docs, {
          ...options,
          includeVideo: batchKind === "reel",
          filename: `Social-${batchKind === "reel" ? "Reels" : "Posts"}`,
        });
      } else if (exportFormat === "json")
        downloadBlob(
          new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
          `${safeFilename(value.title)}.social.json`,
        );
      else if (exportFormat === "video") {
        const result = await videoBlob(value, options);
        downloadBlob(result.blob, `${safeFilename(value.title)}.${result.extension}`);
      } else await exportImages(value, { ...options, format: exportFormat, transparent: exportTransparent });
      setProgress({ fraction: 1, label: "Datei erstellt. Download wurde gestartet." });
      setNotice("Export erstellt. Falls kein Download erscheint, prüfen Sie die Download-Freigabe Ihres Browsers.");
    } catch (reason) {
      setExportError(
        reason instanceof DOMException && reason.name === "AbortError"
          ? "Export abgebrochen. Ihr Entwurf bleibt erhalten."
          : message(reason),
      );
    } finally {
      setExporting(false);
      exportController.current = null;
    }
  }

  const actionsRef = useRef<(event: KeyboardEvent) => void>(() => {});
  actionsRef.current = event => {
    const mod = event.metaKey || event.ctrlKey,
      key = event.key.toLowerCase();
    if (mod && key === "s") {
      event.preventDefault();
      if (!pendingAction && !exportOpen && !newDesignOpen && !formatCopy) void save();
      return;
    }
    const target = event.target as HTMLElement;
    if (
      target.closest("input,textarea,select,[contenteditable=true]") ||
      pendingAction ||
      exportOpen ||
      newDesignOpen ||
      formatCopy ||
      readonly
    )
      return;
    if (mod && key === "z") {
      event.preventDefault();
      event.shiftKey ? doRedo() : doUndo();
    } else if (mod && key === "d") {
      event.preventDefault();
      duplicateSelected();
    } else if (mod && key === "a") {
      event.preventDefault();
      setSelectedIds(slide.elements.filter(item => !item.locked && !item.hidden).map(item => item.id));
    } else if (mod && key === "c") {
      clipboard.current = clone(selected);
    } else if (mod && key === "v" && clipboard.current.length) {
      event.preventDefault();
      const next = clipboard.current.map(item => ({
        ...clone(item),
        id: uid(),
        groupId: undefined,
        x: item.x + 30,
        y: item.y + 30,
      }));
      if (slide.elements.length + next.length <= 100) {
        update(draft => draft.slides[slideIndex].elements.push(...next));
        setSelectedIds(next.map(item => item.id));
      }
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removeSelected();
    } else if (event.key === "Escape") {
      setSelectedIds([]);
      setLibraryOpen(false);
      setInspectorOpen(false);
      setPlaying(false);
    } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) && selected.length) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      update(draft => {
        for (const item of draft.slides[slideIndex].elements)
          if (selectedIds.includes(item.id) && !item.locked) {
            item.x += event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
            item.y += event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
          }
      }, "nudge");
    }
  };
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => actionsRef.current(event);
    window.addEventListener("keydown", keydown);
    const change = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", change);
    return () => {
      window.removeEventListener("keydown", keydown);
      document.removeEventListener("fullscreenchange", change);
      exportController.current?.abort();
    };
  }, []);
  useEffect(() => {
    onDirtyChange?.(dirty || readonly);
  }, [dirty, readonly, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  useEffect(() => {
    if (!board.current) return;
    const observer = new ResizeObserver(entries => {
      const rect = entries[0].contentRect;
      setBoardSize({ width: rect.width, height: rect.height });
    });
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing) return;
    let raf = 0,
      last = performance.now();
    const tick = (now: number) => {
      const elapsed = now - last;
      if (elapsed >= 1000 / 30) {
        last = now;
        setTimeMs(time => Math.min(duration, time + Math.min(100, elapsed)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration]);
  useEffect(() => {
    if (playing && timeMs >= duration) setPlaying(false);
  }, [playing, timeMs, duration]);

  return (
    <div ref={root} className={`social-studio ${fullscreen ? "social-studio--fullscreen" : ""}`}>
      {assistantEnabled && (
        <AssistantLoader
          mode="real"
          embedded
          context={{
            brandName: project.brand.name,
            pageTitle: project.title,
            heading: selected.find(item => item.type === "text")?.text,
            text: selected.find(item => item.type === "text")?.text || project.caption,
          }}
          target={
            selected.length === 1 && selected[0].type === "text" && !selected[0].locked
              ? { id: project.id + ":" + slide.id + ":" + selected[0].id, text: selected[0].text || "" }
              : undefined
          }
          onCreatePost={createSuggestedPost}
          onNavigate={onAssistantNavigate}
          onApplyText={(text, target) => {
            const item = selected[0];
            if (
              readonly ||
              selected.length !== 1 ||
              item?.type !== "text" ||
              item.locked ||
              target.id !== project.id + ":" + slide.id + ":" + item.id ||
              target.text !== (item.text || "")
            )
              return false;
            patchSelected({ text }, "assistant");
            return true;
          }}
        />
      )}
      <header className="social-topbar">
        <div className="social-document">
          <div className="social-studio-heading">
            {onOpenPlanner ? (
              <>
                <h1 className="social-screen-reader-heading">{t("Social-Studio")}</h1>
                <SocialWorkflowNav
                  current="studio"
                  disabled={readonly}
                  onPlanner={() =>
                    guarded(() => onOpenPlanner(undefined, revision.current > 0 ? projectRef.current.id : undefined))
                  }
                />
              </>
            ) : (
              <>
                <PanelsTopLeft size={19} aria-hidden="true" />
                <h1>{t("Social-Studio")}</h1>
              </>
            )}
          </div>
          <nav className="social-project-nav" aria-label={t("Designs verwalten")}>
            <Button
              aria-controls="studio-library"
              aria-expanded={libraryOpen && tab === "templates" && showDrafts}
              disabled={readonly}
              onClick={() => openProjects(true)}
            >
              <FolderOpen size={17} />
              {t("Meine Designs")}
            </Button>
            <Button
              className="social-new-design"
              disabled={readonly}
              onClick={() => {
                setPlaying(false);
                setNewDesignOpen(true);
              }}
            >
              <Plus size={17} />
              {t("Neues Design")}
            </Button>
          </nav>
          <Input
            aria-label={t("Name des Entwurfs")}
            className="social-title-input"
            value={project.title}
            maxLength={140}
            disabled={readonly}
            onChange={event =>
              update(draft => {
                draft.title = event.target.value;
              }, "title")
            }
          />
          <span className={`social-save-status ${dirty ? "social-save-status--dirty" : ""}`}>
            {dirty ? t("Ungespeichert") : t("Gespeichert")}
          </span>
        </div>
        <div className="social-top-actions">
          <IconButton label={t("Rückgängig (Strg+Z)")} disabled={!undo.current.length || readonly} onClick={doUndo}>
            <Undo2 size={18} />
          </IconButton>
          <IconButton
            label={t("Wiederholen (Strg+Umschalt+Z)")}
            disabled={!redo.current.length || readonly}
            onClick={doRedo}
          >
            <Redo2 size={18} />
          </IconButton>
          <Button
            aria-label={t("Entwurf speichern")}
            className="social-save"
            busy={saving}
            disabled={readonly || !dirty}
            onClick={() => void save()}
          >
            <Save size={16} />
            <span>{t("Speichern")}</span>
          </Button>
          <Button
            variant="primary"
            disabled={readonly}
            onClick={() => {
              setExportOpen(true);
              setExportFormat(project.kind === "reel" ? "video" : "png");
              setExportError("");
              setProgress(null);
            }}
          >
            <Download size={16} />
            <span>Export</span>
          </Button>
          {onOpenPlanner && (
            <Button
              disabled={readonly}
              title={t("Design bei Bedarf speichern und danach einen Termin planen")}
              onClick={() => void planCurrent()}
            >
              <CalendarDays size={16} />
              <span>{t("Planen")}</span>
            </Button>
          )}
          <IconButton
            label={fullscreen ? t("Vollbild schließen") : t("Vollbild öffnen")}
            onClick={() => void toggleFullscreen()}
          >
            {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </IconButton>
        </div>
      </header>
      {(error || notice) && (
        <div className="social-feedback">
          <Notice tone={error ? "error" : "success"}>
            <div className="social-feedback-line">
              <span>{t(error || notice)}</span>
              <IconButton
                label={t("Meldung schließen")}
                onClick={() => {
                  setError("");
                  setNotice("");
                }}
              >
                <X size={15} />
              </IconButton>
            </div>
          </Notice>
          {conflict && (
            <div className="social-conflict">
              <span>
                {t(
                  "Ihr lokaler Entwurf ist unverändert. Laden Sie den gespeicherten Stand oder sichern Sie Ihre Änderungen als neue Kopie.",
                )}
              </span>
              <Button onClick={() => guarded(() => void loadProject(project.id))}>{t("Aktuellen Stand laden")}</Button>
              <Button
                onClick={() => {
                  applySnapshot({ project: duplicateProject(projectRef.current), revision: 0, updatedAt: null }, true);
                  setNotice("Lokale Änderungen als neue Kopie geöffnet. Diese können jetzt gespeichert werden.");
                }}
              >
                {t("Als neue Kopie behalten")}
              </Button>
            </div>
          )}
        </div>
      )}
      <div className="social-workbench">
        <nav className="social-toolrail" aria-label={t("Design-Werkzeuge")}>
          {tabs.map(item => (
            <button type="button" key={item.id} aria-pressed={tab === item.id} onClick={() => openTab(item.id)}>
              <item.icon size={21} strokeWidth={1.65} />
              <span>{t(item.label)}</span>
            </button>
          ))}
        </nav>
        {(libraryOpen || inspectorOpen) && (
          <button
            type="button"
            className="social-sheet-backdrop"
            aria-label={t("Panel schließen")}
            onClick={() => {
              setLibraryOpen(false);
              setInspectorOpen(false);
            }}
          />
        )}
        <aside
          id="studio-library"
          className={`social-library ${libraryOpen ? "social-sheet--open" : ""}`}
          aria-label={
            tab === "templates" && showDrafts ? t("Meine Designs") : t(tabs.find(item => item.id === tab)?.label ?? "")
          }
        >
          <header className="social-sheet-heading">
            <h2>
              {tab === "templates" && showDrafts
                ? t("Meine Designs")
                : t(tabs.find(item => item.id === tab)?.label ?? "")}
            </h2>
            <IconButton label={t("Werkzeug-Panel schließen")} onClick={() => setLibraryOpen(false)}>
              <X size={18} />
            </IconButton>
          </header>
          <div className="social-library-scroll">
            {tab === "templates" && (
              <>
                <div className="social-library-switch">
                  <button type="button" aria-pressed={!showDrafts} onClick={() => openProjects(false)}>
                    {t("Vorlagen") + " "}
                    <span>{templates.length}</span>
                  </button>
                  <button type="button" aria-pressed={showDrafts} onClick={() => openProjects(true)}>
                    {t("Meine Designs") + " "}
                    <span>{savedDesigns.length}</span>
                  </button>
                </div>
                <label className="social-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    aria-label={showDrafts ? t("Designs suchen") : t("Vorlagen suchen")}
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder={t("Suchen …")}
                  />
                </label>
                <Select
                  aria-label={t("Art filtern")}
                  value={kind}
                  onChange={event => setKind(event.target.value as typeof kind)}
                >
                  <option value="all">{t("Posts & Reels")}</option>
                  <option value="post">Posts</option>
                  <option value="reel">Reels</option>
                </Select>
                <p className="social-help">
                  {showDrafts
                    ? t("Gespeicherte Designs dieser Website.")
                    : t("Neutrale Startpunkte. Ersetzen Sie Texte und Platzhalter durch Ihre eigenen Inhalte.")}
                </p>
                <div className="social-template-grid">
                  {showDrafts
                    ? filteredDrafts.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={readonly}
                          className="social-template"
                          onClick={() => {
                            if (item.id === project.id) {
                              setLibraryOpen(false);
                              return;
                            }
                            guarded(() => void loadProject(item.id));
                          }}
                        >
                          <CanvasPreview project={thumbnail(item)} label={item.title} />
                          <strong>{item.title}</strong>
                          <span>
                            {item.kind === "reel"
                              ? t("{0} s Reel", { 0: item.durationMs / 1000 })
                              : `${item.slides} Slide${item.slides === 1 ? "" : "s"}`}{" "}
                            · {item.formatId === "story" ? "9:16" : formatOf(item).ratio}
                          </span>
                        </button>
                      ))
                    : filteredTemplates.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={readonly}
                          className="social-template"
                          // eslint-disable-next-line react-hooks/rules-of-hooks -- a plain function of this editor, no hook
                          onClick={() => useTemplate(item)}
                        >
                          <CanvasPreview project={item} label={item.title} />
                          <strong>{item.title}</strong>
                          <span>
                            {item.kind === "reel"
                              ? t("{0} s Reel", { 0: durationOf(item) / 1000 })
                              : formatOf(item).ratio}
                            {" " + t("· Vorlage")}
                          </span>
                        </button>
                      ))}
                </div>
                {(showDrafts ? !filteredDrafts.length : !filteredTemplates.length) && (
                  <div className="social-empty">
                    <FolderOpen size={30} />
                    <h3>{query ? t("Keine Treffer") : t("Noch keine gespeicherten Designs")}</h3>
                    <p>
                      {query
                        ? t("Ändern Sie Suchbegriff oder Filter.")
                        : t("Über „Neues Design“ starten und anschließend speichern.")}
                    </p>
                  </div>
                )}
                <Button
                  className="social-wide"
                  variant="quiet"
                  disabled={readonly}
                  onClick={() => importInput.current?.click()}
                >
                  <Upload size={16} />
                  {t("Projekt importieren")}
                </Button>
              </>
            )}
            {tab === "text" && (
              <>
                <div className="social-panel-title">
                  <h2>{t("Worte mit Wirkung")}</h2>
                  <span>{t("16 selbst gehostete Schriften")}</span>
                </div>
                <button
                  className="social-type-preset social-type-preset--headline"
                  type="button"
                  disabled={readonly}
                  onClick={() =>
                    add("text", {
                      name: "Überschrift",
                      text: "Ihre nächste Idee.",
                      height: 300,
                      fontSize: 104,
                      fontWeight: 700,
                    })
                  }
                >
                  {t("Überschrift hinzufügen")}
                </button>
                <button
                  className="social-type-preset social-type-preset--subhead"
                  type="button"
                  disabled={readonly}
                  onClick={() =>
                    add("text", {
                      name: "Zwischenüberschrift",
                      text: "Das macht den Unterschied.",
                      fontSize: 54,
                      fontWeight: 500,
                      height: 150,
                    })
                  }
                >
                  {t("Zwischenüberschrift")}
                </button>
                <button
                  className="social-type-preset"
                  type="button"
                  disabled={readonly}
                  onClick={() =>
                    add("text", {
                      name: "Fließtext",
                      text: "Hier ist Platz für Ihre Botschaft. Kurz, verständlich und persönlich.",
                      fontId: project.brand.bodyFont,
                      fontSize: 34,
                      fontWeight: 400,
                      lineHeight: 1.4,
                      height: 230,
                    })
                  }
                >
                  {t("Fließtext hinzufügen")}
                </button>
                <p className="social-help">
                  {t("Text auswählen, rechts bearbeiten. Mit gedrückter Umschalttaste mehrere Ebenen auswählen.")}
                </p>
                <h3 className="social-subtitle">{t("Schriften entdecken")}</h3>
                <div className="social-font-list">
                  {FONTS.map(font => (
                    <button
                      type="button"
                      key={font.id}
                      disabled={readonly}
                      onClick={() => add("text", { text: font.name, name: font.name, fontId: font.id, fontSize: 86 })}
                    >
                      <span>{font.name}</span>
                      <small>{font.category}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
            {tab === "shapes" && (
              <>
                <div className="social-panel-title">
                  <h2>{t("Formen & Artworks")}</h2>
                  <span>{t("Frei skalierbar und einfärbbar")}</span>
                </div>
                <div className="social-shape-grid">
                  {SHAPES.map(shape => (
                    <button
                      type="button"
                      key={shape}
                      disabled={readonly}
                      onClick={() =>
                        add("shape", {
                          name: SHAPE_NAMES[shape],
                          shape,
                          ...(shape === "line" ? { height: 8, width: 600 } : {}),
                        })
                      }
                    >
                      <ShapeGlyph shape={shape} />
                      <span>{t(SHAPE_NAMES[shape])}</span>
                    </button>
                  ))}
                </div>
                <h3 className="social-subtitle">Artworks</h3>
                <div className="social-artwork-list">
                  {ARTWORKS.map(artwork => (
                    <button
                      type="button"
                      key={artwork}
                      disabled={readonly}
                      onClick={() => add("artwork", { name: ARTWORK_NAMES[artwork], artwork, width: 650, height: 480 })}
                    >
                      <PanelsTopLeft size={18} />
                      <span>{t(ARTWORK_NAMES[artwork])}</span>
                      <Plus size={14} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {tab === "images" && (
              <>
                <div className="social-panel-title">
                  <h2>{t("Eigene Medien")}</h2>
                  <span>{t("Bilder und Videos dieser Website")}</span>
                </div>
                <div className="social-upload-actions">
                  <Button
                    disabled={readonly || replacingLayer?.type === "video"}
                    onClick={() => {
                      logoUpload.current = false;
                      fileInput.current?.click();
                    }}
                  >
                    <Upload size={16} />
                    {t("Bild hochladen")}
                  </Button>
                  <Button
                    disabled={readonly || replacingLayer?.type === "image"}
                    onClick={() => videoInput.current?.click()}
                  >
                    <Film size={16} />
                    {videoProgress === null
                      ? t("Video hochladen")
                      : videoProgress === 0
                        ? t("Video wird geprüft …")
                        : videoProgress + " % hochgeladen"}
                  </Button>
                </div>
                <p className="social-help">
                  {t("Bilder als JPEG, PNG oder WebP. Videos als MP4 oder WebM bis 60 MB und 90 Sekunden.")}
                </p>
                <div className="studio-workflow">
                  {replacingLayer && (
                    <p className="studio-workflow-mode" role="status">
                      {t("Wählen Sie ein neues Medium. Position, Größe und Ebenengestaltung bleiben erhalten.")}{" "}
                      <button type="button" className="studio-format-copy" onClick={() => setReplacing(undefined)}>
                        {t("Ersetzen abbrechen")}
                      </button>
                    </p>
                  )}
                  <label>
                    {t("Medien suchen")}
                    <input type="search" value={mediaQuery} onChange={event => setMediaQuery(event.target.value)} />
                  </label>
                  {!replacingLayer && (
                    <div className="studio-workflow-controls">
                      {(["all", "image", "video"] as const).map(kind => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={mediaKind === kind}
                          onClick={() => setMediaKind(kind)}
                        >
                          {kind === "all" ? t("Alle Medien") : kind === "video" ? t("Nur Videos") : t("Nur Bilder")}
                        </button>
                      ))}
                    </div>
                  )}
                  <AssetGrid assets={visibleMedia} onSelect={useMedia} disabled={readonly || uploading} />
                  {visibleMedia.length === 0 && (mediaQuery || mediaFilter !== "all") && (
                    <p className="social-help" role="status">
                      {t("Keine passenden Medien.")}
                    </p>
                  )}
                </div>
                {!assets.length && !initial.media.length && (
                  <div className="social-empty">
                    <ImagePlus size={32} />
                    <h3>{t("Platz für Ihre Bilder")}</h3>
                    <p>{t("Laden Sie ein eigenes Bild hoch oder ergänzen Sie Bilder in der Website-Mediathek.")}</p>
                  </div>
                )}
              </>
            )}
            {tab === "brand" && (
              <>
                <div className="social-panel-title">
                  <h2>{t("Ihr Markenprofil")}</h2>
                  <span>{t("Gehört zu diesem Entwurf")}</span>
                </div>
                <fieldset className="social-brand-fields" disabled={readonly}>
                  <Field label="Name">
                    <Input
                      value={project.brand.name}
                      maxLength={100}
                      onChange={event =>
                        update(draft => {
                          draft.brand.name = event.target.value;
                        }, "brandName")
                      }
                    />
                  </Field>
                  <Field label="Website" hint={t("Vollständige Adresse mit https:// oder leer lassen.")}>
                    <Input
                      value={project.brand.website}
                      maxLength={300}
                      placeholder="https://ihre-website.de"
                      onChange={event =>
                        update(draft => {
                          draft.brand.website = event.target.value;
                        }, "brandWebsite")
                      }
                    />
                  </Field>
                  {(["accent", "ink", "paper"] as const).map(field => (
                    <ColorField
                      key={field}
                      label={{ accent: "Akzent", ink: "Dunkel", paper: "Hell" }[field]}
                      value={project.brand[field]}
                      palette={paletteOf(project.brand)}
                      onChange={value =>
                        update(draft => {
                          draft.brand[field] = value;
                        }, `brand-${field}`)
                      }
                    />
                  ))}
                  {(["headlineFont", "bodyFont"] as const).map(field => (
                    <Field key={field} label={field === "headlineFont" ? t("Überschrift-Schrift") : t("Text-Schrift")}>
                      <Select
                        value={project.brand[field]}
                        onChange={event =>
                          update(draft => {
                            draft.brand[field] = event.target.value as SocialBrandProfile[typeof field];
                          })
                        }
                      >
                        {FONTS.map(font => (
                          <option key={font.id} value={font.id}>
                            {font.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ))}
                  <div className="social-brand-logo">
                    <h3>{t("Eigenes Logo")}</h3>
                    {project.brand.logoSrc ? (
                      <img src={project.brand.logoSrc} alt={t("Ausgewähltes Logo")} />
                    ) : (
                      <p>{t("Ohne Bild verwenden Logos den Namen oder die Initialen Ihres Markenprofils.")}</p>
                    )}
                    <Button
                      busy={uploading}
                      onClick={() => {
                        logoUpload.current = true;
                        fileInput.current?.click();
                      }}
                    >
                      <Upload size={15} />
                      {t("Logo hochladen")}
                    </Button>
                    {project.brand.logoSrc && (
                      <Button
                        variant="quiet"
                        onClick={() =>
                          update(draft => {
                            delete draft.brand.logoSrc;
                          })
                        }
                      >
                        {t("Logo entfernen")}
                      </Button>
                    )}
                    <details>
                      <summary>{t("Aus vorhandenen Bildern wählen")}</summary>
                      <AssetGrid
                        assets={[...assets, ...initial.media].filter(asset => !isVideoAsset(asset))}
                        onSelect={asset => chooseAsset(asset, true)}
                        disabled={readonly}
                      />
                    </details>
                  </div>
                  <div className="social-new-actions">
                    <Button onClick={() => add("logo", { variant: "wordmark" })}>{t("Wortmarke einfügen")}</Button>
                    <Button onClick={() => add("logo", { variant: "mark", width: 140, height: 140 })}>
                      {t("Bildmarke")}
                    </Button>
                  </div>
                </fieldset>
                <Button className="social-wide" busy={brandSaving} disabled={readonly} onClick={() => void saveBrand()}>
                  <Check size={15} />
                  {t("Als Standardprofil speichern")}
                </Button>
                <p className="social-help">
                  {t(
                    "Der Standard gilt für neue Designs und Vorlagen. Bereits gespeicherte Entwürfe behalten ihr eigenes Profil. Bestehende Texte und Farben ändern Sie gezielt im Design.",
                  )}
                </p>
                <Button
                  className="social-wide"
                  variant="quiet"
                  disabled={readonly}
                  onClick={() =>
                    update(draft => {
                      draft.brand = clone(defaultBrand);
                    })
                  }
                >
                  {t("Standardprofil in diesen Entwurf übernehmen")}
                </Button>
              </>
            )}
            {tab === "layers" && (
              <>
                <div className="social-panel-title">
                  <h2>{t("Ebenen")}</h2>
                  <span>
                    {slide.elements.length}
                    {" " + t("/ 100 · vorne nach hinten")}
                  </span>
                </div>
                <div className="social-layer-tools">
                  <Button disabled={readonly || selected.length < 2} onClick={() => patchSelected({ groupId: uid() })}>
                    <Group size={16} />
                    {t("Gruppieren")}
                  </Button>
                  <IconButton
                    label={t("Gruppierung lösen")}
                    disabled={readonly || !selected.some(item => item.groupId)}
                    onClick={() => patchSelected({ groupId: undefined })}
                  >
                    <Ungroup size={17} />
                  </IconButton>
                  <IconButton
                    label={t("Horizontal gleichmäßig verteilen")}
                    disabled={readonly || selected.filter(item => !item.locked).length < 3}
                    onClick={distribute}
                  >
                    <AlignHorizontalDistributeCenter size={18} />
                  </IconButton>
                </div>
                <div className="social-layer-list">
                  {[...slide.elements].reverse().map((element, index) => (
                    <div
                      key={element.id}
                      className={`social-layer ${selectedIds.includes(element.id) ? "active" : ""} ${element.hidden ? "social-layer--hidden" : ""}`}
                    >
                      <button
                        className="social-layer-select"
                        type="button"
                        aria-pressed={selectedIds.includes(element.id)}
                        onClick={event =>
                          select(
                            event.shiftKey
                              ? selectedIds.includes(element.id)
                                ? selectedIds.filter(id => id !== element.id)
                                : [...selectedIds, element.id]
                              : [element.id],
                          )
                        }
                      >
                        <span>
                          {element.type === "text" ? (
                            <Type size={16} />
                          ) : element.type === "image" ? (
                            <ImagePlus size={16} />
                          ) : (
                            <Shapes size={16} />
                          )}
                        </span>
                        <span>
                          {element.name || t("Ebene")}
                          {element.groupId && <small>{t("Gruppe")}</small>}
                        </span>
                      </button>
                      <div className="social-layer-buttons">
                        <IconButton
                          label={
                            element.hidden
                              ? t("Einblenden: {0}", { 0: element.name })
                              : t("Ausblenden: {0}", { 0: element.name })
                          }
                          disabled={readonly}
                          onClick={() =>
                            update(draft => {
                              const item = draft.slides[slideIndex].elements.find(item => item.id === element.id)!;
                              item.hidden = !item.hidden;
                            })
                          }
                        >
                          {element.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                        </IconButton>
                        <IconButton
                          label={
                            element.locked
                              ? t("Entsperren: {0}", { 0: element.name })
                              : t("Sperren: {0}", { 0: element.name })
                          }
                          disabled={readonly}
                          onClick={() =>
                            update(draft => {
                              const item = draft.slides[slideIndex].elements.find(item => item.id === element.id)!;
                              item.locked = !item.locked;
                            })
                          }
                        >
                          {element.locked ? <LockKeyhole size={14} /> : <UnlockKeyhole size={14} />}
                        </IconButton>
                        <IconButton
                          label={t("Nach vorne: {0}", { 0: element.name })}
                          disabled={readonly || index === 0 || element.locked}
                          onClick={() => stepLayer(element.id, 1)}
                        >
                          <ChevronUp size={14} />
                        </IconButton>
                        <IconButton
                          label={t("Nach hinten: {0}", { 0: element.name })}
                          disabled={readonly || index === slide.elements.length - 1 || element.locked}
                          onClick={() => stepLayer(element.id, -1)}
                        >
                          <ChevronDown size={14} />
                        </IconButton>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {tab === "caption" && (
              <>
                <div className="social-panel-title">
                  <h2>{t("Text zum Post")}</h2>
                  <span>{t("Wird als Caption-Datei mit exportiert")}</span>
                </div>
                <Field label="Caption">
                  <Textarea
                    rows={16}
                    maxLength={2200}
                    value={project.caption}
                    disabled={readonly}
                    onChange={event =>
                      update(draft => {
                        draft.caption = event.target.value;
                      }, "caption")
                    }
                  />
                </Field>
                <div className="social-caption-count">
                  {project.caption.length}
                  {" " + t("/ 2.200 Zeichen")}
                </div>
                <div className="social-new-actions">
                  <Button onClick={() => void copyCaption()}>
                    <Copy size={15} />
                    {t("Kopieren")}
                  </Button>
                  <Button
                    onClick={() =>
                      downloadBlob(
                        new Blob([project.caption], { type: "text/plain;charset=utf-8" }),
                        `${safeFilename(project.title)}-caption.txt`,
                      )
                    }
                  >
                    <Download size={15} />
                    TXT
                  </Button>
                </div>
                <Field label={t("Stichworte")} hint={t("Mit Kommas trennen. Nur zur Suche in Ihren Entwürfen.")}>
                  <Input
                    value={project.tags.join(", ")}
                    disabled={readonly}
                    onChange={event =>
                      update(draft => {
                        draft.tags = event.target.value
                          .split(",")
                          .slice(0, 20)
                          .map(value => value.trim().slice(0, 60));
                      }, "tags")
                    }
                  />
                </Field>
                <p className="social-help">
                  {t(
                    "Das Studio veröffentlicht nichts auf Social Media. Prüfen Sie Text, Bildrechte und Links vor dem Posten.",
                  )}
                </p>
              </>
            )}
          </div>
        </aside>
        <section className="social-center" aria-label={t("Design bearbeiten")}>
          <div className="social-canvas-toolbar">
            <div className="social-format">
              <Select
                aria-label={t("Design-Format")}
                value={project.formatId}
                disabled={readonly || project.kind === "reel"}
                onChange={event => changeFormat(event.target.value as FormatId)}
              >
                {FORMATS.map(item => (
                  <option key={item.id} value={item.id}>
                    {t(item.label)} · {item.ratio}
                  </option>
                ))}
              </Select>
            </div>
            <div className="social-canvas-options">
              <button type="button" className="studio-format-copy" disabled={readonly} onClick={openFormatCopy}>
                <Copy size={14} />
                {t("Formatkopie")}
              </button>
              {replaceable && (
                <button type="button" className="studio-format-copy" disabled={readonly} onClick={openReplacement}>
                  <ImagePlus size={14} />
                  {t("Medien ersetzen")}
                </button>
              )}
              <button type="button" aria-pressed={safeGuides} onClick={() => setSafeGuides(value => !value)}>
                {t("Ränder")}
              </button>
              <button type="button" aria-pressed={snapping} onClick={() => setSnapping(value => !value)}>
                {t("Einrasten")}
              </button>
              <span>{Math.round((canvasWidth / format.width) * 100)} %</span>
            </div>
          </div>
          <div ref={board} className="social-canvas-board">
            <div className="social-canvas-fit" style={{ width: canvasWidth }}>
              <CanvasStage
                project={project}
                index={slideIndex}
                selectedIds={selectedIds}
                playing={playing}
                timeMs={timeMs}
                safeGuides={safeGuides}
                snapping={snapping}
                disabled={readonly}
                onSelect={select}
                onStart={() => remember()}
                onTransform={elements => {
                  const changed = new Map(elements.map(item => [item.id, item]));
                  const next = clone(projectRef.current);
                  next.slides[slideIndex].elements = next.slides[slideIndex].elements.map(
                    item => changed.get(item.id) || item,
                  );
                  replace(next);
                }}
                onCommit={() => {
                  lastEdit.current.key = "";
                }}
              />
            </div>
            {loading && (
              <div className="social-loading-overlay" role="status">
                {t("Entwurf wird geladen …")}
              </div>
            )}
          </div>
          <div className="social-canvas-bottom">
            <span>
              {format.width} × {format.height} px
            </span>
            <span>
              {selected.length
                ? t("{0} Ebene{1} ausgewählt", { 0: selected.length, 1: selected.length === 1 ? "" : "n" })
                : t("Text oder Objekt auswählen")}
            </span>
            <Button
              className="social-mobile-properties"
              onClick={() => {
                setInspectorOpen(true);
                setLibraryOpen(false);
              }}
            >
              <SlidersHorizontal size={16} />
              {t("Bearbeiten")}
            </Button>
          </div>
          <div className="social-timeline">
            <div className="social-timeline-heading">
              <div>
                <IconButton
                  label={playing ? t("Vorschau pausieren") : t("Bewegte Vorschau abspielen")}
                  onClick={() => {
                    if (timeMs >= duration) setTimeMs(0);
                    setPlaying(value => !value);
                    setSelectedIds([]);
                  }}
                >
                  {playing ? <Pause size={17} /> : <Play size={17} />}
                </IconButton>
                <strong>
                  {(timeMs / 1000).toFixed(1)}
                  <span> / {(duration / 1000).toFixed(1)} s</span>
                </strong>
                <button className="social-kind-toggle" type="button" disabled={readonly} onClick={toggleKind}>
                  {project.kind === "reel" ? "Reel" : "Post"}
                  <ChevronDown size={13} />
                </button>
              </div>
              <div>
                <IconButton
                  label={t("Slide nach links")}
                  disabled={readonly || slideIndex === 0}
                  onClick={() => moveSlide(-1)}
                >
                  <ChevronLeft size={16} />
                </IconButton>
                <IconButton
                  label={t("Slide nach rechts")}
                  disabled={readonly || slideIndex === project.slides.length - 1}
                  onClick={() => moveSlide(1)}
                >
                  <ChevronRight size={16} />
                </IconButton>
                <IconButton
                  label={t("Slide duplizieren")}
                  disabled={readonly || project.slides.length >= 30}
                  onClick={copySlide}
                >
                  <Copy size={16} />
                </IconButton>
                <IconButton
                  label={t("Slide löschen")}
                  disabled={readonly || project.slides.length === 1}
                  onClick={removeSlide}
                >
                  <Trash2 size={16} />
                </IconButton>
              </div>
            </div>
            <input
              className="social-time-scrubber"
              aria-label={t("Abspielposition")}
              type="range"
              min="0"
              max={duration}
              step="33"
              value={timeMs}
              onChange={event => {
                setTimeMs(Number(event.target.value));
                setPlaying(true);
              }}
            />
            <div className="social-slide-strip">
              {project.slides.map((item, index) => (
                <button
                  type="button"
                  className={`social-slide-thumbnail ${slideIndex === index ? "active" : ""}`}
                  aria-label={t("Slide {0}: {1}", { 0: index + 1, 1: item.name })}
                  aria-pressed={slideIndex === index}
                  key={item.id}
                  disabled={readonly}
                  onClick={() => selectSlide(index)}
                >
                  <CanvasPreview project={project} index={index} label={item.name} />
                  <span>
                    <strong>{index + 1}</strong>
                    {(item.durationMs / 1000).toFixed(1)} s
                  </span>
                </button>
              ))}
              <button
                className="social-add-slide"
                type="button"
                disabled={readonly || project.slides.length >= 30}
                onClick={addSlide}
              >
                <Plus size={19} />
                <span>Slide</span>
              </button>
            </div>
          </div>
        </section>
        <aside
          className={`social-inspector-host ${inspectorOpen ? "social-sheet--open" : ""}`}
          aria-label={t("Eigenschaften bearbeiten")}
        >
          <header className="social-sheet-heading">
            <h2>{t("Bearbeiten")}</h2>
            <IconButton label={t("Eigenschaften schließen")} onClick={() => setInspectorOpen(false)}>
              <X size={18} />
            </IconButton>
          </header>
          <SocialInspector
            project={project}
            slide={slide}
            selected={selected}
            disabled={readonly}
            onPatch={patchSelected}
            onSlidePatch={patchSlide}
            onAlign={align}
            onDuplicate={duplicateSelected}
            onDelete={removeSelected}
            onReorder={reorder}
          />
          <div className="social-project-actions">
            <Button variant="quiet" disabled={readonly} onClick={cloneCurrent}>
              <Copy size={15} />
              {t("Als Kopie bearbeiten")}
            </Button>
            {revision.current > 0 && (
              <Button variant="quiet" disabled={readonly} onClick={() => void archive()}>
                <FolderOpen size={15} />
                {t("Entwurf archivieren")}
              </Button>
            )}
          </div>
        </aside>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={event => void upload(event)}
      />
      <input
        ref={videoInput}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm"
        hidden
        onChange={event => void uploadVideo(event)}
      />
      <input
        ref={importInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={event => void importProject(event)}
      />
      {formatCopy && (
        <Modal
          title={t("Formatkopie erstellen")}
          description={t("Ein separates Design mit denselben Inhalten. Das Original bleibt erhalten.")}
          onClose={() => setFormatCopy(false)}
          footer={
            <Button variant="primary" disabled={targetReel && duration > 90000} onClick={makeFormatCopy}>
              {t("Formatkopie erstellen")}
            </Button>
          }
        >
          <div className="studio-workflow">
            <Field label={t("Zielformat")}>
              <Select
                value={targetReel ? "reel" : targetFormat}
                onChange={event => {
                  setTargetReel(event.target.value === "reel");
                  setTargetFormat(event.target.value === "reel" ? "story" : (event.target.value as FormatId));
                }}
              >
                {FORMATS.map(item => (
                  <option key={item.id} value={item.id}>
                    {t(item.label)} · {item.ratio}
                  </option>
                ))}
                <option value="reel">{t("Als Reel (9:16)")}</option>
              </Select>
            </Field>
            {targetReel && duration > 90000 && (
              <p className="social-help" role="status">
                {t("Reels brauchen 9:16 und dürfen höchstens 90 Sekunden lang sein.")}
              </p>
            )}
          </div>
        </Modal>
      )}
      {newDesignOpen && (
        <Modal
          title={t("Neues Design")}
          description={t("Wählen Sie das Format für Ihren Entwurf.")}
          onClose={() => setNewDesignOpen(false)}
        >
          <div className="social-new-choices">
            <button type="button" onClick={() => makeNew("post")}>
              <ImagePlus size={20} />
              <span>
                <strong>{t("Beitrag")}</strong>
                <small>{t("Ein Bild · 4:5")}</small>
              </span>
            </button>
            <button type="button" onClick={() => makeNew("carousel")}>
              <Layers3 size={20} />
              <span>
                <strong>Carousel</strong>
                <small>{t("Zwei Slides zum Start · 4:5")}</small>
              </span>
            </button>
            <button type="button" onClick={() => makeNew("reel")}>
              <Film size={20} />
              <span>
                <strong>Reel</strong>
                <small>{t("Video im Hochformat · 9:16")}</small>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNewDesignOpen(false);
                openProjects(false);
              }}
            >
              <PanelsTopLeft size={20} />
              <span>
                <strong>{t("Vorlage wählen")}</strong>
                <small>{t("Ein Layout als neues Design öffnen")}</small>
              </span>
            </button>
          </div>
        </Modal>
      )}
      {pendingAction && (
        <Modal
          title={t("Änderungen behalten?")}
          onClose={() => {
            if (!saving) setPendingAction(null);
          }}
          description={t("Dieser Entwurf enthält ungespeicherte Änderungen.")}
          footer={
            <>
              <Button
                disabled={saving}
                onClick={() => {
                  const action = pendingAction;
                  setPendingAction(null);
                  action();
                }}
              >
                {t("Ohne Speichern wechseln")}
              </Button>
              <Button
                variant="primary"
                busy={saving}
                onClick={() =>
                  void (async () => {
                    if ((await save()) && JSON.stringify(projectRef.current) === savedKeyRef.current) {
                      const action = pendingAction;
                      setPendingAction(null);
                      action();
                    }
                  })()
                }
              >
                {t("Speichern & wechseln")}
              </Button>
              <Button variant="quiet" disabled={saving} onClick={() => setPendingAction(null)}>
                {t("Hier bleiben")}
              </Button>
            </>
          }
        >
          <p>
            {t(
              "Speichern Sie Ihren Entwurf, bevor Sie wechseln. Bei einem Speicherfehler bleiben Ihre Änderungen hier erhalten.",
            )}
          </p>
          {error && <Notice tone="error">{t(error)}</Notice>}
        </Modal>
      )}
      {exportOpen && (
        <Modal
          title={t("Design exportieren")}
          onClose={() => {
            if (!exporting) setExportOpen(false);
          }}
          description={`${project.title} · ${format.width} × ${format.height} px${dirty ? ` · ${t("aktueller ungespeicherter Stand")}` : ""}`}
        >
          <div className="social-export-dialog">
            <Field label={t("Dateiformat")}>
              <Select
                value={exportFormat}
                disabled={exporting}
                onChange={event => setExportFormat(event.target.value as ExportFormat)}
              >
                <option value="png">{t("PNG · scharfes Bild")}</option>
                <option value="jpeg">{t("JPEG · kompaktes Bild")}</option>
                <option value="video">{t("MP4 · animiertes Video")}</option>
                <option value="json">{t("Social-Projekt · weiterbearbeiten")}</option>
              </Select>
            </Field>
            {exportFormat === "png" && (
              <Toggle
                label={t("Hintergrund transparent exportieren")}
                checked={exportTransparent}
                onChange={setExportTransparent}
              />
            )}
            <p className="social-help">
              {exportFormat === "video"
                ? t(
                    "{0} Sekunden · 30 Bilder pro Sekunde · ohne Ton. Falls H.264 in Ihrem Browser nicht verfügbar ist, erhalten Sie eine echte WebM-Datei.",
                    { 0: (duration / 1000).toFixed(1) },
                  )
                : exportFormat === "json"
                  ? t(
                      "Enthält bearbeitbare Ebenen, Slides, Markenprofil und Caption. Hochgeladene Bilder bleiben mit dieser Website verknüpft.",
                    )
                  : project.slides.length > 1
                    ? t("Alle Slides als ZIP, inklusive Caption und bearbeitbarer Projektdatei.")
                    : t("Ihr Design wird in voller Auflösung exportiert.")}
            </p>
            <Button variant="primary" className="social-wide" busy={exporting} onClick={() => void startExport()}>
              <Download size={17} />
              {t("Aktuellen Entwurf exportieren")}
            </Button>
            <section className="social-export-batch">
              <h3>{t("Gespeicherte Serie")}</h3>
              <p className="social-help">
                {t(
                  "Exportiert gespeicherte Entwürfe dieser Website. Ungespeicherte Änderungen sind nur im Export des aktuellen Entwurfs enthalten.",
                )}
              </p>
              <Field label={t("Inhalte")}>
                <Select
                  value={batchKind}
                  disabled={exporting}
                  onChange={event => setBatchKind(event.target.value as "post" | "reel")}
                >
                  <option value="post">{savedDesigns.filter(item => item.kind === "post").length} Posts</option>
                  <option value="reel">{savedDesigns.filter(item => item.kind === "reel").length} Reels</option>
                </Select>
              </Field>
              <Button
                className="social-wide"
                disabled={exporting || !savedDesigns.some(item => item.kind === batchKind)}
                onClick={() => void startExport("batch")}
              >
                <Download size={16} />
                {t("Serie als ZIP exportieren")}
              </Button>
            </section>
            {progress && (
              <div className="social-export-progress" role="status">
                <progress max="1" value={progress.fraction} />
                <span>{exportProgressText(progress.label, t)}</span>
                {exporting && (
                  <Button onClick={() => exportController.current?.abort()}>{t("Export abbrechen")}</Button>
                )}
              </div>
            )}
            {exportError && <Notice tone="error">{t(exportError)}</Notice>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function AssetGrid({
  assets,
  onSelect,
  disabled,
}: {
  assets: SocialAsset[];
  onSelect: (asset: SocialAsset) => void;
  disabled?: boolean;
}) {
  return (
    <div className="social-asset-grid">
      {assets.map(asset => (
        <button type="button" key={`${asset.src}-${asset.id}`} disabled={disabled} onClick={() => onSelect(asset)}>
          {isVideoAsset(asset) ? (
            <span className="social-video-tile">
              <Film size={21} />
              <small>{(asset.durationMs / 1000).toLocaleString("de", { maximumFractionDigits: 1 })} s</small>
            </span>
          ) : (
            <img src={asset.src} alt="" loading="lazy" />
          )}
          <span>{asset.name}</span>
        </button>
      ))}
    </div>
  );
}
function ShapeGlyph({ shape }: { shape: string }) {
  const path: Record<string, string> = {
    triangle: "M16 4 29 28H3Z",
    diamond: "M16 2 30 16 16 30 2 16Z",
    hexagon: "M9 3H23L31 16 23 29H9L1 16Z",
    star: "m16 2 4 9 10 1-8 7 2 11-8-5-9 5 2-11-7-7 10-1Z",
    arrow: "M2 11H19V4L30 16 19 28V21H2Z",
    lightning: "M18 1 5 18H15L12 31 28 12H18Z",
    speech: "M3 3H29V23H15L7 30V23H3Z",
    arch: "M4 30V16C4 0 28 0 28 16V30Z",
    cross: "M11 2H21V11H30V21H21V30H11V21H2V11H11Z",
    heart: "M16 29 3 16C-6 4 10-4 16 7 22-4 38 4 29 16Z",
    check: "m3 15 8 8L29 5 31 9 11 29 1 19Z",
    wave: "M1 12Q8 2 16 12T31 12V22Q24 32 16 22T1 22Z",
  };
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      {path[shape] ? (
        <path d={path[shape]} />
      ) : shape === "ellipse" || shape === "ring" ? (
        <circle
          cx="16"
          cy="16"
          r="12"
          fill={shape === "ring" ? "none" : undefined}
          stroke="currentColor"
          strokeWidth="4"
        />
      ) : shape === "line" ? (
        <path d="M2 16H30" stroke="currentColor" strokeWidth="3" />
      ) : (
        <rect x="3" y="5" width="26" height="22" rx={shape === "pill" ? 11 : shape === "ticket" ? 6 : 1} />
      )}
    </svg>
  );
}
export default SocialStudio;
