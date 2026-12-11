// Typefaces of the Flyer Studio. The editor shows and the PDF embeds the very same files from src/assets/flyer-fonts,
// so line breaks and glyph widths agree. Licences: src/assets/flyer-fonts/LICENSE.txt (SIL OFL 1.1). The files are
// served only by the Flyer Studio's private route, so a website without the module ships and loads none of them.
//
// Loading: the @font-face rules cost nothing until text uses a face; the browser then fetches only that file. The
// font picker shows each name in its own typeface from a tiny preview file (preview/<id>.woff2, only the
// letters of the name), and only for the rows that are on screen.

export const FLYER_FONT_IDS = [
  "inter",
  "manrope",
  "dm-sans",
  "outfit",
  "archivo",
  "space-grotesk",
  "poppins",
  "montserrat",
  "open-sans",
  "lato",
  "raleway",
  "work-sans",
  "nunito",
  "ibm-plex-sans",
  "atkinson",
  "fraunces",
  "playfair-display",
  "cormorant-garamond",
  "bodoni-moda",
  "source-serif",
  "lora",
  "libre-baskerville",
  "eb-garamond",
  "ibm-plex-serif",
  "cinzel",
  "abril-fatface",
  "dm-serif-display",
  "bebas-neue",
  "anton",
  "oswald",
  "barlow-condensed",
  "archivo-narrow",
  "caveat",
  "dancing-script",
  "kalam",
  "great-vibes",
  "fira-code",
] as const;
export type FlyerFontId = (typeof FLYER_FONT_IDS)[number];

/** Sections of the font picker by style, in this order. The website's own fonts (design settings) are listed above them. */
export const FONT_GROUPS = [
  "Serifenlos",
  "Serif und Antiqua",
  "Display und Plakat",
  "Schmal",
  "Handschrift",
  "Festbreite",
] as const;
export type FontGroup = (typeof FONT_GROUPS)[number];
/** Heading of the picker section with the fonts chosen under CMS → Design. */
export const SITE_FONT_GROUP = "Schriften der Website";

/** Style of a typeface, for the filter of the font picker. */
export const FONT_CATEGORIES = [
  { id: "sans", label: "Serifenlos" },
  { id: "serif", label: "Serif" },
  { id: "display", label: "Display" },
  { id: "condensed", label: "Schmal" },
  { id: "script", label: "Handschrift" },
  { id: "mono", label: "Festbreite" },
] as const;
export type FontCategory = (typeof FONT_CATEGORIES)[number]["id"];

export interface FlyerFontFamily {
  id: FlyerFontId;
  label: string;
  group: FontGroup;
  category: FontCategory;
  /** What the font is good for (German source text, translated in the editor). */
  note: string;
  weights: readonly number[];
  /** Every offered weight has an italic. */
  italic: boolean;
  /** CSS family name of the editor's @font-face rules. */
  css: string;
  fallback: "sans-serif" | "serif" | "cursive" | "monospace";
}

