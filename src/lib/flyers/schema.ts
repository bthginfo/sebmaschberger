// Data model of a flyer project and its validation. Shared by the editor (types) and the API (zod).
// Positions and sizes in millimetres from the top-left corner of the panel, type sizes and line widths in points.

import { z } from "zod";
import { FLYER_FONT_IDS, type FlyerFontId } from "./fonts";
import { FLYER_TYPES, panelsFor, type FlyerType, type Orientation } from "./formats";
import { ARROW_HEADS, LINE_CAPS, SHAPE_KINDS } from "./shapes";

export const hexColor = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Bitte geben Sie eine Farbe als Hexwert an, z. B. #1f4d45.");
const length = z.number().finite().min(-1000).max(1000);
const size = z.number().finite().min(0).max(1000);

/**
 * Image sources the flyer may reference: the website's media library (Blob store, the local store of an installation
 * without one, and the images shipped in public/media). Anything else, including data: and javascript: URLs, is refused.
 */
export function isAllowedImageSource(value: string): boolean {
  if (/^\/media\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp|svg)$/.test(value)) return true;
  if (/^\/api\/media\/local\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(value))
    return true;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(".public.blob.vercel-storage.com") &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
const imageSource = z
  .string()
  .max(600)
  .refine(
    isAllowedImageSource,
    "Dieses Bild stammt nicht aus der Medienbibliothek. Bitte wählen Sie es dort erneut aus.",
  );
const natural = z.object({ w: z.number().int().min(1).max(20000), h: z.number().int().min(1).max(20000) });
/** Visible part of an image: `zoom` 1 fills the frame, `x`/`y` place the centre of the visible part (0–1). */
const crop = z.object({ zoom: z.number().min(1).max(10), x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

export const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export const LIST_KINDS = ["bullet", "dash", "number"] as const;

const runSchema = z.object({
  text: z.string().max(5000),
  font: z.enum(FLYER_FONT_IDS).optional(),
  weight: z.number().int().min(100).max(900).optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  size: z.number().min(4).max(400).optional(),
  color: hexColor.optional(),
  /** Letter spacing in thousandths of an em. */
  tracking: z.number().min(-100).max(800).optional(),
});
const paragraphSchema = z.object({
  runs: z.array(runSchema).min(1).max(200),
  align: z.enum(ALIGNMENTS).optional(),
  list: z.enum(LIST_KINDS).optional(),
});
export const textStyleSchema = z.object({
  font: z.enum(FLYER_FONT_IDS),
  weight: z.number().int().min(100).max(900),
  italic: z.boolean(),
  underline: z.boolean(),
  size: z.number().min(4).max(400),
  color: hexColor,
  tracking: z.number().min(-100).max(800),
  lineHeight: z.number().min(0.7).max(3),
  align: z.enum(ALIGNMENTS),
  /** Space after each paragraph in points. */
  spaceAfter: z.number().min(0).max(144),
});

const base = {
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  x: length,
  y: length,
  w: size.min(0.5),
  h: size,
  rotation: z.number().min(-360).max(360),
  opacity: z.number().min(0).max(1),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
};
const textElement = z.object({
  ...base,
  type: z.literal("text"),
  style: textStyleSchema,
  paragraphs: z.array(paragraphSchema).min(1).max(400),
});
const imageElement = z.object({
  ...base,
  type: z.literal("image"),
  src: imageSource,
  natural,
  crop,
  radius: size,
  alt: z.string().max(300).optional(),
});
/** Position in the frame of a shape as a fraction of its width or height (a little outside is tolerated). */
const fraction = z.number().finite().min(-1).max(2);
const shapeElement = z.object({
  ...base,
  type: z.literal("shape"),
  shape: z.enum(SHAPE_KINDS),
  fill: hexColor.nullable(),
  stroke: hexColor.nullable(),
  strokeWidth: z.number().min(0).max(60),
  radius: size,
  dash: z.enum(["solid", "dashed", "dotted"]),
  /** Lines and curves: end points in the frame. Without them a line runs across the middle of its frame. */
  ends: z.object({ x1: fraction, y1: fraction, x2: fraction, y2: fraction }).optional(),
  /** Curves: the point the curve passes through halfway between its ends. */
  bend: z.object({ x: fraction, y: fraction }).optional(),
  arrowStart: z.enum(ARROW_HEADS).optional(),
  arrowEnd: z.enum(ARROW_HEADS).optional(),
  /** Ends of lines and curves: square ("butt", the default) or round. */
  cap: z.enum(LINE_CAPS).optional(),
});
const logoElement = z.object({
  ...base,
  type: z.literal("logo"),
  src: imageSource,
  natural,
  variant: z.enum(["original", "white"]),
});
const short = z.string().trim().max(200);
export const qrContentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("url"), url: z.string().trim().max(600) }),
  z.object({ kind: z.literal("tel"), number: z.string().trim().max(60) }),
  z.object({ kind: z.literal("email"), address: z.string().trim().max(200), subject: short.optional() }),
  z.object({
    kind: z.literal("vcard"),
    name: short,
    org: short.optional(),
    title: short.optional(),
    phone: short.optional(),
    email: short.optional(),
    url: short.optional(),
    street: short.optional(),
    postalCode: short.optional(),
    city: short.optional(),
  }),
]);
const qrElement = z.object({
  ...base,
  type: z.literal("qr"),
  qr: qrContentSchema,
  color: hexColor,
  background: hexColor.nullable(),
});
const iconElement = z.object({
  ...base,
  type: z.literal("icon"),
  icon: z
    .string()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-]+$/),
  color: hexColor,
  strokeWidth: z.number().min(0.5).max(4),
});
/**
 * A decorative graphic of the catalog (graphics-catalog.ts): its colour slots in order, mirroring, the stroke width of
 * line graphics in points and the tile size of patterns relative to their own size.
 */
