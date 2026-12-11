import test from "node:test";
import assert from "node:assert/strict";
import { drawSlide } from "../src/lib/social/render";
import { elementSchema, type SocialElement } from "../src/lib/social/model";
const src = "/api/admin/social/assets/e8d596da-9d7a-46fb-8ada-c320816142d4";
function fixture(animation: SocialElement["animation"], landscape = false) {
  const draws: number[][] = [],
    clips: number[][] = [];
  const context = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    roundRect(x: number, y: number, w: number, h: number) {
      clips.push([x, y, w, h]);
    },
    clip() {},
    fillRect() {},
    drawImage(_image: unknown, ...coordinates: number[]) {
      draws.push(coordinates.map(value => (value === 0 ? 0 : value)));
    },
  } as unknown as CanvasRenderingContext2D;
  const element: SocialElement = {
    id: "screen",
    type: "image",
    name: "Own screen",
    x: 0,
    y: 0,
    width: 390,
    height: 844,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    src,
    fit: "cover",
    animation,
    animationDelayMs: 500,
    animationDurationMs: 4000,
  };
  const slide = {
    id: "slide",
    name: "Own screen",
    durationMs: 5000,
    background: "#ffffff",
    transition: "none" as const,
    transitionMs: 0,
    elements: [element],
  };
  const image = { naturalWidth: landscape ? 900 : 390, naturalHeight: landscape ? 844 : 1800 } as HTMLImageElement;
  const resources = {
    images: new Map([[src, image]]),
    brand: {
      name: "Fixture",
      website: "https://example.invalid",
      accent: "#c46e40",
      ink: "#153d32",
      paper: "#faf6ed",
      headlineFont: "outfit" as const,
      bodyFont: "dm-sans" as const,
    },
  };
  return {
    draws,
    clips,
    element,
    render: (time: number, animated = true) => drawSlide(context, slide, 390, 844, resources, { time, animated }),
  };
}
test("long-screen scrolling stays inside one fixed frame, respects the delay and holds the final position", () => {
  const f = fixture("pan-down");
  for (const t of [0, 500, 2500, 4500, 9000]) f.render(t);
  assert.deepEqual(
    f.draws.map(d => d[1]),
    [0, 0, -478, -956, -956],
  );
  assert(f.clips.every(c => c[0] === 0 && c[1] === 0 && c[2] === 390 && c[3] === 844));
});
test("all directions travel to the corresponding image edge, while a still export uses the first frame", () => {
  for (const [animation, horizontal, start, end] of [
    ["pan-up", false, -956, 0],
    ["pan-down", false, 0, -956],
    ["pan-left", true, -510, 0],
    ["pan-right", true, 0, -510],
  ] as const) {
    const f = fixture(animation, horizontal);
    f.render(500);
    f.render(4500);
    f.render(4500, false);
    const axis = horizontal ? 0 : 1;
    assert.deepEqual(
      f.draws.map(d => d[axis]),
      [start, end, start],
    );
  }
});
test("normal image crops and contain remain unchanged by the new camera movements", () => {
  const f = fixture("none");
  f.element.cropY = 0.75;
  f.render(9000);
  assert.equal(f.draws[0][1], -717);
  const contain = fixture("pan-down");
  contain.element.fit = "contain";
  contain.render(0);
  contain.render(4500);
  assert.deepEqual(contain.draws[0], contain.draws[1]);
});
test("imported camera movement cannot be attached to text or shape layers", () => {
  const f = fixture("pan-down");
  assert(elementSchema.safeParse(f.element).success);
  assert(!elementSchema.safeParse({ ...f.element, type: "text", text: "Own text" }).success);
  assert(!elementSchema.safeParse({ ...f.element, type: "shape", shape: "rectangle" }).success);
});
