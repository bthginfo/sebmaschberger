"use client";

// The work surface: one panel at its real proportions, with safe margin, folds, selection handles, snapping guides,
// marquee selection and image cropping. Positions are millimetres; the paper is laid out at 8 px/mm and zoomed by
// a CSS transform, so text wraps the same at every zoom level.
//
// Touch: a finger on an element selects and drags it, on the empty desk it scrolls the view and a tap clears the
// selection. Two fingers zoom around their midpoint and pan. Locked elements let the view scroll, a tap selects them.
//
// Smart guides (snapping.ts): what a drag snaps to is computed once when it starts; pointer moves are applied once per
// frame. Lines show what the moved element lines up with, measures show equal gaps. Alt (Option) moves freely.
//
// Lines and curves (shapes.ts) have handles on their end points instead of a frame: an end snaps to the guides, with
// Shift the line turns in 15° steps. A curve's middle handle bends it; near the straight line it snaps straight.

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { PanelSpec } from "@/lib/flyers/formats";
import {
  bounds,
  clamp,
  intersects,
  panCrop,
  snapRotation,
  union,
  visibleSource,
  type Rect,
} from "@/lib/flyers/geometry";
import {
  edgeGuides,
  prepareSnapping,
  snapEdges,
  snapMove,
  snapThreshold,
  type GapMark,
  type GuideSegment,
  type SnapIndex,
} from "@/lib/flyers/snapping";
import { scaleTextSizes } from "@/lib/flyers/rich-text";
import {
  SHAPE_INFO,
  constrainAngle,
  isLineShape,
  lineFrame,
  lineMeasure,
  linePageGeometry,
  midpoint as lineMiddle,
  moveLinePoint,
  type LinePoint,
} from "@/lib/flyers/shapes";
import {
  TAP_SLOP,
  anchoredScroll,
  distance,
  isDoubleTap,
  isTap,
  midpoint,
  paperPoint,
  pinchZoom,
  type Point,
  type TapRecord,
} from "@/lib/flyers/touch";
import type { FlyerElement, FlyerPanel, ImageCrop, Paragraph, ShapeElement, TextElement } from "@/lib/flyers/schema";
import { EDITOR_PX_PER_MM as S, SAFE_MARGIN_MM, formatMm, roundMm } from "@/lib/flyers/units";
import { graphicKeepsAspect, graphicLabel, type GraphicCatalog } from "@/lib/flyers/graphics";
import { ElementContent, PanelBackground, elementBoxStyle } from "./element-view";
import { useGraphicCatalog } from "./graphic-view";
import { TextEditor, type FormatCommand, type TextSelectionState } from "./text-editor";
import type { RunPatch } from "@/lib/flyers/rich-text";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export type ElementUpdates = Record<string, Partial<FlyerElement>>;
type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

interface Session {
  kind: "move" | "resize" | "rotate" | "marquee" | "crop" | "point";
  /** Which handle of a line or curve is dragged. */
  point?: LinePoint;
  pointer: number;
  startX: number;
  startY: number;
  moved: boolean;
  originals: FlyerElement[];
  handle?: Handle;
  key: string;
  additive?: boolean;
  clickedId?: string;
  wasSelected?: boolean;
  clientX: number;
  clientY: number;
  touch: boolean;
  /** Selection before the finger landed, restored when the touch turns into a pinch. */
  previous?: string[];
  /** What moving or resizing snaps to, computed when the drag starts. */
  snap?: SnapIndex;
  /** The latest pointer position and modifier keys, applied on the next frame. */
  last?: { clientX: number; clientY: number; altKey: boolean; shiftKey: boolean };
}
interface Feedback {
  guides: GuideSegment[];
  gaps: GapMark[];
}

export interface CanvasProps {
  panel: FlyerPanel;
  spec: PanelSpec;
  zoom: number; // screen px per mm
  selection: string[];
  editingId: string | null;
  cropId: string | null;
  showGuides: boolean;
  /** Space around the paper in screen pixels. */
  pad?: number;
  /** Extra room below the paper while a sheet or the keyboard covers the lower part of the view. */
  extraBottom?: number;
  /** Larger touch targets: small elements keep fewer handles so their middle stays free for dragging. */
  coarse?: boolean;
  /** "Mehrere auswählen" (touch bar): a tap adds an element to the selection or takes it out, like Shift-click. */
  addMode?: boolean;
  zoomLimits: { min: number; max: number };
  editInitial: { x: number; y: number } | "all" | "end";
  textSelection: TextSelectionState | null;
  pendingStyle: RunPatch | null;
  onSelect: (ids: string[]) => void;
  onChange: (updates: ElementUpdates, key: string) => void;
  onAutoHeight: (heights: Record<string, number>) => void;
  onEdit: (id: string, initial: { x: number; y: number } | "all" | "end") => void;
  onStopEdit: () => void;
  onCrop: (id: string | null) => void;
  onTextChange: (id: string, paragraphs: Paragraph[], kind: "typing" | "structure") => void;
  onTextSelection: (selection: TextSelectionState) => void;
  onPendingUsed: () => void;
  onFormat: (command: FormatCommand) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomStep: (direction: 1 | -1, focus?: { x: number; y: number }) => void;
  /** Pinch zoom; `done` when the fingers lift. */
  onZoom: (zoom: number, done: boolean) => void;
  stageRef: React.RefObject<HTMLDivElement | null>;
}

