"use client";

import styles from "./page-overview.module.css";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  CircleAlert,
  CircleCheck,
  EyeOff,
  FilePlus2,
  Globe,
  Languages,
  Navigation,
  SearchX,
  Settings2,
} from "lucide-react";
import { useAdminLanguage } from "./admin-language";
import { Button, ExternalLink, Layers3, Modal, MoreHorizontal, SearchField, Trash2, formatDate } from "./admin-ui";
import { NewPageDialog } from "./new-page-dialog";
import { SectionPreview } from "./section-preview";
import {
  groupPageOverview,
  isMultilingual,
  matchesPageFilter,
  pageMatchesQuery,
  pageOverviewEntries,
  searchTerms,
  type PageOverviewEntry,
  type PageOverviewFilter,
  type PageOverviewGroup,
} from "@/lib/page-overview";
import type { AdminTranslator } from "@/lib/admin-i18n/locale";
import type { CmsState, PageContent, WebsiteContent } from "@/lib/types";

export type PageOverviewState = { query: string; filter: PageOverviewFilter };
type OpenPage = (pageId: string, panel?: "page") => void;

/** Address of the editor for one page. The overview links there so a page can also open in a new tab. */
export function pageEditorHref(pageId: string) {
  return "/admin?view=editor&page=" + encodeURIComponent(pageId);
}

