import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminLogin } from "../src/components/admin/admin-login";
import { AdminLanguageContext, useAdminLanguage } from "../src/components/admin/admin-language";
import { adminWorkspaceEnglish } from "../src/lib/admin-i18n/workspace.en";
import {
  loginClasses,
  loginStylesheet,
  loginStylesheetFile,
  workspaceStylesheets,
} from "../scripts/build-login-css.mjs";

// Guards what the CMS downloads: the sign-in page gets its form and nothing of the workspace, the workspace frame
// gets no area before it is opened, and the English dictionaries are fetched only for an English CMS.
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
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, path.join(base, "index.ts")])
    if (existsSync(path.join(root, candidate)) && statSync(path.join(root, candidate)).isFile()) return candidate;
  return null;
}
/** Every project file reachable from the entries through static imports, plus the packages they name. */
function staticGraph(...entries: string[]) {
  const files = new Set<string>(),
    packages = new Set<string>(),
    queue = [...entries];
  while (queue.length) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    if (!/\.(tsx?|mjs)$/.test(file)) continue;
    for (const specifier of staticImports(read(file))) {
      const target = resolve(file, specifier);
      if (target) queue.push(target);
      else if (!specifier.startsWith(".") && !specifier.startsWith("@/")) packages.add(specifier);
    }
  }
  return { files, packages };
}

const areasFile = "src/components/admin/workspace-areas.tsx";
const frame = ["src/app/admin/page.tsx", "src/components/admin/admin-app.tsx"];
/** The areas of the workspace and the parts above it (review, tour); each is fetched when it is opened. */
const areas = [
  "src/components/admin/appointments-manager.tsx",
  "src/components/admin/blog-manager.tsx",
  "src/components/admin/business-studio.tsx",
  "src/components/admin/commerce-manager.tsx",
  "src/components/admin/dashboard-help.tsx",
  "src/components/admin/design-studio.tsx",
  "src/components/admin/guided-tour.tsx",
  "src/components/admin/help-panel.tsx",
  "src/components/admin/inquiry-inbox.tsx",
  "src/components/admin/media-manager.tsx",
  "src/components/admin/page-editor.tsx",
  "src/components/admin/page-overview.tsx",
  "src/components/admin/publication-review.tsx",
  "src/components/admin/reservations-manager.tsx",
  "src/components/admin/restaurant-menu-manager.tsx",
  "src/components/admin/route-template-editor.tsx",
  "src/components/admin/security-center.tsx",
  "src/components/admin/site-settings.tsx",
  "src/components/admin/team-panel.tsx",
  "src/components/workspace-app/workspace-app-settings.tsx",
];

test("the workspace frame holds no area: each one is fetched when it is opened", () => {
  const listed = dynamicImports(read(areasFile))
    .map(specifier => resolve(areasFile, specifier))
    .sort();
  assert.deepEqual(listed, [...areas].sort(), "workspace-areas.tsx names every area as import()");
  const { files } = staticGraph(...frame);
  assert(files.has(areasFile), "the frame renders the areas through workspace-areas.tsx");
  for (const area of areas) assert(!files.has(area), `${area} is a static import of the workspace frame`);
  // What the areas bring along stays with them: the editor, the section library, the help texts, the assistant.
  for (const file of [
    "src/components/site/site-view.tsx",
    "src/components/admin/section-library-dialog.tsx",
    "src/components/admin/help-guide-viewer.tsx",
    "src/components/assistant/assistant.tsx",
    "src/components/admin/cms-assistant.tsx",
    "src/lib/section-library.ts",
    "src/lib/help-guides.ts",
    "src/lib/assistant/pages.ts",
    "src/lib/validation.ts",
  ]) {
    assert(existsSync(path.join(root, file)), `${file} exists`);
    assert(!files.has(file), `${file} reached the workspace frame`);
  }
  const browser = staticGraph("src/components/admin/admin-app.tsx").files;
  assert(![...browser].some(file => file.endsWith(".json")), "the frame bundles no data file");
  // The four studios keep their own loaders (tests/flyer-studio-module.test.ts and the other module tests).
  // A website that removed a studio has neither the loader nor its test.
  for (const loader of ["social-studio", "flyer-studio", "presentation-studio", "post-planner"]) {
    const file = `src/components/admin/${loader}-loader.tsx`;
    if (existsSync(path.join(root, file))) assert(files.has(file), loader);
  }
  assert.match(read("src/components/admin/cms-assistant-loader.tsx"), /import\("\.\/cms-assistant"\)/);
});

