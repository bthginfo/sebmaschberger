"use client";

import { useAdminLanguage } from "@/components/admin/admin-language";

import { useSectionHeadingLevel } from "./heading-level";

import type { CSSProperties } from "react";
import { ArrowUpRight, FileText } from "lucide-react";
import type { ContentItem } from "@/lib/types";
import { ContentLink, EditableText } from "./editable";
import type { VariantSectionProps } from "./variants/types";

function BlogImage({ item, className = "" }: { item: ContentItem; className?: string }) {
  return item.image?.src ? (
    <div className={`ws-blog-image ${className}`}>
      <img
        src={item.image.src}
        alt={item.image.alt}
        width="1200"
        height="850"
        style={{ objectPosition: item.image.position }}
        loading="lazy"
        decoding="async"
      />
    </div>
  ) : null;
}
function PostMeta({ item }: { item: ContentItem }) {
  return item.meta ? <p className="ws-blog-meta">{item.meta}</p> : null;
}

export function BlogFeed({ section, site, editable, selected, onSelect, onChange }: VariantSectionProps) {
  const { t: adminText } = useAdminLanguage();
  const { content, design } = section;
  const items = content.items || [];
  const headingLevel = useSectionHeadingLevel(section.id);
  // Post titles follow the heading of the feed: below an h1 they are h2, so no level is skipped.
  const ItemHeading = headingLevel === "h1" ? "h2" : "h3";
  if (!editable && (!site.blog?.enabled || (!items.length && section.id !== "blog-feed"))) return null;
  const palette =
    design.theme === "dark"
      ? { bg: "var(--ws-ink)", fg: "var(--ws-paper)" }
      : design.theme === "accent"
        ? { bg: "var(--ws-accent)", fg: "var(--ws-ink)" }
        : design.theme === "soft"
          ? { bg: "color-mix(in srgb,var(--ws-ink) 5%,var(--ws-paper))", fg: "var(--ws-ink)" }
          : { bg: "var(--ws-paper)", fg: "var(--ws-ink)" };
  const style = {
    "--blog-bg": design.background || palette.bg,
    "--blog-fg": design.textColor || palette.fg,
    "--blog-accent": design.accentColor || "var(--ws-accent)",
    "--blog-columns": design.columns,
    "--blog-radius": `${design.radius}px`,
    "--blog-scale": design.fontScale,
    "--blog-heading-font": design.headingFont === "sans" ? "var(--font-body)" : "var(--ws-display)",
    borderWidth: design.border ? `${design.border}px` : undefined,
  } as CSSProperties;
  const layout = section.type === "blog-editorial" ? "editorial" : section.type === "blog-list" ? "list" : "cards";
  const updateHeading = (heading: string) => onChange?.({ ...section, content: { ...content, heading } });
  const updateText = (text: string) => onChange?.({ ...section, content: { ...content, text } });
  return (
    <section
      id={section.anchor || section.id}
      data-section-id={section.id}
      data-section-type={section.type}
      data-theme={design.theme}
      className={`ws-blog-feed ws-blog-feed--${layout} ws-blog-width--${design.width} ws-blog-spacing--${design.spacing} ws-blog-align--${design.align}${editable ? " ws-editable-section" : ""}${selected ? " ws-section-selected" : ""}${!section.visible ? " ws-section-hidden" : ""}`}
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
      <div className="ws-blog-inner">
        <header className="ws-blog-intro">
          <EditableText
            as={headingLevel}
            value={content.heading}
            editable={editable}
            onChange={updateHeading}
            className="ws-blog-heading"
          />
          <EditableText
            as="p"
            value={content.text}
            editable={editable}
            onChange={updateText}
            className="ws-blog-description"
          />
        </header>
        {!items.length ? (
          <div className="ws-blog-empty">
            <FileText size={29} strokeWidth={1.3} />
            <ItemHeading className="ws-blog-title">
              {editable ? adminText("Noch keine Beiträge vorhanden.") : "Noch keine Beiträge vorhanden."}
            </ItemHeading>
            <p>
              {editable
                ? adminText("Veröffentlichte Beiträge erscheinen hier automatisch.")
                : "Schauen Sie gerne später wieder vorbei."}
            </p>
          </div>
        ) : (
          <>
            {layout === "cards" && (
              <div className="ws-blog-card-grid">
                {items.map(item => (
                  <article key={item.id} className="ws-blog-card">
                    <ContentLink href={item.href} editable={editable} className="ws-blog-image-link" label={item.title}>
                      <BlogImage item={item} />
                    </ContentLink>
                    <PostMeta item={item} />
                    <ItemHeading className="ws-blog-title">
                      <ContentLink href={item.href} editable={editable}>
                        {item.title}
                        <ArrowUpRight size={23} strokeWidth={1.4} />
                      </ContentLink>
                    </ItemHeading>
                    {item.text && <p className="ws-blog-excerpt">{item.text}</p>}
                    <ContentLink href={item.href} editable={editable} className="ws-blog-read">
                      {item.label || "Beitrag lesen"}
                      <ArrowUpRight size={16} />
                    </ContentLink>
                  </article>
                ))}
              </div>
            )}
            {layout === "editorial" && (
              <div className="ws-blog-editorial-layout">
                <article className="ws-blog-lead">
                  <ContentLink
                    href={items[0].href}
                    editable={editable}
                    className="ws-blog-image-link"
                    label={items[0].title}
                  >
                    <BlogImage item={items[0]} />
                  </ContentLink>
                  <PostMeta item={items[0]} />
                  <ItemHeading className="ws-blog-title">
                    <ContentLink href={items[0].href} editable={editable}>
                      {items[0].title}
                      <ArrowUpRight size={30} strokeWidth={1.2} />
                    </ContentLink>
                  </ItemHeading>
                  {items[0].text && <p className="ws-blog-excerpt">{items[0].text}</p>}
                  <ContentLink href={items[0].href} editable={editable} className="ws-blog-read">
                    {items[0].label || "Beitrag lesen"}
                    <ArrowUpRight size={16} />
                  </ContentLink>
                </article>
                {items.length > 1 && (
                  <div className="ws-blog-editorial-index">
                    {items.slice(1).map(item => (
                      <article key={item.id}>
                        <div>
                          <PostMeta item={item} />
                          <ItemHeading className="ws-blog-title">
                            <ContentLink href={item.href} editable={editable}>
                              {item.title}
                            </ContentLink>
                          </ItemHeading>
                          {item.text && <p className="ws-blog-excerpt">{item.text}</p>}
                          <ContentLink href={item.href} editable={editable} className="ws-blog-read">
                            {item.label || "Beitrag lesen"}
                            <ArrowUpRight size={16} />
                          </ContentLink>
                        </div>
                        {item.image && (
                          <ContentLink
                            href={item.href}
                            editable={editable}
                            className="ws-blog-editorial-thumb"
                            label={item.title}
                          >
                            <BlogImage item={item} />
                          </ContentLink>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
            {layout === "list" && (
              <div className="ws-blog-post-list">
                {items.map(item => (
                  <article key={item.id} className={item.image ? "has-image" : ""}>
                    <PostMeta item={item} />
                    <div className="ws-blog-list-copy">
                      <ItemHeading className="ws-blog-title">
                        <ContentLink href={item.href} editable={editable}>
                          {item.title}
                        </ContentLink>
                      </ItemHeading>
                      {item.text && <p className="ws-blog-excerpt">{item.text}</p>}
                    </div>
                    {item.image && (
                      <ContentLink
                        href={item.href}
                        editable={editable}
                        className="ws-blog-list-thumb"
                        label={item.title}
                      >
                        <BlogImage item={item} />
                      </ContentLink>
                    )}
                    <ContentLink
                      href={item.href}
                      editable={editable}
                      className="ws-blog-list-arrow"
                      label={`${item.title} lesen`}
                    >
                      <ArrowUpRight size={26} strokeWidth={1.3} />
                    </ContentLink>
                  </article>
                ))}
              </div>
            )}
            {editable && (
              <p className="ws-blog-editor-help">
                {adminText(
                  "Titel, Texte, Bilder und Veröffentlichungsstand dieser Beiträge bearbeiten Sie im Bereich „Beiträge“.",
                )}
              </p>
            )}
          </>
        )}
        {content.primaryLabel && (
          <ContentLink
            href={content.primaryHref}
            editField="primaryHref"
            editable={editable}
            className="ws-blog-all-link"
          >
            {content.primaryLabel}
            <ArrowUpRight size={19} />
          </ContentLink>
        )}
      </div>
    </section>
  );
}
