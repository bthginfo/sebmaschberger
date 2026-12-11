export const colorModeStorageKey = "seb-color-mode";
export const themeColors = { dark: "#121210", light: "#f8f5ee" } as const;
export type SiteColorMode = keyof typeof themeColors;

// Run before the site paints, including on a direct visit to a translated URL.
export const colorModeBootstrap = `try {
  if (localStorage.getItem(${JSON.stringify(colorModeStorageKey)}) === "light") {
    document.documentElement.dataset.sebMode = "light";
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute("content", ${JSON.stringify(themeColors.light)}));
  }
} catch {}`;

// The site's dark appearance is prerendered on <html> (src/app/layout.tsx). Before the first paint this script applies
// a stored light choice on public pages and removes the site appearance from the CMS and the members area.
const privateWorkspace = /^\/(?:admin|members)(?:\/|$)/;
export const colorModeScript = `if (${privateWorkspace}.test(location.pathname)) { delete document.documentElement.dataset.sebSite; delete document.documentElement.dataset.sebMode; } else { ${colorModeBootstrap} }`;
// The CMS and the members area run scripts by nonce only (src/proxy.ts), and the prerendered root layout cannot carry
// a nonce. Their policy therefore names exactly this script by its SHA-256 hash; without it the site's dark page colours
// would stay on <html> there. tests/site-color-mode-csp.test.ts fails with the new value when the script changes.
export const colorModeScriptHash = "sha256-2wy3IwVPUpekfxOb0ZPaAQEww9M+jM0S6vffj8ivtKM=";
