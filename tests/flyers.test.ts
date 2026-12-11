import test from "node:test";
import assert from "node:assert/strict";
import {
  FLYER_TYPES,
  duplexEdge,
  imposition,
  nUpGrid,
  panelsFor,
  printAdvice,
  sheetsFor,
} from "../src/lib/flyers/formats";
import { BLEED_MM, SLUG_MM, effectiveDpi, mmToPixels, mmToPt, ptToEditorPx, ptToMm } from "../src/lib/flyers/units";
import {
  blankDocument,
  documentSchema,
  isAllowedImageSource,
  type FlyerDocument,
  type TextElement,
} from "../src/lib/flyers/schema";
import {
  applyParagraphSettings,
  applyRunStyle,
  deleteRange,
  insertText,
  listNumbers,
  plainText,
  scaleTextSizes,
  setBaseStyle,
  splitParagraph,
  stylesInRange,
} from "../src/lib/flyers/rich-text";
import { textHtml } from "../src/lib/flyers/text-html";
import { qrMatrix, qrPath, qrPayload } from "../src/lib/flyers/qr";
import { allFaces, nearestWeight, resolveFace } from "../src/lib/flyers/fonts";
import { existsSync } from "node:fs";

// Layout mathematics, document model, rich text and QR codes of the Flyer Studio (pure functions, no server).

const close = (actual: number, expected: number, message?: string) =>
  assert(Math.abs(actual - expected) < 0.01, `${message ?? ""} ${actual} ≠ ${expected}`);

test("millimetres, points and pixels convert consistently", () => {
  close(mmToPt(210), 595.28);
  close(mmToPt(297), 841.89);
  close(ptToMm(72), 25.4);
  close(ptToEditorPx(9), 25.4); // 9 pt = 3.175 mm = 25.4 px at 8 px/mm
  assert.equal(mmToPixels(25.4), 300);
  assert.equal(mmToPixels(99), 1170);
  close(effectiveDpi(1170, 99), 300.18);
});

test("folded flyers use the correct panel widths and fill an A4 landscape sheet", () => {
  assert.deepEqual(
    panelsFor("wickelfalz").map(panel => panel.width),
    [100, 100, 97, 100, 97, 100],
  );
  assert.deepEqual(
    panelsFor("zickzack").map(panel => panel.width),
    [99, 99, 99, 99, 99, 99],
  );
  assert.deepEqual(
    panelsFor("klappkarte").map(panel => panel.width),
    [148.5, 148.5, 148.5, 148.5],
  );
  for (const type of ["wickelfalz", "zickzack", "klappkarte"] as const) {
    const sheets = sheetsFor(type);
    assert.deepEqual(
      sheets.map(sheet => sheet.id),
      ["outside", "inside"],
      type,
    );
    for (const sheet of sheets) {
      close(sheet.width, 297, type);
      close(sheet.height, 210, type);
      // Panels sit edge to edge and every panel appears exactly once over both sides.
      let x = 0;
      for (const placement of sheet.placements) {
        close(placement.x, x, `${type} ${placement.panel}`);
        x += panelsFor(type).find(panel => panel.id === placement.panel)!.width;
      }
    }
    assert.deepEqual(
      sheets.flatMap(sheet => sheet.placements.map(placement => placement.panel)).sort(),
      panelsFor(type)
        .map(panel => panel.id)
        .sort(),
    );
    assert.equal(duplexEdge(sheets[0]), "short", "landscape sheets turn over at the short edge");
  }
});

