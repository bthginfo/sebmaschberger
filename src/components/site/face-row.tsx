"use client";

import type { CSSProperties, ReactNode } from "react";
import { ArrowUpRight, UserRound } from "lucide-react";
import type { SiteLanguage } from "@/lib/types";
import { FACE_ROW_LIMIT, initials, isPlaceholderPortrait, type FacePerson } from "@/lib/people-and-topics";
import { ContentLink } from "./editable";
import { derivedFrom } from "./derived";

/**
 * Face row (1.55): the people of the team page as overlapping round portraits, beside a link to that page. The people
 * are maintained once, on the team page; the row only shows them (`faceRowPeople` in src/lib/people-and-topics.ts).
 * On phones the portraits stay in one line.
 */
export function FaceRow({
  people,
  href,
  label,
  intro,
  language,
  editable,
}: {
  people: FacePerson[];
  href?: string;
  label: ReactNode;
  intro: ReactNode;
  language: SiteLanguage;
  editable: boolean;
}) {
  const shown = people.slice(0, FACE_ROW_LIMIT);
  const more = people.length - shown.length;
  const names = people.map(person => person.title).join(", ");
  const empty =
    language === "en"
      ? "Portraits appear here as soon as the linked page shows people."
      : "Die Porträts erscheinen, sobald die verlinkte Seite Personen zeigt.";
  return (
    <div className="ws-face-row">
      <div className="ws-face-row-copy">{intro}</div>
      <ContentLink href={href} editField="primaryHref" editable={editable} className="ws-face-row-link">
        {shown.length > 0 && (
          <span
            className="ws-face-row-faces"
            aria-hidden="true"
            style={{ "--face-count": shown.length + (more > 0 ? 1 : 0) } as CSSProperties}
            {...derivedFrom(
              editable,
              "Die Porträts kommen aus den Personen der verlinkten Seite. Dort ändern Sie Namen, Rollen und Fotos.",
            )}
          >
            {shown.map(person =>
              isPlaceholderPortrait(person.image?.src) ? (
                // The starter's portrait placeholder would crop to an empty circle: a figure shows that a photo belongs here.
                <span key={person.id} className="ws-face ws-face-initials">
                  <UserRound size={24} strokeWidth={1.75} />
                </span>
              ) : person.image?.src ? (
                <img
                  key={person.id}
                  className="ws-face"
                  src={person.image.src}
                  srcSet={person.image.srcSet}
                  sizes="64px"
                  alt=""
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: person.image.position }}
                />
              ) : (
                <span key={person.id} className="ws-face ws-face-initials">
                  {initials(person.title)}
                </span>
              ),
            )}
            {more > 0 && <span className="ws-face ws-face-more">+{more}</span>}
          </span>
        )}
        {shown.length === 0 && editable && <span className="ws-face-row-empty">{empty}</span>}
        <span className="ws-face-row-label">
          {label}
          <ArrowUpRight size={18} aria-hidden="true" />
        </span>
        {names && <span className="ws-visual-sr-only">{(language === "en" ? ": " : ": ") + names}</span>}
      </ContentLink>
    </div>
  );
}
