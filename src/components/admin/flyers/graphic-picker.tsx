"use client";

// Choosing a graphic to insert: the "Grafiken" popover of the toolbar and the "Grafiken" panel on phones. Search,
// categories and a colour set made from the website's colours; every tile shows the graphic in the chosen colours,
// drawn by the real geometry. The catalog is fetched when the chooser opens for the first time.

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { LoaderCircle } from "lucide-react";
import {
  GRAPHIC_CATEGORIES,
  graphicName,
  graphicPalettes,
  graphicParts,
  isDarkColor,
  paletteFor,
  searchGraphics,
  type GraphicCategory,
  type GraphicDef,
  type GraphicPalette,
} from "@/lib/flyers/graphics";
import { ptToMm } from "@/lib/flyers/units";
import { useFlyerBrand } from "./brand-context";
import { GraphicPaths, useGraphicCatalog } from "./graphic-view";
import { useFlyerText } from "./i18n";
import styles from "./graphics.module.css";

/**
 * Scrolls a row of chips once, when it appears, so its pressed chip is in view (e.g. "Hell auf Dunkel" on dark pages,
 * at the end of the row on narrow screens). Only the row itself scrolls, never the page or the panel.
 */
export function useRevealPressed(row: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = row.current;
    const chip = element?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!element || !chip) return;
    const start = chip.offsetLeft - element.offsetLeft;
    const end = start + chip.offsetWidth;
    if (end > element.scrollLeft + element.clientWidth) element.scrollLeft = end - element.clientWidth + 8;
    else if (start < element.scrollLeft) element.scrollLeft = Math.max(0, start - 8);
  }, [row]);
}

/** The colour set chosen last, separately for light and dark pages (kept while the page is open). */
const remembered: { light?: string; dark?: string } = {};

/** Size of the frame a tile shows: patterns as a small swatch, the side wave as its upper part. */
function previewSize(def: GraphicDef): [number, number] {
  if (def.fit === "pattern") return [44, 33];
  if (def.place === "left" || def.place === "right") return [def.size[0], def.size[0] * 2.6];
  return def.size;
}

/** A graphic in a 4 : 3 tile, on the paper colour of the colour set, with lines thick enough to read at that size. */
export function GraphicThumb({
  def,
  palette,
  width = 96,
}: {
  def: GraphicDef;
  palette: GraphicPalette;
  width?: number;
}) {
  const height = (width * 3) / 4;
  const [w, h] = previewSize(def);
  const pad = 0.12;
  const px = Math.min((width * (1 - 2 * pad)) / w, (height * (1 - 2 * pad)) / h);
  const art = graphicParts({ graphic: def.id, w, h, colors: def.slots.map(role => palette.colors[role]) }, def, {
    strokeMm: Math.max(ptToMm(def.stroke ?? 1), 0.85 / px),
  });
  const vw = width / px;
  const vh = height / px;
  return (
    <svg
      className={styles.thumb}
      viewBox={`${-(vw - w) / 2} ${-(vh - h) / 2} ${vw} ${vh}`}
      style={{ background: palette.paper }}
      aria-hidden="true"
    >
      {art.clip && (
        <clipPath id={`fs-thumb-${def.id}`}>
          <rect width={w} height={h} />
        </clipPath>
      )}
      <g clipPath={art.clip ? `url(#fs-thumb-${def.id})` : undefined}>
        <GraphicPaths art={art} />
      </g>
    </svg>
  );
}

/** Arrow keys move between the tiles of a grid; the column count is read from the layout. */
function onGridKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const top = buttons[0].offsetTop;
  const columns = Math.max(1, buttons.filter(button => button.offsetTop === top).length);
  const next =
    event.key === "ArrowLeft"
      ? index - 1
      : event.key === "ArrowRight"
        ? index + 1
        : event.key === "ArrowUp"
          ? index - columns
          : event.key === "ArrowDown"
            ? index + columns
            : event.key === "Home"
              ? 0
              : buttons.length - 1;
  if (next < 0 || next >= buttons.length) return;
  event.preventDefault();
  buttons[next].focus();
}

export interface GraphicChooserProps {
  onPick: (def: GraphicDef, palette: GraphicPalette) => void;
  /** Background colour of the page: light graphics are suggested on dark pages. */
  background: string;
  /** Larger targets (at least 44 px) for fingers. */
  touch?: boolean;
  autoFocus?: boolean;
}

