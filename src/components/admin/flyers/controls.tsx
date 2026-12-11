"use client";

// Small inspector controls: number fields with units, colour swatches, segmented choices.

import { useEffect, useId, useState, type ReactNode } from "react";
import { NEUTRAL_SWATCHES, type SwatchColor } from "@/lib/flyers/brand";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export function NumberField({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
  mixed = false,
  disabled = false,
}: {
  label: string;
  value: number;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  mixed?: boolean;
  disabled?: boolean;
}) {
  const { t, language } = useFlyerText();
  const format = (input: number) =>
    language === "en" ? String(Math.round(input * 100) / 100) : String(Math.round(input * 100) / 100).replace(".", ",");
  const [draft, setDraft] = useState(mixed ? "" : format(value));
  useEffect(() => {
    setDraft(mixed ? "" : format(value));
  }, [value, mixed]);
  const commit = (text: string) => {
    const parsed = Number(text.replace(",", ".").trim());
    if (!text.trim() || !Number.isFinite(parsed)) {
      setDraft(mixed ? "" : format(value));
      return;
    }
    const next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed));
    setDraft(format(next));
    if (next !== value || mixed) onChange(next);
  };
  return (
    <label className={styles.field}>
      <span>{t(label)}</span>
      <span className={styles.unitInput}>
        <input
          className={styles.input}
          inputMode="decimal"
          value={draft}
          placeholder={mixed ? t("gemischt") : undefined}
          disabled={disabled}
          onChange={event => setDraft(event.target.value)}
          onBlur={event => commit(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit((event.target as HTMLInputElement).value);
            }
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              event.stopPropagation();
              const delta = (event.key === "ArrowUp" ? 1 : -1) * step * (event.shiftKey ? 10 : 1);
              const next = Math.min(
                max ?? Infinity,
                Math.max(
                  min ?? -Infinity,
                  Math.round(((Number(draft.replace(",", ".")) || value) + delta) * 100) / 100,
                ),
              );
              setDraft(format(next));
              onChange(next);
            }
          }}
        />
        {unit && <em aria-hidden="true">{unit}</em>}
      </span>
    </label>
  );
}

export function ColorField({
  label,
  value,
  onChange,
  extra = [],
  allowNone = false,
  mixed = false,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  extra?: SwatchColor[];
  allowNone?: boolean;
  mixed?: boolean;
}) {
  const id = useId();
  const { t } = useFlyerText();
  const swatches = [...extra, ...NEUTRAL_SWATCHES];
  return (
    <div className={styles.field} role="group" aria-labelledby={id}>
      <span id={id}>
        {t(label)}
        {mixed ? ` (${t("gemischt")})` : ""}
      </span>
      <div className={styles.swatches}>
        {allowNone && (
          <button
            type="button"
            className={`${styles.swatch} ${styles.swatchNone}`}
            aria-pressed={value === null}
            aria-label={t("Keine Farbe")}
            title={t("Keine Farbe")}
            onClick={() => onChange(null)}
          />
        )}
        {swatches.map(swatch => (
          <button
            key={swatch.value + swatch.label}
            type="button"
            className={styles.swatch}
            style={{ background: swatch.value }}
            aria-pressed={!mixed && value?.toLowerCase() === swatch.value}
            aria-label={t(swatch.label)}
            title={`${t(swatch.label)} (${swatch.value})`}
            onClick={() => onChange(swatch.value)}
          />
        ))}
        <input
          type="color"
          className={styles.colorInput}
          aria-label={t("{label}: eigene Farbe", { label: t(label) })}
          title={t("Eigene Farbe wählen")}
          value={value ?? "#ffffff"}
          onChange={event => onChange(event.target.value.toLowerCase())}
        />
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: T | undefined;
  options: { value: T; label: string; icon?: ReactNode; disabled?: boolean }[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
}) {
  const id = useId();
  const { t } = useFlyerText();
  return (
    <div className={styles.field}>
      <span id={id} className={hideLabel ? styles.srOnly : undefined}>
        {t(label)}
      </span>
      <div className={styles.segmented} role="group" aria-labelledby={id}>
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            aria-label={option.icon ? t(option.label) : undefined}
            title={t(option.label)}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
          >
            {option.icon ?? t(option.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  mixed = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  mixed?: boolean;
}) {
  const { t } = useFlyerText();
  return (
    <label className={styles.field}>
      <span>{t(label)}</span>
      <select className={styles.input} value={mixed ? "" : value} onChange={event => onChange(event.target.value as T)}>
        {mixed && (
          <option value="" disabled>
            {t("gemischt")}
          </option>
        )}
        {options.map(option => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const { t } = useFlyerText();
  return (
    <label className={styles.field}>
      <span>
        {t(label)}: {format(value)}
      </span>
      <input
        type="range"
        className={styles.slider}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      />
    </label>
  );
}
