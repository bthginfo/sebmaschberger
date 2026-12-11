"use client";

// Properties of a graphic: its colour slots (a whole colour set made from the website's colours at once, or each slot
// with the brand colours first), opacity, mirroring, stroke width of line graphics, tile size of patterns and the two
// quick actions for backgrounds. Used by the inspector and by the "Farben" and "Stil" panels of the touch bar.

import { useId, useMemo, useRef } from "react";
import { ArrowDownToLine, Expand, FlipHorizontal2, FlipVertical2 } from "lucide-react";
import type { SwatchColor } from "@/lib/flyers/brand";
import {
  FILL_HINTS,
  SLOT_LABELS,
  canFillPage,
  graphicPalettes,
  graphicStroke,
  hasStroke,
  slotColors,
  type GraphicDef,
} from "@/lib/flyers/graphics";
import type { GraphicElement } from "@/lib/flyers/schema";
import { useFlyerBrand } from "./brand-context";
import type { ElementUpdates } from "./canvas";
import { ColorField, NumberField, SliderField } from "./controls";
import { useRevealPressed } from "./graphic-picker";
import { useFlyerText } from "./i18n";
import styles from "./graphics.module.css";

interface FieldsProps {
  element: GraphicElement;
  def: GraphicDef;
  onUpdate: (updates: ElementUpdates, key?: string) => void;
  touch?: boolean;
}

/** A colour set for all slots at once, then each slot with the website's colours first. */
export function GraphicColorFields({
  element,
  def,
  onUpdate,
  extraSwatches,
  touch,
}: FieldsProps & { extraSwatches: SwatchColor[] }) {
  const { t } = useFlyerText();
  const brand = useFlyerBrand();
  const palettes = useMemo(() => graphicPalettes(brand.palette), [brand.palette]);
  const colors = slotColors(def, element.colors);
  const heading = useId();
  const row = useRef<HTMLDivElement>(null);
  useRevealPressed(row);
  const set = (index: number, value: string) =>
    onUpdate(
      { [element.id]: { colors: colors.map((color, slot) => (slot === index ? value : color)) } },
      `graphic-color-${element.id}-${index}`,
    );
  return (
    <div className={styles.fields} data-touch={touch || undefined}>
      <div>
        <p className={styles.rowLabel} id={heading}>
          {t("Farbsatz")}
        </p>
        <div ref={row} className={styles.row} role="group" aria-labelledby={heading}>
          {palettes.map(palette => {
            const next = def.slots.map(role => palette.colors[role]);
            const active = next.join() === colors.join();
            return (
              <button
                key={palette.id}
                type="button"
                className={styles.chip}
                aria-pressed={active}
                onClick={() => onUpdate({ [element.id]: { colors: next } })}
              >
                <span className={styles.dots} aria-hidden="true">
                  {def.slots.map(role => (
                    <span key={role} style={{ background: palette.colors[role] }} />
                  ))}
                </span>
                {t(palette.label)}
              </button>
            );
          })}
        </div>
      </div>
      {def.slots.map((role, index) => (
        <ColorField
          key={role + index}
          label={def.slots.length > 1 ? t(SLOT_LABELS[role]) : t("Farbe")}
          value={colors[index]}
          extra={extraSwatches}
          onChange={value => value && set(index, value)}
        />
      ))}
    </div>
  );
}

/** Opacity, mirroring, stroke width and pattern size. */
export function GraphicStyleFields({ element, def, onUpdate, touch }: FieldsProps) {
  const { t, number } = useFlyerText();
  const key = `graphic-style-${element.id}`;
  return (
    <div className={styles.fields} data-touch={touch || undefined}>
      <SliderField
        label={t("Deckkraft")}
        value={Math.round(element.opacity * 100)}
        min={5}
        max={100}
        step={5}
        format={value => `${number(value, 0)} %`}
        onChange={value => onUpdate({ [element.id]: { opacity: value / 100 } }, `${key}-opacity`)}
      />
      <div className={styles.buttons} role="group" aria-label={t("Spiegeln")}>
        <button
          type="button"
          className={styles.button}
          aria-pressed={Boolean(element.flipX)}
          onClick={() => onUpdate({ [element.id]: { flipX: element.flipX ? undefined : true } })}
        >
          <FlipHorizontal2 size={16} aria-hidden="true" />
          {t("Waagerecht spiegeln")}
        </button>
        <button
          type="button"
          className={styles.button}
          aria-pressed={Boolean(element.flipY)}
          onClick={() => onUpdate({ [element.id]: { flipY: element.flipY ? undefined : true } })}
        >
          <FlipVertical2 size={16} aria-hidden="true" />
          {t("Senkrecht spiegeln")}
        </button>
      </div>
      {hasStroke(def) && (
        <NumberField
          label={t("Strichstärke")}
          unit="pt"
          value={graphicStroke(element, def)}
          min={0.1}
          max={20}
          step={0.25}
          onChange={strokeWidth => onUpdate({ [element.id]: { strokeWidth } })}
        />
      )}
      {def.fit === "pattern" && (
        <SliderField
          label={t("Mustergröße")}
          value={element.scale ?? 1}
          min={0.5}
          max={3}
          step={0.1}
          format={value => `${number(value * 100, 0)} %`}
          onChange={scale => onUpdate({ [element.id]: { scale } }, `${key}-scale`)}
        />
      )}
    </div>
  );
}

/** "In den Hintergrund" (to the back, locked if wished) and "Seite füllen" (page with bleed, or along its edge). */
export function GraphicQuickActions({
  def,
  locked,
  onToBack,
  onFillPage,
  lock,
  onLock,
  touch,
}: {
  def: GraphicDef;
  locked?: boolean;
  onToBack: () => void;
  onFillPage: () => void;
  lock: boolean;
  onLock: (value: boolean) => void;
  touch?: boolean;
}) {
  const { t } = useFlyerText();
  const fill = canFillPage(def);
  const fillHint = FILL_HINTS[def.place ?? "page"];
  return (
    <div className={styles.fields} data-touch={touch || undefined}>
      <div className={styles.buttons}>
        <button type="button" className={styles.button} onClick={onToBack} data-graphic-action="to-back">
          <ArrowDownToLine size={16} aria-hidden="true" />
          {t("In den Hintergrund")}
        </button>
        {fill && (
          <button
            type="button"
            className={styles.button}
            onClick={onFillPage}
            disabled={locked}
            title={locked ? t("Gesperrt: zuerst entsperren") : undefined}
            data-graphic-action="fill-page"
          >
            <Expand size={16} aria-hidden="true" />
            {t("Seite füllen")}
          </button>
        )}
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={lock} onChange={event => onLock(event.target.checked)} />
        {t("Im Hintergrund sperren")}
      </label>
      <p className={styles.hint}>
        {lock
          ? t(
              "„In den Hintergrund“ legt die Grafik hinter alle anderen Elemente und sperrt sie, damit sie beim Bearbeiten nicht verrutscht.",
            )
          : t("„In den Hintergrund“ legt die Grafik hinter alle anderen Elemente.")}
        {fill ? ` ${t(fillHint)}` : ""}
      </p>
    </div>
  );
}