type Entry = Omit<FlyerFontFamily, "id" | "css">;
const entries: Record<FlyerFontId, Entry> = {
  inter: {
    label: "Inter",
    group: "Serifenlos",
    category: "sans",
    note: "neutral, für Text und Tabellen",
    weights: [400, 600, 800],
    italic: true,
    fallback: "sans-serif",
  },
  manrope: {
    label: "Manrope",
    group: "Serifenlos",
    category: "sans",
    note: "klar, für Überschriften",
    weights: [400, 600, 800],
    italic: false,
    fallback: "sans-serif",
  },
  "dm-sans": {
    label: "DM Sans",
    group: "Serifenlos",
    category: "sans",
    note: "ruhig, für Fließtext",
    weights: [400, 500, 700],
    italic: true,
    fallback: "sans-serif",
  },
  outfit: {
    label: "Outfit",
    group: "Serifenlos",
    category: "sans",
    note: "geometrisch und freundlich",
    weights: [400, 600, 800],
    italic: false,
    fallback: "sans-serif",
  },
  archivo: {
    label: "Archivo",
    group: "Serifenlos",
    category: "sans",
    note: "kräftig, für Überschriften und Text",
    weights: [400, 600, 800],
    italic: true,
    fallback: "sans-serif",
  },
  "space-grotesk": {
    label: "Space Grotesk",
    group: "Serifenlos",
    category: "sans",
    note: "modern, mit eigenem Charakter",
    weights: [400, 700],
    italic: false,
    fallback: "sans-serif",
  },
  poppins: {
    label: "Poppins",
    group: "Serifenlos",
    category: "sans",
    note: "geometrisch, gut lesbar",
    weights: [400, 600],
    italic: true,
    fallback: "sans-serif",
  },
  montserrat: {
    label: "Montserrat",
    group: "Serifenlos",
    category: "sans",
    note: "geometrisch, kräftige Überschriften",
    weights: [400, 600, 800],
    italic: true,
    fallback: "sans-serif",
  },
  "open-sans": {
    label: "Open Sans",
    group: "Serifenlos",
    category: "sans",
    note: "freundlich und sehr gut lesbar",
    weights: [400, 700],
    italic: true,
    fallback: "sans-serif",
  },
  lato: {
    label: "Lato",
    group: "Serifenlos",
    category: "sans",
    note: "warm und sachlich",
    weights: [400, 700, 900],
    italic: true,
    fallback: "sans-serif",
  },
  raleway: {
    label: "Raleway",
    group: "Serifenlos",
    category: "sans",
    note: "elegant, für Überschriften",
    weights: [400, 700],
    italic: true,
    fallback: "sans-serif",
  },
  "work-sans": {
    label: "Work Sans",
    group: "Serifenlos",
    category: "sans",
    note: "klar, für Überschriften und Text",
    weights: [400, 600],
    italic: true,
    fallback: "sans-serif",
  },
  nunito: {
    label: "Nunito",
    group: "Serifenlos",
    category: "sans",
    note: "abgerundet und freundlich",
    weights: [400, 800],
    italic: true,
    fallback: "sans-serif",
  },
  "ibm-plex-sans": {
    label: "IBM Plex Sans",
    group: "Serifenlos",
    category: "sans",
    note: "sachlich-technisch",
    weights: [400, 600],
    italic: true,
    fallback: "sans-serif",
  },
  atkinson: {
    label: "Atkinson Hyperlegible",
    group: "Serifenlos",
    category: "sans",
    note: "besonders gut lesbar, auch klein",
    weights: [400, 700],
    italic: true,
    fallback: "sans-serif",
  },
  fraunces: {
    label: "Fraunces",
    group: "Serif und Antiqua",
    category: "serif",
    note: "weich, für markante Titel",
    weights: [400, 700, 900],
    italic: true,
    fallback: "serif",
  },
  "playfair-display": {
    label: "Playfair Display",
    group: "Serif und Antiqua",
    category: "serif",
    note: "kontrastreich, für Titel",
    weights: [400, 700, 900],
    italic: true,
    fallback: "serif",
  },
  "cormorant-garamond": {
    label: "Cormorant Garamond",
    group: "Serif und Antiqua",
    category: "serif",
    note: "elegante Antiqua",
    weights: [500, 700],
    italic: true,
    fallback: "serif",
  },
  "bodoni-moda": {
    label: "Bodoni Moda",
    group: "Serif und Antiqua",
    category: "serif",
    note: "klassische Antiqua",
    weights: [400, 700],
    italic: true,
    fallback: "serif",
  },
  "source-serif": {
    label: "Source Serif",
    group: "Serif und Antiqua",
    category: "serif",
    note: "Antiqua für längere Texte",
    weights: [400, 700],
    italic: true,
    fallback: "serif",
  },
  lora: {
    label: "Lora",
    group: "Serif und Antiqua",
    category: "serif",
    note: "Antiqua für Fließtext",
    weights: [400, 700],
    italic: true,
    fallback: "serif",
  },
  "libre-baskerville": {
    label: "Libre Baskerville",
    group: "Serif und Antiqua",
    category: "serif",
    note: "klassisch, für Briefe und Urkunden",
    weights: [400, 700],
    italic: true,
    fallback: "serif",
  },
  "eb-garamond": {
    label: "EB Garamond",
    group: "Serif und Antiqua",
    category: "serif",
    note: "klassische Buchschrift",
    weights: [400, 600],
    italic: true,
    fallback: "serif",
  },
  "ibm-plex-serif": {
    label: "IBM Plex Serif",
    group: "Serif und Antiqua",
    category: "serif",
    note: "sachliche Antiqua",
    weights: [400, 600],
    italic: true,
    fallback: "serif",
  },
  cinzel: {
    label: "Cinzel",
    group: "Display und Plakat",
    category: "display",
    note: "Versalien für Titel",
    weights: [400, 700],
    italic: false,
    fallback: "serif",
  },
  "abril-fatface": {
    label: "Abril Fatface",
    group: "Display und Plakat",
    category: "display",
    note: "fette Plakat-Antiqua",
    weights: [400],
    italic: false,
    fallback: "serif",
  },
  "dm-serif-display": {
    label: "DM Serif Display",
    group: "Display und Plakat",
    category: "display",
    note: "elegante Titelschrift",
    weights: [400],
    italic: true,
    fallback: "serif",
  },
  "bebas-neue": {
    label: "Bebas Neue",
    group: "Display und Plakat",
    category: "display",
    note: "Großbuchstaben für Plakate",
    weights: [400],
    italic: false,
    fallback: "sans-serif",
  },
  anton: {
    label: "Anton",
    group: "Display und Plakat",
    category: "display",
    note: "fett und schmal, für Schlagzeilen",
    weights: [400],
    italic: false,
    fallback: "sans-serif",
  },
  oswald: {
    label: "Oswald",
    group: "Schmal",
    category: "condensed",
    note: "schmal, für Aushänge",
    weights: [400, 600],
    italic: false,
    fallback: "sans-serif",
  },
  "barlow-condensed": {
    label: "Barlow Condensed",
    group: "Schmal",
    category: "condensed",
    note: "schmal, für große Zahlen",
    weights: [500, 700],
    italic: true,
    fallback: "sans-serif",
  },
  "archivo-narrow": {
    label: "Archivo Narrow",
    group: "Schmal",
    category: "condensed",
    note: "schmal und gut lesbar",
    weights: [400, 700],
    italic: true,
    fallback: "sans-serif",
  },
  caveat: {
    label: "Caveat",
    group: "Handschrift",
    category: "script",
    note: "lockere Handschrift",
    weights: [400, 700],
    italic: false,
    fallback: "cursive",
  },
  "dancing-script": {
    label: "Dancing Script",
    group: "Handschrift",
    category: "script",
    note: "verbundene Schreibschrift",
    weights: [400, 700],
    italic: false,
    fallback: "cursive",
  },
  kalam: {
    label: "Kalam",
    group: "Handschrift",
    category: "script",
    note: "Handschrift wie mit Filzstift",
    weights: [400, 700],
    italic: false,
    fallback: "cursive",
  },
  "great-vibes": {
    label: "Great Vibes",
    group: "Handschrift",
    category: "script",
    note: "festliche Schreibschrift",
    weights: [400],
    italic: false,
    fallback: "cursive",
  },
  "fira-code": {
    label: "Fira Code",
    group: "Festbreite",
    category: "mono",
    note: "für Zahlen, Nummern und Codes",
    weights: [400, 600],
    italic: false,
    fallback: "monospace",
  },
};

