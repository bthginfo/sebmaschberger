// Smart guides of the editor, in the manner of Canva: while an element is moved or resized, its edges and centre snap
// to the page (edges, centre, safe margin, folds) and to the edges and centres of the other elements, and to gaps that
// already exist between its neighbours. The result says how far to correct the position and which guides to draw:
// lines from the moved element to the elements it lines up with (the page centre and margins across the whole page)
// and measures where gaps are equal. Millimetres throughout; the caller converts its screen-pixel threshold with the
// zoom, so snapping feels the same at every zoom level. Pure functions, shared by the canvas and the tests.

import type { Rect } from "./geometry";

export type Axis = "x" | "y";
export type GuideKind = "page" | "center" | "margin" | "fold" | "element";
/** Something to snap to: a vertical line at `value` (axis x) or a horizontal one (axis y). */
export interface SnapLine {
  value: number;
  kind: GuideKind;
  rect?: Rect;
}
/** A guide to draw. Axis x: a vertical line at x = `at` from y = `from` to y = `to`; axis y: a horizontal one. */
export interface GuideSegment {
  axis: Axis;
  at: number;
  from: number;
  to: number;
  kind: GuideKind;
}
/** An equal gap. Axis x: a horizontal measure from x = `from` to x = `to` at y = `at`; axis y: a vertical one. */
export interface GapMark {
  axis: Axis;
  from: number;
  to: number;
  at: number;
  size: number;
}
export interface SnapFeedback {
  dx: number;
  dy: number;
  guides: GuideSegment[];
  gaps: GapMark[];
}

export interface SnapScene {
  page: { w: number; h: number };
  margin: number;
  /** Which page edges are folds (folded flyers). They snap like edges and are drawn as folds. */
  folds?: { left?: boolean; right?: boolean };
  /** Bounding boxes of the other visible elements. */
  others: Rect[];
}
/** Neighbours in a row (axis x) or column (axis y) and the gap between them, precomputed for a drag. */
interface Gap {
  a: Rect;
  b: Rect;
  size: number;
  from: number;
  to: number;
}
export interface SnapIndex {
  page: { w: number; h: number };
  x: SnapLine[];
  y: SnapLine[];
  others: Rect[];
  gaps: Record<Axis, Gap[]>;
}

/** Two positions closer than this count as lined up (the document keeps 1/100 mm). */
export const GUIDE_EPSILON = 0.03;
/** Gaps narrower than this are touching elements, not spacing. */
const MIN_GAP = 0.2;
/** Snap distance in screen pixels, converted to millimetres with the zoom: fingers get a little more room. */
export const SNAP_PX = { mouse: 6, touch: 10 } as const;
export const snapThreshold = (zoom: number, touch: boolean) => (touch ? SNAP_PX.touch : SNAP_PX.mouse) / zoom;

const lo = (rect: Rect, axis: Axis) => (axis === "x" ? rect.x : rect.y);
const size = (rect: Rect, axis: Axis) => (axis === "x" ? rect.w : rect.h);
const hi = (rect: Rect, axis: Axis) => lo(rect, axis) + size(rect, axis);
const across = (axis: Axis): Axis => (axis === "x" ? "y" : "x");
const pageSize = (page: { w: number; h: number }, axis: Axis) => (axis === "x" ? page.w : page.h);
/** Whether two boxes share a stretch along `axis` (for axis y: they sit side by side in a row). */
const overlap = (a: Rect, b: Rect, axis: Axis) =>
  lo(a, axis) < hi(b, axis) - GUIDE_EPSILON && lo(b, axis) < hi(a, axis) - GUIDE_EPSILON;
const close = (a: number, b: number) => Math.abs(a - b) <= GUIDE_EPSILON;

/** Everything a drag snaps to, computed once when it starts. */
export function prepareSnapping(scene: SnapScene): SnapIndex {
  const { page, margin, folds = {}, others } = scene;
  const x: SnapLine[] = [
    { value: 0, kind: folds.left ? "fold" : "page" },
    { value: page.w / 2, kind: "center" },
    { value: page.w, kind: folds.right ? "fold" : "page" },
    { value: margin, kind: "margin" },
    { value: page.w - margin, kind: "margin" },
  ];
  const y: SnapLine[] = [
    { value: 0, kind: "page" },
    { value: page.h / 2, kind: "center" },
    { value: page.h, kind: "page" },
    { value: margin, kind: "margin" },
    { value: page.h - margin, kind: "margin" },
  ];
  for (const rect of others) {
    x.push(
      { value: rect.x, kind: "element", rect },
      { value: rect.x + rect.w / 2, kind: "element", rect },
      { value: rect.x + rect.w, kind: "element", rect },
    );
    y.push(
      { value: rect.y, kind: "element", rect },
      { value: rect.y + rect.h / 2, kind: "element", rect },
      { value: rect.y + rect.h, kind: "element", rect },
    );
  }
  return { page, x, y, others, gaps: { x: neighbourGaps(others, "x"), y: neighbourGaps(others, "y") } };
}

