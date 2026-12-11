"use client";

// Optional looks of the first design: liquid glass, the presentation profiles and the photo atlas.
// The site view loads this module only while one of them is active. Keep the import order: it is
// the cascade order these stylesheets had in the global stylesheet.
// Sebastian Maschberger: globals.css imports project-liquid-glass.css (the live liquid-glass look),
// starter-presentation.css and photo-atlas.css before the brand stylesheets. Loaded here, they would
// come after the brand and win every tie (header, stats, cards). The site always uses liquid glass.

/** Renders nothing; carries the stylesheets above. */
export function AestheticStyles() {
  return null;
}
