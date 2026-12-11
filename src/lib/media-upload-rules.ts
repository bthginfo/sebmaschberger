/**
 * Upload rules of the editor media library.
 *
 * The server accepts MEDIA_UPLOAD_TYPES up to MEDIA_UPLOAD_LIMIT (media-operations.ts) and stays the authority. The
 * browser prepares a picture before the transfer (media-upload-prepare.ts): photos straight from a phone or camera are
 * larger than the limit or arrive as HEIC or AVIF. This file holds the decisions of that step without any DOM, so
 * they are tested in Node (tests/media-upload-prepare.test.ts).
 */
export const MEDIA_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MEDIA_UPLOAD_LIMIT = 4 * 1024 * 1024;
/** The server stores at most this long edge, so the browser never sends more. */
export const MEDIA_MAX_EDGE = 2560;
/** A prepared picture stays this far below the server limit, with room for the form around it. */
export const MEDIA_PREPARED_LIMIT = 3.5 * 1024 * 1024;
/** Larger sources are not opened: decoding them can end the tab on a phone. */
export const MEDIA_SOURCE_LIMIT = 64 * 1024 * 1024;
/** What the file dialogs offer. HEIC and AVIF are named with their endings, because not every system knows their type. */
export const MEDIA_UPLOAD_ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.avif,.heic,.heif";

export type ImageKind = "jpeg" | "png" | "webp" | "avif" | "heic";
export type PreparedType = "image/webp" | "image/jpeg" | "image/png";

export const MEDIA_UPLOAD_MESSAGES = {
  unsupported: "Dieses Format wird nicht unterstützt. Bitte wählen Sie ein Foto als JPG, PNG, WebP, AVIF oder HEIC.",
  empty: "Diese Datei ist leer. Bitte wählen Sie ein anderes Bild.",
  sourceTooLarge:
    "Die Datei ist größer als 64 MB. Bitte exportieren Sie das Foto in kleinerer Größe als JPG und laden Sie es dann hoch.",
  heic: "Dieser Browser kann HEIC-Fotos nicht öffnen. Bitte exportieren Sie das Foto als JPG und laden Sie es dann hoch, oder verwenden Sie Safari.",
  avif: "Dieser Browser kann AVIF-Bilder nicht öffnen. Bitte speichern Sie das Bild als JPG oder PNG und laden Sie es dann hoch.",
  unreadable:
    "Dieses Bild lässt sich nicht öffnen. Die Datei ist möglicherweise beschädigt. Bitte speichern Sie das Bild erneut als JPG und laden Sie es dann hoch.",
  notReduced:
    "Dieses Bild konnte nicht für das Hochladen verkleinert werden. Bitte exportieren Sie es als JPG mit höchstens 4 MB und laden Sie es dann hoch.",
} as const;

const kindOfType: Record<string, ImageKind> = {
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/pjpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/heif": "heic",
  "image/heic-sequence": "heic",
  "image/heif-sequence": "heic",
};
const kindOfEnding: Record<string, ImageKind> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  jpe: "jpeg",
  jfif: "jpeg",
  png: "png",
  webp: "webp",
  avif: "avif",
  heic: "heic",
  heif: "heic",
  hif: "heic",
};
const serverType: Partial<Record<ImageKind, (typeof MEDIA_UPLOAD_TYPES)[number]>> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** The format a file claims: its type, or its ending where the system reports no type (HEIC on Windows and Linux). */
export function declaredImageKind(file: { name?: string; type?: string }): ImageKind | undefined {
  const type = (file.type || "").toLowerCase();
  if (type && type !== "application/octet-stream") return kindOfType[type];
  const ending = /\.([a-z\d]+)$/i.exec(file.name || "")?.[1].toLowerCase();
  return ending ? kindOfEnding[ending] : undefined;
}

