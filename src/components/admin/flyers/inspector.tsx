"use client";

// Context inspector: shows only what fits the current selection (page, text, image, shape, logo, QR code, icon).
// On phones it is a bottom sheet; its parts also fill the small panels of the context bar.

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  Bold,
  Copy,
  Crop,
  Eye,
  EyeOff,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Lock,
  Minus,
  Trash2,
  Underline,
  Unlock,
  X,
} from "lucide-react";
import type { SwatchColor } from "@/lib/flyers/brand";
import { FLYER_FONTS, WEIGHT_LABELS, hasBold, type FlyerFontId } from "@/lib/flyers/fonts";
import type { PanelSpec } from "@/lib/flyers/formats";
import { effectiveDpi } from "@/lib/flyers/units";
import type { AlignMode, AlignTarget } from "@/lib/flyers/geometry";
import { searchIcons } from "@/lib/flyers/icons";
import type { RunPatch, RunStyle } from "@/lib/flyers/rich-text";
import type {
  Alignment,
  FlyerElement,
  FlyerPanel,
  GraphicElement,
  ListKind,
  QrContent,
  ShapeElement,
  TextStyle,
} from "@/lib/flyers/schema";
import { graphicKeepsAspect } from "@/lib/flyers/graphics";
import {
  ARROW_HEADS,
  ARROW_HEAD_LABELS,
  SHAPE_INFO,
  arrowHead,
  isLineShape,
  isStrokeShape,
  lineFrame,
  lineMeasure,
  linePageGeometry,
  moveLinePoint,
  refitLine,
  type ArrowHead,
} from "@/lib/flyers/shapes";
import { visibleSource } from "@/lib/flyers/geometry";
import { ColorField, NumberField, Segmented, SelectField, SliderField } from "./controls";
import { Toggle } from "../admin-ui";
import { elementLabel, type ElementUpdates } from "./canvas";
import { FontPicker } from "./font-picker";
import { GraphicColorFields, GraphicQuickActions, GraphicStyleFields } from "./graphic-fields";
import { useGraphicCatalog } from "./graphic-view";
import { PositionControls } from "./position";
import { useFlyerText } from "./i18n";
import { useFlyerBrand } from "./brand-context";
import styles from "./flyers.module.css";

export interface TextInfo {
  styles: RunStyle[];
  align: Alignment | undefined;
  list: ListKind | "none" | undefined;
  base: TextStyle;
  scope: "box" | "selection" | "caret";
}

export interface InspectorProps {
  panel: FlyerPanel;
  /** Fonts used anywhere in the document, offered first in the font picker. */
  usedFonts: FlyerFontId[];
  spec: PanelSpec;
  selected: FlyerElement[];
  text: TextInfo | null;
  extraSwatches: SwatchColor[];
  open: boolean;
  onClose: () => void;
  onUpdate: (updates: ElementUpdates, key?: string) => void;
  onPanel: (patch: Partial<FlyerPanel["background"]>, key?: string) => void;
  onTextStyle: (patch: RunPatch) => void;
  onParagraph: (patch: { align?: Alignment; list?: ListKind | null }) => void;
  onTextBox: (patch: Partial<Pick<TextStyle, "lineHeight" | "spaceAfter">>) => void;
  onArrange: (action: "forward" | "backward" | "front" | "back" | "duplicate" | "delete" | "lock" | "hide") => void;
  onAlign: (mode: AlignMode) => void;
  onCenter: () => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  /** Several elements align to each other or move together on the page. */
  alignTo: AlignTarget;
  onAlignTo: (target: AlignTarget) => void;
  /** Modifier key for the shortcut hints (⌘ or Strg). */
  mod?: string;
  onPickImage: (target: "replace" | "background") => void;
  onCrop: (id: string | null) => void;
  cropId: string | null;
  showGuides: boolean;
  onGuides: (value: boolean) => void;
  /** Touch screen: hints speak of tapping instead of clicking. */
  touch?: boolean;
  /** Graphics: to the back (and locked, if `lockBackground`), and over the whole page. */
  onToBack: () => void;
  onFillPage: () => void;
  lockBackground: boolean;
  onLockBackground: (value: boolean) => void;
}

/** Elements whose width and height change together. */
const proportional = (element: FlyerElement) =>
  element.type === "qr" ||
  element.type === "icon" ||
  element.type === "logo" ||
  (element.type === "graphic" && graphicKeepsAspect(element.graphic));
const same = <T,>(values: T[]): { value: T; mixed: boolean } => ({
  value: values[0],
  mixed: values.some(value => value !== values[0]),
});