test("an area that is loading or cannot be fetched says so, with another try", () => {
  const source = read(areasFile);
  const parts = read("src/components/admin/workspace-area.tsx");
  // Every area goes through the two helpers, so all of them share loading state and recovery.
  const helpers = code(source).match(/dynamic\(/g) ?? [];
  assert.equal(helpers.length, 2, "area() and overlay() are the only next/dynamic calls");
  for (const helper of ["function area<", "function overlay<"]) {
    const body = source.slice(source.indexOf(helper), source.indexOf("\n}\n", source.indexOf(helper)));
    assert.match(body, /dynamic\(\s*\(\) =>\s*loadArea\(/, helper);
    assert.match(body, /ssr: false/, helper);
    assert.match(body, /loading: \(\) => <(Area|Overlay)Loading label=\{label\} \/>/, helper);
    assert.match(body, /<(Area|Overlay)Unavailable/, helper);
  }
  assert.match(parts, /<section className="cms-empty" style=\{\{ flex: 1 \}\} role="status" aria-live="polite"/);
  assert.match(parts, /<div className="cms-toasts" role="status" aria-live="polite"/);
  assert.match(parts, /<p role="alert">\{unavailableText\(t, label\)\}<\/p>\s*<RetryButton/);
  assert.match(parts, /const loadingDelay = \d+;/, "fast loads show no loading text");
  // React keeps a failed lazy component forever; loadArea resolves to a stand-in that asks again instead.
  assert.match(parts, /return load\(\)\.then\(\s*component => \(Loaded = component\),\s*\(\) => Recovering,\s*\);/);
  assert.doesNotMatch(code(parts), /location\.reload/, "a retry never reloads the page (unsaved work stays)");
  const labels = [...source.matchAll(/\b(?:area|overlay)\(\s*"([^"]+)"/g)].map(match => match[1]);
  assert(labels.length >= areas.length, "every area has a label");
  for (const text of [
    ...labels,
    "Der Bereich „{panel}“ wird geladen …",
    "Der Bereich „{panel}“ konnte nicht geladen werden. Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.",
    "Erneut versuchen",
    "Meldung schließen",
  ]) {
    assert(
      adminWorkspaceEnglish.some(dictionary => Object.hasOwn(dictionary, text)),
      `English text for: ${text}`,
    );
  }
});

test("areas of switched-off modules are not fetched ahead of time", () => {
  const source = read(areasFile);
  const core = /const coreViews = new Set\(\[([\s\S]*?)\]\);/.exec(source)?.[1] ?? "";
  const views = [...core.matchAll(/"([^"]+)"/g)].map(match => match[1]);
  assert(views.includes("pages") && views.includes("editor") && views.includes("settings"), core);
  for (const optional of ["commerce", "restaurant-menu", "reservations", "appointments"])
    assert(!views.includes(optional), `${optional} belongs to an optional module`);
  // The address decides the first area; only an area every workspace has is fetched before the data has arrived.
  assert.match(source, /if \(coreViews\.has\(view\)\) for \(const name of byView\[view\] \?\? \[\]\)/);
  assert.match(read("src/app/admin/page.tsx"), /<WorkspaceAreaPreload view=\{requested\} \/>/);
  // Ahead of the click: the page editor from overview and page list when the browser is idle, any entry on hover/focus.
  assert.match(source, /useIdlePreload\(nextSteps\(/);
  assert.match(source, /preloadQuietly\(modules\.pageEditor\)/);
  const navigation = read("src/components/admin/workspace-navigation.tsx");
  assert.match(navigation, /onPointerEnter=\{\(\) => preloadWorkspaceArea\(item\.id\)\}/);
  assert.match(navigation, /onFocus=\{\(\) => preloadWorkspaceArea\(item\.id\)\}/);
  // Data saver and 2G connections fetch on the click only.
  assert.match(read("src/components/admin/workspace-area.tsx"), /!connection\?\.saveData && !\/\(\^\|-\)2g\$\//);
});

test("the English dictionaries are reached through import() only", () => {
  const catalogue = "src/lib/admin-i18n/workspace.en.ts";
  const dictionaries = walk("src/lib/admin-i18n").filter(file => file.endsWith(".en.ts"));
  assert(dictionaries.includes(catalogue), dictionaries.join(", "));
  const sources = walk("src").filter(file => /\.(tsx?|mjs)$/.test(file));
  const lazy = new Set<string>();
  for (const file of sources) {
    const source = read(file);
    for (const specifier of staticImports(source)) {
      const target = resolve(file, specifier);
      if (target && dictionaries.includes(target))
        assert.equal(file, catalogue, `${file} imports ${target} statically: German sessions would download it`);
    }
    for (const specifier of dynamicImports(source)) {
      const target = resolve(file, specifier);
      if (target && dictionaries.includes(target)) lazy.add(target);
    }
  }
  // Each dictionary is either requested on its own or part of the workspace catalogue.
  const bundled = staticImports(read(catalogue)).map(specifier => resolve(catalogue, specifier));
  for (const file of dictionaries)
    assert(lazy.has(file) || bundled.includes(file), `${file} is not requested anywhere`);
  assert(lazy.has(catalogue));
  // The provider of CMS, sign-in page and members area, and the two studios with their own dictionary.
  for (const [file, specifier] of [
    ["src/components/admin/admin-language-provider.tsx", "@/lib/admin-i18n/workspace.en"],
    ["src/components/admin/flyers/i18n.ts", "@/lib/admin-i18n/flyers.en"],
    ["src/components/admin/presentations/i18n.ts", "@/lib/admin-i18n/presentations.en"],
  ]) {
    if (!existsSync(path.join(root, file))) continue;
    assert(dynamicImports(read(file)).includes(specifier), file);
    assert.match(read(file), /englishCatalogue\(/, file);
  }
  for (const layout of [
    "src/app/admin/layout.tsx",
    "src/app/(cms-login)/admin/login/layout.tsx",
    "src/app/members/layout.tsx",
  ])
    assert.match(read(layout), /<AdminLanguageProvider/, layout);
  // The server knows the language from the cookie, so an English page is English in its first markup (the provider
  // suspends until the dictionary is there); a change at runtime is a transition that keeps the current screen.
  const provider = read("src/components/admin/admin-language-provider.tsx");
  assert.match(provider, /const dictionaries = useEnglishCatalogue\(english, requested\);/);
  assert.match(provider, /startLanguageChange\(\(\) => \{\s*setPreferredLanguage\(nextLanguage\);/);
  assert.match(
    read("src/lib/admin-i18n/catalogue.ts"),
    /return catalogue\.loaded \?\? use\(catalogue\.load\(\)\) \?\? undefined;/,
  );
});

test("the sign-in page loads its form and its own stylesheet, nothing of the workspace", () => {
  const page = "src/app/(cms-login)/admin/login/page.tsx";
  const layout = "src/app/(cms-login)/admin/login/layout.tsx";
  // Outside src/app/admin, so the CMS layout with all stylesheets of the workspace is not its parent.
  assert(!existsSync(path.join(root, "src/app/admin/login/page.tsx")), "the sign-in page left the CMS layout");
  const { files } = staticGraph(page, layout);
  const sheets = [...files].filter(file => file.endsWith(".css"));
  assert.deepEqual(sheets, [loginStylesheetFile]);
  for (const file of files)
    assert(
      !/admin-app|workspace-area|workspace-navigation|module-panel|\.en\.ts$|components\/(site|assistant|social)\//.test(
        file,
      ),
      `${file} is workspace code`,
    );
  // What the browser gets: the form, the shared form parts, the language provider and the app registration.
  const client = staticGraph(
    "src/components/admin/admin-login.tsx",
    "src/components/admin/admin-language-provider.tsx",
    "src/components/workspace-app/worker-registration.tsx",
  );
  assert.deepEqual(
    [...client.files].sort(),
    [
      "src/components/admin/admin-language-provider.tsx",
      "src/components/admin/admin-language.tsx",
      "src/components/admin/admin-login.tsx",
      "src/components/admin/admin-ui.tsx",
      "src/components/workspace-app/worker-registration.tsx",
      "src/lib/admin-i18n/catalogue.ts",
      "src/lib/admin-i18n/locale.ts",
      "src/lib/admin-request.ts",
      // Where a dialog starts and what its focus returns to: two small functions of the shared dialog in admin-ui.
      "src/lib/dialog-focus.ts",
      "src/lib/workspace-push/model.ts",
    ],
    "a new import of the sign-in page reaches every person who signs in",
  );
  assert.deepEqual([...client.packages].sort(), ["lucide-react", "next/dynamic", "react"]);
  // Same frame as the CMS layout: language, installable app, font, no caching of the session check.
  const source = read(layout);
  for (const part of [
    /cmsMetadata\("\/admin\/login"\)/,
    /export const dynamic = "force-dynamic";/,
    /preloadWorkspaceFont\(\);/,
    /<WorkspaceWorkerRegistration scope="cms" \/>/,
  ])
    assert.match(source, part);
  assert.match(read("src/app/admin/layout.tsx"), /cmsMetadata\("\/admin"\)/);
});

test("the sign-in stylesheet is the current extract of the CMS stylesheets", async () => {
  const sheets: string[] = workspaceStylesheets();
  const layout = read("src/app/admin/layout.tsx");
  assert.equal(sheets.length, (layout.match(/^import "[^"]+\.css";$/gm) ?? []).length);
  assert(sheets.includes("src/styles/admin.css") && sheets.includes("src/styles/cms-glass.css"), sheets.join(", "));
  for (const sheet of sheets) assert(existsSync(path.join(root, sheet)), sheet);
  assert.equal(
    read(loginStylesheetFile),
    await loginStylesheet(),
    "src/styles/admin-login.css is out of date. Run: npm run styles:login",
  );
  // Every class the page can show is part of the extract's list; a new one would otherwise lose its rules.
  const language = { ...useAdminLanguageFallback(), hasProvider: true };
  const render = (props: Parameters<typeof AdminLogin>[0]) =>
    renderToStaticMarkup(
      createElement(AdminLanguageContext.Provider, { value: language }, createElement(AdminLogin, props)),
    );
  const markup = [
    render({}),
    render({ teamLogin: "anna" }),
    render({ returnTo: "/admin/agents/authorize?x=1" }),
    render({ unavailable: true }),
  ].join("");
  const rendered = new Set(
    [...markup.matchAll(/class="([^"]*)"/g)].flatMap(match => match[1].split(/\s+/).filter(Boolean)),
  );
  // Shown after an interaction: the error message and the busy button.
  for (const name of ["cms-notice--error", "cms-spin"]) rendered.add(name);
  // Icons carry the class names of lucide-react, which no CMS stylesheet uses.
  const own = [...rendered].filter(name => !name.startsWith("lucide"));
  assert.deepEqual(own.sort(), [...(loginClasses as string[])].sort());
  const login = read("src/components/admin/admin-login.tsx");
  assert.match(login, /<Notice tone="error">/);
  assert.match(login, /busy=\{busy\}/);
  // The extract leaves the workspace behind.
  const css = read(loginStylesheetFile);
  assert.match(css, /\.cms-login-panel \{/);
  assert.match(css, /@keyframes cms-spin/);
  assert.doesNotMatch(css, /\.cms-(sidebar|editor|toast|dialog|table|canvas)/);
  assert(css.length < 40_000, `the extract grew to ${css.length} bytes`);
});

function useAdminLanguageFallback() {
  let value: ReturnType<typeof useAdminLanguage> | undefined;
  renderToStaticMarkup(
    createElement(() => {
      value = useAdminLanguage();
      return null;
    }),
  );
  return value!;
}
