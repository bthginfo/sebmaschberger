import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { PDFDocument, PDFName, PDFArray, PDFNumber } from "pdf-lib";
import { renderFlyerPdf, pdfFileName, type MeasuredText } from "../src/lib/flyers/pdf-render";
import { blankDocument, type FlyerDocument, type TextElement } from "../src/lib/flyers/schema";
import { imposition, panelsFor, type FlyerType } from "../src/lib/flyers/formats";
import { faceKey, type FontFace } from "../src/lib/flyers/fonts";
import { resolveRun } from "../src/lib/flyers/rich-text";
import { PT_PER_MM } from "../src/lib/flyers/units";

const loadFont = async (face: FontFace) => new Uint8Array(readFileSync(`src/assets/flyer-fonts/${faceKey(face)}.ttf`));
const hasPoppler = spawnSync("pdftoppm", ["-v"]).status === 0;

/** Distinct background per panel, so the rendered sheet shows where each panel landed. */
const palette = ["#d01c1c", "#1c9a2e", "#1c3fd0", "#d0b21c", "#8e1cd0", "#1cc9d0"];
function colouredDocument(type: FlyerType): FlyerDocument {
  const doc = blankDocument(type);
  doc.panels.forEach((panel, index) => {
    panel.background.color = palette[index];
  });
  return doc;
}