test("the inside sheet is the outside sheet turned over sideways", () => {
  const wickel = sheetsFor("wickelfalz");
  const at = (sheet: number, panel: string) => wickel[sheet].placements.find(entry => entry.panel === panel)!.x;
  assert.deepEqual(
    wickel[0].placements.map(entry => [entry.panel, entry.x]),
    [
      ["klappe", 0],
      ["rueckseite", 97],
      ["titel", 197],
    ],
  );
  assert.deepEqual(
    wickel[1].placements.map(entry => [entry.panel, entry.x]),
    [
      ["innen-links", 0],
      ["innen-mitte", 100],
      ["innen-rechts", 200],
    ],
  );
  assert.deepEqual(wickel[0].folds, [97, 197]);
  assert.deepEqual(wickel[1].folds, [100, 200]);
  // Front and back of the same paper: x' = 297 − x − width.
  for (const [front, back, width] of [
    ["titel", "innen-links", 100],
    ["rueckseite", "innen-mitte", 100],
    ["klappe", "innen-rechts", 97],
  ] as const)
    close(297 - at(0, front) - width, at(1, back), `${front}/${back}`);
  const zick = sheetsFor("zickzack");
  assert.deepEqual(
    zick[0].placements.map(entry => entry.panel),
    ["aussen-links", "aussen-mitte", "titel"],
  );
  assert.deepEqual(
    zick[1].placements.map(entry => entry.panel),
    ["innen-links", "innen-mitte", "innen-rechts"],
  );
  const card = sheetsFor("klappkarte");
  assert.deepEqual(
    card.map(sheet => sheet.placements.map(entry => [entry.panel, entry.x])),
    [
      [
        ["rueckseite", 0],
        ["titel", 148.5],
      ],
      [
        ["innen-links", 0],
        ["innen-rechts", 148.5],
      ],
    ],
  );
});

test("panel edges match their position on the sheet", () => {
  for (const type of ["wickelfalz", "zickzack", "klappkarte"] as const) {
    const panels = panelsFor(type);
    for (const sheet of sheetsFor(type))
      for (const placement of sheet.placements) {
        const panel = panels.find(entry => entry.id === placement.panel)!;
        assert.equal(panel.edges.left, placement.x < 0.01 ? "trim" : "fold", `${type} ${panel.id} left`);
        assert.equal(
          panel.edges.right,
          Math.abs(placement.x + panel.width - 297) < 0.01 ? "trim" : "fold",
          `${type} ${panel.id} right`,
        );
      }
  }
});

test("flat formats print one page per side or several copies on A4", () => {
  assert.deepEqual(
    sheetsFor("a4-1").map(sheet => [sheet.width, sheet.height]),
    [[210, 297]],
  );
  assert.deepEqual(
    sheetsFor("a5-2", { orientation: "landscape" }).map(sheet => [sheet.width, sheet.height]),
    [
      [210, 148],
      [210, 148],
    ],
  );
  assert.equal(duplexEdge(sheetsFor("a5-2")[0]), "long");
  assert.equal(duplexEdge(sheetsFor("a6-2", { orientation: "landscape" })[0]), "short");
  const dl = nUpGrid("dl-2")!;
  assert.equal(dl.columns * dl.rows, 3);
  close(dl.sheet.width, 297);
  const dlSheets = sheetsFor("dl-2", { nUp: true });
  assert.deepEqual(
    dlSheets[0].placements.map(entry => entry.x),
    [0, 99, 198],
  );
  assert.deepEqual(
    dlSheets[1].placements.map(entry => entry.x),
    [198, 99, 0],
    "back mirrored",
  );
  assert.deepEqual(dlSheets[0].cuts.x, [0, 99, 198, 297]);
  const a6 = nUpGrid("a6-2")!;
  assert.equal(a6.columns * a6.rows, 4);
  close(a6.sheet.width, 210);
  const a5 = nUpGrid("a5-1")!;
  assert.equal(a5.columns * a5.rows, 2);
  close(a5.sheet.width, 297);
  const a5l = nUpGrid("a5-1", "landscape")!;
  assert.equal(a5l.columns * a5l.rows, 2);
  close(a5l.sheet.width, 210);
  assert.equal(nUpGrid("a4-1"), null);
  assert.equal(nUpGrid("wickelfalz"), null);
  const advice = printAdvice("wickelfalz");
  assert.equal(advice.duplex, true);
  assert.equal(advice.edge, "short");
  assert.equal(advice.paper, "A4");
  assert(advice.fold);
  assert.equal(printAdvice("a4-1").duplex, false);
});

