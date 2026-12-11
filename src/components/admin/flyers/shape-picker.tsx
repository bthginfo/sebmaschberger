"use client";

// Choosing a shape to insert: the "Form" popover of the toolbar and the "Formen" panel on phones show the same two
// groups, "Linien & Pfeile" and "Formen", each with a small picture drawn by the real shape geometry. The arrow keys
// move between the buttons of a group's grid.

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { ShapeElement } from "@/lib/flyers/schema";
import { lineFrame, shapeParts, MITER_LIMIT, type LineGeometry, type ShapeKind } from "@/lib/flyers/shapes";
import { num } from "@/lib/flyers/paths";
import { PT_PER_MM, SAFE_MARGIN_MM, roundMm } from "@/lib/flyers/units";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export type ShapeGroup = "lines" | "shapes";
export interface ShapePreset {
  id: string;
  label: string;
  group: ShapeGroup;
  make: (page: { w: number; h: number }) => Omit<ShapeElement, "id">;
}

/** Default colours of new shapes; the editor swaps them for the website's colours (see `brandShape`). */
export const LINE_COLOR = "#2f3133";
export const AREA_FILL = "#d9dbe0";
const areaBase = {
  type: "shape" as const,
  rotation: 0,
  opacity: 1,
  fill: AREA_FILL as string | null,
  stroke: null as string | null,
  strokeWidth: 1,
  radius: 0,
  dash: "solid" as const,
};
const lineBase = {
  type: "shape" as const,
  rotation: 0,
  opacity: 1,
  fill: null,
  stroke: LINE_COLOR as string | null,
  strokeWidth: 1.5,
  radius: 0,
  dash: "solid" as const,
};

/** An area of w × h in the middle of the page. */
const area =
  (shape: ShapeKind, w: number, h: number, extra: Partial<ShapeElement> = {}) =>
  (page: { w: number; h: number }): Omit<ShapeElement, "id"> => {
    const scale = Math.min(1, (page.w - 2 * SAFE_MARGIN_MM) / w, (page.h - 2 * SAFE_MARGIN_MM) / h);
    const width = roundMm(w * scale);
    const height = roundMm(h * scale);
    return {
      ...areaBase,
      shape,
      x: roundMm((page.w - width) / 2),
      y: roundMm((page.h - height) / 2),
      w: width,
      h: height,
      ...extra,
    };
  };
/** A line of `length` across the middle of the page (bent upwards for curves), framed tightly. */
const line =
  (shape: "line" | "curve", length: number, extra: Partial<ShapeElement> = {}) =>
  (page: { w: number; h: number }): Omit<ShapeElement, "id"> => {
    const l = Math.min(length, page.w - 2 * SAFE_MARGIN_MM - 4);
    const cx = page.w / 2;
    const cy = page.h / 2;
    const g: LineGeometry = {
      p1: { x: cx - l / 2, y: cy },
      p2: { x: cx + l / 2, y: cy },
      ...(shape === "curve" ? { bend: { x: cx, y: cy - l * 0.22 } } : {}),
    };
    const style = { ...lineBase, ...extra };
    return { ...style, shape, ...lineFrame(g, style) } as Omit<ShapeElement, "id">;
  };

export const SHAPE_PRESETS: ShapePreset[] = [
  { id: "line", label: "Linie", group: "lines", make: line("line", 50) },
  { id: "line-dashed", label: "Gestrichelt", group: "lines", make: line("line", 50, { dash: "dashed" }) },
  { id: "line-dotted", label: "Gepunktet", group: "lines", make: line("line", 50, { dash: "dotted", strokeWidth: 2 }) },
  { id: "arrow", label: "Pfeil", group: "lines", make: line("line", 50, { arrowEnd: "filled" }) },
  {
    id: "arrow-open",
    label: "Pfeil, offen",
    group: "lines",
    make: line("line", 50, { arrowEnd: "open", cap: "round" }),
  },
  {
    id: "arrow-both",
    label: "Doppelpfeil",
    group: "lines",
    make: line("line", 50, { arrowStart: "filled", arrowEnd: "filled" }),
  },
  { id: "curve", label: "Kurve", group: "lines", make: line("curve", 50, { cap: "round" }) },
  {
    id: "curve-arrow",
    label: "Kurvenpfeil",
    group: "lines",
    make: line("curve", 50, { arrowEnd: "filled", cap: "round" }),
  },
  {
    id: "wave",
    label: "Welle",
    group: "lines",
    make: page => ({ ...area("wave", 50, 7)(page), fill: null, stroke: LINE_COLOR, strokeWidth: 1.5, cap: "round" }),
  },
  {
    id: "divider",
    label: "Trennlinie über die Seite",
    group: "lines",
    make: page => line("line", page.w, { stroke: "#77787b", strokeWidth: 0.75 })(page),
  },
  { id: "rect", label: "Rechteck", group: "shapes", make: area("rect", 60, 36) },
  { id: "rounded", label: "Abgerundet", group: "shapes", make: area("rect", 60, 36, { radius: 5 }) },
  { id: "ellipse", label: "Kreis / Ellipse", group: "shapes", make: area("ellipse", 40, 40) },
  { id: "triangle", label: "Dreieck", group: "shapes", make: area("triangle", 40, 35) },
  { id: "diamond", label: "Raute", group: "shapes", make: area("diamond", 40, 40) },
  { id: "pentagon", label: "Fünfeck", group: "shapes", make: area("pentagon", 40, 38) },
  { id: "hexagon", label: "Sechseck", group: "shapes", make: area("hexagon", 42, 36.4) },
  { id: "star", label: "Stern", group: "shapes", make: area("star", 40, 38) },
  { id: "bubble", label: "Sprechblase", group: "shapes", make: area("bubble", 50, 38, { radius: 5 }) },
  { id: "banner", label: "Band", group: "shapes", make: area("banner", 70, 18) },
  { id: "heart", label: "Herz", group: "shapes", make: area("heart", 36, 32) },
  { id: "semicircle", label: "Halbkreis", group: "shapes", make: area("semicircle", 44, 22) },
  { id: "arrow-right", label: "Pfeil rechts", group: "shapes", make: area("arrow-right", 50, 26) },
  { id: "arrow-left", label: "Pfeil links", group: "shapes", make: area("arrow-left", 50, 26) },
  { id: "arrow-up", label: "Pfeil hoch", group: "shapes", make: area("arrow-up", 26, 50) },
  { id: "arrow-down", label: "Pfeil runter", group: "shapes", make: area("arrow-down", 26, 50) },
  { id: "arrow-double", label: "Doppelpfeil", group: "shapes", make: area("arrow-double", 60, 26) },
  { id: "chevron", label: "Chevron", group: "shapes", make: area("chevron", 40, 26) },
];
export const SHAPE_GROUPS: { id: ShapeGroup; label: string }[] = [
  { id: "lines", label: "Linien & Pfeile" },
  { id: "shapes", label: "Formen" },
];

