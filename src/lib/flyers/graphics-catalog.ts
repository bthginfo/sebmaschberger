// The graphics of the Flyer Studio, drawn by code: every graphic is a few numbers (radii of a blob, points of a hand-drawn
// line, the step of a pattern) and the curve helpers below. Drawn for the Flyer Studio itself, no third-party artwork,
// free to use on every website built from the starter. Loaded as its own chunk by `loadGraphicCatalog` (graphics.ts),
// never with the editor itself. Names and search words exist in German and English (ENGLISH at the end).
//
// Drawing space: graphics with a `view` draw in its units and are scaled into their frame; the others (frames,
// dividers, patterns) draw in millimetres of the frame. y points down, angles turn clockwise from 3 o'clock.

import { Pen, clipSegment, tileAxis, tileStep, type DrawContext, type GraphicDef, type GraphicLayer } from "./graphics";

type Point = readonly [number, number];
const K = 0.5523;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

// ---- Curve helpers ------------------------------------------------------------------------------------------------

function ellipse(pen: Pen, cx: number, cy: number, rx: number, ry: number, reverse = false): Pen {
  const sy = reverse ? -1 : 1;
  pen
    .M(cx - rx, cy)
    .C(cx - rx, cy - sy * K * ry, cx - K * rx, cy - sy * ry, cx, cy - sy * ry)
    .C(cx + K * rx, cy - sy * ry, cx + rx, cy - sy * K * ry, cx + rx, cy)
    .C(cx + rx, cy + sy * K * ry, cx + K * rx, cy + sy * ry, cx, cy + sy * ry)
    .C(cx - K * rx, cy + sy * ry, cx - rx, cy + sy * K * ry, cx - rx, cy);
  return pen.Z();
}
const circle = (pen: Pen, cx: number, cy: number, r: number, reverse = false) => ellipse(pen, cx, cy, r, r, reverse);

/** A smooth curve through the points (Catmull-Rom as cubic Béziers); `move` false continues the current path. */
function spline(pen: Pen, points: Point[], closed = false, move = true, tension = 1): Pen {
  const n = points.length;
  const at = (index: number) => (closed ? points[(index + n) % n] : points[Math.max(0, Math.min(n - 1, index))]);
  if (move) pen.M(points[0][0], points[0][1]);
  for (let index = 0; index < (closed ? n : n - 1); index++) {
    const [p0, p1, p2, p3] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    pen.C(
      p1[0] + ((p2[0] - p0[0]) * tension) / 6,
      p1[1] + ((p2[1] - p0[1]) * tension) / 6,
      p2[0] - ((p3[0] - p1[0]) * tension) / 6,
      p2[1] - ((p3[1] - p1[1]) * tension) / 6,
      p2[0],
      p2[1],
    );
  }
  return closed ? pen.Z() : pen;
}
function polygon(pen: Pen, points: Point[], close = true): Pen {
  points.forEach(([x, y], index) => (index ? pen.L(x, y) : pen.M(x, y)));
  return close ? pen.Z() : pen;
}
/** Elliptical arc from angle `a0` to `a1` (degrees), in pieces of at most 90°. */
function arc(pen: Pen, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, move = true): Pen {
  const pieces = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90 - 1e-9));
  const step = rad(a1 - a0) / pieces;
  const k = (4 / 3) * Math.tan(step / 4);
  let a = rad(a0);
  if (move) pen.M(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  for (let index = 0; index < pieces; index++) {
    const b = a + step;
    pen.C(
      cx + rx * (Math.cos(a) - k * Math.sin(a)),
      cy + ry * (Math.sin(a) + k * Math.cos(a)),
      cx + rx * (Math.cos(b) + k * Math.sin(b)),
      cy + ry * (Math.sin(b) - k * Math.cos(b)),
      cx + rx * Math.cos(b),
      cy + ry * Math.sin(b),
    );
    a = b;
  }
  return pen;
}
/** An organic closed shape: `radii` around the centre (fractions of rx/ry), first at the top, turned by `turn` degrees. */
function blob(pen: Pen, cx: number, cy: number, rx: number, ry: number, radii: number[], turn = 0): Pen {
  return spline(
    pen,
    radii.map((r, index) => {
      const a = rad(turn - 90 + (index * 360) / radii.length);
      return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r] as Point;
    }),
    true,
  );
}
/** The curve y = f(x) from x0 to x1 through `samples` + 1 points. */
function curve(pen: Pen, f: (x: number) => number, x0: number, x1: number, samples = 24, move = true): Pen {
  return spline(
    pen,
    Array.from({ length: samples + 1 }, (_, index) => {
      const x = x0 + ((x1 - x0) * index) / samples;
      return [x, f(x)] as Point;
    }),
    false,
    move,
  );
}
/** Two overlaid sine waves across a width `w`: base ± a1 ± a2 (frequencies in waves per width, phases in radians). */
const waveline =
  (w: number, base: number, a1: number, f1: number, p1: number, a2 = 0, f2 = 2, p2 = 0) =>
  (x: number) =>
    base + a1 * Math.sin((2 * Math.PI * f1 * x) / w + p1) + a2 * Math.sin((2 * Math.PI * f2 * x) / w + p2);
