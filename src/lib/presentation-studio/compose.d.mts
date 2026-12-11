/** Types of compose.mjs (offline single file of the Presentation Studio from kit sources and a brand package). */
import type { TemplateCategory } from "./catalogue.mjs";

export const STUDIO_VERSION: string;
export const COLOR_TOKENS: [string, string][];
export const PAPER_TOKENS: [string, string][];

export interface KitSources {
  engine: { name: string; source: string }[];
  styles: { name: string; source: string }[];
  library: TemplateCategory[];
  icons: { paths: Record<string, string>; aliases: Record<string, string> };
  guide: { parts: string[]; shortDe: string; shortEn: string };
  deckFormat: string;
  catalogue: string;
}
export interface BrandFontFace {
  weight: number;
  style?: "normal" | "italic";
  src: string;
  format?: string;
}
export interface BrandFont {
  family: string;
  faces: BrandFontFace[];
  pptx?: Record<string, string> | null;
  metrics?: Record<string, unknown> | null;
  fallback?: string | null;
  lineMetrics?: { ascent: number; descent: number; lineGap?: number } | null;
  typeface?: string;
}
/** Brand package with files resolved to data URLs (readBrand, withSiteFonts). */
export interface BrandInput {
  id?: string;
  name: string;
  legalName?: string;
  domain?: string;
  lang?: "de" | "en";
  claims?: string[];
  logo?: {
    dark?: string;
    light?: string;
    mark?: string;
    markLight?: string;
    size?: { w: number; h: number } | null;
    markSize?: { w: number; h: number } | null;
  };
  favicon?: string;
  fonts: { sans: BrandFont; mono?: BrandFont };
  colors: { dark: Record<string, unknown>; light: Record<string, unknown>; paper?: Record<string, string> };
  stage?: { dark?: string; light?: string };
  css?: string;
  assets?: Record<string, string>;
  deck?: string;
  texts?: { de?: Record<string, unknown>; en?: Record<string, unknown> };
  [key: string]: unknown;
}
export interface ContrastCheck {
  mode: "dark" | "light";
  role: string;
  ratio: number;
  min: number;
}
export interface NormalizedBrand {
  runtime: {
    id: string;
    name: string;
    legalName: string;
    domain: string;
    lang: "de" | "en";
    claims: string[];
    studioVersion: string;
    logo: Record<string, unknown>;
    colors: {
      dark: Record<string, string> & { chart: string[] };
      light: Record<string, string> & { chart: string[] };
      paper: Record<string, string>;
    };
    fonts: Record<string, unknown>;
    footer: { de: string; en: string };
  };
  fonts: { sans: BrandFont; mono?: BrandFont };
  texts: { de: Record<string, unknown>; en: Record<string, unknown> };
  favicon: string;
  css: string;
  stage: { dark?: string; light?: string };
  assets: Record<string, string>;
  deck: string;
  contrast: ContrastCheck[];
}
export function parseColor(value: unknown): [number, number, number, number] | null;
export function contrast(fg: string, bg: string): number;
export function contrastReport(colors: {
  dark: Record<string, unknown>;
  light: Record<string, unknown>;
}): ContrastCheck[];
export function normalizeBrand(input: BrandInput): NormalizedBrand;
export function fontFacesCss(brand: NormalizedBrand): string;
export function tokensCss(brand: NormalizedBrand): string;
export function minifyCss(css: string): string;
export function renderGuide(kit: KitSources, brand: NormalizedBrand): string;
export function stripExports(source: string): string;
export function engineScript(kit: KitSources): string;
export function sha256(text: string): string;
export interface ComposeOptions {
  minifyJs?: ((code: string) => string) | null;
  connectSrc?: string;
}
export interface ComposeData {
  id?: string;
  saved?: number;
  assets?: Record<string, string>;
  start?: string;
  host?: { origin: string; rev?: number | string | null };
  server?: unknown;
  home?: string;
}
export function composeStudio(input: {
  kit: KitSources;
  brand: BrandInput;
  deck?: string;
  data?: ComposeData;
  options?: ComposeOptions;
}): {
  html: string;
  hash: string;
  csp: string;
  guide: string;
  brand: NormalizedBrand;
  sizes: { total: number; css: number; engine: number; guide: number; brand: number; kit: number; assets: number };
};
