import test from "node:test";
import assert from "node:assert/strict";
import { alignElements, bounds, centerOnPage, distributeElements, type Rect } from "../src/lib/flyers/geometry";
import {
  edgeGuides,
  moveGuides,
  prepareSnapping,
  snapEdges,
  snapMove,
  snapThreshold,
  type SnapScene,
} from "../src/lib/flyers/snapping";
import type { FlyerElement } from "../src/lib/flyers/schema";

const page = { w: 100, h: 200 };
const scene = (others: Rect[], extra: Partial<SnapScene> = {}): SnapScene => ({ page, margin: 5, others, ...extra });
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const shape = (id: string, x: number, y: number, w: number, h: number, locked?: boolean): FlyerElement => ({
  id,
  type: "shape",
  shape: "rect",
  x,
  y,
  w,
  h,
  rotation: 0,
  opacity: 1,
  fill: "#000000",
  stroke: null,
  strokeWidth: 1,
  radius: 0,
  dash: "solid",
  ...(locked ? { locked } : {}),
});
const near = (actual: number, expected: number, message?: string) =>
  assert(Math.abs(actual - expected) < 1e-6, `${message ?? ""} ${actual} ≠ ${expected}`);

test("the snap distance is a fixed number of screen pixels at every zoom, a little more for fingers", () => {
  near(snapThreshold(2, false), 3);
  near(snapThreshold(8, false), 0.75);
  near(snapThreshold(2, true), 5);
});

test("page edges, centre, safe margin and folds are snap lines; folds are marked as such", () => {
  const index = prepareSnapping(scene([], { folds: { left: true } }));
  assert.deepEqual(
    index.x.map(line => [line.value, line.kind]),
    [
      [0, "fold"],
      [50, "center"],
      [100, "page"],
      [5, "margin"],
      [95, "margin"],
    ],
  );
  assert.deepEqual(
    index.y.map(line => line.value),
    [0, 100, 200, 5, 195],
  );
});

test("edge to edge: the moved box snaps and the guide runs from it to the element it lines up with", () => {
  const other = rect(10, 20, 30, 10);
  const index = prepareSnapping(scene([other]));
  // Left edge 1 mm right of the other's right edge (40), well below it; threshold 2 mm.
  const result = snapMove(index, rect(41, 80, 24, 10), 2);
  near(result.dx, -1, "snaps left onto x = 40");
  near(result.dy, 0);
  const guide = result.guides.find(entry => entry.axis === "x");
  assert.deepEqual(
    guide,
    { axis: "x", at: 40, from: 20, to: 90, kind: "element" },
    "from the top of the element to the bottom of the box",
  );
  assert.equal(result.guides.length, 1);
});

test("centre to centre and several elements on one line share a single guide", () => {
  const a = rect(10, 10, 20, 10);
  const b = rect(14, 150, 12, 20); // both centred on x = 20
  const index = prepareSnapping(scene([a, b]));
  const result = snapMove(index, rect(10.6, 70, 20, 10), 1.5);
  near(result.dx, -0.6);
  const x = result.guides.filter(entry => entry.axis === "x");
  // Left edges line up with a (10), centres with a and b (20), right edges with a (30): three lines.
  assert.deepEqual(
    x.map(entry => entry.at),
    [10, 20, 30],
  );
  assert.deepEqual(
    x.find(entry => entry.at === 20),
    { axis: "x", at: 20, from: 10, to: 170, kind: "element" },
    "spans a, the box and b",
  );
});

test("the page centre is drawn across the whole page; x and y guides appear together", () => {
  const index = prepareSnapping(scene([rect(70, 50, 10, 10)]));
  const result = snapMove(index, rect(39.2, 51, 20, 8), 1.5);
  near(result.dx, 0.8, "centre onto 50");
  near(result.dy, 0, "already centred on the element at y = 55");
  assert.deepEqual(
    result.guides.find(entry => entry.axis === "x"),
    { axis: "x", at: 50, from: 0, to: 200, kind: "center" },
  );
  assert.deepEqual(
    result.guides.find(entry => entry.axis === "y"),
    { axis: "y", at: 55, from: 40, to: 80, kind: "element" },
  );
});

