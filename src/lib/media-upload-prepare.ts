/**
 * Prepares a picture in the browser for the media library, so that a photo straight from a phone or camera uploads:
 * the upload passes a Vercel Function (4.5 MB per request) and the server reads JPEG, PNG and WebP up to 4 MB.
 *
 * Every upload into the media library goes through prepareImageForUpload: the media manager and the picture choosers
 * of the inspectors (admin-app.tsx, media-manager.tsx), the picture dialog on the canvas (site/editing-fields.tsx) and
 * the Flyer Studio (flyers/image-picker.tsx). Editor code only: tests/public-bundle-boundaries.test.ts keeps it out of
 * the public page. The decisions live in media-upload-rules.ts.
 */
import {
  MEDIA_PREPARED_LIMIT,
  MEDIA_UPLOAD_LIMIT,
  MEDIA_UPLOAD_MESSAGES,
  declaredImageKind,
  hasTransparency,
  passesUnchanged,
  preparationAttempts,
  preparedType,
  serverTypeOf,
  sniffImageKind,
  targetSize,
  undecodableMessage,
  uploadProblem,
  type PreparedType,
} from "./media-upload-rules";

/** A problem with a text for the editor (German source text of the CMS, translated where it is shown). */
export class MediaPreparationError extends Error {}

/** Files this module has checked or made: a second call (media manager, then admin-app) returns them at once. */
const ready = new WeakSet<File>();

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

/** Opens the picture upright (EXIF orientation applied), or returns null where this browser cannot read it. */
async function decode(file: File): Promise<Decoded | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      if (bitmap.width && bitmap.height)
        return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
      bitmap.close();
    } catch {
      // Some browsers open through <img> what createImageBitmap refuses (very large photos, HEIC in Safari).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("empty");
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

const encode = (canvas: HTMLCanvasElement, type: PreparedType, quality?: number) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));

/** Draws, scales and encodes until the result fits; null when the canvas cannot do it. */
async function reduce(decoded: Decoded): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  const longEdge = Math.max(decoded.width, decoded.height);
  const draw = (edge: number) => {
    const size = targetSize(decoded.width, decoded.height, edge);
    if (canvas.width === size.width && canvas.height === size.height) return;
    canvas.width = size.width;
    canvas.height = size.height;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(decoded.source, 0, 0, size.width, size.height);
  };
  try {
    // A canvas that cannot write WebP answers with PNG: then transparency decides between PNG and JPEG.
    let type: PreparedType = "image/webp";
    let first = preparationAttempts(type, longEdge)[0];
    draw(first.edge);
    let blob = await encode(canvas, type, first.quality);
    if (blob?.type !== "image/webp") {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      type = preparedType({ webp: false, transparent: hasTransparency(pixels) });
      first = preparationAttempts(type, longEdge)[0];
      blob = await encode(canvas, type, first.quality);
    }
    for (const attempt of preparationAttempts(type, longEdge).slice(1)) {
      if (blob && blob.type === type && blob.size <= MEDIA_PREPARED_LIMIT) break;
      draw(attempt.edge);
      blob = await encode(canvas, type, attempt.quality);
    }
    return blob && blob.type === type && blob.size <= MEDIA_PREPARED_LIMIT ? blob : null;
  } finally {
    // Frees the pixel memory at once; phones keep few large canvases.
    canvas.width = canvas.height = 0;
  }
}

/** The file with the type its bytes show (a WebP saved as ".jpg" would fail the server check otherwise). */
function typed(file: File, type: string): File {
  return file.type === type ? file : new File([file], file.name, { type, lastModified: file.lastModified });
}

/**
 * Returns the file to send to the media library. A picture the server takes as it is (JPEG, PNG or WebP, at most
 * 4 MB and 2560 pixels) comes back unchanged. Everything else is opened, scaled to at most 2560 pixels and saved as
 * WebP (JPEG or, with transparency, PNG where the browser writes no WebP) below the server limit. The file keeps the
 * name the editor chose; the library shows it.
 *
 * Throws a MediaPreparationError with a plain text when the browser cannot open the picture.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (ready.has(file)) return file;
  try {
    let head = new Uint8Array();
    try {
      head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    } catch {
      // Unreadable start: name and type decide, opening the picture shows the rest.
    }
    const sniffed = sniffImageKind(head);
    const problem = uploadProblem(file, sniffed);
    if (problem) throw new MediaPreparationError(problem);
    const kind = sniffed ?? declaredImageKind(file);
    const type = serverTypeOf(sniffed);

    const decoded = await decode(file);
    if (!decoded) {
      // The server reads some files a browser does not: within its rules it decides.
      if (type && file.size <= MEDIA_UPLOAD_LIMIT) return keep(typed(file, type));
      throw new MediaPreparationError(undecodableMessage(kind));
    }
    try {
      if (type && passesUnchanged({ kind: sniffed, size: file.size, width: decoded.width, height: decoded.height }))
        return keep(typed(file, type));
      const blob = await reduce(decoded);
      if (!blob) throw new MediaPreparationError(MEDIA_UPLOAD_MESSAGES.notReduced);
      return keep(new File([blob], file.name, { type: blob.type, lastModified: file.lastModified }));
    } finally {
      decoded.close();
    }
  } catch (error) {
    if (error instanceof MediaPreparationError) throw error;
    // Out of memory or a canvas the browser refuses: never a raw error for the editor.
    throw new MediaPreparationError(MEDIA_UPLOAD_MESSAGES.notReduced);
  }
}

function keep(file: File): File {
  ready.add(file);
  return file;
}
