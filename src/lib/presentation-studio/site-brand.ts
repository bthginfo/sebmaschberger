import { contrast, hexToOklch, isHexColor, normalizeHex, oklchToHex, type Oklch } from "../cms-accent";
import { CMS_TYPEFACES, type CmsTypeface } from "../cms-typefaces";
import { studioLanguage } from "../site-languages";
import type { ColorPalette, SiteConfig } from "../types";
import { contrastReport } from "./compose.mjs";

/**
 * Brand package of the Presentation Studio from the design settings of a website (CMS → Design).
 * Pure: the caller resolves files. `logo` takes data URLs (the studio loads nothing from outside its file);
 * `fonts.*.typeface` names a CMS typeface whose files `withSiteFonts()` (kit-files.mjs) adds on the server.
 */
export interface SiteBrandInput {
  id: string;
  name: string;
  legalName: string;
  domain: string;
  lang: "de" | "en";
  claims: string[];
  logo: { dark?: string; light?: string; mark?: string; markLight?: string };
  favicon?: string;
  fonts: {
    sans: { family: string; typeface: CmsTypeface; faces: [] };
    mono: { family: string; typeface: CmsTypeface; faces: [] };
  };
  colors: { dark: Record<string, unknown>; light: Record<string, unknown>; paper?: Record<string, string> };
  texts: { de: { footer: string }; en: { footer: string } };
}

