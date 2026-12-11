import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  SHAPE_INFO,
  SHAPE_KINDS,
  areaPath,
  arrowHead,
  boundsOf,
  constrainAngle,
  curveControl,
  headSize,
  lineArt,
  lineFrame,
  lineGeometry,
  lineMeasure,
  linePageGeometry,
  moveLinePoint,
  polygonPath,
  polygonPoints,
  quadBounds,
  quadPoint,
  quadSegment,
  quadToCubic,
  refitLine,
  shapeHitPath,
  shapeParts,
  strokeDash,
  wavePath,
  type LineGeometry,
  type Point,
  type ShapeKind,
} from "../src/lib/flyers/shapes";
import { blankDocument, documentSchema, type FlyerDocument, type ShapeElement } from "../src/lib/flyers/schema";
import { renderFlyerPdf } from "../src/lib/flyers/pdf-render";
import { faceKey, type FontFace } from "../src/lib/flyers/fonts";
import { contextActions } from "../src/lib/flyers/touch";
import { ptToMm } from "../src/lib/flyers/units";

const near = (a: number, b: number, tolerance = 0.01, message = "") =>
  assert(Math.abs(a - b) <= tolerance, `${message} ${a} ≠ ${b}`);
const nearPoint = (a: Point, b: Point, tolerance = 0.01, message = "") => {
  near(a.x, b.x, tolerance, `${message} x`);
  near(a.y, b.y, tolerance, `${message} y`);
};
/** The commands of a path and the points it passes or uses as controls (H and V become points too). */
function parse(d: string) {
  const commands = d.replace(/[^A-Za-z]/g, "");
  const points: Point[] = [];
  let current = { x: 0, y: 0 };
  for (const [, command, args] of d.matchAll(/([MLHVCZ])([^MLHVCZ]*)/g)) {
    const numbers = (args.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) ?? []).map(Number);
    if (command === "H") {
      for (const x of numbers) {
        current = { x, y: current.y };
        points.push(current);
      }
      continue;
    }
    if (command === "V") {
      for (const y of numbers) {
        current = { x: current.x, y };
        points.push(current);
      }
      continue;
    }
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      current = { x: numbers[index], y: numbers[index + 1] };
      points.push(current);
    }
  }
  return { commands, points };
}
const shape = (kind: ShapeKind, extra: Partial<ShapeElement> = {}): ShapeElement => ({
  id: `s-${kind}`,
  type: "shape",
  shape: kind,
  x: 10,
  y: 10,
  w: 40,
  h: 30,
  rotation: 0,
  opacity: 1,
  fill: "#d5eafa",
  stroke: null,
  strokeWidth: 1,
  radius: 0,
  dash: "solid",
  ...extra,
});

test("polygons fill their frame and keep their corner count", () => {
  const frame = { x: 2, y: 3, w: 40, h: 30 };
  const corners: Partial<Record<ShapeKind, number>> = {
    triangle: 3,
    diamond: 4,
    pentagon: 5,
    hexagon: 6,
    star: 10,
    banner: 6,
    chevron: 6,
    "arrow-right": 7,
    "arrow-left": 7,
    "arrow-up": 7,
    "arrow-down": 7,
    "arrow-double": 10,
  };
  for (const [kind, count] of Object.entries(corners) as [ShapeKind, number][]) {
    const points = polygonPoints(kind, frame)!;
    assert.equal(points.length, count, kind);
    const box = boundsOf(points);
    near(box.x, frame.x, 0.01, kind);
    near(box.y, frame.y, 0.01, kind);
    near(box.w, frame.w, 0.01, kind);
    near(box.h, frame.h, 0.01, kind);
  }
  // Regular shapes: a pentagon's sides are equal before it is stretched to its frame.
  const pentagon = polygonPoints("pentagon", { x: 0, y: 0, w: 1.902, h: 1.809 })!;
  const sides = pentagon.map((point, index) =>
    Math.hypot(point.x - pentagon[(index + 1) % 5].x, point.y - pentagon[(index + 1) % 5].y),
  );
  for (const side of sides) near(side, sides[0], 0.002, "pentagon side");
  // Block arrows point where their name says.
  const tip = (kind: ShapeKind) => {
    const points = polygonPoints(kind, { x: 0, y: 0, w: 40, h: 40 })!;
    return points.find(
      point =>
        [point.x, point.y].some(value => value === 0 || value === 40) &&
        points.filter(other => other.x === point.x).length === 1 &&
        points.filter(other => other.y === point.y).length === 1,
    );
  };
  assert.deepEqual(tip("arrow-right"), { x: 40, y: 20 });
  assert.deepEqual(tip("arrow-left"), { x: 0, y: 20 });
  assert.deepEqual(tip("arrow-up"), { x: 20, y: 0 });
  assert.deepEqual(tip("arrow-down"), { x: 20, y: 40 });
  assert.equal(polygonPoints("heart", frame), null);
});