test("crop marks add bleed on trimmed edges only and marks in the slug", () => {
  const pages = imposition("wickelfalz", { cropMarks: true });
  const margin = BLEED_MM + SLUG_MM;
  for (const page of pages) {
    close(page.width, 297 + 2 * margin);
    close(page.height, 210 + 2 * margin);
    assert.deepEqual(page.trim, { x: margin, y: margin, width: 297, height: 210 });
  }
  const outside = pages[0];
  const klappe = outside.placements.find(entry => entry.panel === "klappe")!;
  const ruecken = outside.placements.find(entry => entry.panel === "rueckseite")!;
  close(klappe.clip.x, margin - BLEED_MM, "left trim edge bleeds");
  close(klappe.clip.width, 97 + BLEED_MM, "fold edge does not");
  close(ruecken.clip.width, 100);
  close(ruecken.clip.y, margin - BLEED_MM);
  close(ruecken.clip.height, 210 + 2 * BLEED_MM);
  assert.equal(outside.marks.filter(mark => mark.kind === "fold").length, 4);
  assert.equal(outside.marks.filter(mark => mark.kind === "cut").length, 8);
  assert(
    outside.marks.every(
      mark =>
        [mark.x1, mark.x2].every(x => x >= 0 && x <= outside.width) &&
        [mark.y1, mark.y2].every(y => y >= 0 && y <= outside.height),
    ),
  );
  // Marks stay outside the bleed.
  for (const mark of outside.marks)
    assert(
      !(
        mark.x1 > outside.bleed.x &&
        mark.x1 < outside.bleed.x + outside.bleed.width &&
        mark.y1 > outside.bleed.y &&
        mark.y1 < outside.bleed.y + outside.bleed.height
      ) ||
        mark.y1 <= outside.bleed.y ||
        mark.y1 >= outside.bleed.y + outside.bleed.height,
    );
  const plain = imposition("a4-2");
  assert.equal(plain.length, 2);
  assert.deepEqual([plain[0].width, plain[0].height], [210, 297]);
  assert.deepEqual(plain[0].marks, []);
  const multi = imposition("dl-2", { nUp: true, cropMarks: true });
  assert.deepEqual([multi[0].width, multi[0].height], [297, 210], "multi-up keeps A4 and marks cuts at the paper edge");
  assert.equal(multi[0].marks.length, 4);
});

test("every flyer type has a valid blank document", () => {
  for (const type of FLYER_TYPES)
    for (const orientation of ["portrait", "landscape"] as const) {
      const doc = blankDocument(type, orientation);
      assert.equal(documentSchema.safeParse(doc).success, true, `${type} ${orientation}`);
      assert.equal(doc.panels.length, panelsFor(type, orientation).length);
    }
});

test("stored projects are validated strictly", () => {
  const doc = blankDocument("a5-2");
  const text: TextElement = {
    id: "t1",
    type: "text",
    x: 10,
    y: 10,
    w: 80,
    h: 20,
    rotation: 0,
    opacity: 1,
    style: {
      font: "manrope",
      weight: 700,
      italic: false,
      underline: false,
      size: 24,
      color: "#1f4d45",
      tracking: 0,
      lineHeight: 1.2,
      align: "left",
      spaceAfter: 0,
    },
    paragraphs: [{ runs: [{ text: "Hallo" }] }],
  };
  const valid: FlyerDocument = { ...doc, panels: [{ ...doc.panels[0], elements: [text] }, doc.panels[1]] };
  assert.equal(documentSchema.safeParse(valid).success, true);
  const wrongPanels = { ...doc, panels: [doc.panels[0]] };
  assert.equal(documentSchema.safeParse(wrongPanels).success, false, "panels must match the format");
  const duplicate = { ...valid, panels: [valid.panels[0], { ...doc.panels[1], elements: [text] }] };
  assert.equal(documentSchema.safeParse(duplicate).success, false, "element ids are unique");
  const badColor = { ...valid, panels: [{ ...valid.panels[0], background: { color: "red" } }, doc.panels[1]] };
  assert.equal(documentSchema.safeParse(badColor).success, false);
  const badFont = {
    ...valid,
    panels: [
      { ...valid.panels[0], elements: [{ ...text, style: { ...text.style, font: "comic-sans" } }] },
      doc.panels[1],
    ],
  };
  assert.equal(documentSchema.safeParse(badFont).success, false);
  // Images come from the website's media library only: the Blob store, the local store and public/media.
  for (const source of [
    "/media/placeholder-landscape.svg",
    "/api/media/local/0b7a0d0e-8c5c-4b47-9a3a-0e7b37a3b5a1.webp",
    "https://kareqkry8jxojf5n.public.blob.vercel-storage.com/media/a-x1.webp",
  ])
    assert(isAllowedImageSource(source), source);
  for (const source of [
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "https://example.org/a.jpg",
    "http://kareqkry8jxojf5n.public.blob.vercel-storage.com/a.jpg",
    "/media/../admin",
    "//evil.example/a.png",
    "/api/media/local/../../x.webp",
    "/images/logo.png",
    "https://kareqkry8jxojf5n.public.blob.vercel-storage.com/a.webp?token=1",
  ])
    assert(!isAllowedImageSource(source), source);
});

