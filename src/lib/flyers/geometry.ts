// Geometry of the editor and the PDF: image crops, bounding boxes, alignment, distribution and rotation snapping.
// Millimetres throughout. Snapping while dragging lives in snapping.ts.

import type { FlyerElement, ImageCrop } from "./schema";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Part of an image shown in a frame: the image covers the frame at zoom 1 (like object-fit: cover) and is enlarged by
 * `zoom`; `crop.x`/`crop.y` place the centre of the visible part, kept inside the image. Returns source pixels.
 */
export function visibleSource(
  natural: { w: number; h: number },
  crop: ImageCrop,
  frame: { w: number; h: number },
): { sx: number; sy: number; sw: number; sh: number; scale: number } {
  const cover = Math.max(frame.w / natural.w, frame.h / natural.h);
  const scale = cover * Math.max(1, crop.zoom); // mm per source pixel
  const sw = Math.min(natural.w, frame.w / scale);
  const sh = Math.min(natural.h, frame.h / scale);
  const sx = clamp(crop.x * natural.w - sw / 2, 0, natural.w - sw);
  const sy = clamp(crop.y * natural.h - sh / 2, 0, natural.h - sh);
  return { sx, sy, sw, sh, scale };
}

/** Crop that shows the same image detail after the frame changed its size, as far as the image allows. */
export function cropForFrame(crop: ImageCrop): ImageCrop {
  return { zoom: clamp(crop.zoom, 1, 10), x: clamp(crop.x, 0, 1), y: clamp(crop.y, 0, 1) };
}

/** Moves the visible part by a distance in millimetres on the page. */
export function panCrop(
  natural: { w: number; h: number },
  crop: ImageCrop,
  frame: { w: number; h: number },
  dxMm: number,
  dyMm: number,
): ImageCrop {
  const { sw, sh, scale } = visibleSource(natural, crop, frame);
  const cx = clamp(crop.x * natural.w - dxMm / scale, sw / 2, natural.w - sw / 2);
  const cy = clamp(crop.y * natural.h - dyMm / scale, sh / 2, natural.h - sh / 2);
  return { ...crop, x: cx / natural.w, y: cy / natural.h };
}

