import "server-only";
import path from "node:path";
import { composeStudio, renderGuide, normalizeBrand } from "../presentation-studio/compose.mjs";
import type { BrandInput, KitSources } from "../presentation-studio/compose.mjs";
import { existsSync } from "node:fs";
import { readBrand, readKit, withSiteFonts } from "../presentation-studio/kit-files.mjs";
import { brandFromSiteConfig } from "../presentation-studio/site-brand";
import { getDraftConfig, getSettings } from "../db";
import { studioLanguage } from "../site-languages";
import type { SiteConfig } from "../types";
import { logoVariants } from "./media";
import { RESPONSE_BUDGET_BYTES, type PinnedBrandConfig, type PresentationBrand } from "./model";

// The studio document of the CMS: the kit of src/lib/presentation-studio (one engine, one CSP hash for every website)
// with the brand package derived from the website's design settings (or the copy a presentation was pinned to).
// Kit files are read from the project folder (outputFileTracingIncludes in next.config.ts brings them into the
// function bundle) and kept in memory for the lifetime of the server instance.

const kitDir = () => path.join(/* turbopackIgnore: true */ process.cwd(), "src", "lib", "presentation-studio", "kit");
const fontDir = () => path.join(/* turbopackIgnore: true */ process.cwd(), "src", "assets", "flyer-fonts");
let kitCache: KitSources | null = null;
export async function currentLogo(config: SiteConfig) {
  return logoFor(config.theme.logo?.url);
}

export function studioKit(): KitSources {
  if (!kitCache || process.env.NODE_ENV === "development") kitCache = readKit(kitDir());
  return kitCache;
}

/** The part of the design settings a pinned presentation keeps. */
export function pinnedConfigOf(config: SiteConfig): PinnedBrandConfig {
  const theme = config.theme as unknown as Record<string, unknown>;
  const keep = [
    "primary",
    "accent",
    "background",
    "text",
    "brandColor",
    "palettes",
    "bodyFont",
    "headingFont",
    "font",
    "logo",
  ];
  return {
    name: config.name,
    legalName: config.legalName,
    city: config.city,
    tagline: config.tagline,
    email: config.email,
    defaultWebsiteLanguage: studioLanguage(config),
    designVariant: config.designVariant,
    theme: Object.fromEntries(
      keep.filter(key => theme[key] !== undefined).map(key => [key, structuredClone(theme[key])]),
    ),
  };
}

const logoCache = new Map<string, { light?: string; dark?: string }>();
async function logoFor(url: string | undefined) {
  if (!url) return {};
  if (!logoCache.has(url)) {
    if (logoCache.size > 20) logoCache.clear();
    logoCache.set(url, await logoVariants(url));
  }
  return logoCache.get(url)!;
}

/** Brand package for a presentation: live from the saved design settings, or the pinned copy. */
export async function presentationBrand(brand: PresentationBrand) {
  const settings = await getSettings();
  let config: SiteConfig;
  let logo: { light?: string; dark?: string };
  if (brand.mode === "pinned") {
    const draft = await getDraftConfig();
    config = { ...draft, ...brand.config, theme: { ...draft.theme, ...brand.config.theme } } as SiteConfig;
    logo = brand.logo ?? {};
  } else {
    config = await getDraftConfig();
    logo = await logoFor(config.theme.logo?.url);
  }
  return withSiteExtras(withSiteFonts(brandFromSiteConfig(config, { siteUrl: settings.siteUrl, logo }), fontDir()));
}

/**
 * Optional project brand extras in `src/lib/presentation-studio/brands/site/brand.json` (not part of the starter):
 * brand CSS (motifs, chapter pictures), images, stage backgrounds, texts and claims on top of the brand from the design
 * settings; colours, logo and fonts only when the file names them. Lets a website keep signature elements the design
 * settings cannot express. Read once per server instance.
 */
