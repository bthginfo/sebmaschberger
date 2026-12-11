// Icons for flyers: a curated part of the Lucide set (ISC licence; the icon set of the CMS), stored as plain path data in
// a 24 × 24 box with German and English names. Rebuild with scripts/flyers/build-icon-catalog.mjs.

import catalog from "./icon-catalog.json";

export interface FlyerIcon {
  name: string;
  label: string;
  keywords: string;
  labelEn: string;
  keywordsEn: string;
  paths: string[];
}
export const FLYER_ICONS: FlyerIcon[] = catalog.icons;
const byName = new Map(FLYER_ICONS.map(icon => [icon.name, icon]));

export function flyerIcon(name: string): FlyerIcon | undefined {
  return byName.get(name);
}

/** Icons whose German or English names or search words contain every word of the query. */
export function searchIcons(query: string): FlyerIcon[] {
  const words = query.toLocaleLowerCase("de").split(/\s+/).filter(Boolean);
  if (!words.length) return FLYER_ICONS;
  return FLYER_ICONS.filter(icon => {
    const haystack = `${icon.label} ${icon.keywords} ${icon.labelEn} ${icon.keywordsEn} ${icon.name}`.toLocaleLowerCase(
      "de",
    );
    return words.every(word => haystack.includes(word));
  });
}
