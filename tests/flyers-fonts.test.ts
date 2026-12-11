import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import fontkit from "@pdf-lib/fontkit";
import {
  FLYER_FONT_BASE,
  FLYER_FONT_IDS,
  FLYER_FONTS,
  FONT_CATEGORIES,
  FONT_GROUPS,
  allFaces,
  cssFamily,
  faceKey,
  faceUrl,
  fontFaceCss,
  fontsInUse,
  hasBold,
  previewCss,
  previewFontCss,
  previewUrl,
  resolveFace,
  searchFonts,
  siteFonts,
  type FontFace,
} from "../src/lib/flyers/fonts";
import { CMS_TYPEFACES } from "../src/lib/cms-typefaces";
import { renderFlyerPdf, type MeasuredText } from "../src/lib/flyers/pdf-render";
import { resolveRun } from "../src/lib/flyers/rich-text";
import { blankDocument, documentSchema, type TextElement } from "../src/lib/flyers/schema";

const GERMAN = "äöüßÄÖÜ„“‚‘–—€§…0123456789";

test("about 35 free fonts in sensible groups; the website's own fonts come from the design settings", () => {
  assert(FLYER_FONT_IDS.length >= 30 && FLYER_FONT_IDS.length <= 40, `${FLYER_FONT_IDS.length} fonts`);
  assert.deepEqual(
    [...FONT_GROUPS],
    ["Serifenlos", "Serif und Antiqua", "Display und Plakat", "Schmal", "Handschrift", "Festbreite"],
  );
  // Every typeface the CMS design area offers exists as a flyer font, so "Schriften der Website" is always complete.
  for (const id of Object.keys(CMS_TYPEFACES))
    assert((FLYER_FONT_IDS as readonly string[]).includes(id), `${id} is a flyer font`);
  assert.deepEqual(siteFonts({ font: "manrope" }), ["manrope"]);
  assert.deepEqual(siteFonts({ font: "dm-sans" }), ["dm-sans"]);
  assert.deepEqual(siteFonts({ font: "manrope", headingFont: "fraunces", bodyFont: "inter" }), ["fraunces", "inter"]);
  assert.deepEqual(siteFonts(undefined), ["manrope", "dm-sans"]);
  for (const group of FONT_GROUPS)
    assert(
      FLYER_FONT_IDS.some(id => FLYER_FONTS[id].group === group),
      `${group} has fonts`,
    );
  for (const category of FONT_CATEGORIES)
    assert(
      FLYER_FONT_IDS.filter(id => FLYER_FONTS[id].category === category.id).length >= (category.id === "mono" ? 1 : 3),
      category.label,
    );
  const labels = FLYER_FONT_IDS.map(id => FLYER_FONTS[id].label);
  assert.equal(new Set(labels).size, labels.length, "unique names");
  const families = FLYER_FONT_IDS.map(id => FLYER_FONTS[id].css);
  assert.equal(new Set(families).size, families.length, "unique CSS families");
  assert.equal(FLYER_FONTS.atkinson.css, "FS Atkinson Hyperlegible");
  assert.equal(FLYER_FONTS.poppins.css, "FS Poppins");
  // The files are served only by the module's private route, never from public/.
  assert.equal(FLYER_FONT_BASE, "/api/admin/flyers/fonts");
  assert.equal(faceUrl({ font: "inter", weight: 400, italic: false }), "/api/admin/flyers/fonts/inter-400-normal.ttf");
  assert(!existsSync("public/flyer-fonts"), "no flyer fonts in public/");
  for (const id of FLYER_FONT_IDS)
    assert.deepEqual(
      [...FLYER_FONTS[id].weights],
      [...FLYER_FONTS[id].weights].sort((a, b) => a - b),
      `${id} weights ascending`,
    );
});

