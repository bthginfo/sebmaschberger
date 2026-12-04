"use client";

// Texts of the Presentation Studio in the CMS. German source texts are the keys (as everywhere in the CMS); the English
// dictionary sits in its own file so it loads with the studio's chunk only.

import { useCallback } from "react";
import { useAdminLanguage } from "../admin-language";
import { interpolateAdminMessage, type AdminLanguage, type AdminMessageValues } from "@/lib/admin-i18n/locale";
import { adminPresentationEnglish } from "@/lib/admin-i18n/presentations.en";

export type PresentationText = (message: string, values?: AdminMessageValues) => string;

export function presentationText(language: AdminLanguage, fallback: PresentationText = interpolateAdminMessage): PresentationText {
  return (message, values) => language === "en" && Object.hasOwn(adminPresentationEnglish, message) ? interpolateAdminMessage(adminPresentationEnglish[message], values) : fallback(message, values);
}

export function usePresentationText() {
  const { language, t: adminText } = useAdminLanguage();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useCallback<PresentationText>(presentationText(language, adminText), [language, adminText]);
  const locale = language === "en" ? "en-GB" : "de-DE";
  const when = useCallback((value: string) => {
    const date = new Date(value);
    const minutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return t("gerade eben");
    if (minutes < 60) return t("vor {n} Min.", { n: minutes });
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }, [locale, t]);
  return { t, language, locale, when };
}