/** The area between the top (or bottom) edge and a wavy line across the width. */
function waveArea(pen: Pen, w: number, h: number, f: (x: number) => number, from: "top" | "bottom"): Pen {
  const edge = from === "top" ? 0 : h;
  pen.M(0, edge).L(w, edge).L(w, f(w));
  return curve(pen, f, w, 0, 28, false).Z();
}
/** Wave rows of patterns: one cubic per half wave, peaks at ±amp. */
function sineRow(pen: Pen, x0: number, x1: number, y: number, amp: number, lambda: number): Pen {
  const half = lambda / 2;
  let sign = -1;
  pen.M(x0, y);
  for (let x = x0; x < x1 - 1e-9; x += half, sign = -sign) {
    const peak = y + (sign * amp * 4) / 3;
    pen.C(x + half * 0.36, peak, x + half * 0.64, peak, x + half, y);
  }
  return pen;
}
/** Open arrowhead whose tip lies on `tip`, pointing along `direction`. */
function head(pen: Pen, tip: Point, direction: Point, length: number, spread = 30): Pen {
  const angle = Math.atan2(direction[1], direction[0]);
  const wing = (side: number) =>
    [
      tip[0] - Math.cos(angle + side * rad(spread)) * length,
      tip[1] - Math.sin(angle + side * rad(spread)) * length,
    ] as Point;
  return polygon(pen, [wing(1), tip, wing(-1)], false);
}
/** Four-pointed sparkle around (cx, cy); `waist` is how far the sides curve towards the middle. */
function sparkle(pen: Pen, cx: number, cy: number, r: number, waist = 0.16): Pen {
  const a = r * waist;
  const b = r * 0.36;
  pen
    .M(cx, cy - r)
    .C(cx + a, cy - b, cx + b, cy - a, cx + r, cy)
    .C(cx + b, cy + a, cx + a, cy + b, cx, cy + r)
    .C(cx - a, cy + b, cx - b, cy + a, cx - r, cy)
    .C(cx - b, cy - a, cx - a, cy - b, cx, cy - r);
  return pen.Z();
}
/** Points of a star or burst: `count` points between radius r and r·inner. */
function burst(cx: number, cy: number, r: number, inner: number, count: number, turn = -90): Point[] {
  return Array.from({ length: count * 2 }, (_, index) => {
    const a = rad(turn + (index * 180) / count);
    const radius = index % 2 ? r * inner : r;
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius] as Point;
  });
}
/** Small deterministic random numbers (mulberry32), so the scattered graphics look the same everywhere. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fill = (pen: Pen, slot = 0, alpha?: number): GraphicLayer => ({
  d: pen.take(),
  slot,
  mode: "fill",
  ...(alpha !== undefined ? { alpha } : {}),
});
const line = (pen: Pen, slot = 0, extra: Partial<Omit<GraphicLayer, "d" | "slot" | "mode">> = {}): GraphicLayer => ({
  d: pen.take(),
  slot,
  mode: "stroke",
  ...extra,
});
const sharp = { cap: "butt", join: "miter" } as const;

/** A graphic before its English name is added (see ENGLISH). */
type Draft = Omit<GraphicDef, "labelEn" | "keywordsEn">;
type Options = Omit<Draft, "id" | "label" | "category" | "keywords">;
const blobs = (id: string, label: string, keywords: string, options: Options): Draft => ({
  id,
  label,
  category: "blobs",
  keywords,
  ...options,
});
const waves = (id: string, label: string, keywords: string, options: Options): Draft => ({
  id,
  label,
  category: "waves",
  keywords,
  ...options,
});
const patterns = (id: string, label: string, keywords: string, options: Omit<Options, "fit" | "size">): Draft => ({
  id,
  label,
  category: "patterns",
  keywords: `${keywords} muster hintergrund`,
  fit: "pattern",
  size: [60, 42],
  ...options,
});
const abstract = (id: string, label: string, keywords: string, options: Options): Draft => ({
  id,
  label,
  category: "abstract",
  keywords,
  ...options,
});
const frames = (
  id: string,
  label: string,
  keywords: string,
  options: Omit<Options, "fit" | "thin" | "slots">,
): Draft => ({
  id,
  label,
  category: "frames",
  keywords: `${keywords} rahmen`,
  fit: "free",
  thin: true,
  slots: ["main"],
  ...options,
});
const accents = (id: string, label: string, keywords: string, options: Options): Draft => ({
  id,
  label,
  category: "accents",
  keywords,
  ...options,
});

// ---- Blasen & Blobs -----------------------------------------------------------------------------------------------

const BLOB_A = [1, 0.86, 0.97, 0.82, 0.95, 0.88, 1.01, 0.84];
const BLOB_B = [0.93, 1, 0.84, 0.95, 0.8, 0.98, 0.87, 0.9, 0.82];
const BLOB_C = [1, 0.9, 0.82, 0.96, 0.88, 0.8, 0.97];

const BLOBS: Draft[] = [
  blobs("blob-soft", "Weicher Blob", "organisch form fleck fläche", {
    fit: "free",
    size: [70, 64],
    view: [100, 100],
    slots: ["main"],
    draw: pen => [fill(blob(pen, 50, 50, 47, 47, BLOB_A, 8))],
  }),
  blobs("blob-wide", "Blob, breit", "organisch form fleck fläche quer", {
    fit: "free",
    size: [110, 64],
    view: [160, 100],
    slots: ["main"],
    draw: pen => [fill(blob(pen, 80, 50, 77, 47, BLOB_B, 14))],
  }),
  blobs("blob-outline", "Blob mit Kontur", "organisch linie umriss", {
    fit: "free",
    size: [70, 64],
    view: [100, 100],
    slots: ["main", "second"],
    stroke: 1,
    draw: pen => [fill(blob(pen, 52, 53, 42, 42, BLOB_C, 20), 1), line(blob(pen, 47, 47, 44, 44, BLOB_C, -12))],
  }),
  blobs("blob-duo", "Zwei Blobs", "organisch überlappend paar", {
    fit: "free",
    size: [84, 70],
    view: [120, 100],
    slots: ["main", "second"],
    draw: pen => [fill(blob(pen, 50, 50, 46, 46, BLOB_A, 30), 1), fill(blob(pen, 88, 66, 29, 30, BLOB_C, 70))],
  }),
  blobs("blob-corner", "Eck-Blob", "ecke organisch fläche oben links", {
    fit: "free",
    size: [70, 64],
    view: [100, 100],
    slots: ["main", "second"],
    draw: pen => [
      fill(
        spline(
          pen.M(0, 0).L(100, 0),
          [
            [100, 0],
            [93, 22],
            [74, 36],
            [63, 58],
            [42, 76],
            [18, 84],
            [0, 96],
          ],
          false,
          false,
        ).Z(),
        1,
      ),
      fill(
        spline(
          pen.M(0, 0).L(68, 0),
          [
            [68, 0],
            [61, 16],
            [45, 25],
            [35, 42],
            [17, 53],
            [0, 58],
          ],
          false,
          false,
        ).Z(),
      ),
    ],
  }),
  blobs("bubbles", "Blasen-Cluster", "kreise punkte gruppe blasen", {
    fit: "fixed",
    size: [60, 60],
    view: [100, 100],
    slots: ["main", "second", "accent"],
    stroke: 1,
    draw: pen => [
      fill(circle(pen, 38, 60, 32), 1),
      fill(circle(pen, 75, 30, 16)),
      fill(circle(pen, 80, 72, 9), 0, 0.55),
      line(circle(pen, 18, 18, 8), 2),
      fill(circle(pen, 56, 7, 4), 2),
      fill(circle(pen, 93, 52, 3.5)),
    ],
  }),
  blobs("bubbles-rising", "Aufsteigende Blasen", "kreise blasen aufsteigend senkrecht", {
    fit: "fixed",
    size: [33, 60],
    view: [55, 100],
    slots: ["main", "second"],
    stroke: 1,
    draw: pen => [
      fill(circle(pen, 26, 80, 18), 1),
      fill(circle(pen, 38, 49, 10)),
      line(circle(pen, 19, 30, 6.5)),
      fill(circle(pen, 35, 15, 4), 1),
      fill(circle(pen, 22, 4, 2.4)),
    ],
  }),
  blobs("soft-circle", "Weicher Kreis", "kreis schein leuchten weich halo", {
    fit: "fixed",
    size: [60, 60],
    view: [100, 100],
    slots: ["main"],
    draw: pen =>
      Array.from({ length: 16 }, (_, index) => fill(circle(pen, 50, 50, 49 * (1 - index / 17) ** 0.8), 0, 0.075)),
  }),
  blobs("circles-overlap", "Überlappende Kreise", "kreise überlappend transparent", {
    fit: "fixed",
    size: [75, 50],
    view: [150, 100],
    slots: ["main", "second"],
    draw: pen => [fill(circle(pen, 50, 50, 46), 1), fill(circle(pen, 100, 50, 46), 0, 0.82)],
  }),
];

