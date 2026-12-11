// Templates of the Flyer Studio: neutral starting points for every format, filled from the website when a flyer is
// created. Name, tagline, contact details, address, opening hours, logo, colours and fonts come from the site settings
// and CMS → Design; photos come from the media library. Without photos the picture areas are designed colour fields in
// the brand colours. Wording is in German or English (the website language by default); everything stays editable.
// Specific facts a website cannot know (dates, prices, job titles) are marked as [placeholders].
//
// Decorative graphics of the catalog (waves, arcs, an orbit, confetti, corner marks, sparkles, a halftone) take the
// website's colours, too.
//
// Layout rules the tests check: text at least 7 pt and inside the 5 mm safe area, text boxes that do not overlap,
// photos, colour fields and graphics that touch a trimmed edge run 3 mm into the bleed, nothing crosses a fold.

import { FLYER_FONTS } from "./fonts";
import { contrast, groupedHours, mix, type OfficeDetails } from "./brand";
import { panelsFor, type FlyerType, type Orientation, type PanelSpec } from "./formats";
import type {
  FlyerDocument,
  FlyerElement,
  FlyerPanel,
  GraphicElement,
  ImageCrop,
  Paragraph,
  QrContent,
  TextRun,
  TextStyle,
} from "./schema";
import { BLEED_MM } from "./units";

/** A photo of the media library that templates may place, with its pixel size for the crop. */
export interface TemplateImage {
  src: string;
  w: number;
  h: number;
  alt: string;
}
export interface TemplateContext {
  office: OfficeDetails;
  images: TemplateImage[];
}
export type TemplateGroup = "Unternehmen" | "Angebot" | "Aushang" | "Karriere" | "Veranstaltung" | "Karte";
export interface FlyerTemplate {
  id: string;
  /** Names and one sentence on what the flyer is for, in German and English. */
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  group: TemplateGroup;
  type: FlyerType;
  orientation: Orientation;
  build: (context: TemplateContext) => FlyerDocument;
}

/** Raster photos of the media library that suit print, newest first (the logo and small files are left out). */
export function templateImages(
  assets: {
    url: string;
    type: string;
    width?: number;
    height?: number;
    alt?: string;
    name: string;
    createdAt?: string;
  }[],
  logoUrl?: string,
): TemplateImage[] {
  return assets
    .filter(
      asset =>
        /^image\/(?:jpeg|png|webp)$/.test(asset.type) &&
        asset.url !== logoUrl &&
        (asset.width ?? 0) >= 900 &&
        (asset.height ?? 0) >= 600,
    )
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    .map(asset => ({ src: asset.url, w: asset.width!, h: asset.height!, alt: asset.alt || asset.name }));
}

// ---- Builders ------------------------------------------------------------------------------------------------------
type Box = [x: number, y: number, w: number, h: number];
type Part = string | TextRun;
type Content = string | Paragraph | Paragraph[];
type Item = FlyerElement | false | undefined | null | "";

let counter = 0;
const id = (prefix: string) => `${prefix}-${(++counter).toString(36)}`;
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const p = (parts: Part | Part[], extra: Partial<Paragraph> = {}): Paragraph => ({
  ...extra,
  runs: (Array.isArray(parts) ? parts : [parts]).map(part => (typeof part === "string" ? { text: part } : part)),
});
const b = (text: string, extra: Partial<TextRun> = {}): TextRun => ({ text, weight: 700, ...extra });
const items = (list: string[], kind: Paragraph["list"] = "bullet") => list.map(item => p(item, { list: kind }));

/** Type, colours and the text helpers of one website. */
function kit(context: TemplateContext) {
  const { office } = context;
  const c = office.palette;
  const heading = office.fonts.heading;
  const body = office.fonts.body;
  const headingFamily = FLYER_FONTS[heading];
  const displayWeight = headingFamily.category === "sans" || headingFamily.category === "condensed" ? 800 : 700;
  const BODY: TextStyle = {
    font: body,
    weight: 400,
    italic: false,
    underline: false,
    size: 9,
    color: c.ink,
    tracking: 0,
    lineHeight: 1.42,
    align: "left",
    spaceAfter: 4,
  };
  const DISPLAY: TextStyle = {
    ...BODY,
    font: heading,
    weight: displayWeight,
    size: 28,
    color: c.primary,
    tracking: headingFamily.category === "sans" ? -30 : -10,
    lineHeight: 1.04,
    spaceAfter: 0,
  };
  const HEAD: TextStyle = {
    ...BODY,
    font: heading,
    weight: 700,
    size: 10,
    color: c.primary,
    tracking: -10,
    lineHeight: 1.2,
    spaceAfter: 0,
  };
  const LABEL: TextStyle = {
    ...BODY,
    weight: 700,
    size: 7.5,
    color: c.accent,
    tracking: 120,
    lineHeight: 1.2,
    spaceAfter: 0,
  };
  const en = office.language === "en";
  const L = (de: string, english: string) => (en ? english : de);
  function text(
    [x, y, w, h]: Box,
    content: Content,
    style: Partial<TextStyle> = {},
    base: TextStyle = BODY,
  ): FlyerElement {
    const paragraphs =
      typeof content === "string"
        ? content.split("\n\n").map(chunk => p(chunk))
        : Array.isArray(content)
          ? content
          : [content];
    return {
      id: id("text"),
      type: "text",
      x,
      y,
      w,
      h,
      rotation: 0,
      opacity: 1,
      style: { ...base, ...style },
      paragraphs,
    };
  }
  const display = (box: Box, content: Content, style: Partial<TextStyle> = {}) => text(box, content, style, DISPLAY);
  const head = (box: Box, content: Content, style: Partial<TextStyle> = {}) => text(box, content, style, HEAD);
  const label = (box: Box, content: string, style: Partial<TextStyle> = {}) =>
    text(box, content.toLocaleUpperCase(en ? "en" : "de"), style, LABEL);
  return { office, c, en, L, BODY, DISPLAY, HEAD, LABEL, text, display, head, label, heading, body };
}
type Kit = ReturnType<typeof kit>;

function rect(
  [x, y, w, h]: Box,
  fill: string | null,
  options: { radius?: number; opacity?: number; stroke?: string; strokeWidth?: number } = {},
): FlyerElement {
  return {
    id: id("shape"),
    type: "shape",
    shape: "rect",
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: options.opacity ?? 1,
    fill,
    stroke: options.stroke ?? null,
    strokeWidth: options.strokeWidth ?? 1,
    radius: options.radius ?? 0,
    dash: "solid",
  };
}
function shape(
  kind: "ellipse" | "semicircle",
  [x, y, w, h]: Box,
  fill: string | null,
  stroke: string | null = null,
  strokeWidth = 0.75,
): FlyerElement {
  return {
    id: id("shape"),
    type: "shape",
    shape: kind,
    x: round(x),
    y: round(y),
    w: round(w),
    h: round(h),
    rotation: 0,
    opacity: 1,
    fill,
    stroke,
    strokeWidth,
    radius: 0,
    dash: "solid",
  };
}
/** A horizontal hairline whose stroke sits exactly at `y`. */
const rule = (x: number, y: number, w: number, color: string, weight = 0.6): FlyerElement => ({
  id: id("shape"),
  type: "shape",
  shape: "line",
  x,
  y: y - 1.5,
  w,
  h: 3,
  rotation: 0,
  opacity: 1,
  fill: null,
  stroke: color,
  strokeWidth: weight,
  radius: 0,
  dash: "solid",
});
const icon = (name: string, x: number, y: number, size: number, color: string, strokeWidth = 1.6): FlyerElement => ({
  id: id("icon"),
  type: "icon",
  icon: name,
  x,
  y,
  w: size,
  h: size,
  rotation: 0,
  opacity: 1,
  color,
  strokeWidth,
});
/** A graphic of the catalog (graphics-catalog.ts) in the website's colours, one per slot; the catalog itself is not loaded here. */
const graphic = (
  name: string,
  [x, y, w, h]: Box,
  colors: string[],
  extra: Partial<GraphicElement> = {},
): FlyerElement => ({
  id: id("graphic"),
  type: "graphic",
  graphic: name,
  x: round(x),
  y: round(y),
  w: round(w),
  h: round(h),
  rotation: 0,
  opacity: 1,
  colors,
  ...extra,
});
const qr = (content: QrContent, x: number, y: number, size: number, color: string): FlyerElement => ({
  id: id("qr"),
  type: "qr",
  qr: content,
  x,
  y,
  w: size,
  h: size,
  rotation: 0,
  opacity: 1,
  color,
  background: "#ffffff",
});