/** The entry to "Seiten bearbeiten": the homepage first, then every page as a compact card. */
export function PageOverview({
  content,
  cmsState,
  dirty,
  busy,
  state,
  onStateChange,
  returnFocus,
  onOpen,
  onCreate,
  onDelete,
  onSave,
  onPublish,
  pending,
}: {
  content: WebsiteContent;
  cmsState: CmsState;
  dirty: boolean;
  busy: string | null;
  state: PageOverviewState;
  onStateChange: (state: PageOverviewState) => void;
  returnFocus?: { pageId: string; id: string };
  onOpen: OpenPage;
  onCreate: (page: PageContent) => void;
  onDelete: (page: PageContent) => void;
  onSave: () => void;
  onPublish?: () => void;
  pending: boolean;
}) {
  const { t, language } = useAdminLanguage();
  const headingId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [create, setCreate] = useState<{ parent?: PageContent } | null>(null);
  const [removal, setRemoval] = useState<PageContent | null>(null);
  const entries = useMemo(
    () => pageOverviewEntries({ content, saved: cmsState.draft, published: cmsState.published }),
    [content, cmsState.draft, cmsState.published],
  );
  const terms = searchTerms(state.query);
  const visible = entries.filter(entry => matchesPageFilter(entry, state.filter) && pageMatchesQuery(entry, terms));
  const { home, groups } = groupPageOverview(visible);
  const counts = {
    all: entries.length,
    changes: entries.filter(entry => matchesPageFilter(entry, "changes")).length,
    hidden: entries.filter(entry => matchesPageFilter(entry, "hidden")).length,
  };
  const multilingual = isMultilingual(content.pages);
  // Bilingual sites: the homepage in the language of the CMS comes first, the other version is one click away.
  const primaryHome = home.find(entry => entry.language === language) ?? home[0];
  const otherHome = home.find(entry => entry !== primaryHome);
  const searching = Boolean(terms.length) || state.filter !== "all";

  // Back from the editor: focus the card of the page that was open, so keyboard and screen reader users keep their place.
  const handledFocus = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!returnFocus || handledFocus.current === returnFocus.id) return;
    handledFocus.current = returnFocus.id;
    const id = CSS.escape(returnFocus.pageId);
    const target =
      root.current?.querySelector<HTMLElement>(
        `[data-page-id="${id}"][data-page-link], [data-page-id="${id}"] [data-page-link]`,
      ) ?? root.current?.querySelector<HTMLElement>("h1");
    if (!target) return;
    target.focus({ preventScroll: true });
    target.closest("article")?.scrollIntoView({ block: "center" });
  }, [returnFocus]);

  const filters: { id: PageOverviewFilter; label: string }[] = [
    { id: "all", label: t("Alle") },
    { id: "changes", label: t("Mit Änderungen") },
    { id: "hidden", label: t("Ausgeblendet") },
  ];
  const groupTitle = (group: PageOverviewGroup) =>
    group.parent
      ? group.parent.page.title
      : group.segment
        ? "/" + (group.language === "en" ? "en/" : "") + group.segment
        : multilingual
          ? group.language === "en"
            ? t("Englische Seiten")
            : t("Deutsche Seiten")
          : t("Weitere Seiten");
  const areaNote = (group: PageOverviewGroup, size: number) =>
    (size === 1 ? t("Bereich · 1 Seite") : t("Bereich · {p1} Seiten", { p1: size })) +
    (multilingual ? " · " + group.language.toUpperCase() : "");
  const cardProps = {
    t,
    onOpen,
    onSubpage: (page: PageContent) => setCreate({ parent: page }),
    onRemove: setRemoval,
    multilingual,
  };
  return (
    <div ref={root} className={"cms-page cms-page-overview " + styles.overview}>
      <header className={styles.heading}>
        <h1 id={headingId} tabIndex={-1}>
          {t("Alle Seiten")}
        </h1>
        <Button onClick={() => setCreate({})}>
          <FilePlus2 size={16} aria-hidden="true" />
          {t("Neue Seite")}
        </Button>
        <p data-help="page-overview-stamp">
          {t("Wählen Sie eine Seite, um sie zu bearbeiten.")}{" "}
          <span className={styles.stamp}>
            {entries.length === 1 ? t("1 Seite") : t("{p1} Seiten", { p1: entries.length })} ·{" "}
            {t("Entwurf gespeichert {p1}", { p1: formatDate(cmsState.updatedAt, true, language) })} ·{" "}
            {cmsState.publishedAt
              ? t("Zuletzt veröffentlicht {p1}", { p1: formatDate(cmsState.publishedAt, true, language) })
              : t("Noch nicht veröffentlicht")}
          </span>
        </p>
      </header>
      {(dirty || (pending && onPublish)) && (
        <div className={styles.draftBar} role="status" data-help="page-draft-bar">
          <span>
            {dirty
              ? t("Ungespeicherte Änderungen in diesem Browser.")
              : t("Gespeicherte Änderungen warten auf Veröffentlichung.")}
          </span>
          {dirty ? (
            <Button variant="primary" busy={busy === "save"} disabled={Boolean(busy)} onClick={onSave}>
              {t("Speichern")}
            </Button>
          ) : (
            onPublish && (
              <Button variant="primary" disabled={Boolean(busy)} onClick={onPublish}>
                {t("Prüfen und veröffentlichen")}
              </Button>
            )
          )}
        </div>
      )}
      <div className={styles.tools} data-help="page-overview-tools">
        <SearchField
          value={state.query}
          onChange={query => onStateChange({ ...state, query })}
          label={t("Seiten nach Titel oder Adresse durchsuchen")}
          placeholder={t("Titel oder Adresse …")}
        />
        <div className={styles.filters} role="group" aria-label={t("Seiten filtern")} data-help="page-filters">
          {filters.map(filter => (
            <button
              key={filter.id}
              type="button"
              data-filter={filter.id}
              aria-pressed={state.filter === filter.id}
              onClick={() => onStateChange({ ...state, filter: filter.id })}
            >
              <span>{filter.label}</span>
              <span className={styles.count}>{counts[filter.id]}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="cms-visually-hidden" role="status">
        {searching
          ? visible.length === 1
            ? t("1 Seite gefunden")
            : t("{p1} Seiten gefunden", { p1: visible.length })
          : ""}
      </p>
      {primaryHome && <HomeCard entry={primaryHome} other={otherHome} {...cardProps} />}
      {groups.map(group => {
        const id = "page-group-" + group.id.replace(/[^a-z0-9-]/gi, "-");
        const list = group.parent ? [group.parent, ...group.entries] : group.entries;
        return (
          <section key={group.id} className={styles.group} aria-labelledby={id}>
            <h2 id={id}>
              {groupTitle(group)}
              {(group.parent || group.segment) && <small>{areaNote(group, list.length)}</small>}
            </h2>
            <ul className={styles.grid} role="list">
              {list.map(entry => (
                <li key={entry.page.id}>
                  <PageCard entry={entry} area={entry === group.parent} {...cardProps} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!visible.length && (
        <div className={styles.empty}>
          <p>
            <strong>{t("Keine passende Seite.")}</strong>{" "}
            {state.filter === "changes"
              ? t("Alle Seiten entsprechen dem veröffentlichten Stand.")
              : state.filter === "hidden"
                ? t("Alle Seiten sind auf der Website sichtbar.")
                : t("Prüfen Sie die Schreibweise oder suchen Sie nach der Adresse.")}
          </p>
          <Button onClick={() => onStateChange({ query: "", filter: "all" })}>{t("Alle Seiten zeigen")}</Button>
        </div>
      )}
      {create && (
        <NewPageDialog
          creator={content.config.modules?.creator?.enabled === true}
          existing={content.pages}
          parentSlug={create.parent?.slug}
          onClose={() => setCreate(null)}
          onCreate={page => {
            setCreate(null);
            onCreate(page);
          }}
        />
      )}
      {removal && (
        <Modal
          title={t("Seite aus dem Entwurf löschen?")}
          onClose={() => setRemoval(null)}
          footer={
            <>
              <Button onClick={() => setRemoval(null)}>{t("Behalten")}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  onDelete(removal);
                  setRemoval(null);
                  requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("h1")?.focus());
                }}
              >
                {t("Seite löschen")}
              </Button>
            </>
          }
        >
          <p>
            „{removal.title}
            {t(
              "“ wird beim nächsten Veröffentlichen entfernt. Prüfen Sie danach Navigation und Verlinkungen. Die Änderung lässt sich rückgängig machen.",
            )}
          </p>
        </Modal>
      )}
    </div>
  );
}

type CardProps = {
  entry: PageOverviewEntry;
  t: AdminTranslator;
  onOpen: OpenPage;
  onSubpage: (page: PageContent) => void;
  onRemove: (page: PageContent) => void;
  multilingual: boolean;
};

/** Plain left click opens the editor in place; modified clicks keep the browser's own behaviour (new tab, window). */
function openInPlace(event: ReactMouseEvent<HTMLAnchorElement>, open: () => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  event.preventDefault();
  open();
}

function HomeCard({ entry, other, ...props }: CardProps & { other?: PageOverviewEntry }) {
  const { t, onOpen, multilingual } = props;
  const titleId = useId(),
    factsId = useId();
  const otherLabel =
    other?.language === "en" ? t("Englische Startseite bearbeiten") : t("Deutsche Startseite bearbeiten");
  return (
    <section className={styles.homeSection} aria-label={t("Startseite")}>
      <article className={styles.home} data-page-id={entry.page.id} data-page-overview-home aria-labelledby={titleId}>
        <PageSketch page={entry.page} limit={6} />
        <div className={styles.homeBody}>
          {/* The role label repeats nothing: it is left out when the page is simply called "Startseite" or "Home". */}
          {(multilingual ||
            !["startseite", "home", t("Startseite").toLocaleLowerCase()].includes(
              entry.page.title.trim().toLocaleLowerCase(),
            )) && (
            <p className={styles.eyebrow}>
              {t("Startseite")}
              {multilingual ? " · " + (entry.language === "en" ? "English" : "Deutsch") : ""}
            </p>
          )}
          <h2 id={titleId} className={styles.homeTitle}>
            {entry.page.title}
          </h2>
          <p className={styles.path}>{entry.path}</p>
          <PageFacts entry={entry} id={factsId} t={t} multilingual={multilingual} home />
          <div className={styles.homeActions}>
            <a
              href={pageEditorHref(entry.page.id)}
              data-page-link
              aria-describedby={factsId}
              className={"cms-button cms-button--primary " + styles.homePrimary}
              onClick={event => openInPlace(event, () => onOpen(entry.page.id))}
            >
              {t("Startseite bearbeiten")}
            </a>
            {other && (
              <a
                href={pageEditorHref(other.page.id)}
                data-page-id={other.page.id}
                data-page-link
                className={"cms-button " + styles.raised}
                onClick={event => openInPlace(event, () => onOpen(other.page.id))}
              >
                <Languages size={16} aria-hidden="true" />
                {otherLabel}
              </a>
            )}
            <PageMenu {...props} entry={entry} />
          </div>
        </div>
      </article>
    </section>
  );
}

function PageCard({ entry, area = false, ...props }: CardProps & { area?: boolean }) {
  const { t, onOpen, multilingual } = props;
  const factsId = useId();
  return (
    <article
      className={styles.card}
      data-page-id={entry.page.id}
      data-area={area || undefined}
      aria-labelledby={factsId + "-title"}
    >
      <PageSketch page={entry.page} limit={4} />
      <div className={styles.cardBody}>
        <h3 className={styles.title}>
          <a
            id={factsId + "-title"}
            href={pageEditorHref(entry.page.id)}
            data-page-link
            aria-describedby={factsId}
            className={styles.cardLink}
            onClick={event => openInPlace(event, () => onOpen(entry.page.id))}
          >
            {entry.page.title}
          </a>
        </h3>
        <p className={styles.path}>{entry.path}</p>
        <PageFacts entry={entry} id={factsId} t={t} multilingual={multilingual} />
      </div>
      <PageMenu {...props} entry={entry} />
    </article>
  );
}

const publicationLabels = {
  published: "Veröffentlicht",
  changed: "Änderungen nicht veröffentlicht",
  new: "Noch nie veröffentlicht",
} as const;

function seoText(entry: PageOverviewEntry, t: AdminTranslator) {
  const seo = entry.seo;
  if (seo.state === "ok") return t("SEO-Titel und Beschreibung passen");
  if (seo.state === "noindex") return t("Von Suchmaschinen ausgeschlossen");
  const field = seo.field === "title" ? "title" : "description";
  const text = {
    title: {
      missing: t("SEO-Titel fehlt"),
      short: t("SEO-Titel zu kurz ({p1} Zeichen)", { p1: seo.length ?? 0 }),
      long: t("SEO-Titel zu lang ({p1} Zeichen)", { p1: seo.length ?? 0 }),
      duplicate: t("SEO-Titel auch auf {p1}", { p1: seo.other ?? "" }),
    },
    description: {
      missing: t("Beschreibung fehlt"),
      short: t("Beschreibung zu kurz ({p1} Zeichen)", { p1: seo.length ?? 0 }),
      long: t("Beschreibung zu lang ({p1} Zeichen)", { p1: seo.length ?? 0 }),
      duplicate: t("Beschreibung auch auf {p1}", { p1: seo.other ?? "" }),
    },
  }[field][seo.kind];
  return seo.more
    ? text + " · " + (seo.more === 1 ? t("1 weiterer Hinweis") : t("{p1} weitere Hinweise", { p1: seo.more }))
    : text;
}

function PageFacts({
  entry,
  id,
  t,
  multilingual,
  home = false,
}: {
  entry: PageOverviewEntry;
  id: string;
  t: AdminTranslator;
  multilingual: boolean;
  home?: boolean;
}) {
  const status = entry.hidden ? "hidden" : entry.publication;
  const translation = entry.translation;
  const other = translation?.language.toUpperCase();
  return (
    <ul className={styles.facts} id={id} role="list">
      <li className={styles.status} data-status={status}>
        {entry.hidden ? <EyeOff size={14} aria-hidden="true" /> : <span className={styles.dot} aria-hidden="true" />}
        <span>{entry.hidden ? t("Ausgeblendet · Shop offline") : t(publicationLabels[entry.publication])}</span>
        {entry.unsaved && <span className={styles.unsaved}>{t("Ungespeichert")}</span>}
      </li>
      <li>
        <Layers3 size={14} aria-hidden="true" />
        <span>
          {entry.sections === 1 ? t("1 Abschnitt") : t("{p1} Abschnitte", { p1: entry.sections })}
          {entry.hiddenSections ? " · " + t("{p1} ausgeblendet", { p1: entry.hiddenSections }) : ""}
        </span>
      </li>
      {!home && (
        <li data-muted={!entry.inNavigation || undefined}>
          <Navigation size={14} aria-hidden="true" />
          <span>{entry.inNavigation ? t("In der Navigation") : t("Nicht in der Navigation")}</span>
        </li>
      )}
      <li data-seo={entry.seo.state}>
        {entry.seo.state === "issue" ? (
          <CircleAlert size={14} aria-hidden="true" />
        ) : entry.seo.state === "noindex" ? (
          <SearchX size={14} aria-hidden="true" />
        ) : (
          <CircleCheck size={14} aria-hidden="true" />
        )}
        <span>{seoText(entry, t)}</span>
      </li>
      {multilingual && translation && (
        <li data-muted={!translation.page || undefined}>
          <Languages size={14} aria-hidden="true" />
          <span>
            {entry.language.toUpperCase()} ·{" "}
            {translation.page
              ? t("{p1}-Fassung verknüpft", { p1: other ?? "" })
              : t("ohne {p1}-Fassung", { p1: other ?? "" })}
          </span>
        </li>
      )}
    </ul>
  );
}

/** Stacked sketches of the first visible sections, drawn from the section library's diagrams. */
function PageSketch({ page, limit }: { page: PageContent; limit: number }) {
  const sections = page.sections.filter(section => section.visible);
  return (
    <span className={styles.sketch} aria-hidden="true">
      {sections.slice(0, limit).map(section => (
        <SectionPreview key={section.id} type={section.type} />
      ))}
      {!sections.length && <span className={styles.blank} />}
      {sections.length > limit && <span className={styles.more}>+{sections.length - limit}</span>}
    </span>
  );
}

type MenuItem = {
  id: string;
  label: string;
  icon: typeof Globe;
  href?: string;
  note?: string;
  danger?: boolean;
  run?: () => void;
};

/** Secondary actions of a card in a small menu: arrow keys move, Escape closes and returns to the button. */
function PageMenu({ entry, t, onOpen, onSubpage, onRemove }: CardProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapper = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const counterpart = entry.translation?.page;
  const items: MenuItem[] = [
    entry.publicPath
      ? { id: "view", label: t("Auf der Website ansehen"), icon: ExternalLink, href: entry.publicPath }
      : {
          id: "view",
          label: t("Auf der Website ansehen"),
          icon: ExternalLink,
          note: entry.hidden ? t("Zurzeit ausgeblendet") : t("Noch nicht veröffentlicht"),
        },
    { id: "seo", label: t("SEO & Seiteneinstellungen"), icon: Settings2, run: () => onOpen(entry.page.id, "page") },
    ...(counterpart
      ? [
          {
            id: "translation",
            label:
              entry.translation?.language === "en"
                ? t("Englische Fassung bearbeiten")
                : t("Deutsche Fassung bearbeiten"),
            icon: Languages,
            run: () => onOpen(counterpart.id),
          },
        ]
      : []),
    ...(!entry.home
      ? [{ id: "subpage", label: t("Unterseite anlegen"), icon: FilePlus2, run: () => onSubpage(entry.page) }]
      : []),
    ...(entry.page.slug !== ""
      ? [{ id: "delete", label: t("Seite löschen"), icon: Trash2, danger: true, run: () => onRemove(entry.page) }]
      : []),
  ];
  const menuItems = () => Array.from(wrapper.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => menuItems()[0]?.focus());
    const outside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }
  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const list = menuItems(),
      index = list.indexOf(document.activeElement as HTMLElement);
    const move = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Tab") setOpen(false);
  }
  // Dialogs opened from the menu return focus to its button.
  function choose(item: MenuItem) {
    if (!item.run) return;
    setOpen(false);
    trigger.current?.focus();
    item.run();
  }
  return (
    <div
      ref={wrapper}
      className={styles.menu}
      data-open={open || undefined}
      onKeyDown={open ? onKeyDown : undefined}
      onBlur={event => {
        if (open && !wrapper.current?.contains(event.relatedTarget as Node | null) && event.relatedTarget)
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.menuButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("Aktionen für „{p1}“", { p1: entry.page.title })}
        title={t("Weitere Aktionen")}
        onClick={() => setOpen(!open)}
        onKeyDown={event => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className={styles.menuList}
          aria-label={t("Aktionen für „{p1}“", { p1: entry.page.title })}
        >
          {items.map(item =>
            item.href ? (
              <a
                key={item.id}
                role="menuitem"
                tabIndex={-1}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
              >
                <item.icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </a>
            ) : (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={!item.run || undefined}
                data-danger={item.danger || undefined}
                onClick={() => choose(item)}
              >
                <item.icon size={16} aria-hidden="true" />
                <span>
                  {item.label}
                  {item.note && <small>{item.note}</small>}
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