test("rounded polygon corners are arcs that meet the edges, smaller where edges are short", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 20 },
    { x: 0, y: 20 },
  ];
  const { commands, points } = parse(polygonPath(square, 4));
  assert.equal(commands, "MCLCLCLCZ");
  nearPoint(points[0], { x: 0, y: 4 }, 0.001, "starts where the first arc begins");
  nearPoint(points[3], { x: 4, y: 0 }, 0.001, "first arc ends on the top edge");
  // Same handle length as the rounded rectangle (0.5523 × r) for right angles.
  nearPoint(points[1], { x: 0, y: 4 - 4 * 0.5523 }, 0.002, "circular handle");
  // A huge radius is limited to 45 % of the shorter edge.
  const big = parse(polygonPath(square, 100)).points;
  nearPoint(big[0], { x: 0, y: 9 }, 0.001);
  assert.equal(parse(polygonPath(square, 0)).commands, "MLLLZ");
  assert.equal(polygonPath(square.slice(0, 2), 3), "", "no polygon from two points");
});

test("every area outline uses only M, L, H, V, C and Z (no Q) and lies inside its frame, stroke included", () => {
  for (const kind of SHAPE_KINDS.filter(kind => SHAPE_INFO[kind].nature === "area")) {
    for (const radius of [0, 3]) {
      const stroke = 2;
      const d = areaPath(kind, 40, 30, radius, stroke);
      const { commands, points } = parse(d);
      assert.match(commands, /^M[LHVCZ]+$/, `${kind}: ${commands}`);
      assert(commands.endsWith("Z"), `${kind} is closed`);
      for (const point of points)
        assert(
          point.x >= stroke / 2 - 0.001 &&
            point.x <= 40 - stroke / 2 + 0.001 &&
            point.y >= stroke / 2 - 0.001 &&
            point.y <= 30 - stroke / 2 + 0.001,
          `${kind} r=${radius}: ${JSON.stringify(point)}`,
        );
    }
  }
  assert.match(wavePath(50, 8, 0.5), /^M[\d. -]+(C[\d. -]+){4}$/);
});

test("quadratic curves: control point, pieces, cubic form and exact bounds", () => {
  const g: LineGeometry = { p1: { x: 0, y: 10 }, p2: { x: 20, y: 10 }, bend: { x: 10, y: 0 } };
  const q = curveControl(g)!;
  assert.deepEqual(q, { x: 10, y: -10 });
  nearPoint(quadPoint(g.p1, q, g.p2, 0.5), g.bend!, 1e-9, "the curve runs through its bend handle");
  const box = quadBounds(g.p1, q, g.p2);
  near(box.y, 0, 1e-9, "top of the curve, not of its control point");
  near(box.h, 10, 1e-9);
  near(box.w, 20, 1e-9);
  // A piece of the curve is again the same curve.
  const [a, c, b] = quadSegment(g.p1, q, g.p2, 0.2, 0.7);
  for (const t of [0, 0.3, 0.5, 1])
    nearPoint(quadPoint(a, c, b, t), quadPoint(g.p1, q, g.p2, 0.2 + t * 0.5), 1e-9, `piece at ${t}`);
  // The cubic form traces the same points.
  const [c1, c2] = quadToCubic(g.p1, q, g.p2);
  for (const t of [0.1, 0.25, 0.5, 0.9]) {
    const s = 1 - t;
    const cubic = {
      x: s ** 3 * g.p1.x + 3 * s * s * t * c1.x + 3 * s * t * t * c2.x + t ** 3 * g.p2.x,
      y: s ** 3 * g.p1.y + 3 * s * s * t * c1.y + 3 * s * t * t * c2.y + t ** 3 * g.p2.y,
    };
    nearPoint(cubic, quadPoint(g.p1, q, g.p2, t), 1e-9, `cubic at ${t}`);
  }
  // Extremes in x as well (an S-free curve bulging sideways).
  const side = quadBounds({ x: 0, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 20 });
  near(side.w, 10, 1e-9);
});

