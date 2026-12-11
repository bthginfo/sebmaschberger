import "server-only";
import { randomUUID } from "node:crypto";
import { composeStudio } from "../presentation-studio/compose.mjs";
import { studioLanguage } from "../site-languages";
import { normalizeScript } from "./merge";
import { presentationBrand, siteStartDeck, studioKit } from "./studio";
import { blankDeck, requirePresentationStudio, startDeck } from "./store";

// The offline studio of the overview ("Offline-Studio herunterladen"): the same composition as a presentation's
// "Offline-Datei (.html)" from the editor (kit + live brand of the design settings + brands/site extras), without a host
// connection, opened with the start deck or a blank title slide. Carries no CMS data besides the brand.

/** ASCII file name from the website name: "Bäckerei Müller & Söhne" → "baeckerei-mueller-soehne-praesentations-studio.html". */
export function offlineStudioFileName(siteName: string): string {
  const base = siteName
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${base || "website"}-praesentations-studio.html`;
}

export async function offlineStudio(deck: "start" | "blank"): Promise<{ name: string; type: string; body: string }> {
  const config = await requirePresentationStudio();
  const lang = studioLanguage(config);
  const title = lang === "en" ? "New presentation" : "Neue Präsentation";
  const script =
    deck === "blank"
      ? blankDeck(title, lang)
      : (siteStartDeck(lang) ?? startDeck(title, lang, { name: config.name || "Website" }));
  const result = composeStudio({
    kit: studioKit(),
    brand: await presentationBrand({ mode: "live" }),
    deck: normalizeScript(script).script,
    data: { id: `studio-${randomUUID()}` },
  });
  return { name: offlineStudioFileName(config.name || "Website"), type: "text/html; charset=utf-8", body: result.html };
}