export const FLYER_FONTS = Object.fromEntries(
  FLYER_FONT_IDS.map(id => [id, { id, ...entries[id], css: `FS ${entries[id].label}` }]),
) as Record<FlyerFontId, FlyerFontFamily>;
export const isFlyerFont = (value: unknown): value is FlyerFontId =>
  typeof value === "string" && (FLYER_FONT_IDS as readonly string[]).includes(value);

/** Where the editor and the PDF export fetch the font files: a private CMS route that exists only with the module on. */
export const FLYER_FONT_BASE = "/api/admin/flyers/fonts";

/**
 * Heading and body font of the website (CMS → Design), in that order and without duplicates. Without a choice the
 * design's defaults apply: Manrope for headings (DM Sans when the site sets everything in DM Sans) and the body font.
 */
export function siteFonts(
  theme: { font?: string; headingFont?: string; bodyFont?: string } | undefined,
): FlyerFontId[] {
  const body = theme?.bodyFont ?? theme?.font ?? "dm-sans";
  const heading = theme?.headingFont ?? (theme?.font === "dm-sans" ? "dm-sans" : "manrope");
  return [...new Set([heading, body])].filter(isFlyerFont);
}

export const WEIGHT_LABELS: Record<number, string> = {
  100: "Dünn",
  200: "Extraleicht",
  300: "Leicht",
  400: "Normal",
  500: "Mittel",
  600: "Halbfett",
  700: "Fett",
  800: "Extrafett",
  900: "Schwarz",
};

