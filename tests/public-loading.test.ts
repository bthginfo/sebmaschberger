import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { CMS_FONT_VERSION, siteFontFiles } from "../src/lib/font-preload";
import {
  gridSizes,
  optimizableImage,
  responsiveSrcSet,
  slotSizes,
  withResponsiveImages,
  RESPONSIVE_WIDTHS,
  SIZES_HALF,
  SIZES_WIDE,
} from "../src/lib/responsive-image";
import { iconDrawing, pageIcons } from "../src/lib/page-icons";
import { websiteSchema } from "../src/lib/validation";
import { CMS_TYPEFACES } from "../src/lib/cms-typefaces";

// starter-defaults: Schriften, Schriftdateien und Startinhalte des Starters; mit eigenen Schriften oder ohne Seed anpassen
// What a phone downloads before the largest picture or heading is painted (docs/verification.md, release 1.58.6):
// only the typefaces the design uses, found from the document, and pictures in the width of the screen.
const read = (file: string) => readFileSync(file, "utf8");

test("a page preloads the faces of its design and no other", () => {
  const v = "?v=" + CMS_FONT_VERSION;
  assert.deepEqual(siteFontFiles({ font: "manrope" }), ["/cms-fonts/manrope-latin-wght-normal.woff2" + v]);
  assert.deepEqual(siteFontFiles({ font: "dm-sans" }), ["/cms-fonts/dm-sans-latin-wght-normal.woff2" + v]);
  assert.deepEqual(siteFontFiles({ font: "manrope", bodyFont: "inter", headingFont: "fraunces" }), [
    "/cms-fonts/inter-latin-wght-normal.woff2" + v,
    "/cms-fonts/fraunces-latin-wght-normal.woff2" + v,
  ]);
  assert.deepEqual(siteFontFiles({ font: "dm-sans", headingFont: "dm-sans" }), [
    "/cms-fonts/dm-sans-latin-wght-normal.woff2" + v,
  ]);
  assert.deepEqual(
    siteFontFiles({ font: "manrope", bodyFont: ("https://fonts.example.invalid/a.woff2" + v) as never }),
    ["/cms-fonts/manrope-latin-wght-normal.woff2" + v],
  );
  // The creator module names DM Sans in its own stylesheets; with font-display: optional it needs the preload.
  assert.deepEqual(siteFontFiles({ font: "manrope" }, true), [
    "/cms-fonts/manrope-latin-wght-normal.woff2" + v,
    "/cms-fonts/dm-sans-latin-wght-normal.woff2" + v,
  ]);
  assert.deepEqual(siteFontFiles({ font: "dm-sans" }, true), ["/cms-fonts/dm-sans-latin-wght-normal.woff2" + v]);
  for (const typeface of Object.keys(CMS_TYPEFACES))
    assert.doesNotThrow(() => read(`public/cms-fonts/${typeface}-latin-wght-normal.woff2`), typeface);
});

test("the stylesheet names the preloaded files, and the root layout preloads nothing", () => {
  const globals = read("src/app/globals.css");
  for (const [family, file, display] of [
    ["DM Sans Variable", "dm-sans", "optional"],
    ["Manrope Variable", "manrope", "swap"],
  ])
    for (const subset of ["latin", "latin-ext"])
      assert.ok(
        globals.includes(
          `@font-face {\n  font-family: "${family}";\n  font-style: normal;\n  font-display: ${display};\n`,
        ) &&
          globals.includes(
            `src: url(/cms-fonts/${file}-${subset}-wght-normal.woff2?v=${CMS_FONT_VERSION}) format("woff2-variations")`,
          ),
        `${family} ${subset}`,
      );
  assert.ok(
    globals.indexOf('@import "@fontsource-variable/manrope"') < globals.indexOf('font-family: "Manrope Variable"'),
    "the local rule follows the import and wins",
  );
  // The files in public/cms-fonts are the published @fontsource files, so the rendering does not change.
  for (const [pkg, file] of [
    ["dm-sans", "dm-sans-latin-wght-normal"],
    ["dm-sans", "dm-sans-latin-ext-wght-normal"],
    ["manrope", "manrope-latin-wght-normal"],
    ["manrope", "manrope-latin-ext-wght-normal"],
  ])
    assert.ok(
      readFileSync(`public/cms-fonts/${file}.woff2`).equals(
        readFileSync(`node_modules/@fontsource-variable/${pkg}/files/${file}.woff2`),
      ),
      file,
    );
  const fonts = read("src/app/fonts.ts"),
    layout = read("src/app/layout.tsx");
  assert.doesNotMatch(fonts, /preload:\s*true/);
  assert.doesNotMatch(layout.replace(/\/\/.*$/gm, ""), /preload|bodyFont/);
  assert.match(read("src/components/site/published-page.tsx"), /preloadSiteFonts\(content\.config\);/);
  for (const file of [
    "src/app/admin/layout.tsx",
    "src/app/(cms-login)/admin/login/layout.tsx",
    "src/app/members/layout.tsx",
    "src/app/coach/layout.tsx",
    "src/app/praesentation/layout.tsx",
    "src/app/checkout/ergebnis/page.tsx",
    "src/app/termin/verwalten/page.tsx",
  ])
    assert.match(read(file), /preloadWorkspaceFont\(\);/, file);
  // Next.js renders the root not-found page into every page's payload, so a preload there would reach every page.
  assert.doesNotMatch(read("src/app/not-found.tsx"), /preload/);
});

