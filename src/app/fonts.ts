import localFont from 'next/font/local';

// Keep the public family names used by the existing CMS and creator designs.
// Preload only the body face of the default design from the document; display faces of other
// designs are discovered with their stylesheets.
// The `declarations` rename every @font-face to its real family name. The generated
// `variable` values do not follow that rename (Turbopack writes e.g. "bodyFont", webpack a
// hashed name), so stylesheets name the families directly ("DM Sans Variable",
// "Barlow Condensed") and never read these variables as a font-family.
export const bodyFont=localFont({
  src:'../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  weight:'100 1000',style:'normal',display:'optional',preload:true,
  variable:'--ws-preloaded-body',adjustFontFallback:false,
  declarations:[{prop:'font-family',value:'DM Sans Variable'},{prop:'unicode-range',value:'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'}],
});
export const bodyExtendedFont=localFont({
  src:'../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-ext-wght-normal.woff2',
  weight:'100 1000',style:'normal',display:'optional',preload:false,
  variable:'--ws-body-extended',adjustFontFallback:false,
  declarations:[{prop:'font-family',value:'DM Sans Variable'},{prop:'unicode-range',value:'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'}],
});
export const creatorDisplayFont=localFont({
  src:[
    {path:'../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-400-normal.woff2',weight:'400',style:'normal'},
    {path:'../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-500-normal.woff2',weight:'500',style:'normal'},
    {path:'../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2',weight:'600',style:'normal'},
    {path:'../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2',weight:'700',style:'normal'},
  ],
  // Only design 3 and the creator module set type in Barlow Condensed; the default design does not, so
  // its four files are no longer preloaded on every page. `swap` still shows it on a first visit. The
  // size-adjusted stand-in "Barlow Condensed Fallback" (globals.css) keeps line breaks and heights
  // until it arrives. It carries the metrics adjustFontFallback:'Arial' computes, under a fixed name:
  // the generated fallback family is named differently by each bundler, like the variables above.
  display:'swap',preload:false,variable:'--ws-creator-display',adjustFontFallback:false,
  declarations:[{prop:'font-family',value:'Barlow Condensed'}],
});