const PAD = 56;
const MOUSE_SLOP = 3;
const keepsAspect = (element: FlyerElement) =>
  element.type === "qr" ||
  element.type === "icon" ||
  element.type === "logo" ||
  (element.type === "graphic" && graphicKeepsAspect(element.graphic));
/** Elements that take the pointer only along what is drawn: lines, curves, the wave and thin graphics (frames, underlines). */
const thinElement = (element: FlyerElement, catalog: GraphicCatalog | null) =>
  (element.type === "shape" && SHAPE_INFO[element.shape]?.nature !== "area") ||
  (element.type === "graphic" && Boolean(catalog?.get(element.graphic)?.thin));
/** Lines and curves: dragged at their end points, never resized by a frame or rotated by a handle. */
const isLine = (element: FlyerElement): element is ShapeElement =>
  element.type === "shape" && isLineShape(element.shape);
function shapeLabel(element: ShapeElement): string {
  const heads = [element.arrowStart, element.arrowEnd].filter(head => head && head !== "none").length;
  if (element.shape === "rect" && element.radius) return "Abgerundetes Rechteck";
  if (element.shape === "line" && heads) return heads === 2 ? "Doppelpfeil" : "Pfeil";
  if (element.shape === "curve" && heads) return "Kurvenpfeil";
  return SHAPE_INFO[element.shape]?.label ?? "Form";
}
/** German label of an element (translated by the caller with t); graphics carry their own name in both languages. */
const elementLabel = (element: FlyerElement, language: "de" | "en" = "de") =>
  element.type === "shape"
    ? shapeLabel(element)
    : element.type === "graphic"
      ? graphicLabel(element.graphic, language)
      : ({ text: "Textfeld", image: "Bild", logo: "Logo", qr: "QR-Code", icon: "Symbol" } as Record<string, string>)[
          element.type
        ];
export { elementLabel };

