"use client";

import { useContext, useRef, useState } from "react";
import { SiteInteractionContext } from "@/components/site/editable";
import { isolatedMediaUrl, replaceImageSource } from "@/lib/isolated-media";
import type { ImagePosition, ImageValue, MediaAsset } from "@/lib/types";
import { MEDIA_UPLOAD_ACCEPT } from "@/lib/media-upload-rules";
import { prepareImageForUpload } from "@/lib/media-upload-prepare";
import {
  Button,
  Check,
  Copy,
  EmptyState,
  Field,
  IconButton,
  Image as ImageIcon,
  Input,
  Modal,
  Notice,
  Plus,
  SearchField,
  Toggle,
  Trash2,
  Upload,
  errorMessage,
  formatBytes,
  formatDate,
} from "./admin-ui";
import { useAdminLanguage } from "@/components/admin/admin-language";

const positions: { value: ImagePosition; label: string }[] = [
  { value: "0% 0%", label: "Oben links" },
  { value: "50% 0%", label: "Oben mittig" },
  { value: "100% 0%", label: "Oben rechts" },
  { value: "0% 50%", label: "Mitte links" },
  { value: "50% 50%", label: "Mitte" },
  { value: "100% 50%", label: "Mitte rechts" },
  { value: "0% 100%", label: "Unten links" },
  { value: "50% 100%", label: "Unten mittig" },
  { value: "100% 100%", label: "Unten rechts" },
];

export interface MediaActions {
  onUpload: (file: File) => Promise<MediaAsset>;
  onUpdate: (asset: MediaAsset) => Promise<void>;
  onDelete?: (asset: MediaAsset) => Promise<void>;
}