test("every offered face is a TrueType file with German characters; licences are listed", () => {
  const licence = readFileSync("src/assets/flyer-fonts/LICENSE.txt", "utf8");
  assert.match(licence, /SIL OPEN FONT LICENSE Version 1\.1/);
  for (const id of FLYER_FONT_IDS) {
    assert(
      licence.includes(`- ${FLYER_FONTS[id].label}`) ||
        (id.startsWith("ibm-plex") && licence.includes("IBM Plex Sans, IBM Plex Serif")),
      `${id} listed in LICENSE.txt`,
    );
    const preview = `src/assets/flyer-fonts${previewUrl(id).slice(FLYER_FONT_BASE.length)}`;
    assert(existsSync(preview), `${id} preview file`);
    assert(statSync(preview).size < 4096, `${id} preview stays tiny`);
  }
  for (const face of allFaces()) {
    const file = `src/assets/flyer-fonts/${faceKey(face)}.ttf`;
    assert(existsSync(file), file);
    const font = fontkit.create(readFileSync(file)) as unknown as {
      hasGlyphForCodePoint(cp: number): boolean;
      ["OS/2"]: { usWeightClass: number };
      italicAngle: number;
      directory: { tables: Record<string, unknown> };
    };
    assert("glyf" in font.directory.tables, `${file} has TrueType outlines (no CFF)`);
    const missing = [...GERMAN].filter(character => !font.hasGlyphForCodePoint(character.codePointAt(0)!));
    assert.deepEqual(missing, [], `${file} lacks ${missing.join("")}`);
    assert.equal(font["OS/2"].usWeightClass, face.weight, `${file} weight`);
    if (face.italic) assert(font.italicAngle !== 0, `${file} is an italic`);
  }
});

test("faces resolve to what exists; bold only where a family has it", () => {
  assert.deepEqual(resolveFace("bebas-neue", 700, true), { font: "bebas-neue", weight: 400, italic: false });
  assert.deepEqual(resolveFace("lato", 800, true), { font: "lato", weight: 900, italic: true });
  assert.deepEqual(resolveFace("lora", 600, false), { font: "lora", weight: 700, italic: false });
  assert.equal(hasBold("anton"), false);
  assert.equal(hasBold("great-vibes"), false);
  assert.equal(hasBold("inter"), true);
  assert.match(cssFamily("caveat"), /"FS Caveat", cursive/);
  assert.match(cssFamily("fira-code"), /monospace$/);
});

test("fonts load on demand: rules only, previews from tiny files that never pull in the full font", () => {
  const css = fontFaceCss();
  assert.equal(css.match(/@font-face/g)!.length, allFaces().length);
  assert(!css.includes("preview"), "print faces and previews are separate");
  const preview = previewFontCss();
  assert.equal(preview.match(/@font-face/g)!.length, FLYER_FONT_IDS.length);
  assert.match(preview, /font-display:swap/);
  for (const id of FLYER_FONT_IDS)
    assert(
      !previewCss(id).includes(FLYER_FONTS[id].css),
      `${id}: the name preview does not fall back to the full font`,
    );
});

test("font search: names, notes and styles, umlauts folded, several words", () => {
  assert.deepEqual(searchFonts("inter"), ["inter"]);
  assert(searchFonts("plex").length === 2);
  assert(searchFonts("schmal").includes("oswald") && searchFonts("schmal").includes("barlow-condensed"));
  assert(searchFonts("hand").includes("caveat"));
  assert.deepEqual(searchFonts("", "mono"), ["fira-code"]);
  assert(searchFonts("fliesstext").includes("dm-sans"), "ß/ss and umlauts fold");
  assert(
    searchFonts("condensed").includes("oswald") && searchFonts("handwriting").includes("caveat"),
    "English style words work, too",
  );
  assert(searchFonts("serif titel").includes("playfair-display"));
  // The best match comes first: the name itself, then names starting with the words, then notes and styles.
  assert.equal(searchFonts("EB Garamond")[0], "eb-garamond");
  assert.equal(searchFonts("ebgaramond")[0], "eb-garamond");
  assert.deepEqual(searchFonts("garamond"), ["cormorant-garamond", "eb-garamond"]);
  assert.deepEqual(searchFonts("serif").slice(0, 3), ["source-serif", "ibm-plex-serif", "dm-serif-display"]);
  assert.equal(searchFonts("dancing")[0], "dancing-script");
  assert.deepEqual(searchFonts("xyz"), []);
  assert.equal(searchFonts("").length, FLYER_FONT_IDS.length);
  assert(searchFonts("", "serif").every(id => FLYER_FONTS[id].category === "serif"));
});