// ---- Wellen & Bänder ----------------------------------------------------------------------------------------------

const WAVES: Draft[] = [
  waves("wave-top", "Welle oben", "kopf kopfzeile oberer rand", {
    fit: "free",
    size: [210, 52],
    view: [210, 60],
    slots: ["main", "second"],
    place: "top",
    draw: pen => [
      fill(waveArea(pen, 210, 60, waveline(210, 47, 6, 1.1, 0.6, 2.5, 2.3, 1.9), "top"), 1),
      fill(waveArea(pen, 210, 60, waveline(210, 28, 6, 0.9, 2.4, 2.5, 2.1, 0.3), "top")),
    ],
  }),
  waves("wave-bottom", "Welle unten", "fuß fußzeile unterer rand", {
    fit: "free",
    size: [210, 52],
    view: [210, 60],
    slots: ["main", "second"],
    place: "bottom",
    draw: pen => [
      fill(waveArea(pen, 210, 60, waveline(210, 13, 6, 1.1, 3.6, 2.5, 2.3, 0.4), "bottom"), 1),
      fill(waveArea(pen, 210, 60, waveline(210, 32, 6, 0.9, 0.8, 2.5, 2.1, 2.2), "bottom")),
    ],
  }),
  waves("wave-layers", "Wellen, geschichtet", "fuß unterer rand drei lagen", {
    fit: "free",
    size: [210, 62],
    view: [210, 70],
    slots: ["main", "second"],
    place: "bottom",
    draw: pen => [
      fill(waveArea(pen, 210, 70, waveline(210, 17, 6, 1.2, 0.4, 2, 2.6, 1.2), "bottom"), 1),
      fill(waveArea(pen, 210, 70, waveline(210, 35, 6, 1, 2.2, 2, 2.2, 0.2), "bottom"), 0, 0.4),
      fill(waveArea(pen, 210, 70, waveline(210, 53, 5, 0.8, 4.1, 1.8, 1.9, 2.6), "bottom")),
    ],
  }),
  waves("wave-side", "Welle seitlich", "linker rand senkrecht seite", {
    fit: "free",
    size: [40, 297],
    view: [40, 297],
    slots: ["main", "second"],
    place: "left",
    draw: pen => {
      const side = (f: (y: number) => number) => {
        pen.M(0, 0).L(f(0), 0);
        spline(
          pen,
          Array.from({ length: 29 }, (_, index) => {
            const y = (297 * index) / 28;
            return [f(y), y] as Point;
          }),
          false,
          false,
        );
        return pen.L(0, 297).Z();
      };
      return [
        fill(side(waveline(297, 30, 5, 1.2, 0.5, 2, 2.4, 1.6)), 1),
        fill(side(waveline(297, 17, 5, 1, 2.6, 2, 2.1, 0.4))),
      ];
    },
  }),
  waves("wave-lines", "Wellenlinien", "linien welle parallel ornament", {
    fit: "free",
    size: [80, 16],
    view: [200, 40],
    slots: ["main"],
    stroke: 1,
    thin: true,
    draw: pen => [
      line(
        (() => {
          for (let index = 0; index < 4; index++) curve(pen, waveline(200, 7 + index * 8.6, 3.6, 2, 0), 2, 198, 32);
          return pen;
        })(),
      ),
    ],
  }),
  waves("swoosh", "Schwung", "bogen band dynamisch pinsel", {
    fit: "free",
    size: [120, 60],
    view: [200, 100],
    slots: ["main", "second"],
    draw: pen => [
      fill(pen.M(2, 62).C(70, 64, 140, 38, 198, 4).C(150, 54, 80, 76, 2, 62).Z(), 1),
      fill(pen.M(2, 96).C(84, 98, 152, 66, 198, 18).C(146, 88, 70, 106, 2, 96).Z()),
    ],
  }),
  waves("swoosh-lines", "Schwunglinien", "linien bogen dynamisch fluss", {
    fit: "free",
    size: [120, 60],
    view: [200, 100],
    slots: ["main"],
    stroke: 1,
    thin: true,
    draw: pen =>
      Array.from({ length: 5 }, (_, index) =>
        line(pen.M(2, 52 + index * 11).C(60, 58 + index * 9, 130, 30 + index * 6, 198, 6 + index * 3), 0, {
          weight: 1 - index * 0.14,
        }),
      ),
  }),
  waves("band-corner", "Eckband", "ecke diagonal streifen band schräg", {
    fit: "free",
    size: [60, 60],
    view: [100, 100],
    slots: ["main", "second"],
    draw: pen => [
      fill(
        polygon(pen, [
          [100, 34],
          [100, 62],
          [62, 100],
          [34, 100],
        ]),
      ),
      fill(
        polygon(pen, [
          [100, 72],
          [100, 82],
          [82, 100],
          [72, 100],
        ]),
        1,
      ),
    ],
  }),
];

