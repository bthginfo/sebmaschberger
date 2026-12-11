"use client";

import { DraftAddressInput } from "./draft-address-input";
import { useAdminLanguage } from "./admin-language";
import { languageForSlug, localeForSlug } from "@/lib/site-languages";
import { isReservedPageSlug, normalizeSlug } from "@/lib/slug";
import type { RouteTemplateKey } from "@/lib/route-template-keys";
import type { MediaAsset, PageContent, WebsiteContent } from "@/lib/types";
import { shareImage } from "@/lib/share";
import { previewHost } from "@/lib/preview-host";
import {
  descriptionAdvice,
  descriptionSnippet,
  searchTitle,
  titleAdvice,
  titleSnippet,
} from "@/lib/search-readiness.mjs";
import { Field, Input, Textarea, Toggle } from "./admin-ui";
import type { MediaActions } from "./media-manager";
import { ShareFields } from "./share-fields";
export { ColorField, SectionInspector } from "./section-inspector-controls";

export function PageInspector({
  usedSlugs = [],
  page,
  site,
  siteUrl,
  onChange,
  media,
  onUpload,
  templateKey,
}: {
  templateKey?: RouteTemplateKey;
  usedSlugs?: string[];
  page: PageContent;
  site: Pick<WebsiteContent, "config" | "posts">;
  siteUrl?: string;
  onChange: (value: PageContent) => void;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
}) {
  const { t: adminText } = useAdminLanguage();
  // Templates fill in each page's own texts and pictures, so their share card shows what the template itself sets.
  // The <title> exactly as the website writes it (src/lib/metadata.ts) and the advice on it (src/lib/search-readiness.mjs).
  const resultTitle = searchTitle(page.seo.title, page.title, site.config.name);
  const pageSearchTitle = page.seo.title || (templateKey ? adminText("Titel der jeweiligen Seite") : resultTitle);
  const searchDescription = page.seo.description || (templateKey ? adminText("Beschreibung der jeweiligen Seite") : "");
  const image = templateKey ? page.seo.image || site.config.seo?.shareImage : shareImage(page, site);
  const host = previewHost(siteUrl);
  return (
    <>
      <div className="cms-inspector-title">
        <span className="cms-muted">
          {templateKey ? adminText("Vorlageneinstellungen") : adminText("Seiteneinstellungen")}
        </span>
        <h2>{adminText("Suche & Vorschau")}</h2>
      </div>
      <div className="cms-inspector-content">
        {templateKey ? (
          <p className="cms-hint">
            {adminText("Leere SEO-Felder übernehmen die Angaben der jeweiligen Seite. Mit")} {"{{titel}}"}{" "}
            {adminText("und")} {"{{beschreibung}}"}{" "}
            {adminText("setzen Sie deren Inhalte in Ihre eigene Formulierung ein.")}
          </p>
        ) : (
          <>
            <Field label={adminText("Seitenname")}>
              <Input value={page.title} onChange={event => onChange({ ...page, title: event.target.value })} />
            </Field>
            <Field
              label={adminText("Seitenadresse")}
              hint={
                page.id === "home"
                  ? adminText("Die Startseite behält die Adresse /.")
                  : adminText("Beginnt mit /, zum Beispiel /ueber-uns. Interne Links werden im Entwurf angepasst.")
              }
            >
              <DraftAddressInput
                key={page.id}
                value={page.slug}
                display={"/" + page.slug}
                disabled={page.id === "home"}
                maxLength={251}
                normalize={normalizeSlug}
                validate={slug =>
                  !slug || isReservedPageSlug(slug) || usedSlugs.includes(slug)
                    ? adminText("Diese Adresse ist bereits vergeben oder reserviert.")
                    : undefined
                }
                onCommit={slug => onChange({ ...page, slug, locale: localeForSlug(slug) })}
              />
            </Field>
            <Field label={adminText("Sprache")} hint={adminText("Adressen unter /en sind englisch.")}>
              <Input value={languageForSlug(page.slug) === "en" ? "English" : "Deutsch"} readOnly />
            </Field>
            <Field
              label={adminText("Übersetzungskennung")}
              hint={adminText("Verwenden Sie in beiden Sprachfassungen dieselbe Kennung, zum Beispiel training.")}
            >
              <Input
                value={page.translationKey ?? ""}
                maxLength={80}
                onChange={event =>
                  onChange({
                    ...page,
                    translationKey: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") || undefined,
                  })
                }
              />
            </Field>
          </>
        )}
        <div className="cms-inspector-group">
          <h3>{adminText("Suchmaschinen")}</h3>
          <Field
            label={adminText("SEO-Titel")}
            hint={
              templateKey
                ? adminText("{p1} Zeichen · Google zeigt etwa 580 Pixel, meist 55–65 Zeichen.", {
                    p1: String(page.seo.title.length),
                  })
                : titleHint(resultTitle, page.seo.title, adminText)
            }
          >
            <Input
              value={page.seo.title}
              onChange={event => onChange({ ...page, seo: { ...page.seo, title: event.target.value } })}
            />
          </Field>
          <Field label={adminText("Seitenbeschreibung")} hint={descriptionHint(page.seo.description, adminText)}>
            <Textarea
              rows={5}
              value={page.seo.description}
              onChange={event => onChange({ ...page, seo: { ...page.seo, description: event.target.value } })}
            />
          </Field>
          {templateKey === "shop-search" ? (
            <p className="cms-hint">{adminText("Interne Suchergebnisse werden von der Indexierung ausgeschlossen.")}</p>
          ) : (
            <Toggle
              label={adminText("Von Suchmaschinen ausschließen")}
              checked={Boolean(page.seo.noindex)}
              onChange={noindex => onChange({ ...page, seo: { ...page.seo, noindex } })}
              hint={adminText("Bei aktivierter Einstellung erhält diese Seite noindex.")}
            />
          )}
          <div className="cms-seo-preview">
            <span>
              {host}
              {page.id === "home" ? "" : `/${page.slug}`}
            </span>
            <strong>{templateKey ? pageSearchTitle : titleSnippet(resultTitle)}</strong>
            <p>
              {page.seo.description
                ? descriptionSnippet(page.seo.description)
                : adminText("Eine Seitenbeschreibung hilft bei der Einordnung dieser Seite.")}
            </p>
          </div>
        </div>
        <ShareFields
          share={page.seo.share}
          onShareChange={share => onChange({ ...page, seo: { ...page.seo, share } })}
          searchTitle={pageSearchTitle}
          searchDescription={searchDescription}
          address={host}
          image={image}
          ownImage={page.seo.image}
          fallbackLabel={templateKey ? adminText("Bild der jeweiligen Seite") : adminText("Standard-Vorschaubild")}
          onImageChange={image => onChange({ ...page, seo: { ...page.seo, image } })}
          media={media}
          onUpload={onUpload}
        />
      </div>
    </>
  );
}

