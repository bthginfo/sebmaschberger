import localFont from "next/font/local";

// Barlow Condensed for design 3 and the creator module. DM Sans and Manrope are declared in globals.css from
// public/cms-fonts and preloaded per page (src/lib/font-preload.ts), so a page loads only the faces it shows.
// The `declarations` rename the @font-face to its real family name. The generated `variable` value does not follow
// that rename (Turbopack and webpack name it differently), so stylesheets name the family directly
// ("Barlow Condensed") and never read the variable as a font-family.
export const creatorDisplayFont = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  // Only design 3 and the creator module set type in Barlow Condensed; the default design does not, so
  // its four files are no longer preloaded on every page. `swap` still shows it on a first visit. The
  // size-adjusted stand-in "Barlow Condensed Fallback" (globals.css) keeps line breaks and heights
  // until it arrives. It carries the metrics adjustFontFallback:'Arial' computes, under a fixed name:
  // the generated fallback family is named differently by each bundler, like the variables above.
  display: "swap",
  preload: false,
  variable: "--ws-creator-display",
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "Barlow Condensed" }],
});