/** A media library photo that covers its frame. */
function photo(image: TemplateImage, [x, y, w, h]: Box, crop: Partial<ImageCrop> = {}, radius = 0): FlyerElement {
  return {
    id: id("image"),
    type: "image",
    src: image.src,
    natural: { w: image.w, h: image.h },
    x,
    y,
    w,
    h,
    rotation: 0,
    opacity: 1,
    crop: { zoom: 1, x: 0.5, y: 0.5, ...crop },
    radius,
    alt: image.alt.slice(0, 300),
  };
}

type Motif = "sun" | "arches" | "dots" | "rings";
/**
 * A picture area: the next photo of the media library, or a colour field in the brand colours with a calm geometric
 * motif. Every shape of the motif stays inside the field, so nothing crosses a fold or the trimmed edge.
 */
function visual(
  k: Kit,
  images: TemplateImage[],
  slot: number,
  box: Box,
  motif: Motif,
  tone: "primary" | "tint" = "primary",
  crop: Partial<ImageCrop> = {},
): FlyerElement[] {
  return images.length ? [photo(images[slot % images.length], box, crop)] : field(k, box, motif, tone);
}
/** A colour field with a motif, for areas that carry text and therefore never take a photo. */
function field(
  k: Kit,
  box: Box,
  motif: Motif,
  tone: "primary" | "tint" = "primary",
  motifBox: Box = box,
): FlyerElement[] {
  const [x, y, w, h] = motifBox;
  const c = k.c;
  const dark = tone === "primary";
  const ground = dark ? c.primary : c.tint;
  const strong = contrast(c.highlight, ground) >= 1.4 ? c.highlight : dark ? c.accentOnPrimary : c.primary;
  const fine = dark ? c.lineOnPrimary : mix(c.primary, c.tint, 0.6);
  const out: FlyerElement[] = [rect(box, ground)];
  const s = Math.min(w, h);
  if (motif === "sun") {
    const d = s * 0.5;
    const cx = x + w * 0.64;
    const cy = y + h * 0.46;
    const ring = Math.min(d * 1.55, 2 * Math.min(cx - x, x + w - cx, cy - y, y + h - cy) - 4);
    out.push(shape("ellipse", [cx - ring / 2, cy - ring / 2, ring, ring], null, fine, 0.75));
    out.push(shape("ellipse", [cx - d / 2, cy - d / 2, d, d], strong));
  } else if (motif === "arches") {
    const base = y + h * 0.86;
    const width = w * 0.36;
    out.push(shape("semicircle", [x + w * 0.1, base - width / 2, width, width / 2], strong));
    out.push(
      shape("semicircle", [x + w * 0.1 + width * 0.82, base - width * 0.7, width * 1.4, width * 0.7], null, fine, 0.75),
    );
    out.push(rect([x + w * 0.08, base, w * 0.84, 0.8], fine));
    out.push(shape("ellipse", [x + w * 0.72, y + h * 0.16, s * 0.12, s * 0.12], strong));
  } else if (motif === "dots") {
    const columns = 6;
    const rows = Math.max(3, Math.round((columns * h) / w));
    const gap = Math.min((w * 0.7) / columns, (h * 0.7) / rows);
    const dot = gap * 0.16;
    const ox = x + w - gap * columns - w * 0.06;
    const oy = y + (h - gap * rows) / 2;
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++)
        out.push(
          shape("ellipse", [ox + column * gap + (gap - dot) / 2, oy + row * gap + (gap - dot) / 2, dot, dot], fine),
        );
    const d = s * 0.34;
    out.push(shape("ellipse", [x + w * 0.12, y + h * 0.5 - d / 2, d, d], strong));
  } else {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const max = Math.min(w, h) - 8;
    for (const [index, factor] of [1, 0.74, 0.48].entries()) {
      const d = max * factor;
      out.push(
        shape("ellipse", [cx - d / 2, cy - d / 2, d, d], index === 2 ? strong : null, index === 2 ? null : fine, 0.75),
      );
    }
  }
  return out;
}

/**
 * The website's logo fitted into w × h (on dark grounds on a small light plate, so logos with an opaque background
 * stay clean), or the name as a wordmark when no logo is set.
 */
function logo(
  k: Kit,
  x: number,
  y: number,
  w: number,
  h: number,
  options: { dark?: boolean; align?: "left" | "center"; wordmark?: boolean; size?: number } = {},
): FlyerElement[] {
  const file = k.office.logo;
  if (!file) {
    if (options.wordmark === false) return [];
    return [
      k.head([x, y, w, h], k.office.name, {
        size: options.size ?? 12,
        color: options.dark ? k.c.onPrimary : k.c.primary,
        align: options.align ?? "left",
        lineHeight: 1.1,
      }),
    ];
  }
  const ratio = file.width / file.height;
  const pad = options.dark ? 3 : 0;
  const lw = round(Math.min(w - 2 * pad, (h - 2 * pad) * ratio));
  const lh = round(lw / ratio);
  const lx = options.align === "center" ? round(x + (w - lw) / 2) : x + pad;
  const element: FlyerElement = {
    id: id("logo"),
    type: "logo",
    src: file.src,
    natural: { w: file.width, h: file.height },
    x: lx,
    y: y + pad,
    w: lw,
    h: lh,
    rotation: 0,
    opacity: 1,
    variant: "original",
  };
  return options.dark
    ? [rect([lx - pad, y, lw + 2 * pad, lh + 2 * pad], k.c.paper, { radius: 2 }), element]
    : [element];
}

const vcard = (office: OfficeDetails): QrContent => ({
  kind: "vcard",
  name: office.name,
  org: office.legalName && office.legalName !== office.name ? office.legalName : undefined,
  phone: office.phone || undefined,
  email: office.email || undefined,
  url: office.url || undefined,
  street: office.street || undefined,
  postalCode: office.postalCode || undefined,
  city: office.city || undefined,
});
/** The website when its address is known, otherwise the contact card. */
const website = (office: OfficeDetails): QrContent => (office.url ? { kind: "url", url: office.url } : vcard(office));
const town = (office: OfficeDetails) => [office.postalCode, office.city].filter(Boolean).join(" ");
const addressLines = (office: OfficeDetails) => [office.street, town(office)].filter(Boolean).join("\n");
const contactLines = (office: OfficeDetails) => [office.phone, office.email, office.website].filter(Boolean).join("\n");

/** Opening hours as paragraphs, grouped by identical times; a placeholder when the website has none. */
function hours(k: Kit, options: { title?: boolean; color?: string; strong?: string } = {}): Paragraph[] {
  const groups = groupedHours(k.office.hours, k.office.language);
  const rows = groups.length
    ? groups.map(group => p([b(`${group.days}  `, { color: options.strong ?? k.c.primary }), group.hours]))
    : [p([b(k.L("Mo–Fr  ", "Mon–Fri  "), { color: options.strong ?? k.c.primary }), k.L("[Uhrzeit]", "[Hours]")])];
  return [
    ...(options.title === false
      ? []
      : [p(b(k.L("Öffnungszeiten", "Opening hours"), { color: options.strong ?? k.c.primary }))]),
    ...rows,
  ];
}

