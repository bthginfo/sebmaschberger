"use client";

// Editor implementations of the editable parts of a page: text fields, the picture dialog with crop, description, upload
// and media library, and the link chip of the canvas. Visitors never download this file: the public renderer
// (./editable.tsx) shows text, pictures and links itself and hands over to these components only where a section is
// editable. The CMS loads this module with its editors (page-editor.tsx, blog-manager.tsx, design-studio.tsx), so the
// preview renders them at once; any other caller gets them through the import() in ./editable.tsx.
// tests/public-bundle-boundaries.test.ts keeps this file out of the public page.
import { useSectionContentEditable } from "./heading-level";
import { useContext, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Check, ImagePlus, Link2, LoaderCircle, Maximize2, Upload, X } from "lucide-react";
import type { ImagePosition, MediaAsset } from "@/lib/types";
import { isolatedImage, isolatedMediaUrl } from "@/lib/isolated-media";
import { useAdminLanguage } from "@/components/admin/admin-language";
import { MEDIA_UPLOAD_ACCEPT } from "@/lib/media-upload-rules";
import { prepareImageForUpload } from "@/lib/media-upload-prepare";
import {
  registerSiteEditing,
  SiteInteractionContext,
  SiteMediaAdapterContext,
  SiteMediaContext,
  siteMediaUploadedEvent,
  type ContentLinkProps,
  type EditableImageProps,
  type EditableTextProps,
} from "./editable";

function EditableTextEditor({
  as: Tag = "p",
  value,
  editable,
  onChange,
  className = "",
  label,
  style,
  id,
}: EditableTextProps) {
  const { t } = useAdminLanguage();
  editable = useSectionContentEditable(editable);
  if (!value && !editable) return null;
  const nativeHeading = /^h[1-4]$/.test(Tag);
  // Editor only: an empty field names what belongs there. The canvas shows it in the selected section (canvas-editor.css).
  const placeholder =
    editable && !value
      ? t(nativeHeading ? "Überschrift eingeben" : Tag === "span" ? "Beschriftung eingeben" : "Text eingeben")
      : undefined;
  return (
    <Tag
      id={id}
      className={`${className}${editable ? " ws-editable-text" : ""}`}
      style={style}
      data-placeholder={placeholder}
      contentEditable={editable || undefined}
      suppressContentEditableWarning={editable}
      role={editable && !nativeHeading ? "textbox" : undefined}
      tabIndex={editable ? 0 : undefined}
      // A heading is named by its text; while it is empty, the placeholder says what belongs there.
      aria-label={editable ? (nativeHeading ? placeholder : t(label ?? "Text direkt bearbeiten")) : undefined}
      aria-multiline={editable && !nativeHeading ? true : undefined}
      spellCheck={editable ? true : undefined}
      onPaste={
        editable
          ? event => {
              event.preventDefault();
              const text = event.clipboardData.getData("text/plain");
              const selection = window.getSelection();
              if (selection?.rangeCount) {
                const range = selection.getRangeAt(0);
                range.deleteContents();
                const node = document.createTextNode(text);
                range.insertNode(node);
                range.setStartAfter(node);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
              }
            }
          : undefined
      }
      onBlur={
        editable
          ? event => {
              const element = event.currentTarget;
              const transform = element.style.getPropertyValue("text-transform");
              const priority = element.style.getPropertyPriority("text-transform");
              element.style.setProperty("text-transform", "none", "important");
              const nextValue = element.innerText.replace(/\r\n/g, "\n").trim();
              if (transform) element.style.setProperty("text-transform", transform, priority);
              else element.style.removeProperty("text-transform");
              if (nextValue !== (value ?? "")) onChange?.(nextValue);
            }
          : undefined
      }
    >
      {value}
    </Tag>
  );
}

