"use client";

// Font picker in the manner of Canva: every name in its own typeface, a search, style filters and the fonts already
// used in the document at the top. In the inspector it opens from a field; in the "Schrift" panel on phones and
// tablets it is shown right away. Keyboard: the search field moves through the list with the arrow keys (the
// option stays in the field's aria-activedescendant), Enter picks, Escape closes.
//
// Loading: a name is drawn from the font's preview file (a kilobyte or two with only the letters of the name), and only
// once its row has scrolled into view; the full font files load when a text uses them.

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import {
  FLYER_FONTS,
  FONT_CATEGORIES,
  FONT_GROUPS,
  SITE_FONT_GROUP,
  previewCss,
  searchFonts,
  type FlyerFontId,
  type FontCategory,
} from "@/lib/flyers/fonts";
import { useFlyerText, type FlyerText } from "./i18n";
import styles from "./flyers.module.css";

export interface FontPickerProps {
  value: FlyerFontId;
  mixed: boolean;
  /** Fonts used in the document, listed first while nothing is searched. */
  used: FlyerFontId[];
  /** The website's heading and body font (CMS → Design), listed next. */
  site?: FlyerFontId[];
  onChange: (font: FlyerFontId) => void;
  /** Shown right away (panel on touch screens) instead of opening from a field. */
  inline?: boolean;
  /** Larger rows for fingers. */
  touch?: boolean;
}

interface Section {
  id: string;
  title: string;
  fonts: FlyerFontId[];
}
const optionId = (base: string, section: Section, font: FlyerFontId) =>
  `${base}-${section.id === "used" || section.id === "site" ? section.id : "all"}-${font}`;

const fontMeta = (id: FlyerFontId, t: FlyerText) => {
  const font = FLYER_FONTS[id];
  const weights = font.weights.length;
  return `${t(font.note)} · ${weights === 1 ? t("1 Stärke") : t("{count} Stärken", { count: weights })}${font.italic ? t(", kursiv") : ""}`;
};

/** Which rows are on screen (or about to be): only their names load a preview file. */
function useVisibleRows(list: React.RefObject<HTMLElement | null>, deps: unknown[]) {
  const [visible, setVisible] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const root = list.current;
    if (!root) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(new Set(Object.keys(FLYER_FONTS)));
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        const shown = entries
          .filter(entry => entry.isIntersecting)
          .map(entry => (entry.target as HTMLElement).dataset.font!)
          .filter(Boolean);
        if (shown.length)
          setVisible(current => {
            if (shown.every(font => current.has(font))) return current;
            const next = new Set(current);
            shown.forEach(font => next.add(font));
            return next;
          });
      },
      { root, rootMargin: "96px 0px" },
    );
    root.querySelectorAll("[data-font]").forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return visible;
}

/**
 * Scrolls only the list (not the panel or page around it) so an option is visible below the sticky group title, or in
 * the middle when the picker opens.
 */
function reveal(list: HTMLElement | null, id: string, center: boolean) {
  const node = list && document.getElementById(id);
  if (!list || !node) return;
  const box = list.getBoundingClientRect();
  const rect = node.getBoundingClientRect();
  const title = 30;
  if (center) list.scrollTop += rect.top - box.top - (list.clientHeight - rect.height) / 2;
  else if (rect.top < box.top + title) list.scrollTop -= box.top + title - rect.top;
  else if (rect.bottom > box.bottom) list.scrollTop += rect.bottom - box.bottom;
}

export function FontPicker({
  value,
  mixed,
  used,
  site = [],
  onChange,
  inline = false,
  touch = false,
}: FontPickerProps) {
  const { t } = useFlyerText();
  const [open, setOpen] = useState(false);
  const shown = inline || open;
  const label = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open]);
  const close = (focusTrigger: boolean) => {
    setOpen(false);
    if (focusTrigger) requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const pick = (font: FlyerFontId) => {
    onChange(font);
    if (!inline) close(true);
  };
  const current = FLYER_FONTS[value];
  return (
    <div ref={rootRef} className={styles.fontPicker} data-inline={inline || undefined} data-touch={touch || undefined}>
      {!inline && (
        <div className={styles.field}>
          <span id={label}>{t("Schriftart")}</span>
          <button
            ref={triggerRef}
            type="button"
            className={`${styles.input} ${styles.fontTrigger}`}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-labelledby={`${label} ${label}-value`}
            onClick={() => setOpen(state => !state)}
            onKeyDown={event => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setOpen(true);
              }
            }}
          >
            <span
              id={`${label}-value`}
              className={styles.fontTriggerName}
              style={mixed ? undefined : { fontFamily: previewCss(value) }}
            >
              {mixed ? t("gemischt") : current.label}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {shown && (
        <FontList
          value={mixed ? null : value}
          used={used}
          site={site}
          onPick={pick}
          onClose={inline ? undefined : () => close(true)}
          autoFocus={!inline && !touch}
          inline={inline}
        />
      )}
    </div>
  );
}

