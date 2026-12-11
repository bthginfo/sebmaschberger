"use client";

import { sectionEntrance } from "../site-motion";

import { useAdminLanguage } from "@/components/admin/admin-language";

import type { CSSProperties, ReactNode } from "react";
import { ArrowDownToLine, ArrowUpRight, Check, Info, MapPin } from "lucide-react";
import type { ContentItem, ImageValue, SectionContent, SectionType } from "@/lib/types";
import { ContentLink, EditableImage, EditableText } from "../editable";
import { ContentIcon } from "../content-icon";
import { ExternalMedia } from "../consent";
import { useSectionHeadingLevel } from "../heading-level";
import type { VariantSectionProps } from "./types";

export const editorialInnerTypes = new Set<SectionType>([
  "stats",
  "richtext",
  "cards",
  "list",
  "downloads",
  "quote",
  "logos",
  "video",
  "map",
  "divider",
  "timeline",
  "notice",
  "comparison",
  "columns",
  "opening-hours",
]);

/** The magazine's reading pages have their own typesetting and chapter rhythm. */
export function EditorialInnerSection({ section, site, editable, selected, onSelect, onChange }: VariantSectionProps) {
  const { t: adminText } = useAdminLanguage();
  const { content: c, design: d } = section;
  const level = useSectionHeadingLevel(section.id);
  const update = <K extends keyof SectionContent>(key: K, value: SectionContent[K]) =>
    onChange?.({ ...section, content: { ...c, [key]: value } });
  const updateItem = <K extends keyof ContentItem>(index: number, key: K, value: ContentItem[K]) =>
    update(
      "items",
      (c.items ?? []).map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );
  const text = (
    key: "heading" | "subheading" | "text" | "quote" | "attribution" | "caption",
    as: "h1" | "h2" | "h3" | "p" | "div" | "span" | "blockquote" = "p",
    className = "",
  ) => (
    <EditableText
      as={key === "heading" ? level : as}
      value={c[key]}
      editable={editable}
      className={className}
      onChange={value => update(key, value)}
    />
  );
  const itemText = (
    item: ContentItem,
    index: number,
    key: "title" | "text" | "meta" | "label",
    as: "h3" | "p" | "span" = "p",
    className = "",
  ) => (
    <EditableText
      as={as}
      value={item[key]}
      editable={editable}
      className={className}
      onChange={value => updateItem(index, key, value)}
    />
  );
  const image = (
    value: ImageValue | undefined,
    className = "",
    change = (next: ImageValue) => update("image", next),
  ) => <EditableImage image={value} editable={editable} onChange={change} className={className} />;
  const itemImage = (item: ContentItem, index: number, className = "") =>
    image(item.image, className, next => updateItem(index, "image", next));
  const details = (item: ContentItem, index: number) =>
    item.details?.length ? (
      <ul className="ei-details">
        {item.details.map((detail, detailIndex) => (
          <li key={detailIndex}>
            <Check size={16} aria-hidden="true" />
            <EditableText
              as="span"
              value={detail}
              editable={editable}
              onChange={value =>
                updateItem(
                  index,
                  "details",
                  item.details!.map((entry, i) => (i === detailIndex ? value : entry)),
                )
              }
            />
          </li>
        ))}
      </ul>
    ) : null;
  const link = (item: ContentItem, index: number, download = false) =>
    item.href ? (
      <ContentLink
        href={item.href}
        editField="href"
        editItemId={item.id}
        editable={editable}
        className={download ? "ei-download-link" : "ei-link"}
        download={download}
      >
        {item.label ? itemText(item, index, "label", "span") : download ? "Herunterladen" : "Mehr erfahren"}
        {download ? <ArrowDownToLine size={20} /> : <ArrowUpRight size={19} />}
      </ContentLink>
    ) : null;
  const actions = () => (
    <div className="ei-actions">
      {(c.primaryLabel || editable) && (
        <ContentLink href={c.primaryHref} editField="primaryHref" editable={editable} className="ei-button">
          <EditableText
            as="span"
            value={c.primaryLabel}
            editable={editable}
            onChange={value => update("primaryLabel", value)}
          />
          <ArrowUpRight size={22} />
        </ContentLink>
      )}
      {c.secondaryLabel && (
        <ContentLink href={c.secondaryHref} editField="secondaryHref" editable={editable} className="ei-link">
          <EditableText
            as="span"
            value={c.secondaryLabel}
            editable={editable}
            onChange={value => update("secondaryLabel", value)}
          />
          <ArrowUpRight size={18} />
        </ContentLink>
      )}
    </div>
  );
  const heading = (className = "ei-heading") => text("heading", level, className);
  const intro = () => (
    <header className="ei-chapter">
      <div>
        {heading()}
        {c.subheading && text("subheading", "p", "ei-subheading")}
      </div>
      {text("text", "p", "ei-description")}
    </header>
  );
  const items = c.items ?? [];
  let body: ReactNode;

  switch (section.type) {
    case "richtext":
      body = (
        <div className="ei-manuscript">
          <header className="ei-manuscript-title">
            <div>
              {heading()}
              {c.subheading && text("subheading", "p", "ei-subheading")}
            </div>
            {actions()}
          </header>
          <div className="ei-manuscript-column">
            {c.image && image(c.image, "ei-manuscript-image")}
            {text("text", "div", "ei-prose")}
            {items.map((item, index) => (
              <article key={item.id} data-item-id={item.id} className="ei-prose-article">
                {itemText(item, index, "title", "h3")}
                {itemText(item, index, "text")}
                {details(item, index)}
                {link(item, index)}
              </article>
            ))}
          </div>
        </div>
      );
      break;
    case "cards":
    case "columns":
      body = (
        <>
          {intro()}
          <div className={`ei-articles ei-articles--${section.type}`}>
            {items.map((item, index) => (
              <article
                key={item.id}
                data-item-id={item.id}
                className={item.image ? "ei-article has-image" : "ei-article"}
              >
                {(item.image || editable) && itemImage(item, index, "ei-article-image")}
                <div className="ei-article-copy">
                  <div className="ei-article-meta">
                    {itemText(item, index, "meta", "span")}
                    <ContentIcon
                      name={item.icon}
                      size={24}
                      editable={editable}
                      itemId={item.id}
                      sectionId={section.id}
                    />
                  </div>
                  {itemText(item, index, "title", "h3")}
                  {itemText(item, index, "text")}
                  {details(item, index)}
                  {link(item, index)}
                </div>
              </article>
            ))}
          </div>
          {actions()}
        </>
      );
      break;
    case "list":
      body = (
        <>
          {intro()}
          <ul className="ei-index-list">
            {items.map((item, index) => (
              <li key={item.id} data-item-id={item.id}>
                <div>
                  {itemText(item, index, "title", "h3")}
                  {itemText(item, index, "text")}
                  {details(item, index)}
                  {link(item, index)}
                </div>
                <span className="ei-index-symbol">
                  <ContentIcon
                    name={item.icon || "Check"}
                    size={35}
                    editable={editable}
                    itemId={item.id}
                    sectionId={section.id}
                  />
                </span>
              </li>
            ))}
          </ul>
          {actions()}
        </>
      );
      break;
    case "downloads":
      body = (
        <>
          {intro()}
          <div className="ei-downloads">
            {items.map((item, index) => (
              <article key={item.id} data-item-id={item.id}>
                <div className="ei-file-symbol">
                  <ContentIcon
                    name={item.icon || "FileText"}
                    size={33}
                    editable={editable}
                    itemId={item.id}
                    sectionId={section.id}
                  />
                </div>
                <div>
                  {itemText(item, index, "meta", "span", "ei-file-meta")}
                  {itemText(item, index, "title", "h3")}
                  {itemText(item, index, "text")}
                </div>
                {link(item, index, true)}
              </article>
            ))}
          </div>
          {actions()}
        </>
      );
      break;
    case "timeline":
      body = (
        <>
          {intro()}
          <ol className="ei-chronicle">
            {items.map((item, index) => (
              <li key={item.id} data-item-id={item.id}>
                <div className="ei-chronicle-date">{itemText(item, index, item.meta ? "meta" : "title", "span")}</div>
                <div className="ei-chronicle-copy">
                  {item.meta && itemText(item, index, "title", "h3")}
                  {itemText(item, index, "text")}
                  {details(item, index)}
                  {(item.image || editable) && itemImage(item, index, "ei-chronicle-image")}
                  {link(item, index)}
                </div>
              </li>
            ))}
          </ol>
          {actions()}
        </>
      );
      break;
    case "notice":
      body = (
        <aside className="ei-notice">
          <span className="ei-notice-symbol" aria-hidden="true">
            <Info size={50} strokeWidth={1.1} />
          </span>
          <div>
            {heading()}
            {text("text", "p", "ei-notice-copy")}
            {actions()}
          </div>
        </aside>
      );
      break;
    case "comparison":
      body = (
        <>
          {intro()}
          <div className="ei-comparison">
            {items.map((item, index) => (
              <article key={item.id} data-item-id={item.id}>
                <div className="ei-comparison-top">
                  {itemText(item, index, "meta", "span")}
                  <ContentIcon
                    name={item.icon || "ArrowUpRight"}
                    size={26}
                    editable={editable}
                    itemId={item.id}
                    sectionId={section.id}
                  />
                </div>
                {itemText(item, index, "title", "h3")}
                {itemText(item, index, "text")}
                {details(item, index)}
                {link(item, index)}
              </article>
            ))}
          </div>
          {actions()}
        </>
      );
      break;
    case "opening-hours":
      body = (
        <div className="ei-hours">
          <div>
            {heading()}
            {text("text", "p", "ei-description")}
            {actions()}
          </div>
          <div className="ei-hours-table">
            {items.length
              ? items.map((item, index) => (
                  <div key={item.id} data-item-id={item.id}>
                    {itemText(item, index, "title", "h3")}
                    {itemText(item, index, "text")}
                  </div>
                ))
              : site.openingHours.map(entry => (
                  <div key={entry.day}>
                    <h3>{entry.day}</h3>
                    <p>{entry.hours}</p>
                  </div>
                ))}
          </div>
        </div>
      );
      break;
    case "quote":
      body = (
        <figure className={`ei-quotation${c.image ? " has-image" : ""}`}>
          {c.heading && heading("ei-quote-heading")}
          {c.image && image(c.image, "ei-quote-image")}
          <div>
            <span className="ei-quotation-mark" aria-hidden="true">
              „
            </span>
            {text("quote", "blockquote", "ei-quote-text")}
            <figcaption>
              {text("attribution", "span")}
              {text("text", "p")}
            </figcaption>
          </div>
        </figure>
      );
      break;
    case "stats":
      body = (
        <>
          {intro()}
          <dl className="ei-stat-ledger">
            {items.map((item, index) => (
              <div key={item.id} data-item-id={item.id}>
                <dt>{itemText(item, index, "text", "span")}</dt>
                <dd>{itemText(item, index, "title", "span")}</dd>
                {(item.meta || editable) && <dd className="ei-stat-note">{itemText(item, index, "meta", "span")}</dd>}
              </div>
            ))}
          </dl>
          {actions()}
        </>
      );
      break;
    case "logos":
      body = (
        <>
          {intro()}
          <div className="ei-logo-credits">
            {(c.images ?? []).map((entry, index) => (
              <div key={`logo-${index}`}>
                {image(entry, "ei-logo-image", next =>
                  update(
                    "images",
                    c.images!.map((current, i) => (i === index ? next : current)),
                  ),
                )}
              </div>
            ))}
            {items.map((item, index) => (
              <article key={item.id} data-item-id={item.id}>
                {(item.image || editable) && itemImage(item, index, "ei-logo-image")}
                {itemText(item, index, "title", "h3")}
                {itemText(item, index, "text")}
                {link(item, index)}
              </article>
            ))}
          </div>
          {actions()}
        </>
      );
      break;
    case "video":
      body = (
        <div className="ei-feature">
          <div className="ei-feature-title">
            {heading()}
            {text("text", "p", "ei-description")}
          </div>
          <div className="ei-feature-media">
            <ExternalMedia kind="video" url={c.videoUrl} title={c.heading} editable={editable} />
            {text("caption", "p", "ei-feature-caption")}
          </div>
        </div>
      );
      break;
    case "map":
      body = (
        <div className="ei-location">
          <div className="ei-location-copy">
            <MapPin size={32} strokeWidth={1.2} />
            {heading()}
            {text("text", "p", "ei-description")}
            <address>
              {site.address}
              <br />
              {site.postalCode} {site.city}
            </address>
            {actions()}
          </div>
          <div className="ei-location-map">
            <ExternalMedia
              kind="map"
              address={c.mapAddress || `${site.legalName}, ${site.address}, ${site.postalCode} ${site.city}`}
              url={c.videoUrl}
              title={c.heading}
              editable={editable}
            />
          </div>
        </div>
      );
      break;
    case "divider":
      body = (
        <div className="ei-colophon">
          {c.heading && heading()}
          {text("text", "p")}
          <span aria-hidden="true">
            <ArrowUpRight size={42} strokeWidth={1} />
          </span>
        </div>
      );
      break;
    default:
      body = intro();
  }

  const blue = "var(--ws-palette-primary, #2545ed)";
  const paper = "var(--ws-palette-background, #fcfcfa)";
  const yellow = "var(--ws-palette-accent, #ffe15b)";
  const palette =
    d.theme === "dark"
      ? { bg: blue, fg: paper }
      : d.theme === "accent"
        ? { bg: yellow, fg: blue }
        : d.theme === "soft"
          ? { bg: "var(--ws-palette-surface, #eef0fc)", fg: blue }
          : { bg: paper, fg: "var(--ws-palette-text, #2545ed)" };
  const style = {
    "--ei-bg": d.background || palette.bg,
    "--ei-fg": d.textColor || palette.fg,
    "--ei-accent": d.accentColor || yellow,
    "--ei-primary": blue,
    "--ei-scale": d.fontScale,
    "--ei-radius": `${d.radius}px`,
    "--ei-font": d.headingFont === "sans" ? "var(--font-body)" : "var(--font-editorial)",
    "--ei-columns": d.columns,
    borderWidth: d.border ? `${d.border}px` : undefined,
  } as CSSProperties;
  return (
    <section
      id={section.anchor || section.id}
      data-section-id={section.id}
      data-section-type={section.type}
      data-theme={d.theme}
      data-ws-section-entrance={sectionEntrance(section.type, d.animation, editable)}
      className={`ei-section ei-section--${section.type} ei-width--${d.width} ei-spacing--${d.spacing} ei-align--${d.align}${editable ? " ws-editable-section" : ""}${selected ? " ws-section-selected" : ""}${!section.visible ? " ws-section-hidden" : ""}`}
      style={style}
      onClick={editable ? () => onSelect?.() : undefined}
    >
      {editable && (
        <button
          type="button"
          className="ws-section-select"
          onClick={event => {
            event.stopPropagation();
            onSelect?.();
          }}
        >
          {section.name}
          {!section.visible && adminText(" · ausgeblendet")}
        </button>
      )}
      <div className="ei-inner">{body}</div>
    </section>
  );
}
