// Graphics of the Flyer Studio: decorative vector graphics (blobs and bubbles, waves, patterns, abstract shapes, frames
// and accents) in one to three colours, drawn by the code in graphics-catalog.ts. This module holds what the editor,
// the PDF renderer and the tests share: the categories, the colour sets made from the website's brand colours, how a
// graphic fits its frame, tiling of patterns, the drawing of an element as paths (`graphicParts`) and the loader of
// the catalog.
//
// The catalog is its own chunk: it is fetched the first time the "Grafiken" panel opens or a page with a graphic is
// shown, never with the rest of the editor. Every graphic is drawn from a few numbers (points of a curve, radii, tile
// sizes), so the whole catalog stays small.
//
// Paths use only M, L, C and Z, in millimetres of the element's frame, so editor (SVG) and PDF (pdf-lib) draw exactly
// the same outlines. Strokes keep their width in points however large the graphic is drawn.

import { mix, type BrandPalette, type FlyerLanguage } from "./brand";
import type { PanelSpec } from "./formats";
import type { Rect } from "./geometry";
import { BLEED_MM, ptToMm, roundMm } from "./units";

/** Categories of the catalog; German labels are translated in the editor, English ones serve the search. */
export const GRAPHIC_CATEGORIES = [
  { id: "blobs", label: "Blasen & Blobs", labelEn: "Bubbles & blobs" },
  { id: "waves", label: "Wellen & Bänder", labelEn: "Waves & bands" },
  { id: "patterns", label: "Muster", labelEn: "Patterns" },
  { id: "abstract", label: "Abstrakt", labelEn: "Abstract" },
  { id: "frames", label: "Rahmen & Ecken", labelEn: "Frames & corners" },
  { id: "accents", label: "Akzente", labelEn: "Accents" },
] as const;
export type GraphicCategory = (typeof GRAPHIC_CATEGORIES)[number]["id"];

// ---- Colours ----------------------------------------------------------------------------------------------------

/** A graphic has one to three colour slots; each plays a role that the colour sets fill. */
export const SLOT_ROLES = ["main", "second", "accent"] as const;
export type SlotRole = (typeof SLOT_ROLES)[number];
export const SLOT_LABELS: Record<SlotRole, string> = { main: "Hauptfarbe", second: "Zweitfarbe", accent: "Akzent" };

export interface GraphicPalette {
  id: string;
  label: string;
  colors: Record<SlotRole, string>;
  /** Paper of the previews. */ paper: string;
}

/**
 * Colour sets of the "Grafiken" panel, made from the website's brand colours (CMS → Design) through the print palette
 * of brand.ts: the main colour with a light tint of it, the same as a soft set, the accent, a neutral grey with the
 * main colour as accent, and "Hell auf Dunkel" for dark pages. Neutral greys are the ones of the colour pickers.
 */
