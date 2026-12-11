"use client";

import { useState } from "react";
import { useAdminLanguage } from "./admin-language";
import { creatorMediaKitContent } from "@/lib/creator/media-kit.mjs";
import { localeForSlug } from "@/lib/site-languages";
import { isReservedPageSlug, normalizeSlug } from "@/lib/slug";
import { createSection } from "@/lib/section-library";
import type { PageContent } from "@/lib/types";
import { Button, Field, Input, Modal, Notice, Select, newId } from "./admin-ui";

/** "Neue Seite anlegen". With a parent page the address starts below it, for example /leistungen/… */
export function NewPageDialog({
  existing,
  onClose,
  onCreate,
  creator = false,
  parentSlug,
}: {
  creator?: boolean;
  existing: PageContent[];
  onClose: () => void;
  onCreate: (page: PageContent) => void;
  parentSlug?: string;
}) {
  const { t: adminText } = useAdminLanguage();
  const [kit, setKit] = useState(false);
  const prefix = parentSlug ? parentSlug + "/" : "";
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState(prefix);
  const [error, setError] = useState("");
  function create() {
    const path = normalizeSlug(slug);
    if (!title.trim() || !path) {
      setError(adminText("Bitte geben Sie einen Seitennamen und eine Seitenadresse an."));
      return;
    }
    if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(path) || isReservedPageSlug(path)) {
      setError(adminText("Bitte wählen Sie eine andere Seitenadresse mit Buchstaben, Ziffern und Bindestrichen."));
      return;
    }
    if (existing.some(page => page.slug === path)) {
      setError(adminText("Diese Adresse wird bereits verwendet. Bitte wählen Sie eine andere."));
      return;
    }
    const hero = createSection(kit ? "creator-media-kit" : "hero");
    if (kit) {
      hero.content = creatorMediaKitContent();
      hero.name = "Media Kit";
    } else {
      hero.content.heading = title.trim();
      hero.name = "Seitenauftakt";
    }
    onCreate({
      id: newId(),
      title: title.trim(),
      slug: path,
      locale: localeForSlug(path),
      seo: { title: `${title.trim()} | Ihre Website`, description: "", noindex: false },
      sections: [hero],
    });
  }
  return (
    <Modal
      title={adminText("Neue Seite anlegen")}
      description={adminText("Die neue Seite wird als Entwurf angelegt.")}
      dirty={Boolean(title.trim() || slug.trim() !== prefix)}
      onClose={onClose}
      footer={
        <>
          <Button data-dialog-close>{adminText("Abbrechen")}</Button>
          <Button variant="primary" onClick={create}>
            {adminText("Seite anlegen")}
          </Button>
        </>
      }
    >
      {creator && (
        <Field label={adminText("Startlayout")}>
          <Select
            value={kit ? "kit" : "standard"}
            onChange={event => {
              const media = event.target.value === "kit";
              setKit(media);
              if (media && !title) {
                setTitle("Media Kit");
                setSlug("media-kit");
              }
            }}
          >
            <option value="standard">{adminText("Seite mit Auftakt")}</option>
            <option value="kit">{adminText("Media Kit mit Kooperationsformular")}</option>
          </Select>
        </Field>
      )}
      <Field label={adminText("Seitenname")}>
        <Input
          autoFocus
          data-autofocus
          value={title}
          onChange={event => {
            setTitle(event.target.value);
            if (!slug || slug === prefix || slug === prefix + title.toLocaleLowerCase("de").replace(/\s+/g, "-"))
              setSlug(prefix + event.target.value.toLocaleLowerCase("de").replace(/\s+/g, "-"));
          }}
          placeholder={adminText("Zum Beispiel Aktuelles")}
        />
      </Field>
      <Field
        label={adminText("Seitenadresse")}
        hint={adminText(
          "Für Deutsch zum Beispiel /aktuelles, für Englisch /en/news. Die Navigation bearbeiten Sie unter Einstellungen.",
        )}
      >
        <Input value={slug} onChange={event => setSlug(event.target.value)} placeholder="/aktuelles" />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}