/** Photos and colour fields that touch a trimmed edge run 3 mm beyond it, so a print shop can trim without white edges. */
function bleed(element: FlyerElement, spec: PanelSpec): FlyerElement {
  if (element.rotation || !(element.type === "image" || (element.type === "shape" && element.shape === "rect")))
    return element;
  let { x, y, w, h } = element;
  if (x <= 0.01 && spec.edges.left === "trim") {
    x -= BLEED_MM;
    w += BLEED_MM;
  }
  if (element.x + element.w >= spec.width - 0.01 && spec.edges.right === "trim") w += BLEED_MM;
  if (y <= 0.01) {
    y -= BLEED_MM;
    h += BLEED_MM;
  }
  if (element.y + element.h >= spec.height - 0.01) h += BLEED_MM;
  return { ...element, x: round(x), y: round(y), w: round(w), h: round(h) };
}

type PanelContent = { color?: string; elements: (Item | Item[])[] };
function doc(
  type: FlyerType,
  orientation: Orientation,
  paper: string,
  panels: Record<string, PanelContent>,
): FlyerDocument {
  return {
    version: 1,
    type,
    orientation,
    panels: panelsFor(type, orientation).map(
      spec =>
        ({
          id: spec.id,
          background: { color: panels[spec.id]?.color ?? paper },
          elements: (panels[spec.id]?.elements ?? [])
            .flat()
            .filter((element): element is FlyerElement => Boolean(element))
            .map(element => bleed(element, spec)),
        }) satisfies FlyerPanel,
    ),
  };
}

/** Three numbered steps of working together, as on the website's starting pages. */
const STEPS = (k: Kit): [string, string][] => [
  [
    k.L("Kennenlernen", "Getting to know you"),
    k.L(
      "Wir klären gemeinsam, worum es geht und was Sie erreichen möchten.",
      "Together we clarify what it is about and what you want to achieve.",
    ),
  ],
  [
    k.L("Vorgehen abstimmen", "Agreeing the approach"),
    k.L(
      "Sie erhalten einen klaren Vorschlag mit Ablauf und Zeitrahmen.",
      "You receive a clear proposal with the steps and the timeline.",
    ),
  ],
  [
    k.L("Gemeinsam umsetzen", "Putting it into practice"),
    k.L(
      "Wir setzen um und halten Sie bei jedem Schritt auf dem Laufenden.",
      "We carry it out and keep you up to date at every step.",
    ),
  ],
];
/** Services as on the website's starting pages: placeholders to replace with the real offer. */
const SERVICES = (k: Kit): [string, string][] => [
  [
    k.L("Leistung eins", "Service one"),
    k.L("Beschreiben Sie das Angebot und für wen es gedacht ist.", "Describe the offer and who it is for."),
  ],
  [
    k.L("Leistung zwei", "Service two"),
    k.L("Erklären Sie den Nutzen in einem klaren Satz.", "Explain the benefit in one clear sentence."),
  ],
  [
    k.L("Leistung drei", "Service three"),
    k.L("Nennen Sie, was dazugehört und wie es abläuft.", "Say what is included and how it works."),
  ],
  [
    k.L("Leistung vier", "Service four"),
    k.L(
      "Ergänzen Sie ein weiteres Angebot oder streichen Sie diesen Punkt.",
      "Add another offer or remove this point.",
    ),
  ],
];
const SERVICE_ICONS = ["sparkles", "handshake", "calendar-check", "badge-check"];

// ---- Unternehmen ---------------------------------------------------------------------------------------------------

const unternehmensprofil: FlyerTemplate = {
  id: "unternehmensprofil",
  name: "Unternehmensprofil",
  nameEn: "Company profile",
  group: "Unternehmen",
  type: "wickelfalz",
  orientation: "portrait",
  description:
    "Falzflyer mit Titelbild, Vorstellung, Ablauf in drei Schritten, Angebot, Statement und allen Kontaktdaten.",
  descriptionEn:
    "Folded leaflet with cover picture, introduction, three-step process, services, statement and all contact details.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("wickelfalz", "portrait", c.paper, {
      titel: {
        color: c.primary,
        elements: [
          visual(k, images, 0, [0, 0, 100, 118], "sun"),
          rect([10, 129, 12, 1.2], c.accentOnPrimary),
          k.display([10, 136, 80, 31], office.name, { size: 25, color: c.onPrimary }),
          office.tagline &&
            k.text([10, 169, 80, 10], office.tagline, { size: 9.5, color: mix(c.onPrimary, c.primary, 0.18) }),
          // Quarter arcs from the bottom right corner, cut by the trim.
          graphic("arcs-corner", [69, 179, 34, 34], [c.lineOnPrimary, c.accentOnPrimary], {
            flipX: true,
            strokeWidth: 0.75,
          }),
          logo(k, 10, 186, 46, 16, { dark: true, wordmark: false }),
        ],
      },
      "innen-links": {
        elements: [
          visual(k, images, 1, [0, 0, 100, 74], "dots", "tint"),
          k.label([10, 84, 80, 4], L("Über uns", "About us")),
          k.display([10, 91, 80, 9], L("Wer wir sind.", "Who we are."), { size: 20 }),
          k.text(
            [10, 104, 80, 28],
            L(
              "Stellen Sie Ihr Unternehmen in zwei, drei Sätzen vor: was Sie anbieten, für wen Sie arbeiten und was Kundinnen und Kunden bei Ihnen erwartet.",
              "Introduce your business in two or three sentences: what you offer, who you work for and what customers can expect.",
            ),
            { size: 9 },
          ),
          ...[
            [L("Gegründet", "Founded"), L("[Jahr]", "[Year]")],
            [L("Team", "Team"), L("[Anzahl] Personen", "[Number] people")],
            [L("Standort", "Location"), office.city || L("[Ort]", "[Town]")],
          ].flatMap(([key, value], index) => [
            rule(10, 140 + index * 17, 80, c.line),
            k.text([10, 143 + index * 17, 30, 5], key, { size: 8, color: c.muted }),
            k.head([42, 142.5 + index * 17, 48, 6], value, { size: 10.5 }),
          ]),
        ],
      },
      klappe: {
        color: c.tint,
        elements: [
          k.label([10, 14, 77, 4], L("Zusammenarbeit", "Working together")),
          k.display([10, 21, 77, 9], L("So arbeiten wir.", "How we work."), { size: 20 }),
          ...STEPS(k).flatMap(([lead, body], index) => [
            index > 0 && rule(10, 42 + index * 34, 77, mix(c.primary, c.tint, 0.7)),
            k.text([10, 45 + index * 34, 12, 13], String(index + 1), {
              font: k.heading,
              weight: 700,
              size: 30,
              color: c.accent,
              lineHeight: 1,
            }),
            k.text(
              [25, 46 + index * 34, 62, 24],
              [p(b(lead, { font: k.heading, size: 10, color: c.primary })), p(body)],
              { size: 8.8, spaceAfter: 1.5 },
            ),
          ]),
          rect([0, 156, 97, 54], c.primary),
          icon("phone-call", 10, 165, 8, c.accentOnPrimary),
          k.text(
            [10, 177, 77, 20],
            [
              p(
                b(L("Fragen? Sprechen Sie uns an.", "Questions? Get in touch."), {
                  font: k.heading,
                  size: 11,
                  color: c.onPrimary,
                }),
              ),
              p(b(office.phone || office.email || L("[Telefon]", "[Phone]"), { color: c.accentOnPrimary, size: 12 })),
            ],
            { size: 9, color: c.onPrimary, spaceAfter: 2 },
          ),
        ],
      },
      "innen-mitte": {
        elements: [
          k.label([10, 14, 80, 4], L("Angebot", "Services")),
          k.display([10, 21, 80, 9], L("Was wir anbieten.", "What we offer."), { size: 20 }),
          ...SERVICES(k).flatMap(([lead, body], index) => [
            rule(10, 42 + index * 34, 80, c.line),
            icon(SERVICE_ICONS[index], 10, 48 + index * 34, 9, c.accent, 1.5),
            k.text(
              [24, 47 + index * 34, 66, 22],
              [p(b(lead, { font: k.heading, size: 10.5, color: c.primary })), p(body)],
              { size: 8.8, spaceAfter: 1.5 },
            ),
          ]),
          rule(10, 178, 80, c.line),
          k.text(
            [10, 182, 80, 14],
            L(
              "Mehr über unser Angebot finden Sie auf unserer Website.",
              "You can find more about our services on our website.",
            ),
            { size: 8.4, color: c.muted },
          ),
        ],
      },
      "innen-rechts": {
        color: c.primary,
        elements: [
          visual(k, images, 2, [0, 0, 97, 104], "arches"),
          rect([10, 116, 12, 1.2], c.accentOnPrimary),
          k.display([10, 123, 77, 40], L("Wir freuen uns auf Ihre Anfrage.", "We look forward to hearing from you."), {
            size: 21,
            color: c.onPrimary,
          }),
          k.text(
            [10, 170, 77, 24],
            L(
              "Rufen Sie an, schreiben Sie uns oder besuchen Sie uns. Wir melden uns schnellstmöglich zurück.",
              "Call us, write to us or visit us. We will get back to you as soon as we can.",
            ),
            { size: 9, color: mix(c.onPrimary, c.primary, 0.18) },
          ),
        ],
      },
      rueckseite: {
        elements: [
          k.display([10, 14, 80, 9], L("So erreichen Sie uns.", "How to reach us."), { size: 18 }),
          office.phone && k.head([10, 30, 80, 8], office.phone, { size: 16, color: c.primary, tracking: -20 }),
          k.text(
            [10, 40, 80, 10],
            [office.email, office.website].filter(Boolean).join("\n") || L("[E-Mail]", "[Email]"),
            { size: 9.5 },
          ),
          rule(10, 56, 80, c.line),
          icon("map-pin", 10, 61, 6.5, c.accent),
          k.text(
            [20, 60.5, 70, 16],
            [
              p(b(office.legalName || office.name, { color: c.primary })),
              p(addressLines(office) || L("[Adresse]", "[Address]")),
            ],
            { size: 8.8, spaceAfter: 1 },
          ),
          rule(10, 84, 80, c.line),
          icon("clock", 10, 89, 6.5, c.accent),
          k.text([20, 88.5, 70, 32], hours(k), { size: 8.8, spaceAfter: 1.2 }),
          rect([0, 130, 100, 80], c.tint),
          qr(vcard(office), 10, 140, 26, c.ink),
          k.text(
            [40, 142, 50, 14],
            L(
              "Kontaktdaten ins Adressbuch: QR-Code mit der Kamera scannen.",
              "Save our contact details: scan the QR code with your camera.",
            ),
            { size: 7.8 },
          ),
          logo(k, 10, 184, 52, 16),
        ],
      },
    });
  },
};

