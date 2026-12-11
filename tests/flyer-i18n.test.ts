import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { adminFlyerEnglish } from "../src/lib/admin-i18n/flyers.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import {
  FONT_CATEGORIES,
  FONT_GROUPS,
  FLYER_FONTS,
  FLYER_FONT_IDS,
  SITE_FONT_GROUP,
  WEIGHT_LABELS,
} from "../src/lib/flyers/fonts";
import { FLYER_TYPES, formatInfo, panelsFor, printAdvice, sheetsFor, sizeLabel } from "../src/lib/flyers/formats";
import { ARROW_HEAD_LABELS, SHAPE_INFO } from "../src/lib/flyers/shapes";
import { NEUTRAL_SWATCHES, siteSwatches } from "../src/lib/flyers/brand";
import { FLYER_ICONS } from "../src/lib/flyers/icons";
import { FILL_HINTS, GRAPHIC_CATEGORIES, SLOT_LABELS, graphicPalettes } from "../src/lib/flyers/graphics";
import { GRAPHICS } from "../src/lib/flyers/graphics-catalog";
import { brandPalette } from "../src/lib/flyers/brand";
import { seedContent } from "../src/data/seed";

// Every text of the Flyer Studio exists in German (the source text) and English, like the rest of the CMS.

const english = (key: string) =>
  Object.hasOwn(adminFlyerEnglish, key) ||
  Object.hasOwn(adminModuleEnglish, key) ||
  Object.hasOwn(adminCoreEnglish, key);

/** The string literals directly in the first argument of every t(…) call (ternary results, not comparisons). */
function translatedLiterals(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(/(?<![\w.$])t\(/g)) {
    let depth = 0,
      index = match.index! + 1,
      before = "";
    for (; index < source.length; index++) {
      const char = source[index];
      if (char === '"' || char === "`" || char === "'") {
        let end = index + 1;
        while (end < source.length && source[end] !== char) end += source[end] === "\\" ? 2 : 1;
        if (char === '"' && depth === 1 && !/(?:===?|!==?)\s*$/.test(before))
          found.push(JSON.parse(source.slice(index, end + 1)));
        before += source.slice(index, end + 1);
        index = end;
        continue;
      }
      if (char === "(") {
        depth++;
        before += char;
        continue;
      }
      if (char === ")") {
        depth--;
        if (depth === 0) break;
      }
      if (char === "," && depth === 1) break;
      before += char;
    }
  }
  return found;
}

test("every t(…) text of the Flyer Studio has an English translation", () => {
  const directory = "src/components/admin/flyers";
  const files = [
    ...readdirSync(directory)
      .filter(name => /\.tsx?$/.test(name))
      .map(name => path.join(directory, name)),
    "src/components/admin/flyer-studio-loader.tsx",
  ];
  const missing = new Set<string>();
  let count = 0;
  for (const file of files)
    for (const text of translatedLiterals(readFileSync(file, "utf8"))) {
      count++;
      if (/[a-zäöüß]/i.test(text) && !english(text)) missing.add(`${file}: ${text}`);
    }
  assert(count > 300, `${count} texts found`);
  assert.deepEqual([...missing], []);
});

test("no German text sits in the markup outside t(…)", () => {
  const directory = "src/components/admin/flyers";
  const files = [
    ...readdirSync(directory)
      .filter(name => name.endsWith(".tsx"))
      .map(name => path.join(directory, name)),
    "src/components/admin/flyer-studio-loader.tsx",
  ];
  const raw: string[] = [];
  for (const file of files)
    for (const match of readFileSync(file, "utf8").matchAll(
      /(?<![=-])>\s*([A-Za-zÄÖÜäöü„][^<>{}\n;()=]*[a-zäöü][^<>{}\n;()=]*)\s*(?=<|\n)/g,
    ))
      if (match[1].trim() !== "Flyer Studio") raw.push(`${file}: ${match[1].trim()}`);
  assert.deepEqual(raw, []);
});

test("labels from the data model are translated, too", () => {
  const labels = [
    ...FONT_GROUPS,
    SITE_FONT_GROUP,
    ...FONT_CATEGORIES.map(entry => entry.label),
    ...FLYER_FONT_IDS.map(id => FLYER_FONTS[id].note),
    ...Object.values(WEIGHT_LABELS),
    ...FLYER_TYPES.flatMap(type =>
      [
        formatInfo[type].label,
        formatInfo[type].description,
        sizeLabel(type),
        ...(["portrait", "landscape"] as const).flatMap(orientation =>
          panelsFor(type, orientation).flatMap(panel => [panel.label, panel.hint]),
        ),
        ...sheetsFor(type).map(sheet => sheet.label),
        printAdvice(type).fold,
      ].filter((value): value is string => Boolean(value) && !/^\d/.test(value!)),
    ),
    ...Object.values(SHAPE_INFO).map(info => info.label),
    ...Object.values(ARROW_HEAD_LABELS),
    ...NEUTRAL_SWATCHES.map(swatch => swatch.label),
    ...siteSwatches({ theme: { ...seedContent.config.theme, brandColor: "#123456" } }).map(swatch => swatch.label),
  ];
  labels.push(
    ...Object.values(SLOT_LABELS),
    ...Object.values(FILL_HINTS),
    ...graphicPalettes(brandPalette(seedContent.config.theme)).map(palette => palette.label),
  );
  const missing = [...new Set(labels)].filter(label => !english(label));
  assert.deepEqual(missing, []);
  for (const icon of FLYER_ICONS)
    assert(icon.label && icon.labelEn && icon.keywordsEn, `${icon.name} has German and English names`);
  for (const category of GRAPHIC_CATEGORIES)
    assert(category.label && category.labelEn, `${category.id} has German and English names`);
  for (const graphic of GRAPHICS)
    assert(graphic.label && graphic.labelEn && graphic.keywordsEn, `${graphic.id} has German and English names`);
});

test("labels and titles handed to the buttons of the touch bar are translated", () => {
  const missing: string[] = [];
  for (const file of ["src/components/admin/flyers/mobile-bar.tsx"])
    for (const match of readFileSync(file, "utf8").matchAll(/<BarButton\b[^>]*?\b(?:label|title)="([^"]+)"/g))
      if (!english(match[1])) missing.push(match[1]);
  for (const file of ["src/components/admin/flyers/mobile-bar.tsx"])
    for (const match of readFileSync(file, "utf8").matchAll(/\btitle="([^"]+)"/g))
      if (!english(match[1])) missing.push(match[1]);
  assert.deepEqual(missing, []);
});

test("the English texts keep their placeholders", () => {
  for (const [german, translation] of Object.entries(adminFlyerEnglish)) {
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
    assert.deepEqual(names(translation), names(german), german);
  }
});