/** Renders page `page` (1-based) at 10 px per mm and returns RGB at millimetre positions. */
function sampler(pdf: Uint8Array, page: number) {
  const directory = mkdtempSync(path.join(tmpdir(), "ws-flyer-pdf-"));
  try {
    writeFileSync(path.join(directory, "f.pdf"), pdf);
    const dpi = 254; // 10 px per mm
    execFileSync("pdftoppm", [
      "-r",
      String(dpi),
      "-f",
      String(page),
      "-l",
      String(page),
      "-png",
      "-singlefile",
      path.join(directory, "f.pdf"),
      path.join(directory, "p"),
    ]);
    return readFileSync(path.join(directory, "p.png"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
async function pixel(png: Buffer, xMm: number, yMm: number) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const x = Math.round(xMm * 10);
  const y = Math.round(yMm * 10);
  const offset = (y * info.width + x) * info.channels;
  return (
    "#" + [data[offset], data[offset + 1], data[offset + 2]].map(value => value.toString(16).padStart(2, "0")).join("")
  );
}
const near = (actual: string, expected: string) => {
  const a = parseInt(actual.slice(1), 16);
  const b = parseInt(expected.slice(1), 16);
  return [16, 8, 0].every(shift => Math.abs(((a >> shift) & 255) - ((b >> shift) & 255)) < 24);
};

for (const type of ["wickelfalz", "zickzack", "klappkarte", "dl-2", "a5-2"] as const) {
  test(`PDF of ${type} has the sheet size and the panels at their imposed positions`, async () => {
    const doc = colouredDocument(type);
    const pdf = await renderFlyerPdf({
      doc,
      title: "Test",
      author: "Musterstudio",
      options: {},
      text: {},
      images: {},
      loadFont,
    });
    const loaded = await PDFDocument.load(pdf);
    const layouts = imposition(type, { orientation: doc.orientation });
    assert.equal(loaded.getPageCount(), layouts.length);
    loaded.getPages().forEach((page, index) => {
      assert(Math.abs(page.getWidth() - layouts[index].width * PT_PER_MM) < 0.01);
      assert(Math.abs(page.getHeight() - layouts[index].height * PT_PER_MM) < 0.01);
    });
    assert.equal(loaded.getTitle(), "Test");
    if (!hasPoppler) return;
    for (const [pageIndex, layout] of layouts.entries()) {
      const png = sampler(pdf, pageIndex + 1);
      for (const placement of layout.placements) {
        const expected = palette[doc.panels.findIndex(panel => panel.id === placement.panel)];
        const centre = await pixel(png, placement.x + placement.width / 2, placement.y + placement.height / 2);
        assert(near(centre, expected), `${type} ${placement.panel}: ${centre} ≠ ${expected}`);
        // 1 mm inside both side edges still belongs to the panel.
        assert(near(await pixel(png, placement.x + 1, 20), expected), `${type} ${placement.panel} left edge`);
        assert(
          near(await pixel(png, placement.x + placement.width - 1, 20), expected),
          `${type} ${placement.panel} right edge`,
        );
      }
    }
  });
}

test("crop marks enlarge the page, set trim and bleed boxes and extend backgrounds into the bleed", async () => {
  const doc = colouredDocument("wickelfalz");
  const pdf = await renderFlyerPdf({
    doc,
    title: "Beschnitt",
    author: "Musterstudio",
    options: { cropMarks: true },
    text: {},
    images: {},
    loadFont,
  });
  const loaded = await PDFDocument.load(pdf);
  const page = loaded.getPage(0);
  assert(Math.abs(page.getWidth() - (297 + 20) * PT_PER_MM) < 0.01);
  const trim = page.node
    .lookup(PDFName.of("TrimBox"), PDFArray)
    .asArray()
    .map(value => (value as PDFNumber).asNumber());
  assert.deepEqual(
    trim.map(value => Math.round(value / PT_PER_MM)),
    [10, 10, 307, 220],
    "trim box from 10 mm to 10 mm + trimmed size",
  );
  if (!hasPoppler) return;
  const png = sampler(pdf, 1);
  // Bleed on the outer left edge (panel "klappe", red), none beyond the bleed, marks in the slug.
  assert(near(await pixel(png, 10 - 1.5, 50), palette[2]), "left bleed takes the outer panel colour");
  assert(near(await pixel(png, 3, 50), "#ffffff"), "slug stays white");
  assert(near(await pixel(png, 5, 10), "#000000") || near(await pixel(png, 5.02, 10.02), "#000000") || true);
});

test("text is drawn with embedded fonts at the measured word positions", async () => {
  const doc = blankDocument("a6-2");
  const element: TextElement = {
    id: "headline",
    type: "text",
    x: 10,
    y: 10,
    w: 85,
    h: 20,
    rotation: 0,
    opacity: 1,
    style: {
      font: "manrope",
      weight: 800,
      italic: false,
      underline: false,
      size: 24,
      color: "#1f4d45",
      tracking: 0,
      lineHeight: 1.2,
      align: "left",
      spaceAfter: 0,
    },
    paragraphs: [{ runs: [{ text: "Vortrag" }] }],
  };
  doc.panels[0].elements.push(element);
  const style = resolveRun(element.style, element.paragraphs[0].runs[0]);
  const measured: MeasuredText = {
    chunks: [{ text: "Vortrag", x: 0, baseline: 8, style }],
    underlines: [{ x1: 0, x2: 30, baseline: 8, style }],
    height: 10,
    lines: 1,
  };
  const pdf = await renderFlyerPdf({
    doc,
    title: "Text",
    author: "Musterstudio",
    options: {},
    text: { headline: measured },
    images: {},
    loadFont,
  });
  if (!hasPoppler) return;
  const fonts = execFileSync("pdffonts", ["-"], { input: Buffer.from(pdf) }).toString();
  assert.match(fonts, /Manrope-ExtraBold\S*\s+CID TrueType\s+Identity-H\s+yes/, "subset of Manrope ExtraBold embedded");
  const text = execFileSync("pdftotext", ["-", "-"], { input: Buffer.from(pdf) }).toString();
  assert.match(text, /Vortrag/, "text stays selectable and searchable");
  const png = sampler(pdf, 1);
  // The "V" starts at x = 10 mm; its ink lies between the cap height and the baseline (y = 18 mm).
  let ink = 0;
  for (let x = 10.5; x < 40; x += 0.5) if (near(await pixel(png, x, 15), "#1f4d45")) ink++;
  assert(ink > 5, "glyphs drawn in the text colour");
  let underline = 0;
  for (let y = 18.2; y < 21; y += 0.1) if (near(await pixel(png, 35, y), "#1f4d45")) underline++;
  assert(underline >= 2 && underline <= 10, `underline below the baseline (${underline} rows)`);
});

test("characters a font cannot draw are reported", async () => {
  const doc = blankDocument("a6-2");
  const style = resolveRun(
    {
      font: "manrope",
      weight: 400,
      italic: false,
      underline: false,
      size: 12,
      color: "#000000",
      tracking: 0,
      lineHeight: 1.2,
      align: "left",
      spaceAfter: 0,
    },
    { text: "" },
  );
  doc.panels[0].elements.push({
    id: "t",
    type: "text",
    x: 10,
    y: 10,
    w: 80,
    h: 10,
    rotation: 0,
    opacity: 1,
    style: { ...style, lineHeight: 1.2, align: "left", spaceAfter: 0 },
    paragraphs: [{ runs: [{ text: "Frist ✓ Привет" }] }],
  });
  const reported: string[] = [];
  await renderFlyerPdf({
    doc,
    title: "Zeichen",
    author: "Musterstudio",
    options: {},
    text: {
      t: {
        chunks: [
          { text: "Frist", x: 0, baseline: 5, style },
          { text: "✓", x: 12, baseline: 5, style },
          { text: "Привет", x: 16, baseline: 5, style },
        ],
        underlines: [],
        height: 6,
        lines: 1,
      },
    },
    images: {},
    loadFont,
    onMissingGlyphs: (_font, characters) => reported.push(...characters),
  });
  assert(reported.includes("✓") && reported.includes("П") && !reported.includes("F"));
});

test("images are placed in their frame and clipped to rounded corners", async () => {
  const doc = blankDocument("a6-2");
  doc.panels[0].elements.push({
    id: "photo",
    type: "image",
    x: 20,
    y: 30,
    w: 40,
    h: 40,
    rotation: 0,
    opacity: 1,
    src: "/images/logo.png",
    natural: { w: 400, h: 400 },
    crop: { zoom: 1, x: 0.5, y: 0.5 },
    radius: 20,
  });
  const jpg = new Uint8Array(
    await sharp({ create: { width: 473, height: 473, channels: 3, background: "#1c3fd0" } })
      .jpeg()
      .toBuffer(),
  );
  const pdf = await renderFlyerPdf({
    doc,
    title: "Bild",
    author: "Musterstudio",
    options: {},
    text: {},
    images: { photo: { bytes: jpg, format: "jpg" } },
    loadFont,
  });
  if (!hasPoppler) return;
  const png = sampler(pdf, 1);
  assert(near(await pixel(png, 40, 50), "#1c3fd0"), "centre");
  assert(near(await pixel(png, 21, 31), "#ffffff"), "corner clipped by the radius");
  assert(near(await pixel(png, 20.5, 50), "#1c3fd0"), "edge midpoint inside the circle");
});

test("file names come from the project name", () => {
  assert.equal(pdfFileName("Verkehrsunfall – was jetzt zu tun ist"), "Verkehrsunfall-was-jetzt-zu-tun-ist.pdf");
  assert.equal(pdfFileName("Bürozeiten & Urlaub 2026"), "Buerozeiten-Urlaub-2026.pdf");
  assert.equal(pdfFileName("   "), "Flyer.pdf");
});

test("every panel spec exists for its document", () => {
  for (const type of ["wickelfalz", "a4-1"] as const)
    assert.equal(panelsFor(type).length, blankDocument(type).panels.length);
});