const base = {
  font: "dm-sans",
  weight: 400,
  italic: false,
  underline: false,
  size: 11,
  color: "#12283d",
  tracking: 0,
  lineHeight: 1.3,
  align: "left",
  spaceAfter: 4,
} as const;

test("formatting applies to the selected part of a text only", () => {
  const paragraphs = [{ runs: [{ text: "Frühjahrsmarkt – was jetzt?" }] }, { runs: [{ text: "Zweiter Absatz" }] }];
  const bold = applyRunStyle(paragraphs, base, { p: 0, o: 0 }, { p: 0, o: 14 }, { weight: 700 });
  assert.deepEqual(bold[0].runs, [{ text: "Frühjahrsmarkt", weight: 700 }, { text: " – was jetzt?" }]);
  assert.deepEqual(bold[1], paragraphs[1]);
  const across = applyRunStyle(bold, base, { p: 0, o: 17 }, { p: 1, o: 7 }, { color: "#1f4d45" });
  assert.deepEqual(
    across[0].runs.map(run => run.text),
    ["Frühjahrsmarkt", " – ", "was jetzt?"],
  );
  assert.deepEqual(across[1].runs, [{ text: "Zweiter", color: "#1f4d45" }, { text: " Absatz" }]);
  // Applying the base value removes the override again, and equal neighbours merge.
  const plainAgain = applyRunStyle(across, base, { p: 1, o: 0 }, { p: 1, o: 7 }, { color: base.color });
  assert.deepEqual(plainAgain[1].runs, [{ text: "Zweiter Absatz" }]);
  const styles = stylesInRange(bold, base, { p: 0, o: 10 }, { p: 0, o: 20 });
  assert.deepEqual(
    styles.map(style => style.weight),
    [700, 400],
  );
  assert.equal(
    stylesInRange(bold, base, { p: 0, o: 3 }, { p: 0, o: 3 })[0].weight,
    700,
    "caret takes the style before it",
  );
});

test("typing, line breaks and deleting keep paragraph settings and styles", () => {
  const start = [{ runs: [{ text: "Frist: " }, { text: "3 Wochen", weight: 700 }], list: "bullet" as const }];
  const typed = insertText(start, base, { p: 0, o: 15 }, "!");
  assert.deepEqual(typed.paragraphs[0].runs, [{ text: "Frist: " }, { text: "3 Wochen!", weight: 700 }]);
  const split = splitParagraph(typed.paragraphs, base, { p: 0, o: 7 });
  assert.equal(split.paragraphs.length, 2);
  assert.equal(split.paragraphs[1].list, "bullet");
  assert.deepEqual(split.caret, { p: 1, o: 0 });
  assert.equal(plainText(split.paragraphs), "Frist: \n3 Wochen!");
  const pasted = insertText(split.paragraphs, base, { p: 1, o: 0 }, "a\nb");
  assert.equal(plainText(pasted.paragraphs), "Frist: \na\nb3 Wochen!");
  assert.deepEqual(pasted.caret, { p: 2, o: 1 });
  const removed = deleteRange(pasted.paragraphs, base, { p: 0, o: 5 }, { p: 2, o: 1 });
  assert.equal(plainText(removed.paragraphs), "Frist3 Wochen!");
  assert.equal(removed.paragraphs.length, 1);
  const numbered = applyParagraphSettings(
    [{ runs: [{ text: "a" }] }, { runs: [{ text: "b" }] }, { runs: [{ text: "c" }] }],
    base,
    0,
    1,
    { list: "number" },
  );
  assert.deepEqual(listNumbers(numbered), [1, 2, undefined]);
});

