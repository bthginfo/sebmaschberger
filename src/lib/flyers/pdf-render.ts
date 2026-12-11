// PDF renderer of the Flyer Studio (pdf-lib). Runs in the browser at export time and in Node for the tests.
// Text is drawn as real text with embedded font subsets, at the line breaks and word positions measured in the editor;
// glyph kerning comes from the font (TJ adjustments), so words keep the width the editor showed.

import fontkit from "@pdf-lib/fontkit";
import {
  LineCapStyle,
  LineJoinStyle,
  PDFArray,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  rgb,
  appendBezierCurve,
  beginText,
  clip,
  closePath,
  concatTransformationMatrix,
  drawObject,
  drawSvgPath,
  endPath,
  endText,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setCharacterSpacing,
  setFillingRgbColor,
  setFontAndSize,
  setGraphicsState,
  setLineJoin,
  setTextMatrix,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type PDFRef,
} from "pdf-lib";
import { faceKey, resolveFace, type FontFace } from "./fonts";
import { imposition, panelsFor, type PanelSpec } from "./formats";
import { artBounds, graphicParts, loadGraphicCatalog, type GraphicCatalog, type GraphicPart } from "./graphics";
import { flyerIcon } from "./icons";
import { num, rectPath } from "./paths";
import { qrMatrix, qrPath } from "./qr";
import { MITER_LIMIT, shapeParts } from "./shapes";
import type { RunStyle } from "./rich-text";
import type { FlyerDocument, FlyerElement, FlyerPanel, GraphicElement } from "./schema";
import { BLEED_MM, PT_PER_MM, ptToMm } from "./units";

const K = PT_PER_MM;

/** A word (or other run of non-space characters) at the position the editor measured. Millimetres, box-local. */
export interface MeasuredChunk {
  text: string;
  x: number;
  baseline: number;
  style: RunStyle;
}
export interface MeasuredDecoration {
  x1: number;
  x2: number;
  baseline: number;
  style: RunStyle;
}
export interface MeasuredText {
  chunks: MeasuredChunk[];
  underlines: MeasuredDecoration[];
  height: number;
  lines: number;
}
export interface PreparedImage {
  bytes: Uint8Array;
  format: "jpg" | "png";
}

export interface RenderOptions {
  cropMarks?: boolean;
  nUp?: boolean;
}
export interface RenderInput {
  doc: FlyerDocument;
  title: string;
  author: string;
  /** Document language for the PDF metadata. */
  language?: "de" | "en";
  options: RenderOptions;
  /** Measured text boxes by element id. */
  text: Record<string, MeasuredText>;
  /** Cropped, print-ready images by element id, and backgrounds as "bg:<panel id>". */
  images: Record<string, PreparedImage>;
  loadFont: (face: FontFace) => Promise<Uint8Array>;
  /** Characters a chosen font cannot draw (they would print as empty boxes), reported once per font. */
  onMissingGlyphs?: (font: string, characters: string[]) => void;
}

/** Ligatures stay off in the editor and here, kerning stays on in both, so glyphs and widths agree. */
export const PDF_FONT_FEATURES = { liga: false, clig: false, calt: false, dlig: false, hlig: false, rlig: false };

/** Panel area that the background covers: the panel plus bleed on trimmed outer edges. */
export function backgroundFrame(panel: PanelSpec, bleed: number) {
  const left = panel.edges.left === "trim" ? bleed : 0;
  const right = panel.edges.right === "trim" ? bleed : 0;
  return { x: -left, y: -bleed, w: panel.width + left + right, h: panel.height + 2 * bleed };
}
export const usesBleed = (options: RenderOptions) => Boolean(options.cropMarks && !options.nUp);