test("photos of the website and its Blob store get widths; everything else keeps its address", () => {
  for (const src of [
    "/media/project/hero.webp",
    "/placeholders/a.JPG",
    "/assets/x/y.png",
    "https://abc123.public.blob.vercel-storage.com/media/hero-Ab12.jpeg",
  ])
    assert.equal(optimizableImage(src), true, src);
  for (const src of [
    "",
    "/media/placeholder-landscape.svg",
    "/media/a.gif",
    "/api/media/local/a.webp",
    "/api/admin/presentations/thumbnail?v=1",
    "/media/a.webp?v=2",
    "//cdn.example.invalid/a.webp",
    "https://example.invalid/a.webp",
    "https://evil.example.invalid/x.public.blob.vercel-storage.com/a.webp",
    "/_next/static/media/a.webp",
    "data:image/png;base64,AAAA",
  ])
    assert.equal(optimizableImage(src), false, src);
  const set = responsiveSrcSet("/media/project/hero bild.webp", undefined, {})!;
  assert.deepEqual(
    set.split(", ").map(entry => entry.split(" ")[1]),
    RESPONSIVE_WIDTHS.map(width => width + "w"),
  );
  assert.ok(set.startsWith("/_next/image?url=%2Fmedia%2Fproject%2Fhero%20bild.webp&w=640&q=75 640w"));
  // A known width: no candidate above it, the original closes the list.
  assert.equal(
    responsiveSrcSet("/media/a.webp", 1000, {}),
    "/_next/image?url=%2Fmedia%2Fa.webp&w=640&q=75 640w, /_next/image?url=%2Fmedia%2Fa.webp&w=828&q=75 828w, /media/a.webp 1000w",
  );
  assert.equal(responsiveSrcSet("/media/a.webp", 480, {}), undefined);
  assert.match(responsiveSrcSet("/media/a.webp", undefined, { NEXT_DEPLOYMENT_ID: "dpl_1" })!, /&q=75&dpl=dpl_1 640w/);
  assert.doesNotMatch(
    responsiveSrcSet("https://abc.public.blob.vercel-storage.com/a.webp", undefined, { NEXT_DEPLOYMENT_ID: "dpl_1" })!,
    /dpl=/,
  );
  assert.equal(responsiveSrcSet("/media/a.webp", undefined, { WS_RESPONSIVE_IMAGES: "0" }), undefined);
  // The optimizer's default widths: next.config.ts must not narrow them without this list.
  assert.doesNotMatch(read("next.config.ts"), /deviceSizes|unoptimized|loaderFile/);
});