function FontList({
  value,
  used,
  site,
  onPick,
  onClose,
  autoFocus,
  inline,
}: {
  value: FlyerFontId | null;
  used: FlyerFontId[];
  site: FlyerFontId[];
  onPick: (font: FlyerFontId) => void;
  onClose?: () => void;
  autoFocus: boolean;
  inline: boolean;
}) {
  const { t } = useFlyerText();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FontCategory | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => searchFonts(query, category), [query, category]);
  const searching = Boolean(query.trim());
  const sections: Section[] = useMemo(() => {
    // A search lists its results by relevance; otherwise the fonts in use come first, then the groups.
    if (searching)
      return filtered.length
        ? [
            {
              id: "results",
              title: filtered.length === 1 ? t("1 Treffer") : t("{count} Treffer", { count: filtered.length }),
              fonts: filtered,
            },
          ]
        : [];
    const groups = FONT_GROUPS.map(group => ({
      id: group,
      title: t(group),
      fonts: filtered.filter(font => FLYER_FONTS[font].group === group),
    })).filter(section => section.fonts.length);
    const inDocument = used.filter(font => filtered.includes(font));
    const website = category ? [] : site.filter(font => filtered.includes(font));
    const lead = [
      ...(!category && inDocument.length ? [{ id: "used", title: t("Im Dokument verwendet"), fonts: inDocument }] : []),
      ...(website.length ? [{ id: "site", title: t(SITE_FONT_GROUP), fonts: website }] : []),
    ];
    return [...lead, ...groups];
  }, [filtered, used, site, searching, category, t]);
  // Options in reading order; a font in "Im Dokument verwendet" or the website's fonts appears twice, with its own option id each time.
  const options = useMemo(
    () =>
      sections.flatMap(section =>
        section.fonts.map(font => ({
          key: optionId(id, section, font),
          font,
          used: section.id === "used" || section.id === "site",
        })),
      ),
    [sections, id],
  );
  const visible = useVisibleRows(listRef, [options.length, query, category]);
  // While a search or filter has just changed, the first match counts as active, so Enter never picks a stale option.
  const found = options.findIndex(option => option.key === active);
  const activeIndex = found >= 0 ? found : searching || category ? (options.length ? 0 : -1) : -1;

  // Opening shows the chosen font; a new search starts at the first match.
  useEffect(() => {
    // "Im Dokument verwendet" is at the top: a font in use needs no scrolling; any other is brought into view.
    const chosen = options.find(option => option.font === value);
    if (chosen) {
      setActive(chosen.key);
      requestAnimationFrame(() => reveal(listRef.current, chosen.key, !chosen.used));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (query || category) setActive(options[0]?.key ?? null);
  }, [query, category]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const move = (index: number) => {
    const option = options[Math.max(0, Math.min(options.length - 1, index))];
    if (!option) return;
    setActive(option.key);
    reveal(listRef.current, option.key, false);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(activeIndex < 0 ? 0 : activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(activeIndex < 0 ? options.length - 1 : activeIndex - 1);
    } else if (event.key === "PageDown") {
      event.preventDefault();
      move(activeIndex + 8);
    } else if (event.key === "PageUp") {
      event.preventDefault();
      move(activeIndex - 8);
    } else if ((event.key === "Home" || event.key === "End") && event.ctrlKey) {
      event.preventDefault();
      move(event.key === "Home" ? 0 : options.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) onPick(option.font);
    } else if (event.key === "Escape" && onClose) {
      event.preventDefault();
      event.stopPropagation();
      if (query) setQuery("");
      else onClose();
    }
  };
  const count = filtered.length;
  return (
    <div
      className={styles.fontPanel}
      data-inline={inline || undefined}
      onKeyDown={event => {
        if (event.key === "Escape" && onClose && event.target !== inputRef.current) {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className={styles.fontSearch}>
        <Search size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          className={styles.input}
          value={query}
          placeholder={t("Schrift suchen, z. B. Serif, schmal, Hand")}
          aria-label={t("Schrift suchen")}
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? options[activeIndex].key : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={event => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className={styles.fontChips} role="group" aria-label={t("Schriften nach Stil filtern")}>
        <button type="button" aria-pressed={category === null} onClick={() => setCategory(null)}>
          {t("Alle")}
        </button>
        {FONT_CATEGORIES.map(entry => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={category === entry.id}
            onClick={() => setCategory(current => (current === entry.id ? null : entry.id))}
          >
            {t(entry.label)}
          </button>
        ))}
      </div>
      <p className={styles.srOnly} role="status">
        {count === 1 ? t("1 Schrift") : t("{count} Schriften", { count })}
      </p>
      <div ref={listRef} id={`${id}-list`} className={styles.fontList} role="listbox" aria-label={t("Schriften")}>
        {sections.map(section => (
          <div key={section.id} role="group" aria-labelledby={`${id}-${section.id}-title`} className={styles.fontGroup}>
            <div role="presentation" id={`${id}-${section.id}-title`} className={styles.fontGroupTitle}>
              {section.title}
            </div>
            {section.fonts.map(font => {
              const key = optionId(id, section, font);
              return (
                <div
                  key={key}
                  id={key}
                  role="option"
                  aria-selected={font === value}
                  data-active={key === options[activeIndex]?.key || undefined}
                  data-font={font}
                  className={styles.fontOption}
                  onClick={() => onPick(font)}
                  onPointerMove={() => {
                    if (active !== key) setActive(key);
                  }}
                >
                  <span
                    className={styles.fontName}
                    style={visible.has(font) ? { fontFamily: previewCss(font) } : undefined}
                  >
                    {FLYER_FONTS[font].label}
                  </span>
                  <span className={styles.fontNote}>{fontMeta(font, t)}</span>
                  {font === value && <Check size={16} className={styles.fontCheck} aria-hidden="true" />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {!sections.length && (
        <p className={styles.hint}>
          {t("Keine Schrift gefunden. Versuchen Sie „Serif“, „Schmal“ oder „Handschrift“.")}
        </p>
      )}
    </div>
  );
}
