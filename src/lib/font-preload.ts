import { preload } from "react-dom";
import { CMS_TYPEFACES, type CmsTypeface } from "./cms-typefaces";
import type { SiteConfig } from "./types";

/**
 * One preload per typeface a page really sets its text in. All faces are the files in public/cms-fonts; globals.css
 * and cms-typefaces.css name the same addresses (including ?v=), so a preloaded file is the one the stylesheet uses.
 *
 * The root layout preloads nothing: a website set in Manrope used to download DM Sans as well (37 kB at high
 * priority on every page) and found Manrope only after its stylesheets. The public page preloads the faces of its
 * design; CMS, members area and the other workspace pages keep DM Sans.
 */
/**
 * Names the content of the font files in public/cms-fonts. Addresses with ?v= are cached for a year (immutable, see
 * next.config.ts); the plain addresses of earlier versions keep working and stay cached for a day. Whoever replaces a
 * font file sets the new value here and in the url()s of globals.css and cms-typefaces.css; the test in
 * tests/public-loading.test.ts prints it.
 */
export const CMS_FONT_VERSION = "a4566175";
const fontFile = (typeface: CmsTypeface) => `/cms-fonts/${typeface}-latin-wght-normal.woff2?v=${CMS_FONT_VERSION}`;
const known = (value: unknown): value is CmsTypeface =>
  typeof value === "string" && Object.hasOwn(CMS_TYPEFACES, value);

/**
 * The body and heading faces of a website's design, body first, without duplicates. The creator module sets its
 * header, hero and tools in DM Sans whatever the design is. DM Sans is font-display: optional, so without a preload
 * a first visit would keep the system font on these parts.
 */
export function siteFontFiles(
  theme: Pick<SiteConfig["theme"], "font" | "bodyFont" | "headingFont">,
  creator = false,
): string[] {
  const base: CmsTypeface = theme.font === "manrope" ? "manrope" : "dm-sans";
  const body = known(theme.bodyFont) ? theme.bodyFont : base;
  // Without a chosen pairing, headings are set in Manrope unless the design is DM Sans throughout (site-view.tsx).
  const heading = known(theme.headingFont) ? theme.headingFont : theme.font === "dm-sans" ? body : "manrope";
  return [...new Set<CmsTypeface>([body, heading, ...(creator ? (["dm-sans"] as const) : [])])].map(fontFile);
}

const preloadFont = (href: string) => preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

export function preloadSiteFonts(config: Pick<SiteConfig, "theme" | "modules">) {
  for (const href of siteFontFiles(config.theme, Boolean(config.modules?.creator?.enabled))) preloadFont(href);
}

/** CMS, members area, Coach Studio, shared presentations, checkout and appointment pages: DM Sans, as before. */
export function preloadWorkspaceFont() {
  preloadFont(fontFile("dm-sans"));
}
