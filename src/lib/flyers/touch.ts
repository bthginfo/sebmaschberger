// Touch editing on phones and tablets: pinch zoom around the fingers, taps, revealing an element above the keyboard or
// a sheet, and the quick actions of the context bar. Pure functions shared by the editor and the tests.

import type { Alignment, FlyerElement } from "./schema";
import { SHAPE_INFO, isLineShape, isStrokeShape, type ShapeKind } from "./shapes";

export interface Point {
  x: number;
  y: number;
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Zoom while pinching: the zoom at the start times how far the fingers spread, kept within the limits. */
export function pinchZoom(
  startZoom: number,
  startDistance: number,
  currentDistance: number,
  limits: { min: number; max: number },
): number {
  const factor = startDistance > 0 ? currentDistance / startDistance : 1;
  return Math.round(clamp(startZoom * factor, limits.min, limits.max) * 1000) / 1000;
}

/** The point on the paper (mm) under a screen point, given the paper's top-left corner on screen and the zoom (px/mm). */
export function paperPoint(screen: Point, paperOrigin: Point, zoom: number): Point {
  return { x: (screen.x - paperOrigin.x) / zoom, y: (screen.y - paperOrigin.y) / zoom };
}

/**
 * Scroll offsets that put the paper point `anchor` (mm) under the screen point `target`, after the paper's top-left
 * corner landed at `paperOrigin` with the new zoom. Pinching keeps the spot between the fingers in place and moves it
 * along when both fingers move, so one gesture zooms and pans.
 */
export function anchoredScroll(
  scroll: { left: number; top: number },
  paperOrigin: Point,
  zoom: number,
  anchor: Point,
  target: Point,
): { left: number; top: number } {
  return {
    left: scroll.left + paperOrigin.x + anchor.x * zoom - target.x,
    top: scroll.top + paperOrigin.y + anchor.y * zoom - target.y,
  };
}

/** After a pinch, a zoom within 4 % of "fit to screen" returns to fitting, so the page follows later size changes. */
export const snapsToFit = (zoom: number, fit: number) => Math.abs(zoom - fit) <= fit * 0.04;

/** How far a finger may travel and still count as a tap, in screen pixels. A mouse uses 3 px. */
export const TAP_SLOP = 8;
export const isTap = (start: Point, end: Point, slop = TAP_SLOP) => distance(start, end) <= slop;

export interface TapRecord extends Point {
  time: number;
  target: string;
}
/** A second tap on the same element within 350 ms and 24 px. */
export function isDoubleTap(previous: TapRecord | null, current: TapRecord): boolean {
  return Boolean(
    previous &&
    previous.target === current.target &&
    current.time - previous.time <= 350 &&
    distance(previous, current) <= 24,
  );
}

/**
 * Vertical scroll needed to show `box` between `view.top` and `view.bottom` (screen pixels, with a margin). A box taller
 * than the view is aligned at its top, where the reader starts.
 */
export function revealDelta(
  box: { top: number; bottom: number },
  view: { top: number; bottom: number },
  margin = 12,
): number {
  const top = view.top + margin;
  const bottom = view.bottom - margin;
  if (box.bottom - box.top > bottom - top) return box.top - top;
  if (box.top < top) return box.top - top;
  if (box.bottom > bottom) return box.bottom - bottom;
  return 0;
}

/**
 * How far the bottom bar has to move up so it sits on the on-screen keyboard: the distance from the bottom of the
 * editor (layout viewport coordinates) to the bottom of the visible part of the page. 0 without keyboard, and while the
 * page itself is zoomed in, where the bar stays put like every other fixed part of the page.
 */
export function keyboardLift(
  bottom: number,
  viewport: { height: number; offsetTop: number; scale: number } | null,
): number {
  if (!viewport || Math.abs(viewport.scale - 1) > 0.01) return 0;
  const lift = Math.round(bottom - (viewport.offsetTop + viewport.height));
  return lift > 60 ? lift : 0; // browser bars that slide in and out are not a keyboard
}

/** Type sizes of the − and + buttons, in points. Sizes in between step to the next one in the list. */
export const FONT_STEPS = [
  6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 56, 64, 72, 84, 96, 120, 144, 180, 220, 280, 340, 400,
] as const;
export function stepFontSize(size: number, direction: 1 | -1): number {
  if (direction > 0) return FONT_STEPS.find(step => step > size + 0.01) ?? 400;
  return [...FONT_STEPS].reverse().find(step => step < size - 0.01) ?? 4;
}

/** The alignment button cycles left → centre → right → justified. */
export function nextAlignment(current: Alignment | undefined): Alignment {
  const order: Alignment[] = ["left", "center", "right", "justify"];
  return order[(order.indexOf(current ?? "justify") + 1) % order.length];
}

export type ContextAction =
  | "edit"
  | "font"
  | "color"
  | "align"
  | "bold"
  | "italic"
  | "underline"
  | "list"
  | "replace"
  | "crop"
  | "radius"
  | "fill"
  | "stroke"
  | "ends"
  | "icon"
  | "qr"
  | "logo"
  | "colors"
  | "style"
  | "fillPage"
  | "toBack"
  | "position"
  | "select"
  | "duplicate"
  | "lock"
  | "delete"
  | "more";

const COMMON: ContextAction[] = ["position", "select", "duplicate", "lock", "delete", "more"];

/**
 * Actions of the context bar for the current selection, in the order shown. Each element type puts its most used
 * changes first; "Position" (aligning, centring, distributing and the layer order in one panel), "Mehrere" (further
 * taps add to the selection), duplicating, locking, deleting and "more" (the full properties) follow for every selection. A locked selection offers only unlocking and
 * the properties, like a locked layer in a layout program. While a text is being typed, the bar carries its formatting.
 */
export interface Selectable {
  type: FlyerElement["type"];
  locked?: boolean;
  shape?: string;
  graphic?: string;
}
/** `canFillPage`: whether "Seite füllen" fits a graphic (not for graphics with fixed proportions). */
export function contextActions(
  selected: readonly Selectable[],
  editingText = false,
  canFillPage: (graphic: string) => boolean = () => true,
): ContextAction[] {
  if (editingText) return ["bold", "italic", "underline", "font", "color", "align", "list"];
  if (!selected.length) return [];
  if (selected.every(element => element.locked)) return ["lock", "more"];
  const types = new Set(selected.map(element => element.type));
  const type = types.size === 1 ? selected[0].type : null;
  const single = selected.length === 1;
  let own: ContextAction[] = [];
  if (type === "text") own = single ? ["edit", "font", "color", "align", "bold"] : ["font", "color", "align", "bold"];
  else if (type === "image" && single) own = ["replace", "crop", "radius"];
  else if (type === "shape") {
    // Lines and curves: stroke, then arrowheads and ends; the wave: its stroke; areas: fill, outline, corners.
    const kinds = selected.map(element => element.shape as ShapeKind);
    if (kinds.every(isLineShape)) own = ["stroke", "ends"];
    else if (kinds.every(isStrokeShape)) own = ["stroke"];
    else own = single && SHAPE_INFO[kinds[0]]?.radius ? ["fill", "stroke", "radius"] : ["fill", "stroke"];
  } else if (type === "icon" && single) own = ["icon", "color", "stroke"];
  else if (type === "qr" && single) own = ["qr", "color"];
  else if (type === "logo" && single) own = ["logo"];
  // Graphics: colours, then opacity, mirroring and stroke ("Stil"), then the two quick actions for backgrounds.
  else if (type === "graphic" && single)
    own = ["colors", "style", ...(canFillPage(selected[0].graphic ?? "") ? ["fillPage" as const] : []), "toBack"];
  return [...own, ...COMMON];
}