test("the public page adds widths to pictures in sections without changing the stored content", () => {
  const own = { src: "/media/own.webp", alt: "", position: "50% 50%", srcSet: "/media/own-640.webp 640w" };
  const sections = [
    {
      id: "a",
      content: {
        heading: "A",
        image: { src: "/media/hero.webp", alt: "Hero", position: "50% 0%" },
        items: [
          {
            id: "i",
            title: "",
            text: "",
            image: { src: "/media/placeholder-landscape.svg", alt: "", position: "50% 50%" },
          },
          { id: "j", title: "", text: "", image: own },
        ],
      },
    },
    { id: "b", content: { heading: "B", links: [{ src: "/media/not-an-image.webp" }] } },
  ];
  const before = JSON.stringify(sections);
  const result = withResponsiveImages(sections, {});
  assert.equal(JSON.stringify(sections), before);
  assert.match((result[0].content.image as { srcSet?: string }).srcSet!, /w=640&q=75 640w/);
  assert.equal(result[0].content.image!.src, "/media/hero.webp");
  assert.equal(result[0].content.items![0], sections[0].content.items![0], "an SVG keeps its object");
  assert.equal(result[0].content.items![1].image, own, "an own srcSet stays");
  assert.equal(result[1], sections[1], "sections without pictures are shared");
  assert.equal(withResponsiveImages(sections, { WS_RESPONSIVE_IMAGES: "0" }), sections);
  assert.match(read("src/components/site/published-page.tsx"), /sections: withResponsiveImages\(sections\)/);
  assert.doesNotMatch(read("src/components/site/editable.tsx"), /_next\/image/);
});

test("a picture marked as original and a slot switched off by the renderer keep the full file", () => {
  const screenshot = { src: "/media/cms-screenshot.png", alt: "CMS", position: "50% 50%", original: true };
  const sections = [
    {
      id: "a",
      content: {
        heading: "A",
        image: screenshot,
        items: [{ id: "i", title: "", text: "", image: { src: "/media/photo.webp", alt: "", position: "50% 50%" } }],
      },
    },
  ];
  const result = withResponsiveImages(sections, {});
  assert.equal(result[0].content.image, screenshot, "no srcSet for the original");
  assert.match((result[0].content.items[0].image as { srcSet?: string }).srcSet!, /w=640/);
  // No schema migration: the field is optional, stored content without it stays valid.
  assert.match(read("src/lib/validation.ts"), /original: z\.boolean\(\)\.optional\(\)/);
  assert.match(read("src/lib/types.ts"), /export interface ImageValue \{[^}]*original\?: boolean;/);
  assert.ok(websiteSchema);
  // The CMS field and the renderer switch.
  assert.match(
    read("src/components/admin/media-manager.tsx"),
    /checked=\{value\.original === true\}\s+onChange=\{original => onChange\(\{ \.\.\.value, original: original \|\| undefined \}\)\}/,
  );
  for (const file of ["src/components/site/editable.tsx", "src/components/site/editing-fields.tsx"]) {
    assert.match(read(file), /srcSet=\{responsive \? displayImage\?\.srcSet : undefined\}/, file);
    assert.match(read(file), /sizes=\{responsive \? sizes \|\| image\?\.sizes : undefined\}/, file);
  }
});

test("slots of design 1 tell the browser their width; phones keep the full width", () => {
  for (const sizes of [SIZES_WIDE, SIZES_HALF, gridSizes(1), gridSizes(3), gridSizes(6)])
    assert.ok(sizes.startsWith("(max-width: 600px) 100vw, "), sizes);
  assert.equal(gridSizes(3), "(max-width: 600px) 100vw, (max-width: 1100px) 50vw, (max-width: 1500px) 43vw, 645px");
  assert.equal(gridSizes(1), gridSizes(2), "one or two columns: half the width at most");
  assert.equal(gridSizes(0), gridSizes(1));
  assert.equal(slotSizes({ sizes: "50vw" }, SIZES_HALF), undefined, "authored sizes stay in charge");
  assert.equal(slotSizes(undefined, SIZES_HALF), SIZES_HALF);
  const view = read("src/components/site/site-view.tsx");
  for (const slot of [
    'image("ws-split-image", false, SIZES_HALF)',
    'image("ws-stats-photo", false, SIZES_HALF)',
    "sizes={slotSizes(entry, index === 0 ? SIZES_WIDE : SIZES_HALF)}",
    "sizes = gridSizes(collectionColumns(d.columns, c.items?.length ?? 0))",
  ])
    assert.ok(view.includes(slot), slot);
  assert.match(
    read("src/components/site/variants/panorama.tsx"),
    /className="ws-panorama-image"\s+sizes=\{slotSizes\(b\.content\.image, SIZES_WIDE\)\}/,
  );
});

