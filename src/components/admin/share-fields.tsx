"use client";

import { useState } from "react";
import type { MediaAsset, ShareText } from "@/lib/types";
import { useAdminLanguage } from "./admin-language";
import { Button, Field, Input, Textarea, Toggle } from "./admin-ui";
import { MediaPicker, type MediaActions } from "./media-manager";

/**
 * Sharing block under the search preview of pages, posts and page templates (1.52): optional own texts for shared links,
 * the share card with the texts and picture a shared link shows, and the own share picture. Switching the own texts
 * off removes `seo.share`; what was typed stays in this session in case they are switched on again.
 */
export function ShareFields({
  share,
  onShareChange,
  searchTitle,
  searchDescription,
  address,
  image,
  ownImage,
  fallbackLabel,
  onImageChange,
  media,
  onUpload,
}: {
  share?: ShareText;
  onShareChange: (share: ShareText | undefined) => void;
  /** The texts of the search result; shared links use them unless own texts are set. */
  searchTitle: string;
  searchDescription: string;
  address: string;
  /** The picture a shared link shows: own picture, cover, default share picture or the automatic one. */
  image?: string;
  ownImage?: string;
  /** What a link shows without an own picture, e.g. “Standard-Vorschaubild” or “Titelbild des Beitrags”. */
  fallbackLabel: string;
  onImageChange: (url: string | undefined) => void;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
}) {
  const { t } = useAdminLanguage();
  const [kept, setKept] = useState<ShareText | undefined>(share);
  const [picker, setPicker] = useState(false);
  const own = Boolean(share);
  const title = share?.title ?? "",
    description = share?.description ?? "";
  const shownTitle = title.trim() || searchTitle,
    shownDescription = description.trim() || searchDescription;
  function toggle(on: boolean) {
    if (on) onShareChange(kept ?? {});
    else {
      setKept(share);
      onShareChange(undefined);
    }
  }
  return (
    <div className="cms-inspector-group cms-share" data-help="share-fields">
      <h3>{t("Teilen")}</h3>
      <Toggle
        label={t("Eigene Texte fürs Teilen")}
        checked={own}
        onChange={toggle}
        hint={
          own
            ? undefined
            : t("Geteilte Links (WhatsApp, LinkedIn, Facebook …) zeigen Titel und Beschreibung aus der Suche.")
        }
      />
      {own && (
        <>
          <Field
            label={t("Titel beim Teilen")}
            hint={
              title.trim()
                ? t("{p1} Zeichen · ideal sind bis etwa 60–70 Zeichen.", { p1: title.trim().length })
                : t("Leer: Der Titel aus der Suche wird verwendet.")
            }
          >
            <Input
              value={title}
              maxLength={140}
              placeholder={searchTitle}
              onChange={event => onShareChange({ ...share, title: event.target.value })}
            />
          </Field>
          <Field
            label={t("Beschreibung beim Teilen")}
            hint={
              description.trim()
                ? t("{p1} Zeichen · ideal sind etwa 100–200 Zeichen.", { p1: description.trim().length })
                : t("Leer: Die Beschreibung aus der Suche wird verwendet.")
            }
          >
            <Textarea
              rows={4}
              value={description}
              maxLength={400}
              placeholder={searchDescription}
              onChange={event => onShareChange({ ...share, description: event.target.value })}
            />
          </Field>
        </>
      )}
      <figure className="cms-share-card">
        <figcaption>{t("So erscheint ein geteilter Link")}</figcaption>
        <div className="cms-share-frame">
          {image ? (
            <img src={image} alt="" loading="lazy" />
          ) : (
            <span className="cms-share-placeholder">{fallbackLabel}</span>
          )}
          <div>
            <small>{address}</small>
            <strong>{shownTitle}</strong>
            {shownDescription && <p>{shownDescription}</p>}
          </div>
        </div>
      </figure>
      <div className="cms-share-image">
        <div>
          <span className="cms-label">{t("Vorschaubild beim Teilen")}</span>
          <span className="cms-share-image-state">{ownImage ? t("Eigenes Bild") : fallbackLabel}</span>
        </div>
        <div className="cms-share-image-actions">
          <Button onClick={() => setPicker(true)}>{t("Bild ändern")}</Button>
          {ownImage && (
            <Button variant="quiet" onClick={() => onImageChange(undefined)}>
              {t("Standard verwenden")}
            </Button>
          )}
        </div>
      </div>
      {picker && (
        <MediaPicker
          media={media}
          onUpload={onUpload}
          onClose={() => setPicker(false)}
          onSelect={asset => {
            onImageChange(asset.url);
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * The site-wide default share picture in Settings → General (1.52): “Automatisch” keeps the automatic picture of each
 * page, “Eigenes Bild” uses the chosen picture for every page and post without a picture of its own.
 */
export function DefaultShareImageSetting({
  value,
  onChange,
  media,
  onUpload,
}: {
  value?: string;
  onChange: (url: string | undefined) => void;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
}) {
  const { t } = useAdminLanguage();
  const [picker, setPicker] = useState(false);
  return (
    <div className="cms-form-section cms-share-default" data-help="default-share-image">
      <h3>{t("Standard-Vorschaubild")}</h3>
      <p className="cms-hint">
        {t(
          "Dieses Bild erscheint, wenn ein Link zu einer Seite oder einem Beitrag ohne eigenes Vorschaubild geteilt wird. Beiträge zeigen zuerst ihr Titelbild.",
        )}
      </p>
      <div className="cms-segmented" role="radiogroup" aria-label={t("Standard-Vorschaubild")}>
        <button type="button" role="radio" aria-checked={!value} onClick={() => onChange(undefined)}>
          {t("Automatisch")}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={Boolean(value)}
          onClick={() => {
            if (!value) setPicker(true);
          }}
        >
          {t("Eigenes Bild")}
        </button>
      </div>
      {value ? (
        <div className="cms-share-default-image">
          <img src={value} alt={t("Standard-Vorschaubild der Website")} />
          <div className="cms-share-image-actions">
            <Button onClick={() => setPicker(true)}>{t("Bild ändern")}</Button>
            <Button variant="quiet" onClick={() => onChange(undefined)}>
              {t("Bild entfernen")}
            </Button>
          </div>
        </div>
      ) : (
        <p className="cms-hint">
          {t("Automatisch: Jede Seite zeigt ihr erstes Bild, sonst einen neutralen Platzhalter.")}
        </p>
      )}
      {picker && (
        <MediaPicker
          media={media}
          onUpload={onUpload}
          onClose={() => setPicker(false)}
          onSelect={asset => {
            onChange(asset.url);
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}
