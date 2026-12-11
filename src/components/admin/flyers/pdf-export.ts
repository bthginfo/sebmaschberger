// PDF export in the browser: measures the text boxes, prepares every image at 300 dpi of its printed size and hands
// both to the pdf-lib renderer. Loaded on demand when someone downloads a PDF.

import { logoFile } from "@/lib/flyers/brand";
import { faceUrl, FLYER_FONTS, resolveFace, type FontFace } from "@/lib/flyers/fonts";
import { panelsFor } from "@/lib/flyers/formats";
import { bounds, visibleSource } from "@/lib/flyers/geometry";
import { loadGraphicCatalog } from "@/lib/flyers/graphics";
import {
  backgroundFrame,
  pdfFileName,
  renderFlyerPdf,
  usesBleed,
  type MeasuredText,
  type PreparedImage,
  type RenderOptions,
} from "@/lib/flyers/pdf-render";
import { qrMatrix } from "@/lib/flyers/qr";
import { resolveRun } from "@/lib/flyers/rich-text";
import type { FlyerDocument, FlyerElement, ImageCrop } from "@/lib/flyers/schema";
import { BLEED_MM, SAFE_MARGIN_MM, effectiveDpi, mmToPixels } from "@/lib/flyers/units";
import { measureTextElement, measurementHost } from "./measure";
import type { FlyerText } from "./i18n";
import { interpolateAdminMessage } from "@/lib/admin-i18n/locale";

export interface ExportIssue {
  panel: string;
  elementId?: string;
  message: string;
  severity: "warning" | "info";
}
export interface ExportResult {
  bytes: Uint8Array;
  fileName: string;
  issues: ExportIssue[];
  pages: number;
}

const MAX_EDGE = 4800;

async function imageBlob(src: string): Promise<Blob> {
  const direct = await fetch(src, { credentials: "same-origin" }).catch(() => null);
  if (direct?.ok) return direct.blob();
  if (src.startsWith("https://")) {
    const proxied = await fetch(`/api/admin/flyers/asset?src=${encodeURIComponent(src)}`, {
      credentials: "same-origin",
    });
    if (proxied.ok) return proxied.blob();
  }
  throw new Error("IMAGE");
}
type Source = { bitmap: CanvasImageSource & { width: number; height: number }; png: boolean; vector: boolean };
const bitmaps = new Map<string, Promise<Source>>();
/** SVG files (placeholders of the media library) are drawn through an image element, so the canvas renders them sharp at any size. */
async function decode(blob: Blob): Promise<Source> {
  if (blob.type === "image/svg+xml") {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return {
        bitmap: Object.assign(image, { width: image.naturalWidth, height: image.naturalHeight }),
        png: true,
        vector: true,
      };
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  }
  return { bitmap: await createImageBitmap(blob), png: blob.type === "image/png", vector: false };
}
function loadBitmap(src: string) {
  let entry = bitmaps.get(src);
  if (!entry) {
    entry = imageBlob(src).then(decode);
    entry.catch(() => bitmaps.delete(src));
    bitmaps.set(src, entry);
  }
  return entry;
}

function canvasBytes(canvas: HTMLCanvasElement, format: "jpg" | "png"): Promise<PreparedImage> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      async blob => {
        if (!blob) {
          reject(new Error("IMAGE"));
          return;
        }
        resolve({ bytes: new Uint8Array(await blob.arrayBuffer()), format });
      },
      format === "png" ? "image/png" : "image/jpeg",
      0.92,
    ),
  );
}