type Translate = ReturnType<typeof useAdminLanguage>["t"];
/** Length advice of "SEO-Titel": the title as it appears in the results, measured by width (about 580 px). */
export function titleHint(resultTitle: string, ownTitle: string, t: Translate): string {
  const count = { p1: String(resultTitle.length) };
  if (!ownTitle.trim()) return t("Leer: Die Seite erscheint als „{p1}“.", { p1: resultTitle });
  const state = titleAdvice(resultTitle);
  if (state === "short") return t("{p1} Zeichen · sehr kurz: Nennen Sie Thema und Ort.", count);
  if (state === "long")
    return t("{p1} Zeichen · zu lang: Google zeigt etwa 580 Pixel, meist 55–65 Zeichen, und kürzt den Rest.", count);
  return t("{p1} Zeichen · wird in Suchergebnissen vollständig angezeigt.", count);
}
/** Length advice of "Seitenbeschreibung": ideal 120–155 characters, phones show about the first 120. */
export function descriptionHint(description: string, t: Translate): string {
  const count = { p1: String(description.trim().length) };
  switch (descriptionAdvice(description)) {
    case "empty":
      return t("Beschreiben Sie den Inhalt in ein bis zwei Sätzen, ideal sind 120–155 Zeichen.");
    case "short":
      return t("{p1} Zeichen · zu kurz: Ideal sind 120–155 Zeichen.", count);
    case "ok":
      return t("{p1} Zeichen · in Ordnung, ideal sind 120–155 Zeichen.", count);
    case "ideal":
      return t("{p1} Zeichen · ideale Länge. Auf Smartphones erscheinen etwa die ersten 120.", count);
    default:
      return t("{p1} Zeichen · zu lang: Google zeigt etwa 155 Zeichen, auf Smartphones etwa 120.", count);
  }
}
