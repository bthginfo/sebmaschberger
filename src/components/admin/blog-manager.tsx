"use client";
import { commercePageRoutes } from "@/lib/commerce/pages";

import { SectionLibraryDialog } from "./section-library-dialog";
import { CurrentLinkPageProvider } from "./link-picker";

import { useId, useState } from "react";
import { FilePenLine, Globe, Monitor, Newspaper, Smartphone } from "lucide-react";
import type { BlogConfig, BlogPost, MediaAsset, Section, SectionType, WebsiteContent } from "@/lib/types";
import { BLOG_SECTION_TYPES, blogPostPage, hydrateBlogSections } from "@/lib/blog";
import { defaultBlog } from "@/lib/site-config";
import { normalizeSlug } from "@/lib/slug";
import { createSection, sectionLibrary } from "@/lib/section-library";
import { SiteView } from "@/components/site/site-view";
// Editor versions of text, picture and link fields for the preview (registered on import, never part of the public page).
import "@/components/site/editing";
import type { DesignVariant } from "@/components/site/preview-switcher";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Button,
  Check,
  EmptyState,
  EyeOff,
  Field,
  IconButton,
  Input,
  Layers3,
  Modal,
  Notice,
  Plus,
  SearchField,
  Select,
  Settings2,
  Textarea,
  Toggle,
  Trash2,
  clone,
  errorMessage,
  formatDate,
  newId,
} from "./admin-ui";
import { ImageEditor } from "./media-manager";
import { ShareFields } from "./share-fields";
import { previewHost } from "@/lib/preview-host";
import { shareImage } from "@/lib/share";
import { SectionInspector, descriptionHint, titleHint } from "./section-inspector";
import { descriptionSnippet, searchTitle, titleSnippet } from "@/lib/search-readiness.mjs";
import { SectionPreview as SectionDiagram } from "./section-preview";
import { CanvasEditorTools, focusSectionText } from "./canvas-editor-tools";
import { PreviewFrame, usePreviewDevice } from "./preview-frame";
import { useAdminLanguage } from "@/components/admin/admin-language";

type BlogAction = "publish" | "unpublish" | "delete" | "settings";
export interface BlogManagerProps {
  content: WebsiteContent;
  onChange: (content: WebsiteContent) => void;
  media: MediaAsset[];
  onUpload: (file: File) => Promise<MediaAsset>;
  onSave: () => Promise<void>;
  onOpenTemplates?: () => void;
  onAction?: (action: BlogAction, id?: string) => Promise<void>;
  busy: boolean;
  dirty: boolean;
  /** Saved website address (Settings → Allgemein) for the search and share previews. */
  siteUrl?: string;
}

const layoutNames: Record<BlogConfig["layout"], string> = {
  cards: "Große Bildkarten",
  editorial: "Magazin mit Leitbeitrag",
  list: "Kompakte Beitragsliste",
};

