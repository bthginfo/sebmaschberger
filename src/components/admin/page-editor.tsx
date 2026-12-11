"use client";
import { DraftStatus, SectionOutline } from "./editor-feedback";
import { updateDraftAddresses } from "@/lib/draft-link-addresses";
import { useAdminLanguage } from "./admin-language";
import { commercePageRoutes } from "@/lib/commerce/pages";

import { CurrentLinkPageProvider } from "./link-picker";
import { AssistantLoader } from "@/components/assistant/assistant-loader";
import type { AssistantActionId, SocialSuggestion } from "@/lib/assistant/model";
import { applyAssistantPagePlan, assistantSectionCatalog } from "@/lib/assistant/pages";
import { hasBilingualHomepage, languageForSlug, languageSwitchSlugs, publishedPagePath } from "@/lib/site-languages";

import { useEffect, useId, useRef, useMemo, useState, type ReactNode } from "react";
import {
  Monitor,
  Smartphone,
  Tablet,
  Undo2,
  Redo2,
  History,
  Globe,
  FilePlus2,
  Settings2,
  ArrowLeft,
  Ellipsis,
  PanelLeft,
  Save,
  Download,
  Menu,
  Palette,
  Check,
  Maximize2,
  LayoutGrid,
} from "lucide-react";
import { useSheetGesture } from "./sheet-gesture";
import { SiteView } from "@/components/site/site-view";
// Editor versions of text, picture and link fields for the preview (registered on import, never part of the public page).
import "@/components/site/editing";
import { RestaurantMenuManager } from "./restaurant-menu-manager";
import type { MenuSelection } from "@/lib/restaurant-menu/model";
import { createSection, sectionLibrary } from "@/lib/section-library";
import type {
  CmsState,
  DesignVariant,
  MediaAsset,
  PageContent,
  Section,
  SectionType,
  WebsiteContent,
} from "@/lib/types";
import { BLOG_SECTION_TYPES, hydrateBlogSections, resolvePage, sectionHiddenReason } from "@/lib/blog";
import { faceRowPeople } from "@/lib/people-and-topics";
import { TEMPLATE_CONTENT_ID, TEMPLATE_INTRO_ID, type RouteTemplateKey } from "@/lib/route-template-keys";
import { routeTemplatePreview } from "@/lib/route-template-preview";
import {
  ArrowDown,
  ArrowUp,
  Button,
  CheckCheck,
  EmptyState,
  Eye,
  EyeOff,
  Field,
  IconButton,
  Input,
  Layers3,
  Modal,
  Plus,
  Select,
  Trash2,
  clone,
  formatDate,
  newId,
} from "./admin-ui";
import { PageInspector, SectionInspector } from "./section-inspector";
import type { MediaActions } from "./media-manager";
import { useCanvasTextDraft } from "./use-canvas-text-draft";
import { PrivateCanvasTools, type CanvasSelection } from "./private-canvas-tools";
import { CanvasEditorTools, focusSectionText, type ChromeArea } from "./canvas-editor-tools";
import { PreviewFrame, usePreviewDevice, type PreviewDevice } from "./preview-frame";
import { NewPageDialog } from "./new-page-dialog";
import { CreatorLibraryContext, SectionLibraryDialog, SectionPreview } from "./section-library-dialog";