export function FocusGrid({ value, onChange }: { value: ImagePosition; onChange: (value: ImagePosition) => void }) {
  const { t } = useAdminLanguage();
  return (
    <div className="cms-focus-control">
      <div className="cms-focus-grid" role="group" aria-label={t("Bildfokus auswählen")}>
        {positions.map(position => (
          <button
            key={position.value}
            type="button"
            title={t(position.label)}
            aria-label={t(position.label)}
            aria-pressed={value === position.value}
            onClick={() => onChange(position.value)}
          >
            <span />
            {value === position.value && <Check size={14} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <span className="cms-hint">
        {t(positions.find(position => position.value === value)?.label || "Mitte")}
        <br />
        {t("Dieser Punkt bleibt beim Zuschneiden sichtbar.")}
      </span>
    </div>
  );
}

function MediaUpload({
  onUpload,
  onUploaded,
  compact = false,
}: {
  onUpload: MediaActions["onUpload"];
  onUploaded?: (assets: MediaAsset[]) => void;
  compact?: boolean;
}) {
  const { t } = useAdminLanguage();
  const input = useRef<HTMLInputElement>(null);
  // "prepare": the browser opens and reduces the picture (media-upload-prepare.ts); "send": the transfer.
  const [progress, setProgress] = useState<{ current: number; total: number; stage: "prepare" | "send" } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const busy = progress !== null;
  async function upload(files: FileList | null) {
    if (!files?.length || busy) return;
    const list = Array.from(files);
    const problems: string[] = [];
    const uploaded: MediaAsset[] = [];
    setErrors([]);
    for (const [index, file] of list.entries()) {
      const step = { current: index + 1, total: list.length };
      try {
        setProgress({ ...step, stage: "prepare" });
        const prepared = await prepareImageForUpload(file);
        setProgress({ ...step, stage: "send" });
        uploaded.push(await onUpload(prepared));
      } catch (error) {
        problems.push(`„${file.name}“: ${t(errorMessage(error))}`);
      }
    }
    setProgress(null);
    setErrors(problems);
    if (input.current) input.current.value = "";
    if (uploaded.length) onUploaded?.(uploaded);
  }
  const status = !progress
    ? ""
    : progress.stage === "prepare"
      ? progress.total > 1
        ? t("Bild {p1} von {p2} wird vorbereitet …", { p1: progress.current, p2: progress.total })
        : t("Bild wird vorbereitet …")
      : progress.total > 1
        ? t("Bild {p1} von {p2} wird hochgeladen …", { p1: progress.current, p2: progress.total })
        : t("Wird hochgeladen …");
  return (
    <div className={compact ? "cms-upload-compact" : ""}>
      <input
        ref={input}
        hidden
        type="file"
        multiple
        accept={MEDIA_UPLOAD_ACCEPT}
        onChange={event => void upload(event.target.files)}
      />
      <div
        data-help={compact ? undefined : "media-upload"}
        className={`cms-upload ${dragging ? "cms-upload--drag" : ""} ${compact ? "cms-upload--compact" : ""}`}
        onDragOver={event => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          if (!busy) void upload(event.dataTransfer.files);
        }}
      >
        {!compact && <Upload size={24} strokeWidth={1.5} aria-hidden="true" />}
        <div>
          {!compact && (
            <>
              <strong>{dragging ? t("Zum Hochladen loslassen") : t("Bilder hochladen")}</strong>
              <p>{t("Dateien hier ablegen oder auf Ihrem Gerät auswählen.")}</p>
            </>
          )}
          <Button onClick={() => input.current?.click()} busy={busy} disabled={busy}>
            <Plus size={16} />
            {status || t("Dateien auswählen")}
          </Button>
          <span className="cms-hint">
            {compact
              ? t("Große Fotos werden automatisch verkleinert")
              : t("JPG, PNG, WebP, AVIF oder HEIC · große Fotos werden automatisch verkleinert")}
          </span>
        </div>
      </div>
      <div role="status" className="cms-visually-hidden">
        {status}
      </div>
      {errors.length > 0 && (
        <Notice tone="error">
          {errors.length === 1 ? (
            errors[0]
          ) : (
            <ul className="cms-upload-errors">
              {errors.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}
    </div>
  );
}

export function MediaPicker({
  media,
  onUpload,
  onSelect,
  onClose,
  imageOnly = true,
}: {
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
  onSelect: (asset: MediaAsset) => void;
  onClose: () => void;
  imageOnly?: boolean;
}) {
  const { language, t } = useAdminLanguage();
  const { localMediaOnly } = useContext(SiteInteractionContext);
  const [search, setSearch] = useState("");
  const filtered = media.filter(
    asset =>
      (!localMediaOnly || Boolean(isolatedMediaUrl(asset.url))) &&
      (!imageOnly || asset.type.startsWith("image/")) &&
      `${asset.name} ${asset.alt}`.toLocaleLowerCase("de").includes(search.toLocaleLowerCase("de")),
  );
  return (
    <Modal
      title={imageOnly ? t("Bild auswählen") : t("Datei auswählen")}
      description={t("Verwenden Sie ein vorhandenes Bild oder laden Sie eine Datei hoch.")}
      onClose={onClose}
      wide
    >
      <div className="cms-media-toolbar">
        <SearchField value={search} onChange={setSearch} placeholder={t("Dateiname oder Bildbeschreibung …")} />
        <MediaUpload
          compact
          onUpload={onUpload}
          onUploaded={assets => {
            if (assets.length === 1) onSelect(assets[0]);
          }}
        />
      </div>
      {!filtered.length ? (
        <EmptyState
          icon={ImageIcon}
          title={search ? t("Keine passenden Dateien") : t("Hier ist Platz für Ihre Bilder")}
        >
          {search ? t("Versuchen Sie einen anderen Suchbegriff.") : t("Laden Sie Ihr erstes Bild hoch.")}
        </EmptyState>
      ) : (
        <div className="cms-media-grid cms-media-grid--picker">
          {filtered.map(asset => (
            <button className="cms-media-tile" key={asset.id} onClick={() => onSelect(asset)} type="button">
              {asset.type.startsWith("image/") ? (
                <img src={asset.url} alt={asset.alt || asset.name} style={{ objectPosition: asset.position }} />
              ) : (
                <div className="cms-media-document">PDF</div>
              )}
              <span>
                <strong>{asset.name}</strong>
                <small>{formatBytes(asset.size, language)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function ImageEditor({
  value,
  onChange,
  media,
  onUpload,
  label = "Bild",
}: {
  value?: ImageValue;
  onChange: (value: ImageValue | undefined) => void;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
  label?: string;
}) {
  const { t } = useAdminLanguage();
  const [picker, setPicker] = useState(false);
  const { localMediaOnly } = useContext(SiteInteractionContext);
  const safeSource = localMediaOnly ? isolatedMediaUrl(value?.src) : value?.src;
  return (
    <div className="cms-image-editor">
      <div className="cms-inline-heading">
        <span className="cms-label">{t(label)}</span>
        {value?.src && (
          <IconButton label={t("Bild aus diesem Abschnitt entfernen")} onClick={() => onChange(undefined)}>
            <Trash2 size={15} />
          </IconButton>
        )}
      </div>
      {value?.src ? (
        <button className="cms-image-preview" type="button" onClick={() => setPicker(true)}>
          <img src={safeSource} alt={value.alt || t("Ausgewähltes Bild")} style={{ objectPosition: value.position }} />
          <span>
            <ImageIcon size={15} />
            {" " + t("Bild ändern")}
          </span>
        </button>
      ) : (
        <button className="cms-image-add" type="button" onClick={() => setPicker(true)}>
          <ImageIcon size={23} strokeWidth={1.5} />
          <span>{t("Bild auswählen")}</span>
          <Plus size={16} />
        </button>
      )}
      {value && (
        <>
          <Field
            label={t("Bildbeschreibung (Alternativtext)")}
            hint={t("Beschreiben Sie kurz, was zu sehen ist. Das hilft Menschen mit Sehbehinderung und Suchmaschinen.")}
          >
            <Input value={value.alt} onChange={event => onChange({ ...value, alt: event.target.value })} />
          </Field>
          <div className="cms-field">
            <span className="cms-label">{t("Bildfokus")}</span>
            <FocusGrid value={value.position || "50% 50%"} onChange={position => onChange({ ...value, position })} />
          </div>
          <Field label={t("Bildunterschrift")}>
            <Input
              value={value.caption || ""}
              onChange={event => onChange({ ...value, caption: event.target.value })}
            />
          </Field>
          <details className="cms-details">
            <summary>{t("Bildadresse")}</summary>
            <Field
              label={localMediaOnly ? t("Lokale Demo-Datei") : t("Dateipfad oder HTTPS-Adresse")}
              hint={
                localMediaOnly
                  ? t(
                      "Bilder über die Bildauswahl ersetzen. Externe Adressen und geschützte CMS-Pfade werden in der Demo nicht geladen.",
                    )
                  : undefined
              }
            >
              <Input
                value={value.src}
                readOnly={localMediaOnly}
                onChange={localMediaOnly ? undefined : event => onChange(replaceImageSource(value, event.target.value))}
              />
            </Field>
            <Toggle
              label={t("Originaldatei ausliefern")}
              hint={t(
                "Für Bildschirmfotos und Grafiken mit feiner Schrift: Die Website lädt genau diese Datei und keine verkleinerte Fassung.",
              )}
              checked={value.original === true}
              onChange={original => onChange({ ...value, original: original || undefined })}
            />
          </details>
        </>
      )}
      {picker && (
        <MediaPicker
          media={media}
          onUpload={onUpload}
          onClose={() => setPicker(false)}
          onSelect={asset => {
            onChange({
              src: asset.url,
              alt: asset.alt,
              position: asset.position || "50% 50%",
              ...(value?.caption ? { caption: value.caption } : {}),
            });
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}

export function MediaManager({
  media,
  onUpload,
  onUpdate,
  onDelete,
  usage,
}: { media: MediaAsset[]; usage?: (asset: MediaAsset) => string[] } & MediaActions) {
  const { language, t } = useAdminLanguage();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [fresh, setFresh] = useState(false);
  const missing = media.filter(asset => asset.type.startsWith("image/") && !asset.alt.trim()).length;
  const filtered = media.filter(
    asset =>
      (!missingOnly || (asset.type.startsWith("image/") && !asset.alt.trim())) &&
      `${asset.name} ${asset.alt}`.toLocaleLowerCase("de").includes(search.toLocaleLowerCase("de")),
  );
  const places = selected && usage ? usage(selected) : [];
  function open(asset: MediaAsset, uploaded = false) {
    setSelected({ ...asset });
    setError("");
    setCopied(false);
    setFresh(uploaded);
  }
  async function save() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await onUpdate(selected);
      setSelected(null);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!selected || !onDelete) return;
    setBusy(true);
    setError("");
    try {
      await onDelete(selected);
      setDeleting(false);
      setSelected(null);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cms-page cms-media-page">
      <div className="cms-page-heading">
        <div>
          <h1>{t("Medien")}</h1>
          <p>{t("Die Bilder und Dokumente Ihrer Website.")}</p>
        </div>
        <span className="cms-count">
          {media.length} {media.length === 1 ? t("Datei") : t("Dateien")}
        </span>
      </div>
      <MediaUpload
        onUpload={onUpload}
        onUploaded={assets => {
          if (assets.length === 1) open(assets[0], true);
        }}
      />
      <div className="cms-media-toolbar" data-help="media-search">
        <SearchField value={search} onChange={setSearch} placeholder={t("Dateien durchsuchen …")} />
        {(missing > 0 || missingOnly) && (
          <button
            type="button"
            className="cms-filter-chip"
            aria-pressed={missingOnly}
            onClick={() => setMissingOnly(!missingOnly)}
          >
            {t("Ohne Bildbeschreibung")} · {missing}
          </button>
        )}
        <span className="cms-muted">
          {filtered.length} {filtered.length === 1 ? t("Datei") : t("Dateien")}
        </span>
      </div>
      {!filtered.length ? (
        <EmptyState icon={ImageIcon} title={search ? t("Keine passenden Dateien") : t("Noch keine Dateien vorhanden")}>
          {search
            ? t("Suchen Sie nach einem anderen Namen oder einer Beschreibung.")
            : t("Laden Sie Bilder, Porträts und Dokumente für Ihre Website hoch.")}
        </EmptyState>
      ) : (
        <div className="cms-media-grid" data-help="media-grid">
          {filtered.map(asset => (
            <button
              type="button"
              className="cms-media-tile"
              data-media-id={asset.id}
              key={asset.id}
              onClick={() => open(asset)}
            >
              <div className="cms-media-thumb">
                {asset.type.startsWith("image/") ? (
                  <img src={asset.url} alt={asset.alt || asset.name} style={{ objectPosition: asset.position }} />
                ) : (
                  <div className="cms-media-document">PDF</div>
                )}
              </div>
              <span>
                <strong>{asset.name}</strong>
                <small className={!asset.alt && asset.type.startsWith("image/") ? "cms-media-missing" : undefined}>
                  {formatBytes(asset.size, language)} ·{" "}
                  {asset.alt
                    ? t("Bildbeschreibung hinterlegt")
                    : asset.type.startsWith("image/")
                      ? t("Bildbeschreibung fehlt")
                      : t("Dokument")}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          help="media-dialog"
          title={t("Datei bearbeiten")}
          description={selected.name}
          busy={busy}
          dirty={JSON.stringify(selected) !== JSON.stringify(media.find(asset => asset.id === selected.id))}
          onClose={() => {
            if (!busy) {
              setSelected(null);
              setDeleting(false);
            }
          }}
          footer={
            <>
              {onDelete && (
                <Button
                  variant="danger"
                  onClick={() => setDeleting(true)}
                  disabled={busy || places.length > 0}
                  title={
                    places.length
                      ? t("Ersetzen oder entfernen Sie das Bild zuerst auf den genannten Seiten.")
                      : undefined
                  }
                >
                  <Trash2 size={16} />
                  {" " + t("Löschen")}
                </Button>
              )}
              <span className="cms-spacer" />
              <Button data-dialog-close disabled={busy}>
                {t("Abbrechen")}
              </Button>
              <Button variant="primary" data-help="media-save" busy={busy} onClick={() => void save()}>
                {t("Speichern")}
              </Button>
            </>
          }
        >
          <div className="cms-asset-preview">
            {selected.type.startsWith("image/") ? (
              <img
                src={selected.url}
                alt={selected.alt || selected.name}
                style={{ objectPosition: selected.position }}
              />
            ) : (
              <div className="cms-media-document">{t("PDF-Dokument")}</div>
            )}
          </div>
          <p className="cms-hint">
            {formatBytes(selected.size, language)}
            {" " + t("· Hochgeladen am") + " "}
            {formatDate(selected.createdAt, false, language)}
          </p>
          {fresh && !selected.alt && (
            <Notice>{t("Hochgeladen. Beschreiben Sie jetzt kurz, was auf dem Bild zu sehen ist.")}</Notice>
          )}
          <Field
            help="media-alt"
            label={t("Bildbeschreibung")}
            hint={t(
              "Kurz und konkret, zum Beispiel „Team beim Aufbau im Laden“. Hilft Menschen, die sich Seiten vorlesen lassen, und Suchmaschinen.",
            )}
          >
            <Input
              autoFocus={fresh}
              data-autofocus={fresh || undefined}
              value={selected.alt}
              maxLength={500}
              onChange={event => setSelected({ ...selected, alt: event.target.value })}
            />
          </Field>
          {selected.type.startsWith("image/") && (
            <div className="cms-field" data-help="media-focus">
              <span className="cms-label">{t("Standard-Bildfokus")}</span>
              <FocusGrid value={selected.position} onChange={position => setSelected({ ...selected, position })} />
              <span className="cms-hint">
                {t("Gilt für neue Verwendungen. Bereits eingefügte Bilder behalten ihren eigenen Bildfokus.")}
              </span>
            </div>
          )}
          {usage && (
            <div className="cms-media-usage" data-help="media-usage">
              <span className="cms-label">{t("Verwendung")}</span>
              {places.length ? (
                <>
                  <ul>
                    {places.slice(0, 6).map(place => (
                      <li key={place}>{place}</li>
                    ))}
                    {places.length > 6 && <li>{t("und {p1} weitere", { p1: places.length - 6 })}</li>}
                  </ul>
                  {onDelete && (
                    <p className="cms-hint">
                      {t("Zum Löschen ersetzen oder entfernen Sie das Bild zuerst an diesen Stellen.")}
                    </p>
                  )}
                </>
              ) : (
                <p className="cms-hint">{t("Wird zurzeit auf keiner Seite verwendet.")}</p>
              )}
            </div>
          )}
          <Button
            onClick={() => {
              void navigator.clipboard
                .writeText(selected.url)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                })
                .catch(() =>
                  setError(
                    "Die Adresse konnte nicht kopiert werden. Öffnen Sie die Datei und kopieren Sie die Adresse im Browser.",
                  ),
                );
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? t("Adresse kopiert") : t("Dateiadresse kopieren")}
          </Button>
          {error && <Notice tone="error">{t(error)}</Notice>}
        </Modal>
      )}
      {deleting && selected && (
        <Modal
          title={t("Datei endgültig löschen?")}
          onClose={() => {
            if (!busy) setDeleting(false);
          }}
          footer={
            <>
              <Button onClick={() => setDeleting(false)} disabled={busy}>
                {t("Behalten")}
              </Button>
              <Button variant="danger" busy={busy} onClick={() => void remove()}>
                {t("Datei löschen")}
              </Button>
            </>
          }
        >
          <p>
            „{selected.name}
            {t("“ wird endgültig aus der Medienbibliothek entfernt. Das lässt sich nicht rückgängig machen.")}
          </p>
          {error && <Notice tone="error">{t(error)}</Notice>}
        </Modal>
      )}
    </div>
  );
}
