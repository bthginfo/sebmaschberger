import { z } from "zod";
import type { AnalyticsOutcome } from "./outcome";
import { safeAnalyticsPath } from "./paths";
// Zod-free helpers live in paths.ts so the public analytics client can use them without zod.
export { safeAnalyticsPath, sourceHostname } from "./paths";
export const analyticsSettingsSchema = z
  .object({
    revision: z.number().int().positive(),
    enabled: z.boolean(),
    everEnabled: z.boolean(),
    generation: z.number().int().positive(),
    retentionDays: z.union([z.literal(30), z.literal(90), z.literal(180), z.literal(365)]),
    changedAt: z.string().datetime(),
    secret: z.string().min(40),
    goals: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z0-9-]{1,40}$/),
            label: z.string().trim().min(1).max(80),
            path: z
              .string()
              .regex(/^\/[a-zA-Z0-9/_-]*$/)
              .max(200),
          })
          .strict(),
      )
      .max(12),
  })
  .strict();
export type AnalyticsSettings = z.infer<typeof analyticsSettingsSchema>;
export type AnalyticsPublic = Pick<
  AnalyticsSettings,
  "enabled" | "everEnabled" | "generation" | "retentionDays" | "goals"
>;
export function publicAnalytics(settings: AnalyticsSettings): AnalyticsPublic {
  const { enabled, everEnabled, generation, retentionDays, goals } = settings;
  return { enabled, everEnabled, generation, retentionDays, goals };
}
export const analyticsSettingsInput = z
  .object({
    baseRevision: z.number().int().positive(),
    enabled: z.boolean(),
    retentionDays: analyticsSettingsSchema.shape.retentionDays,
    goals: analyticsSettingsSchema.shape.goals,
  })
  .strict()
  .refine(v => new Set(v.goals.map(g => g.id)).size === v.goals.length, "Zielkennungen dürfen nicht doppelt vorkommen.")
  .refine(
    v => v.goals.every(g => safeAnalyticsPath(g.path) !== null),
    "Ziele müssen öffentliche Seiten sein; private Bereiche werden nicht gemessen.",
  );
const uuid = z.string().uuid();
export const analyticsConsentSchema = z
  .object({
    visitor: uuid,
    session: uuid,
    generation: z.number().int().positive(),
    policy: z.literal("first-party-v1"),
  })
  .strict();
export const analyticsEventSchema = z
  .object({
    token: z.string().min(50).max(1400),
    pageId: uuid,
    path: z.string().min(1).max(300),
    engagedMs: z.number().int().min(0).max(1800000),
    source: z.string().max(120).default(""),
    campaign: z.string().max(100).default(""),
    medium: z.string().max(60).default(""),
    goal: z.string().max(40).optional(),
  })
  .strict();
export type AnalyticsPage = {
  id: string;
  path: string;
  enteredAt: string;
  engagedMs: number;
  goals: string[];
  outcomes?: AnalyticsOutcome[];
};
export type AnalyticsSession = {
  id: string;
  visitor: string;
  startedAt: string;
  updatedAt: string;
  generation: number;
  device: "desktop" | "mobile" | "tablet";
  browser: string;
  country: string;
  source: string;
  campaign: string;
  medium: string;
  pages: AnalyticsPage[];
};
export type AnalyticsFilters = {
  from: string;
  to: string;
  compare: boolean;
  device: string;
  path: string;
  source: string;
  campaign: string;
  country: string;
};
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    v => Number.isFinite(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v,
    "Bitte ein gültiges Datum wählen.",
  );
export const analyticsFiltersSchema = z
  .object({
    from: date,
    to: date,
    compare: z.boolean().default(true),
    device: z.enum(["", "desktop", "mobile", "tablet"]).default(""),
    path: z.string().max(300).default(""),
    source: z.string().max(120).default(""),
    campaign: z.string().max(100).default(""),
    country: z
      .string()
      .regex(/^(?:|[A-Z]{2}|unbekannt)$/)
      .default(""),
  })
  .strict()
  .refine(
    v => v.from <= v.to && Date.parse(v.to) - Date.parse(v.from) <= 365 * 86400000,
    "Bitte einen Zeitraum von höchstens 366 Tagen wählen.",
  );
