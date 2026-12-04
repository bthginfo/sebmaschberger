"use client";

// Texts of the Flyer Studio. German source texts are the keys (as everywhere in the CMS); the English dictionary sits
// in its own file so it loads with the studio's chunk only, not with every CMS page.

import { useCallback } from "react";
import { useAdminLanguage } from "../admin-language";
import { interpolateAdminMessage, type AdminLanguage, type AdminMessageValues } from "@/lib/admin-i18n/locale";
import { adminFlyerEnglish } from "@/lib/admin-i18n/flyers.en";

export type FlyerText = (message: string, values?: AdminMessageValues) => string;

export function flyerText(language: AdminLanguage, fallback: FlyerText = interpolateAdminMessage): FlyerText {
  return (message, values) => language === "en" && Object.hasOwn(adminFlyerEnglish, message) ? interpolateAdminMessage(adminFlyerEnglish[message], values) : fallback(message, values);
}

export function useFlyerText() {
  const { language, t: adminText } = useAdminLanguage();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useCallback<FlyerText>(flyerText(language, adminText), [language, adminText]);
  const locale = language === "en" ? "en-GB" : "de-DE";
  /** Numbers with at most one decimal in the CMS language ("2,5" / "2.5"). */
  const number = useCallback((value: number, digits = 1) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value), [locale]);
  return { t, language, locale, number };
}
