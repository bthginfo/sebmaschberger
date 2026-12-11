"use client";

import { createContext, useContext } from "react";
import { interpolateAdminMessage, type AdminLanguage, type AdminTranslator } from "@/lib/admin-i18n/locale";

type AdminLanguageContextValue = {
  language: AdminLanguage;
  workspaceLanguage: AdminLanguage;
  setLanguage: (language: AdminLanguage) => void;
  setWorkspaceLanguage: (language: AdminLanguage) => void;
  resetLanguage: () => void;
  t: AdminTranslator;
  hasProvider: boolean;
  hasLanguagePreference: boolean;
  /** English was chosen and its dictionary is on the way; the screen stays German until it has arrived. */
  languagePending: boolean;
  /** English is wanted, but its dictionary could not be downloaded: the CMS shows German. */
  languageUnavailable: boolean;
};

export const AdminLanguageContext = createContext<AdminLanguageContextValue | null>(null);
const ignoreLanguageChange = () => {};

export function useAdminLanguage(fallback: AdminLanguage = "de"): AdminLanguageContextValue {
  const current = useContext(AdminLanguageContext);
  return (
    current ?? {
      language: fallback,
      workspaceLanguage: fallback,
      setLanguage: ignoreLanguageChange,
      setWorkspaceLanguage: ignoreLanguageChange,
      resetLanguage: ignoreLanguageChange,
      t: interpolateAdminMessage,
      hasProvider: false,
      hasLanguagePreference: false,
      languagePending: false,
      languageUnavailable: false,
    }
  );
}

export function AdminLanguageSwitch({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { language, setLanguage, hasProvider, languagePending, languageUnavailable } = useAdminLanguage();
  if (!hasProvider) return null;
  // Shown while the CMS still speaks German, to someone who asked for English: in English.
  const unavailable = "English could not be loaded. Check your connection and choose EN again.";
  return (
    <span
      role="group"
      data-help="language-switch"
      aria-label={language === "en" ? "Interface language" : "Oberflächensprache"}
      aria-busy={languagePending || undefined}
      className={["cms-language-switch", compact && "cms-language-switch--compact", className]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        type="button"
        lang="de"
        title="Deutsch"
        aria-pressed={language === "de"}
        onClick={() => setLanguage("de")}
      >
        DE
      </button>
      <button
        type="button"
        lang="en"
        title={languageUnavailable ? unavailable : "English"}
        aria-pressed={language === "en"}
        data-unavailable={languageUnavailable || undefined}
        style={languageUnavailable ? { color: "#b42318" } : undefined}
        onClick={() => setLanguage("en")}
      >
        EN
      </button>
      {languageUnavailable && (
        <span
          role="alert"
          lang="en"
          style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}
        >
          {unavailable}
        </span>
      )}
    </span>
  );
}
