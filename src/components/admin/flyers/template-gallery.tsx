"use client";

// Template choice of the "Neuer Flyer" dialog: format filter and cards that show a template as it is printed, the
// front with the back or, for folded flyers, the cover with the opened inside.

import { useMemo } from "react";
import { formatInfo, panelsFor, sheetsFor, sizeLabel, type FlyerType } from "@/lib/flyers/formats";
import type { FlyerDocument } from "@/lib/flyers/schema";
import type { FlyerTemplate } from "@/lib/flyers/templates";
import { PanelView } from "./element-view";
import { useFlyerText, type FlyerText } from "./i18n";
import styles from "./gallery.module.css";

/** Filter chips in the order of the paper sizes, then the folded formats. */
export const TEMPLATE_FILTERS: { id: string; label: string; types: FlyerType[] }[] = [
  { id: "alle", label: "Alle", types: [] },
  { id: "a4", label: "A4", types: ["a4-1", "a4-2"] },
  { id: "a5", label: "A5", types: ["a5-1", "a5-2"] },
  { id: "a6", label: "A6", types: ["a6-2"] },
  { id: "dl", label: "DIN lang", types: ["dl-2"] },
  { id: "wickelfalz", label: "Wickelfalz", types: ["wickelfalz"] },
  { id: "zickzack", label: "Zickzackfalz", types: ["zickzack"] },
  { id: "klappkarte", label: "Klappkarte", types: ["klappkarte"] },
];
export const matchesFilter = (filter: string, type: FlyerType) => {
  const entry = TEMPLATE_FILTERS.find(candidate => candidate.id === filter);
  return !entry || !entry.types.length || entry.types.includes(type);
};

/** "Wickelfalz · A4 quer, gefalzt DIN lang", "A5 beidseitig · Querformat". */
export function templateFormat(template: Pick<FlyerTemplate, "type" | "orientation">, t: FlyerText): string {
  const info = formatInfo[template.type];
  return info.folded
    ? `${t(info.label)} · ${t(sizeLabel(template.type))}`
    : `${t(info.label)} · ${template.orientation === "landscape" ? t("Querformat") : t("Hochformat")}`;
}

const PX_PER_MM = 8;

/** The printed parts of a template, side by side: cover and opened inside, or front and back. */
export function TemplatePreview({ doc, width, height }: { doc: FlyerDocument; width: number; height: number }) {
  const { t } = useFlyerText();
  const specs = panelsFor(doc.type, doc.orientation);
  const panel = (id: string) => doc.panels.find(entry => entry.id === id)!;
  const parts: {
    key: string;
    label: string;
    width: number;
    height: number;
    placements: { id: string; x: number }[];
    folds: number[];
  }[] = [];
  if (formatInfo[doc.type].folded) {
    const inside = sheetsFor(doc.type)[1];
    parts.push({
      key: "cover",
      label: t("Titel"),
      width: specs[0].width,
      height: specs[0].height,
      placements: [{ id: specs[0].id, x: 0 }],
      folds: [],
    });
    parts.push({
      key: "inside",
      label: t("Innen, aufgeklappt"),
      width: inside.width,
      height: inside.height,
      placements: inside.placements.map(placement => ({ id: placement.panel, x: placement.x })),
      folds: inside.folds,
    });
  } else
    for (const spec of specs)
      parts.push({
        key: spec.id,
        label: t(spec.label),
        width: spec.width,
        height: spec.height,
        placements: [{ id: spec.id, x: 0 }],
        folds: [],
      });
  const gap = 10;
  const scale = Math.min(
    height / Math.max(...parts.map(part => part.height)),
    (width - gap * (parts.length - 1)) / parts.reduce((sum, part) => sum + part.width, 0),
  );
  return (
    <span className={styles.preview} aria-hidden="true">
      {parts.map(part => (
        <span
          key={part.key}
          className={styles.sheet}
          style={{ width: part.width * scale, height: part.height * scale }}
          title={part.label}
        >
          {part.placements.map(placement => {
            const spec = specs.find(entry => entry.id === placement.id)!;
            return (
              <span key={placement.id} className={styles.panel} style={{ left: placement.x * scale }}>
                <PanelView
                  panel={panel(placement.id)}
                  width={spec.width}
                  height={spec.height}
                  scale={scale / PX_PER_MM}
                />
              </span>
            );
          })}
          {part.folds.map(fold => (
            <span key={fold} className={styles.fold} style={{ left: fold * scale }} />
          ))}
        </span>
      ))}
    </span>
  );
}

export function TemplateGallery({
  templates,
  previews,
  selected,
  filter,
  onFilter,
  onSelect,
}: {
  templates: FlyerTemplate[];
  previews: Record<string, FlyerDocument>;
  selected: string;
  filter: string;
  onFilter: (filter: string) => void;
  onSelect: (template: FlyerTemplate) => void;
}) {
  const { t, language } = useFlyerText();
  const counts = useMemo(
    () =>
      Object.fromEntries(
        TEMPLATE_FILTERS.map(entry => [
          entry.id,
          templates.filter(template => matchesFilter(entry.id, template.type)).length,
        ]),
      ),
    [templates],
  );
  const visible = templates.filter(template => matchesFilter(filter, template.type));
  return (
    <div className={styles.gallery}>
      <div className={styles.filters} role="radiogroup" aria-label={t("Format der Vorlage")}>
        {TEMPLATE_FILTERS.filter(entry => counts[entry.id] > 0).map(entry => (
          <button
            key={entry.id}
            type="button"
            role="radio"
            aria-checked={filter === entry.id}
            className={styles.chip}
            onClick={() => onFilter(entry.id)}
          >
            {t(entry.label)}
            <span className={styles.count} aria-label={t("{count} Vorlagen", { count: counts[entry.id] })}>
              {counts[entry.id]}
            </span>
          </button>
        ))}
      </div>
      <div className={styles.grid} role="radiogroup" aria-label={t("Vorlage")}>
        {visible.map(template => (
          <button
            key={template.id}
            type="button"
            role="radio"
            aria-checked={selected === template.id}
            className={styles.card}
            onClick={() => onSelect(template)}
            data-template={template.id}
          >
            <span className={styles.stage}>
              <TemplatePreview doc={previews[template.id]} width={252} height={150} />
            </span>
            <span className={styles.text}>
              <strong>{language === "en" ? template.nameEn : template.name}</strong>
              <span className={styles.format}>{templateFormat(template, t)}</span>
              <span className={styles.description}>
                {language === "en" ? template.descriptionEn : template.description}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