export function Inspector(props: InspectorProps) {
  const { t, language } = useFlyerText();
  const { selected, spec } = props;
  const single = selected.length === 1 ? selected[0] : null;
  const title = !selected.length
    ? t(spec.label)
    : single
      ? t(elementLabel(single, language))
      : t("{count} Elemente", { count: selected.length });
  const sheet = useSheetDrag(props.onClose);
  return (
    <aside
      ref={sheet.ref}
      id="fs-properties"
      data-help="flyer-properties"
      className={styles.inspector}
      data-open={props.open}
      data-bottom-overlay={props.open || undefined}
      aria-label={t("Eigenschaften")}
    >
      <div className={styles.sheetGrip} {...sheet.grip} aria-hidden="true" />
      <div className={styles.inspectorHead}>
        <h2>{title}</h2>
        <button
          type="button"
          className={`${styles.tool} ${styles.iconTool} ${styles.closeInspector}`}
          aria-label={t("Eigenschaften schließen")}
          title={t("Eigenschaften schließen")}
          onClick={props.onClose}
        >
          <X size={18} />
        </button>
      </div>
      {!selected.length && <PageSection {...props} />}
      {props.text && single?.type === "text" && <TextSection {...props} text={props.text} />}
      {single?.type === "image" && <ImageSection {...props} element={single} />}
      {selected.length > 0 && selected.every(element => element.type === "shape") && (
        <ShapeSection {...props} shapes={selected as ShapeElement[]} />
      )}
      {single?.type === "logo" && (
        <section className={styles.group}>
          <h3>{t("Logo")}</h3>
          <LogoFields element={single} onUpdate={props.onUpdate} />
        </section>
      )}
      {single?.type === "qr" && <QrSection {...props} element={single} />}
      {single?.type === "icon" && <IconSection {...props} element={single} />}
      {single?.type === "graphic" && <GraphicSection {...props} element={single} />}
      {selected.length > 0 && <ArrangeSection {...props} />}
      {!selected.length && (
        <p className={styles.hint}>
          {t(
            "Wählen Sie ein Element auf der Seite aus, um es zu bearbeiten. Neue Elemente fügen Sie über die Werkzeugleiste ein.",
          )}
        </p>
      )}
    </aside>
  );
}

/** Colour and picture of a page: in the inspector and in the "Hintergrund" panel on phones. */
export function BackgroundFields({
  panel,
  onPanel,
  onPickImage,
  extraSwatches,
  intro,
}: Pick<InspectorProps, "panel" | "onPanel" | "onPickImage" | "extraSwatches"> & { intro?: ReactNode }) {
  const { t, number: fmt } = useFlyerText();
  const image = panel.background.image;
  return (
    <>
      <section className={styles.group}>
        {intro}
        <ColorField
          label={t("Hintergrundfarbe")}
          value={panel.background.color}
          extra={extraSwatches}
          onChange={color => onPanel({ color: color ?? "#ffffff" })}
        />
      </section>
      <section className={styles.group}>
        <h3>{t("Hintergrundbild")}</h3>
        <div className={styles.buttonRow}>
          <button type="button" className={styles.small} onClick={() => onPickImage("background")}>
            <ImagePlus size={15} aria-hidden="true" />
            {image ? t("Bild ersetzen") : t("Bild wählen")}
          </button>
          {image && (
            <button type="button" className={styles.small} data-danger onClick={() => onPanel({ image: undefined })}>
              <Trash2 size={15} aria-hidden="true" />
              {t("Entfernen")}
            </button>
          )}
        </div>
        {image && (
          <>
            <SliderField
              label={t("Vergrößerung")}
              value={image.crop.zoom}
              min={1}
              max={4}
              step={0.05}
              format={value => `${fmt(value * 100, 0)} %`}
              onChange={zoom => onPanel({ image: { ...image, crop: { ...image.crop, zoom } } }, "bg-zoom")}
            />
            <SliderField
              label={t("Ausschnitt waagerecht")}
              value={image.crop.x}
              min={0}
              max={1}
              step={0.01}
              format={value => `${fmt(value * 100, 0)} %`}
              onChange={x => onPanel({ image: { ...image, crop: { ...image.crop, x } } }, "bg-x")}
            />
            <SliderField
              label={t("Ausschnitt senkrecht")}
              value={image.crop.y}
              min={0}
              max={1}
              step={0.01}
              format={value => `${fmt(value * 100, 0)} %`}
              onChange={y => onPanel({ image: { ...image, crop: { ...image.crop, y } } }, "bg-y")}
            />
            <SliderField
              label={t("Deckkraft")}
              value={image.opacity}
              min={0.1}
              max={1}
              step={0.05}
              format={value => `${fmt(value * 100, 0)} %`}
              onChange={opacity => onPanel({ image: { ...image, opacity } }, "bg-opacity")}
            />
          </>
        )}
      </section>
    </>
  );
}

function PageSection(props: InspectorProps) {
  const { t, number: fmt } = useFlyerText();
  const { spec, showGuides, onGuides } = props;
  return (
    <>
      <BackgroundFields
        {...props}
        intro={
          <p className={styles.hint}>
            {t(spec.hint)}. {fmt(spec.width)} × {fmt(spec.height)} mm.
          </p>
        }
      />
      <section className={styles.group}>
        <h3>{t("Ansicht")}</h3>
        <Toggle
          checked={showGuides}
          onChange={onGuides}
          label={t("Hilfslinien zeigen")}
          hint={t("Rand, Falz und Sicherheitsabstand")}
        />
        <p className={styles.hint}>
          {t(
            "Die gestrichelten Linien erscheinen nicht im PDF. Wichtige Inhalte bleiben innerhalb des Sicherheitsabstands, Hintergründe dürfen bis an den Rand reichen.",
          )}
        </p>
      </section>
    </>
  );
}