test("changing a whole text box resets the overrides of the changed property", () => {
  const element: TextElement = {
    id: "x",
    type: "text",
    x: 0,
    y: 0,
    w: 50,
    h: 10,
    rotation: 0,
    opacity: 1,
    style: { ...base },
    paragraphs: [{ runs: [{ text: "a", size: 20, weight: 700 }, { text: "b" }] }],
  };
  const changed = setBaseStyle(element, { size: 14 });
  assert.equal(changed.style.size, 14);
  assert.deepEqual(changed.paragraphs[0].runs, [{ text: "a", weight: 700 }, { text: "b" }]);
  const scaled = scaleTextSizes(element, 2);
  assert.equal(scaled.style.size, 22);
  assert.equal(scaled.paragraphs[0].runs[0].size, 40);
});

test("text markup escapes content and marks lists", () => {
  const html = textHtml(
    {
      style: { ...base },
      paragraphs: [{ runs: [{ text: '<script>alert("x")</script> & Co.' }] }, { runs: [{ text: "" }], list: "number" }],
    },
    { markers: "inline" },
  );
  assert(!html.includes("<script>"));
  assert(html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co."));
  assert(html.includes('data-marker="1."'));
  assert(html.includes("<br>"), "empty paragraph keeps its line");
});

test("fonts resolve to embedded faces only", () => {
  assert.equal(nearestWeight("bodoni-moda", 600), 700);
  assert.equal(nearestWeight("manrope", 650), 600);
  assert.equal(nearestWeight("manrope", 700), 800);
  assert.deepEqual(
    resolveFace("manrope", 400, true),
    { font: "manrope", weight: 400, italic: false },
    "Manrope has no italic",
  );
  for (const face of allFaces())
    assert(
      existsSync(`src/assets/flyer-fonts/${face.font}-${face.weight}-${face.italic ? "italic" : "normal"}.ttf`),
      JSON.stringify(face),
    );
});

test("QR codes encode links, phone numbers and contact cards", () => {
  assert.equal(qrPayload({ kind: "url", url: "example.org" }), "https://example.org");
  assert.equal(qrPayload({ kind: "tel", number: "+49 000 12345-0" }), "tel:+49000123450");
  assert.equal(
    qrPayload({ kind: "email", address: "hallo@example.org", subject: "Termin & Frage" }),
    "mailto:hallo@example.org?subject=Termin%20%26%20Frage",
  );
  const card = qrPayload({
    kind: "vcard",
    name: "Rosa Beispiel",
    org: "Beispiel, Muster & Co. GmbH",
    phone: "+49 000 12345-20",
    city: "Musterstadt",
    postalCode: "00000",
    street: "Musterstraße 1",
  });
  assert.match(
    card,
    /^BEGIN:VCARD\r\nVERSION:3.0\r\nN:Beispiel;Rosa;;;\r\nFN:Rosa Beispiel\r\nORG:Beispiel\\, Muster & Co. GmbH\r\nTEL;TYPE=WORK,VOICE:\+490001234520\r\nADR;TYPE=WORK:;;Musterstraße 1;Musterstadt;;00000;\r\nEND:VCARD$/,
  );
  assert.equal(qrMatrix({ kind: "url", url: "" }), null);
  const matrix = qrMatrix({ kind: "url", url: "https://www.example.org" })!;
  assert(
    matrix.size >= 21 && matrix.dark(0, 0) && matrix.dark(6, 6) && !matrix.dark(7, 7),
    "finder pattern in the corner",
  );
  const path = qrPath(matrix);
  assert.equal(path.modules, matrix.size + 4);
  assert(path.d.startsWith("M"));
});