const graphicElement = z.object({
  ...base,
  type: z.literal("graphic"),
  graphic: z
    .string()
    .min(1)
    .max(60)
    .regex(/^[a-z0-9-]+$/),
  colors: z.array(hexColor).min(1).max(3),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  strokeWidth: z.number().min(0.1).max(20).optional(),
  scale: z.number().min(0.25).max(6).optional(),
});

export const elementSchema = z.discriminatedUnion("type", [
  textElement,
  imageElement,
  shapeElement,
  logoElement,
  qrElement,
  iconElement,
  graphicElement,
]);
const backgroundSchema = z.object({
  color: hexColor,
  image: z.object({ src: imageSource, natural, crop, opacity: z.number().min(0).max(1) }).optional(),
});
const panelSchema = z.object({
  id: z.string().min(1).max(40),
  background: backgroundSchema,
  elements: z.array(elementSchema).max(300),
});

export const documentSchema = z
  .object({
    version: z.literal(1),
    type: z.enum(FLYER_TYPES),
    orientation: z.enum(["portrait", "landscape"]),
    panels: z.array(panelSchema).min(1).max(6),
  })
  .superRefine((doc, context) => {
    const expected = panelsFor(doc.type, doc.orientation).map(panel => panel.id);
    const actual = doc.panels.map(panel => panel.id);
    if (expected.join("|") !== actual.join("|"))
      context.addIssue({
        code: "custom",
        path: ["panels"],
        message: "Die Seiten passen nicht zum gewählten Flyer-Format.",
      });
    const ids = new Set<string>();
    for (const panel of doc.panels)
      for (const element of panel.elements) {
        if (ids.has(element.id))
          context.addIssue({ code: "custom", path: ["panels"], message: "Ein Element ist doppelt vorhanden." });
        ids.add(element.id);
      }
  });

export const projectNameSchema = z.string().trim().min(1, "Bitte geben Sie dem Flyer einen Namen.").max(120);

export type TextRun = z.infer<typeof runSchema> & { font?: FlyerFontId };
export type Paragraph = z.infer<typeof paragraphSchema>;
export type TextStyle = z.infer<typeof textStyleSchema>;
export type Alignment = (typeof ALIGNMENTS)[number];
export type ListKind = (typeof LIST_KINDS)[number];
export type TextElement = z.infer<typeof textElement>;
export type ImageElement = z.infer<typeof imageElement>;
export type ShapeElement = z.infer<typeof shapeElement>;
export type LogoElement = z.infer<typeof logoElement>;
export type QrElement = z.infer<typeof qrElement>;
export type QrContent = z.infer<typeof qrContentSchema>;
export type IconElement = z.infer<typeof iconElement>;
export type GraphicElement = z.infer<typeof graphicElement>;
export type FlyerElement = z.infer<typeof elementSchema>;
export type ElementType = FlyerElement["type"];
export type PanelBackground = z.infer<typeof backgroundSchema>;
export type FlyerPanel = z.infer<typeof panelSchema>;
export type FlyerDocument = z.infer<typeof documentSchema> & { type: FlyerType; orientation: Orientation };
export type ImageCrop = z.infer<typeof crop>;

export interface FlyerProject {
  id: string;
  name: string;
  /** Language of the template texts the flyer started with ("de" or "en"). */
  language?: "de" | "en";
  doc: FlyerDocument;
  /** Increases with every save; a save with an older revision is refused. */
  revision: number;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
  createdByName: string;
  updatedByName: string;
}
export interface FlyerSummary {
  id: string;
  name: string;
  type: FlyerType;
  orientation: Orientation;
  updatedAt: string;
  updatedByName: string;
  revision: number;
  /** First panel, for the preview in the list. */
  cover: FlyerPanel;
}

export function summary(project: FlyerProject): FlyerSummary {
  return {
    id: project.id,
    name: project.name,
    type: project.doc.type,
    orientation: project.doc.orientation,
    updatedAt: project.updatedAt,
    updatedByName: project.updatedByName,
    revision: project.revision,
    cover: project.doc.panels[0],
  };
}

/** An empty flyer of the given format: white panels without elements. */
export function blankDocument(type: FlyerType, orientation: Orientation = "portrait"): FlyerDocument {
  return {
    version: 1,
    type,
    orientation,
    panels: panelsFor(type, orientation).map(panel => ({
      id: panel.id,
      background: { color: "#ffffff" },
      elements: [],
    })),
  };
}

/** Default text style of new text boxes. */
export const defaultTextStyle: TextStyle = {
  font: "dm-sans",
  weight: 400,
  italic: false,
  underline: false,
  size: 11,
  color: "#1d2321",
  tracking: 0,
  lineHeight: 1.35,
  align: "left",
  spaceAfter: 4,
};
