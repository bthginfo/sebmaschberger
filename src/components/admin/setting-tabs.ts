// The areas of „Einstellungen“. The workspace frame lists them in its search without loading the settings themselves.
export const settingTabs = [
  { id: "general", title: "Allgemein" },
  { id: "app", title: "App & Benachrichtigungen" },
  { id: "contact", title: "Kontakt & Öffnungszeiten" },
  { id: "navigation", title: "Navigation & Fußbereich" },
  { id: "design", title: "Gestaltung" },
  { id: "privacy", title: "Cookies & Statistik" },
  { id: "email", title: "E-Mail-Versand" },
  { id: "security", title: "Zugang" },
] as const;
export type SettingTab = (typeof settingTabs)[number]["id"];