// ---- Muster ---------------------------------------------------------------------------------------------------------

/** Dots on a square grid or (staggered) in offset rows, as many whole dots as fit, centred. */
function dots(pen: Pen, c: DrawContext, step: number, radius: number, staggered: boolean) {
  const [sx, sy] = tileStep(c.w, c.h, [step, staggered ? step * 0.866 : step], c.scale);
  const r = sx * radius;
  const xs = tileAxis(c.w, sx, "inside", 2 * r);
  tileAxis(c.h, sy, "inside", 2 * r).forEach((y, row) => {
    const columns = staggered && row % 2 ? xs.slice(0, -1).map(x => x + sx / 2) : xs;
    for (const x of columns) circle(pen, x, y, r);
  });
  return pen;
}
/** Halftone: staggered dots whose radius follows `size(x, y)` (0…1), as a print-safe stand-in for a gradient. */
function halftone(pen: Pen, c: DrawContext, size: (x: number, y: number) => number) {
  const [sx, sy] = tileStep(c.w, c.h, [3.6, 3.6 * 0.866], c.scale);
  const max = sx * 0.5;
  const xs = tileAxis(c.w, sx, "inside", 2 * max);
  tileAxis(c.h, sy, "inside", 2 * max).forEach((y, row) => {
    for (const x of row % 2 ? xs.slice(0, -1).map(value => value + sx / 2) : xs) {
      const r = max * Math.max(0, Math.min(1, size(x, y)));
      if (r > sx * 0.035) circle(pen, x, y, r);
    }
  });
  return pen;
}
/** Straight lines through the frame at an angle (degrees), `step` apart, cut to the frame. */
function hatch(pen: Pen, c: DrawContext, angle: number, step: number) {
  const [s] = tileStep(c.w, c.h, [step, step], c.scale);
  const a = rad(angle);
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const nx = -dy;
  const ny = dx;
  const half = Math.hypot(c.w, c.h) / 2 + s;
  for (const offset of tileAxis(2 * half, s, "cover").map(value => value - half)) {
    const cx = c.w / 2 + nx * offset;
    const cy = c.h / 2 + ny * offset;
    const cut = clipSegment(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half, c.w, c.h);
    if (cut) pen.M(cut[0], cut[1]).L(cut[2], cut[3]);
  }
  return pen;
}

const PATTERNS: Draft[] = [
  patterns("pattern-dots", "Punktraster", "punkte raster gleichmäßig", {
    slots: ["main"],
    draw: (pen, c) => [fill(dots(pen, c, 5, 0.12, false))],
  }),
  patterns("pattern-dots-offset", "Punktraster versetzt", "punkte versetzt wabe", {
    slots: ["main"],
    draw: (pen, c) => [fill(dots(pen, c, 5, 0.11, true))],
  }),
  patterns("pattern-grid", "Linienraster", "gitter linien kariert raster", {
    slots: ["main"],
    stroke: 0.4,
    clip: true,
    draw: (pen, c) => {
      hatch(pen, c, 0, 6);
      hatch(pen, c, 90, 6);
      return [line(pen, 0, sharp)];
    },
  }),
  patterns("pattern-diagonal", "Diagonalen", "schräg linien diagonal streifen", {
    slots: ["main"],
    stroke: 0.5,
    clip: true,
    draw: (pen, c) => [line(hatch(pen, c, -45, 3.5), 0, sharp)],
  }),
  patterns("pattern-cross", "Kreuze", "plus kreuz zeichen raster", {
    slots: ["main"],
    stroke: 0.75,
    draw: (pen, c) => {
      const [s] = tileStep(c.w, c.h, [7, 7], c.scale);
      const arm = s * 0.13;
      const motif = 2 * arm + c.stroke;
      for (const y of tileAxis(c.h, s, "inside", motif))
        for (const x of tileAxis(c.w, s, "inside", motif))
          pen
            .M(x - arm, y)
            .L(x + arm, y)
            .M(x, y - arm)
            .L(x, y + arm);
      return [line(pen, 0, { cap: "butt" })];
    },
  }),
  patterns("pattern-rings", "Kreise-Muster", "kreise ringe raster", {
    slots: ["main"],
    stroke: 0.6,
    draw: (pen, c) => {
      const [s] = tileStep(c.w, c.h, [6, 6], c.scale);
      const r = s * 0.28;
      const motif = 2 * r + c.stroke;
      for (const y of tileAxis(c.h, s, "inside", motif))
        for (const x of tileAxis(c.w, s, "inside", motif)) circle(pen, x, y, r);
      return [line(pen)];
    },
  }),
  patterns("pattern-waves", "Wellenmuster", "wellen linien reihen", {
    slots: ["main"],
    stroke: 0.6,
    clip: true,
    draw: (pen, c) => {
      const [lambda, s] = tileStep(c.w, c.h, [9, 4.5], c.scale);
      const amp = s * 0.24;
      const start = c.w / 2 - Math.ceil(c.w / 2 / lambda + 1) * lambda;
      for (const y of tileAxis(c.h, s, "inside", 2 * amp + c.stroke)) sineRow(pen, start, c.w + lambda, y, amp, lambda);
      return [line(pen)];
    },
  }),
  patterns("pattern-zigzag", "Zickzack", "zickzack linien reihen chevron", {
    slots: ["main"],
    stroke: 0.6,
    clip: true,
    draw: (pen, c) => {
      const [lambda, s] = tileStep(c.w, c.h, [6, 4.5], c.scale);
      const amp = s * 0.22;
      const start = c.w / 2 - Math.ceil(c.w / 2 / lambda + 1) * lambda;
      for (const y of tileAxis(c.h, s, "inside", 2 * amp + c.stroke * 2)) {
        pen.M(start, y + amp);
        for (let x = start; x < c.w + lambda; x += lambda) pen.L(x + lambda / 2, y - amp).L(x + lambda, y + amp);
      }
      return [line(pen, 0, { cap: "butt", join: "miter" })];
    },
  }),
  patterns("halftone-fade", "Halbton-Verlauf", "verlauf punkte halbton raster übergang", {
    slots: ["main"],
    draw: (pen, c) => [fill(halftone(pen, c, (_, y) => (y / c.h) ** 1.15))],
  }),
  patterns("halftone-corner", "Halbton aus der Ecke", "verlauf punkte halbton ecke radial", {
    slots: ["main"],
    draw: (pen, c) => [fill(halftone(pen, c, (x, y) => 1 - Math.hypot(x, c.h - y) / (0.92 * Math.hypot(c.w, c.h))))],
  }),
];