const hex = (value: string) => {
  const n = parseInt(value.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
};
const color = (value: string) => rgb(...hex(value));

type FontkitFont = {
  hasGlyphForCodePoint: (codePoint: number) => boolean;
  familyName?: string;
  unitsPerEm: number;
  underlinePosition: number;
  underlineThickness: number;
  layout: (
    text: string,
    features?: object,
  ) => { glyphs: { advanceWidth: number }[]; positions: { xAdvance: number }[] };
};

class Renderer {
  private fonts = new Map<string, Promise<PDFFont>>();
  private images = new Map<string, PDFImage>();
  private states = new WeakMap<PDFPage, Map<string, PDFName>>();
  private alphaStates = new Map<string, PDFRef>();
  /** The graphics catalog, loaded before the first page when the document has graphics. */
  graphics: GraphicCatalog | null = null;
  constructor(
    private pdf: PDFDocument,
    private input: RenderInput,
  ) {}

  font(style: Pick<RunStyle, "font" | "weight" | "italic">): Promise<PDFFont> {
    const face = resolveFace(style.font, style.weight, style.italic);
    const key = faceKey(face);
    let font = this.fonts.get(key);
    if (!font) {
      font = this.input
        .loadFont(face)
        .then(bytes => this.pdf.embedFont(bytes, { subset: true, features: PDF_FONT_FEATURES }));
      this.fonts.set(key, font);
    }
    return font;
  }
  async image(key: string): Promise<PDFImage | null> {
    const prepared = this.input.images[key];
    if (!prepared) return null;
    let image = this.images.get(key);
    if (!image) {
      image =
        prepared.format === "png" ? await this.pdf.embedPng(prepared.bytes) : await this.pdf.embedJpg(prepared.bytes);
      this.images.set(key, image);
    }
    return image;
  }
  /** Opacity as an ExtGState of the page. */
  opacity(page: PDFPage, value: number): PDFName | null {
    if (value >= 0.999) return null;
    const key = String(Math.round(value * 1000));
    let states = this.states.get(page);
    if (!states) {
      states = new Map();
      this.states.set(page, states);
    }
    let state = states.get(key);
    if (!state) {
      const dict = this.pdf.context.obj({ Type: "ExtGState", ca: Number(key) / 1000, CA: Number(key) / 1000 });
      state = page.node.newExtGState("GS", this.pdf.context.register(dict));
      states.set(key, state);
    }
    return state;
  }

  async page(layout: ReturnType<typeof imposition>[number], panels: FlyerPanel[], specs: PanelSpec[]) {
    const page = this.pdf.addPage([layout.width * K, layout.height * K]);
    const height = layout.height;
    if (this.input.options.cropMarks && !this.input.options.nUp) {
      page.setTrimBox(
        layout.trim.x * K,
        (height - layout.trim.y - layout.trim.height) * K,
        layout.trim.width * K,
        layout.trim.height * K,
      );
      page.setBleedBox(
        layout.bleed.x * K,
        (height - layout.bleed.y - layout.bleed.height) * K,
        layout.bleed.width * K,
        layout.bleed.height * K,
      );
    }
    for (const placement of layout.placements) {
      const panel = panels.find(entry => entry.id === placement.panel)!;
      const spec = specs.find(entry => entry.id === placement.panel)!;
      // Panel origin (top-left of the trimmed panel) in PDF space, y pointing down in millimetres.
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(K, 0, 0, -K, placement.x * K, (height - placement.y) * K),
      );
      // Clip to the panel and its bleed.
      const clipRect = {
        x: placement.clip.x - placement.x,
        y: placement.clip.y - placement.y,
        w: placement.clip.width,
        h: placement.clip.height,
      };
      page.pushOperators(
        moveTo(clipRect.x, clipRect.y),
        lineTo(clipRect.x + clipRect.w, clipRect.y),
        lineTo(clipRect.x + clipRect.w, clipRect.y + clipRect.h),
        lineTo(clipRect.x, clipRect.y + clipRect.h),
        closePath(),
        clip(),
        endPath(),
      );
      await this.panel(page, panel, spec);
      page.pushOperators(popGraphicsState());
    }
    for (const mark of layout.marks) {
      page.drawLine({
        start: { x: mark.x1 * K, y: (height - mark.y1) * K },
        end: { x: mark.x2 * K, y: (height - mark.y2) * K },
        thickness: 0.25,
        color: rgb(0, 0, 0),
        dashArray: mark.kind === "fold" ? [2, 1.5] : undefined,
      });
    }
  }

  /** Draws a panel in its own coordinate system: millimetres, origin top-left, y down. */
  private async panel(page: PDFPage, panel: FlyerPanel, spec: PanelSpec) {
    const bleed = usesBleed(this.input.options) ? BLEED_MM : 0;
    const frame = backgroundFrame(spec, bleed);
    this.fillPath(page, rectPath(frame.x, frame.y, frame.w, frame.h, 0), panel.background.color);
    if (panel.background.image) {
      const image = await this.image(`bg:${panel.id}`);
      if (image)
        this.withState(page, panel.background.image.opacity, () =>
          this.drawImageBox(page, image, frame.x, frame.y, frame.w, frame.h),
        );
    }
    for (const element of panel.elements) if (!element.hidden) await this.element(page, element);
  }

  private withState(page: PDFPage, opacity: number, draw: () => void) {
    page.pushOperators(pushGraphicsState());
    const state = this.opacity(page, opacity);
    if (state) page.pushOperators(setGraphicsState(state));
    draw();
    page.pushOperators(popGraphicsState());
  }
  /** Images are drawn upside down into the y-down system, hence the flip around the image's own middle. */
  private drawImageBox(page: PDFPage, image: PDFImage, x: number, y: number, w: number, h: number) {
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, -h, x, y + h));
    page.drawImage(image, { x: 0, y: 0, width: 1, height: 1 });
    page.pushOperators(popGraphicsState());
  }
  private fillPath(
    page: PDFPage,
    d: string,
    fill: string | null,
    stroke?: { color: string; width: number; dash?: number[]; cap?: LineCapStyle; join?: LineJoinStyle },
  ) {
    // drawSvgPath flips y once more; scale −1 on y keeps our y-down coordinates.
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, -1, 0, 0));
    if (stroke?.join !== undefined)
      page.pushOperators(
        setLineJoin(stroke.join),
        PDFOperator.of(PDFOperatorNames.SetLineMiterLimit, [PDFNumber.of(MITER_LIMIT)]),
      );
    page.drawSvgPath(d, {
      x: 0,
      y: 0,
      scale: 1,
      ...(fill ? { color: color(fill) } : {}),
      ...(stroke && stroke.width > 0
        ? {
            borderColor: color(stroke.color),
            borderWidth: stroke.width,
            borderDashArray: stroke.dash,
            borderLineCap: stroke.cap ?? LineCapStyle.Butt,
          }
        : { borderWidth: 0 }),
    });
    page.pushOperators(popGraphicsState());
  }

  /** An ExtGState object with fill and stroke opacity, shared by every page and graphic that needs it. */
  private alphaState(value: number): PDFRef {
    const key = String(Math.round(value * 1000));
    let ref = this.alphaStates.get(key);
    if (!ref) {
      ref = this.pdf.context.register(
        this.pdf.context.obj({ Type: "ExtGState", ca: Number(key) / 1000, CA: Number(key) / 1000 }),
      );
      this.alphaStates.set(key, ref);
    }
    return ref;
  }

  /**
   * A graphic: its parts as vector paths, each in its colour, filled or stroked, with its own opacity. With an opacity
   * of the whole element below 100 % and several parts, the parts are drawn into a transparency group that is then
   * drawn with that opacity, like the editor fades the graphic as one picture (overlapping parts do not shine through
   * each other more than on screen).
   */
  private graphic(page: PDFPage, element: GraphicElement) {
    const def = this.graphics?.get(element.graphic);
    if (!def) return;
    const art = graphicParts(element, def);
    if (!art.parts.length) return;
    const group = element.opacity < 0.999 && art.parts.length > 1;
    const resources = new Map<string, PDFRef>();
    const stateName = (alpha: number): PDFName | null => {
      const value = group ? alpha : alpha * element.opacity;
      if (value >= 0.999) return null;
      if (!group) return this.opacity(page, value);
      const name = `GA${Math.round(value * 1000)}`;
      resources.set(name, this.alphaState(value));
      return PDFName.of(name);
    };
    const operators: PDFOperator[] = [];
    if (art.clip)
      operators.push(
        moveTo(0, 0),
        lineTo(element.w, 0),
        lineTo(element.w, element.h),
        lineTo(0, element.h),
        closePath(),
        clip(),
        endPath(),
      );
    for (const part of art.parts) operators.push(...graphicPartOperators(part, stateName(part.alpha)));
    if (!group) {
      page.pushOperators(pushGraphicsState(), ...operators, popGraphicsState());
      return;
    }
    const box = artBounds(art) ?? { x: 0, y: 0, w: element.w, h: element.h };
    const form = this.pdf.context.formXObject(operators, {
      BBox: [box.x - 1, box.y - 1, box.x + box.w + 1, box.y + box.h + 1],
      Group: { S: "Transparency" },
      Resources: { ExtGState: Object.fromEntries(resources) },
    });
    const name = page.node.newXObject("Graphic", this.pdf.context.register(form));
    page.pushOperators(pushGraphicsState());
    const state = this.opacity(page, element.opacity);
    if (state) page.pushOperators(setGraphicsState(state));
    page.pushOperators(drawObject(name), popGraphicsState());
  }

  private async element(page: PDFPage, element: FlyerElement) {
    const angle = (element.rotation * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const cx = element.x + element.w / 2;
    const cy = element.y + element.h / 2;
    // Rotate around the centre (clockwise in the y-down system), then move the origin to the element's top-left.
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(cos, sin, -sin, cos, cx, cy),
      concatTransformationMatrix(1, 0, 0, 1, -element.w / 2, -element.h / 2),
    );
    if (element.type === "graphic") {
      this.graphic(page, element);
      page.pushOperators(popGraphicsState());
      return;
    }
    const state = this.opacity(page, element.opacity);
    if (state) page.pushOperators(setGraphicsState(state));
    switch (element.type) {
      case "shape": {
        // Areas, lines, curves and arrowheads stay vector paths, with the same outlines as in the editor.
        for (const part of shapeParts(element)) {
          if (!part.fill && !part.stroke) continue;
          this.fillPath(
            page,
            part.d,
            part.fill,
            part.stroke
              ? {
                  color: part.stroke,
                  width: part.width,
                  dash: part.dash,
                  cap: part.cap === "round" ? LineCapStyle.Round : LineCapStyle.Butt,
                  join: part.join === "round" ? LineJoinStyle.Round : LineJoinStyle.Miter,
                }
              : undefined,
          );
        }
        break;
      }
      case "image":
      case "logo": {
        const image = await this.image(element.id);
        if (!image) break;
        const radius = element.type === "image" ? Math.min(element.radius, element.w / 2, element.h / 2) : 0;
        page.pushOperators(pushGraphicsState());
        if (radius > 0) {
          page.pushOperators(...roundedRectOperators(0, 0, element.w, element.h, radius), clip(), endPath());
        }
        this.drawImageBox(page, image, 0, 0, element.w, element.h);
        page.pushOperators(popGraphicsState());
        break;
      }
      case "qr": {
        if (element.background) this.fillPath(page, rectPath(0, 0, element.w, element.h, 0), element.background);
        const matrix = qrMatrix(element.qr);
        if (matrix) {
          const size = Math.min(element.w, element.h);
          const path = qrPath(matrix);
          page.pushOperators(
            pushGraphicsState(),
            concatTransformationMatrix(size, 0, 0, size, (element.w - size) / 2, (element.h - size) / 2),
          );
          this.fillPath(page, path.d, element.color);
          page.pushOperators(popGraphicsState());
        }
        break;
      }
      case "icon": {
        const icon = flyerIcon(element.icon);
        if (icon) {
          const size = Math.min(element.w, element.h);
          const unit = size / 24;
          page.pushOperators(
            pushGraphicsState(),
            concatTransformationMatrix(unit, 0, 0, unit, (element.w - size) / 2, (element.h - size) / 2),
            setLineJoin(LineJoinStyle.Round),
          );
          for (const d of icon.paths)
            this.fillPath(page, d, null, { color: element.color, width: element.strokeWidth, cap: LineCapStyle.Round });
          page.pushOperators(popGraphicsState());
        }
        break;
      }
      case "text":
        await this.text(page, element.id);
        break;
    }
    page.pushOperators(popGraphicsState());
  }

  private async text(page: PDFPage, id: string) {
    const measured = this.input.text[id];
    if (!measured) throw new Error(`Für ein Textfeld fehlt die Messung (${id}).`);
    for (const chunk of measured.chunks) {
      const text = chunk.text.replace(/­/g, "").replace(/[​‌‍﻿]/g, "");
      if (!text) continue;
      const font = await this.font(chunk.style);
      const fontkitFont = (font as unknown as { embedder: { font: FontkitFont } }).embedder.font;
      const missing = [
        ...new Set(Array.from(text).filter(character => !fontkitFont.hasGlyphForCodePoint(character.codePointAt(0)!))),
      ];
      if (missing.length) this.input.onMissingGlyphs?.(fontkitFont.familyName ?? chunk.style.font, missing);
      const run = fontkitFont.layout(text, PDF_FONT_FEATURES);
      const encoded = font.encodeText(text).asString();
      const codes = encoded.match(/.{4}/g) ?? [];
      const array = PDFArray.withContext(this.pdf.context);
      codes.forEach((code, index) => {
        array.push(PDFHexString.of(code));
        const glyph = run.glyphs[index];
        const position = run.positions[index];
        const adjust =
          glyph && position ? ((position.xAdvance - glyph.advanceWidth) * 1000) / fontkitFont.unitsPerEm : 0;
        if (Math.abs(adjust) > 0.01 && index < codes.length - 1) array.push(PDFNumber.of(-num(adjust)));
      });
      const key = page.node.newFontDictionary(font.name, font.ref);
      const [r, g, b] = hex(chunk.style.color);
      const sizePt = chunk.style.size;
      // Text space: 1 unit = 1 pt; the panel system is mm with y down, so scale by 1/K and flip.
      page.pushOperators(
        beginText(),
        setFillingRgbColor(r, g, b),
        setFontAndSize(key, sizePt),
        setCharacterSpacing(num((sizePt * chunk.style.tracking) / 1000)),
        setTextMatrix(1 / K, 0, 0, -1 / K, num(chunk.x), num(chunk.baseline)),
        PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [array]),
        endText(),
      );
    }
    for (const line of measured.underlines) {
      const font = await this.font(line.style);
      const fontkitFont = (font as unknown as { embedder: { font: FontkitFont } }).embedder.font;
      const size = ptToMm(line.style.size);
      const thickness = Math.max(0.12, (fontkitFont.underlineThickness / fontkitFont.unitsPerEm) * size);
      const offset = (-fontkitFont.underlinePosition / fontkitFont.unitsPerEm) * size;
      this.fillPath(
        page,
        rectPath(line.x1, line.baseline + offset - thickness / 2, line.x2 - line.x1, thickness, 0),
        line.style.color,
      );
    }
  }
}