/** Axis-aligned bounding box of a possibly rotated element. */
export function bounds(element: Pick<FlyerElement, "x" | "y" | "w" | "h" | "rotation">): Rect {
  if (!element.rotation) return { x: element.x, y: element.y, w: element.w, h: element.h };
  const angle = (element.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const w = element.w * cos + element.h * sin;
  const h = element.w * sin + element.h * cos;
  const cx = element.x + element.w / 2;
  const cy = element.y + element.h / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}
export function union(rects: Rect[]): Rect {
  const x = Math.min(...rects.map(rect => rect.x));
  const y = Math.min(...rects.map(rect => rect.y));
  return {
    x,
    y,
    w: Math.max(...rects.map(rect => rect.x + rect.w)) - x,
    h: Math.max(...rects.map(rect => rect.y + rect.h)) - y,
  };
}
export const intersects = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
/** What an alignment refers to: the selection's own bounding box ("Aneinander") or the page ("An der Seite"). */
export type AlignTarget = "selection" | "page";

/**
 * Aligns a selection. Locked elements never move. Against the page, the movable elements move together as one block
 * (a single element simply lines up with the page edge or centre). Against the selection, each movable element lines
 * up with the bounding box of the selection, or with its locked elements if there are any: they cannot move, so they
 * are the anchor (like the key object of a layout program). Returns the new top-left positions that change, by id.
 */
export function alignElements(
  elements: FlyerElement[],
  mode: AlignMode,
  panel: { w: number; h: number },
  target: AlignTarget = elements.length > 1 ? "selection" : "page",
): Record<string, { x: number; y: number }> {
  const movable = elements.filter(element => !element.locked);
  if (!movable.length) return {};
  const offset = (box: Rect, frame: Rect) => ({
    dx:
      mode === "left"
        ? frame.x - box.x
        : mode === "center"
          ? frame.x + frame.w / 2 - (box.x + box.w / 2)
          : mode === "right"
            ? frame.x + frame.w - (box.x + box.w)
            : 0,
    dy:
      mode === "top"
        ? frame.y - box.y
        : mode === "middle"
          ? frame.y + frame.h / 2 - (box.y + box.h / 2)
          : mode === "bottom"
            ? frame.y + frame.h - (box.y + box.h)
            : 0,
  });
  if (target === "page" || elements.length < 2) {
    const { dx, dy } = offset(union(movable.map(bounds)), { x: 0, y: 0, w: panel.w, h: panel.h });
    return moved(movable, () => ({ dx, dy }));
  }
  const anchors = elements.filter(element => element.locked);
  const frame = union((anchors.length ? anchors : elements).map(bounds));
  return moved(movable, element => offset(bounds(element), frame));
}

/** Centres the movable elements of a selection on the page in both directions, as one block. */
export function centerOnPage(
  elements: FlyerElement[],
  panel: { w: number; h: number },
): Record<string, { x: number; y: number }> {
  const movable = elements.filter(element => !element.locked);
  if (!movable.length) return {};
  const box = union(movable.map(bounds));
  const dx = panel.w / 2 - (box.x + box.w / 2);
  const dy = panel.h / 2 - (box.y + box.h / 2);
  return moved(movable, () => ({ dx, dy }));
}

/** New positions for elements that actually move (by more than 1/200 mm). */
function moved(
  elements: FlyerElement[],
  delta: (element: FlyerElement) => { dx: number; dy: number },
): Record<string, { x: number; y: number }> {
  const result: Record<string, { x: number; y: number }> = {};
  for (const element of elements) {
    const { dx, dy } = delta(element);
    const x = round(element.x + dx);
    const y = round(element.y + dy);
    if (Math.abs(x - element.x) > 0.005 || Math.abs(y - element.y) > 0.005) result[element.id] = { x, y };
  }
  return result;
}

/**
 * Distributes three or more elements with equal gaps between them; the first and last stay where they are. Locked
 * elements stay put: they may be the first or last, otherwise only the movable elements are distributed.
 */
export function distributeElements(
  elements: FlyerElement[],
  axis: "horizontal" | "vertical",
): Record<string, { x: number; y: number }> {
  const all = spread(elements, axis);
  if (!elements.some(element => element.locked && all[element.id])) return all;
  return spread(
    elements.filter(element => !element.locked),
    axis,
  );
}
function spread(elements: FlyerElement[], axis: "horizontal" | "vertical"): Record<string, { x: number; y: number }> {
  if (elements.length < 3) return {};
  const key = axis === "horizontal" ? "x" : "y";
  const size = axis === "horizontal" ? "w" : "h";
  const sorted = [...elements].sort((a, b) => bounds(a)[key] - bounds(b)[key]);
  const boxes = sorted.map(bounds);
  const total = boxes.reduce((sum, box) => sum + box[size], 0);
  const start = boxes[0][key];
  const end = boxes.at(-1)![key] + boxes.at(-1)![size];
  const gap = (end - start - total) / (sorted.length - 1);
  let cursor = start;
  const deltas = new Map<string, number>();
  sorted.forEach((element, index) => {
    deltas.set(element.id, cursor - boxes[index][key]);
    cursor += boxes[index][size] + gap;
  });
  return moved(sorted, element => ({
    dx: axis === "horizontal" ? deltas.get(element.id)! : 0,
    dy: axis === "vertical" ? deltas.get(element.id)! : 0,
  }));
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Rotation snaps to right angles within 3° and, with Shift, to 15° steps. */
export function snapRotation(degrees: number, steps: boolean): number {
  let value = (((degrees % 360) + 540) % 360) - 180;
  if (steps) value = Math.round(value / 15) * 15;
  else for (const right of [-180, -90, 0, 90, 180]) if (Math.abs(value - right) < 3) value = right;
  return value === -180 ? 180 : Math.round(value * 10) / 10;
}