/** Crops an image to the visible part of its frame and resamples it to 300 dpi of the printed size. */
async function prepareImage(
  src: string,
  natural: { w: number; h: number },
  crop: ImageCrop,
  frame: { w: number; h: number },
  options: { white?: boolean; dpi?: number } = {},
): Promise<{ image: PreparedImage; dpi: number }> {
  const { bitmap, png, vector } = await loadBitmap(src);
  // Stored natural sizes may differ from the file (e.g. a replaced image); the crop works on the real pixels.
  const real = { w: bitmap.width, h: bitmap.height };
  void natural;
  const source = visibleSource(real, crop, frame);
  let width = mmToPixels(frame.w, options.dpi);
  let height = mmToPixels(frame.h, options.dpi);
  const shrink = Math.min(1, MAX_EDGE / Math.max(width, height));
  width = Math.max(1, Math.round(width * shrink));
  height = Math.max(1, Math.round(height * shrink));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  const transparent = png || Boolean(options.white);
  if (!transparent) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(bitmap, source.sx, source.sy, source.sw, source.sh, 0, 0, width, height);
  if (options.white) {
    context.globalCompositeOperation = "source-in";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  return {
    image: await canvasBytes(canvas, transparent ? "png" : "jpg"),
    dpi: vector ? Infinity : effectiveDpi(source.sw, frame.w),
  };
}

class FontLoadError extends Error {
  constructor(public font: string) {
    super("FONT");
  }
}
async function loadFontBytes(face: FontFace): Promise<Uint8Array> {
  const response = await fetch(faceUrl(face), { credentials: "same-origin" });
  if (!response.ok) throw new FontLoadError(FLYER_FONTS[face.font].label);
  return new Uint8Array(await response.arrayBuffer());
}

/** Makes sure every face used by the text boxes is loaded before measuring. */
async function loadFaces(doc: FlyerDocument) {
  const faces = new Map<string, FontFace>();
  for (const panel of doc.panels)
    for (const element of panel.elements)
      if (element.type === "text")
        for (const paragraph of element.paragraphs)
          for (const run of paragraph.runs) {
            const style = resolveRun(element.style, run);
            const face = resolveFace(style.font, style.weight, style.italic);
            faces.set(`${face.font}-${face.weight}-${face.italic}`, face);
          }
  await Promise.all(
    [...faces.values()].map(face =>
      document.fonts.load(`${face.italic ? "italic " : ""}${face.weight} 24px "${FLYER_FONTS[face.font].css}"`),
    ),
  );
  await document.fonts.ready;
}

/** Hints before printing: content outside the safe area, small or unreadable QR codes, blurry images. */
export function preflight(
  doc: FlyerDocument,
  measuredHeights: Record<string, number> = {},
  t: FlyerText = interpolateAdminMessage,
): ExportIssue[] {
  const issues: ExportIssue[] = [];
  const specs = panelsFor(doc.type, doc.orientation);
  for (const panel of doc.panels) {
    const spec = specs.find(entry => entry.id === panel.id)!;
    for (const element of panel.elements) {
      if (element.hidden) continue;
      const box = bounds({ ...element, h: measuredHeights[element.id] ?? element.h });
      const important =
        element.type === "text" || element.type === "qr" || element.type === "logo" || element.type === "icon";
      const outside =
        box.x < SAFE_MARGIN_MM - 0.05 ||
        box.y < SAFE_MARGIN_MM - 0.05 ||
        box.x + box.w > spec.width - SAFE_MARGIN_MM + 0.05 ||
        box.y + box.h > spec.height - SAFE_MARGIN_MM + 0.05;
      if (important && outside)
        issues.push({
          panel: panel.id,
          elementId: element.id,
          severity: "warning",
          message: t(marginMessage(element), { margin: SAFE_MARGIN_MM }),
        });
      if (element.type === "qr") {
        if (!qrMatrix(element.qr))
          issues.push({
            panel: panel.id,
            elementId: element.id,
            severity: "warning",
            message: t("Ein QR-Code hat noch keinen Inhalt."),
          });
        else if (Math.min(element.w, element.h) < 18)
          issues.push({
            panel: panel.id,
            elementId: element.id,
            severity: "warning",
            message: t("Ein QR-Code ist kleiner als 18 mm und lässt sich dann schlecht scannen."),
          });
      }
      if (
        element.type === "text" &&
        element.paragraphs.every(paragraph => paragraph.runs.every(run => !run.text.trim()))
      )
        issues.push({ panel: panel.id, elementId: element.id, severity: "info", message: t("Ein Textfeld ist leer.") });
    }
  }
  return issues;
}
function marginMessage(element: FlyerElement) {
  return element.type === "text"
    ? "Ein Text reicht in den Rand von {margin} mm. Bürodrucker und das Falzen können dort abschneiden."
    : element.type === "qr"
      ? "Ein QR-Code reicht in den Rand von {margin} mm. Bürodrucker und das Falzen können dort abschneiden."
      : element.type === "logo"
        ? "Das Logo reicht in den Rand von {margin} mm. Bürodrucker und das Falzen können dort abschneiden."
        : "Ein Symbol reicht in den Rand von {margin} mm. Bürodrucker und das Falzen können dort abschneiden.";
}

export async function exportFlyerPdf(
  name: string,
  doc: FlyerDocument,
  options: RenderOptions,
  author: string,
  onProgress?: (text: string) => void,
  text$: { t: FlyerText; language: "de" | "en" } = { t: interpolateAdminMessage, language: "de" },
): Promise<ExportResult> {
  const { t } = text$;
  try {
    return await exportPdf(name, doc, options, author, onProgress, text$);
  } catch (error) {
    if (error instanceof FontLoadError)
      throw new Error(t("Die Schrift {font} konnte nicht geladen werden.", { font: error.font }));
    if (error instanceof Error && error.message === "IMAGE")
      throw new Error(
        t("Ein Bild konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut."),
      );
    throw error;
  }
}
async function exportPdf(
  name: string,
  doc: FlyerDocument,
  options: RenderOptions,
  author: string,
  onProgress: ((text: string) => void) | undefined,
  { t, language }: { t: FlyerText; language: "de" | "en" },
): Promise<ExportResult> {
  onProgress?.(t("Schriften werden geladen …"));
  await loadFaces(doc);
  const host = measurementHost();
  const text: Record<string, MeasuredText> = {};
  const heights: Record<string, number> = {};
  try {
    for (const panel of doc.panels)
      for (const element of panel.elements)
        if (element.type === "text" && !element.hidden) {
          text[element.id] = measureTextElement(element, host);
          heights[element.id] = text[element.id].height;
        }
  } finally {
    host.remove();
  }
  const issues = preflight(doc, heights, t);
  // Graphics are vector paths from the catalog; one that is no longer in it is left out.
  const graphics = doc.panels.flatMap(panel =>
    panel.elements
      .filter(element => element.type === "graphic" && !element.hidden)
      .map(element => ({ panel: panel.id, element })),
  );
  if (graphics.length) {
    const catalog = await loadGraphicCatalog();
    for (const { panel, element } of graphics)
      if (element.type === "graphic" && !catalog.has(element.graphic))
        issues.push({
          panel,
          elementId: element.id,
          severity: "warning",
          message: t("Eine Grafik ist nicht mehr verfügbar und fehlt im PDF. Löschen oder ersetzen Sie sie."),
        });
  }
  onProgress?.(t("Bilder werden für den Druck vorbereitet …"));
  const images: Record<string, PreparedImage> = {};
  const specs = panelsFor(doc.type, doc.orientation);
  const bleed = usesBleed(options) ? BLEED_MM : 0;
  for (const panel of doc.panels) {
    const spec = specs.find(entry => entry.id === panel.id)!;
    if (panel.background.image) {
      const frame = backgroundFrame(spec, bleed);
      const { image, dpi } = await prepareImage(
        panel.background.image.src,
        panel.background.image.natural,
        panel.background.image.crop,
        frame,
      );
      images[`bg:${panel.id}`] = image;
      if (dpi < 150)
        issues.push({
          panel: panel.id,
          severity: "warning",
          message: t("Das Hintergrundbild hat gedruckt nur etwa {dpi} dpi und kann unscharf wirken.", {
            dpi: Math.round(dpi),
          }),
        });
    }
    for (const element of panel.elements) {
      if (element.hidden) continue;
      if (element.type === "image") {
        const { image, dpi } = await prepareImage(element.src, element.natural, element.crop, element);
        images[element.id] = image;
        if (dpi < 150)
          issues.push({
            panel: panel.id,
            elementId: element.id,
            severity: "warning",
            message: t(
              "Ein Bild hat gedruckt nur etwa {dpi} dpi und kann unscharf wirken. Verkleinern Sie es oder verwenden Sie eine größere Datei.",
              { dpi: Math.round(dpi) },
            ),
          });
      }
      if (element.type === "logo") {
        const file = logoFile(element.src, element.variant);
        const { image, dpi } = await prepareImage(file.src, element.natural, { zoom: 1, x: 0.5, y: 0.5 }, element, {
          white: file.recolor,
          dpi: 600,
        });
        images[element.id] = image;
        if (dpi < 150)
          issues.push({
            panel: panel.id,
            elementId: element.id,
            severity: "info",
            message: t(
              "Die Logodatei hat in dieser Größe etwa {dpi} dpi. Für gestochen scharfe Kanten hilft eine größere Logodatei unter „Design → Logo“.",
              { dpi: Math.round(dpi) },
            ),
          });
      }
    }
  }
  onProgress?.(t("PDF wird erstellt …"));
  const missing = new Map<string, Set<string>>();
  const bytes = await renderFlyerPdf({
    doc,
    title: name,
    author,
    language,
    options,
    text,
    images,
    loadFont: loadFontBytes,
    onMissingGlyphs: (font, characters) => {
      const set = missing.get(font) ?? new Set();
      characters.forEach(character => set.add(character));
      missing.set(font, set);
    },
  });
  for (const [font, characters] of missing)
    issues.push({
      panel: doc.panels[0].id,
      severity: "warning",
      message: t(
        "Die Schrift {font} enthält {characters} nicht; diese Zeichen fehlen im PDF. Wählen Sie eine andere Schrift oder ersetzen Sie die Zeichen.",
        {
          font,
          characters: [...characters]
            .slice(0, 6)
            .map(character => `„${character}“`)
            .join(", "),
        },
      ),
    });
  const pages =
    doc.type === "wickelfalz" || doc.type === "zickzack" || doc.type === "klappkarte" ? 2 : doc.panels.length;
  return { bytes, fileName: pdfFileName(name), issues, pages };
}

export function downloadBytes(bytes: Uint8Array, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