test("a published page carries the drawings of its icons instead of the icon set", () => {
  const sections = [
    {
      id: "a",
      content: {
        heading: "A",
        items: [
          { id: "i", title: "", text: "", icon: "ShieldCheck" },
          { id: "j", title: "", text: "", icon: "calendar" },
          { id: "k", title: "", text: "", icon: "none" },
          { id: "l", title: "", text: "", icon: "gibt-es-nicht" },
        ],
      },
    },
  ];
  const icons = pageIcons(sections);
  assert.deepEqual(
    Object.keys(icons).sort(),
    ["", "ArrowUpRight", "Check", "FileText", "ShieldCheck", "calendar", "check", "gibt-es-nicht"].sort(),
  );
  assert.equal(icons.ShieldCheck.className, "lucide-shield-check");
  assert.equal(icons.calendar.className, "lucide-calendar-days", "aliases resolve like in the CMS");
  assert.deepEqual(icons["gibt-es-nicht"], icons[""], "unknown names fall back to the arrow");
  assert.equal(icons[""].className, "lucide-arrow-up-right");
  for (const icon of Object.values(icons)) {
    assert.ok(icon.node.length > 0);
    for (const [tag, attributes] of icon.node) {
      assert.match(tag, /^(path|circle|rect|line|polyline|polygon|ellipse)$/);
      assert.equal(typeof attributes, "object");
    }
  }
  // Every icon of the set can be drawn this way (lucide-react keeps name and drawing on the element it builds).
  const set = read("src/components/site/content-icon-set.ts");
  const names = set
    .slice(set.indexOf("const icons:"), set.indexOf("const normalized"))
    .match(/\b[A-Z][A-Za-z0-9]+\b/g)!
    .filter(name => !["Record", "LucideIcon"].includes(name));
  assert.ok(names.length > 80);
  for (const name of names) {
    const drawing = iconDrawing(name);
    assert.match(drawing.className, /^lucide-[a-z0-9-]+( lucide-[a-z0-9-]+)?$/, name);
    assert.ok(drawing.node.length > 0, name);
  }
  assert.match(read("src/components/site/published-page.tsx"), /icons=\{pageIcons\(sections\)\}/);
  assert.doesNotMatch(read("src/components/site/content-icon.tsx"), /content-icon-set/);
});

test("font files are named with their content version and cached for a year; earlier addresses keep working", async () => {
  const sheets = ["src/app/globals.css", "src/styles/cms-typefaces.css"].map(read).join("\n");
  const urls = [...sheets.matchAll(/url\((\/cms-fonts\/[^)]+)\)/g)].map(match => match[1]);
  assert.ok(urls.length >= 26);
  for (const url of urls)
    assert.ok(
      url.endsWith(".woff2?v=" + CMS_FONT_VERSION),
      `${url}: every font address carries ?v=${CMS_FONT_VERSION}`,
    );
  // The version is the content of the referenced files: a replaced file needs a new address.
  const files = [...new Set(urls.map(url => url.slice("/cms-fonts/".length).split("?")[0]))].sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update(readFileSync("public/cms-fonts/" + file));
  }
  const version = hash.digest("hex").slice(0, 8);
  assert.equal(
    CMS_FONT_VERSION,
    version,
    `public/cms-fonts changed: set CMS_FONT_VERSION in src/lib/font-preload.ts and the ?v= values in globals.css and cms-typefaces.css to ${version}`,
  );
  // The header rules of next.config.ts: ?v= is immutable, the plain address (pages of earlier versions, caches) a day.
  const { default: config } = await import("../next.config");
  const { getPathMatch } = await import("next/dist/shared/lib/router/utils/path-match");
  const rules = await config.headers!();
  const cacheControl = (pathname: string, query: Record<string, string> = {}) => {
    let value: string | undefined;
    for (const rule of rules) {
      if (!getPathMatch(rule.source)(pathname)) continue;
      if (rule.has?.some(condition => condition.type === "query" && !(condition.key in query))) continue;
      for (const header of rule.headers) if (header.key === "Cache-Control") value = header.value;
    }
    return value;
  };
  assert.equal(
    cacheControl("/cms-fonts/manrope-latin-wght-normal.woff2", { v: CMS_FONT_VERSION }),
    "public, max-age=31536000, immutable",
  );
  assert.equal(
    cacheControl("/cms-fonts/manrope-latin-wght-normal.woff2"),
    "public, max-age=86400, stale-while-revalidate=604800",
  );
});
