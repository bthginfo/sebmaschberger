"use client";

// Choosing a picture: the website's media library, with an upload that adds the picture to the library (the same
// storage, rules and size limits as everywhere in the CMS), so it can be reused on the website and in other flyers.

import { useMemo, useRef, useState } from "react";
import { Search, Upload } from "lucide-react";
import { isAllowedImageSource } from "@/lib/flyers/schema";
import type { MediaAsset } from "@/lib/types";
import { MEDIA_UPLOAD_TYPES } from "@/lib/media-upload-rules";
import { prepareImageForUpload } from "@/lib/media-upload-prepare";
import { Button, LoaderCircle, Modal, Notice, api, errorMessage } from "../admin-ui";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export interface PickedImage {
  src: string;
  natural: { w: number; h: number };
  name: string;
}

/** Reads the pixel size of an image without a stored size. */
export function naturalSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ w: image.naturalWidth || 1200, h: image.naturalHeight || 800 });
    image.onerror = () => reject(new Error("Das Bild konnte nicht geladen werden."));
    image.src = src;
  });
}

/**
 * Uploads into the media library (stored as WebP of at most 2560 px by the CMS) and returns the new asset. Large photos
 * are reduced in the browser first, with the preparation every upload of the CMS uses (media-upload-prepare.ts), so
 * they stay below the 4 MB limit of the media library. The Flyer Studio takes the formats it always took.
 */
export async function uploadToMediaLibrary(file: File): Promise<MediaAsset> {
  if (!(MEDIA_UPLOAD_TYPES as readonly string[]).includes(file.type))
    throw new Error("Bitte wählen Sie ein JPG-, PNG- oder WebP-Bild.");
  const form = new FormData();
  form.append("file", await prepareImageForUpload(file));
  form.append("alt", "");
  return (await api<{ asset: MediaAsset }>("/api/admin/media", { method: "POST", body: form })).asset;
}

export const usableImages = (media: MediaAsset[]) =>
  media.filter(asset => asset.type.startsWith("image/") && isAllowedImageSource(asset.url));

export async function pickedFromAsset(asset: MediaAsset): Promise<PickedImage> {
  const natural = asset.width && asset.height ? { w: asset.width, h: asset.height } : await naturalSize(asset.url);
  return { src: asset.url, natural, name: asset.alt || asset.name };
}

export function ImagePicker({
  title,
  media,
  onUploaded,
  onPick,
  onClose,
}: {
  title: string;
  media: MediaAsset[];
  onUploaded: (asset: MediaAsset) => void;
  onPick: (image: PickedImage) => void;
  onClose: () => void;
}) {
  const { t } = useFlyerText();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const images = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return usableImages(media).filter(asset =>
      words.every(word => `${asset.name} ${asset.alt}`.toLocaleLowerCase().includes(word)),
    );
  }, [media, query]);

  async function upload(files: FileList | File[]) {
    const file = Array.from(files)[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const asset = await uploadToMediaLibrary(file);
      onUploaded(asset);
      onPick(await pickedFromAsset(asset));
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy(false);
    }
  }
  async function pick(asset: MediaAsset) {
    setBusy(true);
    try {
      onPick(await pickedFromAsset(asset));
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={title}
      description={t(
        "Bilder kommen aus der Medienbibliothek der Website. Für den Druck eignen sich Bilder mit mindestens 1500 Pixeln Breite.",
      )}
      onClose={onClose}
      wide
      busy={busy}
    >
      {error && <Notice tone="error">{error}</Notice>}
      {busy && (
        <p className={styles.progress} role="status">
          <LoaderCircle className="cms-spin" size={18} aria-hidden="true" />
          {t("Bild wird vorbereitet …")}
        </p>
      )}
      <div
        className={styles.drop}
        data-active={drag}
        onDragOver={event => {
          event.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={event => {
          event.preventDefault();
          setDrag(false);
          void upload(event.dataTransfer.files);
        }}
      >
        <Upload size={26} aria-hidden="true" />
        <span>{t("Bild hierher ziehen oder")}</span>
        <Button variant="primary" onClick={() => input.current?.click()} disabled={busy}>
          {t("Bild hochladen")}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={event => {
            if (event.target.files) void upload(event.target.files);
            event.target.value = "";
          }}
        />
        <small>
          {t(
            "JPG, PNG oder WebP. Das Bild wird in die Medienbibliothek aufgenommen und steht danach auch auf der Website zur Verfügung.",
          )}
        </small>
      </div>
      <section className={styles.pickerSection} aria-labelledby="fs-library-title">
        <div className={styles.pickerHead}>
          <h3 id="fs-library-title" className={styles.sectionTitle}>
            {t("Medienbibliothek")}
          </h3>
          {media.length > 8 && (
            <label className={styles.pickerSearch}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                className={styles.input}
                value={query}
                placeholder={t("Bilder suchen")}
                aria-label={t("Bilder suchen")}
                onChange={event => setQuery(event.target.value)}
              />
            </label>
          )}
        </div>
        {images.length ? (
          <div className={styles.imageGrid}>
            {images.map(asset => (
              <button
                key={asset.id}
                type="button"
                className={styles.imageChoice}
                onClick={() => void pick(asset)}
                data-media-id={asset.id}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.url} alt="" loading="lazy" />
                <span>{asset.alt || asset.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.hint}>
            {query ? t("Kein Bild passt zur Suche.") : t("Die Medienbibliothek der Website enthält noch keine Bilder.")}
          </p>
        )}
      </section>
    </Modal>
  );
}
