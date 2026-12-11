// Flyer types, their panels in reading order and how the export places the panels on the printed sheets.
// Pure geometry in millimetres; covered by tests/flyers-layout.test.ts.

import { BLEED_MM, SLUG_MM, formatMm } from "./units";

export const FLYER_TYPES = [
  "a4-1",
  "a4-2",
  "a5-1",
  "a5-2",
  "a6-2",
  "dl-2",
  "wickelfalz",
  "zickzack",
  "klappkarte",
] as const;
export type FlyerType = (typeof FLYER_TYPES)[number];
export type Orientation = "portrait" | "landscape";
export type EdgeKind = "trim" | "fold";

export interface PanelSpec {
  id: string;
  /** Name in the editor, in reading order. */
  label: string;
  /** Where the panel ends up, e.g. "Außenseite rechts". */
  hint: string;
  width: number;
  height: number;
  edges: { top: EdgeKind; right: EdgeKind; bottom: EdgeKind; left: EdgeKind };
}

export interface SheetPlacement {
  panel: string;
  x: number;
  y: number;
}
export interface SheetSpec {
  id: string;
  label: string;
  width: number;
  height: number;
  placements: SheetPlacement[];
  /** Fold positions measured from the left edge of the sheet. */
  folds: number[];
  /** Cut positions between several copies on one sheet. */
  cuts: { x: number[]; y: number[] };
  /** Copies of the panel on a multi-up sheet. */
  copies?: number;
}

export interface FormatInfo {
  type: FlyerType;
  label: string;
  description: string;
  /** Flat formats may be portrait or landscape. Folded ones always use A4 landscape. */
  orientable: boolean;
  /** Several copies fit on an A4 sheet. */
  nUp: boolean;
  folded: boolean;
}

const A4 = { width: 210, height: 297 };
const A5 = { width: 148, height: 210 };
const A6 = { width: 105, height: 148 };
const DL = { width: 99, height: 210 };

export const formatInfo: Record<FlyerType, FormatInfo> = {
  "a4-1": {
    type: "a4-1",
    label: "A4 einseitig",
    description: "Aushang, Info-Blatt",
    orientable: true,
    nUp: false,
    folded: false,
  },
  "a4-2": {
    type: "a4-2",
    label: "A4 beidseitig",
    description: "Info-Blatt mit Rückseite",
    orientable: true,
    nUp: false,
    folded: false,
  },
  "a5-1": {
    type: "a5-1",
    label: "A5 einseitig",
    description: "Handzettel",
    orientable: true,
    nUp: true,
    folded: false,
  },
  "a5-2": {
    type: "a5-2",
    label: "A5 beidseitig",
    description: "Handzettel mit Rückseite",
    orientable: true,
    nUp: true,
    folded: false,
  },
  "a6-2": {
    type: "a6-2",
    label: "A6 Postkarte",
    description: "Beidseitig, z. B. Einladung",
    orientable: true,
    nUp: true,
    folded: false,
  },
  "dl-2": {
    type: "dl-2",
    label: "DIN lang",
    description: "99 × 210 mm, beidseitig",
    orientable: true,
    nUp: true,
    folded: false,
  },
  wickelfalz: {
    type: "wickelfalz",
    label: "Wickelfalz",
    description: "A4 quer auf DIN lang, 6 Seiten",
    orientable: false,
    nUp: false,
    folded: true,
  },
  zickzack: {
    type: "zickzack",
    label: "Zickzackfalz",
    description: "Leporello, A4 quer, 6 Seiten",
    orientable: false,
    nUp: false,
    folded: true,
  },
  klappkarte: {
    type: "klappkarte",
    label: "Klappkarte",
    description: "A4 quer auf A5, 4 Seiten",
    orientable: false,
    nUp: false,
    folded: true,
  },
};

const flatSize = (type: FlyerType) =>
  type.startsWith("a4") ? A4 : type.startsWith("a5") ? A5 : type.startsWith("a6") ? A6 : DL;