export function LogoFields({
  element,
  onUpdate,
}: {
  element: Extract<FlyerElement, { type: "logo" }>;
  onUpdate: InspectorProps["onUpdate"];
}) {
  const { t } = useFlyerText();
  return (
    <>
      <Segmented
        label={t("Darstellung")}
        value={element.variant}
        options={[
          { value: "original", label: "Farbig" },
          { value: "white", label: "Weiß" },
        ]}
        onChange={variant => onUpdate({ [element.id]: { variant } })}
      />
      <p className={styles.hint}>
        {t(
          "„Weiß“ eignet sich für dunkle Hintergründe. Für scharfe Kanten im Druck hilft eine große Logodatei unter „Design → Logo“.",
        )}
      </p>
    </>
  );
}

function TextSection({
  text,
  onTextStyle,
  onParagraph,
  onTextBox,
  extraSwatches,
  touch,
  usedFonts,
}: InspectorProps & { text: TextInfo }) {
  const { t } = useFlyerText();
  const { siteFonts } = useFlyerBrand();
  const font = same(text.styles.map(style => style.font));
  const weight = same(text.styles.map(style => style.weight));
  const size = same(text.styles.map(style => style.size));
  const color = same(text.styles.map(style => style.color));
  const tracking = same(text.styles.map(style => style.tracking));
  const bold = text.styles.every(style => style.weight >= 600);
  const italic = text.styles.every(style => style.italic);
  const underline = text.styles.every(style => style.underline);
  const family = FLYER_FONTS[font.value];
  const scope =
    text.scope === "selection"
      ? t("Gilt für den markierten Text.")
      : text.scope === "caret"
        ? t("Gilt für das Wort an der Einfügemarke oder den nächsten getippten Text.")
        : touch
          ? t("Gilt für das ganze Textfeld. Tippen Sie den Text an, um einzelne Wörter zu formatieren.")
          : t("Gilt für das ganze Textfeld. Doppelklicken Sie, um einzelne Wörter zu formatieren.");
  return (
    <>
      <section className={styles.group}>
        <h3>{t("Schrift")}</h3>
        <p className={styles.hint}>{scope}</p>
        <FontPicker
          value={font.value}
          mixed={font.mixed}
          used={usedFonts}
          site={siteFonts}
          onChange={value => onTextStyle({ font: value })}
          touch={touch}
        />
        <div className={styles.numberRow}>
          <SelectField
            label={t("Stärke")}
            value={String(weight.value)}
            mixed={weight.mixed}
            options={family.weights.map(value => ({
              value: String(value),
              label: WEIGHT_LABELS[value] ?? String(value),
            }))}
            onChange={value => onTextStyle({ weight: Number(value) })}
          />
          <NumberField
            label={t("Größe")}
            unit="pt"
            value={size.value}
            mixed={size.mixed}
            min={4}
            max={400}
            step={0.5}
            onChange={value => onTextStyle({ size: value })}
          />
        </div>
        <div className={styles.row}>
          <div className={styles.segmented} role="group" aria-label={t("Auszeichnung")}>
            <button
              type="button"
              aria-pressed={bold}
              aria-label={t("Fett")}
              title={
                hasBold(font.value)
                  ? t("Fett (⌘/Strg+B)")
                  : t("{font} hat keinen fetten Schnitt", { font: family.label })
              }
              disabled={!hasBold(font.value) && !bold}
              onClick={() => onTextStyle({ weight: bold ? 400 : 700 })}
            >
              <Bold size={16} />
            </button>
            <button
              type="button"
              aria-pressed={italic}
              aria-label={t("Kursiv")}
              title={family.italic ? t("Kursiv (⌘/Strg+I)") : t("{font} hat keine Kursive", { font: family.label })}
              disabled={!family.italic && !italic}
              onClick={() => onTextStyle({ italic: !italic })}
            >
              <Italic size={16} />
            </button>
            <button
              type="button"
              aria-pressed={underline}
              aria-label={t("Unterstrichen")}
              title={t("Unterstrichen (⌘/Strg+U)")}
              onClick={() => onTextStyle({ underline: !underline })}
            >
              <Underline size={16} />
            </button>
          </div>
        </div>
        <ColorField
          label={t("Textfarbe")}
          value={color.value}
          mixed={color.mixed}
          extra={extraSwatches}
          onChange={value => value && onTextStyle({ color: value })}
        />
      </section>
      <section className={styles.group}>
        <h3>{t("Absatz")}</h3>
        <Segmented
          label={t("Ausrichtung")}
          value={text.align}
          onChange={align => onParagraph({ align })}
          options={[
            { value: "left", label: "Linksbündig", icon: <AlignLeft size={16} /> },
            { value: "center", label: "Zentriert", icon: <AlignCenter size={16} /> },
            { value: "right", label: "Rechtsbündig", icon: <AlignRight size={16} /> },
            { value: "justify", label: "Blocksatz", icon: <AlignJustify size={16} /> },
          ]}
        />
        <Segmented
          label={t("Aufzählung")}
          value={text.list}
          onChange={list => onParagraph({ list: list === "none" ? null : list })}
          options={[
            { value: "none", label: "Aus, keine Aufzählung", icon: <span>{t("Aus")}</span> },
            { value: "bullet", label: "Punkte", icon: <List size={16} /> },
            { value: "dash", label: "Striche", icon: <Minus size={16} /> },
            { value: "number", label: "Nummern", icon: <ListOrdered size={16} /> },
          ]}
        />
        <div className={styles.numberRow}>
          <NumberField
            label={t("Zeilenabstand")}
            value={text.base.lineHeight}
            min={0.7}
            max={3}
            step={0.05}
            onChange={value => onTextBox({ lineHeight: value })}
          />
          <NumberField
            label={t("Absatzabstand")}
            unit="pt"
            value={text.base.spaceAfter}
            min={0}
            max={144}
            step={1}
            onChange={value => onTextBox({ spaceAfter: value })}
          />
        </div>
        <NumberField
          label={t("Laufweite (1/1000 Geviert)")}
          value={tracking.value}
          mixed={tracking.mixed}
          min={-100}
          max={800}
          step={5}
          onChange={value => onTextStyle({ tracking: value })}
        />
      </section>
    </>
  );
}

