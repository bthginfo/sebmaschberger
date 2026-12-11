import type { ImageValue } from "./types";

/**
 * Photos in the public page get a `srcset` from the image optimizer of Next.js (/_next/image), so a phone loads a
 * picture of its own width instead of the full upload. Only pictures without their own `srcSet` are touched, the `src`
 * stays the original file, and the CMS editor never sees these addresses (the public page adds them while rendering).
 * A picture marked `original: true` is left alone, and a renderer can switch a slot off (`responsive={false}` on
 * EditableImage).
 *
 * Widths are four of the optimizer's default `deviceSizes`; a site that changes `images.deviceSizes`, uses a custom
 * loader or sets `images.unoptimized` turns this off with WS_RESPONSIVE_IMAGES=0.
 */
export const RESPONSIVE_WIDTHS = [640, 828, 1200, 1920] as const;
const QUALITY = 75;
const blobHost = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;
const raster = /\.(?:jpe?g|png|webp|avif)$/i;

/** Public files of the website and its own Blob store; no API routes (private or generated media), no query strings. */
export function optimizableImage(src: string): boolean {
  if (!src || src.includes("?") || src.includes("#")) return false;
  if (blobHost.test(src)) return raster.test(new URL(src).pathname);
  return (
    src.startsWith("/") &&
    !src.startsWith("//") &&
    !src.startsWith("/api/") &&
    !src.startsWith("/_next/") &&
    raster.test(src)
  );
}

export function responsiveSrcSet(
  src: string,
  width?: number,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  if (env.WS_RESPONSIVE_IMAGES === "0" || !optimizableImage(src)) return undefined;
  const widths = width ? RESPONSIVE_WIDTHS.filter(candidate => candidate < width) : [...RESPONSIVE_WIDTHS];
  if (!widths.length) return undefined;
  // Like the default loader: local files carry the deployment, so a file replaced under the same name is fetched anew.
  const deployment =
    src.startsWith("/") && env.NEXT_DEPLOYMENT_ID ? "&dpl=" + encodeURIComponent(env.NEXT_DEPLOYMENT_ID) : "";
  const entries = widths.map(
    candidate => `/_next/image?url=${encodeURIComponent(src)}&w=${candidate}&q=${QUALITY}${deployment} ${candidate}w`,
  );
  if (width) entries.push(`${encodeURI(src)} ${Math.round(width)}w`);
  return entries.join(", ");
}

const isImage = (value: Record<string, unknown>): value is Record<string, unknown> & ImageValue =>
  typeof value.src === "string" && typeof value.position === "string" && typeof value.alt === "string";

/** A copy of section data in which every picture (ImageValue) without its own `srcSet` has one. Other data is shared. */
export function withResponsiveImages<T>(value: T, env: Record<string, string | undefined> = process.env): T {
  if (env.WS_RESPONSIVE_IMAGES === "0") return value;
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      let changed = false;
      const next = node.map(entry => {
        const result = visit(entry);
        if (result !== entry) changed = true;
        return result;
      });
      return changed ? next : node;
    }
    if (!node || typeof node !== "object") return node;
    const record = node as Record<string, unknown>;
    if (isImage(record)) {
      // `original` (CMS: "Originaldatei ausliefern") keeps a picture out: screenshots with fine text stay sharp.
      const srcSet =
        record.srcSet || record.original === true
          ? undefined
          : responsiveSrcSet(record.src, typeof record.width === "number" ? record.width : undefined, env);
      return srcSet ? { ...record, srcSet } : node;
    }
    let copy: Record<string, unknown> | undefined;
    for (const [key, child] of Object.entries(record)) {
      const result = visit(child);
      if (result !== child) (copy ??= { ...record })[key] = result;
    }
    return copy ?? node;
  };
  return visit(value) as T;
}

// `sizes` for the picture slots of design 1 (src/components/site/site-view.tsx). Without `sizes` a browser assumes the
// full screen width and a desktop loads the largest version for a third-width column. The values are upper bounds
// with room for pictures cropped to their box (object-fit: cover); phones keep the full width as before.
/** A slot across the content width (panorama hero, first gallery picture). */
export const SIZES_WIDE = "(max-width: 600px) 100vw, (max-width: 1500px) 92vw, 1424px";
/** A slot beside text (split section, statistics photo, further gallery pictures, timeline). */
export const SIZES_HALF = "(max-width: 600px) 100vw, (max-width: 1500px) 55vw, 825px";
/** A slot in a grid of `columns` equal columns (team, cards, columns); grids show two columns on tablets. */
export function gridSizes(columns: number): string {
  const share = Math.min(50, Math.round(130 / Math.max(1, Math.round(columns) || 1)));
  return `(max-width: 600px) 100vw, (max-width: 1100px) 50vw, (max-width: 1500px) ${share}vw, ${Math.round(share * 15)}px`;
}
/** The slot's `sizes`, unless the picture brings its own (authored `sizes` beside an own `srcSet` stay in charge). */
export const slotSizes = (image: Pick<ImageValue, "sizes"> | undefined, sizes: string) =>
  image?.sizes ? undefined : sizes;
