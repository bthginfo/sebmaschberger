import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import {
  GRAPHIC_CATEGORIES,
  MAX_MOTIFS,
  SLOT_ROLES,
  artBounds,
  canFillPage,
  clipSegment,
  drawBox,
  fillFrame,
  graphicKeepsAspect,
  graphicLabel,
  graphicName,
  graphicPalettes,
  graphicParts,
  insertFrame,
  loadGraphicCatalog,
  loadedGraphicCatalog,
  paletteFor,
  pageArea,
  pathPoints,
  searchGraphics,
  slotColors,
  tileAxis,
  tileStep,
  type GraphicDef,
} from "../src/lib/flyers/graphics";
import { GRAPHICS } from "../src/lib/flyers/graphics-catalog";
import { brandPalette, mix } from "../src/lib/flyers/brand";
import { panelsFor } from "../src/lib/flyers/formats";
import { renderFlyerPdf } from "../src/lib/flyers/pdf-render";
import { blankDocument, documentSchema, type FlyerDocument, type GraphicElement } from "../src/lib/flyers/schema";
import { contextActions } from "../src/lib/flyers/touch";
import { ptToMm } from "../src/lib/flyers/units";

// The graphics library of the Flyer Studio: 57 vector graphics drawn by the starter itself, in colour sets made from the
// website's brand colours, drawn the same way in the editor (SVG) and in the PDF (vector paths, no images).

const BRAND = brandPalette({ primary: "#1d3a5f", accent: "#f2b84b", background: "#faf7f0" });
const PALETTES = graphicPalettes(BRAND);
const near = (a: number, b: number, tolerance = 0.01, message = "") =>
  assert(Math.abs(a - b) <= tolerance, `${message} ${a} ≠ ${b}`);
const byId = (id: string) => GRAPHICS.find(def => def.id === id)!;
const element = (def: GraphicDef, extra: Partial<GraphicElement> = {}): GraphicElement => ({
  id: `g-${def.id}`,
  type: "graphic",
  graphic: def.id,
  x: 10,
  y: 10,
  w: def.size[0],
  h: def.size[1],
  rotation: 0,
  opacity: 1,
  colors: def.slots.map(role => PALETTES[0].colors[role]),
  ...(def.stroke !== undefined ? { strokeWidth: def.stroke } : {}),
  ...extra,
});

test("the catalog: 40 to 60 graphics in six categories, each with a label, keywords and one to three colour slots", () => {
  assert(GRAPHICS.length >= 40 && GRAPHICS.length <= 60, `${GRAPHICS.length} graphics`);
  assert.equal(new Set(GRAPHICS.map(def => def.id)).size, GRAPHICS.length, "ids are unique");
  assert.equal(new Set(GRAPHICS.map(def => def.label)).size, GRAPHICS.length, "labels are unique");
  assert.equal(new Set(GRAPHICS.map(def => def.labelEn)).size, GRAPHICS.length, "English labels are unique");
  for (const category of GRAPHIC_CATEGORIES)
    assert(GRAPHICS.filter(def => def.category === category.id).length >= 6, category.label);
  for (const def of GRAPHICS) {
    assert.match(def.id, /^[a-z0-9-]{1,60}$/, "the schema accepts the id");
    assert(def.label.trim() && def.keywords.trim() && def.labelEn.trim() && def.keywordsEn.trim(), def.id);
    assert(
      def.slots.length >= 1 &&
        def.slots.length <= 3 &&
        def.slots.every(role => (SLOT_ROLES as readonly string[]).includes(role)),
      def.id,
    );
    assert(def.size[0] > 0 && def.size[1] > 0, def.id);
    if (def.view && def.fit === "fixed")
      near(def.view[0] / def.view[1], def.size[0] / def.size[1], 0.02, `${def.id} draws in its own proportions`);
    // A stroke width setting exactly where something is stroked.
    const layers = graphicParts(element(def), def).parts;
    assert.equal(
      def.stroke !== undefined,
      layers.some(part => part.stroke),
      `${def.id}: stroke setting`,
    );
    assert(
      layers.every(part => (part.fill === null) !== (part.stroke === null)),
      `${def.id}: every part is filled or stroked, never both`,
    );
  }
});