test("nothing snaps beyond the threshold, and the nearest line wins", () => {
  const index = prepareSnapping(scene([rect(10, 20, 30, 10)]));
  const far = snapMove(index, rect(44, 80, 20, 10), 2);
  near(far.dx, 0);
  assert.equal(far.guides.filter(entry => entry.axis === "x").length, 0);
  // Right edge 64 is 0.5 from nothing; left edge 41 is 1 from 40; centre 52.5 is 2.5 from 50: the left edge wins.
  near(snapMove(index, rect(41, 80, 23, 10), 2).dx, -1);
  near(snapMove(index, rect(41, 80, 20, 10), 2, { x: false }).dx, 0, "axis switched off");
});

test("equal gaps: the gap to the neighbour snaps to the gap between the other elements in the row", () => {
  const a = rect(5, 50, 20, 20);
  const b = rect(35, 50, 20, 20); // gap 10
  const index = prepareSnapping(scene([a, b]));
  const result = snapMove(index, rect(66.4, 52, 20, 16), 1.5);
  near(result.dx, -1.4, "gap 10 after b");
  assert.deepEqual(
    result.gaps.map(gap => [gap.from, gap.to, gap.size]),
    [
      [55, 65, 10],
      [25, 35, 10],
    ],
  );
  assert(result.gaps.every(gap => gap.axis === "x"));
  near(result.gaps[0].at, 60, "measure in the middle of the shared height");
  near(result.gaps[1].at, 60);
  // In front of the row: the gap before a.
  const before = snapMove(index, rect(-18.2, 55, 12, 10), 1.5);
  near(before.dx, 1.2, "right edge at 5 − 10");
  assert.equal(before.gaps.length, 2);
});

test("equal gaps: centred between two neighbours, and vertically in a column", () => {
  const index = prepareSnapping(scene([rect(0, 0, 20, 10), rect(80, 0, 20, 10)]));
  const result = snapMove(index, rect(39, 2, 20, 6), 1.5);
  near(result.dx, 1, "centred between the neighbours");
  assert.deepEqual(
    result.gaps.map(gap => [gap.from, gap.to, gap.size]),
    [
      [20, 40, 20],
      [60, 80, 20],
    ],
  );
  const column = prepareSnapping(scene([rect(10, 10, 30, 10), rect(10, 30, 30, 10)]));
  const below = snapMove(column, rect(12, 50.8, 26, 10), 1.5);
  near(below.dy, -0.8);
  assert.deepEqual(
    below.gaps.map(gap => [gap.axis, gap.from, gap.to]),
    [
      ["y", 40, 50],
      ["y", 20, 30],
    ],
  );
});

test("equal gaps only count in the same row, and touching elements are no gap", () => {
  const index = prepareSnapping(scene([rect(5, 10, 20, 20), rect(35, 10, 20, 20), rect(60, 120, 10, 10)]));
  const other = snapMove(index, rect(80.7, 120, 10, 10), 1.5);
  near(other.dx, 0, "the row of a and b is far above");
  assert.equal(other.gaps.length, 0);
  assert.deepEqual(moveGuides(index, rect(55, 10, 10, 20)).gaps, [], "touching b is not a gap");
  // A box on the top edge of a background below a text: the text–background gap is not a second, equal gap.
  const column = prepareSnapping(scene([rect(10, 20, 80, 10), rect(0, 100, 100, 100)]));
  assert.deepEqual(moveGuides(column, rect(40, 100, 20, 10)).gaps, []);
});

test("resizing snaps the moving edge only and shows its guide", () => {
  const index = prepareSnapping(scene([rect(60, 20, 30, 10)]));
  const found = snapEdges(index, { x: 59.2 }, 1.5);
  near(found.dx!, 0.8);
  assert.equal(found.dy, null);
  assert.deepEqual(edgeGuides(index, rect(10, 100, 50, 20), { x: 60 }), [
    { axis: "x", at: 60, from: 20, to: 120, kind: "element" },
  ]);
  assert.deepEqual(snapEdges(index, { x: 70.5, y: 199 }, 0.4), { dx: null, dy: null });
});

