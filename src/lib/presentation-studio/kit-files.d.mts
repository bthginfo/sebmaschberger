/** Types of kit-files.mjs (reading kit sources and brand packages from disk, Node only). */
import type { BrandInput, KitSources } from "./compose.mjs";
export const MODULE_DIR: string;
export const KIT_DIR: string;
export const NEUTRAL_BRAND_DIR: string;
export const SITE_FONT_DIR: string;
export function readKit(kitDir?: string): KitSources;
export function dataUrl(file: string): string;
export function readBrand(brandDir?: string): BrandInput & {
  colors: { dark: Record<string, unknown>; light: Record<string, unknown>; paper?: Record<string, string> };
};
export function withSiteFonts<T extends { fonts: Record<string, unknown> }>(brand: T, fontDir?: string): T & BrandInput;
export function lineMetricsOf(sfnt: Buffer): { ascent: number; descent: number; lineGap: number } | null;
