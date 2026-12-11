import test from "node:test";
import assert from "node:assert/strict";
import { FLYER_TEMPLATES, buildTemplate, templateImages, type TemplateContext } from "../src/lib/flyers/templates";
import { brandPalette, contrast, groupedHours, officeFromConfig } from "../src/lib/flyers/brand";
import { FLYER_TYPES, panelsFor } from "../src/lib/flyers/formats";
import { documentSchema, type FlyerDocument } from "../src/lib/flyers/schema";
import { bounds, intersects } from "../src/lib/flyers/geometry";
import { BLEED_MM, SAFE_MARGIN_MM } from "../src/lib/flyers/units";
import { FLYER_FONT_IDS } from "../src/lib/flyers/fonts";
import { seedContent } from "../src/data/seed";
import type { SiteConfig } from "../src/lib/types";

// The neutral templates of the Flyer Studio: every format, filled from the website (name, contact, address, opening
// hours, colours, fonts, logo, media library photos), in German and English, and kept to the print rules.

const logoUrl = "https://kareqkry8jxojf5n.public.blob.vercel-storage.com/media/logo-x1.webp";
const site: SiteConfig = {
  ...structuredClone(seedContent.config),
  name: "Atelier Nordlicht",
  legalName: "Atelier Nordlicht GmbH",
  tagline: "Möbel nach Maß aus der Region.",
  phone: "+49 30 1234567",
  email: "kontakt@atelier-nordlicht.example",
  address: "Hafenstraße 12",
  postalCode: "10115",
  city: "Berlin",
  openingHours: [
    { day: "Montag", hours: "9–18 Uhr" },
    { day: "Dienstag", hours: "9–18 Uhr" },
    { day: "Mittwoch", hours: "9–18 Uhr" },
    { day: "Samstag", hours: "10–14 Uhr" },
  ],
  locales: {
    en: {
      tagline: "Furniture made to measure.",
      navigation: [],
      footerText: "",
      openingHours: [
        { day: "Monday", hours: "9am–6pm" },
        { day: "Saturday", hours: "10am–2pm" },
      ],
    },
  },
  theme: {
    ...seedContent.config.theme,
    primary: "#1d3a5f",
    accent: "#f2b84b",
    background: "#faf7f0",
    headingFont: "fraunces",
    bodyFont: "inter",
    logo: { url: logoUrl, alt: "Atelier Nordlicht" },
  },
};
const photos = templateImages(
  [
    {
      url: "https://kareqkry8jxojf5n.public.blob.vercel-storage.com/media/werkstatt-a1.webp",
      type: "image/webp",
      width: 2400,
      height: 1600,
      alt: "Werkstatt",
      name: "werkstatt.webp",
      createdAt: "2026-11-01T10:00:00Z",
    },
    {
      url: "https://kareqkry8jxojf5n.public.blob.vercel-storage.com/media/tisch-b2.webp",
      type: "image/webp",
      width: 1600,
      height: 2400,
      alt: "Tisch",
      name: "tisch.webp",
      createdAt: "2026-11-02T10:00:00Z",
    },
    { url: logoUrl, type: "image/webp", width: 1200, height: 900, alt: "Logo", name: "logo.webp" },
    { url: "/media/placeholder-landscape.svg", type: "image/svg+xml", alt: "", name: "Platzhalter" },
    {
      url: "/api/media/local/0b7a0d0e-8c5c-4b47-9a3a-0e7b37a3b5a1.webp",
      type: "image/webp",
      width: 400,
      height: 300,
      alt: "klein",
      name: "klein.webp",
    },
  ],
  logoUrl,
);
const contexts = (): [string, TemplateContext][] => [
  [
    "de, photos, logo",
    {
      office: officeFromConfig(site, {
        language: "de",
        siteUrl: "https://atelier-nordlicht.example",
        logo: { width: 600, height: 200 },
      }),
      images: photos,
    },
  ],
  [
    "en, colour fields, logo",
    {
      office: officeFromConfig(site, {
        language: "en",
        siteUrl: "https://atelier-nordlicht.example",
        logo: { width: 600, height: 200 },
      }),
      images: [],
    },
  ],
  [
    "de, seed site without logo or URL",
    {
      office: officeFromConfig(seedContent.config, { language: "de", siteUrl: "http://localhost:3000", logo: null }),
      images: [],
    },
  ],
];
const json = (doc: FlyerDocument) => JSON.stringify(doc);

test("only print-worthy photos of the media library are used, newest first, never the logo", () => {
  assert.deepEqual(
    photos.map(photo => photo.alt),
    ["Tisch", "Werkstatt"],
  );
});

