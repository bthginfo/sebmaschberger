// Units of the Flyer Studio. The document stores millimetres; type sizes and line widths are given in points.
// Shared by the editor, the PDF renderer and the tests; no browser or server APIs.

export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
export const PT_PER_MM = PT_PER_INCH / MM_PER_INCH;

/** Resolution the PDF export aims for with every image, relative to its printed size. */
export const PRINT_DPI = 300;
/** Distance from paper edges and folds that office printers and folding can cut into. Shown in the editor. */
export const SAFE_MARGIN_MM = 5;
/** Bleed for the optional print-shop output with crop marks. */
export const BLEED_MM = 3;
/** Area outside the bleed that carries the crop marks. */
export const SLUG_MM = 7;

/**
 * The editor lays out every panel at this fixed scale and only zooms with a CSS transform. Line breaks therefore do
 * not depend on the zoom, and the PDF can take them over exactly. 8 px per mm keeps 8 pt type at 22 px.
 */
export const EDITOR_PX_PER_MM = 8;

export const mmToPt = (mm: number) => mm * PT_PER_MM;
export const ptToMm = (pt: number) => pt / PT_PER_MM;
export const ptToEditorPx = (pt: number) => ptToMm(pt) * EDITOR_PX_PER_MM;
export const editorPxToPt = (px: number) => mmToPt(px / EDITOR_PX_PER_MM);
/** Pixels an image needs to cover `mm` at the given resolution. */
export const mmToPixels = (mm: number, dpi = PRINT_DPI) => Math.ceil((mm / MM_PER_INCH) * dpi - 1e-9);
/** Effective resolution of `pixels` printed across `mm`. */
export const effectiveDpi = (pixels: number, mm: number) => (mm > 0 ? (pixels / mm) * MM_PER_INCH : 0);

/** Rounds to 1/100 mm, the precision the document keeps. */
export const roundMm = (value: number) => Math.round(value * 100) / 100;

/** "99 × 210 mm" in the CMS language (German decimal comma by default). */
export function formatMm(width: number, height: number, locale = "de-DE"): string {
  const format = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  return `${format(width)} × ${format(height)} mm`;
}