test("arrowheads sit on the end point and point along the line", () => {
  const s = ptToMm(1.5);
  const size = headSize(s);
  const filled = arrowHead("filled", { x: 50, y: 10 }, { x: 1, y: 0 }, s)!;
  assert.equal(filled.mode, "fill");
  const tri = parse(filled.d).points;
  nearPoint(tri[0], { x: 50, y: 10 }, 1e-4, "tip on the end point");
  near(tri[1].x, 50 - size.length, 1e-4);
  near(Math.abs(tri[1].y - tri[2].y), 2 * size.half, 1e-4);
  const open = arrowHead("open", { x: 50, y: 10 }, { x: 1, y: 0 }, s)!;
  const [wing, apex] = parse(open.d).points;
  // The outer corner of the mitred stroke lands on the end point.
  const halfAngle = Math.atan2(size.half, size.length);
  near(apex.x + s / 2 / Math.sin(halfAngle), 50, 1e-3, "mitre tip");
  assert(wing.x < apex.x);
  const down = arrowHead("filled", { x: 0, y: 0 }, { x: 0, y: 1 }, s)!;
  const base = parse(down.d).points;
  near(base[1].y, -size.length, 1e-4, "pointing down: base above the tip");
  assert.equal(arrowHead("none", { x: 0, y: 0 }, { x: 1, y: 0 }, s), null);
  const circle = arrowHead("circle", { x: 5, y: 5 }, { x: 1, y: 0 }, s)!;
  near(circle.extent.x + circle.extent.w / 2, 5, 1e-6);
  const bar = arrowHead("bar", { x: 5, y: 5 }, { x: 1, y: 0 }, s)!;
  const ends = parse(bar.d).points;
  near(ends[0].x, 5);
  near(ends[1].x, 5);
});

test("lines stop short inside their arrowheads; curves end along their tangent", () => {
  const s = 0.5;
  const art = lineArt({ p1: { x: 0, y: 0 }, p2: { x: 40, y: 0 } }, s, "open", "filled");
  const [from, to] = parse(art.d).points;
  near(from.x, s * 1.25, 1e-4, "start trimmed for the open head");
  near(to.x, 40 - headSize(s).length / 2, 1e-4, "end trimmed into the filled head");
  assert.equal(art.heads.length, 2);
  assert(art.extent.x <= 0 && art.extent.x + art.extent.w >= 40, "extent covers both tips");
  // A curve bending up: the end arrow points down-right, along the tangent at the end.
  const curve = lineArt({ p1: { x: 0, y: 20 }, p2: { x: 40, y: 20 }, bend: { x: 20, y: 0 } }, s, "none", "filled");
  const tip = parse(curve.heads[0].d).points;
  const baseMiddle = { x: (tip[1].x + tip[2].x) / 2, y: (tip[1].y + tip[2].y) / 2 };
  const direction = (Math.atan2(tip[0].y - baseMiddle.y, tip[0].x - baseMiddle.x) * 180) / Math.PI;
  near(
    direction,
    (Math.atan2(40, 20) * 180) / Math.PI,
    0.5,
    "tangent at the end: from the control point (20/-20) to the end",
  );
  assert.match(parse(curve.d).commands, /^MC$/, "curves are cubic paths");
  near(curve.extent.y, 0 - s / 2, 0.01, "extent from the curve itself, not its control point");
  // Very short lines: the shortening never swallows the line.
  const short = lineArt({ p1: { x: 0, y: 0 }, p2: { x: 1, y: 0 } }, 2, "filled", "filled");
  const piece = parse(short.d).points;
  assert(piece[1].x - piece[0].x >= 0.09, "something of the line remains");
});

