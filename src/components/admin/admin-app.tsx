"use client";
import "@/lib/zod-csp";

import { AdminLanguageSwitch, useAdminLanguage } from "./admin-language";
import { DEFAULT_ADMIN_LANGUAGE, parseAdminLanguage, type AdminMessage } from "@/lib/admin-i18n/locale";
import type { AdminRole } from "@/lib/auth-session";
import { draftPartLabels, hashSignatures, reconcileDraft, signDraft } from "@/lib/draft-merge";
import type { DraftConflict, DraftPart, DraftSignatures } from "@/lib/draft-merge";
import { DraftConflictNotice } from "./draft-conflict-notice";
import { canOpenWorkspace, workspaceHome, workspaceViewVisible } from "@/lib/team/permissions";
import { ModulePanel } from "./module-panel";

import {
  CreatorLibraryContext,
  CommerceLibraryContext,
  Scroll3dLibraryContext,
  HospitalityLibraryContext,
} from "./section-library-context";
import { downloadBrowserDraft } from "./browser-draft";
import { withCommerceVisibility } from "@/lib/commerce/pages";
import { SocialStudioLoader } from "./social-studio-loader";
import { FlyerStudioLoader } from "./flyer-studio-loader";
import { PresentationStudioLoader } from "./presentation-studio-loader";
import { PostPlannerLoader } from "./post-planner-loader";
import type { SocialNavigationGuard } from "@/components/social/social-workflow-nav";
import type { AssistantActionId, SocialSuggestion } from "@/lib/assistant/model";
import { CmsAssistantLoader } from "./cms-assistant-loader";
import { AdminLinkProvider } from "./link-sources";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, CalendarDays, LogOut, Newspaper, Palette, PanelLeftClose, Users, KeyRound } from "lucide-react";
import type {
  AdminBootstrap,
  CmsState,
  Inquiry,
  MediaAsset,
  PageContent,
  SiteSettings,
  WebsiteContent,
} from "@/lib/types";
import {
  ApiError,
  Button,
  CircleHelp,
  ExternalLink,
  IconButton,
  Image,
  LayoutDashboard,
  LoaderCircle,
  Mail,
  Menu,
  Notice,
  Pencil,
  RefreshCw,
  Settings2,
  X,
  adminSession,
  api,
  clone,
  errorMessage,
  formatDate,
} from "./admin-ui";
import { SessionDialog } from "./session-dialog";
import {
  DRAFT_RECOVERY_KEY,
  parseRecovery,
  recoveryDecision,
  recoveryRecord,
  restoreRecovery,
  type DraftRecovery,
} from "@/lib/draft-recovery";
import { WorkspaceSearch, type WorkspaceShortcut } from "./workspace-search";
import { settingAreaTerms } from "@/lib/admin-settings-search";
import { mediaUsage } from "@/lib/media-usage";
import { prepareImageForUpload } from "@/lib/media-upload-prepare";
import { emptyMenu } from "@/lib/restaurant-menu/model";
import type { DraftActions } from "./hospitality-draft-actions";
import type { PageOverviewState } from "./page-overview";
import { equal as sameContent } from "@/lib/publication-changes";
import { publicationFailure, type PublicationFailure } from "./publication-failure";
import type { PreviewDevice } from "./preview-frame";
import { hasBilingualHomepage, publishedPagePath } from "@/lib/site-languages";
import type { RouteTemplateKey } from "@/lib/route-template-keys";
import { settingTabs, type SettingTab } from "./setting-tabs";
import { browserTourComplete, markBrowserTourComplete } from "./tour-progress";
import type { GuideTarget } from "./help-guide-viewer";
import type { GuideTourStep } from "@/lib/help-guides";
import { siteMediaUploadedEvent } from "@/components/site/editable";

import { ShieldCheck, ClipboardList, UtensilsCrossed, Printer, Presentation } from "lucide-react";
import { WorkspaceNavigation, workspaceShellClass } from "./workspace-navigation";
import { brandCandidates, cmsAccentVariables, deriveCmsAccent } from "@/lib/cms-accent";
import { CMS_SCHEME_EVENT, CmsSchemeSetting, readCmsScheme, type CmsScheme } from "./cms-scheme";
import { useMemo, type CSSProperties } from "react";
// Every area is a file of its own, fetched when it is opened (workspace-areas.tsx).
import {
  AppointmentsManager,
  BlogManager,
  BusinessStudio,
  CommerceManager,
  Dashboard,
  DesignStudio,
  GuidedTour,
  HelpPanel,
  InquiryInbox,
  MediaManager,
  PageEditor,
  PageOverview,
  PersonalAccount,
  PublicationReview,
  ReservationsManager,
  RestaurantMenuManager,
  RouteTemplateEditor,
  SecurityCenter,
  SiteSettingsPanel,
  TeamPanel,
  WorkspaceAppSettings,
} from "./workspace-areas";

export type AdminView =
  | "client-portal"
  | "google-ads"
  | "pages"
  | "flyers"
  | "presentations"
  | "design"
  | "appointments"
  | "restaurant-menu"
  | "reservations"
  | "club"
  | "coach"
  | "security"
  | "newsletter"
  | "team"
  | "account"
  | "analytics"
  | "agents"
  | "dashboard"
  | "editor"
  | "templates"
  | "blog"
  | "media"
  | "inquiries"
  | "settings"
  | "documents"
  | "commerce"
  | "social"
  | "planner"
  | "help";
const nav = [
  { id: "client-portal", label: "Coaching-Kunden", icon: Users },
  { id: "google-ads", label: "Google Ads", icon: Search },
  { id: "appointments", label: "Termine", icon: CalendarDays },
  { id: "restaurant-menu", label: "Speisen & Getränke", icon: UtensilsCrossed },
  { id: "reservations", label: "Reservierungen", icon: CalendarDays },
  { id: "coach", label: "Coach Studio", icon: ClipboardList },
  { id: "club", label: "Vereinsverwaltung", icon: Users },
  { id: "analytics", label: "Webanalyse", icon: LayoutDashboard },
  { id: "newsletter", label: "Newsletter", icon: Mail },
  { id: "agents", label: "KI & Agenten", icon: Settings2 },
  { id: "dashboard", label: "Übersicht", icon: LayoutDashboard },
  { id: "pages", label: "Seiten bearbeiten", icon: Pencil },
  { id: "design", label: "Design", icon: Palette },
  { id: "blog", label: "Beiträge", icon: Newspaper },
  { id: "templates", label: "Seitenvorlagen", icon: LayoutDashboard },
  { id: "media", label: "Medien", icon: Image },
  { id: "inquiries", label: "Anfragen", icon: Mail },
  { id: "settings", label: "Einstellungen", icon: Settings2 },
  { id: "security", label: "Sicherheit", icon: ShieldCheck },
  { id: "documents", label: "Vorlagen", icon: Newspaper },
  { id: "flyers", label: "Flyer Studio", icon: Printer },
  { id: "presentations", label: "Präsentationen", icon: Presentation },
  { id: "commerce", label: "Shop", icon: Newspaper },
  { id: "social", label: "Social-Studio", icon: Palette },
  { id: "planner", label: "Post-Planer", icon: CalendarDays },
  { id: "team", label: "Team & Zugänge", icon: Users },
  { id: "account", label: "Mein Zugang", icon: KeyRound },
  { id: "help", label: "Hilfe", icon: CircleHelp },
] as const;
type ToastAction = { label: string; run: () => void };
/** "Seiten bearbeiten" opens the page overview; the editor itself is reached from there or directly (deep link, search, review). */
const viewLabel = (view: AdminView) => nav.find(item => item.id === (view === "editor" ? "pages" : view))?.label ?? "";
const pagesUrl = (view: "pages" | "editor", pageId?: string) =>
  view === "pages" ? "/admin?view=pages" : "/admin?view=editor" + (pageId ? "&page=" + encodeURIComponent(pageId) : "");
type Toast = { id: string; message: string | readonly AdminMessage[]; error: boolean; action?: ToastAction };