export function BlogManager({
  content,
  onChange,
  media,
  onUpload,
  onSave,
  onAction,
  onOpenTemplates,
  busy,
  dirty,
  siteUrl,
}: BlogManagerProps) {
  const { language, t } = useAdminLanguage();
  const posts = content.posts || [];
  const blog = content.config.blog || defaultBlog;
  const [screen, setScreen] = useState<"list" | "settings" | "post">("list");
  const [postId, setPostId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [confirm, setConfirm] = useState<"delete" | "unpublish" | null>(null);
  const [variant, setVariant] = useState<DesignVariant>(1);
  const [device, setDevice] = usePreviewDevice();
  const [selectedItemId, setSelectedItemId] = useState<string | undefined>();
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"meta" | "content" | "seo">("meta");
  const [mobileTab, setMobileTab] = useState<"outline" | "preview" | "properties">("properties");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [removeBlock, setRemoveBlock] = useState(false);
  const [slugManual, setSlugManual] = useState(true);
  const authorListId = useId();
  const selected = posts.find(post => post.id === postId);
  const section = selected?.sections.find(value => value.id === selectedSectionId);
  const isBusy = busy || Boolean(pending);
  const filtered = [...posts]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(
      post =>
        (filter === "all" || post.status === filter) &&
        `${post.title} ${post.excerpt} ${post.author}`.toLocaleLowerCase("de").includes(search.toLocaleLowerCase("de")),
    );
  const authorNames = Array.from(
    new Set(
      [
        content.config.name,
        ...content.pages.flatMap(page =>
          page.sections
            .filter(section => ["team", "portrait-rail", "portrait-mosaic"].includes(section.type))
            .flatMap(section => (section.content.items || []).map(item => item.title)),
        ),
        ...posts.map(post => post.author),
      ].filter(Boolean),
    ),
  );
  function updatePost(next: BlogPost) {
    onChange({
      ...content,
      posts: posts.map(post => (post.id === next.id ? { ...next, updatedAt: new Date().toISOString() } : post)),
    });
  }
  function updateBlog(next: BlogConfig) {
    onChange({ ...content, config: { ...content.config, blog: next } });
  }
  function openPost(post: BlogPost) {
    setPostId(post.id);
    setScreen("post");
    setSelectedSectionId(post.sections[0]?.id || null);
    setInspectorTab("meta");
    setMobileTab("properties");
    setSlugManual(Boolean(post.slug));
    setError(null);
  }
  function addPost() {
    const paragraph = createSection("richtext");
    paragraph.name = "Textabsatz";
    paragraph.content = { heading: "", text: "" };
    const post: BlogPost = {
      id: newId(),
      slug: "",
      title: "",
      excerpt: "",
      author: content.config.name,
      date: new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Europe/Berlin",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
      updatedAt: new Date().toISOString(),
      status: "draft",
      sections: [paragraph],
      seo: { title: "", description: "" },
    };
    onChange({ ...content, posts: [...posts, post] });
    openPost(post);
  }
  async function save() {
    setPending("save");
    setError(null);
    try {
      await onSave();
    } catch (error) {
      setError(error);
    } finally {
      setPending(null);
    }
  }
  async function action(action: BlogAction, targetId = selected?.id) {
    if (!onAction || isBusy) return;
    if (action === "publish" && selected) {
      const slug = normalizeSlug(selected.slug);
      if (!selected.title.trim() || !slug) {
        setError("Bitte geben Sie einen Titel und eine Beitragsadresse an.");
        return;
      }
      if (posts.some(post => post.id !== selected.id && post.slug === slug)) {
        setError("Diese Beitragsadresse wird bereits verwendet. Bitte wählen Sie eine andere.");
        return;
      }
      if (!selected.date) {
        setError("Bitte geben Sie ein Beitragsdatum an.");
        return;
      }
    }
    setPending(action);
    setError(null);
    try {
      await onAction(action, targetId);
      setConfirm(null);
      if (action === "publish") setSlugManual(true);
      if (action === "delete") {
        setScreen("list");
        setPostId(null);
      }
    } catch (error) {
      setError(error);
    } finally {
      setPending(null);
    }
  }
  function updateSection(next: Section) {
    if (!selected) return;
    if (next.id === `blog-title-${selected.id}`) {
      let author = selected.author;
      let date = selected.date;
      const meta = (next.content.subheading || "").split(" · ");
      const last = meta.at(-1) || "";
      const dateMatch = last.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
      if (dateMatch) {
        date = `${dateMatch[3]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[1].padStart(2, "0")}`;
        author = meta.slice(0, -1).join(" · ");
      }
      updatePost({
        ...selected,
        title: next.content.heading,
        excerpt: next.content.text || "",
        cover: next.content.image,
        author,
        date,
      });
      return;
    }
    updatePost({ ...selected, sections: selected.sections.map(section => (section.id === next.id ? next : section)) });
  }
  function focusBodyText(itemId?: string) {
    if (!selectedSectionId) return;
    setMobileTab("preview");
    requestAnimationFrame(() => {
      focusSectionText(document.querySelector(".cms-blog-preview"), selectedSectionId, itemId);
    });
  }
  function moveSection(index: number, direction: number) {
    if (!selected) return;
    const sections = [...selected.sections];
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    [sections[index], sections[target]] = [sections[target], sections[index]];
    updatePost({ ...selected, sections });
  }
  function removeSection() {
    if (!selected || !section) return;
    const index = selected.sections.findIndex(item => item.id === section.id);
    const sections = selected.sections.filter(item => item.id !== section.id);
    updatePost({ ...selected, sections });
    setSelectedSectionId(sections[Math.max(0, index - 1)]?.id || null);
  }
  function duplicateSection() {
    if (!selected || !section) return;
    const copy = clone(section);
    copy.id = newId();
    delete copy.anchor;
    copy.name += " · Kopie";
    copy.content.items = copy.content.items?.map(item => ({ ...item, id: newId() }));
    const sections = [...selected.sections];
    sections.splice(sections.findIndex(item => item.id === section.id) + 1, 0, copy);
    updatePost({ ...selected, sections });
    setSelectedSectionId(copy.id);
  }
  function addSection(type: SectionType, position: "before" | "after" | "end") {
    if (!selected) return;
    const added = createSection(type);
    const sections = [...selected.sections];
    const index = sections.findIndex(item => item.id === selectedSectionId);
    sections.splice(
      position === "end" || index < 0 ? sections.length : index + (position === "after" ? 1 : 0),
      0,
      added,
    );
    updatePost({ ...selected, sections });
    setSelectedSectionId(added.id);
    setInspectorTab("content");
    setMobileTab("properties");
    setLibraryOpen(false);
  }
  const canvasPage = selected ? blogPostPage(selected, content) : null;
  const previewPage = canvasPage && hydrateBlogSections(canvasPage, content, true);
  const titleId = selected ? "blog-title-" + selected.id : "";
  const lockedIds =
    canvasPage?.sections
      .filter(candidate => !selected?.sections.some(block => block.id === candidate.id))
      .map(candidate => candidate.id) || [];
  const readOnlyIds = lockedIds.filter(id => id !== titleId);
  function updateFromPreview(next: Section) {
    if (readOnlyIds.includes(next.id)) return;
    const original = selected?.sections.find(candidate => candidate.id === next.id);
    updateSection(
      original && BLOG_SECTION_TYPES.has(next.type)
        ? { ...original, content: { ...original.content, heading: next.content.heading, text: next.content.text } }
        : next,
    );
  }
  const validPost = Boolean(selected?.title.trim() && normalizeSlug(selected.slug) && selected.date);

  if (screen === "settings")
    return (
      <div className="cms-page cms-blog-settings">
        <Button variant="quiet" onClick={() => setScreen("list")}>
          <ArrowLeft size={16} />
          {t("Zur Beitragsliste")}
        </Button>
        <div className="cms-page-heading">
          <div>
            <h1>{t("Blog-Einstellungen")}</h1>
            <p>{t("Der Blog bleibt ausgeblendet, bis Sie ihn hier ausdrücklich freigeben.")}</p>
          </div>
        </div>
        <div className="cms-blog-settings-form">
          <Toggle
            label={t("Blog auf der Website anzeigen")}
            checked={blog.enabled}
            onChange={enabled => updateBlog({ ...blog, enabled })}
            hint={t("Beiträge können auch bei ausgeblendetem Blog vorbereitet und gespeichert werden.")}
          />
          <Field
            label={
              content.templates?.["blog-index"]
                ? t("Titel der Beitragsübersicht für Suche und Browser")
                : t("Überschrift der Beitragsübersicht")
            }
          >
            <Input value={blog.title} onChange={event => updateBlog({ ...blog, title: event.target.value })} />
          </Field>
          <Field
            label={content.templates?.["blog-index"] ? t("Kurzbeschreibung für Suchmaschinen") : t("Einführungstext")}
          >
            <Textarea
              value={blog.description}
              rows={4}
              onChange={event => updateBlog({ ...blog, description: event.target.value })}
            />
          </Field>
          <Field
            label={t("Adresse der Beitragsübersicht")}
            hint={t("Die Beiträge sind unter /{0}/beitragsadresse erreichbar.", { 0: blog.slug || "blog" })}
          >
            <Input
              value={blog.slug}
              placeholder="blog"
              onChange={event => updateBlog({ ...blog, slug: event.target.value })}
              onBlur={() => updateBlog({ ...blog, slug: normalizeSlug(blog.slug) })}
            />
          </Field>
          <div className="cms-form-section">
            <h3>{t("Darstellung der Übersicht")}</h3>
            {content.templates?.["blog-index"] && onOpenTemplates ? (
              <Button onClick={onOpenTemplates}>{t("Übersicht im Seiteneditor gestalten")}</Button>
            ) : (
              <div className="cms-blog-layout-options" role="group" aria-label={t("Blog-Darstellung auswählen")}>
                {(["cards", "editorial", "list"] as const).map(layout => (
                  <button
                    type="button"
                    key={layout}
                    aria-pressed={blog.layout === layout}
                    onClick={() => updateBlog({ ...blog, layout })}
                  >
                    <BlogLayoutDiagram layout={layout} />
                    <span>{layoutNames[layout]}</span>
                    {blog.layout === layout && <Check size={16} />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="cms-form-section">
            <h3>Navigation</h3>
            <Toggle
              label={t("Blog in die Hauptnavigation aufnehmen")}
              checked={blog.showInNavigation}
              onChange={showInNavigation => updateBlog({ ...blog, showInNavigation })}
              hint={t("Der Menüpunkt ist nur bei freigegebenem Blog sichtbar.")}
            />
            <Field label={t("Bezeichnung im Menü")}>
              <Input value={blog.navLabel} onChange={event => updateBlog({ ...blog, navLabel: event.target.value })} />
            </Field>
          </div>
          <Notice>
            {t(
              "„Blog-Einstellungen übernehmen“ gibt nur diese Blog-Einstellungen frei. Änderungen an anderen Seiten bleiben als Entwurf erhalten.",
            )}
          </Notice>
          {error !== null && (
            <Notice tone="error">{typeof error === "string" ? t(error) : errorMessage(error, t)}</Notice>
          )}
          <div className="cms-row">
            <Button onClick={() => void save()} disabled={!dirty || isBusy} busy={pending === "save"}>
              {t("Entwurf speichern")}
            </Button>
            <Button
              variant="primary"
              onClick={() => void action("settings")}
              busy={pending === "settings"}
              disabled={
                isBusy ||
                !blog.title.trim() ||
                !normalizeSlug(blog.slug) ||
                (blog.showInNavigation && !blog.navLabel.trim())
              }
            >
              {t("Blog-Einstellungen übernehmen")}
            </Button>
          </div>
        </div>
      </div>
    );

  if (screen !== "post" || !selected || !canvasPage || !previewPage)
    return (
      <div className="cms-page cms-blog-manager">
        <div className="cms-page-heading">
          <div>
            <h1>{t("Beiträge")}</h1>
            <p>{t("Texte aus Ihrem Unternehmen vorbereiten und einzeln veröffentlichen.")}</p>
          </div>
          <div className="cms-row">
            {onOpenTemplates && <Button onClick={onOpenTemplates}>{t("Seitenvorlagen")}</Button>}
            {onAction && (
              <Button
                onClick={() => {
                  setScreen("settings");
                  setError(null);
                }}
              >
                <Settings2 size={16} />
                {t("Blog-Einstellungen")}
              </Button>
            )}
            <Button variant="primary" data-help="blog-create" onClick={addPost} disabled={isBusy}>
              <Plus size={17} />
              {t("Beitrag anlegen")}
            </Button>
          </div>
        </div>
        {onAction && (
          <div
            data-help="blog-status"
            className={`cms-blog-feature-status ${blog.enabled ? "cms-blog-feature-status--enabled" : ""}`}
          >
            <div>
              {blog.enabled ? <Globe size={20} strokeWidth={1.5} /> : <EyeOff size={20} strokeWidth={1.5} />}
              <span>
                <strong>{blog.enabled ? t("Blog im Entwurf aktiviert") : t("Blog im Entwurf ausgeblendet")}</strong>
                <small>
                  {blog.enabled
                    ? t("Öffentliche Freigabe und Navigation legen Sie unter Blog-Einstellungen fest.")
                    : t(
                        "Sie können Beiträge in Ruhe vorbereiten. Der Blog wird über die Blog-Einstellungen freigegeben.",
                      )}
                </small>
              </span>
            </div>
            <Button variant="quiet" data-help="blog-settings" onClick={() => setScreen("settings")}>
              {t("Einstellungen öffnen")}
            </Button>
          </div>
        )}
        {!posts.length ? (
          <EmptyState
            icon={Newspaper}
            headingLevel="h2"
            title={t("Ihr erster Beitrag beginnt hier.")}
            action={
              <Button variant="primary" onClick={addPost} disabled={isBusy}>
                <Plus size={16} />
                {t("Ersten Beitrag anlegen")}
              </Button>
            }
          >
            {t(
              "Legen Sie einen eigenen Beitrag an. Er wird zuerst als Entwurf gespeichert und erst nach Ihrer Freigabe veröffentlicht.",
            )}
          </EmptyState>
        ) : (
          <>
            <div className="cms-blog-list-toolbar">
              <SearchField value={search} onChange={setSearch} placeholder={t("Titel, Text oder Autor suchen …")} />
              <Select
                aria-label={t("Beiträge nach Status filtern")}
                value={filter}
                onChange={event => setFilter(event.target.value)}
              >
                <option value="all">{t("Alle Beiträge")}</option>
                <option value="draft">{t("Entwürfe")}</option>
                <option value="published">{t("Veröffentlicht")}</option>
              </Select>
              <span>
                {filtered.length} {filtered.length === 1 ? t("Beitrag") : t("Beiträge")}
              </span>
            </div>
            {!filtered.length ? (
              <EmptyState icon={FilePenLine} headingLevel="h2" title={t("Keine passenden Beiträge")}>
                {t("Versuchen Sie einen anderen Suchbegriff oder ändern Sie den Statusfilter.")}
              </EmptyState>
            ) : (
              <div className="cms-blog-post-table">
                {filtered.map(post => (
                  <button type="button" className="cms-blog-post-row" key={post.id} onClick={() => openPost(post)}>
                    <span className="cms-blog-post-thumb">
                      {post.cover ? (
                        <img
                          src={post.cover.src}
                          alt={post.cover.alt || t("Titelbild des Beitrags")}
                          style={{ objectPosition: post.cover.position }}
                        />
                      ) : (
                        <FilePenLine size={25} strokeWidth={1.2} />
                      )}
                    </span>
                    <span className="cms-blog-post-text">
                      <strong>{post.title || t("Beitrag ohne Titel")}</strong>
                      <small>
                        {post.author} ·{" "}
                        {post.date ? formatDate(`${post.date}T12:00:00`, false, language) : t("Datum fehlt")}
                      </small>
                      {post.excerpt && <span>{post.excerpt}</span>}
                    </span>
                    <span className={`cms-status cms-status--${post.status === "published" ? "done" : "in-progress"}`}>
                      {post.status === "published" ? t("Veröffentlicht") : t("Entwurf")}
                    </span>
                    <span className="cms-blog-post-edit">
                      {t("Bearbeiten")}
                      <ArrowLeft size={15} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {error !== null && (
          <Notice tone="error">{typeof error === "string" ? t(error) : errorMessage(error, t)}</Notice>
        )}
        {dirty && (
          <div className="cms-blog-list-save">
            <span>{t("Es gibt ungespeicherte Änderungen im Entwurf.")}</span>
            <Button onClick={() => void save()} busy={pending === "save"} disabled={isBusy}>
              {t("Entwurf speichern")}
            </Button>
          </div>
        )}
      </div>
    );

  return (
    <CurrentLinkPageProvider pageId={previewPage.id}>
      <div className="cms-blog-workbench">
        <div className="cms-blog-editor-heading">
          <div>
            <Button variant="quiet" data-help="post-back" onClick={() => setScreen("list")}>
              <ArrowLeft size={16} />
              {t("Alle Beiträge")}
            </Button>
            <span className={`cms-status cms-status--${selected.status === "published" ? "done" : "in-progress"}`}>
              {selected.status === "published" ? t("Veröffentlicht") : t("Entwurf")}
            </span>
          </div>
          <div data-help="post-actions">
            {onAction && (
              <IconButton label={t("Beitrag löschen")} onClick={() => setConfirm("delete")} disabled={isBusy}>
                <Trash2 size={17} />
              </IconButton>
            )}
            {onAction && selected.status === "published" && (
              <Button onClick={() => setConfirm("unpublish")} disabled={isBusy}>
                {t("Zurückziehen")}
              </Button>
            )}
            <Button onClick={() => void save()} busy={pending === "save"} disabled={!dirty || isBusy}>
              {t("Entwurf speichern")}
            </Button>
            {onAction && (
              <Button
                variant="primary"
                onClick={() => void action("publish")}
                busy={pending === "publish"}
                disabled={!validPost || isBusy}
              >
                <Globe size={15} />
                {selected.status === "published" ? t("Änderungen veröffentlichen") : t("Beitrag veröffentlichen")}
              </Button>
            )}
          </div>
        </div>
        <div className="cms-blog-publish-hint">
          <span>
            {dirty ? t("Es gibt ungespeicherte Änderungen. ") : t("Entwurf gespeichert. ")}
            {onAction ? t("„Veröffentlichen“ gibt nur diesen Beitrag frei.") : t("Der Inhaber gibt den Beitrag frei.")}
          </span>
          {!blog.enabled && <span>{t("Der Blog ist im aktuellen Entwurf ausgeblendet.")}</span>}
        </div>
        {error !== null && (
          <Notice tone="error">{typeof error === "string" ? t(error) : errorMessage(error, t)}</Notice>
        )}
        <div className="cms-blog-editor-mobile-tabs" role="group" aria-label={t("Beitrag bearbeiten")}>
          {(
            [
              { value: "outline", label: "Aufbau" },
              { value: "preview", label: "Vorschau" },
              { value: "properties", label: "Bearbeiten" },
            ] as const
          ).map(tab => (
            <button
              type="button"
              key={tab.value}
              aria-pressed={mobileTab === tab.value}
              onClick={() => setMobileTab(tab.value)}
            >
              {t(tab.label)}
            </button>
          ))}
        </div>
        <div className={`cms-blog-editor-panes cms-blog-editor-panes--${mobileTab}`}>
          <aside className="cms-blog-outline">
            <div className="cms-pane-heading">
              <div>
                <Layers3 size={17} />
                <h2>{t("Beitragsaufbau")}</h2>
              </div>
            </div>
            <button
              type="button"
              className={`cms-blog-title-select ${inspectorTab === "meta" ? "is-active" : ""}`}
              onClick={() => {
                setInspectorTab("meta");
                setMobileTab("properties");
              }}
            >
              <FilePenLine size={17} />
              <span>{t("Titel, Bild & Angaben")}</span>
            </button>
            <ol className="cms-section-list">
              {selected.sections.map((item, index) => (
                <li
                  className={
                    item.id === selectedSectionId && inspectorTab === "content" ? "cms-section-row--active" : ""
                  }
                  key={item.id}
                >
                  <button
                    type="button"
                    className="cms-section-select"
                    onClick={() => {
                      setSelectedSectionId(item.id);
                      setInspectorTab("content");
                      setMobileTab("properties");
                    }}
                  >
                    <SectionDiagram type={item.type} mini />
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {sectionLibrary.find(definition => definition.type === item.type)?.name || item.type}
                      </small>
                    </span>
                  </button>
                  <div className="cms-section-row-actions">
                    <IconButton
                      label={item.visible ? t("Beitragsabschnitt ausblenden") : t("Beitragsabschnitt einblenden")}
                      onClick={() => updateSection({ ...item, visible: !item.visible })}
                    >
                      {item.visible ? <Check size={13} /> : <EyeOff size={13} />}
                    </IconButton>
                    <IconButton
                      label={t("Beitragsabschnitt nach oben verschieben")}
                      disabled={index === 0}
                      onClick={() => moveSection(index, -1)}
                    >
                      <ArrowUp size={13} />
                    </IconButton>
                    <IconButton
                      label={t("Beitragsabschnitt nach unten verschieben")}
                      disabled={index === selected.sections.length - 1}
                      onClick={() => moveSection(index, 1)}
                    >
                      <ArrowDown size={13} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ol>
            <Button className="cms-add-section" onClick={() => setLibraryOpen(true)}>
              <Plus size={16} />
              {t("Inhalt hinzufügen")}
            </Button>
            <button
              type="button"
              className="cms-blog-seo-select"
              onClick={() => {
                setInspectorTab("seo");
                setMobileTab("properties");
              }}
            >
              <Settings2 size={15} />
              {t("Suchmaschinen & Vorschau")}
            </button>
          </aside>
          <section className="cms-blog-preview" data-help="post-preview" aria-label={t("Live-Vorschau des Beitrags")}>
            <div className="cms-blog-preview-toolbar">
              <Select
                aria-label={t("Gestaltung der Beitragsvorschau")}
                value={variant}
                onChange={event => setVariant(Number(event.target.value) as DesignVariant)}
              >
                <option value="1">{t("1 · Klarer Blick")}</option>
                <option value="2">{t("2 · Neue Perspektive")}</option>
                <option value="3">{t("3 · Klare Haltung")}</option>
                <option value="4">{t("4 · Schwarz")}</option>
                <option value="5">5 · Navy</option>
              </Select>
              <div className="cms-device-switch" role="group" aria-label={t("Vorschaugröße")}>
                <IconButton
                  label={t("Desktop-Vorschau")}
                  data-device="desktop"
                  aria-pressed={device === "desktop"}
                  onClick={() => setDevice("desktop")}
                >
                  <Monitor size={16} />
                </IconButton>
                <IconButton
                  label={t("Tablet-Vorschau")}
                  data-device="tablet"
                  aria-pressed={device === "tablet"}
                  onClick={() => setDevice("tablet")}
                >
                  <Monitor size={15} style={{ width: 13 }} />
                </IconButton>
                <IconButton
                  label={t("Smartphone-Vorschau")}
                  data-device="mobile"
                  aria-pressed={device === "mobile"}
                  onClick={() => setDevice("mobile")}
                >
                  <Smartphone size={16} />
                </IconButton>
              </div>
            </div>
            <div className="cms-blog-preview-scroll">
              <PreviewFrame device={device}>
                <CanvasEditorTools
                  page={canvasPage}
                  onChange={next =>
                    updatePost({
                      ...selected,
                      sections: next.sections.filter(section => !lockedIds.includes(section.id)),
                    })
                  }
                  lockedSectionIds={lockedIds}
                  selectedSectionId={
                    inspectorTab === "meta" ? `blog-title-${selected.id}` : selectedSectionId || undefined
                  }
                  onSectionSelect={id => {
                    if (readOnlyIds.includes(id)) return;
                    if (id === `blog-title-${selected.id}`) setInspectorTab("meta");
                    else {
                      setSelectedSectionId(id);
                      setInspectorTab("content");
                    }
                  }}
                  onItemSelect={(id, itemId) => {
                    setSelectedSectionId(id);
                    setSelectedItemId(itemId);
                    setInspectorTab("content");
                  }}
                >
                  <SiteView
                    cartHref={commercePageRoutes(content).cart?.href}
                    key={selected.id}
                    page={previewPage}
                    site={content.config}
                    readOnlySectionIds={readOnlyIds}
                    editable
                    variant={variant}
                    media={media}
                    selectedSectionId={
                      inspectorTab === "meta" ? `blog-title-${selected.id}` : selectedSectionId || undefined
                    }
                    onSectionSelect={id => {
                      if (readOnlyIds.includes(id)) return;
                      if (id === `blog-title-${selected.id}`) setInspectorTab("meta");
                      else {
                        setSelectedSectionId(id);
                        setInspectorTab("content");
                      }
                    }}
                    onSectionChange={updateFromPreview}
                  />
                </CanvasEditorTools>
              </PreviewFrame>
            </div>
          </section>
          <aside className="cms-blog-inspector" data-help="post-details">
            <div className="cms-tabs" role="group" aria-label={t("Beitragsfelder")}>
              <button type="button" aria-pressed={inspectorTab === "meta"} onClick={() => setInspectorTab("meta")}>
                {t("Angaben")}
              </button>
              <button
                type="button"
                aria-pressed={inspectorTab === "content"}
                onClick={() => setInspectorTab("content")}
              >
                {t("Inhalt")}
              </button>
              <button type="button" aria-pressed={inspectorTab === "seo"} onClick={() => setInspectorTab("seo")}>
                SEO
              </button>
            </div>
            {inspectorTab === "content" && section ? (
              <SectionInspector
                key={section.id}
                products={content.config.modules?.commerce?.products}
                section={section}
                onChange={updateSection}
                onDuplicate={duplicateSection}
                onDelete={() => setRemoveBlock(true)}
                media={media}
                onUpload={onUpload}
                selectedItemId={selectedItemId}
                onFocusText={focusBodyText}
              />
            ) : inspectorTab === "content" ? (
              <EmptyState icon={Layers3} title={t("Inhalt auswählen")}>
                {t("Wählen Sie einen Abschnitt oder ergänzen Sie einen neuen aus der Bibliothek.")}
              </EmptyState>
            ) : (
              <div className="cms-blog-inspector-fields">
                {inspectorTab === "meta" ? (
                  <>
                    <h2>{t("Beitragsangaben")}</h2>
                    <Field label={t("Beitragstitel")}>
                      <Textarea
                        autoFocus={!selected.title}
                        rows={3}
                        value={selected.title}
                        placeholder={t("Titel Ihres Beitrags")}
                        onChange={event =>
                          updatePost({
                            ...selected,
                            title: event.target.value,
                            ...(!slugManual ? { slug: normalizeSlug(event.target.value) } : {}),
                          })
                        }
                      />
                    </Field>
                    <Field label={t("Beitragsadresse")} hint={`/${blog.slug}/${selected.slug || "beitragsadresse"}`}>
                      <Input
                        value={selected.slug}
                        placeholder={t("beitragsadresse")}
                        onChange={event => {
                          setSlugManual(true);
                          updatePost({ ...selected, slug: event.target.value });
                        }}
                        onBlur={() => updatePost({ ...selected, slug: normalizeSlug(selected.slug) })}
                      />
                    </Field>
                    <Field
                      label={t("Kurzbeschreibung")}
                      hint={t("Dieser Text erscheint in der Beitragsübersicht und unter dem Titel.")}
                    >
                      <Textarea
                        rows={5}
                        value={selected.excerpt}
                        onChange={event => updatePost({ ...selected, excerpt: event.target.value })}
                      />
                    </Field>
                    <Field label={t("Autorin oder Autor")}>
                      <Input
                        list={authorListId}
                        value={selected.author}
                        onChange={event => updatePost({ ...selected, author: event.target.value })}
                      />
                      <datalist id={authorListId}>
                        {authorNames.map(name => (
                          <option value={name} key={name} />
                        ))}
                      </datalist>
                    </Field>
                    <Field
                      label={t("Beitragsdatum")}
                      hint={t("Angezeigtes Datum. Öffentlich wird der Beitrag erst über Veröffentlichen.")}
                    >
                      <Input
                        type="date"
                        value={selected.date}
                        onChange={event => updatePost({ ...selected, date: event.target.value })}
                      />
                    </Field>
                    <ImageEditor
                      label={t("Titelbild")}
                      value={selected.cover}
                      onChange={cover => updatePost({ ...selected, cover })}
                      media={media}
                      onUpload={onUpload}
                    />
                    <p className="cms-hint">
                      {t("Zuletzt bearbeitet:") + " "}
                      {formatDate(selected.updatedAt, true, language)}
                    </p>
                  </>
                ) : (
                  <>
                    <h2>{t("Suche & Teilen")}</h2>
                    <Field
                      label={t("SEO-Titel")}
                      hint={titleHint(
                        searchTitle(selected.seo.title, selected.title, content.config.name),
                        selected.seo.title,
                        t,
                      )}
                    >
                      <Input
                        value={selected.seo.title}
                        onChange={event =>
                          updatePost({ ...selected, seo: { ...selected.seo, title: event.target.value } })
                        }
                      />
                    </Field>
                    <Field
                      label={t("SEO-Beschreibung")}
                      hint={
                        selected.seo.description.trim() || !selected.excerpt.trim()
                          ? descriptionHint(selected.seo.description, t)
                          : `${t("Leer: Die Kurzbeschreibung des Beitrags wird verwendet.")} ${descriptionHint(selected.excerpt, t)}`
                      }
                    >
                      <Textarea
                        rows={5}
                        value={selected.seo.description}
                        onChange={event =>
                          updatePost({ ...selected, seo: { ...selected.seo, description: event.target.value } })
                        }
                      />
                    </Field>
                    <Toggle
                      label={t("Von Suchmaschinen ausschließen")}
                      checked={Boolean(selected.seo.noindex)}
                      onChange={noindex => updatePost({ ...selected, seo: { ...selected.seo, noindex } })}
                    />
                    <div className="cms-seo-preview">
                      <span>{`${previewHost(siteUrl)}/${blog.slug}/${selected.slug}`}</span>
                      <strong>
                        {selected.seo.title || selected.title
                          ? titleSnippet(searchTitle(selected.seo.title, selected.title, content.config.name))
                          : t("Beitragstitel")}
                      </strong>
                      <p>
                        {selected.seo.description || selected.excerpt
                          ? descriptionSnippet(selected.seo.description || selected.excerpt)
                          : t("Ihre Beschreibung erscheint hier.")}
                      </p>
                    </div>
                    {canvasPage && (
                      <ShareFields
                        key={selected.id}
                        share={selected.seo.share}
                        onShareChange={share => updatePost({ ...selected, seo: { ...selected.seo, share } })}
                        searchTitle={canvasPage.seo.title}
                        searchDescription={canvasPage.seo.description}
                        address={previewHost(siteUrl)}
                        image={shareImage(canvasPage, content)}
                        ownImage={selected.seo.image}
                        fallbackLabel={selected.cover ? t("Titelbild des Beitrags") : t("Standard-Vorschaubild")}
                        onImageChange={image => updatePost({ ...selected, seo: { ...selected.seo, image } })}
                        media={media}
                        onUpload={onUpload}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </aside>
        </div>
        <>
          {removeBlock && (
            <Modal
              title={t("Inhalt entfernen?")}
              onClose={() => setRemoveBlock(false)}
              footer={
                <>
                  <Button onClick={() => setRemoveBlock(false)}>{t("Behalten")}</Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      removeSection();
                      setRemoveBlock(false);
                    }}
                  >
                    {t("Inhalt entfernen")}
                  </Button>
                </>
              }
            >
              <p>
                „{section?.name || t("Dieser Abschnitt")}
                {t("“ wird aus dem Beitrag entfernt. Die Änderung bleibt bis zur Veröffentlichung im Entwurf.")}
              </p>
            </Modal>
          )}
        </>
        {libraryOpen && (
          <SectionLibraryDialog
            blog
            title={t("Inhalt zum Beitrag hinzufügen")}
            selectionName={section?.name}
            onClose={() => setLibraryOpen(false)}
            onSelect={addSection}
          />
        )}
        {confirm && (
          <Modal
            title={confirm === "delete" ? t("Beitrag löschen?") : t("Beitrag zurückziehen?")}
            onClose={() => {
              if (!isBusy) setConfirm(null);
            }}
            footer={
              <>
                <Button disabled={isBusy} onClick={() => setConfirm(null)}>
                  {t("Abbrechen")}
                </Button>
                <Button
                  variant="danger"
                  busy={pending === confirm}
                  disabled={isBusy}
                  onClick={() => void action(confirm)}
                >
                  {confirm === "delete" ? t("Beitrag löschen") : t("Veröffentlichung zurückziehen")}
                </Button>
              </>
            }
          >
            <p>
              {confirm === "delete"
                ? t("„{0}“ wird aus dem Entwurf und von der öffentlichen Website entfernt.", {
                    0: selected.title || "Beitrag ohne Titel",
                  })
                : t(
                    "„{0}“ wird von der öffentlichen Website genommen und bleibt als Entwurf zur weiteren Bearbeitung erhalten.",
                    { 0: selected.title },
                  )}
            </p>
            {error !== null && (
              <Notice tone="error">{typeof error === "string" ? t(error) : errorMessage(error, t)}</Notice>
            )}
          </Modal>
        )}
      </div>
    </CurrentLinkPageProvider>
  );
}

function BlogLayoutDiagram({ layout }: { layout: BlogConfig["layout"] }) {
  return (
    <span aria-hidden="true" className={`cms-blog-layout-diagram cms-blog-layout-diagram--${layout}`}>
      <i />
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