test("9 to 12 neutral templates cover every format and are valid documents", () => {
  assert(FLYER_TEMPLATES.length >= 9 && FLYER_TEMPLATES.length <= 12, `${FLYER_TEMPLATES.length} templates`);
  assert.equal(new Set(FLYER_TEMPLATES.map(template => template.id)).size, FLYER_TEMPLATES.length, "ids are unique");
  for (const type of FLYER_TYPES)
    assert(
      FLYER_TEMPLATES.some(template => template.type === type),
      `${type} has a template`,
    );
  for (const template of FLYER_TEMPLATES) {
    assert.match(template.id, /^[a-z0-9-]{1,60}$/, "the API accepts the template id");
    assert(
      template.name && template.nameEn && template.description && template.descriptionEn,
      `${template.id} is named in both languages`,
    );
    for (const [label, context] of contexts()) {
      const doc = buildTemplate(template, context);
      const parsed = documentSchema.safeParse(doc);
      assert(
        parsed.success,
        `${template.id} (${label}): ${parsed.success ? "" : JSON.stringify(parsed.error.issues[0])}`,
      );
      assert.equal(doc.type, template.type);
      assert.equal(doc.orientation, template.orientation);
    }
  }
});

test("templates are filled from the website: name, contact, address, opening hours, colours, fonts, logo and photos", () => {
  const [[, de], [, en]] = contexts();
  const all = (context: TemplateContext) =>
    FLYER_TEMPLATES.map(template => json(buildTemplate(template, context))).join("\n");
  const german = all(de);
  const english = all(en);
  for (const value of [
    "Atelier Nordlicht",
    "Atelier Nordlicht GmbH",
    "+49 30 1234567",
    "kontakt@atelier-nordlicht.example",
    "Hafenstraße 12",
    "10115 Berlin",
    "atelier-nordlicht.example",
    "Möbel nach Maß aus der Region.",
    "9–18 Uhr",
    "10–14 Uhr",
  ])
    assert(german.includes(value), `German templates use ${value}`);
  assert(
    german.includes("Mo, Di, Mi") && german.includes('"Sa  "'),
    "German opening hours are grouped with German day names",
  );
  for (const value of ["Furniture made to measure.", "9am–6pm", "Mon", "Opening hours", "How to reach us."])
    assert(english.includes(value), `English templates use ${value}`);
  assert(!english.includes("Möbel nach Maß"), "the German tagline stays out of English flyers");
  const palette = brandPalette(site.theme);
  for (const text of [german, english]) {
    assert(text.includes(palette.primary) && text.includes(logoUrl), "brand colour and logo");
    assert(
      text.includes('"font":"fraunces"') && text.includes('"font":"inter"'),
      "heading and body font of the design settings",
    );
  }
  assert(german.includes("werkstatt-a1.webp") && german.includes("tisch-b2.webp"), "photos of the media library");
  assert(!english.includes('"type":"image"'), "without photos the picture areas are colour fields");
  // Every document uses only the website's two fonts (at most three families) and embedded flyer fonts.
  for (const [, context] of contexts())
    for (const template of FLYER_TEMPLATES) {
      const doc = buildTemplate(template, context);
      const fonts = new Set(
        doc.panels.flatMap(panel =>
          panel.elements.flatMap(element =>
            element.type === "text"
              ? [
                  element.style.font,
                  ...element.paragraphs.flatMap(paragraph => paragraph.runs.map(run => run.font).filter(Boolean)),
                ]
              : [],
          ),
        ),
      );
      assert(
        [...fonts].every(font => (FLYER_FONT_IDS as readonly string[]).includes(font as string)),
        template.id,
      );
      assert(fonts.size >= 1 && fonts.size <= 3, `${template.id}: ${[...fonts].join(", ")}`);
    }
});

test("templates contain no content of other projects and no promises", () => {
  for (const [, context] of contexts())
    for (const template of FLYER_TEMPLATES) {
      const text = json(buildTemplate(template, context));
      assert.doesNotMatch(
        text,
        /Hagn|Kanzlei|Rechtsanwalt|Anwält|Mandant|Ingolstadt|Justitia|hagn-partner|\/images\/|\/brand\//i,
        template.id,
      );
      assert.doesNotMatch(
        text,
        /garantier|guarantee|die besten|the best (?:in|of)\b|Nr\. ?1|günstig|kostenlos|gratis|free of charge/i,
        `${template.id} makes no promises and no advertising claims`,
      );
      assert.doesNotMatch(text, /\d[\d.,]*\s?(€|Euro|EUR)/, `${template.id} invents no prices`);
      assert.doesNotMatch(text, /\b(du|dich|dein)\b/i, `${template.id} addresses readers with "Sie"`);
    }
});