export function AdminApp({
  initialView = "dashboard",
  initialPageId,
  initialSocialProject,
  initialPlannerProject,
  initialRouteError,
  initialPresentationId,
  role = "owner",
}: {
  role?: AdminRole;
  initialView?: AdminView;
  initialPageId?: string;
  initialSocialProject?: string;
  initialPlannerProject?: string;
  initialRouteError?: string;
  initialPresentationId?: string;
}) {
  const { t: adminText, language, setWorkspaceLanguage } = useAdminLanguage();
  const owner = role === "owner";
  const [data, setData] = useState<AdminBootstrap | null>(null);
  const dataRef = useRef<AdminBootstrap | null>(null);
  const [content, setContent] = useState<WebsiteContent | null>(null);
  const contentRef = useRef<WebsiteContent | null>(null);
  const saved = useRef("");
  const allowedLeave = useRef(false);
  const bootstrapRequest = useRef<Promise<AdminBootstrap> | null>(null);
  const history = useRef<{ past: WebsiteContent[]; future: WebsiteContent[] }>({ past: [], future: [] });
  const [historyState, setHistoryState] = useState({ undo: false, redo: false });
  const ownerAccess = initialView === "account" && role === "owner";
  const [view, setView] = useState<AdminView>(ownerAccess ? "settings" : initialView);
  const [mobileNav, setMobileNav] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadingError, setLoadingError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [inquiryDirty, setInquiryDirty] = useState(false);
  const [settingsEntry, setSettingsEntry] = useState<SettingTab>(ownerAccess ? "security" : "general");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const assistantDraft = useRef({ snapshot: "", token: "" });
  const assistantSnapshot = content ? JSON.stringify(content) : "";
  if (assistantDraft.current.snapshot !== assistantSnapshot)
    assistantDraft.current = { snapshot: assistantSnapshot, token: crypto.randomUUID() };
  const [tourOpen, setTourOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // The parts a refused save collided on (empty: the stored draft changed, nothing is named).
  const [conflictParts, setConflictParts] = useState<DraftConflict[]>([]);
  // The server state the local content started from, part by part; the next save sends its fingerprints.
  const baseRef = useRef<DraftSignatures | null>(null);
  const [reauth, setReauth] = useState<{ resolve: (signedIn: boolean) => void } | null>(null);
  const [recovery, setRecovery] = useState<{
    record: DraftRecovery<WebsiteContent>;
    kind: "restore" | "merge" | "outdated";
  } | null>(null);
  const busyRef = useRef<string | null>(null);
  const [tourComplete, setTourComplete] = useState(false);
  const [socialDirty, setSocialDirty] = useState(false);
  const [flyerCreateRequest, setFlyerCreateRequest] = useState<string | undefined>();
  const [presentationCreateRequest, setPresentationCreateRequest] = useState<string | undefined>();
  const [presentationDirty, setPresentationDirty] = useState(false);
  const [plannerDirty, setPlannerDirty] = useState(false);
  const [plannerSource, setPlannerSource] = useState<string | undefined>(initialPlannerProject);
  const [connectionRequest, setConnectionRequest] = useState("");
  const [requestedSocialProject, setRequestedSocialProject] = useState<{ id: string; requestId: string } | undefined>(
    () =>
      initialSocialProject || initialPlannerProject
        ? { id: (initialSocialProject || initialPlannerProject)!, requestId: "initial" }
        : undefined,
  );
  const socialGuard = useRef<SocialNavigationGuard | null>(null),
    plannerGuard = useRef<SocialNavigationGuard | null>(null);
  const registerSocialGuard = useCallback((guard: SocialNavigationGuard | null) => {
    socialGuard.current = guard;
  }, []);
  const registerPlannerGuard = useCallback((guard: SocialNavigationGuard | null) => {
    plannerGuard.current = guard;
  }, []);
  const [templateStart, setTemplateStart] = useState<RouteTemplateKey>("blog-index");
  const [assistantPost, setAssistantPost] = useState<{ id: string; post: SocialSuggestion } | undefined>();
  const [mobileViewport, setMobileViewport] = useState(false);
  const [scheme, setScheme] = useState<CmsScheme>("auto");
  useEffect(() => {
    setScheme(readCmsScheme());
    const update = (event: Event) => setScheme((event as CustomEvent<CmsScheme>).detail ?? readCmsScheme());
    window.addEventListener(CMS_SCHEME_EVENT, update);
    return () => window.removeEventListener(CMS_SCHEME_EVENT, update);
  }, []);
  // The page editor is a focus mode: the navigation becomes a drawer on every screen size.
  const focusMode = view === "editor" || view === "design";
  const drawerMode = mobileViewport || focusMode;
  const drawerModeRef = useRef(drawerMode);
  drawerModeRef.current = drawerMode;
  const sidebarRef = useRef<HTMLElement>(null);
  const navOpener = useRef<HTMLButtonElement | null>(null);
  const drawerOpen = drawerMode && mobileNav && !tourOpen;
  const drawerState = useRef({ open: false, tour: false });
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1180px)");
    const update = () => {
      const focusMovesToHiddenNav = query.matches && sidebarRef.current?.contains(document.activeElement);
      setMobileViewport(query.matches);
      if (!query.matches) setMobileNav(false);
      if (focusMovesToHiddenNav)
        requestAnimationFrame(() => {
          if (!drawerState.current.open && !drawerState.current.tour)
            document.querySelector<HTMLElement>(".cms-nav-toggle")?.focus({ preventScroll: true });
        });
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    drawerState.current = { open: drawerOpen, tour: tourOpen };
    if (tourOpen) setMobileNav(false);
  }, [drawerOpen, tourOpen]);
  useEffect(() => {
    if (!drawerOpen) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    const bodyOverflow = document.body.style.overflow;
    const pageOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    const getFocusable = () =>
      Array.from(sidebar.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), [tabindex='0']")).filter(
        element =>
          element.getClientRects().length > 0 &&
          getComputedStyle(element).visibility !== "hidden" &&
          !element.closest("[inert]"),
      );
    const focusFirst = () =>
      (sidebar.querySelector<HTMLElement>(".cms-nav-close") || getFocusable()[0] || sidebar).focus({
        preventScroll: true,
      });
    const frame = requestAnimationFrame(focusFirst);
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMobileNav(false);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && ["s", "z", "y"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) {
        event.preventDefault();
        sidebar.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || !focusable.includes(document.activeElement as HTMLElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !focusable.includes(document.activeElement as HTMLElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Node && !sidebar.contains(event.target)) focusFirst();
    };
    document.addEventListener("keydown", onKeydown, true);
    document.addEventListener("focusin", onFocus, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeydown, true);
      document.removeEventListener("focusin", onFocus, true);
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = pageOverflow;
      requestAnimationFrame(() => {
        if (drawerState.current.open || drawerState.current.tour) return;
        const target = drawerModeRef.current
          ? navOpener.current || document.querySelector<HTMLElement>(".cms-nav-toggle")
          : sidebar.querySelector<HTMLElement>('nav [aria-current="page"]');
        if (target?.isConnected && target.getClientRects().length && !target.closest("[inert]"))
          target.focus({ preventScroll: true });
      });
    };
  }, [drawerOpen]);
  const dirty = Boolean(content && JSON.stringify(content) !== saved.current);
  const dataVersion = useRef(0);
  const commitData = useCallback(
    (next: AdminBootstrap) => {
      dataVersion.current++;
      // Every newly adopted server draft is the base of the next save (src/lib/draft-merge.ts).
      if (next.state.draft !== dataRef.current?.state.draft) baseRef.current = signDraft(next.state.draft);
      dataRef.current = next;
      setData(next);
      setWorkspaceLanguage(parseAdminLanguage(next.state.draft.config.defaultAdminLanguage) ?? DEFAULT_ADMIN_LANGUAGE);
    },
    [setWorkspaceLanguage],
  );
  function replaceContent(next: WebsiteContent) {
    contentRef.current = next;
    setContent(next);
  }
  const toast = useCallback((message: Toast["message"], error = false, action?: ToastAction) => {
    const id = crypto.randomUUID();
    setToasts(previous => [...previous.slice(-2), { id, message, error, action }]);
    const timer = setTimeout(
      () => setToasts(previous => previous.filter(item => item.id !== id)),
      action ? 30000 : error ? 11000 : 6000,
    );
    timers.current.push(timer);
  }, []);
  useEffect(() => {
    if (initialRouteError) toast(initialRouteError, true);
  }, [initialRouteError, toast]);
  useEffect(() => {
    let active = true;
    const request = (bootstrapRequest.current ||= api<AdminBootstrap>("/api/admin/bootstrap"));
    void request
      .then(result => {
        if (!active) return;
        commitData(result);
        contentRef.current = clone(result.state.draft);
        setContent(contentRef.current);
        saved.current = JSON.stringify(result.state.draft);
        try {
          const record = parseRecovery(window.localStorage.getItem(DRAFT_RECOVERY_KEY));
          const decision = recoveryDecision(record, result.state.revision, result.state.draft);
          if (record && decision !== "none")
            setRecovery({ record: record as DraftRecovery<WebsiteContent>, kind: decision });
          else if (record) window.localStorage.removeItem(DRAFT_RECOVERY_KEY);
        } catch {
          /* Storage can be blocked; recovery is optional. */
        }
        const complete = browserTourComplete();
        setTourComplete(complete);
        // A deep link to a page that no longer exists falls back to the overview instead of a different page.
        if (
          initialView === "editor" &&
          initialPageId &&
          !result.state.draft.pages.some(page => page.id === initialPageId)
        ) {
          setEditorPage(undefined);
          setView("pages");
          toast("Diese Seite gibt es im Entwurf nicht mehr. Wählen Sie eine Seite aus der Übersicht.", true);
        }
        // The CMS always opens on the overview; the intro starts from there ("Geführte Tour starten") or from Help.
      })
      .catch(error => {
        if (active) setLoadingError(errorMessage(error));
      });
    return () => {
      active = false;
      timers.current.forEach(clearTimeout);
    };
  }, [initialView, initialPageId, commitData, toast]);
  useEffect(() => {
    const handleUpload = (event: Event) => {
      const asset = (event as CustomEvent<MediaAsset>).detail;
      const current = dataRef.current;
      if (!current || !asset?.id || !asset.url || current.media.some(item => item.id === asset.id)) return;
      const next = { ...current, media: [asset, ...current.media] };
      dataRef.current = next;
      setData(next);
    };
    window.addEventListener(siteMediaUploadedEvent, handleUpload);
    return () => window.removeEventListener(siteMediaUploadedEvent, handleUpload);
  }, []);
  function updateContent(next: WebsiteContent) {
    const previous = contentRef.current;
    if (previous && JSON.stringify(previous) === JSON.stringify(next)) return;
    if (previous) history.current.past = [...history.current.past.slice(-69), clone(previous)];
    history.current.future = [];
    setHistoryState({ undo: history.current.past.length > 0, redo: false });
    replaceContent(next);
  }
  function undo() {
    const previous = history.current.past.pop();
    if (!previous || !contentRef.current) return;
    history.current.future.push(clone(contentRef.current));
    replaceContent(previous);
    setHistoryState({ undo: history.current.past.length > 0, redo: true });
  }
  function redo() {
    const next = history.current.future.pop();
    if (!next || !contentRef.current) return;
    history.current.past.push(clone(contentRef.current));
    replaceContent(next);
    setHistoryState({ undo: true, redo: history.current.future.length > 0 });
  }
  function showCollisions(parts: DraftConflict[]) {
    setConflict(true);
    setConflictParts(parts);
    const named = parts.filter(part => part.reason !== "invalid");
    toast(
      named.length
        ? [
            {
              message: "Nicht gespeichert, weil inzwischen auch an anderer Stelle geändert: {p1}",
              values: { p1: draftPartLabels(named, adminText) },
            },
          ]
        : "Der Entwurf wurde zwischenzeitlich geändert. Übernehmen Sie den aktuellen Stand, bevor Sie weiter speichern.",
      true,
    );
  }
  function handleMutationError(error: unknown, retry?: () => void) {
    if (error instanceof ApiError && error.status === 409) {
      const parts = error.data?.conflicts;
      showCollisions(Array.isArray(parts) ? (parts as DraftConflict[]) : []);
    } else {
      const recoverable = !(error instanceof ApiError) || error.status === 401 || error.status >= 500;
      toast(
        error instanceof ApiError && error.messages?.length ? error.messages : errorMessage(error),
        true,
        retry && recoverable ? { label: "Erneut versuchen", run: retry } : undefined,
      );
    }
  }
  /**
   * Sends the content with the fingerprints of the state it started from, so the server merges what others saved
   * meanwhile, and adopts the answer. Returns the parts taken over from others and the parts that collide with what
   * was typed while the save was under way.
   */
  async function storeDraft(submitted: WebsiteContent) {
    // Without Web Crypto (a plain-HTTP address) no fingerprints are sent and the revision alone decides, as before.
    const base = baseRef.current ? await hashSignatures(baseRef.current).catch(() => undefined) : undefined;
    const result = await api<{ state: CmsState; merged?: DraftPart[] }>("/api/admin/content", {
      method: "PUT",
      body: JSON.stringify({ content: submitted, revision: dataRef.current!.state.revision, base }),
    });
    const merged = result.merged ?? [];
    const current = contentRef.current!;
    const untouched = JSON.stringify(current) === JSON.stringify(submitted);
    commitData({ ...dataRef.current!, state: result.state });
    saved.current = JSON.stringify(result.state.draft);
    if (!merged.length) {
      if (untouched) replaceContent(clone(result.state.draft));
      return { merged, collisions: [] as DraftConflict[] };
    }
    // Others' parts arrive in the content and in every undo step; what was typed since sending stays.
    const next = reconcileDraft({
      base: signDraft(submitted),
      ours: current,
      theirs: result.state.draft,
      history: history.current,
    });
    history.current = next.history;
    baseRef.current = next.base;
    replaceContent(next.clean ? clone(result.state.draft) : next.content);
    return { merged, collisions: next.conflicts };
  }
  const savedNotice = (merged: DraftPart[]): Toast["message"] =>
    merged.length
      ? [
          {
            message: "Gespeichert. Inzwischen an anderer Stelle gespeicherte Änderungen wurden übernommen: {p1}",
            values: { p1: draftPartLabels(merged, adminText) },
          },
        ]
      : "Der Entwurf wurde gespeichert.";
  async function saveDraft() {
    const currentData = dataRef.current;
    const currentContent = contentRef.current;
    if (!currentData || !currentContent || busy) return;
    setBusy("save");
    const submitted = clone(currentContent);
    try {
      const { merged, collisions } = await storeDraft(submitted);
      setSaveError(false);
      if (collisions.length) showCollisions(collisions);
      else {
        setConflict(false);
        toast(savedNotice(merged));
      }
    } catch (error) {
      setSaveError(true);
      handleMutationError(error, () => void saveDraftRef.current());
    } finally {
      setBusy(null);
    }
  }
  /**
   * The conflict notice: loads the stored draft and merges the local changes into it. Colliding parts take the chosen
   * side ("ours" is saved right away); without a choice they stay local and are named. Nothing else is discarded.
   */
  async function syncDraft(prefer?: "ours" | "theirs") {
    if (busy || !baseRef.current || !contentRef.current) return;
    setBusy("sync");
    try {
      const next = await api<AdminBootstrap>("/api/admin/bootstrap");
      const result = reconcileDraft({
        base: baseRef.current,
        ours: contentRef.current,
        theirs: next.state.draft,
        prefer,
        history: history.current,
      });
      commitData(next);
      saved.current = JSON.stringify(next.state.draft);
      history.current = result.history;
      baseRef.current = result.base;
      replaceContent(result.clean ? clone(next.state.draft) : result.content);
      if (result.conflicts.length) {
        showCollisions(result.conflicts);
        return;
      }
      setConflict(false);
      if (prefer === "ours" && !result.clean) {
        const { merged, collisions } = await storeDraft(clone(contentRef.current));
        if (collisions.length) showCollisions(collisions);
        else toast(savedNotice(merged));
      } else {
        toast(
          result.clean
            ? "Sie sehen jetzt den aktuellen Stand."
            : "Der aktuelle Stand wurde übernommen. Ihre ungespeicherten Änderungen sind erhalten; speichern Sie den Entwurf, um sie zu sichern.",
        );
      }
    } catch (error) {
      handleMutationError(error);
    } finally {
      setBusy(null);
    }
  }
  const saveDraftRef = useRef(saveDraft);
  saveDraftRef.current = saveDraft;
  const [publicationReview, setPublicationReview] = useState(false);
  // Shown inside the review dialog: toasts sit below the modal dialog and would stay hidden behind it.
  const [publicationError, setPublicationError] = useState<PublicationFailure | null>(null);
  const [editorFocus, setEditorFocus] = useState<{
    pageId?: string;
    device?: PreviewDevice;
    panel?: "page";
    id: string;
  }>();
  // The page open in the editor, kept across the overview so "Weiter bearbeiten" and the address return to it.
  const [editorPage, setEditorPage] = useState<string | undefined>(
    initialView === "editor" ? initialPageId : undefined,
  );
  const editorPageRef = useRef(editorPage);
  editorPageRef.current = editorPage;
  const [overviewState, setOverviewState] = useState<PageOverviewState>({ query: "", filter: "all" });
  const [overviewFocus, setOverviewFocus] = useState<{ pageId: string; id: string }>();
  // Overview ⇄ editor are history entries (browser back returns to the overview); other areas replace the address as before.
  const historyMode = useRef<"push" | "replace">("replace");
  async function publish() {
    // One step for the editor: unsaved changes are saved first, then the review opens.
    if (JSON.stringify(contentRef.current) !== saved.current) {
      if (busyRef.current) return;
      await saveDraftRef.current();
      if (JSON.stringify(contentRef.current) !== saved.current) return;
    }
    setPublicationError(null);
    setPublicationReview(true);
  }
  async function confirmPublication() {
    const currentData = dataRef.current;
    if (!currentData || busy) return;
    if (JSON.stringify(contentRef.current) !== saved.current) {
      toast("Speichern Sie zuerst den Entwurf.", true);
      return;
    }
    setBusy("publish");
    setPublicationError(null);
    try {
      const result = await api<{ state: CmsState }>("/api/admin/publish", {
        method: "POST",
        body: JSON.stringify({ revision: currentData.state.revision }),
      });
      commitData({ ...dataRef.current!, state: result.state });
      saved.current = JSON.stringify(result.state.draft);
      setConflict(false);
      setPublicationReview(false);
      toast("Ihre Änderungen wurden veröffentlicht.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setConflict(true);
        setConflictParts([]);
      }
      setPublicationError(publicationFailure(error, adminText));
    } finally {
      setBusy(null);
    }
  }
  async function restore(id: string) {
    if (!dataRef.current || busy) return;
    setBusy("restore");
    try {
      const result = await api<{ state: CmsState }>("/api/admin/restore", {
        method: "POST",
        body: JSON.stringify({ id, revision: dataRef.current.state.revision }),
      });
      if (contentRef.current) history.current.past.push(clone(contentRef.current));
      history.current.future = [];
      commitData({ ...dataRef.current!, state: result.state });
      saved.current = JSON.stringify(result.state.draft);
      replaceContent(clone(result.state.draft));
      setHistoryState({ undo: history.current.past.length > 0, redo: false });
      setConflict(false);
      toast("Die Version wurde als Entwurf wiederhergestellt.");
    } catch (error) {
      handleMutationError(error);
      throw error;
    } finally {
      setBusy(null);
    }
  }
  async function changeShopVisibility(enabled: boolean) {
    const current = dataRef.current;
    if (!current || busy) return;
    setBusy("commerce-visibility");
    try {
      const { state } = await api<{ state: CmsState }>("/api/admin/commerce-visibility", {
        method: "POST",
        body: JSON.stringify({ enabled, revision: current.state.revision }),
      });
      commitData({ ...dataRef.current!, state });
      saved.current = JSON.stringify(state.draft);
      if (contentRef.current) replaceContent(withCommerceVisibility(contentRef.current, enabled));
      history.current.past = history.current.past.map(snapshot => withCommerceVisibility(snapshot, enabled));
      history.current.future = history.current.future.map(snapshot => withCommerceVisibility(snapshot, enabled));
      setConflict(false);
      toast(enabled ? "Der Shop ist jetzt online." : "Der Shop ist jetzt ausgeblendet.");
    } catch (error) {
      handleMutationError(error);
    } finally {
      setBusy(null);
    }
  }
  async function saveSettings(settings: SiteSettings) {
    const result = await api<{ settings: SiteSettings }>("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ settings }),
    });
    const previous = dataRef.current!;
    commitData({
      ...previous,
      settings: result.settings,
      system: { ...previous.system, smtp: result.settings.smtp.enabled && Boolean(result.settings.smtp.host) },
    });
    toast("Die Einstellungen wurden gespeichert.");
    return result.settings;
  }
  async function persistBlogDraft() {
    const submitted = clone(contentRef.current!);
    if (JSON.stringify(submitted) === saved.current) return;
    const { collisions } = await storeDraft(submitted);
    if (collisions.length)
      throw new ApiError("Der Entwurf wurde inzwischen geändert.", 409, undefined, { conflicts: collisions });
    if (JSON.stringify(contentRef.current) !== saved.current)
      throw new Error("Es gibt weitere Änderungen. Bitte speichern Sie den aktuellen Stand erneut.");
    setConflict(false);
  }
  async function saveBlog() {
    if (busy) return;
    setBusy("blog-save");
    try {
      await persistBlogDraft();
      toast("Der Entwurf wurde gespeichert.");
    } catch (error) {
      handleMutationError(error);
      throw error;
    } finally {
      setBusy(null);
    }
  }
  async function blogAction(action: "publish" | "unpublish" | "delete" | "settings", id?: string) {
    if (busy) return;
    setBusy("blog");
    try {
      await persistBlogDraft();
      const result = await api<{ state: CmsState }>(`/api/admin/blog/${action}`, {
        method: "POST",
        body: JSON.stringify({ id, revision: dataRef.current!.state.revision }),
      });
      commitData({ ...dataRef.current!, state: result.state });
      saved.current = JSON.stringify(result.state.draft);
      replaceContent(clone(result.state.draft));
      history.current = { past: [], future: [] };
      setHistoryState({ undo: false, redo: false });
      setConflict(false);
      toast(
        action === "publish"
          ? "Der Beitrag wurde veröffentlicht."
          : action === "unpublish"
            ? "Der Beitrag ist jetzt ein Entwurf."
            : action === "delete"
              ? "Der Beitrag wurde gelöscht."
              : "Die Blog-Einstellungen wurden übernommen.",
      );
    } catch (error) {
      handleMutationError(error);
      throw error;
    } finally {
      setBusy(null);
    }
  }
  // Where the tour returns to when it ends; null keeps the area it ended in (a tour started from a visual guide).
  const tourOrigin = useRef<AdminView | null>(initialView);
  const [tourStart, setTourStart] = useState<GuideTourStep>();
  /** Opens the tour at its first step, or at `at` (a visual guide's "Im CMS zeigen"); `origin` is where it returns to. */
  function openTour(at?: GuideTourStep, origin: AdminView | null = view) {
    tourOrigin.current = origin;
    setTourStart(at);
    setTourOpen(true);
  }
  function startTour() {
    openTour();
  }
  function closeTour() {
    markBrowserTourComplete();
    setTourComplete(true);
    setTourOpen(false);
    if (tourOrigin.current) navigate(tourOrigin.current);
  }
  /** "Im CMS zeigen" of a visual guide: opens its area (and settings tab) and, where the guide names one, the live tour at that step. */
  function showGuideInCms(target: GuideTarget) {
    if (target.settings) setSettingsEntry(target.settings);
    if (!navigate(target.view)) return;
    if (target.settings) window.dispatchEvent(new CustomEvent("hp:tour-settings", { detail: target.settings }));
    if (target.tour) openTour(target.tour, null);
  }
  async function upload(file: File) {
    // Every upload of the workspace ends here. The media manager has prepared the picture already (and shows that
    // step); any other caller gets the same preparation now.
    const form = new FormData();
    form.append("file", await prepareImageForUpload(file));
    form.append("alt", "");
    const result = await api<{ asset: MediaAsset }>("/api/admin/media", { method: "POST", body: form });
    commitData({ ...dataRef.current!, media: [result.asset, ...dataRef.current!.media] });
    toast([{ message: "„{p1}“ wurde hochgeladen.", values: { p1: file.name } }]);
    return result.asset;
  }
  async function updateMedia(asset: MediaAsset) {
    const result = await api<{ asset: MediaAsset }>("/api/admin/media", {
      method: "PATCH",
      body: JSON.stringify({ id: asset.id, alt: asset.alt, position: asset.position }),
    });
    commitData({
      ...dataRef.current!,
      media: dataRef.current!.media.map(item => (item.id === asset.id ? result.asset || asset : item)),
    });
    toast("Die Dateiangaben wurden gespeichert.");
  }
  async function deleteMedia(asset: MediaAsset) {
    if (JSON.stringify(contentRef.current).includes(asset.url))
      throw new Error(
        "Diese Datei wird im aktuellen Entwurf verwendet. Entfernen oder ersetzen Sie sie dort zuerst und speichern Sie den Entwurf.",
      );
    await api("/api/admin/media", { method: "DELETE", body: JSON.stringify({ id: asset.id }) });
    commitData({ ...dataRef.current!, media: dataRef.current!.media.filter(item => item.id !== asset.id) });
    toast("Die Datei wurde gelöscht.");
  }
  async function updateInquiry(inquiry: Inquiry, changes: { status?: Inquiry["status"]; note?: string }) {
    const result = await api<{ inquiry?: Inquiry }>("/api/admin/inquiries", {
      method: "PATCH",
      body: JSON.stringify({ id: inquiry.id, ...changes }),
    });
    commitData({
      ...dataRef.current!,
      inquiries: dataRef.current!.inquiries.map(item =>
        item.id === inquiry.id ? result.inquiry || { ...item, ...changes } : item,
      ),
    });
    toast(changes.note !== undefined ? "Die Notiz wurde gespeichert." : "Der Status wurde geändert.");
  }
  async function retryWithdrawal(id: string) {
    const result = await api<{ inquiry: Inquiry }>("/api/admin/inquiries/withdrawal-receipt", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
    commitData({
      ...dataRef.current!,
      inquiries: dataRef.current!.inquiries.map(item => (item.id === id ? result.inquiry : item)),
    });
    if (result.inquiry.emailStatus !== "sent")
      throw new Error("Der Versand konnte noch nicht bestätigt werden. Prüfen Sie die SMTP-Einstellungen.");
    toast("Die Eingangsbestätigung wurde gesendet.");
  }
  async function deleteInquiry(inquiry: Inquiry) {
    await api("/api/admin/inquiries", { method: "DELETE", body: JSON.stringify({ id: inquiry.id }) });
    commitData({ ...dataRef.current!, inquiries: dataRef.current!.inquiries.filter(item => item.id !== inquiry.id) });
    toast("Die Anfrage wurde gelöscht.");
  }
  function navigate(next: AdminView, after?: () => void, toolApproved = false) {
    if (!canOpenWorkspace(role, next)) return false;
    if (
      inquiryDirty &&
      view === "inquiries" &&
      next !== view &&
      !window.confirm(
        adminText("Die interne Notiz ist noch nicht gespeichert. Diesen Bereich verlassen und die Notiz verwerfen?"),
      )
    )
      return false;
    if (next === "social" && dataRef.current?.state.draft.config.modules?.socialStudio?.enabled !== true) return false;
    if (
      next === "planner" &&
      (!dataRef.current?.state.draft.config.modules?.socialPublishing?.enabled ||
        !dataRef.current?.state.draft.config.modules?.socialStudio?.enabled)
    )
      return false;
    if (next === "flyers" && dataRef.current?.state.draft.config.modules?.flyerStudio?.enabled !== true) return false;
    if (next === "presentations" && dataRef.current?.state.draft.config.modules?.presentationStudio?.enabled !== true)
      return false;
    if (
      !toolApproved &&
      presentationDirty &&
      view === "presentations" &&
      next !== view &&
      !window.confirm(
        adminText(
          "In der Präsentation gibt es Änderungen, die gerade gespeichert werden. Den Bereich trotzdem verlassen?",
        ),
      )
    )
      return false;
    const toolGuard = view === "social" ? socialGuard.current : view === "planner" ? plannerGuard.current : null;
    if (next !== view && !toolApproved && toolGuard) {
      toolGuard(() => navigate(next, after, true));
      return false;
    }
    if (
      !toolApproved &&
      plannerDirty &&
      view === "planner" &&
      next !== view &&
      !window.confirm(
        adminText(
          "Im Post-Planer gibt es ungespeicherte Änderungen. Den Bereich verlassen und diese Änderungen verwerfen?",
        ),
      )
    )
      return false;
    if (
      !toolApproved &&
      socialDirty &&
      view === "social" &&
      next !== view &&
      !window.confirm(
        adminText(
          "Im Social-Studio gibt es ungespeicherte Änderungen. Möchten Sie diesen Bereich verlassen und die Änderungen verwerfen?",
        ),
      )
    )
      return false;
    if (
      settingsDirty &&
      (view === "settings" || view === "documents") &&
      next !== view &&
      !window.confirm(
        view === "documents"
          ? adminText("Die Vorlagen wurden noch nicht gespeichert. Den Bereich verlassen und die Änderungen verwerfen?")
          : adminText(
              "Die technischen Einstellungen wurden noch nicht gespeichert. Den Bereich verlassen und die Änderungen verwerfen?",
            ),
      )
    )
      return false;
    if (owner && (next === "client-portal" || next === "google-ads")) {
      after?.();
      window.location.assign(next === "client-portal" ? "/admin/coaching" : "/admin/google-ads");
      return true;
    }
    if (next === "coach" || next === "club") {
      const modules = dataRef.current?.state.draft.config.modules;
      const enabled = next === "coach" ? modules?.coachStudio?.enabled : modules?.clubManagement?.enabled;
      if (enabled !== true) return false;
      after?.();
      window.location.assign("/admin/" + next);
      return true;
    }
    if (next !== view) {
      setSocialDirty(false);
      setPlannerDirty(false);
    }
    setSettingsDirty(false);
    setView(next);
    setMobileNav(false);
    if (next !== view && (view === "social" || view === "planner" || next === "social" || next === "planner")) {
      const context = requestedSocialProject?.id,
        params = context ? new URLSearchParams({ [next === "planner" ? "source" : "project"]: context }) : null;
      window.history.replaceState(
        null,
        "",
        next === "social"
          ? "/admin/social" + (params ? "?" + params : "")
          : next === "planner"
            ? "/admin/social/planner" + (params ? "?" + params : "")
            : "/admin",
      );
    }
    if (next !== view && next === "flyers") window.history.replaceState(null, "", "/admin/flyers");
    else if (next !== view && next === "presentations") window.history.replaceState(null, "", "/admin/presentations");
    // "KI & Agenten" keeps its own address, so its anchors (/admin/agents#claude, #verbunden …) survive a reload.
    else if (next !== view && next === "agents") window.history.replaceState(null, "", "/admin/agents");
    else if (
      next !== view &&
      (view === "flyers" || view === "presentations" || view === "agents") &&
      next !== "pages" &&
      next !== "editor" &&
      next !== "social" &&
      next !== "planner" &&
      next !== "restaurant-menu" &&
      next !== "reservations"
    )
      window.history.replaceState(null, "", "/admin");
    if (next === "restaurant-menu" || next === "reservations") {
      window.history.replaceState(null, "", "/admin?view=" + next);
    } else if (view === "restaurant-menu" || view === "reservations") {
      if (next !== "social" && next !== "planner") window.history.replaceState(null, "", "/admin");
    }
    if (
      (view === "pages" || view === "editor") &&
      next !== "pages" &&
      next !== "editor" &&
      next !== "social" &&
      next !== "planner" &&
      next !== "restaurant-menu" &&
      next !== "reservations"
    )
      window.history.replaceState(null, "", "/admin");
    after?.();
    return true;
  }
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  /**
   * "KI verbinden" from the Presentation Studio (guide card, both "Mit KI" dialogs, the studio): the studio saved first, so
   * leaving needs no further question. An optional anchor names a part of /admin/agents (#claude, #chatgpt, #gemini,
   * #copilot, #entwickler, #verbunden); the panel opens and scrolls to it once its data is there.
   */
  function openAgents(anchor?: string) {
    navigateRef.current(
      "agents",
      () => {
        window.history.replaceState(null, "", "/admin/agents" + (anchor ? "#" + encodeURIComponent(anchor) : ""));
      },
      true,
    );
  }
  const viewRef = useRef(view);
  viewRef.current = view;
  /** Open one page in the editor: from the overview, the search, the publication review or a new page. */
  function openPage(pageId: string, options: { panel?: "page"; device?: PreviewDevice } = {}) {
    historyMode.current = view === "pages" || view === "editor" ? "push" : "replace";
    if (!navigate("editor")) {
      historyMode.current = "replace";
      return;
    }
    setEditorFocus({ pageId, ...options, id: crypto.randomUUID() });
    setEditorPage(pageId);
  }
  /** "Alle Seiten" in the editor. The browser draft stays in the workspace; nothing is saved or discarded. */
  function showAllPages() {
    const current = editorPageRef.current;
    historyMode.current = "push";
    if (navigate("pages") && current) setOverviewFocus({ pageId: current, id: crypto.randomUUID() });
    else historyMode.current = "replace";
  }
  function createPage(page: PageContent) {
    const current = contentRef.current;
    if (!current) return;
    updateContent({ ...current, pages: [...current.pages, page] });
    openPage(page.id, { panel: "page" });
  }
  function deletePage(page: PageContent) {
    const current = contentRef.current;
    if (!current) return;
    const index = current.pages.findIndex(candidate => candidate.id === page.id);
    if (index < 0) return;
    updateContent({ ...current, pages: current.pages.filter(candidate => candidate.id !== page.id) });
    toast([{ message: "„{p1}“ wurde aus dem Entwurf gelöscht.", values: { p1: page.title } }], false, {
      label: "Rückgängig",
      run: () => {
        const now = contentRef.current;
        if (!now || now.pages.some(candidate => candidate.id === page.id)) return;
        const pages = [...now.pages];
        pages.splice(Math.min(index, pages.length), 0, page);
        updateContent({ ...now, pages });
      },
    });
  }
  // The address follows the overview and the open page, so a reload or a shared link lands in the same place.
  useEffect(() => {
    if (view !== "pages" && view !== "editor") return;
    const target = pagesUrl(view, view === "editor" ? editorPage : undefined);
    const mode = historyMode.current;
    historyMode.current = "replace";
    if (window.location.pathname + window.location.search === target) return;
    if (mode === "push") window.history.pushState(null, "", target);
    else window.history.replaceState(null, "", target);
  }, [view, editorPage]);
  // Browser back and forward between the overview and the editor.
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname !== "/admin") return;
      const params = new URLSearchParams(window.location.search);
      const target = params.get("view");
      if (target !== "pages" && target !== "editor") return;
      // An inline text edit commits on blur; do that before the editor closes.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.isContentEditable) active.blur();
      const from = viewRef.current,
        previousPage = editorPageRef.current,
        pageId = params.get("page") ?? undefined;
      historyMode.current = "replace";
      if (!navigateRef.current(target)) {
        window.history.pushState(
          null,
          "",
          from === "pages" || from === "editor" ? pagesUrl(from, previousPage) : "/admin",
        );
        return;
      }
      if (target === "editor" && pageId) {
        setEditorFocus({ pageId, id: crypto.randomUUID() });
        setEditorPage(pageId);
      }
      if (target === "pages" && from === "editor" && previousPage)
        setOverviewFocus({ pageId: previousPage, id: crypto.randomUUID() });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  function assistantNavigate(id: AssistantActionId) {
    navigate(
      id === "pages"
        ? "editor"
        : id === "shop"
          ? "commerce"
          : id === "social"
            ? dataRef.current?.state.draft.config.modules?.socialPublishing?.enabled
              ? "planner"
              : "settings"
            : id,
    );
  }
  async function logout(toolApproved = false) {
    const toolGuard = view === "social" ? socialGuard.current : view === "planner" ? plannerGuard.current : null;
    if (!toolApproved && toolGuard) {
      toolGuard(() => void logout(true));
      return;
    }
    if (
      (dirty || inquiryDirty || settingsDirty || (!toolApproved && (socialDirty || plannerDirty))) &&
      !window.confirm(
        adminText(
          "Es gibt ungespeicherte Änderungen. Möchten Sie sich trotzdem abmelden und diese Änderungen verwerfen?",
        ),
      )
    )
      return;
    setBusy("logout");
    try {
      await api("/api/admin/logout", { method: "POST", body: "{}" });
      allowedLeave.current = true;
      window.location.assign("/admin/login");
    } catch (error) {
      toast(errorMessage(error), true);
      setBusy(null);
    }
  }
  busyRef.current = busy;
  const otherDirtyRef = useRef(false);
  otherDirtyRef.current = settingsDirty || inquiryDirty || socialDirty || plannerDirty;
  // An expired session opens a sign-in dialog; the interrupted request continues afterwards.
  useEffect(() => {
    adminSession.register(() => new Promise<boolean>(resolve => setReauth({ resolve })));
    return () => adminSession.register(null);
  }, []);
  // Unsaved changes get a browser-local recovery copy (removed after saving).
  useEffect(() => {
    if (!content || !data || recovery) return;
    const write = () => {
      try {
        if (!dirty) return window.localStorage.removeItem(DRAFT_RECOVERY_KEY);
        const store = (base: DraftSignatures | null) =>
          window.localStorage.setItem(
            DRAFT_RECOVERY_KEY,
            JSON.stringify(recoveryRecord(content, data.state.revision, new Date(), base)),
          );
        try {
          // With the base of the next save the copy can be merged later, like a save (src/lib/draft-recovery.ts).
          store(baseRef.current);
        } catch {
          store(null);
        }
      } catch {
        /* Quota or privacy mode: the in-memory draft and the unload warning remain. */
      }
    };
    const timer = setTimeout(write, dirty ? 500 : 0);
    // Leaving or reloading right after a change still keeps the copy.
    window.addEventListener("pagehide", write);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", write);
    };
  }, [content, data, dirty, recovery]);
  useEffect(() => {
    if (saveError) setSaveError(false);
  }, [content]); // eslint-disable-line react-hooks/exhaustive-deps
  // Returning to the tab checks the saved revision once (no polling). Another tab or person may have saved meanwhile.
  useEffect(() => {
    let last = 0;
    async function check() {
      if (document.visibilityState !== "visible" || !dataRef.current || busyRef.current || Date.now() - last < 8000)
        return;
      last = Date.now();
      try {
        const stamp = await api<{ revision: number }>("/api/admin/revision");
        const current = dataRef.current;
        if (!current || busyRef.current || stamp.revision === current.state.revision) return;
        // Unsaved settings, notes or Studio work stay untouched; the save itself still detects the conflict.
        if (otherDirtyRef.current) return;
        const unsaved = Boolean(contentRef.current && JSON.stringify(contentRef.current) !== saved.current);
        const editing = document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable;
        // Unsaved work is no conflict yet: the next save merges what the other side stored and names real collisions.
        if (unsaved || editing) return;
        const version = dataVersion.current;
        const next = await api<AdminBootstrap>("/api/admin/bootstrap");
        // Any save, note or upload while loading wins; the next return to the tab checks again.
        if (
          version !== dataVersion.current ||
          busyRef.current ||
          (contentRef.current && JSON.stringify(contentRef.current) !== saved.current)
        )
          return;
        commitData(next);
        saved.current = JSON.stringify(next.state.draft);
        replaceContent(clone(next.state.draft));
        history.current = { past: [], future: [] };
        setHistoryState({ undo: false, redo: false });
        setConflict(false);
        toast("Der Entwurf wurde in einem anderen Fenster gespeichert. Sie sehen jetzt den aktuellen Stand.");
      } catch {
        /* A failed check is retried at the next return to the tab. */
      }
    }
    const onVisible = () => {
      void check();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [commitData, toast]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!allowedLeave.current && (dirty || inquiryDirty || settingsDirty || socialDirty || plannerDirty)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, inquiryDirty, settingsDirty, socialDirty, plannerDirty]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        view === "social" ||
        view === "planner" ||
        view === "flyers" ||
        view === "presentations" ||
        !(event.ctrlKey || event.metaKey)
      )
        return;
      const target = event.target as HTMLElement;
      const typing =
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable;
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (contentRef.current && JSON.stringify(contentRef.current) !== saved.current) void saveDraft();
      }
      if (!typing && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  const brandKey = content
    ? JSON.stringify(brandCandidates(content.config.theme, content.config.designVariant ?? 1))
    : "";
  const accentStyle = useMemo(
    () => cmsAccentVariables(deriveCmsAccent(brandKey ? (JSON.parse(brandKey) as string[]) : [])) as CSSProperties,
    [brandKey],
  );
  // Large tool areas keep their light design; the core workspace follows the chosen appearance.
  const lightOnly = ![
    "dashboard",
    "pages",
    "editor",
    "design",
    "media",
    "inquiries",
    "settings",
    "help",
    "blog",
    "templates",
    "account",
  ].includes(view);
  const effectiveScheme = lightOnly ? "light" : scheme;
  if (!data || !content)
    return (
      <main className="cms-root cms-loading cms-app--glass" data-scheme={effectiveScheme} style={accentStyle}>
        {loadingError ? (
          <>
            <h1>{adminText("Die Verwaltung konnte nicht geladen werden.")}</h1>
            <Notice tone="error">{adminText(loadingError)}</Notice>
            <Button onClick={() => window.location.reload()}>
              <RefreshCw size={16} />
              {adminText("Erneut laden")}
            </Button>
            <a href="/" className="cms-text-link">
              {adminText("Zur Website")}
            </a>
          </>
        ) : (
          <>
            <div className="cms-loading-brand">
              Website <span>CMS</span>
            </div>
            <LoaderCircle className="cms-spin" size={25} />
            <p>{adminText("Verwaltung wird geladen …")}</p>
          </>
        )}
      </main>
    );
  const newInquiries = data.inquiries.filter(item => item.status === "new").length;
  const aiEnabled = owner && data.state.draft.config.modules?.aiAssistant?.enabled === true;
  const clubEnabled = owner && data.state.draft.config.modules?.clubManagement?.enabled === true;
  const socialEnabled = owner && data.state.draft.config.modules?.socialStudio?.enabled === true;
  const publishingEnabled = socialEnabled && data.state.draft.config.modules?.socialPublishing?.enabled === true;
  // The saved draft switches the Flyer Studio on (the API checks the same); owners and the editorial team use it.
  const flyersEnabled = (owner || role === "editor") && data.state.draft.config.modules?.flyerStudio?.enabled === true;
  // The Presentation Studio follows the same rule; rights per presentation are checked by its API.
  const presentationsEnabled =
    (owner || role === "editor") && data.state.draft.config.modules?.presentationStudio?.enabled === true;
  const restaurantMenu = content.config.modules?.restaurantMenu;
  const reservations = content.config.modules?.reservations;
  const hospitalityActions: DraftActions = {
    dirty,
    busy,
    onSave: saveDraft,
    onPublish: owner ? publish : undefined,
    undo,
    redo,
    canUndo: historyState.undo,
    canRedo: historyState.redo,
  };
  const visibleNav = nav
    .filter(item => workspaceViewVisible(role, item.id, content.config.modules, data.state.draft.config.modules))
    .map(item => ({ ...item, label: adminText(item.label) }));
  // Editor layouts keep their bottom-right controls free; help stays in the header there.
  const editorLayout =
    view === "editor" ||
    view === "design" ||
    view === "templates" ||
    view === "blog" ||
    view === "social" ||
    view === "planner" ||
    view === "flyers" ||
    view === "presentations";
  const searchShortcuts: WorkspaceShortcut[] = [
    ...(canOpenWorkspace(role, "editor")
      ? content.pages.map(page => ({
          id: "page:" + page.id,
          label: page.title,
          group: "page",
          terms: "/" + page.slug + " seite bearbeiten",
          run: () => openPage(page.id),
        }))
      : []),
    ...(presentationsEnabled
      ? [
          {
            id: "presentations:new",
            label: adminText("Neue Präsentation erstellen"),
            group: "area",
            terms: "präsentation folien vortrag pitch keynote powerpoint pptx pdf präsentieren slides deck",
            run: () => {
              if (navigate("presentations")) setPresentationCreateRequest(crypto.randomUUID());
            },
          },
        ]
      : []),
    ...(flyersEnabled
      ? [
          {
            id: "flyers:new",
            label: adminText("Neuen Flyer gestalten"),
            group: "area",
            terms: "flyer falzflyer aushang postkarte druck pdf vorlage",
            run: () => {
              if (navigate("flyers")) setFlyerCreateRequest(crypto.randomUUID());
            },
          },
        ]
      : []),
    ...(owner
      ? settingTabs.map(tab => ({
          id: "settings:" + tab.id,
          label: adminText(tab.title),
          group: "settings",
          terms: settingAreaTerms(tab.id) + " einstellungen",
          run: () => {
            setSettingsEntry(tab.id);
            if (navigate("settings")) window.dispatchEvent(new CustomEvent("hp:tour-settings", { detail: tab.id }));
          },
        }))
      : []),
  ];
  const staffDock = visibleNav.filter(
    item => item.id === "pages" || item.id === "media" || item.id === "commerce" || item.id === "account",
  );
  // The tour and Help also know the editor, which is reached through the page overview.
  const availableViews: AdminView[] = [
    ...visibleNav.map(item => item.id),
    ...(visibleNav.some(item => item.id === "pages") ? ["editor" as const] : []),
  ];
  return (
    <CreatorLibraryContext.Provider value={content.config.modules?.creator?.enabled === true}>
      <CommerceLibraryContext.Provider value={Boolean(content.config.modules?.commerce)}>
        <Scroll3dLibraryContext.Provider value={content.config.modules?.scroll3d?.enabled === true}>
          <HospitalityLibraryContext.Provider value={content.config.modules}>
            <AdminLinkProvider content={content}>
              <div
                className={`cms-root cms-app ${workspaceShellClass} cms-app--saas cms-app--glass ${view === "editor" || view === "templates" || view === "blog" || view === "social" || view === "planner" || view === "design" || view === "flyers" || view === "presentations" ? "cms-app--editor" : ""}${focusMode ? " cms-app--focus" : ""}`}
                data-scheme={effectiveScheme}
                data-view={view}
                style={accentStyle}
              >
                <a href="#cms-main" className="cms-skip-link" inert={drawerOpen || tourOpen}>
                  {adminText("Zum Inhalt springen")}
                </a>
                {drawerOpen && (
                  <button
                    className="cms-nav-backdrop"
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    aria-label={adminText("Menü schließen")}
                    onClick={() => setMobileNav(false)}
                  />
                )}
                <aside
                  ref={sidebarRef}
                  id="cms-admin-navigation"
                  inert={tourOpen || (drawerMode && !mobileNav)}
                  aria-hidden={tourOpen || (drawerMode && !mobileNav) || undefined}
                  role={drawerOpen ? "dialog" : undefined}
                  aria-modal={drawerOpen || undefined}
                  tabIndex={-1}
                  className={`cms-sidebar ${drawerOpen ? "cms-sidebar--open" : ""}`}
                  aria-label={adminText("Hauptnavigation")}
                >
                  <div className="cms-sidebar-brand">
                    <button type="button" className="cms-brand-home" onClick={() => navigate(workspaceHome(role))}>
                      <span className="cms-brand-initial">
                        {content.config.name.slice(0, 1).toLocaleUpperCase("de")}
                      </span>
                      <span>
                        <strong>{content.config.name}</strong>
                        <small>{adminText("Arbeitsbereich")}</small>
                      </span>
                    </button>
                    <IconButton
                      className="cms-nav-close"
                      label={adminText("Menü schließen")}
                      onClick={() => setMobileNav(false)}
                    >
                      <PanelLeftClose size={20} />
                    </IconButton>
                  </div>
                  <WorkspaceSearch items={visibleNav} onNavigate={navigate} shortcuts={searchShortcuts} />
                  <WorkspaceNavigation
                    items={visibleNav}
                    view={view === "editor" ? "pages" : view}
                    onNavigate={navigate}
                    language={language}
                    tourOpen={tourOpen}
                    newInquiries={newInquiries}
                    channels={
                      publishingEnabled
                        ? {
                            label: adminText("Kanäle"),
                            open: () => navigate("planner", () => setConnectionRequest(crypto.randomUUID())),
                          }
                        : undefined
                    }
                  />
                  <div className="cms-sidebar-bottom">
                    <a href="/" target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={17} />
                      {adminText("Website öffnen")}
                    </a>
                    <button type="button" disabled={busy === "logout"} onClick={() => void logout()}>
                      <LogOut size={17} />
                      {busy === "logout" ? adminText("Wird abgemeldet …") : adminText("Abmelden")}
                    </button>
                    <div className="cms-session">
                      <span />
                      {data.account?.name || adminText("Angemeldet als Inhaber")}
                    </div>
                  </div>
                </aside>
                {publicationReview && owner && (
                  <PublicationReview
                    state={data.state}
                    t={adminText}
                    pathFor={(page, snapshot) => publishedPagePath(page.slug, hasBilingualHomepage(snapshot.pages))}
                    busy={busy === "publish"}
                    error={publicationError}
                    onReload={() => window.location.reload()}
                    onClose={() => setPublicationReview(false)}
                    onConfirm={() => void confirmPublication()}
                    onPreview={(pageId, device) => {
                      setPublicationReview(false);
                      if (pageId) openPage(pageId, { device });
                      else navigate("editor", () => setEditorFocus({ device, id: crypto.randomUUID() }));
                    }}
                  />
                )}
                <div className="cms-workspace" inert={tourOpen || drawerOpen}>
                  <header className="cms-app-header">
                    <div>
                      <IconButton
                        className="cms-nav-toggle"
                        label={adminText("Hauptmenü öffnen")}
                        aria-expanded={drawerOpen}
                        aria-controls="cms-admin-navigation"
                        aria-haspopup="dialog"
                        onClick={event => {
                          navOpener.current = event.currentTarget;
                          setMobileNav(true);
                        }}
                      >
                        <Menu size={21} />
                      </IconButton>
                      <span>{content.config.name}</span>
                      <span className="cms-header-separator">/</span>
                      <strong>{adminText(viewLabel(view))}</strong>
                    </div>
                    <div className="cms-header-end">
                      <AdminLanguageSwitch compact />
                      <IconButton
                        label={adminText("Bereich suchen")}
                        onClick={() => window.dispatchEvent(new Event("cms:open-search"))}
                      >
                        <Search size={19} />
                      </IconButton>
                      <IconButton
                        label={adminText("Hilfe öffnen")}
                        data-help="header-help"
                        onClick={() => navigate("help")}
                      >
                        <CircleHelp size={19} />
                      </IconButton>
                      <span className="cms-environment">
                        {data.system.mode === "development"
                          ? adminText("Entwicklungsumgebung")
                          : adminText("Website-Verwaltung")}
                      </span>
                      <span
                        className="cms-avatar"
                        role="img"
                        aria-label={owner ? adminText("Inhaber-Zugang") : adminText("Team-Zugang")}
                      >
                        CMS
                      </span>
                    </div>
                  </header>
                  {recovery && (
                    <Notice tone={recovery.kind === "outdated" ? "error" : "info"}>
                      <div className="cms-conflict cms-recovery" data-recovery={recovery.kind}>
                        <span>
                          {adminText(
                            recovery.kind === "restore"
                              ? "In diesem Browser liegen ungespeicherte Änderungen vom {p1}. Möchten Sie daran weiterarbeiten?"
                              : recovery.kind === "merge"
                                ? "In diesem Browser liegen ungespeicherte Änderungen vom {p1}. Der Entwurf wurde seitdem an anderer Stelle gespeichert. Beim Wiederherstellen bleiben beide Stände erhalten; für Teile, die an beiden Stellen geändert wurden, wählen Sie danach eine Fassung."
                                : "In diesem Browser liegen ungespeicherte Änderungen vom {p1}. Der Entwurf wurde seitdem an anderer Stelle gespeichert. Sichern Sie Ihre Änderungen als Datei, um nichts zu überschreiben.",
                            { p1: formatDate(recovery.record.savedAt, true, language) },
                          )}
                        </span>
                        {recovery.kind !== "outdated" && (
                          <Button
                            variant="primary"
                            onClick={() => {
                              // Like a save: changes stored elsewhere since stay, colliding parts ask for a choice.
                              const restored = restoreRecovery(recovery.record, data.state.draft);
                              if (restored.base) baseRef.current = restored.base;
                              updateContent(clone(restored.content));
                              setRecovery(null);
                              navigate("editor");
                              if (restored.conflicts.length) showCollisions(restored.conflicts);
                              else
                                toast(
                                  "Ihre Änderungen wurden wiederhergestellt. Speichern Sie den Entwurf, um sie zu sichern.",
                                );
                            }}
                          >
                            {adminText("Wiederherstellen")}
                          </Button>
                        )}
                        <Button onClick={() => downloadBrowserDraft(recovery.record.content)}>
                          {adminText("Als Datei sichern")}
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={() => {
                            try {
                              window.localStorage.removeItem(DRAFT_RECOVERY_KEY);
                            } catch {
                              /* storage blocked */
                            }
                            setRecovery(null);
                          }}
                        >
                          {adminText("Verwerfen")}
                        </Button>
                      </div>
                    </Notice>
                  )}
                  {conflict && (
                    <DraftConflictNotice
                      conflicts={conflictParts}
                      busy={Boolean(busy)}
                      onBackup={() => downloadBrowserDraft(contentRef.current ?? content)}
                      onSync={prefer => void syncDraft(prefer)}
                    />
                  )}
                  <main
                    id="cms-main"
                    className={`cms-main ${view === "editor" || view === "design" || view === "templates" || view === "blog" || view === "social" || view === "planner" || view === "flyers" || view === "presentations" ? "cms-main--editor" : ""}`}
                    tabIndex={-1}
                  >
                    {view === "dashboard" && (
                      <Dashboard
                        onPublish={owner ? () => void publish() : undefined}
                        onOperation={action => {
                          if (action === "email") {
                            setSettingsEntry("email");
                            navigate("settings");
                          } else if (action === "channels")
                            navigate("planner", () => setConnectionRequest(crypto.randomUUID()));
                          else navigate(action);
                        }}
                        onStartTour={startTour}
                        data={{ ...data, settings: { ...data.settings, onboardingComplete: tourComplete } }}
                        content={content}
                        dirty={dirty}
                        onNavigate={navigate}
                        onCompleteOnboarding={async () => closeTour()}
                      />
                    )}
                    {view === "design" && (
                      <DesignStudio
                        content={content}
                        media={data.media}
                        onUpload={upload}
                        onChange={updateContent}
                        dirty={dirty}
                        busy={busy}
                        saveError={saveError}
                        savedAt={data.state.updatedAt}
                        pending={JSON.stringify(data.state.draft) !== JSON.stringify(data.state.published)}
                        onSave={saveDraft}
                        onPublish={owner ? publish : undefined}
                        undo={undo}
                        redo={redo}
                        canUndo={historyState.undo}
                        canRedo={historyState.redo}
                        onOpenMenu={trigger => {
                          navOpener.current = trigger;
                          setMobileNav(true);
                        }}
                        menuOpen={drawerOpen}
                        onOpenEditor={() => navigate("editor")}
                      />
                    )}
                    {view === "pages" && (
                      <PageOverview
                        content={content}
                        cmsState={data.state}
                        dirty={dirty}
                        busy={busy}
                        state={overviewState}
                        onStateChange={setOverviewState}
                        returnFocus={overviewFocus}
                        onOpen={(pageId, panel) => openPage(pageId, { panel })}
                        onCreate={createPage}
                        onDelete={deletePage}
                        onSave={() => void saveDraft()}
                        onPublish={owner ? () => void publish() : undefined}
                        pending={!data.state.publishedAt || !sameContent(data.state.draft, data.state.published)}
                      />
                    )}
                    {view === "editor" && (
                      <PageEditor
                        onOpenSettings={
                          owner
                            ? area => {
                                setSettingsEntry(area);
                                if (navigate("settings"))
                                  window.dispatchEvent(new CustomEvent("hp:tour-settings", { detail: area }));
                              }
                            : undefined
                        }
                        initialPageId={editorPage}
                        siteUrl={data.settings?.siteUrl}
                        onOpenPosts={availableViews.includes("blog") ? () => navigate("blog") : undefined}
                        onShowAllPages={showAllPages}
                        onPageChange={setEditorPage}
                        onOpenMenu={trigger => {
                          navOpener.current = trigger;
                          setMobileNav(true);
                        }}
                        menuOpen={drawerOpen}
                        onOpenDesign={() => navigate("design")}
                        focusRequest={editorFocus}
                        saveError={saveError}
                        privateCanvasTools
                        emphasizeNextAction
                        onAssistantNavigate={assistantNavigate}
                        assistantMode={aiEnabled ? "real" : undefined}
                        onSocialSuggestion={
                          socialEnabled
                            ? post => {
                                setAssistantPost({ id: crypto.randomUUID(), post });
                                navigate("social");
                              }
                            : undefined
                        }
                        content={content}
                        cmsState={data.state}
                        onChange={updateContent}
                        media={data.media}
                        onUpload={upload}
                        dirty={dirty}
                        busy={busy}
                        onSave={saveDraft}
                        onPublish={owner ? publish : undefined}
                        onRestore={owner ? restore : undefined}
                        undo={undo}
                        redo={redo}
                        canUndo={historyState.undo}
                        canRedo={historyState.redo}
                      />
                    )}
                    {view === "templates" && (
                      <RouteTemplateEditor
                        siteUrl={data.settings?.siteUrl}
                        privateCanvasTools
                        key={templateStart}
                        initialPageId={templateStart}
                        content={content}
                        cmsState={data.state}
                        onChange={updateContent}
                        media={data.media}
                        onUpload={upload}
                        dirty={dirty}
                        busy={busy}
                        onSave={saveDraft}
                        onPublish={owner ? publish : undefined}
                        onRestore={owner ? restore : undefined}
                        undo={undo}
                        redo={redo}
                        canUndo={historyState.undo}
                        canRedo={historyState.redo}
                      />
                    )}
                    {view === "blog" && (
                      <div className="cms-blog-view" inert={busy === "blog" || busy === "blog-save"}>
                        <BlogManager
                          onOpenTemplates={() => navigate("templates", () => setTemplateStart("blog-index"))}
                          content={content}
                          onChange={updateContent}
                          media={data.media}
                          onUpload={upload}
                          onSave={saveBlog}
                          onAction={owner ? blogAction : undefined}
                          busy={Boolean(busy)}
                          dirty={dirty}
                          siteUrl={data.settings?.siteUrl}
                        />
                      </div>
                    )}
                    {view === "media" && (
                      <MediaManager
                        usage={asset => mediaUsage(asset.url, content, data.state.published)}
                        media={data.media}
                        onUpload={upload}
                        onUpdate={updateMedia}
                        onDelete={owner ? deleteMedia : undefined}
                      />
                    )}
                    {view === "inquiries" && (
                      <InquiryInbox
                        emailReady={data.system.smtp}
                        onOpenEmailSettings={
                          owner
                            ? () => {
                                setSettingsEntry("email");
                                navigate("settings");
                              }
                            : undefined
                        }
                        proposalsEnabled={data.state.draft.config.modules?.proposals?.enabled === true}
                        onProposal={(id, proposal) => {
                          const current = dataRef.current!;
                          commitData({
                            ...current,
                            inquiries: current.inquiries.map(inquiry =>
                              inquiry.id === id ? { ...inquiry, proposal } : inquiry,
                            ),
                          });
                        }}
                        inquiries={data.inquiries}
                        onRetryWithdrawal={retryWithdrawal}
                        onUpdate={updateInquiry}
                        onDelete={deleteInquiry}
                        onDirtyChange={setInquiryDirty}
                      />
                    )}
                    {view === "commerce" && (
                      <CommerceManager
                        liveStatus={data.state.published.config.modules?.commerce?.enabled}
                        onSetLive={changeShopVisibility}
                        liveBusy={Boolean(busy)}
                        ordersOnly={role === "shop"}
                        onOpenTemplates={
                          content.config.modules?.commerce
                            ? () => navigate("templates", () => setTemplateStart("shop-product"))
                            : undefined
                        }
                        content={content}
                        savedContent={data.state.draft}
                        media={data.media}
                        onUpload={upload}
                        onChange={updateContent}
                        onSave={saveDraft}
                        onOpenEditor={() => navigate("editor")}
                        onOpenSettings={
                          owner
                            ? () => {
                                setSettingsEntry("email");
                                navigate("settings");
                              }
                            : undefined
                        }
                        dirty={dirty}
                        busy={Boolean(busy)}
                      />
                    )}
                    {view === "social" && socialEnabled && (
                      <SocialStudioLoader
                        onAssistantNavigate={assistantNavigate}
                        publishingEnabled={publishingEnabled}
                        onOpenPlanner={(id, contextId) =>
                          navigate(
                            "planner",
                            () => {
                              setPlannerSource(id);
                              if (id || contextId)
                                setRequestedSocialProject({ id: (id || contextId)!, requestId: crypto.randomUUID() });
                              const context = id || contextId || requestedSocialProject?.id;
                              window.history.replaceState(
                                null,
                                "",
                                "/admin/social/planner" +
                                  (context ? "?" + new URLSearchParams({ [id ? "project" : "source"]: context }) : ""),
                              );
                            },
                            true,
                          )
                        }
                        onGuardReady={registerSocialGuard}
                        requestedProject={requestedSocialProject}
                        assistantEnabled={aiEnabled}
                        suggestion={assistantPost}
                        onDirtyChange={setSocialDirty}
                      />
                    )}
                    {view === "restaurant-menu" && (
                      <RestaurantMenuManager
                        menu={restaurantMenu ?? emptyMenu}
                        actions={hospitalityActions}
                        onChange={value =>
                          updateContent({
                            ...content,
                            config: {
                              ...content.config,
                              modules: { ...content.config.modules, restaurantMenu: value },
                            },
                          })
                        }
                      />
                    )}
                    {view === "reservations" && reservations && (
                      <ReservationsManager
                        module={reservations}
                        brand={content.config.name}
                        actions={hospitalityActions}
                        onOpenMailSettings={() => navigate("settings", () => setSettingsEntry("email"))}
                        onChange={value =>
                          updateContent({
                            ...content,
                            config: { ...content.config, modules: { ...content.config.modules, reservations: value } },
                          })
                        }
                      />
                    )}
                    {view === "planner" && publishingEnabled && (
                      <PostPlannerLoader
                        initialProjectId={plannerSource}
                        connectionRequest={connectionRequest}
                        onDirtyChange={setPlannerDirty}
                        onGuardReady={registerPlannerGuard}
                        onBack={() => navigate("social", undefined, true)}
                        onOpenSource={id =>
                          navigate(
                            "social",
                            () => {
                              setAssistantPost(undefined);
                              setRequestedSocialProject({ id, requestId: crypto.randomUUID() });
                              window.history.replaceState(
                                null,
                                "",
                                "/admin/social?" + new URLSearchParams({ project: id }),
                              );
                            },
                            true,
                          )
                        }
                      />
                    )}
                    {view === "flyers" && flyersEnabled && (
                      <FlyerStudioLoader
                        config={data.state.draft.config}
                        siteUrl={data.settings?.siteUrl ?? ""}
                        media={data.media}
                        createRequest={flyerCreateRequest}
                        onMediaUploaded={asset =>
                          commitData({
                            ...dataRef.current!,
                            media: [asset, ...dataRef.current!.media.filter(item => item.id !== asset.id)],
                          })
                        }
                        toast={(message, error) => toast(message, error)}
                      />
                    )}
                    {view === "presentations" && presentationsEnabled && (
                      <PresentationStudioLoader
                        media={data.media}
                        initialId={initialPresentationId}
                        createRequest={presentationCreateRequest}
                        onDirtyChange={setPresentationDirty}
                        onOpenAgents={canOpenWorkspace(role, "agents") ? openAgents : undefined}
                        websiteLanguage={data.state.draft.config.defaultWebsiteLanguage === "en" ? "en" : "de"}
                        toast={(message, error) => toast(message, error)}
                      />
                    )}
                    {(view === "agents" || view === "analytics" || view === "newsletter") && (
                      <ModulePanel kind={view} />
                    )}
                    {view === "security" && (
                      <div className="cms-page cms-security-page">
                        <SecurityCenter />
                      </div>
                    )}
                    {owner && view === "team" && <TeamPanel />}
                    {!owner && view === "account" && (
                      <>
                        <PersonalAccount name={data.account?.name} />
                        <section className="cms-page">
                          <CmsSchemeSetting />
                        </section>
                        <section
                          className="cms-page cms-workspace-app-settings"
                          aria-label={adminText("App & Benachrichtigungen")}
                        >
                          <WorkspaceAppSettings scope="cms" language={language} onRestartTour={startTour} />
                        </section>
                      </>
                    )}
                    {view === "documents" && <BusinessStudio onDirtyChange={setSettingsDirty} />}
                    {view === "appointments" && content.config.modules?.consultations?.enabled && (
                      <AppointmentsManager />
                    )}
                    {view === "settings" && (
                      <SiteSettingsPanel
                        onOpenDesign={() => navigate("design")}
                        onOpenDocuments={() => navigate("documents")}
                        initialTab={settingsEntry}
                        onOpenCommerce={() => navigate("commerce")}
                        savedPublishingEnabled={publishingEnabled}
                        savedAiEnabled={aiEnabled}
                        savedSocialEnabled={socialEnabled}
                        savedFlyerEnabled={data.state.draft.config.modules?.flyerStudio?.enabled === true}
                        savedPresentationEnabled={data.state.draft.config.modules?.presentationStudio?.enabled === true}
                        savedClubManagementEnabled={clubEnabled}
                        onStartTour={startTour}
                        config={content.config}
                        settings={data.settings}
                        onConfigChange={config => updateContent({ ...content, config })}
                        onSaveConfig={saveDraft}
                        configDirty={dirty}
                        configBusy={busy === "save"}
                        onSaveSettings={saveSettings}
                        onDirtyChange={setSettingsDirty}
                        media={data.media}
                        onUpload={upload}
                      />
                    )}
                    {view === "help" && (
                      <HelpPanel
                        onNavigate={navigate}
                        onStartTour={startTour}
                        onShowInCms={showGuideInCms}
                        availableViews={availableViews}
                        owner={owner}
                        commerce={Boolean(content.config.modules?.commerce)}
                        appointments={Boolean(content.config.modules?.consultations?.enabled)}
                        onEmail={() => {
                          navigate("settings");
                          setSettingsEntry("email");
                        }}
                      />
                    )}
                  </main>
                  <nav
                    className="cms-mobile-dock"
                    aria-label={adminText("Schnellzugriff")}
                    style={{ gridTemplateColumns: `repeat(${owner ? 5 : staffDock.length + 1},minmax(0,1fr))` }}
                  >
                    {owner ? (
                      <>
                        <button
                          type="button"
                          aria-current={view === "dashboard" ? "page" : undefined}
                          onClick={() => navigate("dashboard")}
                        >
                          <LayoutDashboard size={20} />
                          <span>{adminText("Übersicht")}</span>
                        </button>
                        <button
                          type="button"
                          aria-current={view === "pages" || view === "editor" ? "page" : undefined}
                          onClick={() => navigate("pages")}
                        >
                          <Pencil size={20} />
                          <span>Website</span>
                        </button>
                        <button
                          type="button"
                          aria-current={view === "design" ? "page" : undefined}
                          onClick={() => navigate("design")}
                        >
                          <Palette size={20} />
                          <span>Design</span>
                        </button>
                        <button
                          type="button"
                          aria-current={
                            view === "planner" ||
                            view === "social" ||
                            (!socialEnabled && !publishingEnabled && view === "media")
                              ? "page"
                              : undefined
                          }
                          onClick={() => navigate(publishingEnabled ? "planner" : socialEnabled ? "social" : "media")}
                        >
                          {socialEnabled ? <CalendarDays size={20} /> : <Image size={20} />}
                          <span>{socialEnabled ? "Social" : adminText("Medien")}</span>
                        </button>
                      </>
                    ) : (
                      staffDock.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={
                            view === item.id || (item.id === "pages" && view === "editor") ? "page" : undefined
                          }
                          onClick={() => navigate(item.id)}
                        >
                          <item.icon size={20} />
                          <span>
                            {item.id === "account" ? adminText("Zugang") : item.id === "pages" ? "Website" : item.label}
                          </span>
                        </button>
                      ))
                    )}
                    <button
                      type="button"
                      aria-expanded={drawerOpen}
                      onClick={event => {
                        navOpener.current = event.currentTarget;
                        setMobileNav(true);
                      }}
                    >
                      <Menu size={20} />
                      <span>{adminText("Mehr")}</span>
                    </button>
                  </nav>
                  {owner && (aiEnabled ? view !== "editor" : !editorLayout) && !tourOpen && !drawerOpen && (
                    <CmsAssistantLoader
                      config={content.config}
                      mode="real"
                      workspaceOnly={!aiEnabled}
                      tone={content.config.modules?.creator?.enabled ? "du" : "sie"}
                      initialTask="help"
                      context={{
                        brandName: content.config.name,
                        pageTitle: viewLabel(view),
                        addressing: content.config.modules?.creator?.enabled ? "du" : "sie",
                        pageList: content.pages.map(({ title, slug }) => ({ title, slug })),
                        draftToken: assistantDraft.current.token,
                        helpTopic:
                          view === "inquiries"
                            ? "inquiries"
                            : view === "commerce"
                              ? "shop"
                              : view === "planner"
                                ? "social"
                                : "cms",
                      }}
                      onNavigate={assistantNavigate}
                      onCreatePage={(plan, captured, applyAssistantPagePlan) => {
                        if (busy)
                          return {
                            ok: false,
                            error: "Bitte warten Sie, bis der aktuelle CMS-Vorgang abgeschlossen ist.",
                          };
                        const current = contentRef.current;
                        if (!current || assistantDraft.current.snapshot !== JSON.stringify(current))
                          return {
                            ok: false,
                            error: "Der Entwurf wurde inzwischen geändert. Bitte erstellen Sie einen neuen Vorschlag.",
                          };
                        try {
                          const result = applyAssistantPagePlan(
                            current,
                            plan,
                            captured.draftToken,
                            assistantDraft.current.token,
                          );
                          updateContent(result.content);
                          toast(
                            "Die neue Seite liegt im ungespeicherten Entwurf. Navigation und Veröffentlichung bleiben unverändert.",
                          );
                          return { ok: true };
                        } catch (error) {
                          return {
                            ok: false,
                            error: error instanceof Error ? error.message : "Die Seite konnte nicht angelegt werden.",
                          };
                        }
                      }}
                      onCreatePost={
                        socialEnabled
                          ? post => {
                              setAssistantPost({ id: crypto.randomUUID(), post });
                              navigate("social");
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
                {tourOpen && (
                  <GuidedTour
                    availableViews={availableViews}
                    owner={owner}
                    onNavigate={navigate}
                    onClose={closeTour}
                    startAt={tourStart}
                  />
                )}
                {reauth && (
                  <SessionDialog
                    staffLogin={data.account ? (data.account.login ?? "") : undefined}
                    onBackup={() => downloadBrowserDraft(contentRef.current ?? content)}
                    onDone={signedIn => {
                      reauth.resolve(signedIn);
                      setReauth(null);
                    }}
                  />
                )}
                <div className="cms-toasts" aria-live="polite" aria-relevant="additions">
                  {toasts.map(item => (
                    <div
                      key={item.id}
                      role={item.error ? "alert" : "status"}
                      className={`cms-toast ${item.error ? "cms-toast--error" : ""}`}
                    >
                      <span style={{ whiteSpace: "pre-line" }}>
                        {typeof item.message === "string"
                          ? adminText(item.message)
                          : item.message.map(({ message, values }) => adminText(message, values)).join("\n")}
                      </span>
                      {item.action && (
                        <Button
                          className="cms-toast-action"
                          onClick={() => {
                            setToasts(previous => previous.filter(toast => toast.id !== item.id));
                            item.action?.run();
                          }}
                        >
                          {adminText(item.action.label)}
                        </Button>
                      )}
                      <IconButton
                        label={adminText("Meldung schließen")}
                        onClick={() => setToasts(previous => previous.filter(toast => toast.id !== item.id))}
                      >
                        <X size={15} />
                      </IconButton>
                    </div>
                  ))}
                </div>
              </div>
            </AdminLinkProvider>
          </HospitalityLibraryContext.Provider>
        </Scroll3dLibraryContext.Provider>
      </CommerceLibraryContext.Provider>
    </CreatorLibraryContext.Provider>
  );
}