const kurzprofil: FlyerTemplate = {
  id: "kurzprofil",
  name: "Leistungen auf einen Blick",
  nameEn: "Services at a glance",
  group: "Unternehmen",
  type: "dl-2",
  orientation: "portrait",
  description:
    "DIN lang zum Auslegen: Titelbild, vier Leistungen und auf der Rückseite Kontakt, Adresse, Öffnungszeiten und QR-Code.",
  descriptionEn:
    "DL rack card: cover picture, four services and on the back contact details, address, opening hours and a QR code.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("dl-2", "portrait", c.paper, {
      front: {
        color: c.primary,
        elements: [
          visual(k, images, 1, [0, 0, 99, 86], "rings"),
          k.label([10, 96, 79, 4], office.name, { color: c.accentOnPrimary }),
          k.display([10, 103, 79, 20], L("Leistungen auf einen Blick.", "Services at a glance."), {
            size: 21,
            color: c.onPrimary,
          }),
          ...SERVICES(k).flatMap(([lead, body], index) => [
            rule(10, 130 + index * 17, 79, c.lineOnPrimary),
            k.text(
              [10, 132.5 + index * 17, 79, 12],
              [p(b(lead, { font: k.heading, size: 9.5, color: c.onPrimary })), p(body)],
              { size: 7.6, color: mix(c.onPrimary, c.primary, 0.2), spaceAfter: 0.8, lineHeight: 1.32 },
            ),
          ]),
        ],
      },
      back: {
        elements: [
          logo(k, 10, 12, 50, 16),
          k.display([10, 36, 79, 9], L("Kontakt", "Contact"), { size: 18 }),
          ...[
            ["phone", office.phone || L("[Telefon]", "[Phone]")],
            ["mail", office.email || L("[E-Mail]", "[Email]")],
            ["globe", office.website || L("[Website]", "[Website]")],
          ].flatMap(([symbol, value], index) => [
            icon(symbol, 10, 51 + index * 10, 5.5, c.accent),
            k.text([19, 51.3 + index * 10, 70, 5], value, { size: 9, weight: index === 0 ? 700 : 400 }),
          ]),
          rule(10, 86, 79, c.line),
          icon("map-pin", 10, 91, 5.5, c.accent),
          k.text(
            [19, 90.5, 70, 16],
            [
              p(b(office.legalName || office.name, { color: c.primary })),
              p(addressLines(office) || L("[Adresse]", "[Address]")),
            ],
            { size: 8.6, spaceAfter: 1 },
          ),
          rule(10, 112, 79, c.line),
          icon("clock", 10, 117, 5.5, c.accent),
          k.text([19, 116.5, 70, 30], hours(k), { size: 8.6, spaceAfter: 1 }),
          rect([0, 156, 99, 54], c.tint),
          qr(website(office), 10, 165, 24, c.ink),
          k.text(
            [39, 167, 50, 14],
            office.url
              ? L("Mehr auf unserer Website: QR-Code scannen.", "More on our website: scan the QR code.")
              : L("Kontaktdaten ins Adressbuch: QR-Code scannen.", "Save our contact details: scan the QR code."),
            { size: 7.8 },
          ),
        ],
      },
    });
  },
};

// ---- Angebot ---------------------------------------------------------------------------------------------------------