export function isTwoSided(type: FlyerType) {
  return type !== "a4-1" && type !== "a5-1";
}

const trimAll = { top: "trim", right: "trim", bottom: "trim", left: "trim" } as const;
const edges = (left: EdgeKind, right: EdgeKind) => ({ top: "trim", right, bottom: "trim", left }) as const;

/** The panels of a flyer in reading order. */
export function panelsFor(type: FlyerType, orientation: Orientation = "portrait"): PanelSpec[] {
  if (!formatInfo[type].folded) {
    const size = flatSize(type);
    const [width, height] = orientation === "landscape" ? [size.height, size.width] : [size.width, size.height];
    const front: PanelSpec = {
      id: "front",
      label: "Vorderseite",
      hint: isTwoSided(type) ? "Erste Seite des Bogens" : "Einzige Seite",
      width,
      height,
      edges: trimAll,
    };
    return isTwoSided(type)
      ? [front, { id: "back", label: "Rückseite", hint: "Zweite Seite des Bogens", width, height, edges: trimAll }]
      : [front];
  }
  const height = 210;
  if (type === "wickelfalz")
    return [
      { id: "titel", label: "Titel", hint: "Außenseite rechts", width: 100, height, edges: edges("fold", "trim") },
      {
        id: "innen-links",
        label: "Innen links",
        hint: "Innenseite links, hinter dem Titel",
        width: 100,
        height,
        edges: edges("trim", "fold"),
      },
      {
        id: "klappe",
        label: "Klappe außen",
        hint: "Außenseite links, nach dem Aufschlagen sichtbar",
        width: 97,
        height,
        edges: edges("trim", "fold"),
      },
      {
        id: "innen-mitte",
        label: "Innen Mitte",
        hint: "Innenseite Mitte",
        width: 100,
        height,
        edges: edges("fold", "fold"),
      },
      {
        id: "innen-rechts",
        label: "Innen rechts",
        hint: "Innenseite rechts, die eingeklappte Seite",
        width: 97,
        height,
        edges: edges("fold", "trim"),
      },
      {
        id: "rueckseite",
        label: "Rückseite",
        hint: "Außenseite Mitte",
        width: 100,
        height,
        edges: edges("fold", "fold"),
      },
    ];
  if (type === "zickzack")
    return [
      { id: "titel", label: "Titel", hint: "Außenseite rechts", width: 99, height, edges: edges("fold", "trim") },
      {
        id: "innen-links",
        label: "Innen links",
        hint: "Innenseite links, hinter dem Titel",
        width: 99,
        height,
        edges: edges("trim", "fold"),
      },
      {
        id: "innen-mitte",
        label: "Innen Mitte",
        hint: "Innenseite Mitte",
        width: 99,
        height,
        edges: edges("fold", "fold"),
      },
      {
        id: "innen-rechts",
        label: "Innen rechts",
        hint: "Innenseite rechts, gefalzt die Rückseite",
        width: 99,
        height,
        edges: edges("fold", "trim"),
      },
      {
        id: "aussen-links",
        label: "Außen links",
        hint: "Außenseite links",
        width: 99,
        height,
        edges: edges("trim", "fold"),
      },
      {
        id: "aussen-mitte",
        label: "Außen Mitte",
        hint: "Außenseite Mitte",
        width: 99,
        height,
        edges: edges("fold", "fold"),
      },
    ];
  return [
    { id: "titel", label: "Titel", hint: "Außenseite rechts", width: 148.5, height, edges: edges("fold", "trim") },
    {
      id: "innen-links",
      label: "Innen links",
      hint: "Innenseite links",
      width: 148.5,
      height,
      edges: edges("trim", "fold"),
    },
    {
      id: "innen-rechts",
      label: "Innen rechts",
      hint: "Innenseite rechts",
      width: 148.5,
      height,
      edges: edges("fold", "trim"),
    },
    {
      id: "rueckseite",
      label: "Rückseite",
      hint: "Außenseite links",
      width: 148.5,
      height,
      edges: edges("trim", "fold"),
    },
  ];
}

