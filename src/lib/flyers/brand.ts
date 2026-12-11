// Brand data for flyers, read from the website: colours, fonts and logo from CMS → Design, the business details from the
// site settings. Nothing here is fixed to a particular business; every website fills its own templates.

import type { SiteConfig } from "../types";
import { siteFonts, type FlyerFontId } from "./fonts";

export interface SwatchColor {
  value: string;
  label: string;
}

/** Neutral print colours offered after the website's own colours in every colour picker. */
export const NEUTRAL_SWATCHES: SwatchColor[] = [
  { value: "#ffffff", label: "Weiß" },
  { value: "#000000", label: "Schwarz" },
  { value: "#2f3133", label: "Dunkelgrau" },
  { value: "#8b8e96", label: "Mittelgrau" },
  { value: "#d9dbe0", label: "Hellgrau" },
  { value: "#f4f2ec", label: "Papier" },
  { value: "#b3261e", label: "Signalrot" },
  { value: "#c47a12", label: "Bernstein" },
  { value: "#1e7a3c", label: "Grün" },
];

const hex = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Colours of the website (design settings) in the order the colour pickers list them, without duplicates. */
export function siteSwatches(config: Pick<SiteConfig, "theme"> | undefined): SwatchColor[] {
  if (!config) return [];
  const known = new Set(NEUTRAL_SWATCHES.map(swatch => swatch.value));
  const candidates: SwatchColor[] = [
    { value: config.theme.primary, label: "Website: Hauptfarbe" },
    { value: config.theme.accent, label: "Website: Akzent" },
    ...(config.theme.brandColor ? [{ value: config.theme.brandColor, label: "Website: Markenfarbe" }] : []),
    { value: config.theme.background, label: "Website: Hintergrund" },
  ];
  return candidates
    .filter(
      swatch =>
        hex(swatch.value) && !known.has(swatch.value.toLowerCase()) && (known.add(swatch.value.toLowerCase()), true),
    )
    .map(swatch => ({ ...swatch, value: swatch.value.toLowerCase() }));
}

/** File to show for a logo element. "Weiß" draws the logo's own file in white (alpha kept), in the editor and the PDF. */
export function logoFile(src: string, variant: "original" | "white"): { src: string; recolor: boolean } {
  return { src, recolor: variant === "white" };
}

export type FlyerLanguage = "de" | "en";
export interface BrandPalette {
  /** Main colour of the website: large areas, headlines on light grounds. */
  primary: string;
  /** Accent: small marks, rules, highlights. */
  accent: string;
  /** Light ground of the website. */
  paper: string;
  /** Running text on light grounds. */
  ink: string;
  /** Muted text on light grounds. */
  muted: string;
  /** Text on the primary colour. */
  onPrimary: string;
  /** Accent that reads on the primary colour. */
  accentOnPrimary: string;
  /** A light tint of the primary colour on paper for calm panels. */
  tint: string;
  /** The website's accent as chosen, for decorative areas (no text on it). */
  highlight: string;
  /** Hairlines on light and on primary grounds. */
  line: string;
  lineOnPrimary: string;
}

export interface OfficeDetails {
  language: FlyerLanguage;
  name: string;
  legalName: string;
  tagline: string;
  street: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  /** Website address for print, without protocol (empty when unknown). */
  website: string;
  /** Full URL for QR codes (empty when unknown). */
  url: string;
  hours: { day: string; hours: string }[];
  logo: { src: string; width: number; height: number; alt: string } | null;
  fonts: { heading: FlyerFontId; body: FlyerFontId };
  palette: BrandPalette;
}