function ImageSection({
  element,
  onUpdate,
  onPickImage,
  onCrop,
  cropId,
}: InspectorProps & { element: Extract<FlyerElement, { type: "image" }> }) {
  const { t, number: fmt } = useFlyerText();
  const source = visibleSource(element.natural, element.crop, element);
  const dpi = effectiveDpi(source.sw, element.w);
  return (
    <section className={styles.group}>
      <h3>{t("Bild")}</h3>
      <div className={styles.buttonRow}>
        <button
          type="button"
          className={styles.small}
          aria-pressed={cropId === element.id}
          onClick={() => onCrop(cropId === element.id ? null : element.id)}
        >
          <Crop size={15} aria-hidden="true" />
          {cropId === element.id ? t("Ausschnitt fertig") : t("Ausschnitt anpassen")}
        </button>
        <button type="button" className={styles.small} onClick={() => onPickImage("replace")}>
          <ImagePlus size={15} aria-hidden="true" />
          {t("Ersetzen")}
        </button>
      </div>
      <SliderField
        label={t("Vergrößerung")}
        value={element.crop.zoom}
        min={1}
        max={6}
        step={0.05}
        format={value => `${fmt(value * 100, 0)} %`}
        onChange={zoom => onUpdate({ [element.id]: { crop: { ...element.crop, zoom } } }, `zoom-${element.id}`)}
      />
      <NumberField
        label={t("Ecken abrunden")}
        unit="mm"
        value={element.radius}
        min={0}
        max={Math.min(element.w, element.h) / 2}
        step={0.5}
        onChange={radius => onUpdate({ [element.id]: { radius } })}
      />
      <p className={styles.hint} role="status">
        {t(
          dpi < 150
            ? "Gedruckt etwa {dpi} dpi – das Bild kann unscharf wirken. Verkleinern Sie es oder wählen Sie eine größere Datei."
            : dpi < 250
              ? "Gedruckt etwa {dpi} dpi – für den Bürodrucker ausreichend."
              : "Gedruckt etwa {dpi} dpi – gute Druckqualität.",
          { dpi: fmt(dpi, 0) },
        )}
      </p>
    </section>
  );
}

/** Changes shapes; lines and curves fit their frame again when the stroke or an arrowhead changes their size. */
export function shapeUpdates(shapes: ShapeElement[], patch: Partial<ShapeElement>): ElementUpdates {
  return Object.fromEntries(
    shapes.map(shape => [
      shape.id,
      isLineShape(shape.shape) &&
      ("strokeWidth" in patch || "arrowStart" in patch || "arrowEnd" in patch || "shape" in patch || "bend" in patch)
        ? refitLine({ ...shape, ...patch })
        : patch,
    ]),
  );
}
/** Turns a straight line into a curve (bent by a fifth of its length) or a curve back into a straight line. */
export function curveUpdates(shapes: ShapeElement[], curved: boolean): ElementUpdates {
  return Object.fromEntries(
    shapes
      .filter(shape => isLineShape(shape.shape))
      .map(shape => {
        const g = linePageGeometry(shape);
        if (!curved)
          return [
            shape.id,
            refitLine({ ...shape, shape: "line", bend: undefined, ...lineFrame({ p1: g.p1, p2: g.p2 }, shape) }),
          ];
        const dx = g.p2.x - g.p1.x;
        const dy = g.p2.y - g.p1.y;
        const bend = { x: (g.p1.x + g.p2.x) / 2 + dy * 0.2, y: (g.p1.y + g.p2.y) / 2 - dx * 0.2 };
        return [
          shape.id,
          {
            ...shape,
            shape: "curve" as const,
            ...lineFrame({ ...g, bend: shape.shape === "curve" && g.bend ? g.bend : bend }, shape),
          },
        ];
      }),
  );
}

const DASH_OPTIONS = [
  { value: "solid" as const, label: "Durchgezogen" },
  { value: "dashed" as const, label: "Gestrichelt" },
  { value: "dotted" as const, label: "Gepunktet" },
];

/** Small picture of an arrowhead at the start (left) or end (right) of a line, drawn with the real geometry. */
export function ArrowHeadIcon({ head, side }: { head: ArrowHead; side: "start" | "end" }) {
  const width = 1.6;
  const y = 9;
  const tip = side === "start" ? { x: 4, y } : { x: 28, y };
  const part = arrowHead(head, tip, { x: side === "start" ? -1 : 1, y: 0 }, 1.25);
  const inset = head === "filled" ? 3 : head === "circle" ? 1 : head === "open" ? 1.5 : 0;
  return (
    <svg
      width="32"
      height="18"
      viewBox="0 0 32 18"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="butt"
    >
      <path d={side === "start" ? `M${4 + inset} ${y}H28` : `M4 ${y}H${28 - inset}`} />
      {part && (
        <path
          d={part.d}
          fill={part.mode === "fill" ? "currentColor" : "none"}
          stroke={part.mode === "fill" ? "none" : "currentColor"}
          strokeLinejoin="miter"
        />
      )}
    </svg>
  );
}

