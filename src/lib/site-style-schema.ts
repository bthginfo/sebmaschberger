import { z } from "zod";
import { CMS_TYPEFACES, type CmsTypeface } from "./cms-typefaces";

/**
 * Validation of the site-wide style presets (see site-style.ts). Kept apart from site-style.ts,
 * which the public renderer imports, so that zod stays out of the public JavaScript.
 */
const typeface = z.enum(Object.keys(CMS_TYPEFACES) as [CmsTypeface, ...CmsTypeface[]]);
const hex = z.string().regex(/^#(?:[\da-fA-F]{3}|[\da-fA-F]{6})$/);
export const siteStyleSchema = z.object({
  headingFont: typeface.optional(),
  bodyFont: typeface.optional(),
  typeScale: z.enum(["compact", "balanced", "generous"]).optional(),
  buttonShape: z.enum(["rounded", "pill", "square"]).optional(),
  density: z.enum(["compact", "balanced", "airy"]).optional(),
  imageStyle: z.enum(["natural", "rounded", "framed"]).optional(),
  logo: z
    .object({
      url: z
        .string()
        .max(2048)
        .regex(/^(?:\/(?!\/)|https:\/\/)/, "Bitte ein Bild aus der Mediathek wählen."),
      alt: z.string().max(300),
      showName: z.boolean().optional(),
    })
    .optional(),
  brandColor: hex.optional(),
  paletteStyle: z.enum(["clear", "soft", "vivid", "dark"]).optional(),
});