/** Outside sheet of a folded flyer from left to right. The inside sheet is its mirror image (turned over sideways). */
const outsideOrder: Record<"wickelfalz" | "zickzack" | "klappkarte", string[]> = {
  wickelfalz: ["klappe", "rueckseite", "titel"],
  zickzack: ["aussen-links", "aussen-mitte", "titel"],
  klappkarte: ["rueckseite", "titel"],
};
const insideOrder: Record<"wickelfalz" | "zickzack" | "klappkarte", string[]> = {
  wickelfalz: ["innen-links", "innen-mitte", "innen-rechts"],
  zickzack: ["innen-links", "innen-mitte", "innen-rechts"],
  klappkarte: ["innen-links", "innen-rechts"],
};

function strip(ids: string[], panels: PanelSpec[], id: string, label: string): SheetSpec {
  let x = 0;
  const placements: SheetPlacement[] = [];
  const folds: number[] = [];
  ids.forEach((panelId, index) => {
    const panel = panels.find(entry => entry.id === panelId)!;
    if (index > 0) folds.push(x);
    placements.push({ panel: panelId, x, y: 0 });
    x += panel.width;
  });
  return { id, label, width: x, height: 210, placements, folds, cuts: { x: [], y: [] } };
}

export interface SheetOptions {
  orientation?: Orientation;
  nUp?: boolean;
  locale?: string;
}

/** Copies per A4 sheet for the optional multi-up output, or null when the format does not offer it. */
export function nUpGrid(type: FlyerType, orientation: Orientation = "portrait") {
  if (!formatInfo[type].nUp) return null;
  const size = flatSize(type);
  const [w, h] = orientation === "landscape" ? [size.height, size.width] : [size.width, size.height];
  // Try A4 in both orientations and keep the one with more copies.
  const options = [
    { width: A4.width, height: A4.height },
    { width: A4.height, height: A4.width },
  ].map(sheet => ({
    sheet,
    columns: Math.floor((sheet.width + 0.01) / w),
    rows: Math.floor((sheet.height + 0.01) / h),
  }));
  const best = options.sort((a, b) => b.columns * b.rows - a.columns * a.rows)[0];
  return best.columns * best.rows >= 2 ? { ...best, panelWidth: w, panelHeight: h } : null;
}

/**
 * The printed sheets in print order. Folded flyers: outside first, then inside, both A4 landscape. Flat formats: one page
 * per side in the flyer size, or with `nUp` several identical copies on A4. The back of a sheet mirrors the front
 * horizontally, because the sheet is turned over sideways (long edge for portrait, short edge for landscape sheets).
 */
export function sheetsFor(type: FlyerType, options: SheetOptions = {}): SheetSpec[] {
  const orientation = options.orientation ?? "portrait";
  const panels = panelsFor(type, orientation);
  if (type === "wickelfalz" || type === "zickzack" || type === "klappkarte") {
    const outside = strip(outsideOrder[type], panels, "outside", "Außenseite");
    const inside = strip(insideOrder[type], panels, "inside", "Innenseite");
    return [outside, inside];
  }
  const grid = options.nUp ? nUpGrid(type, orientation) : null;
  if (!grid)
    return panels.map(panel => ({
      id: panel.id,
      label: panel.label,
      width: panel.width,
      height: panel.height,
      placements: [{ panel: panel.id, x: 0, y: 0 }],
      folds: [],
      cuts: { x: [], y: [] },
    }));
  const { sheet, columns, rows, panelWidth, panelHeight } = grid;
  const offsetX = (sheet.width - columns * panelWidth) / 2;
  const offsetY = (sheet.height - rows * panelHeight) / 2;
  const cutsX = Array.from({ length: columns + 1 }, (_, index) => round(offsetX + index * panelWidth));
  const cutsY = Array.from({ length: rows + 1 }, (_, index) => round(offsetY + index * panelHeight));
  return panels.map((panel, side) => {
    const placements: SheetPlacement[] = [];
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const x = offsetX + column * panelWidth;
        placements.push({
          panel: panel.id,
          x: round(side === 0 ? x : sheet.width - x - panelWidth),
          y: round(offsetY + row * panelHeight),
        });
      }
    return {
      id: panel.id,
      label: panel.label,
      copies: columns * rows,
      width: sheet.width,
      height: sheet.height,
      placements,
      folds: [],
      cuts: { x: cutsX, y: cutsY },
    };
  });
}
const round = (value: number) => Math.round(value * 1000) / 1000;

