"use client";

import { useEffect, useRef } from "react";
import { numericDraft } from "@/lib/social/numeric-input";
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Italic,
  LockKeyhole,
  Trash2,
  Underline,
  UnlockKeyhole,
} from "lucide-react";
import { Button, Field, IconButton, Input, Select, Textarea, Toggle } from "@/components/admin/admin-ui";
import { ANIMATION_NAMES, paletteOf, TRANSITION_NAMES } from "@/lib/social/editing";
import { FONTS } from "@/lib/social/fonts";
import { ANIMATIONS, TRANSITIONS, type SocialElement, type SocialProject, type SocialSlide } from "@/lib/social/model";
import { useAdminLanguage } from "@/components/admin/admin-language";

export function ColorField({
  label,
  value,
  onChange,
  palette,
  transparent = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  palette: string[];
  transparent?: boolean;
}) {
  const { t } = useAdminLanguage();
  return (
    <fieldset className="social-color-field">
      <legend>{label}</legend>
      <div className="social-colors">
        <label className="social-custom-color" title={t("Eigene Farbe")}>
          <input
            type="color"
            aria-label={t("{0}: eigene Farbe", { 0: label })}
            value={/^#[\da-f]{6}$/i.test(value) ? value : "#142b27"}
            onChange={event => onChange(event.target.value)}
          />
          <span>{value === "transparent" ? "Transparent" : value.toUpperCase()}</span>
        </label>
        {palette.map((color, i) => (
          <button
            key={`${color}-${i}`}
            type="button"
            className={`social-swatch ${color === value ? "active" : ""}`}
            style={{ background: color }}
            aria-label={`${label}: ${color}`}
            aria-pressed={color === value}
            onClick={() => onChange(color)}
          />
        ))}
        {transparent && (
          <button
            type="button"
            className={`social-swatch social-swatch--transparent ${value === "transparent" ? "active" : ""}`}
            title="Transparent"
            aria-label={t("{0}: transparent", { 0: label })}
            aria-pressed={value === "transparent"}
            onClick={() => onChange("transparent")}
          />
        )}
      </div>
    </fieldset>
  );
}
function NumberField({
  label,
  value,
  min = -10000,
  max = 10000,
  step = 1,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const editing = useRef(false);
  const display = (number: number) => String(Math.round(number * 100) / 100);
  useEffect(() => {
    if (input.current && !editing.current) input.current.value = display(value);
  }, [value]);
  return (
    <Field label={label}>
      <input
        ref={input}
        className="cms-input"
        type="number"
        defaultValue={display(value)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onFocus={() => {
          editing.current = true;
        }}
        onChange={event => {
          const next = numericDraft(event.currentTarget.value, min, max);
          if (next !== null) onChange(next);
        }}
        onBlur={event => {
          const next = numericDraft(event.currentTarget.value, min, max, true);
          editing.current = false;
          event.currentTarget.value = display(next ?? value);
          if (next !== null) onChange(next);
        }}
      />
    </Field>
  );
}

export function SocialInspector({
  project,
  slide,
  selected,
  disabled,
  onPatch,
  onSlidePatch,
  onAlign,
  onDuplicate,
  onDelete,
  onReorder,
}: {
  project: SocialProject;
  slide: SocialSlide;
  selected: SocialElement[];
  disabled?: boolean;
  onPatch: (patch: Partial<SocialElement>, key?: string) => void;
  onSlidePatch: (patch: Partial<SocialSlide>) => void;
  onAlign: (axis: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onReorder: (direction: "front" | "back") => void;
}) {
  const { t } = useAdminLanguage();
  const element = selected[0],
    palette = paletteOf(project.brand),
    locked = selected.length > 0 && selected.every(item => item.locked);
  return (
    <div className="social-inspector">
      <header className="social-panel-title">
        <h2>
          {element
            ? selected.length > 1
              ? t("{0} Ebenen", { 0: selected.length })
              : t("Eigenschaften")
            : t("Slide gestalten")}
        </h2>
        <span>
          {element?.type === "text"
            ? "Text"
            : element?.type === "video"
              ? "Video"
              : element?.type === "image"
                ? t("Bild")
                : element?.type === "logo"
                  ? "Logo"
                  : element?.type === "shape"
                    ? t("Form")
                    : element?.type === "artwork"
                      ? "Artwork"
                      : t("Hintergrund & Ablauf")}
        </span>
      </header>
      <fieldset className="social-inspector-fields" disabled={disabled}>
        {element ? (
          <>
            <Field label={t("Ebenenname")}>
              <Input
                value={element.name}
                maxLength={100}
                onChange={event => onPatch({ name: event.target.value }, "name")}
              />
            </Field>
            <details className="social-transform-details">
              <summary>{t("Position & Größe")}</summary>
              <div>
                <div className="social-field-grid">
                  <NumberField label="X" value={element.x} onChange={x => onPatch({ x }, "x")} />
                  <NumberField label="Y" value={element.y} onChange={y => onPatch({ y }, "y")} />
                  <NumberField
                    label={t("Breite")}
                    min={1}
                    value={element.width}
                    onChange={width => onPatch({ width }, "width")}
                  />
                  <NumberField
                    label={t("Höhe")}
                    min={1}
                    value={element.height}
                    onChange={height => onPatch({ height }, "height")}
                  />
                  <NumberField
                    label={t("Drehung °")}
                    min={-3600}
                    max={3600}
                    value={element.rotation}
                    onChange={rotation => onPatch({ rotation }, "rotation")}
                  />
                  <NumberField
                    label={t("Deckkraft %")}
                    min={0}
                    max={100}
                    value={element.opacity * 100}
                    onChange={value => onPatch({ opacity: value / 100 }, "opacity")}
                  />
                </div>
                <div className="social-action-row" aria-label={t("Ausrichten")}>
                  <IconButton label={t("Links ausrichten")} onClick={() => onAlign("left")}>
                    <AlignLeft size={17} />
                  </IconButton>
                  <IconButton label={t("Horizontal zentrieren")} onClick={() => onAlign("center-x")}>
                    <AlignCenter size={17} />
                  </IconButton>
                  <IconButton label={t("Rechts ausrichten")} onClick={() => onAlign("right")}>
                    <AlignRight size={17} />
                  </IconButton>
                  <IconButton label={t("Vertikal zentrieren")} onClick={() => onAlign("center-y")}>
                    <AlignHorizontalJustifyCenter size={17} />
                  </IconButton>
                </div>
              </div>
            </details>
            {element.type === "text" && (
              <>
                <Field label="Text">
                  <Textarea
                    value={element.text || ""}
                    maxLength={5000}
                    rows={5}
                    onChange={event => onPatch({ text: event.target.value }, "text")}
                  />
                </Field>
                <Field label={t("Schrift")}>
                  <Select
                    value={element.fontId || project.brand.headlineFont}
                    onChange={event => onPatch({ fontId: event.target.value as SocialElement["fontId"] })}
                  >
                    {FONTS.map(font => (
                      <option key={font.id} value={font.id}>
                        {font.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="social-field-grid">
                  <NumberField
                    label={t("Größe")}
                    min={6}
                    max={600}
                    value={element.fontSize || 70}
                    onChange={fontSize => onPatch({ fontSize }, "fontSize")}
                  />
                  <Field label={t("Schnitt")}>
                    <Select
                      value={element.fontWeight || 400}
                      onChange={event => onPatch({ fontWeight: Number(event.target.value) })}
                    >
                      {[300, 400, 500, 600, 700, 800, 900].map(weight => (
                        <option key={weight} value={weight}>
                          {weight}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <NumberField
                    label={t("Zeilenabstand")}
                    min={0.6}
                    max={3}
                    step={0.05}
                    value={element.lineHeight || 1.1}
                    onChange={lineHeight => onPatch({ lineHeight }, "lineHeight")}
                  />
                  <NumberField
                    label={t("Zeichenabstand")}
                    min={-30}
                    max={100}
                    step={0.5}
                    value={element.letterSpacing || 0}
                    onChange={letterSpacing => onPatch({ letterSpacing }, "letterSpacing")}
                  />
                </div>
                <div className="social-action-row">
                  <IconButton
                    label={t("Text linksbündig")}
                    aria-pressed={element.align === "left" || !element.align}
                    onClick={() => onPatch({ align: "left" })}
                  >
                    <AlignLeft size={17} />
                  </IconButton>
                  <IconButton
                    label={t("Text zentriert")}
                    aria-pressed={element.align === "center"}
                    onClick={() => onPatch({ align: "center" })}
                  >
                    <AlignCenter size={17} />
                  </IconButton>
                  <IconButton
                    label={t("Text rechtsbündig")}
                    aria-pressed={element.align === "right"}
                    onClick={() => onPatch({ align: "right" })}
                  >
                    <AlignRight size={17} />
                  </IconButton>
                  <IconButton
                    label={t("Kursiv")}
                    aria-pressed={Boolean(element.italic)}
                    onClick={() => onPatch({ italic: !element.italic })}
                  >
                    <Italic size={17} />
                  </IconButton>
                  <IconButton
                    label={t("Unterstrichen")}
                    aria-pressed={Boolean(element.underline)}
                    onClick={() => onPatch({ underline: !element.underline })}
                  >
                    <Underline size={17} />
                  </IconButton>
                </div>
              </>
            )}
            {element.type === "image" && (
              <>
                <Field label={t("Bildausschnitt")}>
                  <Select
                    value={element.fit || "cover"}
                    onChange={event => onPatch({ fit: event.target.value as "cover" | "contain" })}
                  >
                    <option value="cover">{t("Fläche füllen")}</option>
                    <option value="contain">{t("Ganzes Bild")}</option>
                  </Select>
                </Field>
                <Field label={t("Ausschnitt horizontal")}>
                  <Input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={element.cropX ?? 0.5}
                    onChange={event => onPatch({ cropX: Number(event.target.value) }, "cropX")}
                  />
                </Field>
                <Field label={t("Ausschnitt vertikal")}>
                  <Input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={element.cropY ?? 0.5}
                    onChange={event => onPatch({ cropY: Number(event.target.value) }, "cropY")}
                  />
                </Field>
              </>
            )}
            {element.type === "logo" && (
              <Field label={t("Logo-Ansicht")}>
                <Select
                  value={element.variant || "wordmark"}
                  onChange={event => onPatch({ variant: event.target.value as "wordmark" | "mark" })}
                >
                  <option value="wordmark">{t("Wortmarke")}</option>
                  <option value="mark">{t("Bildmarke / Initialen")}</option>
                </Select>
              </Field>
            )}
            {element.type !== "image" && (
              <ColorField
                label={element.type === "shape" ? t("Füllung") : t("Farbe")}
                value={
                  element.type === "shape" ? element.fill || project.brand.accent : element.color || project.brand.ink
                }
                palette={palette}
                transparent={element.type === "shape"}
                onChange={value => onPatch(element.type === "shape" ? { fill: value } : { color: value }, "color")}
              />
            )}
            {element.type === "artwork" && (
              <ColorField
                label={t("Akzent")}
                value={element.fill || project.brand.accent}
                palette={palette}
                onChange={fill => onPatch({ fill }, "fill")}
              />
            )}
            {(element.type === "shape" || element.type === "image") && (
              <NumberField
                label={t("Eckenradius")}
                value={element.radius || 0}
                min={0}
                max={1000}
                onChange={radius => onPatch({ radius }, "radius")}
              />
            )}
            {element.type === "shape" && (
              <>
                <ColorField
                  label={t("Kontur")}
                  value={element.stroke || project.brand.ink}
                  palette={palette}
                  transparent
                  onChange={stroke => onPatch({ stroke }, "stroke")}
                />
                <NumberField
                  label={t("Konturstärke")}
                  min={0}
                  max={100}
                  value={element.strokeWidth || 0}
                  onChange={strokeWidth => onPatch({ strokeWidth }, "strokeWidth")}
                />
                <Field label={t("Verlauf")}>
                  <Select
                    value={element.gradient || "none"}
                    onChange={event => onPatch({ gradient: event.target.value as SocialElement["gradient"] })}
                  >
                    <option value="none">{t("Keiner")}</option>
                    <option value="linear">Linear</option>
                    <option value="radial">Radial</option>
                  </Select>
                </Field>
                {element.gradient && element.gradient !== "none" && (
                  <ColorField
                    label={t("Zweite Farbe")}
                    value={element.gradientColor || project.brand.paper}
                    palette={palette}
                    onChange={gradientColor => onPatch({ gradientColor }, "gradientColor")}
                  />
                )}
              </>
            )}
            <Toggle checked={Boolean(element.shadow)} label={t("Schatten")} onChange={shadow => onPatch({ shadow })} />
            {element.type === "video" && selected.length === 1 && (
              <section className="social-inspector-section">
                <h3>Clip</h3>
                <NumberField
                  label={t("Startpunkt im Video (Sek.)")}
                  min={0}
                  max={89.9}
                  step={0.1}
                  value={(element.clipStartMs ?? 0) / 1000}
                  onChange={seconds => onPatch({ clipStartMs: Math.round(seconds * 1000) }, "clipStartMs")}
                />
                <p>{t("Die Slide-Dauer bestimmt, wie lange der Ausschnitt zu sehen ist.")}</p>
              </section>
            )}
            {project.kind === "reel" && (
              <section className="social-inspector-section">
                <h3>{t("Bewegung")}</h3>
                {element.type === "image" && (
                  <p>
                    {t(
                      "Bildschwenks bewegen einen langen oder breiten Screenshot im festen Rahmen. Sie nutzen „Fläche füllen“. Die Standbild-Vorschau zeigt den Start.",
                    )}
                  </p>
                )}
                <Field label="Animation">
                  <Select
                    value={element.animation || "none"}
                    onChange={event => {
                      const animation = event.target.value as SocialElement["animation"];
                      onPatch({ animation, ...(animation?.startsWith("pan-") ? { fit: "cover" as const } : {}) });
                    }}
                  >
                    {ANIMATIONS.filter(
                      value => !value.startsWith("pan-") || selected.every(item => item.type === "image"),
                    ).map(value => (
                      <option key={value} value={value}>
                        {t(ANIMATION_NAMES[value])}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="social-field-grid">
                  <NumberField
                    label="Start (ms)"
                    min={0}
                    max={30000}
                    step={100}
                    value={element.animationDelayMs || 0}
                    onChange={animationDelayMs => onPatch({ animationDelayMs }, "animationDelayMs")}
                  />
                  <NumberField
                    label={t("Dauer (ms)")}
                    min={100}
                    max={10000}
                    step={100}
                    value={element.animationDurationMs || 800}
                    onChange={animationDurationMs => onPatch({ animationDurationMs }, "animationDurationMs")}
                  />
                </div>
              </section>
            )}
            <div className="social-action-row">
              <IconButton label={t("Ganz nach vorne")} onClick={() => onReorder("front")}>
                <ArrowUpToLine size={17} />
              </IconButton>
              <IconButton label={t("Ganz nach hinten")} onClick={() => onReorder("back")}>
                <ArrowDownToLine size={17} />
              </IconButton>
              <IconButton label={t("Ebenen duplizieren")} onClick={onDuplicate}>
                <Copy size={17} />
              </IconButton>
              <IconButton
                label={locked ? t("Ebenen entsperren") : t("Ebenen sperren")}
                onClick={() => onPatch({ locked: !locked })}
              >
                {locked ? <UnlockKeyhole size={17} /> : <LockKeyhole size={17} />}
              </IconButton>
              <IconButton label={t("Ebenen löschen")} disabled={locked} onClick={onDelete}>
                <Trash2 size={17} />
              </IconButton>
            </div>
            <Button variant="quiet" className="social-wide" onClick={() => onPatch({ hidden: !element.hidden })}>
              {element.hidden ? t("Ebenen einblenden") : t("Ebenen ausblenden")}
            </Button>
          </>
        ) : (
          <>
            <Field label={t("Name der Slide")}>
              <Input
                value={slide.name}
                maxLength={100}
                onChange={event => onSlidePatch({ name: event.target.value || "Slide" })}
              />
            </Field>
            <ColorField
              label={t("Hintergrund")}
              value={slide.background}
              palette={palette}
              transparent
              onChange={background => onSlidePatch({ background })}
            />
            <p className="social-help">
              {t(
                "Klicken Sie auf eine Ebene oder wählen Sie sie im Ebenen-Panel aus. Position, Größe und Drehung lassen sich auch hier eingeben.",
              )}
            </p>
          </>
        )}
        <section className="social-inspector-section">
          <h3>{t("Slide & Übergang")}</h3>
          <NumberField
            label={t("Slide-Dauer (Sekunden)")}
            value={slide.durationMs / 1000}
            min={0.5}
            max={30}
            step={0.5}
            onChange={seconds =>
              onSlidePatch({
                durationMs: Math.round(seconds * 1000),
                transitionMs: Math.min(slide.transitionMs, Math.round(seconds * 500)),
              })
            }
          />
          <Field label={t("Übergang zur nächsten Slide")}>
            <Select
              value={slide.transition}
              onChange={event => onSlidePatch({ transition: event.target.value as SocialSlide["transition"] })}
            >
              {TRANSITIONS.map(value => (
                <option key={value} value={value}>
                  {t(TRANSITION_NAMES[value])}
                </option>
              ))}
            </Select>
          </Field>
          {slide.transition !== "none" && (
            <NumberField
              label={t("Übergang (ms)")}
              value={slide.transitionMs}
              min={0}
              max={Math.min(2000, slide.durationMs / 2)}
              step={100}
              onChange={transitionMs => onSlidePatch({ transitionMs: Math.round(transitionMs) })}
            />
          )}
        </section>
      </fieldset>
    </div>
  );
}