const angebot: FlyerTemplate = {
  id: "angebot",
  name: "Angebot und Leistungen",
  nameEn: "Offer and services",
  group: "Angebot",
  type: "a5-2",
  orientation: "portrait",
  description:
    "Handzettel A5: großes Bild und Überschrift vorn, drei Leistungen, Ablauf und Kontakt mit QR-Code hinten.",
  descriptionEn:
    "A5 handout: large picture and headline on the front, three services, process and contact with QR code on the back.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("a5-2", "portrait", c.paper, {
      front: {
        elements: [
          visual(k, images, 0, [0, 0, 148, 112], "sun"),
          // The picture ends in a wave with a band in the accent colour.
          graphic("wave-bottom", [-3, 94, 154, 19], [c.paper, c.highlight]),
          k.label([12, 124, 124, 4], office.name),
          k.display([12, 131, 124, 30], L("Unser Angebot für Sie.", "What we offer you."), { size: 30 }),
          k.text(
            [12, 165, 112, 20],
            office.tagline ||
              L(
                "Beschreiben Sie in einem Satz, was Sie anbieten und für wen.",
                "Describe in one sentence what you offer and for whom.",
              ),
            { size: 10.5, color: c.muted },
          ),
          logo(k, 12, 189, 40, 12, { wordmark: false }),
          office.phone && k.head([70, 192, 66, 7], office.phone, { size: 11, align: "right" }),
        ],
      },
      back: {
        elements: [
          rect([0, 0, 148, 9], c.primary),
          k.display([12, 19, 124, 9], L("Was wir anbieten.", "What we offer."), { size: 20 }),
          ...SERVICES(k)
            .slice(0, 3)
            .flatMap(([lead, body], index) => [
              rule(12, 37 + index * 27, 124, c.line),
              k.text([12, 41 + index * 27, 14, 12], String(index + 1).padStart(2, "0"), {
                font: k.heading,
                weight: 700,
                size: 20,
                color: c.accent,
                lineHeight: 1,
              }),
              k.text(
                [30, 41 + index * 27, 106, 18],
                [p(b(lead, { font: k.heading, size: 11, color: c.primary })), p(body)],
                { size: 9, spaceAfter: 1.5 },
              ),
            ]),
          rect([0, 128, 148, 82], c.primary),
          k.display([12, 139, 84, 20], L("Sprechen Sie uns an.", "Get in touch."), { size: 20, color: c.onPrimary }),
          k.text(
            [12, 162, 84, 28],
            [
              p(b(office.phone || L("[Telefon]", "[Phone]"), { color: c.accentOnPrimary, size: 12 })),
              p([office.email, office.website].filter(Boolean).join("\n") || L("[E-Mail]", "[Email]")),
              p(addressLines(office)),
            ],
            { size: 9, color: c.onPrimary, spaceAfter: 2 },
          ),
          qr(website(office), 108, 141, 28, c.ink),
          k.text(
            [104, 172, 32, 10],
            office.url ? L("Mehr online", "More online") : L("Kontakt speichern", "Save contact"),
            { size: 7.5, color: mix(c.onPrimary, c.primary, 0.2), align: "center" },
          ),
        ],
      },
    });
  },
};

const aktion: FlyerTemplate = {
  id: "aktion",
  name: "Aktion oder Neuheit",
  nameEn: "Promotion or news",
  group: "Angebot",
  type: "a5-1",
  orientation: "landscape",
  description:
    "A5 quer: Bild links, rechts Neuheit oder Aktion mit Zeitraum und Kontakt – zum Auslegen oder Verteilen.",
  descriptionEn:
    "A5 landscape: picture on the left, promotion or news with dates and contact on the right, for counters or handouts.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("a5-1", "landscape", c.paper, {
      front: {
        elements: [
          visual(k, images, 1, [0, 0, 92, 148], "dots"),
          graphic("sparkle", [104, 12.5, 6, 6], [c.accent]),
          k.label([112, 14, 86, 4], L("Neu bei uns", "New")),
          k.display([104, 21, 94, 30], L("[Ihr Angebot] jetzt entdecken.", "Discover [your offer] now."), { size: 26 }),
          k.text(
            [104, 56, 94, 28],
            L(
              "Beschreiben Sie, was es gibt, für wen es gedacht ist und was dazugehört.",
              "Describe what it is, who it is for and what is included.",
            ),
            { size: 10.5 },
          ),
          rect([104, 92, 94, 18], c.tint, { radius: 2 }),
          icon("calendar-days", 109, 97, 8, c.accent),
          k.text(
            [121, 96.5, 74, 10],
            [p(b(L("Zeitraum", "Dates"), { color: c.primary })), p(L("[Datum] bis [Datum]", "[Date] to [date]"))],
            { size: 9, spaceAfter: 0.5, lineHeight: 1.3 },
          ),
          rule(104, 120, 94, c.line),
          k.text(
            [104, 124, 60, 14],
            [
              p(b(office.name, { color: c.primary })),
              p([office.phone, office.email].filter(Boolean).join(" · ") || L("[Kontakt]", "[Contact]")),
            ],
            { size: 8, spaceAfter: 0.5, lineHeight: 1.3 },
          ),
          logo(k, 168, 124, 30, 14, { align: "left", wordmark: false }),
        ],
      },
    });
  },
};

const preisliste: FlyerTemplate = {
  id: "preisliste",
  name: "Leistungen und Preise",
  nameEn: "Services and prices",
  group: "Angebot",
  type: "zickzack",
  orientation: "portrait",
  description: "Zickzackfalz als Preisliste: Titel, drei Kategorien mit Preisspalte, Hinweis zur Anfrage und Kontakt.",
  descriptionEn:
    "Zigzag fold as a price list: cover, three categories with a price column, a note on enquiries and contact details.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    const price = L("[Preis]", "[Price]");
    const category = (y: number, title: string, rows: number, onTint = false) => [
      k.head([10, y, 79, 6], title, { size: 12 }),
      ...Array.from({ length: rows }, (_, index) => {
        const top = y + 12 + index * 19;
        return [
          rule(10, top - 2, 79, onTint ? mix(c.primary, c.tint, 0.7) : c.line),
          k.text(
            [10, top, 58, 14],
            [
              p(b(L(`Leistung ${index + 1}`, `Service ${index + 1}`), { color: c.primary })),
              p(L("Kurz beschreiben, was dazugehört.", "Briefly describe what is included.")),
            ],
            { size: 8.2, spaceAfter: 0.5, lineHeight: 1.3 },
          ),
          k.text([70, top, 19, 5], price, { size: 9, weight: 700, color: c.accent, align: "right" }),
        ];
      }).flat(),
    ];
    return doc("zickzack", "portrait", c.paper, {
      titel: {
        color: c.primary,
        elements: [
          visual(k, images, 0, [0, 0, 99, 112], "arches"),
          k.label([10, 124, 79, 4], office.name, { color: c.accentOnPrimary }),
          k.display([10, 131, 79, 30], L("Leistungen und Preise.", "Services and prices."), {
            size: 24,
            color: c.onPrimary,
          }),
          k.text([10, 166, 79, 10], L("Stand: [Monat Jahr]", "As of: [month year]"), {
            size: 9,
            color: mix(c.onPrimary, c.primary, 0.2),
          }),
          logo(k, 10, 186, 44, 15, { dark: true, wordmark: false }),
        ],
      },
      "innen-links": {
        elements: [
          k.display([10, 14, 79, 9], L("Unser Angebot.", "Our services."), { size: 18 }),
          category(32, L("Kategorie eins", "Category one"), 4),
          k.text(
            [10, 120, 79, 30],
            L(
              "Ergänzen oder streichen Sie Zeilen nach Bedarf. Preise lassen sich einzeln anpassen.",
              "Add or remove lines as needed. Each price can be adjusted on its own.",
            ),
            { size: 8, color: c.muted },
          ),
        ],
      },
      "innen-mitte": {
        elements: [
          category(14, L("Kategorie zwei", "Category two"), 4),
          visual(k, images, 1, [10, 108, 79, 60], "sun", "tint"),
        ],
      },
      "innen-rechts": {
        color: c.tint,
        elements: [
          category(14, L("Kategorie drei", "Category three"), 4),
          rect([10, 108, 79, 0.8], c.accent),
          k.text(
            [10, 114, 79, 30],
            L(
              "Alle Angaben ohne Gewähr. Individuelle Angebote erstellen wir gern auf Anfrage.",
              "Subject to change. We are happy to prepare an individual quote on request.",
            ),
            { size: 8.4 },
          ),
        ],
      },
      "aussen-links": {
        color: c.primary,
        elements: [
          k.display([10, 16, 79, 40], L("Fragen zu Preisen oder Terminen?", "Questions about prices or dates?"), {
            size: 21,
            color: c.onPrimary,
          }),
          k.text(
            [10, 62, 79, 20],
            L(
              "Wir beraten Sie gern persönlich und erstellen Ihnen ein passendes Angebot.",
              "We are happy to advise you in person and prepare a quote that fits.",
            ),
            { size: 9.5, color: mix(c.onPrimary, c.primary, 0.2) },
          ),
          icon("phone", 10, 92, 8, c.accentOnPrimary),
          k.head([22, 93, 67, 7], office.phone || L("[Telefon]", "[Phone]"), { size: 13, color: c.onPrimary }),
          visual(k, images, 2, [0, 120, 99, 90], "rings"),
        ],
      },
      "aussen-mitte": {
        elements: [
          k.display([10, 14, 79, 9], L("Kontakt", "Contact"), { size: 18 }),
          k.text(
            [10, 30, 79, 18],
            [
              p(b(office.legalName || office.name, { color: c.primary })),
              p(addressLines(office) || L("[Adresse]", "[Address]")),
            ],
            { size: 9, spaceAfter: 1 },
          ),
          k.text([10, 52, 79, 16], contactLines(office) || L("[Telefon, E-Mail]", "[Phone, email]"), { size: 9 }),
          rule(10, 74, 79, c.line),
          k.text([10, 79, 79, 32], hours(k), { size: 8.8, spaceAfter: 1 }),
          qr(website(office), 10, 150, 26, c.ink),
          k.text(
            [40, 152, 49, 14],
            office.url
              ? L("Alle Leistungen online: QR-Code scannen.", "All services online: scan the QR code.")
              : L("Kontaktdaten speichern: QR-Code scannen.", "Save our details: scan the QR code."),
            { size: 7.8 },
          ),
          logo(k, 10, 184, 46, 16),
        ],
      },
    });
  },
};

