import test from "node:test";
import assert from "node:assert/strict";
import {
  FONT_STEPS,
  anchoredScroll,
  contextActions,
  distance,
  isDoubleTap,
  isTap,
  keyboardLift,
  midpoint,
  nextAlignment,
  paperPoint,
  pinchZoom,
  revealDelta,
  snapsToFit,
  stepFontSize,
} from "../src/lib/flyers/touch";

const close = (actual: number, expected: number, message?: string) =>
  assert(Math.abs(actual - expected) < 1e-6, `${message ?? ""} ${actual} ≠ ${expected}`);

test("pinch zoom scales with the finger distance and stays within the limits", () => {
  const limits = { min: 1, max: 12 };
  close(pinchZoom(2, 100, 200, limits), 4);
  close(pinchZoom(2, 100, 50, limits), 1);
  close(pinchZoom(2, 100, 20, limits), 1, "lower limit");
  close(pinchZoom(8, 100, 400, limits), 12, "upper limit");
  close(pinchZoom(3, 0, 50, limits), 3, "no distance at the start keeps the zoom");
  close(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(midpoint({ x: 10, y: 20 }, { x: 30, y: 60 }), { x: 20, y: 40 });
});

test("pinching keeps the paper point between the fingers under them, also while they move", () => {
  // Paper at screen 100/50, 2 px per mm; the fingers meet at 300/250, i.e. 100/100 mm on the paper.
  const anchor = paperPoint({ x: 300, y: 250 }, { x: 100, y: 50 }, 2);
  assert.deepEqual(anchor, { x: 100, y: 100 });
  // After zooming to 4 px/mm the paper's corner lands at 80/40 (layout) with scroll 0/0: scroll so the point stays.
  const scroll = anchoredScroll({ left: 0, top: 0 }, { x: 80, y: 40 }, 4, anchor, { x: 300, y: 250 });
  assert.deepEqual(scroll, { left: 180, top: 190 });
  // With that scroll the paper corner moves by the scroll offset and the anchor is back under the fingers.
  const origin = { x: 80 - scroll.left, y: 40 - scroll.top };
  assert.deepEqual({ x: origin.x + anchor.x * 4, y: origin.y + anchor.y * 4 }, { x: 300, y: 250 });
  // Both fingers move 30 px right without spreading: the view pans along.
  const pan = anchoredScroll(scroll, origin, 4, anchor, { x: 330, y: 250 });
  assert.deepEqual(pan, { left: 150, top: 190 });
  assert(snapsToFit(2.05, 2) && !snapsToFit(2.2, 2), 'close to "fit" snaps back to fitting');
});

test("taps and double taps", () => {
  assert(isTap({ x: 10, y: 10 }, { x: 15, y: 14 }));
  assert(!isTap({ x: 10, y: 10 }, { x: 30, y: 10 }));
  const first = { x: 100, y: 100, time: 1000, target: "image-1" };
  assert(isDoubleTap(first, { x: 110, y: 104, time: 1250, target: "image-1" }));
  assert(!isDoubleTap(first, { x: 110, y: 104, time: 1500, target: "image-1" }), "too slow");
  assert(!isDoubleTap(first, { x: 160, y: 100, time: 1200, target: "image-1" }), "too far");
  assert(!isDoubleTap(first, { x: 100, y: 100, time: 1200, target: "text-1" }), "another element");
  assert(!isDoubleTap(null, first));
});

test("revealing an element above a sheet or the keyboard", () => {
  const view = { top: 60, bottom: 400 };
  assert.equal(revealDelta({ top: 100, bottom: 200 }, view), 0, "already visible");
  assert.equal(
    revealDelta({ top: 380, bottom: 420 }, view),
    32,
    "scroll up so the bottom clears the sheet with a margin",
  );
  assert.equal(revealDelta({ top: 40, bottom: 80 }, view), -32, "scroll down when it is under the toolbar");
  assert.equal(revealDelta({ top: 300, bottom: 900 }, view), 228, "taller than the view: align the top");
});

test("the bar lifts onto the keyboard, not for sliding browser bars or a zoomed page", () => {
  assert.equal(keyboardLift(844, { height: 500, offsetTop: 0, scale: 1 }), 344);
  assert.equal(keyboardLift(844, { height: 450, offsetTop: 60, scale: 1 }), 334, "iOS scrolls the visual viewport");
  assert.equal(keyboardLift(844, { height: 800, offsetTop: 0, scale: 1 }), 0, "browser bar");
  assert.equal(keyboardLift(844, { height: 300, offsetTop: 0, scale: 2 }), 0, "page zoomed in");
  assert.equal(keyboardLift(844, null), 0);
});

test("font size steps and the alignment cycle", () => {
  assert.equal(stepFontSize(11, 1), 12);
  assert.equal(stepFontSize(11, -1), 10);
  assert.equal(stepFontSize(13, 1), 14, "sizes in between go to the next step");
  assert.equal(stepFontSize(13, -1), 12);
  assert.equal(stepFontSize(400, 1), 400);
  assert.equal(stepFontSize(6, -1), 4);
  assert.deepEqual(
    [...FONT_STEPS].sort((a, b) => a - b),
    [...FONT_STEPS],
    "ascending",
  );
  assert.equal(nextAlignment("left"), "center");
  assert.equal(nextAlignment("center"), "right");
  assert.equal(nextAlignment("right"), "justify");
  assert.equal(nextAlignment("justify"), "left");
  assert.equal(nextAlignment(undefined), "left", "mixed alignments start over");
});

test("context bar: type actions first, then position and arranging; locked and typing are special", () => {
  const common = ["position", "select", "duplicate", "lock", "delete", "more"];
  assert.deepEqual(contextActions([{ type: "text" }]), ["edit", "font", "color", "align", "bold", ...common]);
  assert.deepEqual(contextActions([{ type: "image" }]), ["replace", "crop", "radius", ...common]);
  assert.deepEqual(contextActions([{ type: "shape", shape: "rect" }]), ["fill", "stroke", "radius", ...common]);
  assert.deepEqual(contextActions([{ type: "shape", shape: "line" }]), ["stroke", "ends", ...common]);
  assert.deepEqual(contextActions([{ type: "icon" }]), ["icon", "color", "stroke", ...common]);
  assert.deepEqual(contextActions([{ type: "qr" }]), ["qr", "color", ...common]);
  assert.deepEqual(contextActions([{ type: "logo" }]), ["logo", ...common]);
  assert.deepEqual(
    contextActions([{ type: "text" }, { type: "text" }]),
    ["font", "color", "align", "bold", ...common],
    "several texts: no editing",
  );
  assert.deepEqual(
    contextActions([
      { type: "shape", shape: "rect" },
      { type: "shape", shape: "ellipse" },
    ]),
    ["fill", "stroke", ...common],
  );
  assert.deepEqual(contextActions([{ type: "text" }, { type: "image" }]), common, "mixed selection");
  assert.deepEqual(contextActions([{ type: "image", locked: true }]), ["lock", "more"]);
  assert.deepEqual(
    contextActions([{ type: "image", locked: true }, { type: "text" }]),
    common,
    "partly locked: the arranging actions",
  );
  assert.deepEqual(contextActions([{ type: "text" }], true), [
    "bold",
    "italic",
    "underline",
    "font",
    "color",
    "align",
    "list",
  ]);
  assert.deepEqual(contextActions([]), []);
});