test("colour sets come from the website's brand colours; dark pages get light graphics; missing slot colours are neutral", () => {
  const ids = PALETTES.map(palette => palette.id);
  assert.deepEqual(ids, ["marke", "zart", "akzent", "neutral", "hell"]);
  const marke = PALETTES[0];
  assert.equal(marke.colors.main, BRAND.primary, "the main colour is the brand colour");
  assert.equal(marke.colors.second, mix(BRAND.primary, BRAND.paper, 0.8), "a light tint of it");
  assert.equal(marke.colors.accent, BRAND.highlight, "the accent of the website");
  assert.equal(
    PALETTES.find(palette => palette.id === "hell")!.paper,
    BRAND.primary,
    "light graphics are previewed on the brand colour",
  );
  // Another website, other colours: nothing is fixed to one brand.
  const other = graphicPalettes(brandPalette({ primary: "#7a1f3d", accent: "#2e8b57", background: "#ffffff" }));
  assert.equal(other[0].colors.main, "#7a1f3d");
  assert.notDeepEqual(other[0].colors, marke.colors);
  for (const palette of [...PALETTES, ...other])
    for (const role of SLOT_ROLES) assert.match(palette.colors[role], /^#[0-9a-f]{6}$/, `${palette.id}.${role}`);
  assert.equal(paletteFor("#ffffff", PALETTES).id, "marke");
  assert.equal(paletteFor("#0b2c47", PALETTES).id, "hell");
  assert.equal(paletteFor("#faf7f0", PALETTES).id, "marke");
  const def = byId("bubbles");
  assert.deepEqual(
    slotColors(def, ["#a8312b"]),
    ["#a8312b", "#d9dbe0", "#8b8e96"],
    "own colour first, the rest neutral greys",
  );
  assert.deepEqual(
    slotColors(def, ["#a8312b", "#000000", "#ffffff", "#123456"]),
    ["#a8312b", "#000000", "#ffffff"],
    "extra colours are ignored",
  );
  const hell = PALETTES.find(palette => palette.id === "hell")!;
  assert.deepEqual(slotColors(def, undefined, hell), [hell.colors.main, hell.colors.second, hell.colors.accent]);
  // Parts take the colour of their slot.
  const parts = graphicParts(element(def, { colors: ["#111111", "#222222", "#333333"] }), def).parts;
  assert.deepEqual([...new Set(parts.map(part => part.fill ?? part.stroke))].sort(), ["#111111", "#222222", "#333333"]);
});

test("every graphic draws with M, L, C and Z inside its frame, at any size and mirrored", () => {
  for (const def of GRAPHICS) {
    for (const [w, h] of [def.size, [def.size[0] * 2.3, def.size[1] * 0.8], [9, 6], [297, 210]] as [number, number][]) {
      for (const flip of [{}, { flipX: true }, { flipY: true }, { flipX: true, flipY: true }]) {
        const art = graphicParts(element(def, { w, h, ...flip }), def);
        const where = `${def.id} ${w}×${h} ${JSON.stringify(flip)}`;
        assert(art.parts.length > 0, `${where} draws something`);
        for (const part of art.parts) {
          assert.match(part.d, /^M[-\d. MLCZe]*$/, `${where}: only M, L, C, Z (pdf-lib draws Q differently)`);
          assert(
            pathPoints(part.d).every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
            where,
          );
        }
        const box = artBounds(art)!;
        if (art.clip) {
          assert(box.x < w && box.y < h && box.x + box.w > 0 && box.y + box.h > 0, `${where} covers its frame`);
          continue;
        }
        const tolerance = Math.max(0.02, ...art.parts.map(part => part.width / 2 + 0.02));
        assert(
          box.x >= -tolerance &&
            box.y >= -tolerance &&
            box.x + box.w <= w + tolerance &&
            box.y + box.h <= h + tolerance,
          `${where} stays in its frame: ${JSON.stringify(box)}`,
        );
      }
    }
  }
});

test("graphics with fixed proportions stay centred and undistorted; free ones stretch; mirroring mirrors", () => {
  const rings = byId("rings");
  const square = artBounds(graphicParts(element(rings, { w: 40, h: 40 }), rings))!;
  const wide = artBounds(graphicParts(element(rings, { w: 100, h: 40 }), rings))!;
  near(wide.w, square.w, 0.05, "same size in a wider frame");
  near(wide.x + wide.w / 2, 50, 0.05, "centred");
  assert.deepEqual(drawBox(rings, 100, 40), { x: 30, y: 0, w: 40, h: 40 });
  assert.equal(graphicKeepsAspect("rings"), true, "unknown until the catalog is loaded: kept");
  const blob = byId("blob-soft");
  const stretched = artBounds(graphicParts(element(blob, { w: 140, h: 40 }), blob))!;
  assert(stretched.w > 120 && stretched.h < 40.5, "a free graphic fills its frame");
  const arrow = byId("arrow-hand");
  const plain = artBounds(graphicParts(element(arrow, { w: 36, h: 24 }), arrow))!;
  const mirrored = artBounds(graphicParts(element(arrow, { w: 36, h: 24, flipX: true }), arrow))!;
  near(mirrored.x, 36 - plain.x - plain.w, 0.01, "flipX mirrors the drawing");
  near(mirrored.y, plain.y, 0.01);
  const flipped = artBounds(graphicParts(element(arrow, { w: 36, h: 24, flipY: true }), arrow))!;
  near(flipped.y, 24 - plain.y - plain.h, 0.01, "flipY mirrors the drawing");
});

test("strokes keep their width in points however large a graphic is drawn", () => {
  for (const id of ["frame-thin", "underline", "rings", "pattern-grid", "wave-lines"]) {
    const def = byId(id);
    const widths = [0.5, 1, 4].map(scale =>
      graphicParts(element(def, { w: def.size[0] * scale, h: def.size[1] * scale, strokeWidth: 2 }), def)
        .parts.filter(part => part.stroke)
        .map(part => part.width),
    );
    for (const list of widths) assert.deepEqual(list, widths[0], `${id}: same widths at every size`);
    assert(
      widths[0].some(width => Math.abs(width - ptToMm(2)) < 1e-9),
      `${id}: 2 pt`,
    );
  }
  // A frame's stroke lies inside its frame at any width.
  const frame = byId("frame-thin");
  const box = artBounds(graphicParts(element(frame, { w: 50, h: 30, strokeWidth: 8 }), frame))!;
  near(box.x, 0, 0.01);
  near(box.x + box.w, 50, 0.01);
});

test("tiling: whole motifs centred inside, lines past both ends, at most MAX_MOTIFS", () => {
  const inside = tileAxis(20, 5, "inside", 1);
  assert.deepEqual(inside, [2.5, 7.5, 12.5, 17.5]);
  near(inside[0] - 0.5, 20 - inside.at(-1)! - 0.5, 1e-9, "equal margins");
  assert.deepEqual(tileAxis(0.5, 5, "inside", 1), [], "no room for a motif");
  assert.deepEqual(tileAxis(3, 5, "inside", 1), [1.5], "one motif in the middle");
  const cover = tileAxis(20, 6, "cover");
  assert(cover[0] < 0 && cover.at(-1)! > 20 && cover.length === 5, "cover runs past both ends");
  near(cover[0] + cover.at(-1)!, 20, 1e-9, "centred");
  assert.deepEqual(tileStep(60, 40, [5, 5], 1), [5, 5]);
  assert.deepEqual(tileStep(60, 40, [5, 5], 2), [10, 10], "scale enlarges the tiles");
  const [sx, sy] = tileStep(1000, 1000, [3, 3], 0.25);
  assert((Math.floor(1000 / sx) + 2) * (Math.floor(1000 / sy) + 2) <= MAX_MOTIFS, "large frames get larger tiles");
  near(sx / sy, 1, 1e-9, "tiles keep their proportions");
  // A huge dot pattern stays within the budget: one subpath per dot.
  for (const id of ["pattern-dots", "halftone-fade", "pattern-rings"]) {
    const def = byId(id);
    const art = graphicParts(element(def, { w: 1000, h: 1000, scale: 0.5 }), def);
    assert((art.parts[0].d.match(/M/g) ?? []).length <= MAX_MOTIFS, id);
  }
  // The pattern size setting changes the number of motifs.
  const dots = byId("pattern-dots");
  const count = (scale: number) =>
    (graphicParts(element(dots, { w: 60, h: 42, scale }), dots).parts[0].d.match(/M/g) ?? []).length;
  assert(count(0.5) > count(1) && count(1) > count(2));
});

test("lines are cut to the frame", () => {
  assert.deepEqual(clipSegment(-5, 5, 15, 5, 10, 10), [0, 5, 10, 5]);
  assert.deepEqual(clipSegment(-5, -5, 15, 15, 10, 10), [0, 0, 10, 10]);
  assert.equal(clipSegment(-5, 20, 15, 20, 10, 10), null);
  assert.equal(clipSegment(11, 0, 11, 10, 10, 10), null);
  const diagonal = byId("pattern-diagonal");
  for (const [x, y] of pathPoints(graphicParts(element(diagonal, { w: 37, h: 23 }), diagonal).parts[0].d))
    assert(x >= -1e-6 && x <= 37 + 1e-6 && y >= -1e-6 && y <= 23 + 1e-6);
});

test('"Seite füllen" covers the page with bleed on trimmed edges only; edge graphics run along their edge', () => {
  const a4 = panelsFor("a4-1")[0];
  assert.deepEqual(pageArea(a4), { x: -3, y: -3, w: 216, h: 303 });
  const pattern = byId("pattern-dots");
  assert.deepEqual(fillFrame(pattern, a4, { x: 20, y: 20, w: 60, h: 40 }), {
    x: -3,
    y: -3,
    w: 216,
    h: 303,
    rotation: 0,
  });
  // The inside panels of a roll fold have folds on one or both sides: no bleed there.
  const inner = panelsFor("wickelfalz").find(spec => spec.edges.left === "fold" && spec.edges.right === "fold")!;
  const area = fillFrame(pattern, inner, { x: 0, y: 0, w: 10, h: 10 });
  assert.equal(area.x, 0);
  assert.equal(area.w, inner.width);
  assert.equal(area.y, -3);
  const top = byId("wave-top");
  assert.deepEqual(
    fillFrame(top, a4, { x: 30, y: 80, w: 100, h: 40 }),
    { x: -3, y: -3, w: 216, h: 40, rotation: 0 },
    "a top wave keeps its height",
  );
  const bottom = byId("wave-bottom");
  assert.deepEqual(fillFrame(bottom, a4, { x: 30, y: 80, w: 100, h: 40 }), {
    x: -3,
    y: 260,
    w: 216,
    h: 40,
    rotation: 0,
  });
  const side = byId("wave-side");
  assert.deepEqual(fillFrame(side, a4, { x: 30, y: 80, w: 30, h: 100 }), { x: -3, y: -3, w: 30, h: 303, rotation: 0 });
  assert.equal(canFillPage(byId("rings")), false, "fixed proportions do not stretch over the page");
  assert.equal(canFillPage(pattern), true);
  assert.equal(canFillPage(top), true);
  // Inserting: waves go straight to their edge, at most 30 % of the page tall; others in the middle, smaller on small pages.
  const wave = insertFrame(top, a4);
  assert.equal(wave.y, -3);
  assert.equal(wave.w, 216);
  assert(wave.h > 30 && wave.h <= 297 * 0.3);
  const a6 = panelsFor("a6-2")[0];
  const blob = insertFrame(byId("blob-wide"), a6);
  assert(blob.w <= a6.width - 10 && blob.x >= 5);
  near(blob.x + blob.w / 2, a6.width / 2, 0.01);
});

test("search finds graphics by name, keyword and category", () => {
  const ids = (query: string, category: Parameters<typeof searchGraphics>[2] = "all") =>
    searchGraphics(GRAPHICS, query, category).map(def => def.id);
  assert(ids("welle").includes("wave-top") && ids("welle").includes("pattern-waves"));
  assert(ids("punkte").includes("pattern-dots") && ids("Punkte").includes("halftone-fade"));
  assert.deepEqual(ids("welle", "patterns"), ["pattern-waves"]);
  assert(ids("unterstreichen").every(id => id.startsWith("underline")) && ids("unterstreichen").length === 3);
  // English words find the same graphics, whatever language the CMS shows.
  assert(ids("wave").includes("wave-top") && ids("dots").includes("pattern-dots") && ids("frame", "frames").length > 0);
  assert.equal(ids("").length, GRAPHICS.length);
  assert.equal(ids("", "frames").length, GRAPHICS.filter(def => def.category === "frames").length);
  assert.deepEqual(ids("xyzzy"), []);
});

test("the schema accepts graphics and keeps existing documents valid", () => {
  const doc = blankDocument("a5-1");
  doc.panels[0].elements.push(
    element(byId("bubbles")),
    element(byId("pattern-dots"), { id: "p", scale: 1.5, flipX: true, flipY: true, locked: true, opacity: 0.3 }),
  );
  const parsed = documentSchema.safeParse(doc);
  assert(parsed.success, JSON.stringify(!parsed.success && parsed.error.issues[0]));
  const bad = (patch: object) => {
    const copy = structuredClone(doc) as FlyerDocument;
    Object.assign(copy.panels[0].elements[0], patch);
    return documentSchema.safeParse(copy).success;
  };
  assert.equal(bad({ colors: [] }), false);
  assert.equal(bad({ colors: ["#000000", "#000000", "#000000", "#000000"] }), false);
  assert.equal(bad({ colors: ["blue"] }), false);
  assert.equal(bad({ graphic: "../x" }), false);
  assert.equal(bad({ graphic: "" }), false);
  assert.equal(bad({ scale: 10 }), false);
  assert.equal(bad({ strokeWidth: 0 }), false);
  assert(documentSchema.safeParse(blankDocument("wickelfalz")).success, "documents without graphics");
});

test("templates use graphics of the catalog with the right number of colours, in the website's colours", async () => {
  const { FLYER_TEMPLATES, buildTemplate } = await import("../src/lib/flyers/templates");
  const { officeFromConfig } = await import("../src/lib/flyers/brand");
  const { seedContent } = await import("../src/data/seed");
  const config = {
    ...structuredClone(seedContent.config),
    theme: { ...seedContent.config.theme, primary: "#1d3a5f", accent: "#f2b84b" },
  };
  for (const language of ["de", "en"] as const) {
    const office = officeFromConfig(config, { language, siteUrl: "https://example.org", logo: null });
    const used = FLYER_TEMPLATES.flatMap(template =>
      buildTemplate(template, { office, images: [] }).panels.flatMap(panel =>
        panel.elements
          .filter(entry => entry.type === "graphic")
          .map(entry => ({ template: template.id, entry: entry as GraphicElement })),
      ),
    );
    assert(
      used.length >= 4 && new Set(used.map(entry => entry.template)).size >= 4,
      "four or more templates use a graphic",
    );
    const brandColours = new Set([...Object.values(office.palette), "#ffffff"]);
    for (const { template, entry } of used) {
      const def = GRAPHICS.find(candidate => candidate.id === entry.graphic);
      assert(def, `${template}: ${entry.graphic} exists`);
      assert.equal(entry.colors.length, def.slots.length, `${template}: one colour per slot`);
      assert(
        entry.colors.every(colour => brandColours.has(colour)),
        `${template}: ${entry.graphic} in the website's colours (${entry.colors})`,
      );
      if (def.fit === "fixed")
        near(entry.w / entry.h, def.size[0] / def.size[1], 0.02, `${template}: ${entry.graphic} in its proportions`);
    }
  }
});

test("context bar: graphics offer colours, style and the two background actions", () => {
  const common = ["position", "select", "duplicate", "lock", "delete", "more"];
  assert.deepEqual(contextActions([{ type: "graphic", graphic: "pattern-dots" }]), [
    "colors",
    "style",
    "fillPage",
    "toBack",
    ...common,
  ]);
  assert.deepEqual(
    contextActions([{ type: "graphic", graphic: "rings" }], false, id => canFillPage(byId(id))),
    ["colors", "style", "toBack", ...common],
  );
  assert.deepEqual(contextActions([{ type: "graphic", graphic: "rings", locked: true }]), ["lock", "more"]);
  assert.deepEqual(contextActions([{ type: "graphic" }, { type: "graphic" }]), common);
});

test("the catalog is its own small chunk, loaded on demand", async () => {
  const sources = (directory: string): string[] =>
    readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory()
        ? sources(path.join(directory, entry.name))
        : /\.tsx?$/.test(entry.name)
          ? [path.join(directory, entry.name)]
          : [],
    );
  for (const file of sources("src")) {
    if (file.endsWith("graphics-catalog.ts")) continue;
    assert.doesNotMatch(
      readFileSync(file, "utf8"),
      /^import[^;]*graphics-catalog/m,
      `${file} imports the catalog statically`,
    );
  }
  assert.match(
    readFileSync("src/lib/flyers/graphics.ts", "utf8"),
    /import\("\.\/graphics-catalog"\)/,
    "loaded with a dynamic import",
  );
  const size = gzipSync(readFileSync("src/lib/flyers/graphics-catalog.ts")).length;
  assert(size < 40 * 1024, `catalog source ${size} bytes gzip`);
  assert.equal(loadedGraphicCatalog(), null, "not loaded before it is asked for");
  assert.equal(graphicLabel("rings"), "Grafik");
  const catalog = await loadGraphicCatalog();
  assert.equal(catalog.size, GRAPHICS.length);
  assert.equal(await loadGraphicCatalog(), catalog, "loaded once");
  assert.equal(graphicLabel("rings"), "Ringe");
  assert.equal(graphicLabel("rings", "en"), "Rings");
  assert.equal(graphicName(catalog.get("wave-top")!, "en"), "Wave at the top");
  assert.equal(graphicKeepsAspect("wave-top"), false);
  assert.equal(graphicKeepsAspect("rings"), true);
});