// ---- Aushang -----------------------------------------------------------------------------------------------------------

const oeffnungszeiten: FlyerTemplate = {
  id: "aushang-oeffnungszeiten",
  name: "Aushang Öffnungszeiten",
  nameEn: "Opening hours notice",
  group: "Aushang",
  type: "a4-1",
  orientation: "portrait",
  description:
    "A4-Aushang für Tür oder Schaufenster: Öffnungszeiten aus der Website in großer Schrift, darunter Kontakt und QR-Code.",
  descriptionEn:
    "A4 notice for the door or window: the website's opening hours in large type, contact details and a QR code below.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    const groups = groupedHours(office.hours, office.language);
    const rows = (
      groups.length
        ? groups
        : [
            { days: L("Montag bis Freitag", "Monday to Friday"), hours: L("[Uhrzeit]", "[Hours]") },
            { days: L("Samstag", "Saturday"), hours: L("[Uhrzeit]", "[Hours]") },
          ]
    ).slice(0, 7);
    // Few rows get a taller head and larger type, so the notice stays balanced.
    const head = rows.length <= 2 ? 132 : rows.length <= 4 ? 110 : 96;
    const step = rows.length > 4 ? 15 : rows.length > 2 ? 19 : 24;
    const size = rows.length > 4 ? 17 : rows.length > 2 ? 19 : 22;
    const top = head + 16;
    const headField = field(k, [0, 0, 210, head], "sun", "primary", [150, 8, 56, head - 16]);
    return doc("a4-1", "portrait", c.paper, {
      front: {
        elements: [
          // The head: colour field, a quiet halftone texture fading from the top right corner, then the motif on top.
          headField[0],
          graphic("halftone-corner", [96, -3, 117, Math.round(head * 0.55)], [c.lineOnPrimary], {
            flipX: true,
            flipY: true,
          }),
          headField.slice(1),
          k.label([16, 18, 120, 5], L("Öffnungszeiten", "Opening hours"), { color: c.onPrimary, size: 9 }),
          k.display([16, head - 52, 140, 40], L("Wir sind für Sie da.", "We are here for you."), {
            size: 44,
            color: c.onPrimary,
          }),
          ...rows.flatMap((row, index) => [
            rule(16, top + index * step, 178, c.line),
            k.text([16, top + 4 + index * step, 84, step - 6], row.days, {
              font: k.heading,
              weight: 700,
              size,
              color: c.primary,
              lineHeight: 1.1,
            }),
            k.text([102, top + 4 + index * step, 92, step - 6], row.hours, { size, align: "right", lineHeight: 1.1 }),
          ]),
          rule(16, top + rows.length * step, 178, c.line),
          k.text(
            [16, top + 7 + rows.length * step, 178, 12],
            L(
              "Termine außerhalb der Öffnungszeiten nach Vereinbarung.",
              "Appointments outside opening hours by arrangement.",
            ),
            { size: 11, color: c.muted },
          ),
          rect([0, 238, 210, 59], c.tint),
          logo(k, 16, 250, 60, 16),
          k.text(
            [16, 270, 120, 18],
            [
              p(b(office.phone || L("[Telefon]", "[Phone]"), { size: 13, color: c.primary })),
              p([office.email, office.website].filter(Boolean).join(" · ")),
            ],
            { size: 10, spaceAfter: 1.5 },
          ),
          qr(website(office), 168, 250, 26, c.ink),
        ],
      },
    });
  },
};

// ---- Karriere ----------------------------------------------------------------------------------------------------------