/** Arrowheads at both ends, the line's ends and turning a line around. Also the "Pfeilspitzen" panel on touch screens. */
export function LineEndFields({
  shapes,
  onUpdate,
  touch,
}: {
  shapes: ShapeElement[];
  onUpdate: InspectorProps["onUpdate"];
  touch?: boolean;
}) {
  const { t } = useFlyerText();
  const first = shapes[0];
  const update = (patch: Partial<ShapeElement>) => onUpdate(shapeUpdates(shapes, patch));
  const heads = (side: "start" | "end") =>
    ARROW_HEADS.map(head => ({
      value: head,
      label: `${side === "start" ? t("Anfang") : t("Ende")}: ${t(ARROW_HEAD_LABELS[head])}`,
      icon: <ArrowHeadIcon head={head} side={side} />,
    }));
  const curved = shapes.every(shape => shape.shape === "curve");
  return (
    <>
      <Segmented
        label={t("Pfeilspitze am Anfang")}
        value={same(shapes.map(shape => shape.arrowStart ?? "none")).mixed ? undefined : (first.arrowStart ?? "none")}
        options={heads("start")}
        onChange={arrowStart => update({ arrowStart })}
      />
      <Segmented
        label={t("Pfeilspitze am Ende")}
        value={same(shapes.map(shape => shape.arrowEnd ?? "none")).mixed ? undefined : (first.arrowEnd ?? "none")}
        options={heads("end")}
        onChange={arrowEnd => update({ arrowEnd })}
      />
      <div className={styles.row}>
        <Segmented
          label={t("Linienenden")}
          value={first.dash === "dotted" ? "round" : (first.cap ?? "butt")}
          options={[
            { value: "butt", label: "Eckig", disabled: first.dash === "dotted" },
            { value: "round", label: "Rund" },
          ]}
          onChange={cap => update({ cap })}
        />
        <Segmented
          label={t("Verlauf")}
          value={curved ? "curve" : shapes.every(shape => shape.shape === "line") ? "line" : undefined}
          options={[
            { value: "line", label: "Gerade" },
            { value: "curve", label: "Gebogen" },
          ]}
          onChange={value => onUpdate(curveUpdates(shapes, value === "curve"))}
        />
      </div>
      <div className={styles.buttonRow}>
        <button
          type="button"
          className={styles.small}
          onClick={() =>
            onUpdate(
              Object.fromEntries(
                shapes.map(shape => [shape.id, { arrowStart: shape.arrowEnd, arrowEnd: shape.arrowStart }]),
              ),
            )
          }
        >
          <ArrowLeftRight size={15} aria-hidden="true" />
          {t("Richtung umkehren")}
        </button>
      </div>
      {touch ? null : (
        <p className={styles.hint}>
          {curved
            ? t(
                "Ziehen Sie die Enden auf der Seite, den mittleren Griff zum Biegen. Mit ⇧ dreht die Linie in 15°-Schritten.",
              )
            : t("Ziehen Sie die Enden auf der Seite. Mit ⇧ dreht die Linie in 15°-Schritten.")}
        </p>
      )}
    </>
  );
}

/** Colour, width and dashes of a line or of a shape's outline. */
export function StrokeFields({
  shapes,
  onUpdate,
  extraSwatches,
  widthField,
}: {
  shapes: ShapeElement[];
  onUpdate: InspectorProps["onUpdate"];
  extraSwatches: SwatchColor[];
  widthField?: (set: (strokeWidth: number) => void) => ReactNode;
}) {
  const first = shapes[0];
  const strokes = shapes.every(shape => isStrokeShape(shape.shape));
  const update = (patch: Partial<ShapeElement>) =>
    onUpdate(shapeUpdates(shapes, patch), `stroke-${shapes.map(shape => shape.id).join()}`);
  return (
    <>
      <ColorField
        label={strokes ? "Farbe" : "Kontur"}
        value={first.stroke}
        allowNone={!strokes}
        extra={extraSwatches}
        onChange={stroke => update({ stroke })}
      />
      <div className={styles.numberRow}>
        {widthField ? (
          widthField(strokeWidth => update({ strokeWidth }))
        ) : (
          <NumberField
            label={strokes ? "Stärke" : "Konturstärke"}
            unit="pt"
            value={first.strokeWidth}
            min={strokes ? 0.25 : 0}
            max={60}
            step={0.25}
            onChange={strokeWidth => update({ strokeWidth })}
          />
        )}
        <SelectField label="Linienart" value={first.dash} options={DASH_OPTIONS} onChange={dash => update({ dash })} />
      </div>
    </>
  );
}