/**
 * For each element, the gap to its nearest neighbour after it in the same row (axis x) or column (axis y). A
 * neighbour that touches it means there is no gap.
 */
function neighbourGaps(rects: Rect[], axis: Axis): Gap[] {
  const gaps: Gap[] = [];
  const side = across(axis);
  for (const a of rects) {
    let best: Rect | null = null;
    for (const b of rects) {
      if (b === a || !overlap(a, b, side) || lo(b, axis) < hi(a, axis) - GUIDE_EPSILON) continue;
      if (!best || lo(b, axis) < lo(best, axis)) best = b;
    }
    const gap = best ? lo(best, axis) - hi(a, axis) : 0;
    if (best && gap >= MIN_GAP)
      gaps.push({
        a,
        b: best,
        size: gap,
        from: Math.max(lo(a, side), lo(best, side)),
        to: Math.min(hi(a, side), hi(best, side)),
      });
  }
  return gaps;
}

/** Smallest correction that brings one of `values` within `threshold` of a line. */
function nearest(values: number[], lines: SnapLine[], threshold: number): number | null {
  let best: number | null = null;
  for (const value of values)
    for (const line of lines) {
      const delta = line.value - value;
      if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best))) best = delta;
    }
  return best;
}

/**
 * The elements beside `box` in its row (axis x) or column (axis y): the closest one before it and after it, if there
 * is a gap between them (a touching neighbour hides the ones behind it).
 */
function neighbours(index: SnapIndex, box: Rect, axis: Axis): { before?: Rect; after?: Rect } {
  const side = across(axis);
  let before: Rect | undefined;
  let after: Rect | undefined;
  for (const rect of index.others) {
    if (!overlap(rect, box, side)) continue;
    if (hi(rect, axis) <= lo(box, axis) + GUIDE_EPSILON && (!before || hi(rect, axis) > hi(before, axis)))
      before = rect;
    if (lo(rect, axis) >= hi(box, axis) - GUIDE_EPSILON && (!after || lo(rect, axis) < lo(after, axis))) after = rect;
  }
  return {
    before: before && lo(box, axis) - hi(before, axis) >= MIN_GAP ? before : undefined,
    after: after && lo(after, axis) - hi(box, axis) >= MIN_GAP ? after : undefined,
  };
}

/**
 * Gaps between other elements in the row (or column) of `box`. A gap that `box` sits in or touches is left out: it is
 * no longer a gap of its own (e.g. the box placed on the edge of a background shape below the same text).
 */
function rowGaps(index: SnapIndex, box: Rect, axis: Axis): Gap[] {
  const side = across(axis);
  return index.gaps[axis].filter(
    gap =>
      gap.from < hi(box, side) - GUIDE_EPSILON &&
      lo(box, side) < gap.to - GUIDE_EPSILON &&
      !(
        lo(box, axis) <= lo(gap.b, axis) + GUIDE_EPSILON &&
        hi(box, axis) >= hi(gap.a, axis) - GUIDE_EPSILON &&
        overlap(box, gap.a, side) &&
        overlap(box, gap.b, side)
      ),
  );
}

/** Corrections that make the gap to a neighbour equal to an existing gap, or centre `box` between its neighbours. */
function spacingDelta(index: SnapIndex, box: Rect, axis: Axis, threshold: number): number | null {
  const { before, after } = neighbours(index, box, axis);
  if (!before && !after) return null;
  const sizes = rowGaps(index, box, axis).map(gap => gap.size);
  const targets: number[] = [];
  if (before) for (const gap of sizes) targets.push(hi(before, axis) + gap);
  if (after) for (const gap of sizes) targets.push(lo(after, axis) - gap - size(box, axis));
  if (before && after) {
    const start = (hi(before, axis) + lo(after, axis) - size(box, axis)) / 2;
    if (start - hi(before, axis) >= MIN_GAP) targets.push(start);
  }
  let best: number | null = null;
  for (const target of targets) {
    const delta = target - lo(box, axis);
    if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best))) best = delta;
  }
  return best;
}

const shift = (box: Rect, dx: number, dy: number): Rect => ({ x: box.x + dx, y: box.y + dy, w: box.w, h: box.h });
const edges = (box: Rect, axis: Axis) => [lo(box, axis), lo(box, axis) + size(box, axis) / 2, hi(box, axis)];

/**
 * Snaps a moved box (the bounding box of the selection at its new place). Edges and centre snap to the nearest line
 * within `threshold`; equal spacing competes on the same terms, lines win a tie. Returns the correction and the
 * guides of the snapped position.
 */
