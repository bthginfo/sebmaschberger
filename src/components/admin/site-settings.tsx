"use client";

import { SettingsAreaNav } from "./settings-area-nav";
import { SecondFactorForm } from "./second-factor";
import { useEffect, useState } from "react";
import type { MediaAsset, SiteConfig, SiteSettings } from "@/lib/types";
import type { MediaActions } from "./media-manager";
import { DefaultShareImageSetting } from "./share-fields";
import {
  Button,
  Check,
  Eye,
  EyeOff,
  Field,
  IconButton,
  Input,
  Mail,
  Notice,
  Plus,
  Select,
  ShieldCheck,
  Toggle,
  Trash2,
  api,
  errorMessage,
} from "./admin-ui";
import { emptyMenu } from "@/lib/restaurant-menu/model";
import { emptyReservationSettings } from "@/lib/reservations/model";
import { CommerceModuleSettings } from "./commerce-module-settings";
import { ThemeEditor } from "./theme-editor";
import { ConsentSettings } from "./consent-settings";
import { LocalizedNavigationEditor } from "./localized-navigation-editor";
import { useAdminLanguage } from "@/components/admin/admin-language";
import { DEFAULT_ADMIN_LANGUAGE } from "@/lib/admin-i18n/locale";
import { WorkspaceAppSettings } from "@/components/workspace-app/workspace-app-settings";
import { BrandIconSettings } from "./brand-icon-settings";
import { CmsSchemeSetting } from "./cms-scheme";
import { Palette } from "lucide-react";

import { settingTabs, type SettingTab } from "./setting-tabs";

export { settingTabs, type SettingTab };
const ownerSettingTabs = new Set<SettingTab>(["app", "email", "security"]);