const hasPoppler = spawnSync("pdftoppm", ["-v"]).status === 0;
const loadFont = async () => new Uint8Array();

test("every graphic is drawn as vectors in the PDF; faded graphics as one transparency group", async () => {
  const doc = blankDocument("a4-2");
  GRAPHICS.forEach((def, index) => {
    const s = Math.min(34 / def.size[0], 40 / def.size[1]);
    doc.panels[index < 30 ? 0 : 1].elements.push(
      element(def, {
        id: `g${index}`,
        x: 6 + (index % 5) * 40,
        y: 6 + (Math.floor(index / 5) % 6) * 48,
        w: def.size[0] * s,
        h: def.size[1] * s,
        opacity: index % 4 === 1 ? 0.6 : 1,
        rotation: index % 9 === 4 ? 12 : 0,
      }),
    );
  });
  const pdf = await renderFlyerPdf({
    doc,
    title: "Grafiken",
    author: "Studio",
    options: {},
    text: {},
    images: {},
    loadFont,
  });
  const loaded = await PDFDocument.load(pdf);
  let groups = 0;
  for (const page of loaded.getPages()) {
    const xobjects = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    for (const [, ref] of xobjects?.entries() ?? []) {
      const object = loaded.context.lookup(ref) as PDFRawStream;
      assert.equal(object.dict.get(PDFName.of("Subtype"))?.toString(), "/Form", "no raster images, only vector forms");
      assert.equal(object.dict.lookup(PDFName.of("Group"), PDFDict).get(PDFName.of("S"))?.toString(), "/Transparency");
      groups++;
    }
  }
  // One group for every faded graphic of several parts; single parts take the opacity directly.
  const faded = doc.panels
    .flatMap(panel => panel.elements)
    .filter(
      entry =>
        entry.type === "graphic" && entry.opacity < 1 && graphicParts(entry, byId(entry.graphic)).parts.length > 1,
    ).length;
  assert(faded >= 5);
  assert.equal(groups, faded, "transparency groups");
  if (!hasPoppler) return;
  const directory = mkdtempSync(path.join(tmpdir(), "ws-flyer-graphics-"));
  try {
    writeFileSync(path.join(directory, "f.pdf"), pdf);
    assert.equal(
      execFileSync("pdfimages", ["-list", path.join(directory, "f.pdf")], { encoding: "utf8" })
        .trim()
        .split("\n").length,
      2,
      "pdfimages finds no images",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test(
  "PDF colours: slots, mirroring and the opacity of overlapping parts match the editor",
  { skip: !hasPoppler },
  async () => {
    const doc = blankDocument("a5-1");
    const circles = byId("circles-overlap");
    const blob = byId("blob-corner");
    // Two circles of 46 units in a 150 × 100 view, drawn at 75 × 50 mm: centres at 25 and 50 mm, radius 23 mm.
    doc.panels[0].elements.push(
      element(circles, { id: "c", x: 10, y: 10, w: 75, h: 50, colors: ["#ff0000", "#0000ff"], opacity: 0.5 }),
      element(blob, { id: "b", x: 40, y: 120, w: 60, h: 60, colors: ["#00aa00", "#ffcc00"], flipX: true }),
    );
    const pdf = await renderFlyerPdf({
      doc,
      title: "Farben",
      author: "Studio",
      options: {},
      text: {},
      images: {},
      loadFont,
    });
    const directory = mkdtempSync(path.join(tmpdir(), "ws-flyer-graphics-"));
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
      const close = (rgb: number[], expected: number[], message: string) =>
        assert(
          rgb.every((value, index) => Math.abs(value - expected[index]) <= 6),
          `${message}: ${rgb} ≠ ${expected}`,
        );
      // Left of the lens: the blue circle (second slot, drawn first) at 50 %.
      close(at(18, 35), [128, 128, 255], "blue circle faded");
      // The lens: red at 82 % over blue, then the whole graphic at 50 % – not each part at 50 % on its own.
      const lens = [255 * 0.82, 0, 255 * 0.18].map(value => Math.round(value * 0.5 + 255 * 0.5));
      close(at(47.5, 35), lens, "overlap faded as one picture");
      // The corner blob mirrored: its corner lies at the top right of its frame.
      close(at(98, 122), [0, 170, 0], "mirrored corner in the main colour");
      close(at(43, 177), [255, 255, 255], "the opposite corner stays empty");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  },
);