export function graphicPalettes(brand: BrandPalette): GraphicPalette[] {
  const soft = mix(brand.primary, brand.paper, 0.8);
  const pale = mix(brand.primary, brand.paper, 0.93);
  return [
    {
      id: "marke",
      label: "Website-Farben",
      colors: { main: brand.primary, second: soft, accent: brand.highlight },
      paper: "#ffffff",
    },
    { id: "zart", label: "Zart", colors: { main: soft, second: pale, accent: brand.primary }, paper: "#ffffff" },
    {
      id: "akzent",
      label: "Akzent",
      colors: { main: brand.highlight, second: mix(brand.highlight, brand.paper, 0.75), accent: brand.primary },
      paper: "#ffffff",
    },
    {
      id: "neutral",
      label: "Neutral",
      colors: { main: "#8b8e96", second: "#d9dbe0", accent: brand.primary },
      paper: "#ffffff",
    },
    {
      id: "hell",
      label: "Hell auf Dunkel",
      colors: { main: "#ffffff", second: mix(brand.primary, "#ffffff", 0.7), accent: brand.accentOnPrimary },
      paper: brand.primary,
    },
  ];
}
export const isDarkColor = (value: string) => {
  const n = parseInt(value.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 140;
};
/** The colour set for new graphics on a page: light graphics on dark pages, the website's colours otherwise. */
export const paletteFor = (background: string, palettes: GraphicPalette[]) =>
  palettes.find(palette => palette.id === (isDarkColor(background) ? "hell" : "marke")) ?? palettes[0];

/** Colours for slots an element does not set (older or hand-written documents): neutral greys. */
const FALLBACK_COLORS: Record<SlotRole, string> = { main: "#2f3133", second: "#d9dbe0", accent: "#8b8e96" };

/** The colours of a graphic's slots: the element's own, missing ones from the colour set (default: neutral greys). */
export function slotColors(
  def: Pick<GraphicDef, "slots">,
  colors: readonly string[] | undefined,
  palette?: Pick<GraphicPalette, "colors">,
): string[] {
  return def.slots.map((role, index) => colors?.[index] ?? (palette?.colors ?? FALLBACK_COLORS)[role]);
}

// ---- Definitions ------------------------------------------------------------------------------------------------

/**
 * How a graphic fits its frame. "fixed": drawn at its own proportions, centred in the frame (the editor keeps the
 * proportions when resizing); "free": stretched to the frame; "pattern": repeated at its own size to fill the frame.
 */
export type GraphicFit = "fixed" | "free" | "pattern";
/** Where "Seite füllen" puts a graphic: over the whole page or along one edge, always with the bleed. */
export type GraphicPlace = "page" | "top" | "bottom" | "left" | "right";

/** One drawn part of a graphic: filled or stroked (never both), in one of its colour slots. */
export interface GraphicLayer {
  d: string;
  slot: number;
  mode: "fill" | "stroke";
  /** Opacity of this part within the graphic (the element's opacity applies to the graphic as a whole). */
  alpha?: number;
  /** Stroke width relative to the element's stroke width. */
  weight?: number;
  cap?: "round" | "butt";
  join?: "round" | "miter";
}

export interface DrawContext {
  /** Size of the drawing space: the graphic's `view`, or the frame in millimetres. */
  w: number;
  h: number;
  /** Millimetres per unit of the drawing space, horizontally and vertically. */
  unit: { x: number; y: number };
  /** Stroke width in millimetres. */
  stroke: number;
  /** Size of a pattern's tiles relative to their own size. */
  scale: number;
}

export interface GraphicDef {
  id: string;
  label: string;
  labelEn: string;
  category: GraphicCategory;
  /** Further search words, lower case, in German and English. */
  keywords: string;
  keywordsEn: string;
  fit: GraphicFit;
  /** Size in millimetres when inserted on an A4 page; for "fixed" graphics also their proportions. */
  size: [number, number];
  /** Drawing space; without it the graphic draws in millimetres of its frame (frames, dividers, patterns). */
  view?: [number, number];
  /** Roles of the colour slots, one to three. */
  slots: SlotRole[];
  /** Default stroke width in points; only graphics with strokes have one. */
  stroke?: number;
  place?: GraphicPlace;
  /** Cut to the frame (patterns whose lines run to its edges). */
  clip?: boolean;
  /** The pointer hits only the drawn lines, not the empty frame (thin frames, underlines). */
  thin?: boolean;
  draw: (pen: Pen, context: DrawContext) => GraphicLayer[];
}
export type GraphicCatalog = Map<string, GraphicDef>;

// ---- Paths ------------------------------------------------------------------------------------------------------

const round = (value: number, factor: number) => {
  const r = Math.round(value * factor) / factor;
  return r === 0 ? "0" : String(r);
};
/**
 * Writes path data through a mapping from the drawing space into the frame (scale, position, mirroring). Points are
 * rounded to 1/1000 mm.
 */
export class Pen {
  private d = "";
  constructor(
    private map: (x: number, y: number) => [number, number] = (x, y) => [x, y],
    private factor = 1000,
  ) {}
  private point(x: number, y: number) {
    const [a, b] = this.map(x, y);
    return `${round(a, this.factor)} ${round(b, this.factor)}`;
  }
  M(x: number, y: number) {
    this.d += `M${this.point(x, y)}`;
    return this;
  }
  L(x: number, y: number) {
    this.d += `L${this.point(x, y)}`;
    return this;
  }
  C(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    this.d += `C${this.point(x1, y1)} ${this.point(x2, y2)} ${this.point(x, y)}`;
    return this;
  }
  Z() {
    this.d += "Z";
    return this;
  }
  /** The path written since the last call. */
  take(): string {
    const d = this.d;
    this.d = "";
    return d;
  }
}

/** The part of the frame a graphic draws into: the whole frame, or for "fixed" graphics the largest box of its proportions, centred. */
export function drawBox(def: Pick<GraphicDef, "fit" | "size">, w: number, h: number): Rect {
  if (def.fit !== "fixed") return { x: 0, y: 0, w, h };
  const ratio = def.size[0] / def.size[1];
  const bw = Math.min(w, h * ratio);
  const bh = bw / ratio;
  return { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
}

/** What the drawing needs of a graphic element (structurally, so this module does not depend on the schema). */
export interface GraphicLike {
  graphic: string;
  w: number;
  h: number;
  colors: readonly string[];
  flipX?: boolean;
  flipY?: boolean;
  strokeWidth?: number;
  scale?: number;
}
/** One part ready to draw: SVG path, colours and stroke in millimetres. */
export interface GraphicPart {
  d: string;
  fill: string | null;
  stroke: string | null;
  width: number;
  alpha: number;
  cap: "round" | "butt";
  join: "round" | "miter";
}
export interface GraphicArt {
  parts: GraphicPart[];
  clip: boolean;
}

/** Stroke width in points of a graphic element (its own, else the graphic's default). */
export const graphicStroke = (element: Pick<GraphicLike, "strokeWidth">, def: Pick<GraphicDef, "stroke">) =>
  element.strokeWidth ?? def.stroke ?? 1;
export const hasStroke = (def: Pick<GraphicDef, "stroke">) => def.stroke !== undefined;

const cache = new Map<string, GraphicArt>();
const CACHE_SIZE = 160;

/**
 * The parts of a graphic element in its frame (millimetres, origin top-left), mirrored as the element says. The same
 * parts are drawn in the editor and in the PDF. `strokeMm` overrides the stroke width (small previews).
 */
export function graphicParts(element: GraphicLike, def: GraphicDef, options: { strokeMm?: number } = {}): GraphicArt {
  const colors = slotColors(def, element.colors);
  const strokeMm = options.strokeMm ?? ptToMm(graphicStroke(element, def));
  const scale = element.scale ?? 1;
  const key = `${def.id}|${element.w}|${element.h}|${element.flipX ? 1 : 0}${element.flipY ? 1 : 0}|${colors.join()}|${strokeMm}|${scale}`;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const box = drawBox(def, element.w, element.h);
  const [vw, vh] = def.view ?? [box.w, box.h];
  const sx = box.w / vw;
  const sy = box.h / vh;
  const pen = new Pen(
    (x, y) => {
      let px = box.x + x * sx;
      let py = box.y + y * sy;
      if (element.flipX) px = element.w - px;
      if (element.flipY) py = element.h - py;
      return [px, py];
    },
    def.fit === "pattern" ? 100 : 1000,
  );
  const layers = def.draw(pen, { w: vw, h: vh, unit: { x: sx, y: sy }, stroke: strokeMm, scale });
  const parts = layers
    .filter(layer => layer.d)
    .map((layer): GraphicPart => {
      const color = colors[Math.min(layer.slot, colors.length - 1)];
      const stroke = layer.mode === "stroke";
      return {
        d: layer.d,
        fill: stroke ? null : color,
        stroke: stroke ? color : null,
        width: stroke ? strokeMm * (layer.weight ?? 1) : 0,
        alpha: layer.alpha ?? 1,
        cap: layer.cap ?? "round",
        join: layer.join ?? "round",
      };
    });
  const art = { parts, clip: Boolean(def.clip) };
  cache.set(key, art);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return art;
}

/** Points along a path of M, L, C and Z: the end points and 12 points on every cubic curve. */
export function pathPoints(d: string): [number, number][] {
  const points: [number, number][] = [];
  let current: [number, number] = [0, 0];
  for (const [, command, args] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const n = (args.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
    if (command === "C") {
      for (let index = 0; index + 5 < n.length; index += 6) {
        const [x0, y0] = current;
        for (let step = 1; step <= 12; step++) {
          const t = step / 12;
          const s = 1 - t;
          points.push([
            s * s * s * x0 + 3 * s * s * t * n[index] + 3 * s * t * t * n[index + 2] + t * t * t * n[index + 4],
            s * s * s * y0 + 3 * s * s * t * n[index + 1] + 3 * s * t * t * n[index + 3] + t * t * t * n[index + 5],
          ]);
        }
        current = [n[index + 4], n[index + 5]];
      }
    } else
      for (let index = 0; index + 1 < n.length; index += 2) {
        current = [n[index], n[index + 1]];
        points.push(current);
      }
  }
  return points;
}

/** Bounding box of what is drawn, half the stroke included. */
export function artBounds(art: GraphicArt): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const part of art.parts) {
    const half = part.stroke ? part.width / 2 : 0;
    for (const [x, y] of pathPoints(part.d)) {
      minX = Math.min(minX, x - half);
      maxX = Math.max(maxX, x + half);
      minY = Math.min(minY, y - half);
      maxY = Math.max(maxY, y + half);
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

// ---- Patterns -----------------------------------------------------------------------------------------------------

/** At most this many motifs per pattern; larger frames get larger tiles, so editor and PDF stay quick. */
export const MAX_MOTIFS = 2400;

/**
 * Tile size for a pattern: `step` times the element's scale, enlarged where the frame would otherwise hold more than
 * `max` tiles.
 */
export function tileStep(
  w: number,
  h: number,
  step: [number, number],
  scale: number,
  max = MAX_MOTIFS,
): [number, number] {
  let [sx, sy] = [step[0] * scale, step[1] * scale];
  const count = () => (Math.floor(w / sx) + 2) * (Math.floor(h / sy) + 2);
  if (count() > max) {
    const k = Math.sqrt(count() / max);
    sx *= k;
    sy *= k;
  }
  while (count() > max) {
    sx *= 1.05;
    sy *= 1.05;
  }
  return [sx, sy];
}

/**
 * Centres of motifs along a side of `length`, `step` apart. "inside": as many whole motifs of size `motif` as fit,
 * centred, so the margins on both sides are equal; "cover": the row runs past both ends (the frame cuts it), centred.
 */
export function tileAxis(length: number, step: number, mode: "inside" | "cover", motif = 0): number[] {
  if (step <= 0 || length <= 0) return [];
  const count =
    mode === "inside"
      ? Math.max(length >= motif ? 1 : 0, Math.floor((length - motif) / step + 1e-9) + 1)
      : Math.ceil(length / step) + 1;
  if (count <= 0) return [];
  const start = (length - (count - 1) * step) / 2;
  return Array.from({ length: count }, (_, index) => start + index * step);
}

/** A straight line cut to the rectangle 0…w × 0…h (Liang–Barsky); null when it misses the rectangle. */
export function clipSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w: number,
  h: number,
): [number, number, number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  for (const [p, q] of [
    [-dx, x1],
    [dx, w - x1],
    [-dy, y1],
    [dy, h - y1],
  ] as const) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  if (t1 - t0 < 1e-9) return null;
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

// ---- Placing ------------------------------------------------------------------------------------------------------

/** The page area "Seite füllen" covers: the panel plus 3 mm bleed on trimmed edges (none across a fold). */
export function pageArea(spec: Pick<PanelSpec, "width" | "height" | "edges">, bleed = BLEED_MM): Rect {
  const left = spec.edges.left === "trim" ? bleed : 0;
  const right = spec.edges.right === "trim" ? bleed : 0;
  const top = spec.edges.top === "trim" ? bleed : 0;
  const bottom = spec.edges.bottom === "trim" ? bleed : 0;
  return { x: 0 - left, y: 0 - top, w: spec.width + left + right, h: spec.height + top + bottom };
}
/** "Seite füllen" works for graphics that may stretch: patterns, waves, bands and free shapes. */
export const canFillPage = (def: Pick<GraphicDef, "fit">) => def.fit !== "fixed";

/** Where "Seite füllen" puts a graphic, as a sentence of the hint. */
export const FILL_HINTS: Record<GraphicPlace, string> = {
  page: "„Seite füllen“ deckt die ganze Seite mit 3 mm Beschnitt ab.",
  top: "„Seite füllen“ legt die Grafik über die volle Breite an den oberen Rand, mit 3 mm Beschnitt.",
  bottom: "„Seite füllen“ legt die Grafik über die volle Breite an den unteren Rand, mit 3 mm Beschnitt.",
  left: "„Seite füllen“ legt die Grafik über die volle Höhe an den linken Rand, mit 3 mm Beschnitt.",
  right: "„Seite füllen“ legt die Grafik über die volle Höhe an den rechten Rand, mit 3 mm Beschnitt.",
};

/**
 * Frame for "Seite füllen": the whole page with bleed, or along one edge (waves) at the full width or height,
 * keeping the graphic's height or width. Never rotated.
 */
export function fillFrame(
  def: Pick<GraphicDef, "place" | "fit">,
  spec: Pick<PanelSpec, "width" | "height" | "edges">,
  current: Rect,
): Rect & { rotation: 0 } {
  const area = pageArea(spec);
  const place = def.place ?? "page";
  const h = Math.min(current.h, area.h);
  const w = Math.min(current.w, area.w);
  const frame =
    place === "top"
      ? { ...area, h }
      : place === "bottom"
        ? { ...area, y: area.y + area.h - h, h }
        : place === "left"
          ? { ...area, w }
          : place === "right"
            ? { ...area, x: area.x + area.w - w, w }
            : area;
  return { x: roundMm(frame.x), y: roundMm(frame.y), w: roundMm(frame.w), h: roundMm(frame.h), rotation: 0 };
}

/**
 * Frame of a newly inserted graphic: edge graphics (waves) go straight to their edge at the full width or height,
 * keeping their proportions up to 30 % of the page; others are centred at their size, smaller where the page is small.
 */
export function insertFrame(
  def: Pick<GraphicDef, "size" | "place" | "fit">,
  spec: Pick<PanelSpec, "width" | "height" | "edges">,
  margin = 5,
): Rect {
  const [w, h] = def.size;
  if (def.place && def.place !== "page") {
    const area = pageArea(spec);
    if (def.place === "top" || def.place === "bottom")
      return fillFrame(def, spec, { x: 0, y: 0, w: area.w, h: Math.min(h * (area.w / w), spec.height * 0.3) });
    return fillFrame(def, spec, { x: 0, y: 0, w: Math.min(w * (area.h / h), spec.width * 0.3), h: area.h });
  }
  const scale = Math.min(1, spec.width / 210, (spec.width - 2 * margin) / w, (spec.height - 2 * margin) / h);
  const width = roundMm(w * Math.max(scale, 0.2));
  const height = roundMm(h * Math.max(scale, 0.2));
  return { x: roundMm((spec.width - width) / 2), y: roundMm((spec.height - height) / 2), w: width, h: height };
}

// ---- Search -------------------------------------------------------------------------------------------------------

/**
 * Graphics of a category (or all) whose name, keywords or category match every word of the query, in German or
 * English, whatever language the CMS shows.
 */
export function searchGraphics(
  defs: Iterable<GraphicDef>,
  query: string,
  category: GraphicCategory | "all" = "all",
): GraphicDef[] {
  const words = query.toLocaleLowerCase("de").split(/\s+/).filter(Boolean);
  return [...defs].filter(def => {
    if (category !== "all" && def.category !== category) return false;
    if (!words.length) return true;
    const group = GRAPHIC_CATEGORIES.find(entry => entry.id === def.category);
    const haystack =
      `${def.label} ${def.keywords} ${group?.label ?? ""} ${def.labelEn} ${def.keywordsEn} ${group?.labelEn ?? ""}`.toLocaleLowerCase(
        "de",
      );
    return words.every(word => haystack.includes(word));
  });
}

// ---- Loading the catalog ------------------------------------------------------------------------------------------

let catalog: GraphicCatalog | null = null;
let loading: Promise<GraphicCatalog> | null = null;
const listeners = new Set<() => void>();

/** Loads the catalog (its own chunk) once; later calls get the same map. */
export function loadGraphicCatalog(): Promise<GraphicCatalog> {
  if (catalog) return Promise.resolve(catalog);
  loading ??= import("./graphics-catalog")
    .then(module => {
      catalog = new Map(module.GRAPHICS.map(def => [def.id, def]));
      listeners.forEach(listener => listener());
      return catalog;
    })
    .catch(error => {
      loading = null;
      throw error;
    });
  return loading;
}
/** The catalog if it is loaded already, else null. */
export const loadedGraphicCatalog = () => catalog;
export function subscribeGraphicCatalog(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Name of a graphic element for the layers and the inspector, in the CMS language. */
export const graphicLabel = (id: string, language: FlyerLanguage = "de") => {
  const def = catalog?.get(id);
  return def ? (language === "en" ? def.labelEn : def.label) : language === "en" ? "Graphic" : "Grafik";
};
/** Name of a graphic of the catalog in the CMS language. */
export const graphicName = (def: Pick<GraphicDef, "label" | "labelEn">, language: FlyerLanguage) =>
  language === "en" ? def.labelEn : def.label;
/** Elements of graphics with fixed proportions keep them when resized. Unknown graphics (catalog not loaded) do too. */
export const graphicKeepsAspect = (id: string) => (catalog?.get(id)?.fit ?? "fixed") === "fixed";