export function snapMove(
  index: SnapIndex,
  box: Rect,
  threshold: number,
  axes: { x?: boolean; y?: boolean } = {},
): SnapFeedback {
  const correction = (axis: Axis) => {
    const line = nearest(edges(box, axis), index[axis], threshold);
    const spacing = spacingDelta(index, box, axis, threshold);
    if (line === null) return spacing ?? 0;
    return spacing !== null && Math.abs(spacing) < Math.abs(line) - 1e-9 ? spacing : line;
  };
  const dx = axes.x === false ? 0 : correction("x");
  const dy = axes.y === false ? 0 : correction("y");
  return { dx, dy, ...moveGuides(index, shift(box, dx, dy)) };
}

/** Guides and equal gaps of a box at its final place (also used without snapping, e.g. after rounding). */
export function moveGuides(index: SnapIndex, box: Rect): { guides: GuideSegment[]; gaps: GapMark[] } {
  return {
    guides: [...alignedGuides(index, box, "x", edges(box, "x")), ...alignedGuides(index, box, "y", edges(box, "y"))],
    gaps: [...equalGaps(index, box, "x"), ...equalGaps(index, box, "y")],
  };
}

/**
 * Lines through the given positions of `box` that something else lines up with. Page lines (edges, centre, margin,
 * folds) span the page; lines to elements run from the box to the farthest element on that line.
 */
export function alignedGuides(index: SnapIndex, box: Rect, axis: Axis, values: number[]): GuideSegment[] {
  const side = across(axis);
  const result: GuideSegment[] = [];
  const seen: number[] = [];
  for (const value of values) {
    if (seen.some(entry => close(entry, value))) continue;
    seen.push(value);
    const matches = index[axis].filter(line => close(line.value, value));
    if (!matches.length) continue;
    const page = matches.find(line => line.kind !== "element");
    if (page) {
      result.push({ axis, at: page.value, from: 0, to: pageSize(index.page, side), kind: page.kind });
      continue;
    }
    let from = lo(box, side);
    let to = hi(box, side);
    for (const line of matches)
      if (line.rect) {
        from = Math.min(from, lo(line.rect, side));
        to = Math.max(to, hi(line.rect, side));
      }
    result.push({ axis, at: matches[0].value, from, to, kind: "element" });
  }
  return result;
}

/** Measures for the gaps that `box` shares with its neighbours: equal on both sides, or equal to a gap nearby. */
export function equalGaps(index: SnapIndex, box: Rect, axis: Axis): GapMark[] {
  const side = across(axis);
  const marks: GapMark[] = [];
  const mark = (a: Rect, b: Rect, gap: number) => {
    const at = (Math.max(lo(a, side), lo(b, side)) + Math.min(hi(a, side), hi(b, side))) / 2;
    const from = hi(a, axis);
    const to = lo(b, axis);
    if (!marks.some(entry => close(entry.from, from) && close(entry.to, to) && close(entry.at, at)))
      marks.push({ axis, from, to, at, size: gap });
  };
  const { before, after } = neighbours(index, box, axis);
  const gapBefore = before ? lo(box, axis) - hi(before, axis) : null;
  const gapAfter = after ? lo(after, axis) - hi(box, axis) : null;
  if (before && after && gapBefore !== null && gapAfter !== null && close(gapBefore, gapAfter)) {
    mark(before, box, gapBefore);
    mark(box, after, gapAfter);
  }
  const gaps = rowGaps(index, box, axis);
  for (const [neighbour, gap, first] of [
    [before, gapBefore, true],
    [after, gapAfter, false],
  ] as const) {
    if (!neighbour || gap === null) continue;
    const same = gaps.filter(entry => close(entry.size, gap));
    if (!same.length) continue;
    if (first) mark(neighbour, box, gap);
    else mark(box, neighbour, gap);
    for (const entry of same) mark(entry.a, entry.b, entry.size);
  }
  return marks;
}

/**
 * Snaps the edges a resize moves: `x` and `y` give the position of the moving left/right and top/bottom edge.
 * `null` means that edge found nothing within `threshold`.
 */
export function snapEdges(
  index: SnapIndex,
  moving: { x?: number; y?: number },
  threshold: number,
): { dx: number | null; dy: number | null } {
  return {
    dx: moving.x === undefined ? null : nearest([moving.x], index.x, threshold),
    dy: moving.y === undefined ? null : nearest([moving.y], index.y, threshold),
  };
}

/** Guides through the moving edges of a resized box. */
export function edgeGuides(index: SnapIndex, box: Rect, moving: { x?: number; y?: number }): GuideSegment[] {
  return [
    ...(moving.x === undefined ? [] : alignedGuides(index, box, "x", [moving.x])),
    ...(moving.y === undefined ? [] : alignedGuides(index, box, "y", [moving.y])),
  ];
}