export type EditorProps = {
  onOpenMenu?: (trigger: HTMLButtonElement) => void;
  menuOpen?: boolean;
  onOpenDesign?: () => void;
  /** Header, footer and parts derived from the settings open this settings area (owners only). */
  onOpenSettings?: (area: ChromeArea) => void;
  /** Saved website address (Settings → Allgemein) for the search and share previews. */
  siteUrl?: string;
  /** Opens the area "Beiträge" (lists of posts that the website leaves out name why and lead there). */
  onOpenPosts?: () => void;
  focusRequest?: { pageId?: string; device?: PreviewDevice; panel?: "page"; id: string };
  saveError?: boolean;
  privateCanvasTools?: boolean;
  emphasizeNextAction?: boolean;
  onAssistantNavigate?: (id: AssistantActionId) => void;
  assistantMode?: "demo" | "real";
  assistantOpenSignal?: number;
  onSocialSuggestion?: (post: SocialSuggestion) => void;
  onExport?: () => void;
  sessionLocal?: boolean;
  embedded?: boolean;
  onShowWebsite?: () => void;
  extraActions?: ReactNode;
  templateSource?: WebsiteContent;
  initialPageId?: string;
  onShowAllPages?: () => void;
  onPageChange?: (pageId: string) => void;
  content: WebsiteContent;
  cmsState: CmsState;
  onChange: (content: WebsiteContent) => void;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
  dirty: boolean;
  busy: string | null;
  onSave: () => Promise<void>;
  onPublish?: () => Promise<void>;
  onRestore?: (id: string) => Promise<void>;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

export function PageEditor({
  onOpenMenu,
  menuOpen = false,
  onOpenDesign,
  onOpenSettings,
  siteUrl,
  onOpenPosts,
  focusRequest,
  saveError = false,
  privateCanvasTools = false,
  onAssistantNavigate,
  assistantMode,
  assistantOpenSignal,
  onSocialSuggestion,
  onExport,
  sessionLocal = false,
  embedded = false,
  onShowWebsite,
  extraActions,
  templateSource,
  initialPageId,
  onShowAllPages,
  onPageChange,
  content,
  cmsState,
  onChange,
  media,
  onUpload,
  dirty,
  busy,
  onSave,
  onPublish,
  onRestore,
  undo,
  redo,
  canUndo,
  canRedo,
}: EditorProps) {
  const { t: adminText, language } = useAdminLanguage();
  const initialPage = content.pages.find(page => page.id === initialPageId) ?? content.pages[0];
  const [previewVariant, setPreviewVariant] = useState<DesignVariant>(content.config.designVariant ?? 1);
  const [selectedItemId, setSelectedItemId] = useState<string | undefined>();
  const [pageId, setPageId] = useState(initialPage?.id || "");
  const [sectionId, setSectionId] = useState(initialPage?.sections[0]?.id || "");
  const [device, setDevice] = usePreviewDevice();
  const [mobileTab, setMobileTab] = useState<"outline" | "preview" | "properties">("preview");
  const [library, setLibrary] = useState(false);
  const [pageModal, setPageModal] = useState(false);
  const [inspectorMode, setInspectorMode] = useState<"section" | "page">("section");
  const [deleteSection, setDeleteSection] = useState<Section | null>(null);
  const [deletePage, setDeletePage] = useState(false);
  const [revisions, setRevisions] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const phone = matchMedia("(max-width: 760px)"),
      narrow = matchMedia("(max-width: 1279px)");
    const sync = () => setCompact(phone.matches);
    sync();
    if (narrow.matches) setOutlineOpen(false);
    phone.addEventListener("change", sync);
    return () => phone.removeEventListener("change", sync);
  }, []);
  const inspectorSheet = useSheetGesture(() => closeInspector());
  const outlineSheet = useSheetGesture(() => setMobileTab("preview"));
  function closeInspector() {
    setInspectorOpen(false);
    setMobileTab("preview");
    if (inspectorMode === "page") setInspectorMode("section");
  }
  // Phone: "Aufbau" opens the page structure as a sheet. The sheet takes the focus, so Escape closes it and the
  // keyboard continues inside it, and gives the focus back to the button. (The guided tour opens it without a click.)
  const outlinePane = useRef<HTMLElement>(null);
  const outlineSheetOpen = compact && mobileTab === "outline";
  useEffect(() => {
    const sheet = outlinePane.current;
    const trigger = document.activeElement;
    if (!outlineSheetOpen || !sheet || !(trigger instanceof HTMLElement)) return;
    if (!trigger.matches(".cms-editor-outline-button")) return;
    sheet.querySelector<HTMLElement>(".cms-sheet-done")?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      if (trigger.isConnected && (!active || active === document.body || sheet.contains(active)))
        trigger.focus({ preventScroll: true });
    };
  }, [outlineSheetOpen]);
  useEffect(() => {
    setPreviewVariant(content.config.designVariant ?? 1);
  }, [content.config.designVariant]);
  useEffect(() => {
    const select = (value: string | undefined) => {
      if (value && ["outline", "preview", "properties"].includes(value))
        setMobileTab(value as "outline" | "preview" | "properties");
    };
    const handler = (event: Event) => select((event as CustomEvent).detail);
    select(document.querySelector<HTMLElement>(".cms-app")?.dataset.tourEditor);
    window.addEventListener("hp:tour-editor", handler);
    return () => window.removeEventListener("hp:tour-editor", handler);
  }, []);
  const { pendingText, saveDraft } = useCanvasTextDraft(stage, privateCanvasTools, dirty, busy, onSave);
  const hasEdits = dirty || pendingText;
  const [canvasSelection, setCanvasSelection] = useState<CanvasSelection>();
  const [settingsRequest, setSettingsRequest] = useState<{
    pageId: string;
    sectionId: string;
    tab: "content" | "design";
    itemId?: string;
  }>();
  const assistantDraft = useRef({ snapshot: "", token: "" });
  const assistantSnapshot = JSON.stringify(content);
  if (assistantDraft.current.snapshot !== assistantSnapshot)
    assistantDraft.current = { snapshot: assistantSnapshot, token: crypto.randomUUID() };
  const [embeddedPreviewOnly, setEmbeddedPreviewOnly] = useState(() => embedded);
  const unpublished = useMemo(
    () => JSON.stringify(cmsState.draft) !== JSON.stringify(cmsState.published),
    [cmsState.draft, cmsState.published],
  );
  const [previewValue, setPreviewValue] = useState("");
  const [menuSelection, setMenuSelection] = useState<MenuSelection>();
  const centralMenu = content.config.modules?.restaurantMenu;
  const actionsId = useId(),
    actionsButton = useRef<HTMLButtonElement>(null);
  function closeEmbeddedActions() {
    (document.getElementById(actionsId) as HTMLElement | null)?.hidePopover?.();
    actionsButton.current?.focus({ preventScroll: true });
  }
  const page = content.pages.find(candidate => candidate.id === pageId) || content.pages[0];
  const section = page?.sections.find(candidate => candidate.id === sectionId);
  useEffect(() => {
    if (!content.pages.some(candidate => candidate.id === pageId)) {
      setPageId(content.pages[0]?.id || "");
      setSectionId(content.pages[0]?.sections[0]?.id || "");
    }
  }, [content.pages, pageId]);
  const templateKey = templateSource && page ? (page.id as RouteTemplateKey) : undefined;
  const preview = templateSource && page ? routeTemplatePreview(templateSource, page, previewValue) : undefined;
  const previewSlug = preview?.page.slug ?? page?.slug ?? "";
  const publicPreviewPath = sessionLocal
    ? (content.config.modules?.creator?.demoBasePath || "") + "/" + previewSlug
    : publishedPagePath(previewSlug, hasBilingualHomepage(cmsState.published.pages));
  const canOpenPreview = !templateKey || Boolean(preview && resolvePage(cmsState.published, previewSlug));
  const previewQuery =
    templateKey === "shop-search" && previewValue.trim() ? "?q=" + encodeURIComponent(previewValue.trim()) : "";
  const exampleLabel = adminText(
    templateKey === "blog-post"
      ? "Beitrag in der Vorschau"
      : templateKey === "shop-product"
        ? "Produkt in der Vorschau"
        : "Kategorie in der Vorschau",
  );
  const locked = (id: string) =>
    Boolean(templateKey && (id === TEMPLATE_CONTENT_ID || (templateKey === "blog-post" && id === TEMPLATE_INTRO_ID)));
  function updateFromPreview(next: Section) {
    if (preview?.readOnlySectionIds.includes(next.id)) return;
    const authored = page?.sections.find(candidate => candidate.id === next.id);
    if (!authored) return;
    updateSection(
      BLOG_SECTION_TYPES.has(next.type)
        ? { ...authored, content: { ...authored.content, heading: next.content.heading, text: next.content.text } }
        : next,
    );
  }
  const canPublishDraft = unpublished || (!sessionLocal && !cmsState.publishedAt);
  function outlineTypeLabel(candidate: Section) {
    return adminText(sectionLibrary.find(item => item.type === candidate.type)?.name || candidate.type);
  }
  function updatePage(next: PageContent) {
    const before = content.pages.find(candidate => candidate.id === next.id);
    const draft = { ...content, pages: content.pages.map(candidate => (candidate.id === next.id ? next : candidate)) };
    onChange(before ? updateDraftAddresses(draft, before, next) : draft);
  }
  function updateSection(next: Section) {
    if (page)
      updatePage({ ...page, sections: page.sections.map(candidate => (candidate.id === next.id ? next : candidate)) });
  }
  const menuEditor = !embedded && !templateKey && centralMenu?.enabled ? setMenuSelection : undefined;
  function selectPage(id: string) {
    if (privateCanvasTools) {
      setCanvasSelection(undefined);
      setSelectedItemId(undefined);
      setSettingsRequest(undefined);
    }
    const next = content.pages.find(candidate => candidate.id === id);
    setPageId(id);
    setPreviewValue("");
    setSectionId(next?.sections[0]?.id || "");
    setInspectorMode("section");
    if (stage.current) stage.current.scrollTop = 0;
  }
  const handledFocus = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!focusRequest || handledFocus.current === focusRequest.id) return;
    handledFocus.current = focusRequest.id;
    if (focusRequest.pageId && content.pages.some(candidate => candidate.id === focusRequest.pageId))
      selectPage(focusRequest.pageId);
    if (focusRequest.device) setDevice(focusRequest.device);
    setMobileTab("preview");
    // From the page overview: "SEO & Seiteneinstellungen" opens with the page settings.
    if (focusRequest.panel === "page") {
      setInspectorMode("page");
      setInspectorOpen(true);
      setMobileTab("properties");
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps
  // The workspace keeps the address of the open page current (deep link, reload, back from the overview).
  useEffect(() => {
    if (page?.id) onPageChange?.(page.id);
  }, [page?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  function selectSection(id: string, fromOutline = false) {
    setSectionId(id);
    setInspectorMode("section");
    setInspectorOpen(true);
    if (fromOutline && privateCanvasTools) {
      setCanvasSelection(undefined);
      setSelectedItemId(undefined);
      setSettingsRequest(undefined);
    }
    if (fromOutline) {
      const element =
        stage.current?.querySelector(`[data-section-id="${CSS.escape(id)}"]`) ||
        stage.current?.querySelector(`[data-section="${CSS.escape(id)}"]`);
      if (element && stage.current?.clientHeight) {
        const host = stage.current;
        const offset = element.getBoundingClientRect().top - host.getBoundingClientRect().top - 18;
        host.scrollBy({
          top: offset,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
      }
    }
  }
  function selectFromCanvas(value: CanvasSelection) {
    selectSection(value.sectionId);
    setSelectedItemId(value.itemId);
    setCanvasSelection(previous =>
      previous?.sectionId === value.sectionId &&
      previous.itemId === value.itemId &&
      previous.field === value.field &&
      previous.textRole === value.textRole
        ? previous
        : value,
    );
  }
  const activeCanvasSelection =
    canvasSelection &&
    canvasSelection.sectionId === section?.id &&
    (!canvasSelection.itemId || section.content.items?.some(item => item.id === canvasSelection.itemId))
      ? canvasSelection
      : undefined;
  function openCanvasSettings(tab: "content" | "design") {
    if (!section) return;
    setInspectorMode("section");
    setInspectorOpen(true);
    setMobileTab("properties");
    const itemId = activeCanvasSelection?.itemId;
    setSelectedItemId(itemId);
    setSettingsRequest({ pageId: page.id, sectionId: section.id, tab: itemId ? "content" : tab, itemId });
  }
  function focusCanvasText(itemId?: string) {
    setMobileTab("preview");
    requestAnimationFrame(() => {
      focusSectionText(stage.current, sectionId, itemId);
    });
  }
  function moveSection(index: number, direction: number) {
    if (!page) return;
    const sections = [...page.sections];
    const next = index + direction;
    if (next < 0 || next >= sections.length) return;
    [sections[index], sections[next]] = [sections[next], sections[index]];
    updatePage({ ...page, sections });
  }
  function addSection(type: SectionType, position: "before" | "after" | "end") {
    if (!page) return;
    const added = createSection(type);
    const sections = [...page.sections];
    const selectedIndex = sections.findIndex(candidate => candidate.id === sectionId);
    sections.splice(
      position === "end" || selectedIndex < 0 ? sections.length : selectedIndex + (position === "after" ? 1 : 0),
      0,
      added,
    );
    updatePage({ ...page, sections });
    setSectionId(added.id);
    setInspectorMode("section");
    setLibrary(false);
    setMobileTab("properties");
  }
  function duplicateSection() {
    if (!page || !section || locked(section.id)) return;
    const duplicated = clone(section);
    duplicated.id = newId();
    delete duplicated.anchor;
    duplicated.name += " · Kopie";
    if (duplicated.content.items)
      duplicated.content.items = duplicated.content.items.map(item => ({ ...item, id: newId() }));
    const sections = [...page.sections];
    sections.splice(sections.findIndex(candidate => candidate.id === section.id) + 1, 0, duplicated);
    updatePage({ ...page, sections });
    setSectionId(duplicated.id);
  }
  function removeSection() {
    if (!page || !deleteSection || locked(deleteSection.id)) return;
    const index = page.sections.findIndex(candidate => candidate.id === deleteSection.id);
    const sections = page.sections.filter(candidate => candidate.id !== deleteSection.id);
    updatePage({ ...page, sections });
    setSectionId(sections[Math.max(0, index - 1)]?.id || "");
    setDeleteSection(null);
  }
  if (!page)
    return (
      <div className="cms-page">
        <EmptyState
          title={adminText("Noch keine Seiten")}
          action={
            <Button variant="primary" onClick={() => setPageModal(true)}>
              <Plus size={16} />
              {adminText("Erste Seite anlegen")}
            </Button>
          }
        >
          {adminText("Legen Sie eine Seite an und fügen Sie Abschnitte aus der Bibliothek hinzu.")}
        </EmptyState>
        {pageModal && (
          <NewPageDialog
            creator={content.config.modules?.creator?.enabled === true && !sessionLocal}
            existing={content.pages}
            onClose={() => setPageModal(false)}
            onCreate={next => {
              onChange({ ...content, pages: [...content.pages, next] });
              setPageId(next.id);
              setSectionId(next.sections[0]?.id || "");
              setInspectorMode("page");
              setPageModal(false);
            }}
          />
        )}
      </div>
    );
  return (
    <CreatorLibraryContext.Provider value={content.config.modules?.creator?.enabled === true}>
      <CurrentLinkPageProvider pageId={page.id}>
        <div
          className={`cms-editor${embedded ? " cms-editor--embedded" : " cms-editor--glass"}${embedded && embeddedPreviewOnly ? " cms-editor--preview-only" : ""}`}
        >
          <h1 className="cms-visually-hidden">
            {templateKey ? adminText("Seitenvorlagen") : adminText("Seiten bearbeiten")}
          </h1>
          <div className="cms-editor-toolbar">
            <div className="cms-editor-lead">
              {onOpenMenu && !embedded && (
                <button
                  type="button"
                  className="cms-editor-menu"
                  aria-label={adminText("Menü öffnen")}
                  aria-haspopup="dialog"
                  aria-controls="cms-admin-navigation"
                  aria-expanded={menuOpen}
                  onClick={event => onOpenMenu(event.currentTarget)}
                >
                  <Menu size={19} aria-hidden="true" />
                  <span>{adminText("Menü")}</span>
                </button>
              )}
              {onShowAllPages && !embedded && !templateKey && (
                <button
                  type="button"
                  className="cms-editor-menu cms-editor-all-pages"
                  aria-label={adminText("Alle Seiten")}
                  title={adminText("Alle Seiten im Überblick")}
                  onClick={onShowAllPages}
                >
                  <LayoutGrid size={18} aria-hidden="true" />
                  <span>{adminText("Alle Seiten")}</span>
                </button>
              )}
              {!embedded && (
                <IconButton
                  className="cms-outline-toggle"
                  data-help="editor-outline-toggle"
                  label={outlineOpen ? adminText("Seitenaufbau ausblenden") : adminText("Seitenaufbau einblenden")}
                  aria-pressed={outlineOpen}
                  onClick={() => setOutlineOpen(!outlineOpen)}
                >
                  <PanelLeft size={18} />
                </IconButton>
              )}
              <div className="cms-page-choice">
                <label htmlFor="cms-page-picker" className={embedded ? undefined : "cms-visually-hidden"}>
                  {templateKey ? adminText("Vorlage") : adminText("Seite")}
                </label>
                <Select
                  aria-label={templateKey ? adminText("Vorlage") : adminText("Seite")}
                  id="cms-page-picker"
                  value={page.id}
                  onChange={event => selectPage(event.target.value)}
                >
                  {content.pages.map(candidate => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.title}
                      {!templateKey && hasBilingualHomepage(content.pages)
                        ? " · " + languageForSlug(candidate.slug).toUpperCase()
                        : ""}
                    </option>
                  ))}
                </Select>
                {!templateKey && (
                  <IconButton label={adminText("Neue Seite anlegen")} onClick={() => setPageModal(true)}>
                    <FilePlus2 size={18} />
                  </IconButton>
                )}
                <IconButton
                  className="cms-page-settings-button"
                  label={adminText("Seiteneinstellungen und SEO")}
                  aria-pressed={inspectorMode === "page"}
                  onClick={() => {
                    const next = inspectorMode === "page" ? "section" : "page";
                    setInspectorMode(next);
                    setInspectorOpen(next === "page" || Boolean(section));
                    setMobileTab(next === "page" ? "properties" : "preview");
                  }}
                >
                  <Settings2 size={18} />
                </IconButton>
                {!embedded && canOpenPreview && (
                  <a
                    href={`${publicPreviewPath}${previewQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cms-icon-button cms-preview-open"
                    title={adminText("Veröffentlichte Seite öffnen")}
                    aria-label={adminText("Veröffentlichte Seite in neuem Tab öffnen")}
                  >
                    <Globe size={17} />
                  </a>
                )}
              </div>
            </div>
            {!embedded && (
              <div
                className="cms-device-switch"
                role="group"
                aria-label={adminText("Vorschaugröße")}
                data-help="editor-devices"
              >
                {(
                  [
                    { id: "mobile", label: "Handy", icon: Smartphone },
                    { id: "tablet", label: "Tablet", icon: Tablet },
                    { id: "desktop", label: "Desktop", icon: Monitor },
                  ] as const
                ).map(option => (
                  <button
                    key={option.id}
                    type="button"
                    data-device={option.id}
                    aria-pressed={device === option.id}
                    aria-label={adminText(
                      option.id === "mobile"
                        ? "Smartphone-Vorschau"
                        : option.id === "tablet"
                          ? "Tablet-Vorschau"
                          : "Desktop-Vorschau",
                    )}
                    onClick={() => setDevice(option.id)}
                  >
                    <option.icon size={16} aria-hidden="true" />
                    <span>{adminText(option.label)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="cms-editor-subbar" data-help="editor-status">
              <DraftStatus
                busy={busy}
                dirty={hasEdits}
                pending={canPublishDraft}
                local={sessionLocal}
                english={language === "en"}
                error={saveError}
                savedAt={sessionLocal ? undefined : cmsState.updatedAt}
              />
              {templateKey && (
                <span className="cms-editor-template-note">
                  {adminText("Das Layout gilt für alle Seiten dieses Typs.")}
                </span>
              )}
              {onRestore && (
                <button
                  type="button"
                  data-help="editor-versions"
                  onClick={() => setRevisions(true)}
                  title={adminText("Versionen")}
                >
                  <History size={14} aria-hidden="true" />
                  <span className="cms-editor-subbar-label">{adminText("Versionen")}</span>
                </button>
              )}
            </div>
            <div className="cms-editor-actions">
              {!embedded && (
                <button
                  type="button"
                  className="cms-editor-outline-button"
                  aria-pressed={mobileTab === "outline"}
                  onClick={() => setMobileTab(mobileTab === "outline" ? "preview" : "outline")}
                >
                  <Layers3 size={19} aria-hidden="true" />
                  <span>{adminText("Aufbau")}</span>
                </button>
              )}
              {!embedded && onOpenDesign && (
                <button type="button" className="cms-editor-design-button" onClick={onOpenDesign}>
                  <Palette size={18} aria-hidden="true" />
                  <span>{adminText("Design")}</span>
                </button>
              )}
              <div className="cms-history-buttons" data-help="editor-history">
                <IconButton
                  label={adminText("Rückgängig")}
                  title={adminText("Rückgängig (⌘/Strg + Z)")}
                  disabled={!canUndo}
                  onClick={undo}
                >
                  <Undo2 size={17} />
                </IconButton>
                <IconButton
                  label={adminText("Wiederholen")}
                  title={adminText("Wiederholen (⌘/Strg + Umschalt + Z)")}
                  disabled={!canRedo}
                  onClick={redo}
                >
                  <Redo2 size={17} />
                </IconButton>
              </div>
              <Button
                className="cms-editor-save"
                data-help="editor-save"
                variant="default"
                onClick={() => void saveDraft()}
                busy={busy === "save"}
                disabled={!hasEdits || Boolean(busy)}
                aria-label={adminText("Entwurf speichern")}
                title={adminText("Entwurf speichern (⌘/Strg + S)")}
              >
                {embedded ? (
                  adminText("Speichern")
                ) : (
                  <>
                    <Save size={16} aria-hidden="true" />
                    <span className="cms-editor-action-full">{adminText("Speichern")}</span>
                  </>
                )}
              </Button>
              {onPublish && (
                <Button
                  className="cms-editor-publish"
                  data-help="editor-publish"
                  variant="primary"
                  onClick={() =>
                    void (async () => {
                      if (hasEdits && !embedded) await saveDraft();
                      await onPublish();
                    })()
                  }
                  busy={busy === "publish"}
                  disabled={Boolean(busy) || (embedded ? hasEdits || !canPublishDraft : !hasEdits && !canPublishDraft)}
                  title={
                    hasEdits
                      ? adminText("Speichert Ihre Änderungen und zeigt, was online geht.")
                      : adminText("Gespeicherten Entwurf auf der Website veröffentlichen")
                  }
                >
                  <Globe size={15} aria-hidden="true" />
                  {embedded ? adminText("Anwenden") : adminText("Veröffentlichen")}
                </Button>
              )}
            </div>
            {embedded && (
              <div className="cms-embedded-controls">
                <button
                  type="button"
                  className="cms-embedded-back"
                  onClick={onShowWebsite}
                  disabled={!onShowWebsite}
                  aria-label={adminText("Zur Website")}
                >
                  <ArrowLeft size={18} />
                  <span>Website</span>
                </button>
                <button type="button" onClick={() => setPageModal(true)} aria-label={adminText("Neue Seite anlegen")}>
                  <FilePlus2 size={18} />
                </button>
              </div>
            )}
          </div>
          {embedded && (
            <div className="cms-editor-mobile-tabs" role="group" aria-label={adminText("Editor-Bereich")}>
              {(
                [
                  { value: "outline", label: "Aufbau" },
                  { value: "preview", label: "Vorschau" },
                  { value: "properties", label: "Bearbeiten" },
                ] as const
              ).map(tab => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={mobileTab === tab.value}
                  onClick={() => {
                    setMobileTab(tab.value);
                    setEmbeddedPreviewOnly(false);
                  }}
                >
                  {adminText(tab.label)}
                </button>
              ))}
            </div>
          )}
          <div
            className={`cms-editor-panes cms-editor-panes--${mobileTab}`}
            data-outline={outlineOpen ? "open" : "closed"}
            data-inspector={inspectorOpen || inspectorMode === "page" ? "open" : "closed"}
          >
            <aside
              ref={outlinePane}
              className="cms-outline"
              aria-label={adminText("Seitenaufbau")}
              data-help="editor-outline"
              data-sheet
              data-detent={outlineSheet.detent}
              onKeyDown={event => {
                if (event.key === "Escape" && compact && mobileTab === "outline") {
                  event.preventDefault();
                  setMobileTab("preview");
                }
              }}
            >
              {!embedded && (
                <div className="cms-sheet-header" {...outlineSheet.handlers}>
                  <button
                    type="button"
                    className="cms-sheet-grabber"
                    aria-label={
                      outlineSheet.detent === "large"
                        ? adminText("Bereich verkleinern")
                        : adminText("Bereich vergrößern")
                    }
                    onClick={() => outlineSheet.setDetent(outlineSheet.detent === "large" ? "medium" : "large")}
                  >
                    <span aria-hidden="true" />
                  </button>
                  <button type="button" className="cms-sheet-done" onClick={() => setMobileTab("preview")}>
                    {adminText("Fertig")}
                  </button>
                </div>
              )}
              <div className="cms-pane-heading">
                <div>
                  <Layers3 size={17} />
                  <h2>{adminText("Seitenaufbau")}</h2>
                </div>
                <span>{page.sections.length}</span>
              </div>
              <SectionOutline
                key={page.id}
                sections={page.sections}
                typeLabel={outlineTypeLabel}
                english={language === "en"}
              >
                {(candidate, index, searching) => {
                  const hidden = sectionHiddenReason(candidate, content);
                  return (
                    <li
                      key={candidate.id}
                      data-section-row={candidate.id}
                      className={`${candidate.id === sectionId && inspectorMode === "section" ? "cms-section-row--active" : ""} ${hidden ? "cms-section-row--hidden" : ""}`}
                    >
                      <button
                        type="button"
                        className="cms-section-select"
                        onClick={event => {
                          selectSection(candidate.id, true);
                          if (embedded) {
                            const properties = event.currentTarget
                              .closest(".cms-editor")
                              ?.querySelector<HTMLButtonElement>(".cms-editor-mobile-tabs > button:last-child");
                            if (properties?.getClientRects().length) {
                              properties.click();
                              properties.focus();
                            }
                          } else if (compact) {
                            // The click event is released after this handler: the editor is read now, the inspector sheet is focused once it shows.
                            const editor = event.currentTarget.closest(".cms-editor");
                            setMobileTab("properties");
                            requestAnimationFrame(() =>
                              editor
                                ?.querySelector<HTMLElement>(".cms-inspector .cms-sheet-done")
                                ?.focus({ preventScroll: true }),
                            );
                          }
                        }}
                        aria-current={candidate.id === sectionId ? "true" : undefined}
                      >
                        <SectionPreview type={candidate.type} mini />
                        <span>
                          <strong>{candidate.name || candidate.content.heading || adminText("Abschnitt")}</strong>
                          {outlineTypeLabel(candidate) !== (candidate.name || candidate.content.heading) && (
                            <small>{outlineTypeLabel(candidate)}</small>
                          )}
                          {hidden && (
                            <small className="cms-section-hidden-note">
                              <EyeOff size={12} aria-hidden="true" />
                              {candidate.visible
                                ? adminText("Nicht auf der Website · {reason}", { reason: adminText(hidden) })
                                : adminText(hidden)}
                            </small>
                          )}
                        </span>
                      </button>
                      <div className="cms-section-row-actions" data-help="section-row-actions">
                        {!locked(candidate.id) && (
                          <IconButton
                            data-action="visibility"
                            label={
                              candidate.visible ? adminText("Abschnitt ausblenden") : adminText("Abschnitt einblenden")
                            }
                            aria-pressed={candidate.visible}
                            onClick={() => updateSection({ ...candidate, visible: !candidate.visible })}
                          >
                            {candidate.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                          </IconButton>
                        )}
                        <IconButton
                          data-action="up"
                          label={adminText("{p1} nach oben verschieben", { p1: String(candidate.name) })}
                          disabled={searching || index === 0}
                          onClick={() => moveSection(index, -1)}
                        >
                          <ArrowUp size={15} />
                        </IconButton>
                        <IconButton
                          data-action="down"
                          label={adminText("{p1} nach unten verschieben", { p1: String(candidate.name) })}
                          disabled={searching || index === page.sections.length - 1}
                          onClick={() => moveSection(index, 1)}
                        >
                          <ArrowDown size={15} />
                        </IconButton>
                      </div>
                    </li>
                  );
                }}
              </SectionOutline>
              <Button className="cms-add-section" data-help="add-section" onClick={() => setLibrary(true)}>
                <Plus size={17} />
                {adminText("Abschnitt hinzufügen")}
              </Button>
              <div className="cms-outline-bottom">
                <button
                  type="button"
                  onClick={() => {
                    setInspectorMode("page");
                    setInspectorOpen(true);
                    setMobileTab("properties");
                  }}
                >
                  <Settings2 size={15} />
                  {adminText("SEO & Seiteneinstellungen")}
                </button>
                {!templateKey && page.slug !== "" && (
                  <button type="button" className="cms-danger-text" onClick={() => setDeletePage(true)}>
                    <Trash2 size={14} />
                    {adminText("Seite löschen")}
                  </button>
                )}
              </div>
            </aside>
            <section className="cms-preview" aria-label={adminText("Live-Vorschau")}>
              {embedded && (
                <div className="cms-preview-bar">
                  <span className="cms-preview-address">
                    <span />
                    {previewSlug === "" ? adminText("Startseite") : previewSlug}
                  </span>
                  <div className="cms-device-switch" role="group" aria-label={adminText("Vorschaugröße")}>
                    <IconButton
                      label={adminText("Desktop-Vorschau")}
                      aria-pressed={device === "desktop"}
                      onClick={() => setDevice("desktop")}
                    >
                      <Monitor size={17} />
                    </IconButton>
                    <IconButton
                      label={adminText("Tablet-Vorschau")}
                      aria-pressed={device === "tablet"}
                      onClick={() => setDevice("tablet")}
                    >
                      <Tablet size={17} />
                    </IconButton>
                    <IconButton
                      label={adminText("Smartphone-Vorschau")}
                      aria-pressed={device === "mobile"}
                      onClick={() => setDevice("mobile")}
                    >
                      <Smartphone size={17} />
                    </IconButton>
                  </div>
                  {canOpenPreview && (
                    <a
                      href={`${publicPreviewPath}${previewQuery}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cms-preview-open"
                      title={adminText("Veröffentlichte Seite öffnen")}
                      aria-label={adminText("Veröffentlichte Seite in neuem Tab öffnen")}
                    >
                      <Globe size={16} />
                    </a>
                  )}
                </div>
              )}
              {preview && (preview.options.length > 0 || templateKey === "shop-search") && (
                <div className="cms-template-example">
                  {templateKey === "shop-search" ? (
                    <Field label={adminText("Suchbegriff für die Vorschau")}>
                      <Input
                        value={previewValue}
                        maxLength={150}
                        placeholder={adminText("z. B. Workshop")}
                        onChange={event => setPreviewValue(event.target.value)}
                      />
                    </Field>
                  ) : (
                    <Field label={preview.sample ? adminText("Vorschau mit Beispieldaten") : exampleLabel}>
                      <Select
                        value={
                          preview.options.some(option => option.id === previewValue)
                            ? previewValue
                            : preview.options[0].id
                        }
                        onChange={event => setPreviewValue(event.target.value)}
                      >
                        {preview.options.map(option => (
                          <option key={option.id} value={option.id}>
                            {option.title}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
              )}
              {privateCanvasTools && inspectorMode === "section" && section && (
                <PrivateCanvasTools
                  key={page.id + ":" + section.id + ":" + (activeCanvasSelection?.itemId || "")}
                  stage={stage}
                  section={section}
                  selection={activeCanvasSelection}
                  lockedContent={
                    Boolean(preview?.readOnlySectionIds.includes(section.id)) ||
                    (templateKey === "blog-post" && section.id === TEMPLATE_CONTENT_ID)
                  }
                  lockedFormat={templateKey === "blog-post" && section.id === TEMPLATE_CONTENT_ID}
                  lockedLinks={locked(section.id)}
                  onSection={() => {
                    selectFromCanvas({ sectionId: section.id });
                    requestAnimationFrame(() =>
                      stage.current?.parentElement
                        ?.querySelector<HTMLButtonElement>("[data-private-canvas-content]")
                        ?.focus({ preventScroll: true }),
                    );
                  }}
                  onSettings={openCanvasSettings}
                  onChange={updateSection}
                />
              )}
              <div className={`cms-preview-stage cms-preview-stage--${device}`} ref={stage}>
                <PreviewFrame device={device} controls={!embedded}>
                  <CanvasEditorTools
                    onOpenSettings={embedded ? undefined : onOpenSettings}
                    onCanvasSelect={privateCanvasTools ? selectFromCanvas : undefined}
                    page={page}
                    lockedSectionIds={
                      templateKey
                        ? page.sections.filter(candidate => locked(candidate.id)).map(candidate => candidate.id)
                        : undefined
                    }
                    onChange={updatePage}
                    selectedSectionId={inspectorMode === "section" ? sectionId : undefined}
                    onSectionSelect={id => selectSection(id)}
                    onItemSelect={(id, itemId) => {
                      if (privateCanvasTools) selectFromCanvas({ sectionId: id, itemId });
                      else {
                        selectSection(id);
                        setSelectedItemId(itemId);
                      }
                    }}
                  >
                    <SiteView
                      cartHref={commercePageRoutes(content).cart?.href}
                      people={faceRowPeople(preview?.page ?? page, content.pages)}
                      page={preview?.page ?? hydrateBlogSections(page, content, true)}
                      site={preview?.site ?? content.config}
                      translations={languageSwitchSlugs(page, content.pages)}
                      readOnlySectionIds={preview?.readOnlySectionIds}
                      media={media}
                      variant={previewVariant}
                      editable
                      selectedSectionId={inspectorMode === "section" ? sectionId : undefined}
                      onSectionSelect={id =>
                        selectSection(templateKey && id.startsWith("template-preview-") ? TEMPLATE_CONTENT_ID : id)
                      }
                      onSectionChange={updateFromPreview}
                      onEditMenu={menuEditor}
                    />
                  </CanvasEditorTools>
                </PreviewFrame>
              </div>
              <div className="cms-preview-hint" hidden={inspectorOpen && !templateKey}>
                <PencilHint />
                {templateKey
                  ? adminText(
                      "Eigene Abschnitte direkt bearbeiten. Beitragstexte und Produktdaten bearbeiten Sie im jeweiligen Bereich.",
                    )
                  : adminText("Tippen Sie auf einen Text oder ein Bild, um es zu ändern.")}
              </div>
            </section>
            <aside
              className="cms-inspector"
              aria-label={adminText("Inhalt und Gestaltung")}
              data-sheet
              data-detent={inspectorSheet.detent}
              onKeyDown={event => {
                if (event.key === "Escape" && !embedded && !(event.target as Element).closest("dialog, [popover]")) {
                  event.preventDefault();
                  closeInspector();
                }
              }}
            >
              {!embedded && (
                <div className="cms-sheet-header" {...inspectorSheet.handlers}>
                  <button
                    type="button"
                    className="cms-sheet-grabber"
                    aria-label={
                      inspectorSheet.detent === "large"
                        ? adminText("Bereich verkleinern")
                        : adminText("Bereich vergrößern")
                    }
                    onClick={() => inspectorSheet.setDetent(inspectorSheet.detent === "large" ? "medium" : "large")}
                  >
                    <span aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="cms-sheet-expand"
                    aria-label={adminText("Bereich vergrößern")}
                    onClick={() => inspectorSheet.setDetent("large")}
                    hidden={inspectorSheet.detent === "large"}
                  >
                    <Maximize2 size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="cms-sheet-done" onClick={closeInspector}>
                    <Check size={16} aria-hidden="true" />
                    {adminText("Fertig")}
                  </button>
                </div>
              )}
              {inspectorMode === "page" ? (
                <PageInspector
                  key={page.id}
                  page={page}
                  site={content}
                  siteUrl={siteUrl}
                  usedSlugs={content.pages
                    .filter(candidate => candidate.id !== page.id)
                    .map(candidate => candidate.slug)}
                  templateKey={templateKey}
                  onChange={updatePage}
                  media={media}
                  onUpload={onUpload}
                />
              ) : section ? (
                <SectionInspector
                  hiddenReason={sectionHiddenReason(section, content)}
                  onOpenPosts={onOpenPosts}
                  settingsRequest={
                    privateCanvasTools &&
                    settingsRequest?.pageId === page.id &&
                    settingsRequest.sectionId === section.id
                      ? settingsRequest
                      : undefined
                  }
                  key={page.id + ":" + section.id}
                  templateSlot={locked(section.id) ? templateKey : undefined}
                  products={content.config.modules?.commerce?.products}
                  clubEnabled={content.config.modules?.clubManagement?.enabled === true}
                  section={section}
                  usedAnchors={page.sections
                    .filter(candidate => candidate.id !== section.id)
                    .map(candidate => candidate.anchor || candidate.id)}
                  onChange={updateSection}
                  onDuplicate={duplicateSection}
                  onDelete={() => setDeleteSection(section)}
                  media={media}
                  onUpload={onUpload}
                  selectedItemId={selectedItemId}
                  onFocusText={focusCanvasText}
                />
              ) : (
                <EmptyState icon={Layers3} title={adminText("Abschnitt auswählen")}>
                  {adminText("Tippen Sie auf einen Abschnitt der Seite oder fügen Sie einen neuen hinzu.")}
                </EmptyState>
              )}
            </aside>
          </div>
          {embedded && (
            <div className="cms-embedded-dock" role="group" aria-label={adminText("Website bearbeiten")}>
              <span className="cms-embedded-dock-status" role="status">
                {dirty
                  ? adminText("Ungespeicherter Entwurf")
                  : unpublished
                    ? adminText("Gespeichert · noch nicht angewendet")
                    : adminText("Lokale Beispielwebsite aktuell")}
              </span>
              <button
                type="button"
                aria-pressed={!embeddedPreviewOnly}
                onClick={() => {
                  setEmbeddedPreviewOnly(false);
                  setMobileTab("properties");
                }}
              >
                <PanelLeft size={17} />
                <span>CMS</span>
              </button>
              <button
                type="button"
                aria-pressed={embeddedPreviewOnly}
                onClick={() => {
                  setEmbeddedPreviewOnly(true);
                  setMobileTab("preview");
                }}
              >
                <Eye size={17} />
                <span>{adminText("Vorschau")}</span>
              </button>
              <button
                type="button"
                disabled={!dirty || Boolean(busy)}
                onClick={() => void onSave()}
                aria-label={adminText("Entwurf lokal speichern")}
              >
                <Save size={17} />
                <span>{adminText("Speichern")}</span>
              </button>
              <button
                type="button"
                className="cms-embedded-apply"
                disabled={dirty || !unpublished || Boolean(busy)}
                onClick={() => void onPublish?.()}
                aria-label={adminText("Gespeicherten Entwurf in der Demo anwenden")}
              >
                <Globe size={17} />
                <span>{adminText("Anwenden")}</span>
              </button>
              <button
                type="button"
                ref={actionsButton}
                popoverTarget={actionsId}
                aria-label={adminText("Mehr Editor-Aktionen")}
                aria-haspopup="dialog"
              >
                <Ellipsis size={18} />
                <span>{adminText("Mehr")}</span>
              </button>
            </div>
          )}
          {embedded && (
            <div
              id={actionsId}
              popover="auto"
              className="cms-embedded-menu"
              role="dialog"
              aria-label={adminText("Editor-Aktionen")}
              onKeyDown={event => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  closeEmbeddedActions();
                }
              }}
              onClick={event => {
                if ((event.target as Element).closest("button,a")) closeEmbeddedActions();
              }}
            >
              <Button onClick={() => void onSave()} disabled={!dirty || Boolean(busy)}>
                <CheckCheck size={16} />
                {adminText("Entwurf speichern")}
              </Button>
              <Button
                variant="primary"
                onClick={() => void onPublish?.()}
                disabled={dirty || Boolean(busy) || !canPublishDraft}
              >
                <Globe size={16} />
                {adminText("In der Demo anwenden")}
              </Button>
              <div className="cms-embedded-menu-row">
                <Button onClick={undo} disabled={!canUndo}>
                  <Undo2 size={16} />
                  {adminText("Zurück")}
                </Button>
                <Button onClick={redo} disabled={!canRedo}>
                  <Redo2 size={16} />
                  {adminText("Wiederholen")}
                </Button>
              </div>
              <Button onClick={() => setRevisions(true)}>
                <History size={16} />
                {adminText("Versionen")}
              </Button>
              <Button onClick={() => setPageModal(true)}>
                <FilePlus2 size={16} />
                {adminText("Neue Seite")}
              </Button>
              <Button
                onClick={() => {
                  setEmbeddedPreviewOnly(false);
                  setInspectorMode("page");
                  setMobileTab("properties");
                }}
              >
                <Settings2 size={16} />
                {adminText("Seiteneinstellungen & SEO")}
              </Button>
              <div className="cms-embedded-menu-row" role="group" aria-label={adminText("Vorschaugröße")}>
                <Button onClick={() => setDevice("mobile")} aria-pressed={device === "mobile"}>
                  <Smartphone size={16} />
                  {adminText("Smartphone")}
                </Button>
                <Button onClick={() => setDevice("desktop")} aria-pressed={device === "desktop"}>
                  <Monitor size={16} />
                  Desktop
                </Button>
              </div>
              {sessionLocal && (
                <Button
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }),
                    );
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = "creator-demo-inhalte.json";
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  <Download size={16} />
                  {adminText("Inhalte herunterladen")}
                </Button>
              )}
              {extraActions}
            </div>
          )}
          {assistantMode && (
            <AssistantLoader
              mode={assistantMode}
              embedded={embedded}
              tone={content.config.modules?.creator?.enabled ? "du" : "sie"}
              openSignal={assistantOpenSignal}
              context={{
                brandName: content.config.name,
                pageTitle: page.title,
                heading: section?.content.heading,
                text: section?.content.text,
                addressing: content.config.modules?.creator?.enabled ? "du" : "sie",
                availableSections: assistantSectionCatalog(content),
                pageList: content.pages.map(({ title, slug }) => ({ title, slug })),
                draftToken: assistantDraft.current.token,
              }}
              target={section ? { id: page.id + ":" + section.id, text: section.content.text || "" } : undefined}
              onCreatePost={onSocialSuggestion}
              onNavigate={onAssistantNavigate}
              onCreatePage={(plan, captured) => {
                if (busy)
                  return { ok: false, error: "Bitte warten Sie, bis der aktuelle CMS-Vorgang abgeschlossen ist." };
                try {
                  const result = applyAssistantPagePlan(
                    content,
                    plan,
                    captured.draftToken,
                    assistantDraft.current.token,
                  );
                  onChange(result.content);
                  setPageId(result.page.id);
                  setSectionId(result.page.sections[0]?.id || "");
                  setInspectorMode("page");
                  setMobileTab("preview");
                  return { ok: true };
                } catch (error) {
                  return {
                    ok: false,
                    error:
                      error instanceof Error ? error.message : "Die Seite konnte nicht als Entwurf angelegt werden.",
                  };
                }
              }}
              onApplyText={(text, target) => {
                if (
                  !section ||
                  target.id !== page.id + ":" + section.id ||
                  target.text !== (section.content.text || "")
                )
                  return false;
                updateSection({ ...section, content: { ...section.content, text } });
                return true;
              }}
            />
          )}
          {menuSelection && centralMenu?.enabled && (
            <Modal
              title={adminText("Speisen & Getränke")}
              description={adminText("Änderungen an der Karte gelten für alle Platzierungen im Entwurf.")}
              wide
              onClose={() => setMenuSelection(undefined)}
              footer={
                <Button variant="primary" onClick={() => setMenuSelection(undefined)}>
                  {adminText("Zurück zur Vorschau")}
                </Button>
              }
            >
              <RestaurantMenuManager
                menu={centralMenu}
                initialSelection={menuSelection}
                onChange={menu =>
                  onChange({
                    ...content,
                    config: { ...content.config, modules: { ...content.config.modules, restaurantMenu: menu } },
                  })
                }
              />
            </Modal>
          )}
          {library && (
            <SectionLibraryDialog
              selectionName={section?.name}
              onClose={() => setLibrary(false)}
              onSelect={addSection}
            />
          )}
          {pageModal && (
            <NewPageDialog
              creator={content.config.modules?.creator?.enabled === true && !sessionLocal}
              existing={content.pages}
              onClose={() => setPageModal(false)}
              onCreate={next => {
                onChange({ ...content, pages: [...content.pages, next] });
                setPageId(next.id);
                setSectionId(next.sections[0]?.id || "");
                setPageModal(false);
                setInspectorMode("page");
              }}
            />
          )}
          {deleteSection && (
            <Modal
              title={adminText("Abschnitt entfernen?")}
              onClose={() => setDeleteSection(null)}
              footer={
                <>
                  <Button onClick={() => setDeleteSection(null)}>{adminText("Behalten")}</Button>
                  <Button variant="danger" onClick={removeSection}>
                    {adminText("Abschnitt entfernen")}
                  </Button>
                </>
              }
            >
              <p>
                „{deleteSection.name}
                {adminText(
                  "“ wird aus dieser Seite entfernt. Sie können diese Änderung mit „Rückgängig“ zurücknehmen.",
                )}
              </p>
            </Modal>
          )}
          {deletePage && (
            <Modal
              title={adminText("Seite aus dem Entwurf löschen?")}
              onClose={() => setDeletePage(false)}
              footer={
                <>
                  <Button onClick={() => setDeletePage(false)}>{adminText("Behalten")}</Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      onChange({ ...content, pages: content.pages.filter(candidate => candidate.id !== page.id) });
                      setDeletePage(false);
                    }}
                  >
                    {adminText("Seite löschen")}
                  </Button>
                </>
              }
            >
              <p>
                „{page.title}
                {adminText(
                  "“ wird beim nächsten Veröffentlichen entfernt. Prüfen Sie danach Navigation und Verlinkungen. Die Änderung lässt sich rückgängig machen.",
                )}
              </p>
            </Modal>
          )}
          {onRestore && revisions && (
            <Modal
              help="versions"
              title={adminText("Gespeicherte Versionen")}
              description={adminText(
                "Eine frühere Version als Entwurf wiederherstellen. Die öffentliche Website ändert sich erst nach dem Veröffentlichen.",
              )}
              onClose={() => setRevisions(false)}
              wide
            >
              <div className="cms-revision-current">
                <strong>{adminText("Zuletzt veröffentlicht")}</strong>
                <span>{formatDate(cmsState.publishedAt, true, language)}</span>
              </div>
              {!cmsState.revisions.length ? (
                <EmptyState icon={History} title={adminText("Noch keine älteren Versionen")}>
                  {adminText("Beim Speichern und Veröffentlichen werden Versionen angelegt.")}
                </EmptyState>
              ) : (
                <div className="cms-revision-list" data-help="versions-list">
                  {cmsState.revisions.map(revision => (
                    <div key={revision.id} data-revision={revision.id}>
                      <History size={19} />
                      <div>
                        <strong>
                          {revision.label ? adminText(revision.label) : adminText("Gespeicherte Version")}
                        </strong>
                        <span>{formatDate(revision.createdAt, true, language)}</span>
                      </div>
                      <Button disabled={Boolean(busy)} onClick={() => setRestoreId(revision.id)}>
                        {adminText("Wiederherstellen")}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {!sessionLocal &&
                (onExport ? (
                  <button type="button" className="cms-text-link" onClick={onExport}>
                    {adminText("Inhalte als Sicherung herunterladen")}
                  </button>
                ) : (
                  <a className="cms-text-link" href="/api/admin/export" download>
                    {adminText("Inhalte als Sicherung herunterladen")}
                  </a>
                ))}
            </Modal>
          )}
          {onRestore && restoreId && (
            <Modal
              title={adminText("Version wiederherstellen?")}
              onClose={() => {
                if (!busy) setRestoreId(null);
              }}
              footer={
                <>
                  <Button disabled={Boolean(busy)} onClick={() => setRestoreId(null)}>
                    {adminText("Abbrechen")}
                  </Button>
                  <Button
                    variant="primary"
                    busy={busy === "restore"}
                    onClick={() => {
                      void onRestore(restoreId)
                        .then(() => {
                          setRestoreId(null);
                          setRevisions(false);
                        })
                        .catch(() => undefined);
                    }}
                  >
                    {adminText("Als Entwurf wiederherstellen")}
                  </Button>
                </>
              }
            >
              <p>
                {adminText("Der aktuelle Entwurf wird ersetzt.")}
                {dirty
                  ? adminText(" Ihre ungespeicherten Änderungen gehen dabei verloren.")
                  : adminText(" Die aktuelle Fassung bleibt in den gespeicherten Versionen erhalten.")}
              </p>
            </Modal>
          )}
        </div>
      </CurrentLinkPageProvider>
    </CreatorLibraryContext.Provider>
  );
}

function PencilHint() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="m16 3 5 5-12 12H4v-5L16 3Z" />
      <path d="m13 6 5 5" />
    </svg>
  );
}