let extras: Partial<BrandInput> | null | undefined;
function siteExtras(): Partial<BrandInput> | null {
  if (extras === undefined || process.env.NODE_ENV === "development") {
    const dir = path.join(
      /* turbopackIgnore: true */ process.cwd(),
      "src",
      "lib",
      "presentation-studio",
      "brands",
      "site",
    );
    try {
      extras = existsSync(/* turbopackIgnore: true */ path.join(dir, "brand.json")) ? readBrand(dir) : null;
    } catch (error) {
      console.error("[presentation-studio] brands/site", error instanceof Error ? error.message : error);
      extras = null;
    }
  }
  return extras;
}

/**
 * The start deck of the project brand package (`deck` in brands/site/brand.json) for a new presentation in the package's
 * language (`lang`, default German); null without one, then the generic start deck of the store applies.
 */
export function siteStartDeck(lang: "de" | "en"): string | null {
  const brand = siteExtras();
  const deck = typeof brand?.deck === "string" ? brand.deck.trim() : "";
  return deck && (brand?.lang ?? "de") === lang ? `${deck}\n` : null;
}

function withSiteExtras<T extends BrandInput>(brand: T): T {
  const extras = siteExtras();
  if (!extras) return brand;
  const texts = {
    de: { ...(brand.texts?.de ?? {}), ...(extras.texts?.de ?? {}) },
    en: { ...(brand.texts?.en ?? {}), ...(extras.texts?.en ?? {}) },
  };
  const fonts =
    extras.fonts && (extras.fonts as BrandInput["fonts"]).sans?.faces?.length
      ? (extras.fonts as BrandInput["fonts"])
      : brand.fonts;
  const logo = extras.logo && (extras.logo as BrandInput["logo"])?.dark ? extras.logo : brand.logo;
  return {
    ...brand,
    texts,
    fonts,
    logo,
    ...(extras.colors ? { colors: extras.colors } : {}),
    ...(extras.css ? { css: extras.css } : {}),
    ...(extras.stage ? { stage: extras.stage } : {}),
    ...(extras.claims?.length ? { claims: extras.claims } : {}),
    assets: { ...(brand.assets ?? {}), ...(extras.assets ?? {}) },
  };
}

export type StudioDocument = { html: string; csp: string; hash: string };

/**
 * The studio HTML for one presentation. `host` connects it to the page that embeds it (postMessage only; the CSP keeps
 * `connect-src 'none'`). `assets` may be a function: it gets the bytes left for data: URLs once the document without
 * them is measured (the whole response stays below RESPONSE_BUDGET_BYTES); what it leaves out follows through the host.
 */
export async function studioDocument(input: {
  id: string;
  script: string;
  assets: Record<string, string> | ((room: number) => Promise<Record<string, string>>);
  brand: PresentationBrand;
  host: {
    origin: string;
    rev: number;
    readonly: boolean;
    media: boolean;
    ai?: { connected: boolean; manage: boolean; site: string; download: boolean };
    key?: string;
  };
}): Promise<StudioDocument> {
  const kit = studioKit();
  const brand = await presentationBrand(input.brand);
  const compose = (assets: Record<string, string>) =>
    composeStudio({
      kit,
      brand,
      deck: input.script,
      data: { id: `presentation-${input.id}`, assets, host: input.host as { origin: string; rev: number } },
    });
  let result = compose(typeof input.assets === "function" ? {} : input.assets);
  if (typeof input.assets === "function") {
    const assets = await input.assets(RESPONSE_BUDGET_BYTES - Buffer.byteLength(result.html));
    if (Object.keys(assets).length) result = compose(assets);
  }
  // The document is always sandboxed (also when someone opens its address directly): an opaque origin without
  // access to the CMS. Only pages of this website may frame it.
  const csp = `${result.csp}; frame-ancestors 'self'; sandbox allow-scripts allow-popups allow-modals allow-downloads`;
  return { html: result.html, csp, hash: result.hash };
}

/** The AI guide for this website's brand (Markdown), for the MCP tools and "Mit KI erstellen". */
export async function brandGuide(): Promise<string> {
  return renderGuide(studioKit(), normalizeBrand(await presentationBrand({ mode: "live" })));
}
