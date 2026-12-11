import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// Guards what every public page downloads: design and creator stylesheets load only where they are
// used, and validation libraries stay out of the public JavaScript.
// starter-defaults: Client-Einstiege mit zod, Ersatzschrift für Barlow Condensed und Cache-Kopfzeilen der Starter-Dateien; mit eigenen Einstiegen oder Schriften anpassen
// starter-defaults-entries: @/lib/zod-csp
const root = new URL("../", import.meta.url).pathname;
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const walk = (dir: string): string[] =>
  readdirSync(path.join(root, dir)).flatMap(name => {
    const file = path.join(dir, name);
    return statSync(path.join(root, file)).isDirectory() ? walk(file) : [file];
  });
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
/** Specifiers of static imports and re-exports; type-only imports and import() are excluded. */
const staticImports = (source: string) =>
  [...code(source).matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)].map(
    match => match[1],
  );
const dynamicImports = (source: string) =>
  [...code(source).matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map(match => match[1]);
function resolve(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? path.join("src", specifier.slice(2))
    : specifier.startsWith(".")
      ? path.join(path.dirname(from), specifier)
      : null;
  if (!base) return null;
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.mjs`,
    `${base}.js`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ]) {
    if (existsSync(path.join(root, candidate)) && statSync(path.join(root, candidate)).isFile()) return candidate;
  }
  return null;
}
/** Every project file reachable from `entry` through static imports, plus the packages they name. */
function staticGraph(entry: string) {
  const files = new Set<string>(),
    packages = new Set<string>(),
    queue = [entry];
  while (queue.length) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    if (file.endsWith(".css")) continue;
    for (const specifier of staticImports(read(file))) {
      const target = resolve(file, specifier);
      if (target) queue.push(target);
      else if (!specifier.startsWith(".") && !specifier.startsWith("@/"))
        packages.add(specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0]);
    }
  }
  return { files, packages };
}

const designSheets: Record<string, string> = {
  "variant-editorial.css": "src/components/site/variants/editorial.tsx",
  "variant-immersive.css": "src/components/site/variants/immersive.tsx",
  "variant-cinematic-inner.css": "src/components/site/variants/cinematic-inner.tsx",
  "variant-noir.css": "src/components/site/variants/noir.tsx",
  "variant-navy.css": "src/components/site/variants/navy.tsx",
};
// Sebastian Maschberger always uses the liquid-glass look in its live version (project-liquid-glass.css).
// The brand stylesheets override these sheets at equal specificity, so globals.css loads them before the
// brand, as before 1.47, and no module loads the starter's redesigned liquid-glass.css.
const brandBaseSheets = ["project-liquid-glass.css", "starter-presentation.css", "photo-atlas.css"];

test("globals.css carries no design stylesheet; each design module imports its own", () => {
  const globals = read("src/app/globals.css");
  const sources = walk("src").filter(file => /\.(css|tsx?|mjs)$/.test(file));
  for (const [sheet, owner] of Object.entries(designSheets)) {
    assert(!globals.includes(sheet), `globals.css must not import ${sheet}`);
    const importers = sources.filter(file =>
      staticImports(read(file)).some(specifier => specifier.endsWith(`/styles/${sheet}`)),
    );
    assert.deepEqual(importers, [owner], `${sheet} belongs to ${owner} only`);
  }
  assert(
    !globals.includes("/styles/liquid-glass.css"),
    "globals.css loads project-liquid-glass.css instead of liquid-glass.css",
  );
  const brand = globals.indexOf("project-brand.css");
  for (const sheet of brandBaseSheets) {
    const at = globals.indexOf(`/styles/${sheet}`);
    assert(at > -1 && at < brand, `globals.css imports ${sheet} before the brand stylesheets`);
  }
});

/** Selectors of all style rules (inside @media/@container too, not keyframe steps). */
function cssSelectors(css: string): string[] {
  const list: string[] = [],
    source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const walk = (from: number, inKeyframes: boolean): number => {
    let prelude = "";
    for (let index = from; index < source.length; index++) {
      const char = source[index];
      if (char === "}") return index;
      if (char === ";") {
        prelude = "";
        continue;
      }
      if (char !== "{") {
        prelude += char;
        continue;
      }
      const head = prelude.trim();
      prelude = "";
      if (head.startsWith("@")) {
        index = walk(index + 1, /keyframes/.test(head));
        continue;
      }
      if (!inKeyframes) list.push(...splitSelectors(head));
      index = source.indexOf("}", index);
    }
    return source.length;
  };
  walk(0, false);
  return list;
}
function splitSelectors(list: string) {
  const parts: string[] = [];
  let depth = 0,
    current = "";
  for (const char of list) {
    if (char === "(" || char === "[") depth++;
    if (char === ")" || char === "]") depth--;
    if (char === "," && !depth) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  return [...parts, current.trim()].filter(Boolean);
}

test("rules for shared content inside a design stay global, everything else loads with the design", () => {
  // Page and fallback wrappers enclose core sections and components; rules scoped only by them keep the
  // global cascade position, so component stylesheets loaded after them still win.
  const wrappers = /^(ws-design-[2-5]|ed-website|ed-fallback|iv-fallback|nr-website|nr-fallback)$/;
  const owned = /^(ed|ei|iv|ic|nr|nv)-|^hc-world-[23]$|^ws-design-[2-5]$/;
  const selectors = (file: string) => cssSelectors(read(file));
  const wrapperScoped = (selector: string) => {
    const classes = (selector.match(/\.[\w-]+/g) ?? []).map(name => name.slice(1)).filter(name => owned.test(name));
    return classes.length > 0 && classes.every(name => wrappers.test(name));
  };
  assert.match(read("src/app/globals.css"), /@import "\.\.\/styles\/design-shells\.css";/);
  const shells = selectors("src/styles/design-shells.css");
  assert(shells.length > 40);
  assert.deepEqual(
    shells.filter(selector => !wrapperScoped(selector)),
    [],
    "design-shells.css holds wrapper-scoped rules only",
  );
  for (const sheet of Object.keys(designSheets).filter(sheet => sheet.startsWith("variant-"))) {
    assert.deepEqual(
      selectors(`src/styles/${sheet}`).filter(wrapperScoped),
      [],
      `${sheet}: move wrapper-scoped rules to design-shells.css`,
    );
  }
});

test("the public renderer loads designs 2–5 and the optional looks only on demand", () => {
  const view = read("src/components/site/site-view.tsx");
  const { files } = staticGraph("src/components/site/public-site-view.tsx");
  for (const module of [
    "variants/editorial",
    "variants/immersive",
    "variants/cinematic-inner",
    "variants/noir",
    "variants/navy",
    "aesthetic-styles",
  ]) {
    assert(
      ![...files].some(file => file.replace(/\.tsx?$/, "").endsWith(`components/site/${module}`)),
      `${module} must not be a static dependency of the public page`,
    );
  }
  for (const module of [
    "./variants/editorial",
    "./variants/immersive",
    "./variants/noir",
    "./variants/navy",
    "./aesthetic-styles",
  ])
    assert(dynamicImports(view).includes(module), module);
  assert(![...files].some(file => /\/styles\/(variant-|liquid-glass|starter-presentation|photo-atlas)/.test(file)));
});

test("creator stylesheets reach only sites with the creator module", () => {
  const { files } = staticGraph("src/components/site/public-site-view.tsx");
  const creatorCss = [...files].filter(
    file =>
      file.startsWith(path.join("src", "components", "creator")) &&
      (file.endsWith(".css") || file.endsWith("creator-critical-styles.ts")),
  );
  assert.deepEqual(creatorCss, [], "public pages without the creator module must not load creator CSS");
  assert(
    dynamicImports(read("src/components/site/public-site-client.tsx")).includes(
      "@/components/creator/creator-public-site",
    ),
  );
  assert(staticImports(read("src/components/creator/creator-public-site.tsx")).includes("./creator-critical-styles"));
});

test("the creator entry is loaded on demand only and does not contain the page renderer", () => {
  // Stylesheets that belong to two entries are merged with their neighbours. A stylesheet imported in or below
  // site-view.tsx (a website's own section) sat right behind the creator styles while the creator entry imported the
  // renderer, and every page of a website without the creator module then downloaded shop, social and commerce styles.
  const creator = staticGraph("src/components/creator/creator-public-site.tsx");
  assert(
    !creator.files.has("src/components/site/site-view.tsx"),
    "creator-public-site.tsx gets the renderer as a prop (View)",
  );
  const sources = walk("src").filter(file => /\.(tsx?|mjs)$/.test(file));
  const importers = sources.filter(file =>
    staticImports(read(file)).some(
      specifier => resolve(file, specifier) === "src/components/creator/creator-public-site.tsx",
    ),
  );
  assert.deepEqual(importers, [], "creator-public-site.tsx is loaded with import() only");
});

test("zod stays out of the public JavaScript", () => {
  assert(!staticImports(read("src/lib/site-style.ts")).includes("zod"), "site-style.ts is part of the public renderer");
  const { files, packages } = staticGraph("src/components/site/public-site-view.tsx");
  assert(files.has("src/lib/site-style.ts"));
  assert(
    !packages.has("zod"),
    `public page imports zod via ${[...files].filter(file => staticImports(read(file)).includes("zod")).join(", ")}`,
  );
  const creator = staticGraph("src/components/creator/creator-public-site.tsx");
  assert(
    !creator.packages.has("zod"),
    `creator pages import zod via ${[...creator.files].filter(file => staticImports(read(file)).includes("zod")).join(", ")}`,
  );
});

test("visitors never download editor code, the whole icon set or parts their page does not show", () => {
  const { files } = staticGraph("src/components/site/public-site-view.tsx");
  const has = (file: string) => files.has(path.join("src", "components", "site", file));
  // Text fields, the picture dialog with upload and media library, and the link chip live in editing-fields.tsx.
  for (const file of ["editing.tsx", "editing-fields.tsx", "content-icon-full.tsx", "content-icon-set.ts"])
    assert(!has(file), `${file} must not be a static dependency of the public page`);
  // The consent dialog with the statistics client, the design chooser and section parts load on demand.
  for (const file of [
    "consent.tsx",
    "preview-switcher.tsx",
    "contact-form.tsx",
    "appointment-booking.tsx",
    "blog-feed.tsx",
    "visual-sections.tsx",
    "topic-search.tsx",
    "face-row.tsx",
    "newsletter-signup.tsx",
    "opening-status.tsx",
    "variants/hero-compositions.tsx",
  ])
    assert(!has(file), `${file} must not be a static dependency of the public page`);
  assert(
    ![...files].some(file => file.endsWith("lib/analytics/client.ts")),
    "the statistics client loads with the consent dialog",
  );
  const editable = read("src/components/site/editable.tsx");
  assert(dynamicImports(editable).includes("./editing"), "callers without the editing module still get it");
  // Opening, scaling and encoding a photo before its upload is editor work.
  assert(
    ![...files].some(file => /lib\/media-upload-(prepare|rules)\.ts$/.test(file)),
    "upload preparation is CMS code",
  );
  assert(staticGraph("src/components/site/editing-fields.tsx").files.has("src/lib/media-upload-prepare.ts"));
  assert.doesNotMatch(code(editable), /media-upload-|createImageBitmap|toBlob/, "editable.tsx prepares no uploads");
  assert.doesNotMatch(
    code(editable),
    /<dialog|contentEditable|\/api\/admin|FormData/,
    "editor markup belongs in editing-fields.tsx",
  );
  assert.match(
    read("src/components/site/editing-fields.tsx"),
    /registerSiteEditing\(\{ Text: EditableTextEditor, Image: EditableImageEditor, Link: ContentLinkEditor \}\);/,
  );
  // The CMS has the editor parts in its own bundle, so the preview renders them at once.
  for (const editor of [
    "src/components/admin/page-editor.tsx",
    "src/components/admin/blog-manager.tsx",
    "src/components/admin/design-studio.tsx",
  ])
    assert(staticImports(read(editor)).includes("@/components/site/editing"), `${editor} imports the editing module`);
  // Every part the public page loads on demand is registered there under the same name.
  const registered = read("src/components/site/editing.tsx")
    .match(/registerSectionParts\(\{([^}]+)\}\)/)![1]
    .split(",")
    .map(name => name.trim())
    .filter(Boolean);
  const parts = ["src/components/site/site-view.tsx", "src/components/site/content-icon.tsx"].flatMap(file =>
    [...read(file).matchAll(/sectionPart\(\s*"(\w+)",\s*dynamic\(\(\) => import\(/g)].map(match => match[1]),
  );
  assert(parts.length >= 14);
  assert.deepEqual([...parts].sort(), [...registered].sort());
});

test("client bundles keep zod off eval and ship only the German locale", () => {
  // zod probes `new Function` on first use; a Content-Security-Policy without 'unsafe-eval' (also report-only) logs that.
  assert.match(read("src/lib/zod-csp.ts"), /config\(\{ jitless: true \}\)/);
  // Client entry points that reach zod: imported by a server file or loaded on demand, outside another entry's bundle.
  for (const entry of [
    "src/components/admin/admin-app.tsx",
    "src/components/admin/agent-consent.tsx",
    "src/components/assistant/assistant-showcase.tsx",
    "src/components/creator/demo/demo-cms.tsx",
    "src/components/site/newsletter-showcase.tsx",
    "src/components/site/proposal-decision.tsx",
  ]) {
    assert(staticGraph(entry).packages.has("zod"), `${entry} reaches zod`);
    assert.equal(staticImports(read(entry))[0], "@/lib/zod-csp", `${entry} imports zod-csp first`);
  }
  const config = read("src/lib/zod-config.ts");
  assert.match(config, /from "zod\/v4\/locales\/de\.js"/);
  assert.doesNotMatch(code(config), /z\.locales/, "z.locales pulls every language into the browser");
});

test("Barlow Condensed is not preloaded and swaps in over a size-adjusted fallback", () => {
  const fonts = read("src/app/fonts.ts");
  const barlow = fonts.slice(fonts.indexOf("export const creatorDisplayFont"));
  assert.match(barlow, /preload: false/);
  assert.match(barlow, /display: "swap"/);
  const globals = read("src/app/globals.css");
  assert.match(
    globals,
    /@font-face \{\s*font-family: "Barlow Condensed Fallback";\s*src: local\("Arial"\);[^}]*size-adjust: [\d.]+%;\s*\}/,
  );
  assert.match(globals, /--font-cinematic: "Barlow Condensed", "Barlow Condensed Fallback", sans-serif/);
});

test("public files: versioned names are immutable, other assets are cached for a day, pages never", async () => {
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
  const day = "public, max-age=86400, stale-while-revalidate=604800",
    year = "public, max-age=31536000, immutable";
  for (const file of [
    "/media/placeholder-landscape.svg",
    "/cms-fonts/inter-latin-wght-normal.woff2",
    "/workspace-app/cms-192.png",
    "/placeholders/visual-starter/editorial.webp",
    "/social-studio/fonts/syne.woff2",
    "/assets/motion-story/models/joinery.glb",
    "/assets/drive-v8-engine.jpg",
    "/icon.svg",
  ])
    assert.equal(cacheControl(file), day, file);
  for (const file of [
    "/assets/motion-story/aperture-v1.mp4",
    "/assets/motion-story/atelier-v2/film.mp4",
    "/media/hero-v12.webp",
  ])
    assert.equal(cacheControl(file), year, file);
  assert.equal(cacheControl("/media/placeholder-landscape.svg", { v: "2" }), year);
  for (const page of [
    "/",
    "/leistungen",
    "/media",
    "/media-kit",
    "/assets",
    "/downloads/beispiel.txt",
    "/pdf-worker.mjs",
  ])
    assert.equal(cacheControl(page), undefined, page);
  assert.equal(cacheControl("/workspace-sw.js"), "no-store");
  assert.equal(cacheControl("/admin/inhalte"), "private, no-store");
});
