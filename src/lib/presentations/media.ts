import "server-only";
import { readFile, realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import sharp from "sharp";
import { AppError, listMedia } from "../db";
import { LOCAL_MEDIA_PREFIX, readLocalMedia } from "../local-media";

// Files of the website's media library for the Presentation Studio: the logo of the brand package and pictures a person
// picks for a slide. Only addresses of this website are read (local media, files in public/, its own Blob store); the
// studio itself loads nothing from outside its document, so everything leaves here as a data: URL.

const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const publicFile = /^\/(?:media|placeholders|assets)\/[a-zA-Z0-9_./-]+\.(?:svg|png|jpe?g|webp)$/;
const typeOf = (name: string) =>
  (
    ({ svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" }) as Record<
      string,
      string
    >
  )[name.split(".").pop()!.toLowerCase()] ?? "";

async function bounded(response: Response): Promise<Buffer> {
  if (Number(response.headers.get("content-length") || 0) > MAX_SOURCE_BYTES)
    throw new AppError("Das Bild ist zu groß.", 413);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_SOURCE_BYTES) throw new AppError("Das Bild ist zu groß.", 413);
  return bytes;
}

/** Bytes of a media library address of this website, or null. */
export async function mediaBytes(url: string): Promise<{ type: string; bytes: Buffer } | null> {
  if (!url || url.length > 2000) return null;
  if (url.startsWith(LOCAL_MEDIA_PREFIX)) {
    const bytes = await readLocalMedia(url.slice(LOCAL_MEDIA_PREFIX.length));
    return bytes ? { type: "image/webp", bytes } : null;
  }
  if (publicFile.test(url) && !url.includes("..")) {
    try {
      const base = await realpath(resolve(/* turbopackIgnore: true */ process.cwd(), "public"));
      const file = await realpath(resolve(base, url.slice(1)));
      if (!file.startsWith(base + sep)) return null;
      const bytes = await readFile(file);
      return bytes.length <= MAX_SOURCE_BYTES ? { type: typeOf(file), bytes } : null;
    } catch {
      return null;
    }
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    !parsed.hostname.endsWith(".public.blob.vercel-storage.com")
  )
    return null;
  const response = await fetch(parsed, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!response?.ok) return null;
  const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!/^image\/(?:png|jpeg|webp|svg\+xml)$/.test(type)) return null;
  return { type, bytes: await bounded(response) };
}

const svgSafe = (bytes: Buffer) => !/<script|\son[a-z]+\s*=|javascript:|<foreignObject/i.test(bytes.toString("utf8"));

/** A picture of the media library, ready for a slide: at most 2400 px, WebP (photos) or PNG (with transparency kept). */
export async function pickedMedia(src: string): Promise<{ data: string; alt: string }> {
  const asset = (await listMedia()).find(item => item.url === src);
  if (!asset) throw new AppError("Dieses Bild gehört nicht zur Medienbibliothek dieser Website.", 404);
  const file = await mediaBytes(asset.url);
  if (!file) throw new AppError("Das Bild konnte nicht geladen werden. Bitte erneut versuchen.", 502);
  const alt = String((asset as { alt?: string }).alt ?? "").slice(0, 300);
  if (file.type === "image/svg+xml") {
    if (!svgSafe(file.bytes) || file.bytes.length > 600_000)
      throw new AppError("Diese Grafik kann nicht eingesetzt werden.", 415);
    return { data: `data:image/svg+xml;base64,${file.bytes.toString("base64")}`, alt };
  }
  try {
    const image = sharp(file.bytes, { limitInputPixels: 60_000_000, animated: false })
      .rotate()
      .resize(2400, 2400, { fit: "inside", withoutEnlargement: true });
    const meta = await image.metadata();
    const output = meta.hasAlpha
      ? await image.png({ compressionLevel: 9, palette: false }).toBuffer()
      : await image.webp({ quality: 84 }).toBuffer();
    return { data: `data:image/${meta.hasAlpha ? "png" : "webp"};base64,${output.toString("base64")}`, alt };
  } catch {
    throw new AppError("Dieses Bild konnte nicht gelesen werden.", 415);
  }
}

/**
 * The website logo as data URLs for light and dark slides. A dark logo with transparency gets a white version for the
 * dark stage, so it stays visible there; a logo on an opaque background stays as it is on both.
 */
export async function logoVariants(url: string | undefined): Promise<{ light?: string; dark?: string }> {
  if (!url) return {};
  const file = await mediaBytes(url).catch(() => null);
  if (!file) return {};
  if (file.type === "image/svg+xml") {
    if (!svgSafe(file.bytes)) return {};
    const data = `data:image/svg+xml;base64,${file.bytes.toString("base64")}`;
    return { light: data, dark: data };
  }
  try {
    const source = sharp(file.bytes, { limitInputPixels: 30_000_000 })
      .resize(1200, 600, { fit: "inside", withoutEnlargement: true })
      .ensureAlpha();
    const { data, info } = await source.raw().toBuffer({ resolveWithObject: true });
    let weight = 0,
      light = 0,
      translucent = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      if (alpha < 0.98) translucent += 1;
      if (alpha < 0.5) continue;
      weight += 1;
      light += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    }
    const png = await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
    const original = `data:image/png;base64,${png.toString("base64")}`;
    const dark = weight > 0 && translucent > data.length / 4 / 20 && light / weight < 0.45;
    if (!dark) return { light: original, dark: original };
    const white = Buffer.from(data);
    for (let i = 0; i < white.length; i += 4) {
      white[i] = 255;
      white[i + 1] = 255;
      white[i + 2] = 255;
    }
    const inverted = await sharp(white, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
    return { light: original, dark: `data:image/png;base64,${inverted.toString("base64")}` };
  } catch {
    return {};
  }
}