/** The preset drawn by the real geometry into a square of `size` px, with strokes thick enough to read at that size. */
export function ShapeIcon({ preset, size = 28 }: { preset: ShapePreset; size?: number }) {
  const made = preset.make({ w: 200, h: 200 });
  // The wave is drawn taller than inserted, so its curve shows in the small picture.
  const element = preset.id === "wave" ? { ...made, h: made.w * 0.4 } : made;
  const strokes = !element.fill;
  const box = 70;
  const scale = Math.min(box / Math.max(element.w, 0.5), box / Math.max(element.h, 0.5));
  const drawn = {
    ...element,
    fill: element.fill ? "#000000" : null,
    stroke: strokes ? "#000000" : null,
    strokeWidth: strokes ? (6.5 / scale) * PT_PER_MM : 0,
  } as ShapeElement;
  const tx = 40 - (element.w * scale) / 2;
  const ty = 40 - (element.h * scale) / 2;
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true" className={styles.shapeIcon}>
      <g transform={`translate(${num(tx)} ${num(ty)}) scale(${num(scale)})`}>
        {shapeParts(drawn).map((part, index) => (
          <path
            key={index}
            d={part.d}
            fill={part.fill ? "currentColor" : "none"}
            stroke={part.stroke ? "currentColor" : "none"}
            strokeWidth={part.stroke ? part.width : undefined}
            strokeDasharray={part.dash?.join(" ")}
            strokeLinecap={part.cap}
            strokeLinejoin={part.join}
            strokeMiterlimit={MITER_LIMIT}
          />
        ))}
      </g>
    </svg>
  );
}

/** Arrow keys move between the buttons of a grid; the grid's column count is read from the layout. */
function onGridKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
  if (!keys.includes(event.key)) return;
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

/** Both groups of shapes with pictures; `touch` makes every button at least 64 px tall. */
export function ShapeChooser({
  onPick,
  touch = false,
  autoFocus = false,
}: {
  onPick: (preset: ShapePreset) => void;
  touch?: boolean;
  autoFocus?: boolean;
}) {
  const { t } = useFlyerText();
  return (
    <div className={styles.shapeChooser} data-touch={touch || undefined}>
      {SHAPE_GROUPS.map(group => (
        <section key={group.id} className={styles.shapeGroup} aria-labelledby={`fs-shapes-${group.id}`}>
          <h3 id={`fs-shapes-${group.id}`} className={styles.shapeGroupTitle}>
            {t(group.label)}
          </h3>
          <div
            className={styles.shapeGrid}
            role="group"
            aria-labelledby={`fs-shapes-${group.id}`}
            onKeyDown={onGridKeyDown}
          >
            {SHAPE_PRESETS.filter(preset => preset.group === group.id).map((preset, index) => (
              <button
                key={preset.id}
                type="button"
                className={styles.shapeChoice}
                data-shape-preset={preset.id}
                autoFocus={autoFocus && group.id === "lines" && index === 0}
                title={t(preset.label)}
                onClick={() => onPick(preset)}
              >
                <ShapeIcon preset={preset} size={touch ? 30 : 26} />
                <span>{t(preset.label)}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** A new shape in the website's colours: lines take the main colour, areas its light tint; other colours stay. */
export function brandShape<T extends Pick<ShapeElement, "fill" | "stroke">>(
  shape: T,
  colors: { line: string; fill: string },
): T {
  return {
    ...shape,
    fill: shape.fill === AREA_FILL ? colors.fill : shape.fill,
    stroke: shape.stroke === LINE_COLOR ? colors.line : shape.stroke,
  };
}