function ShapeSection({ shapes, onUpdate, extraSwatches, touch }: InspectorProps & { shapes: ShapeElement[] }) {
  const { t } = useFlyerText();
  const first = shapes[0];
  const lines = shapes.every(shape => isLineShape(shape.shape));
  const strokes = shapes.every(shape => isStrokeShape(shape.shape));
  const rounded = shapes.every(shape => SHAPE_INFO[shape.shape]?.radius);
  const title = lines
    ? shapes.every(shape => shape.shape === "curve")
      ? "Kurve"
      : "Linie"
    : strokes
      ? "Linie"
      : "Form";
  return (
    <section className={styles.group}>
      <h3>{t(title)}</h3>
      {!strokes && (
        <ColorField
          label={t("Füllung")}
          value={first.fill}
          allowNone
          extra={extraSwatches}
          onChange={fill => onUpdate(Object.fromEntries(shapes.map(shape => [shape.id, { fill }])))}
        />
      )}
      <StrokeFields shapes={shapes} onUpdate={onUpdate} extraSwatches={extraSwatches} />
      {!strokes && rounded && (
        <NumberField
          label={t("Ecken abrunden")}
          unit="mm"
          value={first.radius}
          min={0}
          max={200}
          step={0.5}
          onChange={radius => onUpdate(Object.fromEntries(shapes.map(shape => [shape.id, { radius }])))}
        />
      )}
      {strokes && !lines && (
        <Segmented
          label={t("Linienenden")}
          value={first.dash === "dotted" ? "round" : (first.cap ?? "butt")}
          options={[
            { value: "butt", label: "Eckig", disabled: first.dash === "dotted" },
            { value: "round", label: "Rund" },
          ]}
          onChange={cap => onUpdate(shapeUpdates(shapes, { cap }))}
        />
      )}
      {lines && <LineEndFields shapes={shapes} onUpdate={onUpdate} touch={touch} />}
    </section>
  );
}

function QrSection({
  element,
  onUpdate,
  extraSwatches,
}: InspectorProps & { element: Extract<FlyerElement, { type: "qr" }> }) {
  const { t } = useFlyerText();
  return (
    <section className={styles.group}>
      <h3>{t("QR-Code")}</h3>
      <QrFields element={element} onUpdate={onUpdate} />
      <ColorField
        label={t("Farbe")}
        value={element.color}
        extra={extraSwatches}
        onChange={color => color && onUpdate({ [element.id]: { color } })}
      />
      <ColorField
        label={t("Hintergrund")}
        value={element.background}
        allowNone
        extra={extraSwatches}
        onChange={background => onUpdate({ [element.id]: { background } })}
      />
      <p className={styles.hint}>
        {t(
          "Der Code wird hier im Browser erzeugt. Testen Sie ihn vor dem Druck mit dem Smartphone. Dunkle Punkte auf hellem Grund lassen sich am sichersten lesen.",
        )}
      </p>
    </section>
  );
}

/** What the QR code contains. */
export function QrFields({
  element,
  onUpdate,
}: {
  element: Extract<FlyerElement, { type: "qr" }>;
  onUpdate: InspectorProps["onUpdate"];
}) {
  const { t } = useFlyerText();
  const { office } = useFlyerBrand();
  const set = (qr: QrContent) => onUpdate({ [element.id]: { qr } }, `qr-${element.id}`);
  const kinds: { value: QrContent["kind"]; label: string }[] = [
    { value: "url", label: "Webadresse" },
    { value: "tel", label: "Telefon" },
    { value: "email", label: "E-Mail" },
    { value: "vcard", label: "Kontaktkarte (vCard)" },
  ];
  const text = (label: string, value: string, change: (value: string) => void, type = "text") => (
    <label className={styles.field} key={label}>
      <span>{t(label)}</span>
      <input className={styles.input} type={type} value={value} onChange={event => change(event.target.value)} />
    </label>
  );
  const qr = element.qr;
  return (
    <>
      <SelectField
        label={t("Inhalt")}
        value={qr.kind}
        options={kinds}
        onChange={kind =>
          set(
            kind === "url"
              ? { kind, url: office.url }
              : kind === "tel"
                ? { kind, number: office.phone }
                : kind === "email"
                  ? { kind, address: office.email }
                  : {
                      kind,
                      name: office.name,
                      org: office.legalName,
                      phone: office.phone,
                      email: office.email,
                      url: office.url,
                      street: office.street,
                      postalCode: office.postalCode,
                      city: office.city,
                    },
          )
        }
      />
      {qr.kind === "url" && text("Adresse", qr.url, url => set({ ...qr, url }), "url")}
      {qr.kind === "tel" && text("Telefonnummer", qr.number, number => set({ ...qr, number }), "tel")}
      {qr.kind === "email" && (
        <>
          {text("E-Mail-Adresse", qr.address, address => set({ ...qr, address }), "email")}
          {text("Betreff (optional)", qr.subject ?? "", subject => set({ ...qr, subject }))}
        </>
      )}
      {qr.kind === "vcard" && (
        <>
          {text("Name", qr.name, name => set({ ...qr, name }))}
          {text("Firma", qr.org ?? "", org => set({ ...qr, org }))}
          {text("Funktion", qr.title ?? "", title => set({ ...qr, title }))}
          {text("Telefon", qr.phone ?? "", phone => set({ ...qr, phone }), "tel")}
          {text("E-Mail", qr.email ?? "", email => set({ ...qr, email }), "email")}
          {text("Website", qr.url ?? "", url => set({ ...qr, url }), "url")}
          {text("Straße", qr.street ?? "", street => set({ ...qr, street }))}
          <div className={styles.numberRow}>
            {text("PLZ", qr.postalCode ?? "", postalCode => set({ ...qr, postalCode }))}
            {text("Ort", qr.city ?? "", city => set({ ...qr, city }))}
          </div>
        </>
      )}
    </>
  );
}

