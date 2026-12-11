"use client";

// Position of the selection: align it to the page or its elements to each other, centre it on the page, distribute
// it and change the layer order. The same controls, with the same names, sit in the "Position" popover of the desktop
// toolbar, in the "Position" panel of the touch bar and in the inspector. Every button is one undo step; locked
// elements stay where they are.

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Focus,
} from "lucide-react";
import type { AlignMode, AlignTarget } from "@/lib/flyers/geometry";
import type { FlyerElement } from "@/lib/flyers/schema";
import { Segmented } from "./controls";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export type LayerAction = "forward" | "front" | "backward" | "back";

/** Names of the alignment buttons; also used for the announcement after a click. */
export const ALIGN_OPTIONS = [
  { mode: "left", label: "Links", hint: "Linke Kanten ausrichten", Icon: AlignStartVertical },
  { mode: "center", label: "Zentriert", hint: "Waagerecht zentrieren", Icon: AlignCenterVertical },
  { mode: "right", label: "Rechts", hint: "Rechte Kanten ausrichten", Icon: AlignEndVertical },
  { mode: "top", label: "Oben", hint: "Obere Kanten ausrichten", Icon: AlignStartHorizontal },
  { mode: "middle", label: "Mittig", hint: "Senkrecht zentrieren", Icon: AlignCenterHorizontal },
  { mode: "bottom", label: "Unten", hint: "Untere Kanten ausrichten", Icon: AlignEndHorizontal },
] as const satisfies readonly { mode: AlignMode; label: string; hint: string; Icon: unknown }[];

export const LAYER_OPTIONS = [
  { action: "forward", label: "Nach vorn", keys: "↑", Icon: ArrowUp },
  { action: "front", label: "Ganz nach vorn", keys: "⇧ ↑", Icon: ArrowUpToLine },
  { action: "backward", label: "Nach hinten", keys: "↓", Icon: ArrowDown },
  { action: "back", label: "Ganz nach hinten", keys: "⇧ ↓", Icon: ArrowDownToLine },
] as const satisfies readonly { action: LayerAction; label: string; keys: string; Icon: unknown }[];

export interface PositionControlsProps {
  selected: FlyerElement[];
  /** With several elements: align them to each other ("selection") or move them together on the page ("page"). */
  alignTo: AlignTarget;
  onAlignTo: (target: AlignTarget) => void;
  onAlign: (mode: AlignMode) => void;
  onCenter: () => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  onLayer: (action: LayerAction) => void;
  /** Modifier key shown in the hints of the layer buttons (⌘ or Strg). */
  mod?: string;
  /** Larger targets for fingers. */
  touch?: boolean;
  /** Headings of the parts as h3 (inspector) or as small labels (popover, panel). */
  headings?: "h3" | "label";
}

export function PositionControls({
  selected,
  alignTo,
  onAlignTo,
  onAlign,
  onCenter,
  onDistribute,
  onLayer,
  mod = "Strg",
  touch = false,
  headings = "label",
}: PositionControlsProps) {
  const { t } = useFlyerText();
  const movable = selected.filter(element => !element.locked);
  const several = selected.length > 1;
  const target: AlignTarget = several ? alignTo : "page";
  const frozen = movable.length === 0;
  const heading = (text: string) =>
    headings === "h3" ? (
      <h3 className={styles.positionHeading}>{t(text)}</h3>
    ) : (
      <span className={styles.positionHeading}>{t(text)}</span>
    );
  const lockedHint = frozen
    ? t("Gesperrt: zum Ausrichten zuerst entsperren.")
    : movable.length < selected.length
      ? t("Gesperrte Elemente bleiben, wo sie sind.")
      : null;
  return (
    <div className={styles.position} data-touch={touch || undefined}>
      {several && (
        <Segmented
          label={t("Ausrichten an")}
          value={alignTo}
          onChange={onAlignTo}
          options={[
            { value: "selection", label: t("Aneinander") },
            { value: "page", label: t("An der Seite") },
          ]}
        />
      )}
      <div
        role="group"
        aria-label={target === "page" ? t("An der Seite ausrichten") : t("Aneinander ausrichten")}
        className={styles.positionPart}
      >
        {heading(target === "page" ? "An der Seite ausrichten" : "Aneinander ausrichten")}
        <div className={styles.positionGrid}>
          {ALIGN_OPTIONS.map(({ mode, label, hint, Icon }) => (
            <button
              key={mode}
              type="button"
              className={styles.positionButton}
              disabled={frozen}
              aria-label={t("{label} ausrichten", { label: t(label) })}
              title={
                target === "page"
                  ? t("{hint}: an der Seite", { hint: t(hint) })
                  : t("{hint}: aneinander", { hint: t(hint) })
              }
              onClick={() => onAlign(mode)}
            >
              <Icon size={touch ? 21 : 17} aria-hidden="true" />
              <span>{t(label)}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.positionWide}
          data-help="flyer-center"
          disabled={frozen}
          title={t("In beide Richtungen auf die Mitte der Seite")}
          onClick={onCenter}
        >
          <Focus size={touch ? 20 : 16} aria-hidden="true" />
          {t("Auf der Seite zentrieren")}
        </button>
        {lockedHint && <p className={styles.hint}>{lockedHint}</p>}
      </div>
      {selected.length >= 3 && (
        <div role="group" aria-label={t("Verteilen")} className={styles.positionPart}>
          {heading("Verteilen")}
          <div className={styles.positionPair}>
            <button
              type="button"
              className={styles.positionWide}
              disabled={frozen}
              title={t("Gleiche Abstände von links nach rechts")}
              onClick={() => onDistribute("horizontal")}
            >
              <AlignHorizontalDistributeCenter size={touch ? 20 : 16} aria-hidden="true" />
              {t("Waagerecht verteilen")}
            </button>
            <button
              type="button"
              className={styles.positionWide}
              disabled={frozen}
              title={t("Gleiche Abstände von oben nach unten")}
              onClick={() => onDistribute("vertical")}
            >
              <AlignVerticalDistributeCenter size={touch ? 20 : 16} aria-hidden="true" />
              {t("Senkrecht verteilen")}
            </button>
          </div>
        </div>
      )}
      <div role="group" aria-label={t("Ebenen")} className={styles.positionPart}>
        {heading("Ebenen")}
        <div className={styles.positionPair}>
          {LAYER_OPTIONS.map(({ action, label, keys, Icon }) => (
            <button
              key={action}
              type="button"
              className={styles.positionWide}
              title={touch ? undefined : `${t(label)} (${mod} ${keys})`}
              onClick={() => onLayer(action)}
            >
              <Icon size={touch ? 20 : 16} aria-hidden="true" />
              {t(label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