export function SiteSettingsPanel({
  onOpenDesign,
  initialTab = "general",
  onOpenCommerce,
  onOpenDocuments,
  contentOnly = false,
  savedPublishingEnabled = false,
  savedAiEnabled = false,
  savedSocialEnabled = false,
  savedFlyerEnabled = false,
  savedPresentationEnabled = false,
  savedClubManagementEnabled = false,
  onExport,
  config,
  settings,
  onConfigChange,
  onSaveConfig,
  configDirty,
  configBusy,
  onSaveSettings,
  onDirtyChange,
  onStartTour,
  media,
  onUpload,
}: {
  media?: MediaAsset[];
  onUpload?: MediaActions["onUpload"];
  onOpenDesign?: () => void;
  initialTab?: SettingTab;
  onOpenCommerce?: () => void;
  onOpenDocuments?: () => void;
  contentOnly?: boolean;
  savedPublishingEnabled?: boolean;
  savedAiEnabled?: boolean;
  savedSocialEnabled?: boolean;
  savedFlyerEnabled?: boolean;
  savedPresentationEnabled?: boolean;
  savedClubManagementEnabled?: boolean;
  onExport?: () => void;
  config: SiteConfig;
  settings: SiteSettings;
  onConfigChange: (config: SiteConfig) => void;
  onSaveConfig: () => Promise<void>;
  configDirty: boolean;
  configBusy: boolean;
  onSaveSettings: (settings: SiteSettings) => Promise<SiteSettings>;
  onDirtyChange: (dirty: boolean) => void;
  onStartTour?: () => void;
}) {
  const { t, language, hasLanguagePreference, resetLanguage } = useAdminLanguage();
  const [tab, setTab] = useState<SettingTab>(initialTab);
  const [local, setLocal] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");
  const [testResult, setTestResult] = useState("");
  const [smtpPasswordVisible, setSmtpPasswordVisible] = useState(false);
  useEffect(() => {
    setLocal(settings);
  }, [settings]);
  useEffect(() => {
    function select(value: unknown) {
      const item = settingTabs.find(entry => entry.id === value);
      if (item && (!contentOnly || !ownerSettingTabs.has(item.id))) setTab(item.id);
    }
    const onTourSettings = (event: Event) => select((event as CustomEvent).detail);
    select(document.querySelector<HTMLElement>(".cms-app")?.dataset.tourSettings);
    window.addEventListener("hp:tour-settings", onTourSettings);
    return () => window.removeEventListener("hp:tour-settings", onTourSettings);
  }, [contentOnly]);
  const settingsDirty = JSON.stringify(local) !== JSON.stringify(settings);
  const hasDraftFields = !ownerSettingTabs.has(tab);
  const clubDraftEnabled = config.modules?.clubManagement?.enabled === true;
  useEffect(() => {
    onDirtyChange(settingsDirty);
    return () => onDirtyChange(false);
  }, [settingsDirty, onDirtyChange]);
  function field<K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) {
    onConfigChange({ ...config, [key]: value });
  }
  async function saveSettings() {
    setError("");
    setBusy(true);
    try {
      if (local.siteUrl && !/^https?:\/\//.test(local.siteUrl))
        throw new Error("Bitte geben Sie die vollständige Website-Adresse mit https:// an.");
      if (!Number.isInteger(local.retentionDays) || local.retentionDays < 7 || local.retentionDays > 3650)
        throw new Error("Bitte wählen Sie für die Aufbewahrung der Anfragen 7 bis 3650 Tage.");
      const next = await onSaveSettings(local);
      setLocal(next);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function testEmail() {
    setTesting(true);
    setError("");
    setTestResult("");
    try {
      const result = await api<{ ok: boolean; message: string }>("/api/admin/settings/test", {
        method: "POST",
        body: JSON.stringify({ to: settings.smtp.to }),
      });
      setTestResult(result.message || "Die Test-E-Mail wurde versendet.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setTesting(false);
    }
  }
  return (
    <div className="cms-page cms-settings-page">
      <div className="cms-page-heading">
        <div>
          <h1>{t("Einstellungen")}</h1>
          <p>{t("Kontaktdaten, Gestaltung und die Verbindungen Ihrer Website.")}</p>
        </div>
      </div>
      <div className="cms-settings-layout">
        <SettingsAreaNav
          areas={settingTabs.filter(item => !contentOnly || !ownerSettingTabs.has(item.id))}
          active={tab}
          onSelect={id => {
            setTab(id);
            setError("");
            setTestResult("");
          }}
          translate={t}
        />
        <div className="cms-settings-main">
          {tab === "app" && !contentOnly && (
            <>
              <SettingsHeader title={t("App & Benachrichtigungen")}>
                {t("Darstellung, Installation und Browser-Benachrichtigungen für dieses Gerät.")}
              </SettingsHeader>
              <CmsSchemeSetting />
              <div className="cms-workspace-app-settings">
                <WorkspaceAppSettings scope="cms" language={language} onRestartTour={onStartTour} />
              </div>
              <BrandIconSettings language={language} showMember={savedClubManagementEnabled} />
            </>
          )}
          {tab === "general" && (
            <>
              <SettingsHeader title={t("Allgemein")}>
                {t(
                  "Name und Adresse Ihrer Website. Änderungen an den Website-Inhalten werden zunächst als Entwurf gespeichert.",
                )}
              </SettingsHeader>
              <div className="cms-form-section">
                <h3>{t("Unternehmen")}</h3>
                <Field label={t("Name der Website")}>
                  <Input value={config.name} onChange={event => field("name", event.target.value)} />
                </Field>
                <Field label={t("Vollständiger Unternehmensname")}>
                  <Input value={config.legalName} onChange={event => field("legalName", event.target.value)} />
                </Field>
                <Field label={t("Zusatzzeile")}>
                  <Input value={config.tagline} onChange={event => field("tagline", event.target.value)} />
                </Field>
              </div>
              {media && onUpload && (
                <DefaultShareImageSetting
                  value={config.seo?.shareImage}
                  onChange={shareImage => field("seo", shareImage ? { ...config.seo, shareImage } : undefined)}
                  media={media}
                  onUpload={onUpload}
                />
              )}
              <div className="cms-form-section">
                <h3>{t("Spracheinstellungen")}</h3>
                <Field
                  label={t("Standardsprache der Website")}
                  hint={t("Gilt für die Startseite nach der nächsten Veröffentlichung.")}
                >
                  <Select
                    value={config.defaultWebsiteLanguage ?? "en"}
                    onChange={event => field("defaultWebsiteLanguage", event.target.value === "de" ? "de" : "en")}
                  >
                    <option value="en" lang="en">
                      English
                    </option>
                    <option value="de" lang="de">
                      Deutsch
                    </option>
                  </Select>
                </Field>
                <Field
                  label={t("Standardsprache des CMS")}
                  hint={t("Gilt nach dem Speichern in Browsern ohne eigene Sprachauswahl.")}
                >
                  <Select
                    value={config.defaultAdminLanguage ?? DEFAULT_ADMIN_LANGUAGE}
                    onChange={event => field("defaultAdminLanguage", event.target.value === "de" ? "de" : "en")}
                  >
                    <option value="en" lang="en">
                      English
                    </option>
                    <option value="de" lang="de">
                      Deutsch
                    </option>
                  </Select>
                </Field>
                {hasLanguagePreference && (
                  <Button onClick={resetLanguage}>{t("CMS-Standardsprache für diesen Browser verwenden")}</Button>
                )}
              </div>
              {!contentOnly && (
                <div className="cms-form-section">
                  <h3>{t("Gastronomie")}</h3>
                  <Toggle
                    label={t("Speisen & Getränke aktivieren")}
                    checked={config.modules?.restaurantMenu?.enabled === true}
                    onChange={enabled =>
                      field("modules", {
                        ...config.modules,
                        restaurantMenu: { ...(config.modules?.restaurantMenu ?? emptyMenu), enabled },
                      })
                    }
                    hint={t("Schaltet den Kartenbereich und Kartenabschnitte für die Website frei.")}
                  />
                  <Toggle
                    label={t("Reservierungen aktivieren")}
                    checked={config.modules?.reservations?.enabled === true}
                    onChange={enabled =>
                      field("modules", {
                        ...config.modules,
                        reservations: { settings: emptyReservationSettings, ...config.modules?.reservations, enabled },
                      })
                    }
                    hint={t("Tische und Buchungszeiten pflegen Sie im Bereich Reservierungen.")}
                  />
                </div>
              )}
              {!contentOnly && (
                <div className="cms-form-section">
                  <h3>{t("Interaktive 3D-Scroll-Stories")}</h3>
                  <Toggle
                    label={t("3D-Scroll-Stories aktivieren")}
                    checked={config.modules?.scroll3d?.enabled === true}
                    onChange={enabled => field("modules", { ...config.modules, scroll3d: { enabled } })}
                    hint={t(
                      "Stellt den 3D-Abschnitt in der Bibliothek bereit. Speichern und veröffentlichen Sie die gewünschten Seiten im CMS.",
                    )}
                  />
                </div>
              )}
              {!contentOnly && (
                <div className="cms-form-section">
                  <h3>Coach Studio</h3>
                  <Toggle
                    label={t("Coach Studio aktivieren")}
                    checked={config.modules?.coachStudio?.enabled === true}
                    onChange={enabled => field("modules", { ...config.modules, coachStudio: { enabled } })}
                    hint={t(
                      "Private Rugby-Taktiktafel für Trainingspläne, Animation und Freigabelinks. Speichern Sie den Entwurf, um die Änderung zu übernehmen.",
                    )}
                  />
                </div>
              )}
              {!contentOnly && (
                <div className="cms-form-section">
                  <h3>{t("Vereinsverwaltung")}</h3>
                  <p>{t("Verwalten Sie Teams, Mitglieder, Trainings und Spiele in einem geschützten Bereich.")}</p>
                  <Toggle
                    label={t("Vereinsverwaltung aktivieren")}
                    checked={clubDraftEnabled}
                    onChange={enabled =>
                      field("modules", {
                        ...config.modules,
                        clubManagement: { ...config.modules?.clubManagement, enabled },
                      })
                    }
                    hint={t("Die Vereinsverwaltung wird beim Speichern des Entwurfs im Hauptmenü verfügbar.")}
                  />
                  {clubDraftEnabled && (
                    <Field
                      label={t("Zeitzone für öffentliche Spieltermine")}
                      hint={t(
                        "Verwenden Sie eine IANA-Zeitzone wie Europe/Berlin oder Europe/London. Ohne Angabe gilt Europe/Berlin.",
                      )}
                    >
                      <Input
                        value={config.modules?.clubManagement?.timeZone ?? ""}
                        placeholder="Europe/Berlin"
                        maxLength={100}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        onChange={event =>
                          field("modules", {
                            ...config.modules,
                            clubManagement: {
                              ...config.modules?.clubManagement,
                              enabled: true,
                              timeZone: event.target.value || undefined,
                            },
                          })
                        }
                      />
                    </Field>
                  )}
                  {clubDraftEnabled !== savedClubManagementEnabled && (
                    <Notice>
                      {t(
                        "Speichern Sie den Entwurf, um die Änderung zu übernehmen. Eine Veröffentlichung der Website ist dafür nicht nötig.",
                      )}
                    </Notice>
                  )}
                </div>
              )}
              {!contentOnly && (
                <div className="cms-form-section">
                  <h3>{t("Termine")}</h3>
                  <Toggle
                    label={t("Terminbuchung im Kontaktbereich anzeigen")}
                    checked={config.modules?.consultations?.enabled === true}
                    onChange={enabled => field("modules", { ...config.modules, consultations: { enabled } })}
                    hint={t("Speichern und veröffentlichen. Freie Zeitfenster und Buchungen finden Sie unter Termine.")}
                  />
                </div>
              )}
              {!contentOnly && (
                <CommerceModuleSettings config={config} onChange={onConfigChange} onOpen={onOpenCommerce} />
              )}
              {!contentOnly && (
                <>
                  <div className="cms-form-section">
                    <h3>{t("Projektfreigaben")}</h3>
                    <Toggle
                      label={t("Angebote und Termine aus Anfragen vorbereiten")}
                      checked={config.modules?.proposals?.enabled === true}
                      onChange={enabled => field("modules", { ...config.modules, proposals: { enabled } })}
                      hint={t(
                        "Entwurf speichern, um Freigabelinks im Anfragepostfach vorzubereiten. Offene Links bleiben bis zum Ablauf oder Zurückziehen erreichbar.",
                      )}
                    />
                  </div>
                  <div className="cms-form-section">
                    <h3>{t("Social-Studio")}</h3>
                    <p>
                      {t(
                        "Gestalten Sie Beiträge und kurze Reels mit eigenen Bildern, Texten und Ihrer Marke. Ihre Entwürfe bleiben im geschützten CMS.",
                      )}
                    </p>
                    <Toggle
                      label={t("Social-Studio aktivieren")}
                      checked={config.modules?.socialStudio?.enabled === true}
                      onChange={enabled =>
                        field("modules", {
                          ...config.modules,
                          socialStudio: { enabled },
                          ...(!enabled ? { socialPublishing: { enabled: false } } : {}),
                        })
                      }
                      hint={t(
                        "Das Modul verbindet keine Social-Media-Konten und veröffentlicht keine Beiträge automatisch.",
                      )}
                    />
                    <Notice>
                      {(config.modules?.socialStudio?.enabled === true) !== savedSocialEnabled
                        ? t(
                            "Speichern Sie den Entwurf, um die Änderung zu übernehmen. Eine Veröffentlichung der Website ist dafür nicht nötig.",
                          )
                        : savedSocialEnabled
                          ? t("Das Social-Studio steht im Hauptmenü bereit.")
                          : t("Das Modul ist ausgeschaltet.")}
                    </Notice>
                  </div>
                  <div className="cms-form-section">
                    <h3>Flyer Studio</h3>
                    <p>
                      {t(
                        "Flyer, Falzflyer, Postkarten und Aushänge mit Ihren Farben, Schriften, Ihrem Logo und Ihren Kontaktdaten gestalten und als druckfertiges PDF laden.",
                      )}
                    </p>
                    <Toggle
                      label={t("Flyer Studio aktivieren")}
                      checked={config.modules?.flyerStudio?.enabled === true}
                      onChange={enabled => field("modules", { ...config.modules, flyerStudio: { enabled } })}
                      hint={t(
                        "Entwürfe bleiben im geschützten CMS. Bilder kommen aus der Medienbibliothek; das PDF entsteht im Browser.",
                      )}
                    />
                    <Notice>
                      {(config.modules?.flyerStudio?.enabled === true) !== savedFlyerEnabled
                        ? t(
                            "Speichern Sie den Entwurf, um die Änderung zu übernehmen. Eine Veröffentlichung der Website ist dafür nicht nötig.",
                          )
                        : savedFlyerEnabled
                          ? t("Das Flyer Studio steht im Hauptmenü unter „Tagesgeschäft“ bereit.")
                          : t("Das Modul ist ausgeschaltet.")}
                    </Notice>
                  </div>
                  <div className="cms-form-section" data-module="presentation-studio">
                    <h3>{t("Präsentations-Studio")}</h3>
                    <p>
                      {t(
                        "Präsentationen im Look Ihrer Website online erstellen, gemeinsam bearbeiten, kommentieren, teilen und als PDF, PowerPoint oder Offline-Datei laden. Mit KI über „Mit KI erstellen“ oder den MCP-Zugang.",
                      )}
                    </p>
                    <Toggle
                      label={t("Präsentations-Studio aktivieren")}
                      checked={config.modules?.presentationStudio?.enabled === true}
                      onChange={enabled => field("modules", { ...config.modules, presentationStudio: { enabled } })}
                      hint={t(
                        "Präsentationen, Bilder und Kommentare bleiben privat im CMS. Farben, Schriften und Logo kommen aus dem Design.",
                      )}
                    />
                    <Notice>
                      {(config.modules?.presentationStudio?.enabled === true) !== savedPresentationEnabled
                        ? t(
                            "Speichern Sie den Entwurf, um die Änderung zu übernehmen. Eine Veröffentlichung der Website ist dafür nicht nötig.",
                          )
                        : savedPresentationEnabled
                          ? t("„Präsentationen“ steht im Hauptmenü unter „Tagesgeschäft“ bereit.")
                          : t("Das Modul ist ausgeschaltet.")}
                    </Notice>
                  </div>
                  <div className="cms-form-section">
                    <h3>{t("Post-Planer")}</h3>
                    <p>
                      {t(
                        "Gespeicherte Social-Entwürfe mit Datum, Caption und freigegebenen Medien planen. Instagram, Facebook-Seiten, Threads, LinkedIn, Pinterest, YouTube und Bluesky können nach Einrichtung und Ihrer Freigabe automatisch senden. TikTok übergibt Videos zum Termin an die Inbox; Sie veröffentlichen sie anschließend in TikTok.",
                      )}
                    </p>
                    <Toggle
                      label={t("Post-Planer aktivieren")}
                      checked={config.modules?.socialPublishing?.enabled === true}
                      onChange={enabled =>
                        field("modules", {
                          ...config.modules,
                          ...(enabled ? { socialStudio: { enabled: true } } : {}),
                          socialPublishing: { enabled },
                        })
                      }
                      hint={t(
                        "Der Planer benötigt das Social-Studio und aktiviert es bei Bedarf mit. Konten und Zugangsdaten bleiben privat.",
                      )}
                    />
                    <Notice>
                      {(config.modules?.socialPublishing?.enabled === true) !== savedPublishingEnabled
                        ? t(
                            "Entwurf speichern, um die Freigabe zu übernehmen. Beim Ausschalten werden bisherige Veröffentlichungsfreigaben ungültig. Nach dem Einschalten muss jeder betroffene Beitrag erneut bestätigt werden.",
                          )
                        : savedPublishingEnabled
                          ? t(
                              "Der Post-Planer steht im Hauptmenü bereit. Ohne Anbieter- und Queue-Einrichtung bleibt er im Planungsmodus.",
                            )
                          : t(
                              "Der Post-Planer ist ausgeschaltet. Es werden keine Planungen oder Kontozugänge geladen.",
                            )}
                    </Notice>
                  </div>
                  <div className="cms-form-section">
                    <h3>{t("KI-Assistent")}</h3>
                    <p>
                      {t(
                        "Texte klarer formulieren, Post-Entwürfe vorbereiten und Ideen sammeln. Sie prüfen jeden Vorschlag, bevor Sie ihn in Ihren Entwurf übernehmen.",
                      )}
                    </p>
                    <Toggle
                      label={t("KI-Assistenten aktivieren")}
                      checked={config.modules?.aiAssistant?.enabled === true}
                      onChange={enabled => field("modules", { ...config.modules, aiAssistant: { enabled } })}
                      hint={t(
                        "Echte Vorschläge erfordern einen eigenen, serverseitig eingerichteten KI-Anbieter. Zugangsschlüssel werden hier nicht gespeichert.",
                      )}
                    />
                    <Notice>
                      {(config.modules?.aiAssistant?.enabled === true) !== savedAiEnabled
                        ? t(
                            "Speichern Sie den Entwurf, um die private Freigabe zu übernehmen. Die Website muss dafür nicht veröffentlicht werden.",
                          )
                        : savedAiEnabled
                          ? t(
                              "Der Assistent steht im Seiteneditor bereit. Ohne eingerichteten Anbieter zeigt er den Einrichtungsstatus.",
                            )
                          : t("Der Assistent ist ausgeschaltet.")}
                    </Notice>
                  </div>
                  <div className="cms-form-section">
                    <h3>{t("Website-Adresse")}</h3>
                    <Field
                      label={t("Öffentliche Website-Adresse")}
                      hint={t(
                        "Für kanonische URLs, strukturierte Daten und Suchmaschinen. Nach dem Verbinden der Domain auf Ihre endgültige HTTPS-Adresse setzen.",
                      )}
                    >
                      <Input
                        type="url"
                        value={local.siteUrl}
                        placeholder="https://www.example.org"
                        onChange={event => setLocal({ ...local, siteUrl: event.target.value })}
                      />
                    </Field>
                    <Button onClick={() => void saveSettings()} busy={busy} disabled={!settingsDirty}>
                      {t("Technische Einstellungen speichern")}
                    </Button>
                  </div>
                  <div className="cms-form-section">
                    <h3>{t("Datenspeicherung")}</h3>
                    <div className="cms-setting-facts">
                      <div>
                        <span>{t("Datenbank")}</span>
                        <strong>{settings.databaseRegion || t("Noch nicht verbunden")}</strong>
                      </div>
                      <div>
                        <span>{t("Medienspeicher")}</span>
                        <strong>{settings.storageRegion || t("Noch nicht verbunden")}</strong>
                      </div>
                    </div>
                    <Field
                      label={t("Anfragen aufbewahren (Tage)")}
                      hint={t(
                        "Anfragen werden nach dieser Frist automatisch gelöscht. Stimmen Sie die Frist mit den internen Abläufen Ihres Unternehmens ab.",
                      )}
                    >
                      <Input
                        type="number"
                        min="7"
                        max="3650"
                        value={local.retentionDays}
                        onChange={event => setLocal({ ...local, retentionDays: Number(event.target.value) })}
                      />
                    </Field>
                    <Button onClick={() => void saveSettings()} busy={busy} disabled={!settingsDirty}>
                      {t("Aufbewahrung speichern")}
                    </Button>
                  </div>
                </>
              )}
              <div className="cms-form-section">
                <h3>{t("Inhalte sichern")}</h3>
                <p>
                  {t(
                    "Laden Sie Entwurf und veröffentlichte Inhalte als Datei herunter. Zugangsdaten und Anfragen sind in dieser Sicherung nicht enthalten.",
                  )}
                </p>
                {onExport ? (
                  <Button onClick={onExport}>{t("Sicherung herunterladen")}</Button>
                ) : (
                  <a href="/api/admin/export" className="cms-button" download>
                    {t("Sicherung herunterladen")}
                  </a>
                )}
              </div>
            </>
          )}
          {tab === "contact" && (
            <>
              <SettingsHeader title={t("Kontakt & Öffnungszeiten")}>
                {t(
                  "Diese Angaben erscheinen in den Kontaktbereichen, in der Navigation und im Fußbereich. Sie werden auch für Suchmaschinen bereitgestellt.",
                )}
              </SettingsHeader>
              <div className="cms-form-section">
                <h3>{t("Erreichbarkeit")}</h3>
                <div className="cms-form-grid">
                  <Field label={t("Telefon")}>
                    <Input type="tel" value={config.phone} onChange={event => field("phone", event.target.value)} />
                  </Field>
                  <Field label="Fax">
                    <Input type="tel" value={config.fax} onChange={event => field("fax", event.target.value)} />
                  </Field>
                </div>
                <Field label={t("E-Mail")}>
                  <Input type="email" value={config.email} onChange={event => field("email", event.target.value)} />
                </Field>
                <Field label={t("Straße und Hausnummer")}>
                  <Input value={config.address} onChange={event => field("address", event.target.value)} />
                </Field>
                <div className="cms-form-grid cms-form-grid--postal">
                  <Field label={t("Postleitzahl")}>
                    <Input
                      inputMode="numeric"
                      value={config.postalCode}
                      onChange={event => field("postalCode", event.target.value)}
                    />
                  </Field>
                  <Field label={t("Ort")}>
                    <Input value={config.city} onChange={event => field("city", event.target.value)} />
                  </Field>
                </div>
              </div>
              <div className="cms-form-section">
                <h3>{t("Öffnungszeiten")}</h3>
                <p>{t("Geben Sie Tage und Zeiten in gut lesbarer Form an.")}</p>
                {config.openingHours.map((hours, index) => (
                  <div className="cms-settings-repeater" key={index}>
                    <Field label={t("Tag oder Zeitraum")}>
                      <Input
                        value={hours.day}
                        onChange={event =>
                          field(
                            "openingHours",
                            config.openingHours.map((value, position) =>
                              position === index ? { ...value, day: event.target.value } : value,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Field label={t("Öffnungszeiten")}>
                      <Input
                        value={hours.hours}
                        onChange={event =>
                          field(
                            "openingHours",
                            config.openingHours.map((value, position) =>
                              position === index ? { ...value, hours: event.target.value } : value,
                            ),
                          )
                        }
                      />
                    </Field>
                    <IconButton
                      label={t("Öffnungszeit entfernen")}
                      onClick={() =>
                        field(
                          "openingHours",
                          config.openingHours.filter((_, position) => position !== index),
                        )
                      }
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                ))}
                <Button onClick={() => field("openingHours", [...config.openingHours, { day: "", hours: "" }])}>
                  <Plus size={15} />
                  {t("Zeitraum hinzufügen")}
                </Button>
              </div>
            </>
          )}
          {tab === "navigation" && (
            <>
              <SettingsHeader title={t("Navigation & Fußbereich")}>
                {t(
                  "Bearbeiten Sie alle Menüeinträge, Linkgruppen und Angaben am Seitenende. Wählen Sie Linkziele aus Ihren Seiten und Abschnitten aus.",
                )}
              </SettingsHeader>
              <LocalizedNavigationEditor config={config} onChange={onConfigChange} />
            </>
          )}
          {tab === "design" && (
            <>
              <SettingsHeader title={t("Gestaltung")}>
                {t(
                  "Die Grundeinstellungen gelten für die gesamte Website. Einzelne Abschnitte können eigene Farben und Abstände erhalten.",
                )}
              </SettingsHeader>
              {onOpenDesign && (
                <div className="cms-design-entry">
                  <span className="cms-design-entry-icon" aria-hidden="true">
                    <Palette size={22} />
                  </span>
                  <div>
                    <h3>{t("Farben, Schriften und Stil")}</h3>
                    <p>
                      {t(
                        "Wählen Sie Ihre Markenfarbe, eine Schriftkombination und den Stil Ihrer Website mit Live-Vorschau. Die Verwaltung übernimmt Ihre Markenfarbe automatisch.",
                      )}
                    </p>
                  </div>
                  <Button variant="primary" onClick={onOpenDesign}>
                    {t("Design öffnen")}
                  </Button>
                </div>
              )}
              <details className="cms-details cms-design-advanced" open={!onOpenDesign}>
                <summary>{t("Erweiterte Einstellungen: Farben je Entwurf, Liquid Glass, Schrift und Ecken")}</summary>
                <ThemeEditor config={config} onChange={onConfigChange} />
                <div className="cms-form-section">
                  <h3>{t("Typografie & Form")}</h3>
                  <Field label={t("Grundschrift")}>
                    <Select
                      value={config.theme.font}
                      onChange={event =>
                        field("theme", { ...config.theme, font: event.target.value as SiteConfig["theme"]["font"] })
                      }
                    >
                      <option value="manrope">Manrope</option>
                      <option value="dm-sans">DM Sans</option>
                    </Select>
                  </Field>
                  <Field label={t("Standard-Eckenradius · {0} px", { 0: config.theme.radius })}>
                    <input
                      type="range"
                      className="cms-range"
                      min="0"
                      max="32"
                      step="2"
                      value={config.theme.radius}
                      onChange={event => field("theme", { ...config.theme, radius: Number(event.target.value) })}
                    />
                  </Field>
                </div>
              </details>
            </>
          )}
          {tab === "privacy" && (
            <>
              <SettingsHeader title={t("Cookies & Statistik")}>
                {t("Bannertexte, optionale Skripte und Statistikdienste für die veröffentlichte Website.")}
              </SettingsHeader>
              <ConsentSettings config={config} onChange={onConfigChange} />
              <div className="cms-form-section">
                <h3>Google Analytics</h3>
                <Field
                  label={t("Google Analytics 4 · Mess-ID")}
                  hint={t("Zum Beispiel G-XXXXXXXXXX. Leer lassen, wenn Google Analytics nicht verwendet wird.")}
                >
                  <Input
                    value={config.analytics.googleId}
                    placeholder="G-XXXXXXXXXX"
                    onChange={event => field("analytics", { ...config.analytics, googleId: event.target.value })}
                  />
                </Field>
              </div>
              <div className="cms-form-section">
                <h3>Matomo</h3>
                <Field label={t("Matomo-Server")} hint={t("Vollständige HTTPS-Adresse Ihres eigenen Matomo-Servers.")}>
                  <Input
                    type="url"
                    value={config.analytics.matomoUrl}
                    placeholder="https://statistik.ihre-domain.de"
                    onChange={event => field("analytics", { ...config.analytics, matomoUrl: event.target.value })}
                  />
                </Field>
                <Field label={t("Matomo · Website-ID")}>
                  <Input
                    inputMode="numeric"
                    value={config.analytics.matomoSiteId}
                    onChange={event => field("analytics", { ...config.analytics, matomoSiteId: event.target.value })}
                  />
                </Field>
              </div>
              <Notice>
                {t(
                  "Prüfen Sie nach dem Einrichten eines Statistikdienstes auch die Angaben in Ihrer Datenschutzerklärung.",
                )}
              </Notice>
            </>
          )}
          {tab === "email" && (
            <>
              <SettingsHeader title={t("E-Mail-Versand")}>
                {t(
                  "Kontaktanfragen finden Sie unter „Anfragen“. Wenn Sie den E-Mail-Versand einrichten, erhalten Sie zusätzlich eine Benachrichtigung.",
                )}
              </SettingsHeader>
              <div className="cms-form-section">
                <Toggle
                  label={t("SMTP-Versand aktivieren")}
                  checked={local.smtp.enabled}
                  onChange={enabled => setLocal({ ...local, smtp: { ...local.smtp, enabled } })}
                />
                <div className="cms-form-grid">
                  <Field label={t("SMTP-Server")}>
                    <Input
                      autoComplete="off"
                      value={local.smtp.host}
                      placeholder="smtp.ihre-domain.de"
                      onChange={event => setLocal({ ...local, smtp: { ...local.smtp, host: event.target.value } })}
                    />
                  </Field>
                  <Field label="Port">
                    <Input
                      type="number"
                      min="1"
                      max="65535"
                      value={local.smtp.port}
                      onChange={event =>
                        setLocal({ ...local, smtp: { ...local.smtp, port: Number(event.target.value) } })
                      }
                    />
                  </Field>
                </div>
                <Toggle
                  label={t("Direkte TLS-Verbindung")}
                  checked={local.smtp.secure}
                  onChange={secure => setLocal({ ...local, smtp: { ...local.smtp, secure } })}
                  hint={t("Üblicherweise für Port 465. Bei Port 587 wird STARTTLS verwendet.")}
                />
                <Field label={t("Benutzername")}>
                  <Input
                    autoComplete="off"
                    value={local.smtp.user}
                    onChange={event => setLocal({ ...local, smtp: { ...local.smtp, user: event.target.value } })}
                  />
                </Field>
                <Field
                  label={t("SMTP-Passwort")}
                  hint={
                    settings.smtp.passwordSet
                      ? t("Passwort gespeichert. Leer lassen, um es beizubehalten.")
                      : t("Noch kein Passwort hinterlegt.")
                  }
                >
                  <span className="cms-password">
                    <Input
                      type={smtpPasswordVisible ? "text" : "password"}
                      autoComplete="new-password"
                      value={local.smtp.password || ""}
                      placeholder={
                        settings.smtp.passwordSet ? t("Gespeichertes Passwort beibehalten") : t("SMTP-Passwort")
                      }
                      onChange={event => setLocal({ ...local, smtp: { ...local.smtp, password: event.target.value } })}
                    />
                    <IconButton
                      label={smtpPasswordVisible ? t("SMTP-Passwort verbergen") : t("SMTP-Passwort anzeigen")}
                      onClick={() => setSmtpPasswordVisible(!smtpPasswordVisible)}
                    >
                      {smtpPasswordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </IconButton>
                  </span>
                </Field>
                <Field
                  label={t("Absender-Adresse")}
                  hint={t("Eine für diesen SMTP-Zugang freigegebene E-Mail-Adresse.")}
                >
                  <Input
                    type="email"
                    value={local.smtp.from}
                    onChange={event => setLocal({ ...local, smtp: { ...local.smtp, from: event.target.value } })}
                  />
                </Field>
                <Field label={t("Empfängeradresse für Benachrichtigungen")}>
                  <Input
                    type="email"
                    value={local.smtp.to}
                    onChange={event => setLocal({ ...local, smtp: { ...local.smtp, to: event.target.value } })}
                  />
                </Field>
                <Button variant="primary" busy={busy} disabled={!settingsDirty} onClick={() => void saveSettings()}>
                  {t("E-Mail-Einstellungen speichern")}
                </Button>
              </div>
              <div className="cms-form-section">
                <h3>{t("Logo, Texte und E-Mail-Vorschau")}</h3>
                <p>
                  {t(
                    "Bestellbestätigungen, Rückerstattungen und Kontaktbenachrichtigungen bearbeiten Sie im Vorlagen-Studio. Dort sehen Sie direkt, wie Ihre Nachricht ankommt.",
                  )}
                </p>
                {onOpenDocuments ? (
                  <Button onClick={onOpenDocuments}>{t("Vorlagen mit Live-Vorschau öffnen")}</Button>
                ) : (
                  <a href="/admin/vorlagen">{t("Vorlagen mit Live-Vorschau öffnen")}</a>
                )}
              </div>
              <div className="cms-form-section">
                <h3>{t("Verbindung prüfen")}</h3>
                <p>
                  {t("Mit „Test-E-Mail senden“ senden Sie eine Nachricht an die gespeicherte Empfängeradresse")}
                  {settings.smtp.to ? (
                    <>
                      {" "}
                      <strong>{settings.smtp.to}</strong>
                    </>
                  ) : null}
                  {t(". Prüfen Sie anschließend auch Ihren Spam-Ordner.")}
                </p>
                {settingsDirty && <Notice>{t("Speichern Sie Ihre Änderungen, bevor Sie den Versand testen.")}</Notice>}
                <Button
                  busy={testing}
                  disabled={settingsDirty || !settings.smtp.to || !settings.smtp.host || !settings.smtp.enabled}
                  onClick={() => void testEmail()}
                >
                  <Mail size={16} />
                  {t("Test-E-Mail senden")}
                </Button>
                {testResult && <Notice tone="success">{t(testResult)}</Notice>}
              </div>
            </>
          )}
          {tab === "security" && (
            <>
              <SettingsHeader title={t("Zugang")}>
                {t("Ändern Sie das Passwort für die Website-Verwaltung. Bewahren Sie es an einem sicheren Ort auf.")}
              </SettingsHeader>
              <PasswordForm />
              <SecondFactorForm />
              <div className="cms-form-section">
                <h3>{t("Einführung")}</h3>
                <p>{t("Die Einführung erklärt die wichtigsten Bereiche Schritt für Schritt.")}</p>
                {onStartTour && <Button onClick={onStartTour}>{t("Einführung starten")}</Button>}
              </div>
            </>
          )}
          {error && <Notice tone="error">{t(error)}</Notice>}
          {hasDraftFields && (
            <div className={`cms-settings-save${configDirty ? " cms-settings-save--dirty" : ""}`}>
              <span>
                <strong>
                  {configDirty ? t("Änderungen noch nicht gespeichert") : t("Website-Inhalte gespeichert")}
                </strong>
                <small>{t("Website-Änderungen veröffentlichen Sie unter „Seiten bearbeiten“.")}</small>
              </span>
              <Button
                variant="primary"
                disabled={!configDirty || configBusy}
                busy={configBusy}
                onClick={() => void onSaveConfig()}
              >
                {t("Entwurf speichern")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsHeader({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="cms-settings-section-header">
      <h2>{title}</h2>
      <p>{children}</p>
    </header>
  );
}

function PasswordForm() {
  const { t } = useAdminLanguage();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [agentKeysEnded, setAgentKeysEnded] = useState(0);
  async function save() {
    setError("");
    setSuccess(false);
    if (!currentPassword) {
      setError("Bitte geben Sie Ihr aktuelles Passwort ein.");
      return;
    }
    if (newPassword.length < 12) {
      setError("Das neue Passwort muss mindestens 12 Zeichen enthalten.");
      return;
    }
    if (newPassword !== confirmation) {
      setError("Die neuen Passwörter stimmen nicht überein.");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ agentKeysEnded?: number }>("/api/admin/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setAgentKeysEnded(result?.agentKeysEnded ?? 0);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setSuccess(true);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="cms-form-section"
      data-help="password-form"
      noValidate
      onSubmit={event => {
        event.preventDefault();
        void save();
      }}
    >
      <h3>{t("Passwort ändern")}</h3>
      <Field label={t("Aktuelles Passwort")}>
        <Input
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={event => setCurrentPassword(event.target.value)}
        />
      </Field>
      <Field
        label={t("Neues Passwort")}
        hint={t("Mindestens 12 Zeichen. Eine längere, gut merkbare Wortfolge eignet sich gut.")}
      >
        <Input
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={12}
          value={newPassword}
          onChange={event => setNewPassword(event.target.value)}
        />
      </Field>
      <Field label={t("Neues Passwort wiederholen")}>
        <Input
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={12}
          value={confirmation}
          onChange={event => setConfirmation(event.target.value)}
        />
      </Field>
      <div className="cms-row">
        <Button onClick={() => setVisible(!visible)} variant="quiet">
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          {visible ? t("Passwörter verbergen") : t("Passwörter anzeigen")}
        </Button>
        <Button
          type="submit"
          variant="primary"
          busy={busy}
          disabled={!currentPassword || !newPassword || !confirmation}
        >
          <ShieldCheck size={16} />
          {t("Passwort ändern")}
        </Button>
      </div>
      {error && <Notice tone="error">{t(error)}</Notice>}
      {success && (
        <Notice tone="success">
          <Check size={16} />
          {t("Das Passwort wurde geändert.")}
          {agentKeysEnded > 0
            ? " " +
              t(
                "Alle KI-Verbindungen und API-Schlüssel wurden getrennt. Verbinden Sie Ihre KI bei Bedarf unter „KI & Agenten“ neu.",
              )
            : ""}
        </Notice>
      )}
    </form>
  );
}