// ---- Abstrakt -------------------------------------------------------------------------------------------------------

const ABSTRACT: Draft[] = [
  abstract("rings", "Ringe", "kreise konzentrisch ringe", {
    fit: "fixed",
    size: [56, 56],
    view: [100, 100],
    slots: ["main"],
    stroke: 0.8,
    thin: true,
    draw: pen => [
      line(
        (() => {
          for (const r of [48, 39, 30, 21, 12]) circle(pen, 50, 50, r);
          return pen;
        })(),
      ),
    ],
  }),
  abstract("arcs-corner", "Viertelbögen", "bögen ecke kreisbögen", {
    fit: "fixed",
    size: [56, 56],
    view: [100, 100],
    slots: ["main", "second"],
    stroke: 1,
    draw: pen => [
      fill(arc(pen.M(0, 100).L(0, 78), 0, 100, 22, 22, -90, 0, false).Z(), 1),
      line(
        (() => {
          for (const r of [38, 54, 70, 86]) arc(pen, 0, 100, r, r, -90, 0);
          return pen;
        })(),
        0,
        { cap: "butt" },
      ),
    ],
  }),
  abstract("confetti", "Konfetti", "konfetti feier streuen punkte", {
    fit: "fixed",
    size: [80, 50],
    view: [160, 100],
    slots: ["main", "second", "accent"],
    stroke: 1.8,
    draw: pen => {
      const next = random(11);
      const layers: GraphicLayer[] = [];
      for (let row = 0; row < 4; row++)
        for (let column = 0; column < 7; column++) {
          if (next() < 0.1) continue;
          const x = 13 + column * 22.3 + (next() - 0.5) * 11;
          const y = 13 + row * 24.6 + (next() - 0.5) * 10;
          const kind = Math.floor(next() * 4);
          const turn = next() * 360;
          const slot = Math.floor(next() * 3);
          if (kind === 0) {
            const a = rad(turn);
            layers.push(
              line(pen.M(x - Math.cos(a) * 5, y - Math.sin(a) * 5).L(x + Math.cos(a) * 5, y + Math.sin(a) * 5), slot),
            );
          } else if (kind === 1) layers.push(fill(circle(pen, x, y, 3.1), slot));
          else if (kind === 2)
            layers.push(
              fill(
                polygon(
                  pen,
                  burst(x, y, 5, 0.5, 3, turn).filter((_, index) => index % 2 === 0),
                ),
                slot,
              ),
            );
          else layers.push(line(circle(pen, x, y, 3.3), slot, { weight: 0.75 }));
        }
      return layers;
    },
  }),
  abstract("line-flourish", "Linienschwung", "linie schwung schleife kunst", {
    fit: "free",
    size: [100, 50],
    view: [200, 100],
    slots: ["main"],
    stroke: 1.2,
    thin: true,
    draw: pen => [
      line(
        pen
          .M(4, 86)
          .C(40, 84, 76, 62, 100, 40)
          .C(116, 24, 140, 18, 140, 34)
          .C(140, 50, 112, 54, 108, 38)
          .C(104, 24, 130, 14, 152, 16)
          .C(170, 18, 184, 19, 196, 13),
      ),
    ],
  }),
  abstract("rays", "Strahlen", "sonne strahlen sunburst glanz", {
    fit: "fixed",
    size: [60, 60],
    view: [100, 100],
    slots: ["main", "second"],
    draw: pen => {
      for (let index = 0; index < 18; index++) {
        const a0 = index * 20 - 90;
        arc(
          pen.M(50, 50).L(50 + 49 * Math.cos(rad(a0)), 50 + 49 * Math.sin(rad(a0))),
          50,
          50,
          49,
          49,
          a0,
          a0 + 10,
          false,
        ).Z();
      }
      return [fill(pen), fill(circle(pen, 50, 50, 15), 1)];
    },
  }),
  abstract("geometric", "Geometrisch", "bauhaus formen kreis halbkreis viertelkreis modern", {
    fit: "fixed",
    size: [56, 56],
    view: [100, 100],
    slots: ["main", "second", "accent"],
    draw: pen => [
      fill(arc(pen.M(48, 48).L(0, 48), 48, 48, 48, 48, 180, 270, false).Z()),
      fill(circle(pen, 76, 24, 22), 1),
      fill(arc(pen.M(0, 100), 24, 100, 24, 24, 180, 360, false).Z(), 1),
      fill(pen.M(52, 52).L(100, 52).L(100, 100).L(52, 100).Z(), 2),
      fill(arc(pen.M(52, 100).L(52, 52), 52, 100, 48, 48, 270, 360, false).Z()),
    ],
  }),
  abstract("dot-circle", "Punktkreis", "punkte kreis rund drehung", {
    fit: "fixed",
    size: [50, 50],
    view: [100, 100],
    slots: ["main"],
    draw: pen => {
      for (let index = 0; index < 30; index++) {
        const a = rad(-90 + index * 12);
        circle(pen, 50 + Math.cos(a) * 44, 50 + Math.sin(a) * 44, 4 - index * 0.115);
      }
      return [fill(pen)];
    },
  }),
  abstract("orbit", "Umlaufbahn", "kreis ring punkt bahn planet", {
    fit: "fixed",
    size: [56, 56],
    view: [100, 100],
    slots: ["main", "second", "accent"],
    stroke: 0.8,
    draw: pen => [
      line(circle(pen, 50, 50, 46)),
      fill(circle(pen, 58, 58, 24), 1),
      fill(circle(pen, 50 + 46 * Math.cos(rad(-40)), 50 + 46 * Math.sin(rad(-40)), 4.5), 2),
      fill(circle(pen, 50 + 46 * Math.cos(rad(150)), 50 + 46 * Math.sin(rad(150)), 2.2)),
    ],
  }),
];

// ---- Rahmen & Ecken -------------------------------------------------------------------------------------------------