test("a line frame fits around stroke and arrowheads and maps back to the same points", () => {
  const style = { stroke: "#1f4d45", strokeWidth: 1.5, arrowStart: "none" as const, arrowEnd: "filled" as const };
  const g: LineGeometry = { p1: { x: 20, y: 40 }, p2: { x: 80, y: 10 } };
  const frame = lineFrame(g, style);
  const element = shape("line", { ...frame, fill: null, ...style });
  const back = linePageGeometry(element);
  nearPoint(back.p1, g.p1, 0.02, "start");
  nearPoint(back.p2, g.p2, 0.02, "end");
  assert.equal(frame.rotation, 0);
  const art = lineArt(lineGeometry(element), ptToMm(1.5), "none", "filled");
  assert(
    art.extent.x >= -0.01 &&
      art.extent.y >= -0.01 &&
      art.extent.x + art.extent.w <= frame.w + 0.01 &&
      art.extent.y + art.extent.h <= frame.h + 0.01,
    "drawing inside the frame",
  );
  // A horizontal line keeps a minimum height of half a millimetre.
  assert(
    lineFrame({ p1: { x: 0, y: 5 }, p2: { x: 30, y: 5 } }, { ...style, strokeWidth: 0.25, arrowEnd: "none" }).h >= 0.5,
  );
  // Curves: the frame follows the curve's bounds, the bend is stored in it.
  const curve = lineFrame(
    { p1: { x: 0, y: 30 }, p2: { x: 40, y: 30 }, bend: { x: 20, y: 10 } },
    { ...style, arrowEnd: "none" },
  );
  near(curve.y, 10 - ptToMm(1.5) / 2, 0.02);
  assert(curve.bend);
  // Lines saved before end points existed (rotated, 3 mm high) keep their place after refitting.
  const legacy = shape("line", {
    x: 40,
    y: 60,
    w: 50,
    h: 3,
    rotation: 30,
    fill: null,
    stroke: "#000000",
    strokeWidth: 2,
  });
  const before = linePageGeometry(legacy);
  const refit = refitLine(legacy);
  const after = linePageGeometry(refit);
  nearPoint(after.p1, before.p1, 0.02, "legacy start");
  nearPoint(after.p2, before.p2, 0.02, "legacy end");
  assert.equal(refit.rotation, 0);
  assert.deepEqual(refitLine(shape("rect")), shape("rect"), "areas are left alone");
});

test("moving end points: curves keep their bend relative to the line, Shift turns in 15° steps", () => {
  const g: LineGeometry = { p1: { x: 0, y: 0 }, p2: { x: 20, y: 0 }, bend: { x: 10, y: -5 } };
  const moved = moveLinePoint(g, "end", { x: 0, y: 20 });
  nearPoint(moved.bend!, { x: 5, y: 10 }, 1e-9, "bend turned with the line (to its left side)");
  assert.deepEqual(moveLinePoint(g, "bend", { x: 3, y: 3 }).bend, { x: 3, y: 3 });
  assert.deepEqual(moveLinePoint({ p1: g.p1, p2: g.p2 }, "start", { x: 5, y: 5 }), { p1: { x: 5, y: 5 }, p2: g.p2 });
  nearPoint(constrainAngle({ x: 0, y: 0 }, { x: 10, y: 1 }), { x: Math.hypot(10, 1), y: 0 }, 1e-9, "snaps to 0°");
  const diagonal = constrainAngle({ x: 0, y: 0 }, { x: 10, y: 9 });
  near((Math.atan2(diagonal.y, diagonal.x) * 180) / Math.PI, 45, 1e-9);
  const step = constrainAngle({ x: 0, y: 0 }, { x: 10, y: -2.5 });
  near((Math.atan2(-step.y, step.x) * 180) / Math.PI, 15, 1e-9);
  assert.deepEqual(lineMeasure({ p1: { x: 0, y: 0 }, p2: { x: 0, y: -10 } }), { length: 10, angle: 90 });
  assert.equal(lineMeasure({ p1: { x: 0, y: 0 }, p2: { x: -10, y: 0 } }).angle, 180);
});