export function Canvas(props: CanvasProps) {
  const { t, locale } = useFlyerText();
  const formatNumber = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  const {
    panel,
    spec,
    zoom,
    selection,
    editingId,
    cropId,
    showGuides,
    pad = PAD,
    extraBottom = 0,
    coarse = false,
  } = props;
  const paperRef = useRef<HTMLDivElement>(null);
  const session = useRef<Session | null>(null);
  /** A finger that may turn into a tap (empty desk or a locked element); cleared when the view scrolls. */
  const tap = useRef<(Point & { pointer: number; target: string | null }) | null>(null);
  const lastTap = useRef<TapRecord | null>(null);
  const touches = useRef(new Set<number>());
  const pinching = useRef(false);
  const anchor = useRef<{ point: Point; target: Point } | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const frame = useRef(0);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [badge, setBadge] = useState<string | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const scale = zoom / S;
  const selected = panel.elements.filter(element => selection.includes(element.id));
  const single = selected.length === 1 ? selected[0] : null;
  // Re-render once the graphics catalog arrives: thin graphics take the pointer only on their lines.
  const graphics = useGraphicCatalog(panel.elements.some(element => element.type === "graphic"));

  // Text boxes grow with their content: report heights that changed after layout.
  useLayoutEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    const heights: Record<string, number> = {};
    paper.querySelectorAll<HTMLElement>("[data-text-id]").forEach(node => {
      const id = node.dataset.textId!;
      const element = panel.elements.find(entry => entry.id === id);
      const height = roundMm(node.offsetHeight / S);
      if (element && height > 0 && Math.abs(element.h - height) > 0.05) heights[id] = height;
    });
    if (Object.keys(heights).length) props.onAutoHeight(heights);
  });

  function pointFromEvent(event: { clientX: number; clientY: number }) {
    const rect = paperRef.current!.getBoundingClientRect();
    const current = latest.current.zoom;
    return { x: (event.clientX - rect.left) / current, y: (event.clientY - rect.top) / current };
  }

  function startSession(
    event: ReactPointerEvent,
    base: Omit<Session, "pointer" | "startX" | "startY" | "moved" | "key" | "clientX" | "clientY" | "touch">,
  ) {
    const point = pointFromEvent(event);
    // Snap lines and the gaps between neighbours are computed once per drag: the other visible elements stay put.
    let snap: SnapIndex | undefined;
    if (base.kind === "move" || base.kind === "resize" || base.kind === "point") {
      const moving = new Set(base.originals.map(original => original.id));
      const others = latest.current.panel.elements
        .filter(element => !element.hidden && !moving.has(element.id))
        .map(bounds);
      snap = prepareSnapping({
        page: { w: spec.width, h: spec.height },
        margin: SAFE_MARGIN_MM,
        folds: { left: spec.edges.left === "fold", right: spec.edges.right === "fold" },
        others,
      });
    }
    session.current = {
      ...base,
      snap,
      pointer: event.pointerId,
      startX: point.x,
      startY: point.y,
      moved: false,
      key: `${base.kind}-${Date.now()}`,
      clientX: event.clientX,
      clientY: event.clientY,
      touch: event.pointerType === "touch",
    };
    // Safari throws when the pointer is no longer active (a very short tap); the drag then simply ends.
    try {
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    } catch {
      /* pointer already released */
    }
  }

  /** Ends a drag that a second finger interrupted: the elements go back where they were, the selection as it was. */
  function cancelSession() {
    const current = session.current;
    if (!current) return;
    session.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setFeedback(null);
    setMarquee(null);
    setBadge(null);
    if (current.moved && current.kind !== "marquee" && current.originals.length)
      latest.current.onChange(
        Object.fromEntries(current.originals.map(original => [original.id, original])),
        current.key,
      );
    if (current.previous) latest.current.onSelect(current.previous);
  }
  const cancelRef = useRef(cancelSession);
  cancelRef.current = cancelSession;

  function onElementPointerDown(event: ReactPointerEvent, element: FlyerElement) {
    if (event.button !== 0 || pinching.current) return;
    const { selection: current, editingId: editing, cropId: crop } = latest.current;
    if (editing === element.id) return;
    // A locked element lets the finger scroll the view; lifting it again without moving selects the element.
    if (event.pointerType === "touch" && element.locked && crop !== element.id) {
      tap.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, target: element.id };
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    latest.current.stageRef.current?.focus({ preventScroll: true });
    if (editing) latest.current.onStopEdit();
    if (crop && crop !== element.id) latest.current.onCrop(null);
    if (crop === element.id) {
      startSession(event, { kind: "crop", originals: [element] });
      return;
    }
    const wasSelected = current.includes(element.id);
    const toggle = event.shiftKey || event.metaKey || Boolean(latest.current.addMode);
    let ids = current;
    if (toggle) ids = wasSelected ? current.filter(id => id !== element.id) : [...current, element.id];
    else if (!wasSelected) ids = [element.id];
    if (ids !== current) latest.current.onSelect(ids);
    const movable = ids
      .map(id => panel.elements.find(entry => entry.id === id))
      .filter((entry): entry is FlyerElement => Boolean(entry && !entry.locked));
    startSession(event, {
      kind: "move",
      originals: movable,
      clickedId: element.id,
      wasSelected: wasSelected && !toggle,
      previous: event.pointerType === "touch" && ids !== current ? current : undefined,
    });
  }

  function onBackgroundPointerDown(event: ReactPointerEvent) {
    if (event.button !== 0) return;
    if (event.pointerType === "touch") {
      // One finger on the desk scrolls the view (no selection rectangle); a tap clears the selection on release.
      if (tap.current?.pointer !== event.pointerId)
        tap.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, target: null };
      return;
    }
    const { editingId: editing, cropId: crop } = latest.current;
    latest.current.stageRef.current?.focus({ preventScroll: true });
    if (editing) {
      latest.current.onStopEdit();
    }
    if (crop) {
      latest.current.onCrop(null);
      return;
    }
    if (!event.shiftKey) latest.current.onSelect([]);
    startSession(event, { kind: "marquee", originals: [], additive: event.shiftKey });
  }

  function onHandlePointerDown(event: ReactPointerEvent, handle: Handle | "rotate") {
    if (!single || single.locked || pinching.current) return;
    event.stopPropagation();
    event.preventDefault();
    startSession(
      event,
      handle === "rotate" ? { kind: "rotate", originals: [single] } : { kind: "resize", originals: [single], handle },
    );
  }
  function onPointPointerDown(event: ReactPointerEvent, point: LinePoint) {
    if (!single || single.locked || pinching.current || !isLine(single)) return;
    event.stopPropagation();
    event.preventDefault();
    startSession(event, { kind: "point", originals: [single], point });
  }

  function onPointerMove(event: ReactPointerEvent) {
    const current = session.current;
    if (!current || current.pointer !== event.pointerId) return;
    if (
      !current.moved &&
      Math.hypot(event.clientX - current.clientX, event.clientY - current.clientY) <
        (current.touch ? TAP_SLOP : MOUSE_SLOP)
    )
      return;
    current.moved = true;
    current.last = { clientX: event.clientX, clientY: event.clientY, altKey: event.altKey, shiftKey: event.shiftKey };
    requestFrame();
  }
  /** Pointer moves are applied once per frame, however often the browser reports them. */
  function requestFrame() {
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        applyMove();
      });
  }
  function flushFrame() {
    if (!frame.current) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    applyMove();
  }
  const requestRef = useRef(requestFrame);
  requestRef.current = requestFrame;

  function applyMove() {
    const current = session.current;
    const event = current?.last;
    if (!current || !event) return;
    const point = pointFromEvent(event);
    const dx = point.x - current.startX;
    const dy = point.y - current.startY;
    const { panel: livePanel, onChange } = latest.current;
    const threshold = snapThreshold(latest.current.zoom, current.touch);
    const snap = event.altKey ? undefined : current.snap;
    if (current.kind === "move") {
      if (!current.originals.length) return;
      const box = union(current.originals.map(bounds));
      const moved = { ...box, x: box.x + dx, y: box.y + dy };
      const result = snap ? snapMove(snap, moved, threshold) : null;
      const sx = result?.dx ?? 0;
      const sy = result?.dy ?? 0;
      setFeedback(
        result && (result.guides.length || result.gaps.length) ? { guides: result.guides, gaps: result.gaps } : null,
      );
      const updates: ElementUpdates = {};
      for (const original of current.originals)
        updates[original.id] = { x: roundMm(original.x + dx + sx), y: roundMm(original.y + dy + sy) };
      setBadge(`${formatNumber(moved.x + sx)} / ${formatNumber(moved.y + sy)} mm`);
      onChange(updates, current.key);
    } else if (current.kind === "marquee") {
      const rect = {
        x: Math.min(current.startX, point.x),
        y: Math.min(current.startY, point.y),
        w: Math.abs(dx),
        h: Math.abs(dy),
      };
      setMarquee(rect);
      const hits = livePanel.elements
        .filter(element => !element.hidden && intersects(bounds(element), rect))
        .map(element => element.id);
      latest.current.onSelect(current.additive ? [...new Set([...latest.current.selection, ...hits])] : hits);
    } else if (current.kind === "rotate") {
      const original = current.originals[0];
      const cx = original.x + original.w / 2;
      const cy = original.y + original.h / 2;
      const angle = (Math.atan2(point.y - cy, point.x - cx) * 180) / Math.PI + 90;
      const rotation = snapRotation(angle, event.shiftKey);
      setBadge(`${formatNumber(rotation)}°`);
      onChange({ [original.id]: { rotation } }, current.key);
    } else if (current.kind === "crop") {
      const original = current.originals[0] as Extract<FlyerElement, { type: "image" }>;
      onChange({ [original.id]: { crop: panCrop(original.natural, original.crop, original, dx, dy) } }, current.key);
    } else if (current.kind === "resize" && current.handle) {
      onChange(
        {
          [current.originals[0].id]: resize(
            current.originals[0],
            current.handle,
            dx,
            dy,
            event.shiftKey,
            snap,
            threshold,
          ),
        },
        current.key,
      );
    } else if (current.kind === "point" && current.point) {
      onChange(
        {
          [current.originals[0].id]: movePoint(
            current.originals[0] as ShapeElement,
            current.point,
            dx,
            dy,
            event.shiftKey,
            snap,
            threshold,
          ),
        },
        current.key,
      );
    }
  }

  /**
   * Drags an end point or the bend of a line. Ends snap to the same guides as edges (the point itself lines up); with
   * Shift the line keeps its length and turns in 15° steps around the other end. The bend snaps to the straight line.
   */
  function movePoint(
    original: ShapeElement,
    point: LinePoint,
    dx: number,
    dy: number,
    shift: boolean,
    snap: SnapIndex | undefined,
    threshold: number,
  ): Partial<FlyerElement> {
    const g = linePageGeometry(original);
    const origin = point === "start" ? g.p1 : point === "end" ? g.p2 : (g.bend ?? lineMiddle(g.p1, g.p2));
    let target = { x: origin.x + dx, y: origin.y + dy };
    let guides: GuideSegment[] = [];
    if (point !== "bend" && shift) target = constrainAngle(point === "start" ? g.p2 : g.p1, target);
    else if (snap) {
      const found = snapEdges(snap, { x: target.x, y: target.y }, threshold);
      target = { x: target.x + (found.dx ?? 0), y: target.y + (found.dy ?? 0) };
      guides = edgeGuides(snap, { x: target.x, y: target.y, w: 0, h: 0 }, { x: target.x, y: target.y });
    }
    let straight = false;
    if (point === "bend" && snap) {
      const middle = lineMiddle(g.p1, g.p2);
      if (Math.hypot(target.x - middle.x, target.y - middle.y) <= threshold * 1.5) {
        target = middle;
        guides = [];
        straight = true;
      }
    }
    const next = moveLinePoint(g, point, target);
    setFeedback(guides.length ? { guides, gaps: [] } : null);
    const measure = lineMeasure(next);
    setBadge(
      point === "bend"
        ? straight
          ? t("Gerade")
          : t("Biegung")
        : `${formatNumber(measure.length)} mm · ${formatNumber(measure.angle)}°`,
    );
    return lineFrame(next, original);
  }

  function resize(
    original: FlyerElement,
    handle: Handle,
    dx: number,
    dy: number,
    shift: boolean,
    snap: SnapIndex | undefined,
    threshold: number,
  ): Partial<FlyerElement> {
    const angle = (original.rotation * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ldx = dx * cos + dy * sin;
    const ldy = -dx * sin + dy * cos;
    const east = handle.includes("e");
    const west = handle.includes("w");
    const north = handle.includes("n");
    const south = handle.includes("s");
    let w = original.w + (east ? ldx : west ? -ldx : 0);
    let h = original.h + (south ? ldy : north ? -ldy : 0);
    const corner = (east || west) && (north || south);
    const isText = original.type === "text";
    const aspect =
      keepsAspect(original) || (corner && (original.type === "image" ? !shift : shift)) || (isText && corner);
    const min = 2;
    if (original.type === "shape" && original.shape === "line") h = original.h;
    if (aspect) {
      const factor = Math.max(
        east || west ? w / original.w : 0,
        north || south ? h / original.h : 0,
        min / Math.min(original.w, original.h),
      );
      w = original.w * factor;
      h = original.h * factor;
    }
    w = Math.max(min, w);
    h = Math.max(isText ? original.h : min, h);
    // Unrotated elements: the moving edges snap to the page and to other elements. A text keeps its height and a line
    // its thickness, so only their sides snap; a proportional resize follows whichever edge is closer to a line.
    const fixedHeight = isText || (original.type === "shape" && original.shape === "line");
    const edgeX = () => (east ? original.x + w : west ? original.x + original.w - w : undefined);
    const edgeY = () =>
      fixedHeight ? undefined : south ? original.y + h : north ? original.y + original.h - h : undefined;
    if (!original.rotation && snap) {
      const found = snapEdges(snap, { x: edgeX(), y: edgeY() }, threshold);
      if (aspect) {
        const useX = found.dx !== null && (found.dy === null || Math.abs(found.dx) <= Math.abs(found.dy));
        const factor = useX
          ? (w + (east ? found.dx! : -found.dx!)) / original.w
          : found.dy !== null
            ? (h + (south ? found.dy : -found.dy)) / original.h
            : 0;
        if (factor * Math.min(original.w, original.h) >= min) {
          w = original.w * factor;
          h = original.h * factor;
        }
      } else {
        if (found.dx !== null) w = Math.max(min, w + (east ? found.dx : -found.dx));
        if (found.dy !== null) h = Math.max(min, h + (south ? found.dy : -found.dy));
      }
      const box = {
        x: west ? original.x + original.w - w : original.x,
        y: north ? original.y + original.h - h : original.y,
        w,
        h,
      };
      const guides = edgeGuides(snap, box, { x: edgeX(), y: edgeY() });
      setFeedback(guides.length ? { guides, gaps: [] } : null);
    } else setFeedback(null);
    // Keep the opposite edge or corner in place.
    const ax = west ? 1 : east ? -1 : 0;
    const ay = north ? 1 : south ? -1 : 0;
    const dw = w - original.w;
    const dh = h - original.h;
    const shiftX = (-ax * dw) / 2;
    const shiftY = (-ay * dh) / 2;
    const cx = original.x + original.w / 2 + shiftX * cos - shiftY * sin;
    const cy = original.y + original.h / 2 + shiftX * sin + shiftY * cos;
    setBadge(formatMm(roundMm(w), roundMm(h)));
    const next: Partial<FlyerElement> = {
      x: roundMm(cx - w / 2),
      y: roundMm(cy - h / 2),
      w: roundMm(w),
      h: roundMm(h),
    };
    if (isText && corner)
      return {
        ...scaleTextSizes(original as TextElement, w / original.w),
        ...next,
        h: original.h * (w / original.w),
      } as Partial<FlyerElement>;
    if (isText) return { x: next.x, y: next.y, w: next.w };
    return next;
  }

  function onPointerUp(event: ReactPointerEvent) {
    const pending = tap.current;
    if (pending?.pointer === event.pointerId) {
      tap.current = null;
      if (event.type === "pointerup" && isTap(pending, { x: event.clientX, y: event.clientY })) tapAt(pending.target);
    }
    const current = session.current;
    if (!current || current.pointer !== event.pointerId) return;
    flushFrame();
    session.current = null;
    setFeedback(null);
    setMarquee(null);
    setBadge(null);
    if (current.kind === "move" && !current.moved && current.clickedId) {
      const element = latest.current.panel.elements.find(entry => entry.id === current.clickedId);
      if (current.wasSelected && element?.type === "text" && latest.current.selection.length === 1)
        latest.current.onEdit(element.id, { x: event.clientX, y: event.clientY });
      // Double tap on a picture adjusts its crop (a double click does the same with the mouse).
      if (current.touch && element) {
        const record = { x: event.clientX, y: event.clientY, time: Date.now(), target: element.id };
        if (isDoubleTap(lastTap.current, record) && element.type === "image" && !element.locked) {
          lastTap.current = null;
          latest.current.onCrop(element.id);
        } else lastTap.current = record;
      }
    }
  }

  /** A finger lifted without moving: on the desk it clears the selection, on a locked element it selects it. */
  function tapAt(target: string | null) {
    const { editingId: editing, cropId: crop, addMode, selection: current } = latest.current;
    if (editing) latest.current.onStopEdit();
    if (crop) latest.current.onCrop(null);
    if (target && addMode)
      latest.current.onSelect(current.includes(target) ? current.filter(id => id !== target) : [...current, target]);
    else latest.current.onSelect(target ? [target] : []);
  }

  // Bookkeeping of fingers: a second finger ends any drag and starts the pinch.
  function onPointerDownCapture(event: ReactPointerEvent) {
    if (event.pointerType !== "touch") return;
    touches.current.add(event.pointerId);
    if (touches.current.size > 1) {
      cancelSession();
      tap.current = null;
      pinching.current = true;
      event.stopPropagation();
    }
  }
  function onPointerEndCapture(event: ReactPointerEvent) {
    if (event.pointerType !== "touch") return;
    touches.current.delete(event.pointerId);
    if (!touches.current.size) pinching.current = false;
  }

  function onDoubleClick(element: FlyerElement, event: React.MouseEvent) {
    if (element.type === "text") latest.current.onEdit(element.id, { x: event.clientX, y: event.clientY });
    if (element.type === "image" && !element.locked) latest.current.onCrop(element.id);
  }

  // Holding or releasing Alt (Option) during a drag switches snapping off or on at once, without moving the pointer.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const current = session.current;
      if (event.key !== "Alt" || !current?.last || (current.kind !== "move" && current.kind !== "resize")) return;
      event.preventDefault();
      current.last = { ...current.last, altKey: event.type === "keydown" };
      requestRef.current();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  // Ctrl/Cmd + wheel (and trackpad pinch) zooms around the pointer.
  useEffect(() => {
    const stage = props.stageRef.current;
    if (!stage) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      latest.current.onZoomStep(event.deltaY < 0 ? 1 : -1, { x: event.clientX, y: event.clientY });
    };
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => stage.removeEventListener("wheel", wheel);
  }, [props.stageRef]);

  // Two fingers zoom around their midpoint and move the paper with them. Touch events are used here because they
  // keep arriving while the browser would otherwise take over the gesture; updates are drawn once per frame.
  useEffect(() => {
    const stage = props.stageRef.current;
    if (!stage) return;
    let pinch: { distance: number; zoom: number; point: Point } | null = null;
    let next: { zoom: number; target: Point } | null = null;
    let frame = 0;
    let shown = 0;
    const pair = (list: TouchList): [Point, Point] => [
      { x: list[0].clientX, y: list[0].clientY },
      { x: list[1].clientX, y: list[1].clientY },
    ];
    const apply = () => {
      frame = 0;
      if (!next || !pinch) return;
      const { zoom: value, target } = next;
      next = null;
      anchor.current = { point: pinch.point, target };
      shown = value;
      if (value !== latest.current.zoom) latest.current.onZoom(value, false);
      else applyAnchor();
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length < 2 || !paperRef.current) return;
      if (event.cancelable) event.preventDefault();
      cancelRef.current();
      tap.current = null;
      pinching.current = true;
      const [a, b] = pair(event.touches);
      const rect = paperRef.current.getBoundingClientRect();
      const current = latest.current.zoom;
      pinch = {
        distance: distance(a, b),
        zoom: current,
        point: paperPoint(midpoint(a, b), { x: rect.left, y: rect.top }, current),
      };
      shown = current;
    };
    const move = (event: TouchEvent) => {
      if (!pinch || event.touches.length < 2) return;
      if (event.cancelable) event.preventDefault();
      const [a, b] = pair(event.touches);
      next = {
        zoom: pinchZoom(pinch.zoom, pinch.distance, distance(a, b), latest.current.zoomLimits),
        target: midpoint(a, b),
      };
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const end = (event: TouchEvent) => {
      if (!event.touches.length) {
        pinching.current = false;
        touches.current.clear();
      }
      if (!pinch || event.touches.length >= 2) return;
      if (frame) {
        cancelAnimationFrame(frame);
        apply();
      }
      pinch = null;
      latest.current.onZoom(shown, true);
    };
    // Safari's own pinch gesture would zoom the whole workspace.
    const gesture = (event: Event) => event.preventDefault();
    stage.addEventListener("touchstart", start, { passive: false });
    stage.addEventListener("touchmove", move, { passive: false });
    stage.addEventListener("touchend", end);
    stage.addEventListener("touchcancel", end);
    stage.addEventListener("gesturestart", gesture);
    stage.addEventListener("gesturechange", gesture);
    return () => {
      cancelAnimationFrame(frame);
      stage.removeEventListener("touchstart", start);
      stage.removeEventListener("touchmove", move);
      stage.removeEventListener("touchend", end);
      stage.removeEventListener("touchcancel", end);
      stage.removeEventListener("gesturestart", gesture);
      stage.removeEventListener("gesturechange", gesture);
    };
  }, [props.stageRef]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Scrolls so that the paper point between the fingers stays under them after the zoom changed. */
  function applyAnchor() {
    const pending = anchor.current;
    const stage = latest.current.stageRef.current;
    const paper = paperRef.current;
    if (!pending || !stage || !paper) return;
    anchor.current = null;
    const rect = paper.getBoundingClientRect();
    const scroll = anchoredScroll(
      { left: stage.scrollLeft, top: stage.scrollTop },
      { x: rect.left, y: rect.top },
      latest.current.zoom,
      pending.point,
      pending.target,
    );
    stage.scrollLeft = scroll.left;
    stage.scrollTop = scroll.top;
  }
  useLayoutEffect(() => {
    applyAnchor();
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const width = spec.width * zoom;
  const height = spec.height * zoom;
  const cropElement = cropId
    ? (panel.elements.find(element => element.id === cropId && element.type === "image") as
        Extract<FlyerElement, { type: "image" }> | undefined)
    : undefined;
  // With fingers, small elements keep fewer handles so their middle stays free for dragging: a short text line its
  // sides (the size is in "Schrift"), other small elements the lower right corner.
  const small = coarse && single ? Math.min(single.w, single.h) * zoom < 56 : false;
  const handles: Handle[] =
    !single || single.locked || editingId || cropId || isLine(single)
      ? []
      : single.type === "text"
        ? coarse && single.h * zoom < 32
          ? ["w", "e"]
          : small
            ? ["w", "e", "se"]
            : ["w", "e", "nw", "ne", "sw", "se"]
        : small
          ? ["se"]
          : keepsAspect(single)
            ? ["nw", "ne", "sw", "se"]
            : ["n", "s", "w", "e", "nw", "ne", "sw", "se"];

  return (
    <>
      <div
        className={styles.stageInner}
        style={{ width: width + pad * 2, height: height + pad * 2, minWidth: "100%", minHeight: "100%" }}
        onPointerDownCapture={onPointerDownCapture}
        onPointerUpCapture={onPointerEndCapture}
        onPointerCancelCapture={onPointerEndCapture}
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className={styles.sheetPaper}
          style={{
            left: `max(${pad}px, calc(50% - ${width / 2}px))`,
            top: `max(${pad}px, calc(50% - ${height / 2}px))`,
            width,
            height,
            background: panel.background.color,
          }}
        >
          {/* --fs-hit: width of the invisible hit area along lines, in millimetres (14 px with the mouse, 32 px by touch). */}
          <div
            ref={paperRef}
            className={styles.paper}
            style={
              {
                width: spec.width * S,
                height: spec.height * S,
                transform: `scale(${scale})`,
                "--fs-hit": String((coarse ? 32 : 14) / zoom),
              } as CSSProperties
            }
            data-flyer-paper={panel.id}
          >
            <PanelBackground panel={panel} width={spec.width} height={spec.height} />
            {panel.elements.map(element =>
              element.hidden ? null : (
                <div
                  key={element.id}
                  className={styles.element}
                  data-locked={element.locked || undefined}
                  data-stroke-shape={thinElement(element, graphics) || undefined}
                  data-element-id={element.id}
                  style={{
                    ...elementBoxStyle(element, element.type === "text"),
                    cursor: element.locked
                      ? element.type === "text"
                        ? "text"
                        : "default"
                      : editingId === element.id
                        ? "text"
                        : "move",
                  }}
                  onPointerDown={event => onElementPointerDown(event, element)}
                  onDoubleClick={event => onDoubleClick(element, event)}
                >
                  {element.type === "text" && editingId === element.id ? (
                    <div data-text-id={element.id}>
                      <TextEditor
                        element={element}
                        initial={props.editInitial}
                        selection={props.textSelection?.id === element.id ? props.textSelection : null}
                        pending={props.pendingStyle}
                        onChange={(paragraphs, kind) => props.onTextChange(element.id, paragraphs, kind)}
                        onSelection={props.onTextSelection}
                        onPendingUsed={props.onPendingUsed}
                        onHeight={() => undefined}
                        onFormat={props.onFormat}
                        onExit={props.onStopEdit}
                        onUndo={props.onUndo}
                        onRedo={props.onRedo}
                      />
                    </div>
                  ) : element.type === "text" ? (
                    <div data-text-id={element.id}>
                      <ElementContent element={element} />
                    </div>
                  ) : (
                    <ElementContent element={element} />
                  )}
                </div>
              ),
            )}
          </div>
          {showGuides && <Guides spec={spec} zoom={zoom} />}
          <div className={styles.overlay} style={{ width, height }}>
            {cropElement && <CropGhost element={cropElement} zoom={zoom} />}
            {selected.map(element => (
              <SelectionBox key={element.id} element={element} zoom={zoom} editing={editingId === element.id} />
            ))}
            {single && handles.length > 0 && (
              <Handles
                element={single}
                zoom={zoom}
                handles={handles}
                onPointerDown={onHandlePointerDown}
                rotatable={!keepsAspect(single) || single.type !== "qr"}
              />
            )}
            {single && isLine(single) && !single.locked && (
              <LineHandles element={single} zoom={zoom} onPointerDown={onPointPointerDown} />
            )}
            {feedback && <SmartGuides feedback={feedback} zoom={zoom} />}
            {marquee && (
              <div
                className={styles.marquee}
                style={{
                  left: marquee.x * zoom,
                  top: marquee.y * zoom,
                  width: marquee.w * zoom,
                  height: marquee.h * zoom,
                }}
              />
            )}
            {badge && single && (
              <div
                className={styles.badge}
                style={{
                  left: (bounds(single).x + bounds(single).w / 2) * zoom,
                  top: (bounds(single).y + bounds(single).h) * zoom,
                }}
              >
                {badge}
              </div>
            )}
          </div>
        </div>
      </div>
      {extraBottom > 0 && <div aria-hidden="true" style={{ height: extraBottom }} />}
    </>
  );
}

/**
 * Smart guides while dragging: lines to what the element lines up with and measures of equal gaps. Drawn in screen
 * pixels over the paper, so they stay one pixel wide at every zoom; never part of the page, the PDF or previews.
 */
function SmartGuides({ feedback, zoom }: { feedback: Feedback; zoom: number }) {
  const { number } = useFlyerText();
  return (
    <div aria-hidden="true" data-smart-guides="">
      {feedback.guides.map(guide =>
        guide.axis === "x" ? (
          <div
            key={`x${guide.at}`}
            className={styles.smartGuide}
            data-axis="x"
            data-kind={guide.kind}
            style={{ left: guide.at * zoom, top: guide.from * zoom, height: (guide.to - guide.from) * zoom }}
          />
        ) : (
          <div
            key={`y${guide.at}`}
            className={styles.smartGuide}
            data-axis="y"
            data-kind={guide.kind}
            style={{ top: guide.at * zoom, left: guide.from * zoom, width: (guide.to - guide.from) * zoom }}
          />
        ),
      )}
      {feedback.gaps.map(gap => (
        <div
          key={`${gap.axis}${gap.from}-${gap.to}-${gap.at}`}
          className={styles.gapMark}
          data-axis={gap.axis}
          style={
            gap.axis === "x"
              ? { left: gap.from * zoom, top: gap.at * zoom, width: (gap.to - gap.from) * zoom }
              : { top: gap.from * zoom, left: gap.at * zoom, height: (gap.to - gap.from) * zoom }
          }
        >
          <span className={styles.gapLabel}>{number(gap.size)} mm</span>
        </div>
      ))}
    </div>
  );
}

function Guides({ spec, zoom }: { spec: PanelSpec; zoom: number }) {
  const { t, locale } = useFlyerText();
  const m = SAFE_MARGIN_MM * zoom;
  return (
    <div className={styles.overlay} style={{ width: spec.width * zoom, height: spec.height * zoom }} aria-hidden="true">
      <div
        className={styles.marginBox}
        style={{ left: m, top: m, width: spec.width * zoom - 2 * m, height: spec.height * zoom - 2 * m }}
      />
      {spec.edges.left === "fold" && (
        <>
          <div className={styles.foldLine} style={{ left: 0 }} />
          <span className={styles.foldLabel} style={{ left: 0 }}>
            {t("Falz")}
          </span>
        </>
      )}
      {spec.edges.right === "fold" && (
        <>
          <div className={styles.foldLine} style={{ left: spec.width * zoom }} />
          <span className={styles.foldLabel} style={{ left: spec.width * zoom }}>
            {t("Falz")}
          </span>
        </>
      )}
      <span className={styles.trimLabel}>
        {t(spec.label)} · {formatMm(spec.width, spec.height, locale)} ·{" "}
        {t("Sicherheitsabstand {margin} mm", { margin: SAFE_MARGIN_MM })}
      </span>
    </div>
  );
}

function rotatedStyle(element: FlyerElement, zoom: number): CSSProperties {
  return {
    left: element.x * zoom,
    top: element.y * zoom,
    width: element.w * zoom,
    height: element.h * zoom,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
  };
}
function SelectionBox({ element, zoom, editing }: { element: FlyerElement; zoom: number; editing: boolean }) {
  return (
    <div
      className={styles.selection}
      data-editing={editing || undefined}
      data-locked={element.locked || undefined}
      data-line={isLine(element) || undefined}
      style={rotatedStyle(element, zoom)}
    />
  );
}

/** Handles on the ends of a line or curve, and on the middle of a curve to bend it. */
function LineHandles({
  element,
  zoom,
  onPointerDown,
}: {
  element: ShapeElement;
  zoom: number;
  onPointerDown: (event: ReactPointerEvent, point: LinePoint) => void;
}) {
  const { t } = useFlyerText();
  const g = linePageGeometry(element);
  const points: [LinePoint, { x: number; y: number }, string][] = [
    ["start", g.p1, "Anfang"],
    ["end", g.p2, "Ende"],
    ...(g.bend ? [["bend", g.bend, "Biegung"] as [LinePoint, { x: number; y: number }, string]] : []),
  ];
  return (
    <>
      {points.map(([point, at, label]) => (
        <span
          key={point}
          className={styles.handle}
          data-handle="point"
          data-point={point}
          title={t("{point} ziehen", { point: t(label) })}
          style={{ left: at.x * zoom, top: at.y * zoom, cursor: point === "bend" ? "grab" : "crosshair" }}
          onPointerDown={event => onPointerDown(event, point)}
        />
      ))}
    </>
  );
}

function Handles({
  element,
  zoom,
  handles,
  rotatable,
  onPointerDown,
}: {
  element: FlyerElement;
  zoom: number;
  handles: Handle[];
  rotatable: boolean;
  onPointerDown: (event: ReactPointerEvent, handle: Handle | "rotate") => void;
}) {
  const position: Record<Handle, [number, number]> = {
    nw: [0, 0],
    n: [0.5, 0],
    ne: [1, 0],
    e: [1, 0.5],
    se: [1, 1],
    s: [0.5, 1],
    sw: [0, 1],
    w: [0, 0.5],
  };
  const cursor: Record<Handle, string> = {
    nw: "nwse-resize",
    se: "nwse-resize",
    ne: "nesw-resize",
    sw: "nesw-resize",
    n: "ns-resize",
    s: "ns-resize",
    e: "ew-resize",
    w: "ew-resize",
  };
  return (
    <div style={{ position: "absolute", ...rotatedStyle(element, zoom) }}>
      {handles.map(handle => (
        <span
          key={handle}
          className={styles.handle}
          data-handle={handle}
          style={{
            left: `${position[handle][0] * 100}%`,
            top: `${position[handle][1] * 100}%`,
            cursor: cursor[handle],
          }}
          onPointerDown={event => onPointerDown(event, handle)}
        />
      ))}
      {rotatable && (
        <>
          <span className={styles.rotateStem} style={{ left: "50%" }} />
          <span
            className={`${styles.handle} ${styles.rotateHandle}`}
            data-handle="rotation"
            style={{ left: "50%", cursor: "grab" }}
            onPointerDown={event => onPointerDown(event, "rotate")}
          />
        </>
      )}
    </div>
  );
}

function CropGhost({ element, zoom }: { element: Extract<FlyerElement, { type: "image" }>; zoom: number }) {
  const { sx, sy, scale } = visibleSource(element.natural, element.crop, element);
  // The whole image around the frame, in the element's rotated frame.
  return (
    <div style={{ position: "absolute", ...rotatedStyle(element, zoom), overflow: "visible" }}>
      <div
        className={styles.cropGhost}
        style={{
          left: -sx * scale * zoom,
          top: -sy * scale * zoom,
          width: element.natural.w * scale * zoom,
          height: element.natural.h * scale * zoom,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={element.src} alt="" draggable={false} />
      </div>
    </div>
  );
}

export function cropZoom(element: Extract<FlyerElement, { type: "image" }>, zoomValue: number): ImageCrop {
  return { ...element.crop, zoom: clamp(zoomValue, 1, 6) };
}