/** Rectangle path inset by `inset` from the frame. */
const box = (pen: Pen, c: DrawContext, inset: number) =>
  polygon(pen, [
    [inset, inset],
    [c.w - inset, inset],
    [c.w - inset, c.h - inset],
    [inset, c.h - inset],
  ]);
/** L-shaped corners of `arm` length on the four corners, centred `inset` from the edges. */
function corners(pen: Pen, c: DrawContext, arm: number, inset: number) {
  const [l, t, r, b] = [inset, inset, c.w - inset, c.h - inset];
  polygon(
    pen,
    [
      [l, t + arm],
      [l, t],
      [l + arm, t],
    ],
    false,
  );
  polygon(
    pen,
    [
      [r - arm, t],
      [r, t],
      [r, t + arm],
    ],
    false,
  );
  polygon(
    pen,
    [
      [r, b - arm],
      [r, b],
      [r - arm, b],
    ],
    false,
  );
  polygon(
    pen,
    [
      [l + arm, b],
      [l, b],
      [l, b - arm],
    ],
    false,
  );
  return pen;
}
const armOf = (c: DrawContext, share = 0.2) => Math.max(3, Math.min(40, Math.min(c.w, c.h) * share));

const FRAMES: Draft[] = [
  frames("frame-corners", "Eckwinkel", "ecken winkel markierung", {
    size: [90, 60],
    stroke: 1.5,
    draw: (pen, c) => [line(corners(pen, c, armOf(c), c.stroke / 2), 0, sharp)],
  }),
  frames("frame-corner", "Eckwinkel einzeln", "ecke winkel oben links", {
    size: [36, 36],
    stroke: 2,
    draw: (pen, c) => [
      line(
        polygon(
          pen,
          [
            [c.stroke / 2, c.h],
            [c.stroke / 2, c.stroke / 2],
            [c.w, c.stroke / 2],
          ],
          false,
        ),
        0,
        sharp,
      ),
    ],
  }),
  frames("frame-thin", "Feiner Rahmen", "rahmen linie kontur rechteck", {
    size: [120, 80],
    stroke: 0.75,
    draw: (pen, c) => [line(box(pen, c, c.stroke / 2), 0, sharp)],
  }),
  frames("frame-double", "Doppelrahmen", "doppelt rahmen klassisch", {
    size: [120, 80],
    stroke: 1.2,
    draw: (pen, c) => [
      line(box(pen, c, c.stroke / 2), 0, sharp),
      line(box(pen, c, c.stroke + Math.max(1.4, c.stroke * 3.2)), 0, { ...sharp, weight: 0.45 }),
    ],
  }),
  frames("frame-accent", "Rahmen, Ecken betont", "rahmen ecken betont elegant", {
    size: [120, 80],
    stroke: 2,
    draw: (pen, c) => [
      line(box(pen, c, c.stroke / 2), 0, { ...sharp, weight: 0.25 }),
      line(corners(pen, c, armOf(c, 0.14), c.stroke / 2), 0, sharp),
    ],
  }),
  frames("frame-gap", "Rahmen mit Lücke", "rahmen offen überschrift titel lücke", {
    size: [120, 80],
    stroke: 1,
    draw: (pen, c) => {
      const s = c.stroke / 2;
      const gap = c.w * 0.42;
      return [
        line(
          polygon(
            pen,
            [
              [(c.w - gap) / 2, s],
              [s, s],
              [s, c.h - s],
              [c.w - s, c.h - s],
              [c.w - s, s],
              [(c.w + gap) / 2, s],
            ],
            false,
          ),
          0,
          sharp,
        ),
      ];
    },
  }),
  frames("brackets", "Eckige Klammern", "klammern eckig zitat hervorheben", {
    size: [90, 30],
    stroke: 1.5,
    draw: (pen, c) => {
      const s = c.stroke / 2;
      const arm = Math.max(1.5, Math.min(c.w * 0.07, c.h * 0.22, 10));
      polygon(
        pen,
        [
          [s + arm, s],
          [s, s],
          [s, c.h - s],
          [s + arm, c.h - s],
        ],
        false,
      );
      polygon(
        pen,
        [
          [c.w - s - arm, s],
          [c.w - s, s],
          [c.w - s, c.h - s],
          [c.w - s - arm, c.h - s],
        ],
        false,
      );
      return [line(pen, 0, sharp)];
    },
  }),
  frames("brackets-round", "Runde Klammern", "klammern rund zitat hervorheben", {
    size: [90, 30],
    stroke: 1.5,
    draw: (pen, c) => {
      const s = c.stroke / 2;
      const bow = Math.max(1.5, Math.min(c.w * 0.06, c.h * 0.18, 9));
      const control = (4 * s - (bow + s)) / 3;
      pen.M(bow + s, s).C(control, c.h * 0.3, control, c.h * 0.7, bow + s, c.h - s);
      pen.M(c.w - bow - s, s).C(c.w - control, c.h * 0.3, c.w - control, c.h * 0.7, c.w - bow - s, c.h - s);
      return [line(pen)];
    },
  }),
];

// ---- Akzente --------------------------------------------------------------------------------------------------------

/** Scalloped seal: `count` round bumps around a circle. */
function scallop(pen: Pen, cx: number, cy: number, r: number, count: number) {
  const step = 360 / count;
  const center = r / (1 + Math.sin(Math.PI / count) * 1.32);
  const bump = center * Math.sin(Math.PI / count) * 1.32;
  const valley = center * Math.cos(Math.PI / count) + Math.sqrt(bump ** 2 - (center * Math.sin(Math.PI / count)) ** 2);
  for (let index = 0; index < count; index++) {
    const theta = -90 + index * step;
    const c = [cx + Math.cos(rad(theta)) * center, cy + Math.sin(rad(theta)) * center];
    const from = [cx + Math.cos(rad(theta - step / 2)) * valley, cy + Math.sin(rad(theta - step / 2)) * valley];
    const to = [cx + Math.cos(rad(theta + step / 2)) * valley, cy + Math.sin(rad(theta + step / 2)) * valley];
    let a0 = (Math.atan2(from[1] - c[1], from[0] - c[0]) * 180) / Math.PI;
    let a1 = (Math.atan2(to[1] - c[1], to[0] - c[0]) * 180) / Math.PI;
    while (a0 > theta) a0 -= 360;
    while (a1 < theta) a1 += 360;
    while (a1 - a0 > 360) a1 -= 360;
    arc(pen, c[0], c[1], bump, bump, a0, a1, index === 0);
  }
  return pen.Z();
}