const stellenanzeige: FlyerTemplate = {
  id: "stellenanzeige",
  name: "Stellenanzeige",
  nameEn: "Job advertisement",
  group: "Karriere",
  type: "a4-2",
  orientation: "portrait",
  description:
    "A4 beidseitig: Stelle mit Bild, Aufgaben, Profil und Angebot vorn, Bewerbung mit E-Mail-QR-Code und Firmenprofil hinten.",
  descriptionEn:
    "A4 double-sided: the position with picture, tasks, profile and benefits on the front, how to apply with an email QR code on the back.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    const columns: [string, string[]][] = [
      [
        L("Ihre Aufgaben", "Your tasks"),
        [L("[Aufgabe eins]", "[Task one]"), L("[Aufgabe zwei]", "[Task two]"), L("[Aufgabe drei]", "[Task three]")],
      ],
      [
        L("Ihr Profil", "Your profile"),
        [
          L("[Ausbildung oder Erfahrung]", "[Training or experience]"),
          L("[Kenntnisse]", "[Skills]"),
          L("[Persönliche Stärken]", "[Personal strengths]"),
        ],
      ],
      [
        L("Das bieten wir", "What we offer"),
        [
          L("[Arbeitszeit]", "[Working hours]"),
          L("[Leistungen]", "[Benefits]"),
          L("[Team und Umfeld]", "[Team and setting]"),
        ],
      ],
    ];
    return doc("a4-2", "portrait", c.paper, {
      front: {
        elements: [
          visual(k, images, 0, [0, 0, 210, 118], "sun"),
          graphic("wave-layers", [-3, 96, 216, 23], [c.paper, c.highlight]),
          k.label([16, 130, 178, 5], L("Wir suchen Verstärkung", "We are hiring"), { size: 9 }),
          k.display([16, 139, 178, 28], L("[Stellenbezeichnung] (m/w/d)", "[Job title]"), { size: 34 }),
          k.text(
            [16, 170, 178, 8],
            L(
              `in Vollzeit oder Teilzeit, ab [Datum]${office.city ? `, in ${office.city}` : ""}`,
              `full or part time, from [date]${office.city ? `, in ${office.city}` : ""}`,
            ),
            { size: 12, color: c.muted },
          ),
          ...columns.flatMap(([title, list], index) => [
            rect([16 + index * 61, 192, 56, 1.2], c.accent),
            k.head([16 + index * 61, 198, 56, 6], title, { size: 12 }),
            k.text([16 + index * 61, 208, 56, 40], items(list), { size: 9.5, spaceAfter: 2.5 }),
          ]),
          rect([0, 262, 210, 35], c.primary),
          k.text(
            [16, 271, 118, 16],
            [
              p(
                b(
                  L(
                    "Neugierig? Wir freuen uns auf Ihre Bewerbung.",
                    "Interested? We look forward to your application.",
                  ),
                  { font: k.heading, size: 12, color: c.onPrimary },
                ),
              ),
              p(L("Alle Details auf der Rückseite.", "All details overleaf.")),
            ],
            { size: 9, color: mix(c.onPrimary, c.primary, 0.2), spaceAfter: 1.5 },
          ),
          logo(k, 150, 270, 44, 18, { dark: true, wordmark: false }),
        ],
      },
      back: {
        elements: [
          k.display([16, 18, 178, 12], L("So bewerben Sie sich.", "How to apply."), { size: 26 }),
          k.text(
            [16, 36, 120, 28],
            L(
              "Senden Sie uns Ihren Lebenslauf und ein paar Zeilen dazu, warum die Stelle zu Ihnen passt. Zeugnisse können Sie gern nachreichen.",
              "Send us your CV and a few lines on why the position suits you. Certificates can follow later.",
            ),
            { size: 10.5 },
          ),
          rect([16, 72, 178, 52], c.tint, { radius: 3 }),
          k.text(
            [24, 80, 120, 14],
            [
              p(b(L("Per E-Mail", "By email"), { color: c.primary })),
              p(b(office.email || L("[E-Mail]", "[Email]"), { color: c.accent, size: 13 })),
            ],
            { size: 10, spaceAfter: 1 },
          ),
          k.text(
            [24, 98, 120, 18],
            [
              p(b(L("Ihre Ansprechperson", "Your contact"), { color: c.primary })),
              p(L("[Name], [Funktion]", "[Name], [role]")),
              p(office.phone),
            ],
            { size: 9.5, spaceAfter: 0.8 },
          ),
          qr({ kind: "email", address: office.email, subject: L("Bewerbung", "Application") }, 160, 80, 26, c.ink),
          k.display([16, 140, 178, 9], L("Über uns", "About us"), { size: 18 }),
          k.text(
            [16, 154, 120, 36],
            L(
              "Stellen Sie Ihr Unternehmen kurz vor: was Sie machen, wie Ihr Team arbeitet und was neue Kolleginnen und Kollegen erwartet.",
              "Introduce your business briefly: what you do, how your team works and what new colleagues can expect.",
            ),
            { size: 10 },
          ),
          visual(k, images, 1, [140, 140, 54, 54], "rings", "tint"),
          rule(16, 252, 178, c.line),
          logo(k, 16, 258, 56, 18),
          k.text(
            [100, 258, 94, 20],
            [
              p(b(office.legalName || office.name, { color: c.primary })),
              p([addressLines(office).replace("\n", ", "), office.website].filter(Boolean).join("\n")),
            ],
            { size: 8.6, align: "right", spaceAfter: 1 },
          ),
        ],
      },
    });
  },
};

// ---- Veranstaltung -----------------------------------------------------------------------------------------------------

const einladung: FlyerTemplate = {
  id: "einladung",
  name: "Einladung zur Veranstaltung",
  nameEn: "Event invitation",
  group: "Veranstaltung",
  type: "a6-2",
  orientation: "landscape",
  description: "Postkarte A6 quer: Titel, Datum, Uhrzeit und Ort vorn, Anmeldung mit QR-Code und Kontakt hinten.",
  descriptionEn:
    "A6 landscape postcard: title, date, time and place on the front, registration with QR code and contact on the back.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("a6-2", "landscape", c.paper, {
      front: {
        color: c.primary,
        elements: [
          visual(k, images, 2, [92, 0, 56, 105], "sun"),
          k.label([10, 11, 76, 4], L("Einladung", "Invitation"), { color: c.accentOnPrimary }),
          k.display([10, 18, 76, 26], L("[Titel der Veranstaltung]", "[Event title]"), {
            size: 20,
            color: c.onPrimary,
          }),
          ...[
            ["calendar-days", L("[Datum]", "[Date]")],
            ["clock", L("[Uhrzeit]", "[Time]")],
            ["map-pin", office.street ? `${office.street}, ${office.city}`.replace(/, $/, "") : L("[Ort]", "[Place]")],
          ].flatMap(([symbol, value], index) => [
            icon(symbol, 10, 58 + index * 10, 5.5, c.accentOnPrimary, 1.6),
            k.text([19, 58.4 + index * 10, 67, 5], value, {
              size: 9,
              color: c.onPrimary,
              weight: index === 0 ? 700 : 400,
            }),
          ]),
          k.text([10, 92, 76, 5], office.name, { size: 7.5, color: mix(c.onPrimary, c.primary, 0.25) }),
        ],
      },
      back: {
        elements: [
          k.display([10, 10, 128, 9], L("Wir freuen uns auf Sie.", "We look forward to seeing you."), { size: 15 }),
          k.text(
            [10, 22, 92, 26],
            L(
              "Beschreiben Sie kurz, was Gäste erwartet: Programm, Dauer und ob es Essen und Getränke gibt.",
              "Describe briefly what guests can expect: programme, duration and whether there is food and drink.",
            ),
            { size: 8.6 },
          ),
          graphic("confetti", [106, 22, 32, 20], [c.accent, c.highlight, c.primary], { strokeWidth: 1.2 }),
          rule(10, 53, 92, c.line),
          k.text(
            [10, 56, 92, 22],
            [
              p(b(L("Bitte melden Sie sich bis [Datum] an:", "Please register by [date]:"), { color: c.primary })),
              p([office.phone, office.email].filter(Boolean).join("\n") || L("[Kontakt]", "[Contact]")),
            ],
            { size: 8.6, spaceAfter: 1 },
          ),
          qr({ kind: "email", address: office.email, subject: L("Anmeldung", "Registration") }, 112, 52, 26, c.ink),
          k.text([108, 80, 30, 8], L("Anmelden per E-Mail", "Register by email"), {
            size: 7,
            color: c.muted,
            align: "center",
            lineHeight: 1.25,
          }),
          logo(k, 10, 84, 44, 13),
        ],
      },
    });
  },
};

// ---- Karte -------------------------------------------------------------------------------------------------------------

const terminkarte: FlyerTemplate = {
  id: "terminkarte",
  name: "Terminkarte",
  nameEn: "Appointment card",
  group: "Karte",
  type: "a6-2",
  orientation: "portrait",
  description:
    "Postkarte A6 hoch für den nächsten Termin: Felder für Datum, Uhrzeit und Ansprechperson, dazu Kontakt und Öffnungszeiten.",
  descriptionEn:
    "A6 portrait card for the next appointment: fields for date, time and contact person, plus contact details and opening hours.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("a6-2", "portrait", c.paper, {
      front: {
        color: c.primary,
        elements: [
          logo(k, 10, 12, 52, 16, { dark: true }),
          graphic("orbit", [50, 34, 46, 46], [c.lineOnPrimary, c.accentOnPrimary, c.onPrimary], { strokeWidth: 0.75 }),
          k.display([10, 84, 85, 22], L("Ihr nächster Termin.", "Your next appointment."), {
            size: 21,
            color: c.onPrimary,
          }),
          rect([0, 112, 105, 36], c.tint),
          k.text(
            [10, 118, 85, 20],
            [
              p(b(office.phone || L("[Telefon]", "[Phone]"), { font: k.heading, size: 11, color: c.primary })),
              p(addressLines(office) || L("[Adresse]", "[Address]")),
            ],
            { size: 8.4, spaceAfter: 1, lineHeight: 1.35 },
          ),
        ],
      },
      back: {
        elements: [
          k.display([8, 9, 89, 7], L("Termin", "Appointment"), { size: 14 }),
          ...[L("Datum", "Date"), L("Uhrzeit", "Time"), L("bei", "With")].flatMap((field, index) => [
            k.text([8, 21 + index * 11.5, 40, 5], field, { size: 7.5, color: c.muted }),
            rule(8, 30.5 + index * 11.5, 89, c.primary, 0.6),
          ]),
          k.text(
            [8, 58, 89, 12],
            L(
              "Können Sie den Termin nicht wahrnehmen? Bitte sagen Sie rechtzeitig ab.",
              "Cannot make it? Please let us know in good time.",
            ),
            { size: 7.8, lineHeight: 1.35 },
          ),
          rect([0, 76, 105, 72], c.tint),
          k.text([8, 82, 60, 24], [p(b(office.name, { color: c.primary })), p(office.phone), p(office.email)], {
            size: 7.8,
            lineHeight: 1.35,
            spaceAfter: 1,
          }),
          qr(vcard(office), 75, 82, 22, c.ink),
          k.text([8, 112, 89, 26], hours(k), { size: 7.6, lineHeight: 1.3, spaceAfter: 0.5 }),
        ],
      },
    });
  },
};