/** A link on the canvas: not followed, with the chip that opens its target field (canvas-editor-tools.tsx). */
function ContentLinkEditor({ editable, children, className = "", editField, editItemId }: ContentLinkProps) {
  const { t } = useAdminLanguage();
  const canEdit = useSectionContentEditable(editable);
  return (
    <div className={className} data-content-link="">
      {children}
      {canEdit && editField && (
        <button
          type="button"
          className="cms-canvas-link"
          data-canvas-link={editField}
          data-canvas-link-item={editItemId}
          aria-label={t("Linkziel bearbeiten")}
          title={t("Linkziel bearbeiten")}
        >
          <Link2 size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

const positions: ImagePosition[] = [
  "0% 0%",
  "50% 0%",
  "100% 0%",
  "0% 50%",
  "50% 50%",
  "100% 50%",
  "0% 100%",
  "50% 100%",
  "100% 100%",
];
const positionLabels = [
  "Oben links",
  "Oben mittig",
  "Oben rechts",
  "Mitte links",
  "Bildmitte",
  "Mitte rechts",
  "Unten links",
  "Unten mittig",
  "Unten rechts",
];

/** Read by screen readers only; the page stylesheet has no class for it. */
const visuallyHidden: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};

function EditableImageEditor({
  image,
  editable: canEdit,
  onChange,
  className = "",
  priority = false,
  sizes,
  responsive = true,
  caption = false,
  onOpen,
  openLabel,
  editLabel = "Bild bearbeiten",
}: EditableImageProps) {
  const { t } = useAdminLanguage();
  const editable = useSectionContentEditable(canEdit);
  const { localMediaOnly } = useContext(SiteInteractionContext);
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // "prepare": the browser opens and reduces the picture (media-upload-prepare.ts); "send": the transfer.
  const [uploading, setUploading] = useState<"prepare" | "send" | null>(null);
  const [uploadError, setUploadError] = useState("");
  const providedMedia = useContext(SiteMediaContext);
  const mediaAdapter = useContext(SiteMediaAdapterContext);
  const uploadedMedia = useRef<MediaAsset[]>([]);
  const panelId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const figureRef = useRef<HTMLElement>(null);
  // Small pictures (portrait rows, avatars, thumbnails) get the icon alone: the labelled chip would cover them and its
  // neighbours ("Bild bearbeiten" over every face).
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const figure = figureRef.current;
    if (!editable || !figure || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const { width, height } = figure.getBoundingClientRect();
      setCompact(width > 0 && (width < 170 || height < 90));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(figure);
    measure();
    return () => observer.disconnect();
  }, [editable]);
  useEffect(() => {
    if (!open) return;
    if (providedMedia !== undefined) {
      const known = new Set(providedMedia.map(asset => asset.id));
      setMedia([...uploadedMedia.current.filter(asset => !known.has(asset.id)), ...providedMedia]);
      setBusy(false);
      setError("");
      return;
    }
    if (mediaAdapter?.isolated) {
      setMedia([]);
      setBusy(false);
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    setError("");
    fetch("/api/admin/media", { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Die Mediathek konnte nicht geladen werden.");
        const data = await response.json();
        setMedia(data.media ?? []);
      })
      .catch((reason: Error) => {
        if (reason.name !== "AbortError") setError(reason.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [open, providedMedia, mediaAdapter]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  if (!image && !editable) return null;
  const displayImage = localMediaOnly ? isolatedImage(image) : image;
  const current = displayImage ?? { src: "", alt: "", position: "50% 50%" as ImagePosition };
  async function upload(file?: File) {
    if (!file) return;
    setUploadError("");
    setUploading("prepare");
    try {
      const prepared = await prepareImageForUpload(file);
      setUploading("send");
      let asset: MediaAsset;
      if (mediaAdapter) asset = await mediaAdapter.upload(prepared);
      else {
        const form = new FormData();
        form.append("file", prepared);
        form.append("alt", "");
        const response = await fetch("/api/admin/media", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok || !data.asset) throw new Error(data.error ?? "Das Bild konnte nicht hochgeladen werden.");
        asset = data.asset as MediaAsset;
      }
      uploadedMedia.current = [asset, ...uploadedMedia.current];
      setMedia(previous => [asset, ...previous]);
      if (!mediaAdapter?.isolated)
        window.dispatchEvent(new CustomEvent<MediaAsset>(siteMediaUploadedEvent, { detail: asset }));
      onChange?.({ src: asset.url, alt: asset.alt, position: asset.position });
    } catch (reason) {
      setUploadError(reason instanceof Error ? reason.message : "Bitte versuchen Sie es erneut.");
    } finally {
      setUploading(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  const uploadStatus =
    uploading === "prepare" ? t("Bild wird vorbereitet …") : uploading === "send" ? t("Wird hochgeladen …") : "";
  return (
    <figure
      ref={figureRef}
      className={`ws-image ${className}${editable ? " ws-image-editable" : ""}${editable && compact ? " ws-image-editable--compact" : ""}`}
    >
      {current.src ? (
        <img
          src={current.src}
          alt={current.alt}
          width={displayImage?.width || 1300}
          height={displayImage?.height || 900}
          srcSet={responsive ? displayImage?.srcSet : undefined}
          style={{ objectPosition: current.position }}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          sizes={responsive ? sizes || image?.sizes : undefined}
        />
      ) : (
        <div className="ws-image-empty">
          <ImagePlus aria-hidden="true" />
          <span>{t("Bild hinzufügen")}</span>
        </div>
      )}
      {!editable && current.src && onOpen && (
        <button
          type="button"
          className="ws-gallery-open-image"
          aria-label={
            openLabel
              ? `${openLabel} – ${current.alt || current.caption || "Photo"}`
              : `${current.alt || current.caption || "Bild"} – Großansicht öffnen`
          }
          aria-haspopup="dialog"
          onClick={event => {
            event.preventDefault();
            event.stopPropagation();
            onOpen(event.currentTarget);
          }}
        >
          <span className="ws-gallery-open-cue" aria-hidden="true">
            <Maximize2 size={20} />
          </span>
        </button>
      )}
      {caption && current.caption && <figcaption>{current.caption}</figcaption>}
      {editable && (
        <button
          type="button"
          className={`ws-image-edit-button${compact ? " ws-image-edit-button--compact" : ""}`}
          data-help="image-edit"
          aria-controls={panelId}
          aria-label={compact ? t(editLabel) : undefined}
          title={compact ? t(editLabel) : undefined}
          onClick={event => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(true);
          }}
        >
          <ImagePlus size={16} aria-hidden="true" />
          {compact ? null : <> {t(editLabel)}</>}
        </button>
      )}
      {editable && (
        <dialog
          ref={dialogRef}
          id={panelId}
          className="ws-image-dialog"
          data-help="image-dialog"
          aria-labelledby={`${panelId}-title`}
          onCancel={() => setOpen(false)}
          onClick={event => {
            event.stopPropagation();
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="ws-image-dialog-head">
            <h2 id={`${panelId}-title`}>{t("Bild bearbeiten")}</h2>
            <button type="button" className="ws-icon-button" aria-label={t("Schließen")} onClick={() => setOpen(false)}>
              <X size={21} />
            </button>
          </div>
          <div className="ws-image-settings" data-help="image-crop">
            <div className="ws-crop-preview">
              {current.src && (
                <img
                  src={current.src}
                  alt={t("Vorschau des gewählten Bildausschnitts")}
                  style={{ objectPosition: current.position }}
                />
              )}
            </div>
            <div>
              <p className="ws-field-label">{t("Bildausschnitt")}</p>
              <div className="ws-position-grid">
                {positions.map((position, index) => (
                  <button
                    key={position}
                    type="button"
                    aria-label={t(positionLabels[index])}
                    aria-pressed={current.position === position}
                    onClick={() => onChange?.({ ...current, position })}
                  >
                    {current.position === position ? <Check size={14} /> : <span />}
                  </button>
                ))}
              </div>
              <p className="ws-field-help">{t("Wählen Sie, welcher Teil des Fotos sichtbar bleibt.")}</p>
            </div>
          </div>
          <label className="ws-edit-field" data-help="image-alt">
            {t("Bildbeschreibung")}
            <input
              value={current.alt}
              onChange={event => onChange?.({ ...current, alt: event.target.value })}
              placeholder={t("Was ist auf dem Bild zu sehen?")}
            />
          </label>
          <div className="ws-inline-upload" data-help="image-upload">
            <input
              ref={fileRef}
              type="file"
              accept={MEDIA_UPLOAD_ACCEPT}
              hidden
              onChange={event => void upload(event.target.files?.[0])}
            />
            <button
              type="button"
              className="ws-button ws-button-outline"
              disabled={uploading !== null}
              aria-busy={uploading !== null || undefined}
              onClick={() => fileRef.current?.click()}
            >
              {uploadStatus ? (
                <>
                  <LoaderCircle size={17} className="ws-spin" aria-hidden="true" /> {uploadStatus}
                </>
              ) : (
                <>
                  <Upload size={17} /> {t("Neues Bild hochladen")}
                </>
              )}
            </button>
            <span>{t("JPG, PNG, WebP, AVIF oder HEIC · große Fotos werden automatisch verkleinert")}</span>
          </div>
          {/* The button shows the step; screen readers hear it here. */}
          <span role="status" style={visuallyHidden}>
            {uploadStatus}
          </span>
          {uploadError && (
            <p role="alert" className="ws-form-error">
              {t(uploadError)}
            </p>
          )}
          <p className="ws-field-label">{t("Aus der Mediathek auswählen")}</p>
          {busy && (
            <p role="status" className="ws-inline-status">
              <LoaderCircle size={18} className="ws-spin" /> {t("Mediathek wird geladen …")}
            </p>
          )}
          {error && (
            <p role="alert" className="ws-form-error">
              {t(error)}
            </p>
          )}
          {!busy && !error && media.length === 0 && (
            <p className="ws-field-help">{t("Laden Sie zuerst ein Bild in der Mediathek des CMS hoch.")}</p>
          )}
          <div className="ws-image-picker" data-help="image-library">
            {media
              .filter(
                asset => asset.type.startsWith("image/") && (!localMediaOnly || Boolean(isolatedMediaUrl(asset.url))),
              )
              .map(asset => (
                <button
                  type="button"
                  key={asset.id}
                  className={current.src === asset.url ? "is-selected" : ""}
                  aria-label={t("{p1} auswählen", { p1: asset.name })}
                  aria-pressed={current.src === asset.url}
                  onClick={() => onChange?.({ src: asset.url, alt: asset.alt, position: asset.position })}
                >
                  <img src={asset.url} alt={asset.alt} loading="lazy" />
                  <span>{asset.name}</span>
                </button>
              ))}
          </div>
          <button
            type="button"
            className="ws-button ws-button-dark"
            data-help="image-apply"
            onClick={() => setOpen(false)}
          >
            {t("Übernehmen")} <Check size={17} />
          </button>
        </dialog>
      )}
    </figure>
  );
}

registerSiteEditing({ Text: EditableTextEditor, Image: EditableImageEditor, Link: ContentLinkEditor });