const ACCENTS: Draft[] = [
  accents("underline", "Unterstreichung", "unterstreichen handschrift strich betonen", {
    fit: "free",
    size: [60, 7],
    view: [200, 24],
    slots: ["main"],
    stroke: 2.5,
    thin: true,
    draw: pen => [
      line(
        spline(pen, [
          [5, 16],
          [60, 12.6],
          [120, 11.2],
          [168, 10.6],
          [195, 7.5],
        ]),
      ),
    ],
  }),
  accents("underline-double", "Doppelt unterstrichen", "unterstreichen doppelt handschrift", {
    fit: "free",
    size: [60, 8],
    view: [200, 28],
    slots: ["main"],
    stroke: 2,
    thin: true,
    draw: pen => [
      line(
        spline(pen, [
          [5, 10],
          [70, 7.8],
          [140, 7.2],
          [195, 5],
        ]),
      ),
      line(
        spline(pen, [
          [24, 21],
          [90, 18.4],
          [150, 18.2],
          [182, 16.4],
        ]),
      ),
    ],
  }),
  accents("underline-loop", "Unterstreichung mit Schwung", "unterstreichen schwung zurück handschrift", {
    fit: "free",
    size: [60, 9],
    view: [200, 32],
    slots: ["main"],
    stroke: 2,
    thin: true,
    draw: pen => [
      line(
        spline(pen, [
          [5, 11],
          [80, 8],
          [160, 5.6],
          [194, 6.4],
          [178, 14.5],
          [112, 20],
          [40, 27],
        ]),
      ),
    ],
  }),
  accents("circle-hand", "Kringel", "kreis umkreisen handschrift markieren", {
    fit: "free",
    size: [60, 28],
    view: [200, 100],
    slots: ["main"],
    stroke: 2,
    thin: true,
    draw: pen => {
      const points: Point[] = [];
      for (let index = 0; index <= 15; index++) {
        const a = rad(196 + index * 26.5);
        const grow = 1 - index * 0.004;
        points.push([
          100 + Math.cos(a) * 93 * grow * (1 + 0.025 * Math.sin(index * 1.7)),
          50 + Math.sin(a) * 42 * grow + index * 0.35,
        ]);
      }
      return [line(spline(pen, points))];
    },
  }),
  accents("marker", "Marker-Strich", "textmarker hervorheben marker pinsel", {
    fit: "free",
    size: [60, 11],
    view: [200, 40],
    slots: ["main"],
    draw: pen => [
      fill(
        pen
          .M(7, 9)
          .C(60, 5, 130, 8, 192, 5)
          .L(197, 12)
          .L(193, 19)
          .L(196, 27)
          .L(191, 33)
          .C(130, 35, 70, 32, 4, 36)
          .L(8, 27)
          .L(3, 20)
          .L(8, 14)
          .Z(),
      ),
    ],
  }),
  accents("arrow-hand", "Pfeil, handgezeichnet", "pfeil handschrift hinweis zeigen", {
    fit: "fixed",
    size: [36, 24],
    view: [120, 80],
    slots: ["main"],
    stroke: 2,
    draw: pen => [
      line(
        spline(pen, [
          [8, 72],
          [26, 46],
          [58, 26],
          [108, 15],
        ]),
      ),
      line(head(pen, [108, 15], [50, -11], 16, 32)),
    ],
  }),
  accents("arrow-loop", "Pfeil mit Schlaufe", "pfeil schlaufe handschrift hinweis", {
    fit: "fixed",
    size: [42, 26],
    view: [150, 92],
    slots: ["main"],
    stroke: 2,
    draw: pen => [
      line(
        spline(pen, [
          [6, 80],
          [40, 76],
          [68, 58],
          [76, 36],
          [64, 26],
          [52, 36],
          [62, 54],
          [96, 58],
          [138, 30],
        ]),
      ),
      line(head(pen, [138, 30], [42, -28], 16, 32)),
    ],
  }),
  accents("sparkle", "Funkeln", "stern funkeln glanz glitzer", {
    fit: "fixed",
    size: [20, 20],
    view: [100, 100],
    slots: ["main"],
    draw: pen => [fill(sparkle(pen, 50, 50, 49))],
  }),
  accents("sparkles", "Funkeln, Gruppe", "sterne funkeln glanz glitzer gruppe", {
    fit: "fixed",
    size: [30, 30],
    view: [100, 100],
    slots: ["main", "accent"],
    draw: pen => [fill(sparkle(pen, 38, 60, 36)), fill(sparkle(pen, 80, 20, 17), 1), fill(sparkle(pen, 86, 76, 9))],
  }),
  accents("badge-burst", "Siegel, Zacken", "siegel stern zacken störer badge neu", {
    fit: "fixed",
    size: [40, 40],
    view: [100, 100],
    slots: ["main", "second"],
    stroke: 0.8,
    draw: pen => [fill(polygon(pen, burst(50, 50, 49, 0.88, 24))), line(circle(pen, 50, 50, 36), 1)],
  }),
  accents("badge-scallop", "Siegel, gewellt", "siegel rosette badge plakette", {
    fit: "fixed",
    size: [40, 40],
    view: [100, 100],
    slots: ["main", "second"],
    stroke: 0.8,
    draw: pen => [fill(scallop(pen, 50, 50, 49, 16)), line(circle(pen, 50, 50, 35), 1)],
  }),
  accents("divider-diamond", "Trenner mit Raute", "trenner trennlinie ornament raute", {
    fit: "free",
    size: [80, 4],
    slots: ["main"],
    stroke: 0.75,
    thin: true,
    draw: (pen, c) => {
      const y = c.h / 2;
      const d = Math.min(c.h * 0.95, 4.5, c.w * 0.2) / 2;
      const gap = d * 1.4;
      const lines = line(
        pen
          .M(0, y)
          .L(c.w / 2 - gap, y)
          .M(c.w / 2 + gap, y)
          .L(c.w, y),
        0,
        { cap: "butt" },
      );
      return [
        lines,
        fill(
          polygon(pen, [
            [c.w / 2, y - d],
            [c.w / 2 + d, y],
            [c.w / 2, y + d],
            [c.w / 2 - d, y],
          ]),
        ),
      ];
    },
  }),
  accents("divider-dots", "Trenner mit Punkten", "trenner trennlinie punkte ornament", {
    fit: "free",
    size: [80, 4],
    slots: ["main"],
    stroke: 0.75,
    thin: true,
    draw: (pen, c) => {
      const y = c.h / 2;
      const r = Math.min(c.h * 0.24, 1.1, c.w * 0.03);
      const space = r * 3.4;
      const gap = space + r * 3;
      const lines = line(
        pen
          .M(0, y)
          .L(c.w / 2 - gap, y)
          .M(c.w / 2 + gap, y)
          .L(c.w, y),
        0,
        { cap: "butt" },
      );
      for (const x of [-space, 0, space]) circle(pen, c.w / 2 + x, y, r);
      return [lines, fill(pen)];
    },
  }),
  accents("emphasis", "Betonungsstriche", "striche betonen aufmerksamkeit comic", {
    fit: "fixed",
    size: [16, 16],
    view: [60, 60],
    slots: ["main"],
    stroke: 2,
    draw: pen => {
      for (const a of [200, 228, 256])
        pen
          .M(56 + Math.cos(rad(a)) * 24, 56 + Math.sin(rad(a)) * 24)
          .L(56 + Math.cos(rad(a)) * 52, 56 + Math.sin(rad(a)) * 52);
      return [line(pen)];
    },
  }),
];