/** The edge to turn over at in duplex printing, from the orientation of the printed sheet. */
export function duplexEdge(sheet: { width: number; height: number }): "long" | "short" {
  return sheet.width > sheet.height ? "short" : "long";
}

export interface PagePlacement {
  panel: string;
  /** Trimmed panel position on the PDF page, mm from the top-left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Area the panel content may fill: the panel plus bleed on its trimmed outer edges. */
  clip: { x: number; y: number; width: number; height: number };
}
export interface CropMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "cut" | "fold";
}
export interface PageLayout {
  sheet: string;
  label: string;
  copies?: number;
  width: number;
  height: number;
  /** Trim and bleed boxes, mm from the top-left page corner. */
  trim: { x: number; y: number; width: number; height: number };
  bleed: { x: number; y: number; width: number; height: number };
  placements: PagePlacement[];
  marks: CropMark[];
}

export interface ImpositionOptions extends SheetOptions {
  cropMarks?: boolean;
}

/**
 * PDF pages of the export. With `cropMarks` every page grows by bleed and a slug that carries crop and fold marks;
 * backgrounds then run 3 mm beyond each trimmed outer edge. Multi-up sheets mark their cuts at the paper edge instead.
 */
export function imposition(type: FlyerType, options: ImpositionOptions = {}): PageLayout[] {
  const panels = panelsFor(type, options.orientation);
  const multi = Boolean(options.nUp && nUpGrid(type, options.orientation));
  const marks = Boolean(options.cropMarks) && !multi;
  const margin = marks ? BLEED_MM + SLUG_MM : 0;
  const bleed = marks ? BLEED_MM : 0;
  return sheetsFor(type, options).map(sheet => {
    const placements = sheet.placements.map(placement => {
      const panel = panels.find(entry => entry.id === placement.panel)!;
      const x = margin + placement.x;
      const y = margin + placement.y;
      // On the back of a mirrored sheet a panel's left edge lands on the right; edges keep their kind either way,
      // because folded strips list each panel with the edges it has in its own position.
      const onSheet = sheetEdges(sheet, placement, panel);
      const left = onSheet.left === "trim" ? bleed : 0;
      const right = onSheet.right === "trim" ? bleed : 0;
      return {
        panel: panel.id,
        x,
        y,
        width: panel.width,
        height: panel.height,
        clip: { x: x - left, y: y - bleed, width: panel.width + left + right, height: panel.height + 2 * bleed },
      };
    });
    const trim = { x: margin, y: margin, width: sheet.width, height: sheet.height };
    const cropMarks: CropMark[] = [];
    if (marks) {
      const gap = 1,
        length = SLUG_MM - 2;
      const outer = bleed + gap;
      const left = trim.x,
        right = trim.x + trim.width,
        top = trim.y,
        bottom = trim.y + trim.height;
      for (const x of [left, right])
        for (const [y, dir] of [
          [top, -1],
          [bottom, 1],
        ] as const)
          cropMarks.push({ x1: x, y1: y + dir * outer, x2: x, y2: y + dir * (outer + length), kind: "cut" });
      for (const y of [top, bottom])
        for (const [x, dir] of [
          [left, -1],
          [right, 1],
        ] as const)
          cropMarks.push({ x1: x + dir * outer, y1: y, x2: x + dir * (outer + length), y2: y, kind: "cut" });
      for (const fold of sheet.folds)
        for (const [y, dir] of [
          [top, -1],
          [bottom, 1],
        ] as const)
          cropMarks.push({
            x1: left + fold,
            y1: y + dir * outer,
            x2: left + fold,
            y2: y + dir * (outer + length),
            kind: "fold",
          });
    } else if (multi) {
      const tick = 5;
      for (const x of sheet.cuts.x.slice(1, -1))
        cropMarks.push(
          { x1: x, y1: 0, x2: x, y2: tick, kind: "cut" },
          { x1: x, y1: sheet.height - tick, x2: x, y2: sheet.height, kind: "cut" },
        );
      for (const y of sheet.cuts.y.slice(1, -1))
        cropMarks.push(
          { x1: 0, y1: y, x2: tick, y2: y, kind: "cut" },
          { x1: sheet.width - tick, y1: y, x2: sheet.width, y2: y, kind: "cut" },
        );
    }
    return {
      sheet: sheet.id,
      label: sheet.label,
      copies: sheet.copies,
      width: sheet.width + 2 * margin,
      height: sheet.height + 2 * margin,
      trim,
      bleed: { x: margin - bleed, y: margin - bleed, width: sheet.width + 2 * bleed, height: sheet.height + 2 * bleed },
      placements,
      marks: cropMarks,
    };
  });
}