/** Operators that draw one part of a graphic in the y-down millimetre system of its element. */
function graphicPartOperators(part: GraphicPart, state: PDFName | null): PDFOperator[] {
  return [
    pushGraphicsState(),
    ...(state ? [setGraphicsState(state)] : []),
    // drawSvgPath flips y once more; scale −1 on y keeps our y-down coordinates.
    concatTransformationMatrix(1, 0, 0, -1, 0, 0),
    setLineJoin(part.join === "round" ? LineJoinStyle.Round : LineJoinStyle.Miter),
    PDFOperator.of(PDFOperatorNames.SetLineMiterLimit, [PDFNumber.of(MITER_LIMIT)]),
    ...drawSvgPath(part.d, {
      x: 0,
      y: 0,
      scale: 1,
      color: part.fill ? color(part.fill) : undefined,
      borderColor: part.stroke ? color(part.stroke) : undefined,
      borderWidth: part.stroke ? part.width : 0,
      borderLineCap: part.cap === "round" ? LineCapStyle.Round : LineCapStyle.Butt,
    }),
    popGraphicsState(),
  ];
}

function roundedRectOperators(x: number, y: number, w: number, h: number, r: number): PDFOperator[] {
  const c = r * 0.5523;
  return [
    moveTo(x + r, y),
    lineTo(x + w - r, y),
    appendBezierCurve(x + w - r + c, y, x + w, y + r - c, x + w, y + r),
    lineTo(x + w, y + h - r),
    appendBezierCurve(x + w, y + h - r + c, x + w - r + c, y + h, x + w - r, y + h),
    lineTo(x + r, y + h),
    appendBezierCurve(x + r - c, y + h, x, y + h - r + c, x, y + h - r),
    lineTo(x, y + r),
    appendBezierCurve(x, y + r - c, x + r - c, y, x + r, y),
    closePath(),
  ];
}

