import "server-only";
import sharp from "sharp";
import { getRecord, getPublished, getSettings, mutateRecord, AppError } from "../db";
import { logoBytes } from "./design";
import {
  businessSettingsInput,
  businessSettingsMessage,
  initialBusinessSettings,
  storedBusinessSettings,
  type BusinessSettings,
} from "./settings";
import * as fonts from "./font-data";
import { renderBusinessPdf, type BusinessDocument } from "./pdf";

export async function getBusinessSettings(): Promise<BusinessSettings> {
  const saved = await getRecord<BusinessSettings>("business-documents", "settings");
  if (saved) return storedBusinessSettings(saved);
  const [content, settings] = await Promise.all([getPublished(), getSettings()]);
  return initialBusinessSettings(content.config, settings.emailTemplates);
}

export async function normalizeBusinessLogo(bytes: Uint8Array) {
  if (bytes.length > 2 * 1024 * 1024 || !bytes.length) throw new AppError("Bitte ein Logo bis 2 MB wählen.", 413);
  try {
    const image = sharp(bytes, { limitInputPixels: 16000000, animated: false, failOn: "error" });
    const meta = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(meta.format || "")) throw new Error("format");
    const png = await image
      .rotate()
      .resize({ width: 900, height: 320, fit: "inside", withoutEnlargement: true })
      .png({ palette: true, quality: 90, compressionLevel: 9 })
      .toBuffer();
    if (png.length > 74000) throw new Error("size");
    return "data:image/png;base64," + png.toString("base64");
  } catch {
    throw new AppError("Bitte ein gültiges, einfaches PNG-, JPEG- oder WebP-Logo verwenden.");
  }
}
export async function checkedBusinessSettings(value: unknown) {
  const result = businessSettingsInput.safeParse(value);
  if (!result.success) throw new AppError(businessSettingsMessage(result.error));
  const parsed = result.data;
  let logo: Uint8Array | null;
  try {
    logo = logoBytes(parsed.design);
  } catch {
    throw new AppError("Bitte ein gültiges PNG-Logo hochladen.");
  }
  if (logo) parsed.design.logoDataUrl = await normalizeBusinessLogo(logo);
  parsed.profile.iban = parsed.profile.iban.replace(/\s/g, "").toUpperCase();
  return parsed;
}
export async function saveBusinessSettings(value: unknown, revision: number) {
  const checked = await checkedBusinessSettings(value),
    defaults = await getBusinessSettings();
  return mutateRecord<BusinessSettings>("business-documents", "settings", defaults, current => {
    if (current.revision !== revision)
      throw new AppError(
        "Die Vorlagen wurden inzwischen geändert. Ihre Eingaben bleiben erhalten. Bitte den aktuellen Stand laden.",
        409,
      );
    return { ...checked, revision: revision + 1 };
  });
}
export function renderConfiguredPdf(input: BusinessDocument, settings: Pick<BusinessSettings, "design">) {
  const regular = settings.design.font === "manrope" ? fonts.manrope400 : fonts.outfit400,
    bold = settings.design.font === "manrope" ? fonts.manrope600 : fonts.outfit600;
  return renderBusinessPdf(input, settings.design, {
    regular: new Uint8Array(Buffer.from(regular, "base64")),
    bold: new Uint8Array(Buffer.from(bold, "base64")),
  });
}
export function previewDocument(settings: BusinessSettings): BusinessDocument {
  return {
    kind: settings.invoiceEnabled ? "invoice" : "receipt",
    number: settings.invoiceEnabled ? "RE-VORSCHAU" : "BELEG-VORSCHAU",
    title: "Produkte und persönliche Leistungen",
    issuedAt: "2026-11-04T12:00:00.000Z",
    preview: true,
    priceMode: "gross",
    supplier: {
      ...settings.profile,
      name: settings.profile.name || "Ihr Unternehmen · Beispieldaten",
      address: settings.profile.address || "Musterstraße 12\n85049 Ingolstadt",
      email: settings.profile.email || "kontakt@example.invalid",
    },
    buyer: { name: "Alex Beispiel · Beispieldaten", address: "Beispielweg 4\n80331 München" },
    items: [
      {
        description: "Individuelles Produkt",
        quantity: 2,
        unitPriceCents: 4900,
        taxRate: settings.profile.taxMode === "small_business" ? 0 : 19,
      },
      {
        description: "Persönliche Beratung",
        quantity: 1,
        unitPriceCents: 9500,
        taxRate: settings.profile.taxMode === "small_business" ? 0 : 19,
      },
    ],
    taxExemptNote:
      settings.profile.taxMode === "small_business" ? "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet." : undefined,
  };
}