/** The format the first bytes of a file show (at least 12, better 64). A photo saved under the wrong ending is common. */
export function sniffImageKind(head: Uint8Array): ImageKind | undefined {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (head.length >= 8 && ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (head.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (head.length >= 12 && ascii(4, 8) === "ftyp") {
    // ISO media file: the major brand, then (after the minor version) the compatible brands.
    const size = ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
    const brands = [ascii(8, 12)];
    for (let at = 16; at + 4 <= Math.min(head.length, size || head.length); at += 4) brands.push(ascii(at, at + 4));
    if (brands.some(brand => brand === "avif" || brand === "avis")) return "avif";
    if (brands.some(brand => /^(heic|heix|heim|heis|hevc|hevx|hevm|hevs|mif1|msf1)$/.test(brand))) return "heic";
  }
  return undefined;
}

/** The server type of a format, or undefined where the browser has to convert first. */
export const serverTypeOf = (kind: ImageKind | undefined) => (kind ? serverType[kind] : undefined);

/**
 * Explains before any work why a file cannot be uploaded (undefined when it can). `sniffed` is the format its first
 * bytes show; it counts more than name and type.
 */
export function uploadProblem(
  file: { name?: string; type?: string; size: number },
  sniffed?: ImageKind,
): string | undefined {
  if (!file.size) return MEDIA_UPLOAD_MESSAGES.empty;
  if (!sniffed && !declaredImageKind(file)) return MEDIA_UPLOAD_MESSAGES.unsupported;
  if (file.size > MEDIA_SOURCE_LIMIT) return MEDIA_UPLOAD_MESSAGES.sourceTooLarge;
  return undefined;
}

/** What to tell an editor whose browser cannot open a picture of this format. */
export function undecodableMessage(kind: ImageKind | undefined): string {
  return kind === "heic"
    ? MEDIA_UPLOAD_MESSAGES.heic
    : kind === "avif"
      ? MEDIA_UPLOAD_MESSAGES.avif
      : MEDIA_UPLOAD_MESSAGES.unreadable;
}

/**
 * True when the file goes to the server as it is: a format the server reads (by its bytes, not its name), within the
 * byte limit and not larger in pixels than the server keeps.
 */
export function passesUnchanged(source: { kind: ImageKind | undefined; size: number; width: number; height: number }) {
  return (
    Boolean(serverTypeOf(source.kind)) &&
    source.size > 0 &&
    source.size <= MEDIA_UPLOAD_LIMIT &&
    Math.max(source.width, source.height) <= MEDIA_MAX_EDGE
  );
}

/** The pixel size for a long edge of at most `edge`: same proportions, never enlarged, at least one pixel. */
export function targetSize(width: number, height: number, edge = MEDIA_MAX_EDGE): { width: number; height: number } {
  const factor = Math.min(1, edge / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) };
}

/**
 * The format a prepared picture is sent in: WebP where the browser's canvas writes it (it keeps transparency). Safari
 * does not; there a picture with transparent parts stays PNG, so it never gets a black background, and a photo becomes
 * JPEG.
 */
export function preparedType(browser: { webp: boolean; transparent: boolean }): PreparedType {
  return browser.webp ? "image/webp" : browser.transparent ? "image/png" : "image/jpeg";
}

/** True when any pixel of RGBA data lets the background through. */
export function hasTransparency(rgba: ArrayLike<number>): boolean {
  for (let index = 3; index < rgba.length; index += 4) if (rgba[index] < 255) return true;
  return false;
}

export interface PreparationAttempt {
  /** Long edge in pixels. */
  edge: number;
  /** Encoder quality from 0 to 1; PNG has none. */
  quality?: number;
}

const lossySteps: [edge: number, quality: number][] = [
  [MEDIA_MAX_EDGE, 0.9],
  [MEDIA_MAX_EDGE, 0.82],
  [MEDIA_MAX_EDGE, 0.74],
  [2048, 0.8],
  [2048, 0.7],
  [1600, 0.74],
  [1280, 0.7],
  [1024, 0.64],
];
const losslessEdges = [MEDIA_MAX_EDGE, 2048, 1600, 1280, 1024, 800, 640];

/**
 * The attempts in order, until one result fits MEDIA_PREPARED_LIMIT: first less quality at full size, then fewer
 * pixels. PNG can only lose pixels. A picture smaller than a step is never enlarged, so equal attempts are dropped.
 */
export function preparationAttempts(type: PreparedType, longEdge: number): PreparationAttempt[] {
  const steps: PreparationAttempt[] =
    type === "image/png"
      ? losslessEdges.map(edge => ({ edge }))
      : lossySteps.map(([edge, quality]) => ({ edge, quality }));
  const attempts: PreparationAttempt[] = [];
  for (const step of steps) {
    const attempt = { ...step, edge: Math.max(1, Math.min(step.edge, Math.round(longEdge))) };
    const last = attempts.at(-1);
    // Fewer pixels at a higher quality than before would not get smaller for certain: keep the lower quality.
    if (last && last.edge === attempt.edge && (last.quality ?? 1) <= (attempt.quality ?? 1)) continue;
    attempts.push(attempt);
  }
  return attempts;
}
