import type { ColorPalette, DesignVariant, SiteConfig } from "./types";
import { normalizeHex } from "./cms-accent";
import { equal } from "./publication-changes";
import { paletteFor } from "./theme";

// The design summary of the publication review. It lives apart from site-style.ts, which the public renderer imports.

type DesignChange = { key: string; label: string };
/**
 * Same stored value, whatever the order of its keys. The saved draft comes back from the schema in its field order,
 * the published version from the database (JSONB sorts keys), so comparing JSON text named unchanged parts.
 */
const same = (a: unknown, b: unknown) => equal(a ?? null, b ?? null);
/** One colour, however it is written: "#CBD5BB" and "#cbd5bb", "#ABC" and "#aabbcc". */
const sameColor = (a: string | undefined, b: string | undefined) =>
  (a ? normalizeHex(a) : "") === (b ? normalizeHex(b) : "");
/**
 * Do the colours the website uses differ? Per design the stored palette, or the design's default palette while none is
 * stored, so writing out the defaults is no change.
 */
function sameColors(before: SiteConfig, after: SiteConfig): boolean {
  const a = before.theme,
    b = after.theme;
  if (!sameColor(a.primary, b.primary) || !sameColor(a.accent, b.accent) || !sameColor(a.background, b.background))
    return false;
  const variants = new Set(
    [...Object.keys(a.palettes ?? {}), ...Object.keys(b.palettes ?? {})].map(Number) as DesignVariant[],
  );
  return [...variants].every(variant => {
    const first = paletteFor(before, variant),
      second = paletteFor(after, variant);
    return [...new Set([...Object.keys(first), ...Object.keys(second)])].every(key =>
      sameColor(first[key as keyof ColorPalette], second[key as keyof ColorPalette]),
    );
  });
}

/** Human summary of what changed in the look of the site, for the publication review. Only real changes count. */
export function designChanges(before: SiteConfig, after: SiteConfig): DesignChange[] {
  const a = before.theme,
    b = after.theme;
  const changes: DesignChange[] = [];
  if (!sameColors(before, after)) changes.push({ key: "colors", label: "Farben" });
  if (a.headingFont !== b.headingFont || a.bodyFont !== b.bodyFont || a.font !== b.font)
    changes.push({ key: "fonts", label: "Schrift" });
  if ((a.typeScale ?? "balanced") !== (b.typeScale ?? "balanced"))
    changes.push({ key: "scale", label: "Schriftgröße" });
  if (a.radius !== b.radius || (a.buttonShape ?? "rounded") !== (b.buttonShape ?? "rounded"))
    changes.push({ key: "shape", label: "Ecken und Schaltflächen" });
  if ((a.density ?? "balanced") !== (b.density ?? "balanced")) changes.push({ key: "density", label: "Abstände" });
  if ((a.imageStyle ?? "natural") !== (b.imageStyle ?? "natural")) changes.push({ key: "images", label: "Bilder" });
  if (!same(a.logo, b.logo)) changes.push({ key: "logo", label: "Logo" });
  if (
    (before.designVariant ?? 1) !== (after.designVariant ?? 1) ||
    (a.aesthetic ?? "standard") !== (b.aesthetic ?? "standard") ||
    !same(a.glass, b.glass)
  )
    changes.push({ key: "design", label: "Design" });
  return changes;
}