test("template layouts keep to the print rules: text ≥ 7 pt in the safe area, bleed, no overlaps, nothing over a fold", () => {
  const eps = 0.01;
  for (const [label, context] of contexts())
    for (const template of FLYER_TEMPLATES) {
      const doc = buildTemplate(template, context);
      for (const panel of doc.panels) {
        const spec = panelsFor(doc.type, doc.orientation).find(entry => entry.id === panel.id)!;
        const where = (id: string) => `${template.id} (${label})/${panel.id}/${id}`;
        const bleedLeft = spec.edges.left === "trim" ? BLEED_MM : 0;
        const bleedRight = spec.edges.right === "trim" ? BLEED_MM : 0;
        const boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
        for (const element of panel.elements) {
          const box = bounds(element);
          // Inside the panel; only trimmed edges may be overrun, by the bleed. Nothing reaches over a fold.
          assert(
            box.x >= -bleedLeft - eps &&
              box.y >= -BLEED_MM - eps &&
              box.x + box.w <= spec.width + bleedRight + eps &&
              box.y + box.h <= spec.height + BLEED_MM + eps,
            `${where(element.id)} stays on its panel`,
          );
          if (element.type === "text" || element.type === "qr" || element.type === "logo" || element.type === "icon") {
            assert(
              box.x >= SAFE_MARGIN_MM - eps &&
                box.y >= SAFE_MARGIN_MM - eps &&
                box.x + box.w <= spec.width - SAFE_MARGIN_MM + eps &&
                box.y + box.h <= spec.height - SAFE_MARGIN_MM + eps,
              `${where(element.id)} inside the safe area`,
            );
            if (element.type !== "icon") boxes.push({ id: element.id, ...box });
          }
          if (element.type === "text") {
            const sizes = [
              element.style.size,
              ...element.paragraphs.flatMap(paragraph => paragraph.runs.map(run => run.size ?? element.style.size)),
            ];
            assert(Math.min(...sizes) >= 7, `${where(element.id)} at least 7 pt`);
          }
          if (element.type === "qr") {
            assert(element.w >= 18, `${where(element.id)} QR code at least 18 mm`);
            assert.equal(element.background, "#ffffff", "QR codes keep a white quiet zone");
            if (element.qr.kind === "url")
              assert.equal(new URL(element.qr.url).host, "atelier-nordlicht.example", "QR links lead to the website");
          }
          // Photos, colour fields and graphics that reach a trimmed edge run into the bleed.
          if (
            element.type === "image" ||
            element.type === "graphic" ||
            (element.type === "shape" && element.shape === "rect")
          ) {
            if (box.x < 0.5)
              assert(
                spec.edges.left === "trim" ? box.x <= -BLEED_MM + eps : box.x >= -eps,
                `${where(element.id)} left edge`,
              );
            if (box.x + box.w > spec.width - 0.5)
              assert(
                spec.edges.right === "trim"
                  ? box.x + box.w >= spec.width + BLEED_MM - eps
                  : box.x + box.w <= spec.width + eps,
                `${where(element.id)} right edge`,
              );
            if (box.y < 0.5) assert(box.y <= -BLEED_MM + eps, `${where(element.id)} top edge`);
            if (box.y + box.h > spec.height - 0.5)
              assert(box.y + box.h >= spec.height + BLEED_MM - eps, `${where(element.id)} bottom edge`);
          }
        }
        for (let a = 0; a < boxes.length; a++)
          for (let b = a + 1; b < boxes.length; b++)
            assert(
              !intersects(boxes[a], boxes[b]),
              `${template.id} (${label})/${panel.id}: ${boxes[a].id} and ${boxes[b].id} do not overlap`,
            );
      }
    }
});

test("the print palette keeps text readable for light, dark and unusual brand colours", () => {
  for (const theme of [
    { primary: "#142b27", accent: "#d6f07d", background: "#f6f4ed" },
    { primary: "#f4d35e", accent: "#ffffff", background: "#ffffff" },
    { primary: "#e63946", accent: "#1d3557", background: "#111111" },
  ]) {
    const palette = brandPalette(theme);
    assert(contrast(palette.onPrimary, palette.primary) >= 4.5, `white text on ${palette.primary}`);
    assert(contrast(palette.ink, palette.paper) >= 7, `running text on ${palette.paper}`);
    assert(contrast(palette.accent, palette.paper) >= 3, `accent ${palette.accent} on paper`);
    assert(
      contrast(palette.accentOnPrimary, palette.primary) >= 3,
      `accent ${palette.accentOnPrimary} on the main colour`,
    );
  }
  assert.deepEqual(
    groupedHours(
      [
        { day: "Montag", hours: "9–17" },
        { day: "Dienstag", hours: "9–17" },
        { day: "Termine", hours: "nach Vereinbarung" },
      ],
      "en",
    ),
    [
      { days: "Mon, Tue", hours: "9–17" },
      { days: "Termine", hours: "nach Vereinbarung" },
    ],
  );
});