/** Searchable grid of symbols. */
export function IconChooser({ value, onPick }: { value?: string; onPick: (name: string) => void }) {
  const { t, language } = useFlyerText();
  const [query, setQuery] = useState("");
  const icons = useMemo(() => searchIcons(query), [query]);
  const label = (icon: (typeof icons)[number]) => (language === "en" ? icon.labelEn : icon.label);
  return (
    <>
      <label className={styles.field}>
        <span>{t("Symbol suchen")}</span>
        <input
          className={styles.input}
          type="search"
          value={query}
          placeholder={t("z. B. Telefon, Auto, Uhr")}
          onChange={event => setQuery(event.target.value)}
        />
      </label>
      <div className={styles.iconGrid} role="group" aria-label={t("Symbole")}>
        {icons.map(icon => (
          <button
            key={icon.name}
            type="button"
            aria-pressed={icon.name === value}
            aria-label={label(icon)}
            title={label(icon)}
            onClick={() => onPick(icon.name)}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {icon.paths.map((d, index) => (
                <path key={index} d={d} />
              ))}
            </svg>
          </button>
        ))}
      </div>
    </>
  );
}

function IconSection({
  element,
  onUpdate,
  extraSwatches,
}: InspectorProps & { element: Extract<FlyerElement, { type: "icon" }> }) {
  const { t } = useFlyerText();
  return (
    <section className={styles.group}>
      <h3>{t("Symbol")}</h3>
      <IconChooser value={element.icon} onPick={icon => onUpdate({ [element.id]: { icon } })} />
      <ColorField
        label={t("Farbe")}
        value={element.color}
        extra={extraSwatches}
        onChange={color => color && onUpdate({ [element.id]: { color } })}
      />
      <NumberField
        label={t("Strichstärke")}
        value={element.strokeWidth}
        min={0.5}
        max={4}
        step={0.25}
        onChange={strokeWidth => onUpdate({ [element.id]: { strokeWidth } })}
      />
    </section>
  );
}

function GraphicSection({
  element,
  onUpdate,
  extraSwatches,
  onToBack,
  onFillPage,
  lockBackground,
  onLockBackground,
  touch,
}: InspectorProps & { element: GraphicElement }) {
  const { t } = useFlyerText();
  const catalog = useGraphicCatalog();
  const def = catalog?.get(element.graphic);
  if (!def)
    return (
      <section className={styles.group}>
        <h3>{t("Grafik")}</h3>
        <p className={styles.hint} role="status">
          {catalog
            ? t("Diese Grafik ist nicht mehr verfügbar und erscheint nicht im PDF. Sie können sie löschen.")
            : t("Grafik wird geladen …")}
        </p>
      </section>
    );
  return (
    <>
      <section className={styles.group} aria-label={t("Farben der Grafik")}>
        <h3>{t("Farben")}</h3>
        <GraphicColorFields
          element={element}
          def={def}
          onUpdate={onUpdate}
          extraSwatches={extraSwatches}
          touch={touch}
        />
      </section>
      <section className={styles.group} aria-label={t("Darstellung der Grafik")}>
        <h3>{t("Darstellung")}</h3>
        <GraphicStyleFields element={element} def={def} onUpdate={onUpdate} touch={touch} />
      </section>
      <section className={styles.group} aria-label={t("Hintergrund")}>
        <h3>{t("Als Hintergrund")}</h3>
        <GraphicQuickActions
          def={def}
          locked={element.locked}
          onToBack={onToBack}
          onFillPage={onFillPage}
          lock={lockBackground}
          onLock={onLockBackground}
          touch={touch}
        />
      </section>
    </>
  );
}

/** Position, length and angle of a line (0° points right, positive angles turn it up, as on a protractor). */
function LineFields({ element, onUpdate }: { element: ShapeElement; onUpdate: InspectorProps["onUpdate"] }) {
  const { t } = useFlyerText();
  const g = linePageGeometry(element);
  const { length, angle } = lineMeasure(g);
  const setEnd = (nextLength: number, nextAngle: number) => {
    const radians = (nextAngle * Math.PI) / 180;
    const end = { x: g.p1.x + Math.cos(radians) * nextLength, y: g.p1.y - Math.sin(radians) * nextLength };
    onUpdate({ [element.id]: lineFrame(moveLinePoint(g, "end", end), element) });
  };
  return (
    <div className={styles.numberRow}>
      <NumberField
        label={t("X")}
        unit="mm"
        value={element.x}
        step={0.5}
        onChange={x => onUpdate({ [element.id]: { x } })}
        disabled={element.locked}
      />
      <NumberField
        label={t("Y")}
        unit="mm"
        value={element.y}
        step={0.5}
        onChange={y => onUpdate({ [element.id]: { y } })}
        disabled={element.locked}
      />
      <NumberField
        label={t("Länge")}
        unit="mm"
        value={Math.round(length * 100) / 100}
        min={1}
        max={1000}
        step={1}
        onChange={value => setEnd(value, angle)}
        disabled={element.locked}
      />
      <NumberField
        label={t("Winkel")}
        unit="°"
        value={angle}
        min={-180}
        max={180}
        step={1}
        onChange={value => setEnd(length, value)}
        disabled={element.locked}
      />
      <NumberField
        label={t("Deckkraft")}
        unit="%"
        value={Math.round(element.opacity * 100)}
        min={5}
        max={100}
        step={5}
        onChange={value => onUpdate({ [element.id]: { opacity: value / 100 } })}
      />
    </div>
  );
}