/** The available weight closest to the requested one (ties go to the heavier weight). */
export function nearestWeight(font: FlyerFontId, weight: number): number {
  const weights = FLYER_FONTS[font].weights;
  return weights.reduce(
    (best, candidate) =>
      Math.abs(candidate - weight) < Math.abs(best - weight) ||
      (Math.abs(candidate - weight) === Math.abs(best - weight) && candidate > best)
        ? candidate
        : best,
    weights[0],
  );
}

/** Whether a family has a bold weight (600 or heavier) for the "Fett" button. */
export const hasBold = (font: FlyerFontId) => FLYER_FONTS[font].weights.some(weight => weight >= 600);

export interface FontFace {
  font: FlyerFontId;
  weight: number;
  italic: boolean;
}
/** The face that is actually drawn: nearest weight, italic only where the family has one. */
export function resolveFace(font: FlyerFontId, weight: number, italic: boolean): FontFace {
  return { font, weight: nearestWeight(font, weight), italic: italic && FLYER_FONTS[font].italic };
}
export const faceKey = (face: FontFace) => `${face.font}-${face.weight}-${face.italic ? "italic" : "normal"}`;
export const faceUrl = (face: FontFace) => `${FLYER_FONT_BASE}/${faceKey(face)}.ttf`;
export const cssFamily = (font: FlyerFontId) => `"${FLYER_FONTS[font].css}", ${FLYER_FONTS[font].fallback}`;

export function allFaces(): FontFace[] {
  return FLYER_FONT_IDS.flatMap(font =>
    FLYER_FONTS[font].weights.flatMap(weight => [
      { font, weight, italic: false },
      ...(FLYER_FONTS[font].italic ? [{ font, weight, italic: true }] : []),
    ]),
  );
}

/** @font-face rules for the editor. `font-display: block` keeps layouts from being measured with a fallback font. */
export function fontFaceCss(): string {
  return allFaces()
    .map(
      face =>
        `@font-face{font-family:"${FLYER_FONTS[face.font].css}";src:url("${faceUrl(face)}") format("truetype");font-weight:${face.weight};font-style:${face.italic ? "italic" : "normal"};font-display:block}`,
    )
    .join("\n");
}

/** Family of the preview file: only the letters of the font's name, a kilobyte or two. */
export const previewFamily = (font: FlyerFontId) => `FS Preview ${font}`;
export const previewUrl = (font: FlyerFontId) => `${FLYER_FONT_BASE}/preview/${font}.woff2`;
/** Weight of the preview file (the regular weight, or the lightest offered). */
export const previewWeight = (font: FlyerFontId) =>
  FLYER_FONTS[font].weights.includes(400) ? 400 : FLYER_FONTS[font].weights[0];