// ---- English names and search words ----------------------------------------------------------------------------------

const ENGLISH: Record<string, [label: string, keywords: string]> = {
  "blob-soft": ["Soft blob", "organic shape spot area"],
  "blob-wide": ["Blob, wide", "organic shape spot area landscape wide"],
  "blob-outline": ["Blob with outline", "organic line outline"],
  "blob-duo": ["Two blobs", "organic overlapping pair"],
  "blob-corner": ["Corner blob", "corner organic area top left"],
  bubbles: ["Bubble cluster", "circles dots group bubbles"],
  "bubbles-rising": ["Rising bubbles", "circles bubbles rising vertical"],
  "soft-circle": ["Soft circle", "circle glow soft halo"],
  "circles-overlap": ["Overlapping circles", "circles overlapping transparent"],
  "wave-top": ["Wave at the top", "header top edge"],
  "wave-bottom": ["Wave at the bottom", "footer bottom edge"],
  "wave-layers": ["Layered waves", "footer bottom edge three layers"],
  "wave-side": ["Wave at the side", "left edge vertical side"],
  "wave-lines": ["Wavy lines", "lines wave parallel ornament"],
  swoosh: ["Swoosh", "arc band dynamic brush"],
  "swoosh-lines": ["Swoosh lines", "lines arc dynamic flow"],
  "band-corner": ["Corner band", "corner diagonal stripe band slanted"],
  "pattern-dots": ["Dot grid", "dots grid even"],
  "pattern-dots-offset": ["Offset dot grid", "dots offset staggered honeycomb"],
  "pattern-grid": ["Line grid", "grid lines squared"],
  "pattern-diagonal": ["Diagonals", "slanted lines diagonal stripes"],
  "pattern-cross": ["Crosses", "plus cross sign grid"],
  "pattern-rings": ["Circle pattern", "circles rings grid"],
  "pattern-waves": ["Wave pattern", "waves lines rows"],
  "pattern-zigzag": ["Zigzag", "zigzag lines rows chevron"],
  "halftone-fade": ["Halftone fade", "gradient dots halftone grid transition"],
  "halftone-corner": ["Halftone from the corner", "gradient dots halftone corner radial"],
  rings: ["Rings", "circles concentric rings"],
  "arcs-corner": ["Quarter arcs", "arcs corner circular arcs"],
  confetti: ["Confetti", "confetti party celebration scatter dots"],
  "line-flourish": ["Line flourish", "line swing loop art"],
  rays: ["Rays", "sun rays sunburst shine"],
  geometric: ["Geometric", "bauhaus shapes circle semicircle quarter circle modern"],
  "dot-circle": ["Dot circle", "dots circle round rotation"],
  orbit: ["Orbit", "circle ring dot path planet"],
  "frame-corners": ["Corner marks", "corners angles marking"],
  "frame-corner": ["Single corner mark", "corner angle top left"],
  "frame-thin": ["Fine frame", "frame line outline rectangle"],
  "frame-double": ["Double frame", "double frame classic"],
  "frame-accent": ["Frame with bold corners", "frame corners emphasised elegant"],
  "frame-gap": ["Frame with a gap", "frame open heading title gap"],
  brackets: ["Square brackets", "brackets square quote highlight"],
  "brackets-round": ["Round brackets", "brackets round parentheses quote highlight"],
  underline: ["Underline", "underline handwriting stroke emphasis"],
  "underline-double": ["Double underline", "underline double handwriting"],
  "underline-loop": ["Underline with a loop", "underline swing back handwriting"],
  "circle-hand": ["Hand-drawn circle", "circle encircle handwriting mark"],
  marker: ["Marker stroke", "highlighter highlight marker brush"],
  "arrow-hand": ["Hand-drawn arrow", "arrow handwriting hint point"],
  "arrow-loop": ["Arrow with a loop", "arrow loop handwriting hint"],
  sparkle: ["Sparkle", "star sparkle shine glitter"],
  sparkles: ["Sparkles", "stars sparkle shine glitter group"],
  "badge-burst": ["Starburst badge", "seal star burst badge new sticker"],
  "badge-scallop": ["Scalloped badge", "seal rosette badge plaque"],
  "divider-diamond": ["Divider with diamond", "divider rule ornament diamond"],
  "divider-dots": ["Divider with dots", "divider rule dots ornament"],
  emphasis: ["Emphasis lines", "strokes emphasis attention comic"],
};
const EXTRA_WORDS: Partial<Record<GraphicDef["category"], string>> = {
  patterns: " pattern background",
  frames: " frame",
};

export const GRAPHICS: GraphicDef[] = [...BLOBS, ...WAVES, ...PATTERNS, ...ABSTRACT, ...FRAMES, ...ACCENTS].map(def => {
  const [labelEn, keywordsEn] = ENGLISH[def.id] ?? [def.label, def.keywords];
  return { ...def, labelEn, keywordsEn: keywordsEn + (EXTRA_WORDS[def.category] ?? "") };
});
