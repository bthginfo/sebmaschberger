"use client";

import { useCallback, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import dynamic from "next/dynamic";
import {
  ADMIN_LANGUAGE_COOKIE,
  adminPageTitle,
  interpolateAdminMessage,
  type AdminLanguage,
  type AdminMessageValues,
} from "@/lib/admin-i18n/locale";
import { englishCatalogue, englishText, useEnglishCatalogue } from "@/lib/admin-i18n/catalogue";
import { AdminLanguageContext } from "./admin-language";

// German is the language of the source texts. The English dictionary (about 120 kB compressed) is a file of its own
// and is requested only while the CMS is shown in English.
const english = englishCatalogue(() =>
  import("@/lib/admin-i18n/workspace.en").then(module => module.adminWorkspaceEnglish),
);

/**
 * Rendered on the server for a page that starts in English: Next.js then names the dictionary's file in the document,
 * so the browser fetches it next to the application code instead of after it. It shows nothing, and a failed download
 * is handled by the provider (German texts, the language switch offers another try).
 */
const EnglishPreload = dynamic(
  () =>
    import("@/lib/admin-i18n/workspace.en").then(
      () => () => null,
      () => () => null,
    ),
  { ssr: true },
);

export function AdminLanguageProvider({
  initialWorkspaceLanguage,
  initialPreferredLanguage,
  children,
  scope = "admin",
}: {
  initialWorkspaceLanguage: AdminLanguage;
  initialPreferredLanguage?: AdminLanguage;
  children: ReactNode;
  scope?: "admin" | "members";
}) {
  const [workspaceLanguage, setWorkspaceLanguageNow] = useState(initialWorkspaceLanguage);
  const [preferredLanguage, setPreferredLanguage] = useState(initialPreferredLanguage);
  const [, setAttempt] = useState(0);
  // A change to English is a transition: the current screen stays in place until the dictionary has arrived.
  const [languagePending, startLanguageChange] = useTransition();
  const requested = preferredLanguage ?? workspaceLanguage;
  const dictionaries = useEnglishCatalogue(english, requested);
  const languageUnavailable = requested === "en" && !dictionaries;
  const language: AdminLanguage = languageUnavailable ? "de" : requested;
  const updatePreference = useCallback(
    (nextLanguage?: AdminLanguage) => {
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${ADMIN_LANGUAGE_COOKIE}=${nextLanguage ?? ""}; Path=/${scope}; Max-Age=${nextLanguage ? 31536000 : 0}; SameSite=Lax${secure}`;
      // Choosing English again after a failed download asks for the dictionary once more.
      english.retry();
      startLanguageChange(() => {
        setPreferredLanguage(nextLanguage);
        setAttempt(count => count + 1);
      });
    },
    [scope],
  );
  const setWorkspaceLanguage = useCallback(
    (nextLanguage: AdminLanguage) => startLanguageChange(() => setWorkspaceLanguageNow(nextLanguage)),
    [],
  );
  const resetLanguage = useCallback(() => updatePreference(), [updatePreference]);

  useEffect(() => {
    document.documentElement.lang = language;
    if (scope === "admin") document.title = adminPageTitle(window.location.pathname, language);
  }, [language, scope]);

  const t = useCallback(
    (message: string, values?: AdminMessageValues) =>
      interpolateAdminMessage(englishText(dictionaries, message) ?? message, values),
    [dictionaries],
  );
  const context = useMemo(
    () => ({
      language,
      workspaceLanguage,
      setLanguage: updatePreference,
      setWorkspaceLanguage,
      resetLanguage,
      t,
      hasProvider: true,
      hasLanguagePreference: preferredLanguage !== undefined,
      languagePending,
      languageUnavailable,
    }),
    [
      language,
      workspaceLanguage,
      updatePreference,
      setWorkspaceLanguage,
      resetLanguage,
      t,
      preferredLanguage,
      languagePending,
      languageUnavailable,
    ],
  );

  return (
    <AdminLanguageContext.Provider value={context}>
      {language === "en" && <EnglishPreload />}
      {children}
    </AdminLanguageContext.Provider>
  );
}