test("shape parts: legacy shapes draw as before, lines have hit paths, dashes make room for round caps", () => {
  const rect = shapeParts(shape("rect", { stroke: "#000000", strokeWidth: 2.8346, radius: 4 }));
  assert.equal(rect.length, 1);
  assert.equal(rect[0].fill, "#d5eafa");
  near(rect[0].width, 1, 1e-4);
  assert.equal(rect[0].join, "miter");
  const legacy = shapeParts(
    shape("line", { w: 50, h: 3, fill: null, stroke: "#1f4d45", strokeWidth: 1.5, dash: "dotted" }),
  );
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].cap, "round", "dots are round");
  assert.deepEqual(
    parse(legacy[0].d).points,
    [
      { x: 0, y: 1.5 },
      { x: 50, y: 1.5 },
    ],
    "across the middle of the frame",
  );
  assert.equal(shapeParts(shape("line", { stroke: null })).length, 0, "a line without colour draws nothing");
  const arrow = shapeParts(
    shape("curve", {
      fill: null,
      stroke: "#000000",
      arrowStart: "circle",
      arrowEnd: "open",
      ends: { x1: 0, y1: 1, x2: 1, y2: 1 },
      bend: { x: 0.5, y: 0 },
    }),
  );
  assert.equal(arrow.length, 3);
  assert.equal(arrow[1].fill, "#000000");
  assert.equal(arrow[2].stroke, "#000000");
  assert.equal(arrow[2].dash, undefined, "heads are never dashed");
  assert(shapeHitPath(shape("line")));
  assert(shapeHitPath(shape("wave")));
  assert.equal(shapeHitPath(shape("star")), null);
  assert.deepEqual(strokeDash("dashed", 1, "butt"), [3, 2]);
  assert.deepEqual(strokeDash("dashed", 1, "round"), [2, 3]);
  assert.equal(strokeDash("solid", 1, "round"), undefined);
});

test("the schema accepts the new shapes and keeps existing documents valid", () => {
  const doc = blankDocument("a5-1");
  doc.panels[0].elements.push(
    shape("rect"),
    shape("ellipse", { id: "e" }),
    { ...shape("line", { id: "old" }), h: 3 },
    ...SHAPE_KINDS.map(kind => shape(kind, { id: `new-${kind}` })),
    shape("curve", {
      id: "curved",
      ends: { x1: 0, y1: 1, x2: 1, y2: 1 },
      bend: { x: 0.5, y: 0 },
      arrowStart: "bar",
      arrowEnd: "open",
      cap: "round",
    }),
  );
  const parsed = documentSchema.safeParse(doc);
  assert(parsed.success, JSON.stringify(!parsed.success && parsed.error.issues[0]));
  const bad = (patch: object) => {
    const copy = structuredClone(doc) as FlyerDocument;
    Object.assign(copy.panels[0].elements[0], patch);
    return documentSchema.safeParse(copy).success;
  };
  assert.equal(bad({ shape: "cloud" }), false);
  assert.equal(bad({ arrowEnd: "harpoon" }), false);
  assert.equal(bad({ cap: "square" }), false);
  assert.equal(bad({ ends: { x1: 0, y1: 0, x2: 9, y2: 0 } }), false, "end points far outside the frame");
});

test("context bar: lines offer arrowheads, areas with corners their rounding", () => {
  const common = ["position", "select", "duplicate", "lock", "delete", "more"];
  assert.deepEqual(contextActions([{ type: "shape", shape: "curve" }]), ["stroke", "ends", ...common]);
  assert.deepEqual(contextActions([{ type: "shape", shape: "wave" }]), ["stroke", ...common]);
  assert.deepEqual(contextActions([{ type: "shape", shape: "star" }]), ["fill", "stroke", "radius", ...common]);
  assert.deepEqual(contextActions([{ type: "shape", shape: "heart" }]), ["fill", "stroke", ...common]);
  assert.deepEqual(
    contextActions([
      { type: "shape", shape: "line" },
      { type: "shape", shape: "star" },
    ]),
    ["fill", "stroke", ...common],
  );
});