/** Edge kinds of a panel at its place on a sheet: outer sheet edges are trimmed, inner ones folded. */
function sheetEdges(
  sheet: SheetSpec,
  placement: SheetPlacement,
  panel: PanelSpec,
): { left: EdgeKind; right: EdgeKind } {
  const left =
    Math.abs(placement.x) < 0.01
      ? "trim"
      : sheet.folds.some(fold => Math.abs(fold - placement.x) < 0.01)
        ? "fold"
        : "trim";
  const right =
    Math.abs(placement.x + panel.width - sheet.width) < 0.01
      ? "trim"
      : sheet.folds.some(fold => Math.abs(fold - placement.x - panel.width) < 0.01)
        ? "fold"
        : "trim";
  return { left, right };
}

/** Short size label for lists and the creation dialog (folded formats: a German text the editor translates). */
export function sizeLabel(type: FlyerType, orientation: Orientation = "portrait", locale = "de-DE"): string {
  if (type === "wickelfalz" || type === "zickzack") return "A4 quer, gefalzt DIN lang";
  if (type === "klappkarte") return "A4 quer, gefalzt A5";
  const panel = panelsFor(type, orientation)[0];
  return formatMm(panel.width, panel.height, locale);
}

/** Printing advice for the download dialog. */
export function printAdvice(
  type: FlyerType,
  options: SheetOptions = {},
): { duplex: boolean; edge: "long" | "short"; paper: string; fold?: string } {
  const sheets = sheetsFor(type, options);
  const first = sheets[0];
  const duplex = sheets.length > 1;
  const paper =
    Math.abs(first.width - 297) < 1 || Math.abs(first.height - 297) < 1
      ? "A4"
      : formatMm(first.width, first.height, options.locale);
  const fold =
    type === "wickelfalz"
      ? "Zuerst die schmalere Innenklappe (97 mm) nach innen falzen, dann den Titel darüberlegen."
      : type === "zickzack"
        ? "Abwechselnd nach vorn und nach hinten falzen, sodass der Titel oben liegt."
        : type === "klappkarte"
          ? "Einmal in der Mitte falzen, sodass der Titel außen rechts liegt."
          : undefined;
  return { duplex, edge: duplexEdge(first), paper, fold };
}
