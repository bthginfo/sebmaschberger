"use client";

// Texts of the Presentation Studio in the CMS. German source texts are the keys (as everywhere in the CMS). The English
// dictionary sits in its own file and is requested when the studio is shown in English, not at all in German.

import { useCallback } from "react";
import { useAdminLanguage } from "../admin-language";
import { interpolateAdminMessage, type AdminMessageValues } from "@/lib/admin-i18n/locale";
import { englishCatalogue, englishText, useEnglishCatalogue } from "@/lib/admin-i18n/catalogue";

export type PresentationText = (message: string, values?: AdminMessageValues) => string;

const english = englishCatalogue(() =>
  import("@/lib/admin-i18n/presentations.en").then(module => [module.adminPresentationEnglish]),
);

export function usePresentationText() {
  const { language, t: adminText } = useAdminLanguage();
  // Suspends once while the dictionary is fetched; the studio's loading state covers that moment.
  const dictionaries = useEnglishCatalogue(english, language);
  const t = useCallback<PresentationText>(
    (message, values) => {
      const text = englishText(dictionaries, message);
      return text === undefined ? adminText(message, values) : interpolateAdminMessage(text, values);
    },
    [dictionaries, adminText],
  );
  const locale = language === "en" ? "en-GB" : "de-DE";
  const when = useCallback(
    (value: string) => {
      const date = new Date(value);
      const minutes = Math.round((Date.now() - date.getTime()) / 60000);
      if (minutes < 1) return t("gerade eben");
      if (minutes < 60) return t("vor {n} Min.", { n: minutes });
      return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
    },
    [locale, t],
  );
  return { t, language, locale, when };
}