/** Search, categories, colour sets and the tiles; a click or tap inserts the graphic in the chosen colours. */
export function GraphicChooser({ onPick, background, touch = false, autoFocus = false }: GraphicChooserProps) {
  const { t, language } = useFlyerText();
  const brand = useFlyerBrand();
  const palettes = useMemo(() => graphicPalettes(brand.palette), [brand.palette]);
  const catalog = useGraphicCatalog();
  const dark = isDarkColor(background);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GraphicCategory | "all">("all");
  const [paletteId, setPaletteId] = useState(
    () => remembered[dark ? "dark" : "light"] ?? paletteFor(background, palettes).id,
  );
  const palette = palettes.find(entry => entry.id === paletteId) ?? palettes[0];
  const choosePalette = (id: string) => {
    setPaletteId(id);
    remembered[dark ? "dark" : "light"] = id;
  };
  const results = useMemo(
    () => (catalog ? searchGraphics(catalog.values(), query, category) : []),
    [catalog, query, category],
  );
  const grouped = category === "all" && !query.trim();
  const ids = useId();
  const categoryLabel = (entry: { label: string; labelEn: string }) =>
    language === "en" ? entry.labelEn : entry.label;
  const paletteRow = useRef<HTMLDivElement>(null);
  useRevealPressed(paletteRow);

  const grid = (defs: GraphicDef[], label: string) => (
    <div className={styles.grid} role="group" aria-label={label} onKeyDown={onGridKeyDown}>
      {defs.map(def => (
        <button
          key={def.id}
          type="button"
          className={styles.tile}
          data-graphic-choice={def.id}
          title={graphicName(def, language)}
          onClick={() => onPick(def, palette)}
        >
          <GraphicThumb def={def} palette={palette} />
          <span>{graphicName(def, language)}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className={styles.chooser} data-touch={touch || undefined}>
      <label className={styles.search}>
        <span>{t("Grafik suchen")}</span>
        <input
          className={styles.searchInput}
          type="search"
          value={query}
          placeholder={t("z. B. Welle, Punkte, Rahmen")}
          autoFocus={autoFocus && !touch}
          onChange={event => setQuery(event.target.value)}
        />
      </label>
      <div>
        <p className={styles.rowLabel} id={`${ids}-categories`}>
          {t("Kategorie")}
        </p>
        <div className={styles.row} role="group" aria-labelledby={`${ids}-categories`}>
          {[{ id: "all" as const, label: t("Alle"), labelEn: t("Alle") }, ...GRAPHIC_CATEGORIES].map(entry => (
            <button
              key={entry.id}
              type="button"
              className={styles.chip}
              aria-pressed={category === entry.id}
              data-graphic-category={entry.id}
              onClick={() => setCategory(entry.id)}
            >
              {categoryLabel(entry)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className={styles.rowLabel} id={`${ids}-palettes`}>
          {t("Farben")}
        </p>
        <div ref={paletteRow} className={styles.row} role="group" aria-labelledby={`${ids}-palettes`}>
          {palettes.map(entry => (
            <button
              key={entry.id}
              type="button"
              className={styles.chip}
              aria-pressed={entry.id === palette.id}
              data-graphic-palette={entry.id}
              onClick={() => choosePalette(entry.id)}
            >
              <span className={styles.dots} aria-hidden="true">
                {(["main", "second", "accent"] as const).map(role => (
                  <span key={role} style={{ background: entry.colors[role] }} />
                ))}
              </span>
              {t(entry.label)}
            </button>
          ))}
        </div>
      </div>
      {!catalog ? (
        <p className={styles.loading} role="status">
          <LoaderCircle className="cms-spin" size={16} aria-hidden="true" />
          {t("Grafiken werden geladen …")}
        </p>
      ) : !results.length ? (
        <p className={styles.empty} role="status">
          {t("Keine Grafik gefunden. Versuchen Sie ein anderes Wort oder „Alle“.")}
        </p>
      ) : grouped ? (
        <div className={styles.sections}>
          {GRAPHIC_CATEGORIES.map(group => (
            <section key={group.id} className={styles.section} aria-labelledby={`${ids}-${group.id}`}>
              <h3 id={`${ids}-${group.id}`} className={styles.sectionTitle}>
                {categoryLabel(group)}
              </h3>
              {grid(
                results.filter(def => def.category === group.id),
                categoryLabel(group),
              )}
            </section>
          ))}
        </div>
      ) : (
        grid(results, t("Gefundene Grafiken"))
      )}
    </div>
  );
}