export function defaultAnalyticsFilters(now = new Date()): AnalyticsFilters {
  return {
    from: new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
    compare: true,
    device: "",
    path: "",
    source: "",
    campaign: "",
    country: "",
  };
}
export function cleanDimension(value: string, max = 100) {
  if (/@|\d{7,}|[a-f0-9]{24,}/i.test(value)) return "";
  return value
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9 _.:/-]/g, "")
    .trim()
    .slice(0, max);
}
export function analyticsPrivacy(settings: AnalyticsPublic, language: "de" | "en" = "de") {
  if (!settings.everEnabled) return null;
  if (language === "en") return analyticsPrivacyEnglish(settings);
  return {
    title: "Freiwillige Webstatistik",
    paragraphs: [
      `${settings.enabled ? "Mit Ihrer freiwilligen Zustimmung zur Kategorie „Statistik“ erfassen wir die Nutzung unserer Website." : "Unsere Webstatistik ist derzeit ausgeschaltet. Aus einer früheren Einwilligung können noch Nutzungsdaten vorliegen."} Die Auswertung umfasst aufgerufene Seiten ohne URL-Parameter, Besuche, aktive Lesezeit, Herkunfts-Domain bzw. bereinigte Kampagnenangaben, Geräteklasse, Browserfamilie und – soweit vom Hosting verfügbar – das Land. Definierte Zielseiten werden als Zielerreichung gezählt. In der geschützten Live-Ansicht fassen wir zusammen, von wie vielen Browsern in den letzten fünf Minuten ein Statistik-Signal eingegangen ist und welche öffentlichen Seiten zuletzt aufgerufen wurden. Dafür nutzen wir die bereits erfassten Seitenaufrufe und Aktivitätssignale. Mit der Einwilligung können bestätigte Formularanfragen, Entscheidungen zu einem Vorschlag und zurückgemeldete Käufe der vorherigen öffentlichen Sitzung zugeordnet werden. Dabei speichern wir nur die Art des Ergebnisses, den Zeitpunkt und eine pseudonyme Kennung für die Dublettenprüfung.`,
      "Rechtsgrundlage sind Ihre Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG. Die Messung beginnt erst nach Ihrer Zustimmung. Im lokalen Browserspeicher liegen eine zufällige Besucherkennung, eine Sitzungskennung und Ihre Auswahl. Die Besucherkennung wird nach spätestens 365 Tagen bei einem erneuten Besuch ersetzt, die Sitzung nach 30 Minuten Inaktivität oder spätestens 24 Stunden erneuert. Für die Auswertung verwenden wir daraus abgeleitete pseudonyme Kennungen. Eine Wiedererkennung über andere Websites oder Geräte findet nicht statt.",
      `Wir speichern keine vollständigen IP-Adressen, vollständigen Referrer, Suchbegriffe, Formularinhalte oder URL-Parameter in der Statistik. Technisch notwendige Hosting-Zugriffsprotokolle sind davon getrennt. Die Statistik liegt in der Datenbank dieser Website bei den im Abschnitt Hosting genannten Dienstleistern. Einzelne Statistik-Sitzungen werden nach ${settings.retentionDays} Tagen gelöscht; ältere Daten werden schon vor dem nächsten Löschlauf nicht mehr ausgewertet.`,
      "Sie können Ihre Einwilligung jederzeit über „Datenschutzeinstellungen“ im Footer ändern oder widerrufen. Danach stoppt die Messung und die Statistikkennungen in diesem Browser werden entfernt. Bereits rechtmäßig erhobene pseudonyme Daten werden nicht rückwirkend einer Person zugeordnet. Bei Fragen zu Auskunft oder Löschung wenden Sie sich an die oben genannte verantwortliche Stelle. Die Auswertung erfasst nur zustimmende Besucher; sie ist keine vollständige Besucherzählung.",
    ],
  };
}

/** The same disclosure for the English privacy page (/en/privacy). */
function analyticsPrivacyEnglish(settings: AnalyticsPublic) {
  return {
    title: "Voluntary website statistics",
    paragraphs: [
      `${settings.enabled ? "With your voluntary consent to the “Statistics” category, we record how our website is used." : "Our website statistics are currently switched off. Usage data from an earlier consent may still exist."} The analysis covers the pages viewed without URL parameters, visits, active reading time, the referring domain or cleaned campaign details, device class, browser family and – where the hosting provides it – the country. Visits to defined goal pages are counted as conversions. In the protected live view we summarise how many browsers sent a statistics signal in the last five minutes and which public pages were viewed most recently. For this we use the page views and activity signals already recorded. With your consent, confirmed form enquiries, decisions on a proposal and reported purchases can be attributed to the preceding public session. We store only the type of result, the time and a pseudonymous identifier for duplicate checks.`,
      "The legal basis is your consent under Art. 6(1)(a) GDPR and Section 25(1) TDDDG. Measurement starts only after you consent. Your browser’s local storage holds a random visitor identifier, a session identifier and your choice. The visitor identifier is replaced on a return visit after 365 days at the latest; the session is renewed after 30 minutes of inactivity or after 24 hours at the latest. For the analysis we use pseudonymous identifiers derived from these. You are not recognised across other websites or devices.",
      `We do not store complete IP addresses, complete referrers, search terms, form contents or URL parameters in the statistics. Technically necessary hosting access logs are kept separately. The statistics are stored in this website’s database with the providers named in the hosting section. Individual statistics sessions are deleted after ${settings.retentionDays} days; older data is no longer analysed even before the next deletion run.`,
      "You can change or withdraw your consent at any time via “Privacy settings” in the footer. Measurement then stops and the statistics identifiers in this browser are removed. Pseudonymous data collected lawfully before that is not attributed to a person retrospectively. For access or deletion requests, please contact the controller named above. The analysis only covers visitors who consent; it is not a complete visitor count.",
    ],
  };
}