/** Builds the PDF: one page per printed sheet side, panels placed for duplex printing. */
export async function renderFlyerPdf(input: RenderInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(input.title);
  pdf.setAuthor(input.author);
  pdf.setCreator("Flyer Studio");
  pdf.setProducer("Flyer Studio (pdf-lib)");
  pdf.setLanguage(input.language === "en" ? "en-GB" : "de-DE");
  const at = new Date();
  pdf.setCreationDate(at);
  pdf.setModificationDate(at);
  const renderer = new Renderer(pdf, input);
  if (input.doc.panels.some(panel => panel.elements.some(element => element.type === "graphic" && !element.hidden)))
    renderer.graphics = await loadGraphicCatalog();
  const specs = panelsFor(input.doc.type, input.doc.orientation);
  for (const layout of imposition(input.doc.type, {
    orientation: input.doc.orientation,
    nUp: input.options.nUp,
    cropMarks: input.options.cropMarks,
  })) {
    await renderer.page(layout, input.doc.panels, specs);
  }
  return pdf.save({ useObjectStreams: true });
}

/** File name from the project name: ASCII, hyphens, ".pdf". */
export function pdfFileName(name: string): string {
  const base = name
    .trim()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae")
    .replace(/Ö/g, "Oe")
    .replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "Flyer"}.pdf`;
}