const gutschein: FlyerTemplate = {
  id: "gutschein",
  name: "Gutschein",
  nameEn: "Gift voucher",
  group: "Karte",
  type: "dl-2",
  orientation: "landscape",
  description:
    "Gutschein im Format DIN lang quer: Bild oder Farbfläche, Felder für Wert, Empfänger und Absender, Einlösehinweise auf der Rückseite.",
  descriptionEn:
    "DL landscape gift voucher: picture or colour field, fields for value, recipient and sender, redemption details on the back.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    return doc("dl-2", "landscape", c.paper, {
      front: {
        elements: [
          visual(k, images, 2, [0, 0, 78, 99], "rings"),
          k.label([90, 10, 110, 4], office.name),
          k.display([90, 17, 110, 16], L("Gutschein", "Gift voucher"), { size: 34 }),
          ...[L("Im Wert von", "Value"), L("Für", "For"), L("Von", "From")].flatMap((field, index) => [
            k.text([90, 42 + index * 15, 30, 5], field, { size: 8, color: c.muted }),
            rule(90, 51 + index * 15, 110, c.primary, 0.6),
          ]),
          // Corner marks frame the fields like a printed voucher.
          graphic("frame-corners", [85, 6, 119, 87], [c.accent], { strokeWidth: 1 }),
          icon("gift", 187, 19, 9, c.accent, 1.5),
        ],
      },
      back: {
        color: c.tint,
        elements: [
          k.display([12, 10, 120, 9], L("Einlösbar bei", "Redeemable at"), { size: 15 }),
          k.text(
            [12, 22, 92, 22],
            [
              p(b(office.legalName || office.name, { color: c.primary })),
              p(addressLines(office) || L("[Adresse]", "[Address]")),
              p(office.phone),
            ],
            { size: 8.6, spaceAfter: 1 },
          ),
          k.text([12, 48, 92, 26], hours(k), { size: 8, spaceAfter: 0.5, lineHeight: 1.3 }),
          ...[L("Gutschein-Nr.", "Voucher no."), L("Gültig bis", "Valid until")].flatMap((field, index) => [
            k.text([116, 22 + index * 15, 40, 5], field, { size: 7.8, color: c.muted }),
            rule(116, 31 + index * 15, 82, c.primary, 0.6),
          ]),
          k.text([116, 56, 82, 10], L("Bitte bei der Einlösung vorlegen.", "Please present when redeeming."), {
            size: 7.8,
          }),
          logo(k, 116, 74, 50, 15),
        ],
      },
    });
  },
};

const grusskarte: FlyerTemplate = {
  id: "grusskarte",
  name: "Grußkarte zum Jahreswechsel",
  nameEn: "Season's greetings card",
  group: "Karte",
  type: "klappkarte",
  orientation: "portrait",
  description:
    "Klappkarte mit Jahreszahl auf dem Titel, Bild innen links und Platz für Gruß, Hinweis zu Betriebsferien und Unterschriften.",
  descriptionEn:
    "Folded card with the year on the cover, a picture inside on the left and room for the greeting, holiday closure and signatures.",
  build: ({ office, images }) => {
    const k = kit({ office, images });
    const { c, L } = k;
    const now = new Date();
    const year = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
    return doc("klappkarte", "portrait", c.paper, {
      titel: {
        color: c.primary,
        elements: [
          shape("ellipse", [22.25, 32, 104, 104], null, c.lineOnPrimary, 0.75),
          shape("ellipse", [36.25, 46, 76, 76], null, c.accentOnPrimary, 0.6),
          graphic("sparkles", [99, 37, 18, 18], [c.onPrimary, c.accentOnPrimary]),
          k.display([14, 69, 120.5, 29], String(year), {
            size: 66,
            color: c.onPrimary,
            tracking: -20,
            lineHeight: 1,
            align: "center",
          }),
          k.text(
            [20, 150, 108.5, 16],
            L("Frohe Festtage und ein gutes neues Jahr", "Season's greetings and a happy new year"),
            { font: k.heading, weight: 700, size: 15, color: c.onPrimary, align: "center", lineHeight: 1.15 },
          ),
          logo(k, 44.25, 184, 60, 16, { dark: true, align: "center" }),
        ],
      },
      "innen-links": { elements: [visual(k, images, 0, [0, 0, 148.5, 210], "dots", "tint", { x: 0.5, y: 0.42 })] },
      "innen-rechts": {
        elements: [
          k.display([18, 26, 112, 22], L("Liebe Kundinnen und Kunden,", "Dear customers,"), {
            size: 22,
            lineHeight: 1.08,
          }),
          k.text(
            [18, 54, 112, 52],
            [
              p(
                L(
                  "für das Vertrauen und die gute Zusammenarbeit in diesem Jahr danken wir Ihnen herzlich.",
                  "Thank you very much for your trust and the good cooperation this year.",
                ),
              ),
              p(
                L(
                  "Wir wünschen Ihnen und Ihren Familien frohe Festtage, Gesundheit und alles Gute für das neue Jahr.",
                  "We wish you and your families happy holidays, good health and all the best for the new year.",
                ),
              ),
            ],
            { size: 12, lineHeight: 1.4, spaceAfter: 7 },
          ),
          rule(18, 118, 112, c.line),
          k.text(
            [18, 124, 112, 20],
            L(
              "Zwischen den Jahren haben wir vom [Datum] bis einschließlich [Datum] geschlossen. Ab [Datum] sind wir wieder für Sie da.",
              "Between the holidays we are closed from [date] to [date] inclusive. We are back for you from [date].",
            ),
            { size: 10, color: c.accent, lineHeight: 1.35 },
          ),
          k.text([18, 164, 112, 14], L(`Ihr Team von ${office.name}`, `Your team at ${office.name}`), {
            font: k.heading,
            weight: 700,
            size: 12,
            color: c.primary,
            lineHeight: 1.2,
          }),
        ],
      },
      rueckseite: {
        elements: [
          logo(k, 39.25, 70, 70, 22, { align: "center", size: 16 }),
          k.text(
            [24, 166, 100.5, 16],
            [office.legalName || office.name, [office.street, town(office)].filter(Boolean).join(", "), office.website]
              .filter(Boolean)
              .join("\n"),
            { size: 8, color: c.muted, align: "center", lineHeight: 1.4 },
          ),
        ],
      },
    });
  },
};

/** Templates in the order of the gallery: company, offers, notices, careers, events and cards. */
export const FLYER_TEMPLATES: FlyerTemplate[] = [
  unternehmensprofil,
  kurzprofil,
  angebot,
  aktion,
  preisliste,
  oeffnungszeiten,
  stellenanzeige,
  einladung,
  terminkarte,
  gutschein,
  grusskarte,
];

export function buildTemplate(template: FlyerTemplate, context: TemplateContext): FlyerDocument {
  counter = 0;
  return template.build(context);
}