function ArrangeSection({
  selected,
  onUpdate,
  onArrange,
  onAlign,
  onCenter,
  onDistribute,
  alignTo,
  onAlignTo,
  mod,
}: InspectorProps) {
  const { t } = useFlyerText();
  const single = selected.length === 1 ? selected[0] : null;
  const locked = selected.every(element => element.locked);
  const hidden = selected.every(element => element.hidden);
  return (
    <section className={styles.group}>
      <h3>{t("Anordnen")}</h3>
      {single && single.type === "shape" && isLineShape(single.shape) ? (
        <LineFields element={single} onUpdate={onUpdate} />
      ) : (
        single && (
          <>
            <div className={styles.numberRow}>
              <NumberField
                label={t("X")}
                unit="mm"
                value={single.x}
                step={0.5}
                onChange={x => onUpdate({ [single.id]: { x } })}
                disabled={single.locked}
              />
              <NumberField
                label={t("Y")}
                unit="mm"
                value={single.y}
                step={0.5}
                onChange={y => onUpdate({ [single.id]: { y } })}
                disabled={single.locked}
              />
              <NumberField
                label={t("Breite")}
                unit="mm"
                value={single.w}
                min={2}
                step={0.5}
                onChange={w =>
                  onUpdate({
                    [single.id]: proportional(single)
                      ? { w, h: Math.round(((w * single.h) / single.w) * 100) / 100 }
                      : { w },
                  })
                }
                disabled={single.locked}
              />
              <NumberField
                label={t("Höhe")}
                unit="mm"
                value={single.h}
                min={2}
                step={0.5}
                onChange={h =>
                  onUpdate({
                    [single.id]: proportional(single)
                      ? { h, w: Math.round(((h * single.w) / single.h) * 100) / 100 }
                      : { h },
                  })
                }
                disabled={single.locked || single.type === "text"}
              />
              <NumberField
                label={t("Drehung")}
                unit="°"
                value={single.rotation}
                min={-180}
                max={180}
                step={1}
                onChange={rotation => onUpdate({ [single.id]: { rotation } })}
                disabled={single.locked}
              />
              <NumberField
                label={t("Deckkraft")}
                unit="%"
                value={Math.round(single.opacity * 100)}
                min={5}
                max={100}
                step={5}
                onChange={value => onUpdate({ [single.id]: { opacity: value / 100 } })}
              />
            </div>
          </>
        )
      )}
      <PositionControls
        selected={selected}
        alignTo={alignTo}
        onAlignTo={onAlignTo}
        onAlign={onAlign}
        onCenter={onCenter}
        onDistribute={onDistribute}
        onLayer={onArrange}
        mod={mod}
      />
      <div className={styles.buttonRow}>
        <button type="button" className={styles.small} aria-pressed={locked} onClick={() => onArrange("lock")}>
          {locked ? <Unlock size={15} aria-hidden="true" /> : <Lock size={15} aria-hidden="true" />}
          {locked ? t("Entsperren") : t("Sperren")}
        </button>
        <button type="button" className={styles.small} aria-pressed={hidden} onClick={() => onArrange("hide")}>
          {hidden ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
          {hidden ? t("Einblenden") : t("Ausblenden")}
        </button>
        <button
          type="button"
          className={styles.small}
          title={t("Duplizieren ({keys})", { keys: `${mod ?? "Strg"} D` })}
          onClick={() => onArrange("duplicate")}
        >
          <Copy size={15} aria-hidden="true" />
          {t("Duplizieren")}
        </button>
        <button
          type="button"
          className={styles.small}
          data-danger
          title={t("Löschen (Entf)")}
          onClick={() => onArrange("delete")}
        >
          <Trash2 size={15} aria-hidden="true" />
          {t("Löschen")}
        </button>
      </div>
    </section>
  );
}

/**
 * Pulling the grip of a bottom sheet down closes it; a short pull springs back. Used by the inspector and the panels of
 * the context bar on phones. Keyboard users close sheets with their close button or Escape.
 */
export function useSheetDrag(onClose: () => void) {
  const ref = useRef<HTMLElement | null>(null);
  const drag = useRef<{ pointer: number; y: number; dy: number } | null>(null);
  const reset = () => {
    if (ref.current) {
      ref.current.style.transform = "";
      ref.current.style.transition = "";
    }
  };
  const grip = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      drag.current = { pointer: event.pointerId, y: event.clientY, dy: 0 };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* released already */
      }
      if (ref.current) ref.current.style.transition = "none";
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const current = drag.current;
      if (!current || current.pointer !== event.pointerId) return;
      current.dy = Math.max(0, event.clientY - current.y);
      if (ref.current) ref.current.style.transform = `translateY(${current.dy}px)`;
    },
    onPointerUp(event: ReactPointerEvent<HTMLElement>) {
      const current = drag.current;
      if (!current || current.pointer !== event.pointerId) return;
      drag.current = null;
      reset();
      if (current.dy > 72 || (event.type === "pointerup" && current.dy < 4)) onClose();
    },
  };
  return {
    ref: (node: HTMLElement | null) => {
      ref.current = node;
    },
    grip: { ...grip, onPointerCancel: grip.onPointerUp },
  };
}