export interface SiteBrandOptions {
  /** Public address of the website (Settings → siteUrl); its host becomes the example domain. */
  siteUrl?: string;
  /** Logo for dark backgrounds and for light backgrounds, as data URLs (one may be missing). */
  logo?: { dark?: string; light?: string };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const tone = (seed: Oklch, l: number, c: number, shift = 0) =>
  oklchToHex({ l: clamp(l, 0, 1), c: Math.max(0, c), h: (seed.h + shift + 360) % 360 });
const hex = (value: unknown, fallback: string) => (isHexColor(value) ? normalizeHex(value) : fallback);
const rgba = (color: string, alpha: number) => {
  const n = Number.parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

/** Moves the lightness of a colour until the test passes (or the end of the scale is reached). */
function until(color: string, direction: -1 | 1, test: (value: string) => boolean): string {
  let current = hexToOklch(color);
  for (let step = 0; step < 100 && !test(oklchToHex(current)); step++)
    current = { ...current, l: clamp(current.l + direction * 0.01, 0, 1) };
  return oklchToHex(current);
}

/** The palette of the active design (CMS → Design → Farben), else the base theme colours. */
function sitePalette(config: SiteConfig): Partial<ColorPalette> {
  const theme = config.theme;
  const variant = config.designVariant ?? 1;
  const palette = theme.palettes?.[variant] || theme.palettes?.[1];
  return { primary: theme.primary, accent: theme.accent, background: theme.background, ...palette };
}

/** Dark stage, light stage and paper derived from the brand colours, every text role checked for contrast. */
export function siteBrandColors(config: SiteConfig) {
  const palette = sitePalette(config);
  const accentIn = hex(config.theme.brandColor || palette.accent, "#2563c9");
  const primary = hex(palette.primary, accentIn);
  const seed = hexToOklch(accentIn);
  const base = hexToOklch(primary);
  // Dark stage: the primary colour when it is already dark, otherwise a deep tone of its hue.
  const stage = base.l < 0.3 ? base : { l: 0.17, c: Math.min(base.c, 0.035), h: base.h };
  const bg = oklchToHex({ l: clamp(stage.l, 0.12, 0.2), c: Math.min(stage.c, 0.05), h: stage.h });
  const bgOk = hexToOklch(bg);
  const accentDark = until(accentIn, 1, value => contrast(value, bg) >= 6);
  const action = until(accentIn, -1, value => contrast("#ffffff", value) >= 4.8);
  const actionOk = hexToOklch(action);
  const accentLight = until(accentIn, -1, value => contrast(value, "#ffffff") >= 4.8);
  const inkLight =
    isHexColor(palette.text) && contrast(palette.text, "#ffffff") >= 9
      ? normalizeHex(palette.text)
      : tone(bgOk, 0.24, Math.min(bgOk.c, 0.04));
  const dark = {
    bg,
    bgTop: tone(bgOk, bgOk.l + 0.035, bgOk.c + 0.01),
    bgBottom: tone(bgOk, bgOk.l - 0.05, bgOk.c),
    surface: tone(bgOk, bgOk.l + 0.075, bgOk.c + 0.012),
    surfaceCode: tone(bgOk, bgOk.l - 0.03, bgOk.c),
    surfacePanel: tone(bgOk, bgOk.l - 0.015, bgOk.c),
    ink: "#ffffff",
    soft: "rgba(255, 255, 255, 0.82)",
    muted: "rgba(255, 255, 255, 0.68)",
    faint: "rgba(255, 255, 255, 0.5)",
    brand: accentIn,
    action,
    actionHover: tone(actionOk, actionOk.l + 0.05, actionOk.c),
    actionDeep: tone(actionOk, actionOk.l - 0.05, actionOk.c),
    accent: accentDark,
    accentStrong: until(accentIn, 1, value => contrast(value, bg) >= 4),
    accentPale: tone(seed, 0.9, Math.min(seed.c, 0.08)),
    chart: [
      tone(seed, 0.9, Math.min(seed.c, 0.08)),
      accentDark,
      tone(seed, 0.74, seed.c, 40),
      tone(seed, 0.8, seed.c * 0.8, -50),
      tone(seed, 0.82, 0.09, 180),
      "#f2b65f",
    ],
  };
  const light = {
    bg: "#ffffff",
    bgTop: "#ffffff",
    bgBottom: tone(bgOk, 0.965, 0.012),
    surface: tone(bgOk, 0.97, 0.014),
    surfaceCode: tone(bgOk, 0.985, 0.006),
    surfacePanel: "#ffffff",
    ink: inkLight,
    soft: rgba(inkLight, 0.84),
    muted: rgba(inkLight, 0.7),
    faint: rgba(inkLight, 0.56),
    brand: accentIn,
    action,
    actionHover: tone(actionOk, actionOk.l - 0.05, actionOk.c),
    actionDeep: tone(actionOk, actionOk.l - 0.09, actionOk.c),
    accent: accentLight,
    accentStrong: until(accentIn, -1, value => contrast(value, "#ffffff") >= 6.5),
    accentPale: until(accentIn, -1, value => contrast(value, "#ffffff") >= 3.2),
    chart: [
      tone(seed, 0.36, seed.c),
      accentLight,
      tone(seed, 0.55, seed.c, 40),
      tone(seed, 0.6, seed.c * 0.8, -50),
      tone(seed, 0.86, 0.05),
      "#c0761f",
    ],
  };
  return { dark, light };
}

const typefaceOf = (value: unknown, fallback: CmsTypeface): CmsTypeface =>
  typeof value === "string" && Object.hasOwn(CMS_TYPEFACES, value) ? (value as CmsTypeface) : fallback;

export function brandFromSiteConfig(config: SiteConfig, options: SiteBrandOptions = {}): SiteBrandInput {
  const lang = studioLanguage(config);
  let domain = "";
  try {
    if (options.siteUrl) domain = new URL(options.siteUrl).hostname.replace(/^www\./, "");
  } catch {
    domain = "";
  }
  if (!domain && /@([a-z0-9.-]+\.[a-z]{2,})$/i.test(config.email || ""))
    domain = (config.email.match(/@([a-z0-9.-]+\.[a-z]{2,})$/i) as RegExpMatchArray)[1].toLowerCase();
  const body = typefaceOf(config.theme.bodyFont, config.theme.font === "dm-sans" ? "dm-sans" : "manrope");
  const footer = [config.legalName || config.name, config.city].filter(Boolean).join(" · ");
  const logoUrl = (value: string | undefined) => (value && /^data:image\//.test(value) ? value : undefined);
  return {
    id: "site",
    name: config.name || "Website",
    legalName: config.legalName || "",
    domain,
    lang,
    claims: [config.tagline].filter((claim): claim is string => Boolean(claim && claim.trim())),
    logo: {
      dark: logoUrl(options.logo?.dark) || logoUrl(options.logo?.light),
      light: logoUrl(options.logo?.light) || logoUrl(options.logo?.dark),
    },
    fonts: {
      sans: { family: CMS_TYPEFACES[body][0], typeface: body, faces: [] },
      mono: { family: CMS_TYPEFACES["fira-code"][0], typeface: "fira-code", faces: [] },
    },
    colors: siteBrandColors(config),
    texts: { de: { footer }, en: { footer } },
  };
}

/** Contrast of the derived colours (text roles and text on the action colour, dark and light). */
export const siteBrandContrast = (config: SiteConfig) => {
  const { dark, light } = siteBrandColors(config);
  return contrastReport({
    dark: { ...dark, surface: dark.surface, onAction: "#ffffff" },
    light: { ...light, onAction: "#ffffff" },
  });
};