test("snapping stays fast with many elements", () => {
  const others = Array.from({ length: 60 }, (_, index) =>
    rect((index % 6) * 16 + 2, Math.floor(index / 6) * 19 + 3, 12, 14),
  );
  const started = performance.now();
  const index = prepareSnapping(scene(others));
  for (let step = 0; step < 600; step += 1) snapMove(index, rect(step % 90, (step * 7) % 180, 12, 14), 1.5);
  const elapsed = performance.now() - started;
  assert(elapsed < 400, `600 frames with 60 elements took ${elapsed.toFixed(1)} ms`);
});

test("aligning to the page moves the selection as one block; locked elements stay", () => {
  const panel = { w: 100, h: 200 };
  assert.deepEqual(alignElements([shape("a", 10, 10, 20, 10)], "right", panel), { a: { x: 80, y: 10 } });
  assert.deepEqual(alignElements([shape("a", 10, 10, 20, 10)], "middle", panel), { a: { x: 10, y: 95 } });
  const pair = [shape("a", 10, 10, 20, 10), shape("b", 40, 30, 10, 10)];
  assert.deepEqual(
    alignElements(pair, "left", panel, "page"),
    { a: { x: 0, y: 10 }, b: { x: 30, y: 30 } },
    "block keeps its layout",
  );
  assert.deepEqual(
    alignElements(pair, "left", panel, "selection"),
    { b: { x: 10, y: 30 } },
    "to each other: a is already left",
  );
  assert.deepEqual(alignElements([shape("a", 10, 10, 20, 10, true)], "left", panel), {}, "locked: nothing moves");
  // A locked element is the anchor when aligning to each other: the others line up with it.
  assert.deepEqual(
    alignElements([shape("bg", 20, 0, 60, 50, true), shape("t", 0, 10, 10, 10)], "center", panel, "selection"),
    { t: { x: 45, y: 10 } },
  );
  assert.deepEqual(
    alignElements(
      [shape("logo", 20, 0, 30, 10, true), shape("t", 5, 20, 40, 10), shape("u", 30, 40, 10, 10)],
      "left",
      panel,
      "selection",
    ),
    { t: { x: 20, y: 20 }, u: { x: 20, y: 40 } },
  );
  assert.deepEqual(alignElements([shape("a", 0, 10, 20, 10)], "left", panel), {}, "no change, no update");
});

test("centring on the page centres the movable elements in both directions at once", () => {
  const panel = { w: 100, h: 200 };
  assert.deepEqual(centerOnPage([shape("a", 3, 7, 20, 10)], panel), { a: { x: 40, y: 95 } });
  assert.deepEqual(
    centerOnPage([shape("a", 0, 0, 10, 10), shape("b", 30, 40, 10, 10), shape("c", 0, 0, 5, 5, true)], panel),
    { a: { x: 30, y: 75 }, b: { x: 60, y: 115 } },
  );
  const rotated = { ...shape("r", 0, 0, 40, 10), rotation: 90 };
  const moved = centerOnPage([rotated], panel).r;
  const box = bounds({ ...rotated, ...moved });
  near(box.x + box.w / 2, 50);
  near(box.y + box.h / 2, 100);
});

test("distributing keeps locked elements in place", () => {
  const row = [shape("a", 0, 0, 10, 10), shape("b", 12, 0, 10, 10), shape("c", 60, 0, 10, 10)];
  assert.deepEqual(distributeElements(row, "horizontal"), { b: { x: 30, y: 0 } });
  assert.deepEqual(
    distributeElements([{ ...row[0], locked: true }, row[1], { ...row[2], locked: true }], "horizontal"),
    { b: { x: 30, y: 0 } },
    "locked ends are anchors",
  );
  const middleLocked = [row[0], { ...row[1], locked: true }, row[2], shape("d", 90, 0, 10, 10)];
  assert.deepEqual(
    distributeElements(middleLocked, "horizontal"),
    { c: { x: 45, y: 0 } },
    "a locked middle element: only the movable ones are spread",
  );
});