export function previewFontCss(): string {
  return FLYER_FONT_IDS.map(
    font =>
      `@font-face{font-family:"${previewFamily(font)}";src:url("${previewUrl(font)}") format("woff2");font-weight:${previewWeight(font)};font-style:normal;font-display:swap}`,
  ).join("\n");
}
/** CSS family of a font's name in the picker. The full face is left out on purpose: as a fallback it would load. */
export const previewCss = (font: FlyerFontId) => `"${previewFamily(font)}", ${FLYER_FONTS[font].fallback}`;

/** Maps a CSS font-family value back to a font id (used when the browser copies inline styles while editing). */
export function fontFromCss(value: string): FlyerFontId | undefined {
  const first = value
    .split(",")[0]
    ?.trim()
    .replace(/^["']|["']$/g, "");
  return FLYER_FONT_IDS.find(id => FLYER_FONTS[id].css === first);
}

/** Fonts used by the text boxes of a document, in the order they first appear. */
export function fontsInUse(panels: readonly { elements: readonly object[] }[]): FlyerFontId[] {
  const used = new Set<FlyerFontId>();
  for (const panel of panels)
    for (const element of panel.elements as {
      type?: string;
      style?: { font?: FlyerFontId };
      paragraphs?: { runs: { font?: FlyerFontId }[] }[];
    }[]) {
      if (element.type !== "text") continue;
      if (element.style?.font) used.add(element.style.font);
      for (const paragraph of element.paragraphs ?? [])
        for (const run of paragraph.runs) if (run.font) used.add(run.font);
    }
  return [...used].filter(id => id in FLYER_FONTS);
}

/** English search words per style, so the picker finds "condensed" or "handwriting" in an English CMS, too. */
const CATEGORY_TERMS: Record<FontCategory, string> = {
  sans: "sans serif",
  serif: "serif antiqua",
  display: "display poster headline",
  condensed: "condensed narrow",
  script: "script handwriting",
  mono: "monospace mono",
};
const fold = (value: string) =>
  value
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/** How well a font matches the search words: 0 is its exact name, 4 a match in its note, group or style; null none. */
function matchScore(id: FlyerFontId, query: string, words: string[]): number | null {
  const font = FLYER_FONTS[id];
  const label = fold(font.label);
  const labelWords = label.split(" ");
  if (label === query || label.replace(/ /g, "") === query.replace(/ /g, "")) return 0;
  if (label.startsWith(query)) return 1;
  if (words.every(word => labelWords.some(part => part.startsWith(word)))) return 2;
  if (words.every(word => label.includes(word) || label.replace(/ /g, "").includes(word))) return 3;
  const haystack = fold(
    [
      font.label,
      font.note,
      font.group,
      FONT_CATEGORIES.find(entry => entry.id === font.category)!.label,
      CATEGORY_TERMS[font.category],
    ].join(" "),
  );
  const compact = haystack.replace(/ /g, "");
  return words.every(word => haystack.includes(word) || compact.includes(word)) ? 4 : null;
}
/**
 * Fonts matching a search and a style filter. Without a search in picker order; with one, best matches first (the
 * name itself, then names starting with the words, then notes and styles such as "serif", "schmal" or "hand").
 */
export function searchFonts(query: string, category: FontCategory | null = null): FlyerFontId[] {
  const folded = fold(query);
  const words = folded.split(" ").filter(Boolean);
  const candidates = FLYER_FONT_IDS.filter(id => !category || FLYER_FONTS[id].category === category);
  if (!words.length) return candidates;
  return candidates
    .map((id, index) => ({ id, index, score: matchScore(id, folded, words) }))
    .filter((entry): entry is { id: FlyerFontId; index: number; score: number } => entry.score !== null)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(entry => entry.id);
}
