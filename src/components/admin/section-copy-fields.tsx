"use client";

import type { ContactDetailsCopy, Section, SectionContent, TopicSearchCopy } from "@/lib/types";
import { contactDetailsCopy, topicSearchCopy } from "@/lib/people-and-topics";
import { useAdminLanguage } from "./admin-language";
import { sectionCapabilities } from "./section-capabilities";
import { Field, Input } from "./admin-ui";

type Change = <K extends keyof SectionContent>(key: K, value: SectionContent[K]) => void;

/**
 * Texts a section shows besides its content: the labels of the contact details, the search texts of the topic search
 * and the finders, and the summary of a person's details (1.55). An empty field keeps the text the website showed
 * before; the default stands in the field as a hint.
 */
export function SectionCopyFields({ section, base, content }: { section: Section; base: string; content: Change }) {
  const { t } = useAdminLanguage();
  const c = section.content;
  const { derivedPeople, topicSearch } = sectionCapabilities(section.type);
  const search = (key: keyof TopicSearchCopy, value: string) => content("search", clean({ ...c.search, [key]: value }));
  const contact = (key: keyof ContactDetailsCopy, value: string) =>
    content("contactCopy", clean({ ...c.contactCopy, [key]: value }));
  const searchFields = topicSearch
    ? (["label", "placeholder", "allLabel", "resultsLabel", "emptyHeading", "emptyText", "resetLabel"] as const)
    : section.type === "focus-finder"
      ? (["placeholder", "enquiryLabel", "emptyHeading", "emptyText", "contactLabel", "resetLabel"] as const)
      : section.type === "service-explorer"
        ? (["placeholder", "emptyText"] as const)
        : [];
  const finderDefaults: Partial<Record<keyof TopicSearchCopy, string>> =
    section.type === "focus-finder"
      ? {
          placeholder: "Ihr Anliegen oder Stichwort",
          emptyHeading: "Keine passende Leistung gefunden.",
          emptyText: "Schildern Sie uns Ihr Anliegen. Wir besprechen mit Ihnen, ob wir Sie dazu beraten können.",
          resetLabel: "Suche zurücksetzen",
          contactLabel: "Kontakt aufnehmen",
          enquiryLabel: "Anfrage stellen",
        }
      : section.type === "service-explorer"
        ? {
            placeholder: "Leistung suchen",
            emptyText:
              "Zu Ihrer Suche wurde keine Leistung gefunden. Bitte versuchen Sie einen anderen Begriff oder sprechen Sie uns an.",
          }
        : {};
  const topicDefaults = topicSearchCopy({ items: c.items });
  const searchDefault = (key: keyof TopicSearchCopy) =>
    topicSearch
      ? key === "resultsLabel"
        ? "{n} passende Themen"
        : key === "contactLabel" || key === "enquiryLabel"
          ? ""
          : topicDefaults[key]
      : (finderDefaults[key] ?? "");
  const searchLabels: Record<keyof TopicSearchCopy, string> = {
    label: "Beschriftung des Suchfelds",
    placeholder: "Beispiel im Suchfeld",
    allLabel: "Filter für alle Themen",
    resultsLabel: "Anzahl der Treffer",
    emptyHeading: "Keine Treffer: Überschrift",
    emptyText: "Keine Treffer: Text",
    resetLabel: "Suche zurücksetzen",
    contactLabel: "Keine Treffer: Link zum Kontakt",
    enquiryLabel: "Link zur Anfrage je Leistung",
  };
  const contactDefaults = contactDetailsCopy({});
  const contactLabels: Record<keyof ContactDetailsCopy, string> = {
    hoursHeading: "Überschrift der Öffnungszeiten",
    routeLabel: "Link zur Routenplanung",
    faxLabel: "Bezeichnung vor der Faxnummer",
    alternativeText: "Hinweis über dem Formular bei Online-Terminen",
  };
  return (
    <>
      {searchFields.length > 0 && (
        <details className="cms-details">
          <summary>{t("Suchtexte")}</summary>
          <p className="cms-hint">
            {t(
              topicSearch
                ? "Die Suche filtert die Themen dieses Abschnitts direkt im Browser. Suchbegriffe und Synonyme pflegen Sie je Thema."
                : "Leere Felder zeigen den bisherigen Text.",
            )}
          </p>
          {searchFields.map(key => (
            <Field
              key={key}
              label={t(searchLabels[key])}
              hint={key === "resultsLabel" ? t("{n} steht für die Zahl der Treffer.") : undefined}
            >
              <Input
                value={c.search?.[key] || ""}
                placeholder={searchDefault(key)}
                onChange={event => search(key, event.target.value)}
              />
            </Field>
          ))}
        </details>
      )}
      {base === "contact" && (
        <details className="cms-details">
          <summary>{t("Texte der Kontaktangaben")}</summary>
          <p className="cms-hint">
            {t(
              "Telefon, E-Mail, Anschrift und Öffnungszeiten kommen aus den Einstellungen. Hier ändern Sie die Beschriftungen daneben.",
            )}
          </p>
          {(["hoursHeading", "routeLabel", "faxLabel", "alternativeText"] as const).map(key => (
            <Field key={key} label={t(contactLabels[key])}>
              <Input
                value={c.contactCopy?.[key] || ""}
                placeholder={contactDefaults[key]}
                onChange={event => contact(key, event.target.value)}
              />
            </Field>
          ))}
        </details>
      )}
      {base === "team" && (
        <Field
          label={t("Beschriftung der Zusatzangaben")}
          hint={t("Erscheint über der aufklappbaren Liste einer Person, sobald sie weitere Angaben hat.")}
        >
          <Input
            value={c.detailsLabel || ""}
            placeholder="Vita und Qualifikationen"
            onChange={event => content("detailsLabel", event.target.value.trim() ? event.target.value : undefined)}
          />
        </Field>
      )}
      {derivedPeople && (
        <p className="cms-hint">
          {t(
            "Die Porträts kommen aus den Personen der Seite, auf die der Link zeigt, zum Beispiel aus dem Team. Namen, Rollen und Fotos ändern Sie dort; die Gesichterreihe zeigt bis zu sieben Personen und zählt weitere.",
          )}
        </p>
      )}
    </>
  );
}

function clean<T extends Record<string, string | undefined>>(value: T): T | undefined {
  const entries = Object.entries(value).filter(([, text]) => text?.trim());
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}