// ---- Colour helpers --------------------------------------------------------------------------------------------------
const rgb = (value: string) => {
  const n = parseInt(value.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (channels: number[]) =>
  "#" +
  channels
    .map(channel =>
      Math.max(0, Math.min(255, Math.round(channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export const mix = (a: string, b: string, amount: number) => {
  const x = rgb(a),
    y = rgb(b);
  return toHex(x.map((channel, index) => channel + (y[index] - channel) * amount));
};
function luminance(value: string) {
  const [r, g, b] = rgb(value).map(channel => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
export const isDark = (value: string) => luminance(value) < 0.2;

/**
 * Print palette from the website colours. The primary colour carries large areas; when it is too light to hold white
 * text it is darkened. The accent is kept where it reads; otherwise a readable variant is mixed. Backgrounds that are
 * too dark for running text fall back to paper white.
 */
export function brandPalette(theme: Pick<SiteConfig["theme"], "primary" | "accent" | "background">): BrandPalette {
  let primary = hex(theme.primary) ? theme.primary.toLowerCase() : "#1f3a34";
  for (let step = 0; step < 8 && contrast(primary, "#ffffff") < 4.5; step++) primary = mix(primary, "#000000", 0.18);
  const paper =
    hex(theme.background) && luminance(theme.background) > 0.75 ? theme.background.toLowerCase() : "#f7f6f2";
  const ink = mix(primary, "#000000", 0.55);
  const accentSource = hex(theme.accent) ? theme.accent.toLowerCase() : mix(primary, "#ffffff", 0.6);
  // On paper the accent marks rules and numbers; it needs 3:1. On the primary colour it needs 3:1 as well.
  let accent = accentSource;
  for (let step = 0; step < 8 && contrast(accent, paper) < 3; step++) accent = mix(accent, primary, 0.35);
  let accentOnPrimary = accentSource;
  for (let step = 0; step < 8 && contrast(accentOnPrimary, primary) < 3; step++)
    accentOnPrimary = mix(accentOnPrimary, "#ffffff", 0.35);
  return {
    primary,
    accent,
    paper,
    ink,
    muted: mix(ink, paper, 0.38),
    onPrimary: "#ffffff",
    accentOnPrimary,
    tint: mix(primary, paper, 0.92),
    highlight: accentSource,
    line: mix(ink, paper, 0.78),
    lineOnPrimary: mix(primary, "#ffffff", 0.28),
  };
}

const plainWebsite = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/**
 * Business details for the templates, from the website: name, legal name, contact, address and opening hours of the
 * chosen language, logo, colours and fonts of the design settings. `siteUrl` is the published address from the settings.
 */
export function officeFromConfig(
  config: SiteConfig,
  options: { language: FlyerLanguage; siteUrl?: string; logo?: { width: number; height: number } | null },
): OfficeDetails {
  // English details come from the site's English copy; without one the German tagline is left out and the German
  // opening hours are used with English day names.
  const english = options.language === "en" ? config.locales?.en : undefined;
  const url =
    options.siteUrl && /^https:\/\//.test(options.siteUrl) && !/localhost|127\.0\.0\.1/.test(options.siteUrl)
      ? options.siteUrl.replace(/\/$/, "")
      : "";
  const logoUrl = config.theme.logo?.url;
  const [heading, body = heading] = siteFonts(config.theme);
  return {
    language: options.language,
    name: config.name?.trim() || (options.language === "en" ? "Your business" : "Ihr Unternehmen"),
    legalName: config.legalName?.trim() || config.name?.trim() || "",
    tagline: (options.language === "en" ? (english?.tagline ?? "") : (config.tagline ?? "")).trim(),
    street: config.address?.trim() ?? "",
    postalCode: config.postalCode?.trim() ?? "",
    city: config.city?.trim() ?? "",
    phone: config.phone?.trim() ?? "",
    email: config.email?.trim() ?? "",
    website: url ? plainWebsite(url) : "",
    url,
    hours: (english?.openingHours?.length ? english.openingHours : (config.openingHours ?? []))
      .filter(entry => entry.day?.trim() || entry.hours?.trim())
      .map(entry => ({ day: entry.day.trim(), hours: entry.hours.trim() })),
    logo:
      logoUrl && options.logo
        ? {
            src: logoUrl,
            width: options.logo.width,
            height: options.logo.height,
            alt: config.theme.logo?.alt ?? config.name,
          }
        : null,
    fonts: { heading: heading ?? "manrope", body: body ?? "dm-sans" },
    palette: brandPalette(config.theme),
  };
}

const SHORT_DAYS: Record<string, string> = {
  montag: "Mo",
  dienstag: "Di",
  mittwoch: "Mi",
  donnerstag: "Do",
  freitag: "Fr",
  samstag: "Sa",
  sonntag: "So",
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
  sunday: "Sun",
};
const ENGLISH_DAYS: Record<string, string> = {
  Mo: "Mon",
  Di: "Tue",
  Mi: "Wed",
  Do: "Thu",
  Fr: "Fri",
  Sa: "Sat",
  So: "Sun",
};
const GERMAN_DAYS = Object.fromEntries(Object.entries(ENGLISH_DAYS).map(([de, en]) => [en, de]));
/**
 * "Mo, Di, Do" style summary of opening hours grouped by identical times, with day names in the flyer's language.
 * Other labels ("Termine", "Saturday and Sunday") stay as they are.
 */
export function groupedHours(
  hours: OfficeDetails["hours"],
  language: FlyerLanguage = "de",
): { days: string; hours: string }[] {
  const groups: { days: string[]; hours: string }[] = [];
  for (const entry of hours) {
    const short = SHORT_DAYS[entry.day.toLocaleLowerCase("de-DE")];
    const day = short
      ? language === "en"
        ? (ENGLISH_DAYS[short] ?? short)
        : (GERMAN_DAYS[short] ?? short)
      : entry.day;
    const known = (name: string) => Object.values(SHORT_DAYS).includes(name);
    const group = groups.find(
      candidate => candidate.hours === entry.hours && candidate.days.every(known) && known(day),
    );
    if (group) group.days.push(day);
    else groups.push({ days: [day], hours: entry.hours });
  }
  return groups.map(group => ({ days: group.days.join(", "), hours: group.hours }));
}