const hasPoppler = spawnSync("pdftoppm", ["-v"]).status === 0;
const loadFont = async (face: FontFace) => new Uint8Array(readFileSync(`src/assets/flyer-fonts/${faceKey(face)}.ttf`));

test("every shape is drawn as vector paths in the PDF", async () => {
  const doc = blankDocument("a4-1");
  const kinds = SHAPE_KINDS.filter(kind => SHAPE_INFO[kind].nature === "area");
  kinds.forEach((kind, index) =>
    doc.panels[0].elements.push(
      shape(kind, {
        id: `a${index}`,
        x: 10 + (index % 5) * 38,
        y: 10 + Math.floor(index / 5) * 34,
        w: 32,
        h: 28,
        fill: "#1c3fd0",
        stroke: "#d01c1c",
        strokeWidth: 2,
        radius: SHAPE_INFO[kind].radius ? 3 : 0,
      }),
    ),
  );
  const line = (id: string, g: LineGeometry, extra: Partial<ShapeElement>) =>
    shape(extra.shape ?? "line", {
      id,
      fill: null,
      stroke: "#1c9a2e",
      strokeWidth: 3,
      ...lineFrame(g, { stroke: "#1c9a2e", strokeWidth: 3, arrowStart: extra.arrowStart, arrowEnd: extra.arrowEnd }),
      ...extra,
    });
  doc.panels[0].elements.push(
    line("arrow", { p1: { x: 20, y: 200 }, p2: { x: 90, y: 200 } }, { arrowEnd: "filled" }),
    line(
      "curve",
      { p1: { x: 110, y: 230 }, p2: { x: 190, y: 230 }, bend: { x: 150, y: 200 } },
      { shape: "curve", arrowStart: "circle", arrowEnd: "open", cap: "round" },
    ),
    shape("wave", { id: "wave", x: 20, y: 250, w: 80, h: 12, fill: null, stroke: "#1c9a2e", strokeWidth: 3 }),
  );
  const pdf = await renderFlyerPdf({
    doc,
    title: "Formen",
    author: "Musterstudio",
    options: {},
    text: {},
    images: {},
    loadFont,
  });
  const raw = Buffer.from(pdf).toString("latin1");
  assert.doesNotMatch(raw, /\/Subtype\s*\/Image/, "no raster images");
  if (!hasPoppler) return;
  const directory = mkdtempSync(path.join(tmpdir(), "ws-flyer-shapes-"));
  try {
    writeFileSync(path.join(directory, "f.pdf"), pdf);
    execFileSync("pdftoppm", [
      "-r",
      "254",
      "-png",
      "-singlefile",
      path.join(directory, "f.pdf"),
      path.join(directory, "p"),
    ]);
    const { data, info } = await sharp(readFileSync(path.join(directory, "p.png")))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => {
      const offset = (Math.round(y * 10) * info.width + Math.round(x * 10)) * info.channels;
      return [data[offset], data[offset + 1], data[offset + 2]];
    };
    const is = (rgb: number[], hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return [16, 8, 0].every((shift, index) => Math.abs(((n >> shift) & 255) - rgb[index]) < 40);
    };
    kinds.forEach((kind, index) => {
      const x = 10 + (index % 5) * 38;
      const y = 10 + Math.floor(index / 5) * 34;
      // The middle of every area is filled (the banner and chevron are notched at the sides, not in the middle).
      const inside =
        kind === "bubble"
          ? at(x + 16, y + 11)
          : kind === "semicircle"
            ? at(x + 16, y + 22)
            : kind === "heart"
              ? at(x + 16, y + 16)
              : at(x + 16, y + 14);
      assert(is(inside, "#1c3fd0"), `${kind} filled: ${inside}`);
    });
    assert(is(at(88.5, 200), "#1c9a2e"), "arrowhead filled near its tip");
    assert(is(at(150, 200), "#1c9a2e"), "the curve passes through its bend");
    assert(is(at(20, 200), "#1c9a2e") && is(at(60, 200), "#1c9a2e"), "arrow line drawn");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