test("fonts in use: base styles and runs of every panel, in order", () => {
  const doc = blankDocument("a5-2");
  const text = (
    id: string,
    font: TextElement["style"]["font"],
    runs: TextElement["paragraphs"][number]["runs"],
  ): TextElement => ({
    id,
    type: "text",
    x: 0,
    y: 0,
    w: 50,
    h: 10,
    rotation: 0,
    opacity: 1,
    style: {
      font,
      weight: 400,
      italic: false,
      underline: false,
      size: 11,
      color: "#000000",
      tracking: 0,
      lineHeight: 1.2,
      align: "left",
      spaceAfter: 0,
    },
    paragraphs: [{ runs }],
  });
  doc.panels[0].elements.push(text("a", "poppins", [{ text: "x" }, { text: "y", font: "caveat" }]));
  doc.panels[1].elements.push(text("b", "inter", [{ text: "z" }]), {
    id: "r",
    type: "shape",
    shape: "rect",
    x: 0,
    y: 0,
    w: 5,
    h: 5,
    rotation: 0,
    opacity: 1,
    fill: null,
    stroke: null,
    strokeWidth: 0,
    radius: 0,
    dash: "solid",
  });
  assert.deepEqual(fontsInUse(doc.panels), ["poppins", "caveat", "inter"]);
  assert(documentSchema.safeParse(doc).success);
});

const hasPoppler = spawnSync("pdffonts", ["-v"]).status === 0;
test("every face embeds into the PDF as a TrueType subset (no Type 3, no substitute)", async () => {
  const faces = allFaces();
  const doc = blankDocument("a4-1");
  const text: Record<string, MeasuredText> = {};
  faces.forEach((face, index) => {
    const id = `t${index}`;
    const element: TextElement = {
      id,
      type: "text",
      x: 10 + (index % 4) * 48,
      y: 8 + Math.floor(index / 4) * 4.6,
      w: 46,
      h: 4,
      rotation: 0,
      opacity: 1,
      style: {
        font: face.font,
        weight: face.weight,
        italic: face.italic,
        underline: false,
        size: 8,
        color: "#000000",
        tracking: 0,
        lineHeight: 1.2,
        align: "left",
        spaceAfter: 0,
      },
      paragraphs: [{ runs: [{ text: "Größe „Ä“ – 12 €" }] }],
    };
    doc.panels[0].elements.push(element);
    const style = resolveRun(element.style, element.paragraphs[0].runs[0]);
    assert.deepEqual(
      { font: style.font, weight: style.weight, italic: style.italic },
      face,
      `${faceKey(face)} resolves to itself`,
    );
    text[id] = {
      chunks: [
        { text: "Größe", x: 0, baseline: 3, style },
        { text: "„Ä“", x: 14, baseline: 3, style },
        { text: "–", x: 24, baseline: 3, style },
        { text: "12", x: 28, baseline: 3, style },
        { text: "€", x: 36, baseline: 3, style },
      ],
      underlines: [],
      height: 4,
      lines: 1,
    };
  });
  const missing: string[] = [];
  const pdf = await renderFlyerPdf({
    doc,
    title: "Schriften",
    author: "Musterstudio",
    options: {},
    text,
    images: {},
    loadFont: async (face: FontFace) => new Uint8Array(readFileSync(`src/assets/flyer-fonts/${faceKey(face)}.ttf`)),
    onMissingGlyphs: (font, characters) => missing.push(`${font}: ${characters.join("")}`),
  });
  assert.deepEqual(missing, [], "every character is in every font");
  if (!hasPoppler) return;
  const listing = execFileSync("pdffonts", ["-"], { input: Buffer.from(pdf) })
    .toString()
    .trim()
    .split("\n")
    .slice(2);
  assert.equal(listing.length, faces.length, "one embedded font per face");
  // pdf-lib names its subsets "Name-1234" instead of "ABCDEF+Name", so pdffonts shows them as not subset ("sub no").
  for (const row of listing) {
    assert.match(row, /^\S+-\d+\s+CID TrueType\s+Identity-H\s+yes\s+(yes|no)\s+yes/, row);
    assert.doesNotMatch(row, /Type 3/);
  }
});
