import type { PublicationPlatform } from "./model";

/** Implemented capabilities are guidance; actual app/account readiness comes from the private workspace. */
export type PlatformGuide = {
  id: PublicationPlatform;
  label: string;
  formats: string[];
  summary: string;
  manualHint: string;
  apiSummary: string;
  requirements: string[];
  connectionHint: string;
  documentation: { label: string; url: string }[];
  nativeConnector: boolean;
};
export const PLATFORM_GUIDE_CHECKED_AT = "2026-11-04";
export const PLATFORM_GUIDES: Record<PublicationPlatform, PlatformGuide> = {
  instagram: {
    id: "instagram",
    label: "Instagram",
    formats: ["Bildpost", "Reel", "Carousel mit 2–20 Bildern"],
    summary: "Designs und Reels mit eigener Caption planen.",
    manualHint:
      "Caption kopieren, Medien im Studio exportieren und in Instagram veröffentlichen. Danach hier als erledigt markieren.",
    apiSummary:
      "Der eingerichtete Instagram-Connector sendet Bildposts, Reels und ausdrücklich gewählte Carousels mit 2–20 Bildern nach Freigabe. Stories bleiben manuell.",
    requirements: [
      "Professional-Konto: Business oder Creator.",
      "Eigene Meta-App, passende Veröffentlichungsrechte und gültiger Zugang.",
      "Für automatischen Versand müssen privater Medienspeicher, Warteschlange und HTTPS eingerichtet sein.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ Instagram wählen, die eigene Meta-App einrichten und das bestätigte Professional-Profil verbinden. Das erweiterte Token-Setup bleibt für bestehende Zugänge erhalten. Erst die vollständige Servereinrichtung und eine Inhaltsfreigabe erlauben den Versand.",
    documentation: [
      { label: "Meta: Instagram API", url: "https://www.postman.com/meta/instagram/collection/6yqw8pt/instagram-api" },
      {
        label: "Instagram Login und Veröffentlichung",
        url: "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing/",
      },
    ],
    nativeConnector: true,
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    formats: ["Kurzvideo zur Inbox", "Fotopost manuell"],
    summary: "Videos zur TikTok-Inbox übergeben oder Fotos selbst veröffentlichen.",
    manualHint:
      "Caption kopieren und die Originaldatei in TikTok öffnen. Musik, Sichtbarkeit und Werbekennzeichnung dort prüfen und selbst veröffentlichen.",
    apiSummary:
      "Der TikTok-Connector kann ein eigenes vorbereitetes MP4 nach Ihrer Freigabe zum Termin in die TikTok-Inbox hochladen. Sie öffnen die Inbox-Mitteilung und schließen Bearbeitung und Veröffentlichung in TikTok ab. Der Status „In TikTok freigeben“ bestätigt die Übergabe; eine öffentliche Veröffentlichung ist damit noch nicht bestätigt. Fotos bleiben in diesem Planer manuell.",
    requirements: [
      "Eigene TikTok-App mit Login Kit und Content Posting API anlegen.",
      "Die Berechtigungen user.info.basic und video.upload müssen für die eigene App freigegeben und vom Zielkonto autorisiert sein. Erforderliche App-Prüfungen beim Anbieter abschließen.",
      "Die eigene HTTPS-Domain oder der Präfix /api/social/publishing-media/ muss unter TikTok „Manage URL properties“ verifiziert sein. Ein eigenes geprüftes H.264-MP4 bis 4 MB, Warteschlange und ausdrückliche Freigabe sind nötig.",
      "Caption, Musik, Sichtbarkeit und Veröffentlichung werden abschließend in TikTok geprüft. Dieser Connector verwendet keinen Direct-Post-Umweg.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ TikTok wählen, die eigene App einrichten, das Konto autorisieren und das bestätigte Ziel auswählen. Der Video-Connector ist vorhanden; App-Einrichtung, Kontoverbindung und Freigabe sind eigene Schritte.",
    documentation: [
      {
        label: "TikTok: Upload zur Inbox",
        url: "https://developers.tiktok.com/docs/en/content-posting-api-get-started-upload-content",
      },
      {
        label: "TikTok: App- und Veröffentlichungsregeln",
        url: "https://developers.tiktok.com/docs/en/content-sharing-guidelines",
      },
    ],
    nativeConnector: true,
  },
  youtube: {
    id: "youtube",
    label: "YouTube",
    formats: ["MP4-Video bis 4 MB", "Short", "Große Videos manuell"],
    summary: "Kleine eigene Videos privat vorbereiten und nach Freigabe veröffentlichen.",
    manualHint:
      "Große Videodateien als HTTPS-Link zur eigenen Ablage vormerken. Originalvideo in YouTube Studio hochladen und dort den Termin einstellen.",
    apiSummary:
      "Der YouTube-Connector lädt ein eigenes kleines MP4 zunächst privat hoch und prüft die Verarbeitung. Die Warteschlange dieses Planers stellt das Video erst zum ausdrücklich freigegebenen Zeitpunkt auf öffentlich. Der Termin wird hier verwaltet; eine Änderung oder ein Stopp muss vor Beginn der finalen Sichtbarkeitsanfrage erfolgen.",
    requirements: [
      "Eigenes Google-Cloud-Projekt mit YouTube Data API v3, OAuth-Zustimmung und einer OAuth-Client-ID vom Typ Webanwendung einrichten.",
      "Die exakte Callback-Adresse freigeben, den eigenen Kanal autorisieren und die Berechtigung youtube.force-ssl erteilen. Für öffentliche Nutzung erforderliche Google-/YouTube-Prüfungen abschließen.",
      "Eigenes geprüftes H.264-MP4 bis 4 MB verwenden. Einen Videotitel und die Angabe „speziell für Kinder“ ausdrücklich festlegen.",
      "Eine verfügbare Warteschlange und eine gültige Freigabe für Inhalt, Kanal und Zeitpunkt sind Voraussetzung. Große Originalvideos bleiben im manuellen Ablauf.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ YouTube wählen, die eigene Google-App hinterlegen, den Kanal autorisieren und ausdrücklich auswählen. Der Connector ist vorhanden; eine eingerichtete App allein verbindet noch keinen Kanal.",
    documentation: [
      {
        label: "YouTube: Video-Upload",
        url: "https://developers.google.com/youtube/data/reference/rest/v3/videos/insert",
      },
      {
        label: "YouTube: Video-Sichtbarkeit aktualisieren",
        url: "https://developers.google.com/youtube/data/reference/rest/v3/videos/update",
      },
    ],
    nativeConnector: true,
  },
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    formats: ["Text", "Link", "Bild", "Video"],
    summary: "Fachbeiträge für das eigene Profil oder eine freigegebene Unternehmensseite planen.",
    manualHint:
      "Text und Medien vorbereiten. Als Ziel das eigene Profil oder die Unternehmensseite angeben und dort veröffentlichen.",
    apiSummary:
      "Der LinkedIn-Connector veröffentlicht freigegebene Text-, Bild- und Videobeiträge über ein geprüftes eigenes Profil. Unternehmensseiten können zusätzlich verbunden werden, wenn die App den genehmigten Community-Management-Zugriff und das Konto eine passende Seitenrolle besitzt.",
    requirements: [
      "Eine eigene LinkedIn-App mit „Share on LinkedIn“ und „Sign In with LinkedIn using OpenID Connect“ einrichten.",
      "Für das eigene Profil sind openid, profile und w_member_social erforderlich.",
      "„Auch Unternehmensseiten verbinden“ nur für eine App mit genehmigtem Community-Management-Zugriff aktivieren. Zusätzliche Organisationsrechte und eine bestätigte Veröffentlichungsrolle sind erforderlich.",
      "Das autorisierte Profil oder Unternehmen ausdrücklich als Ziel auswählen. Jeder Versand benötigt geeignete Inhalte, einen Termin und Ihre Freigabe.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ LinkedIn wählen, die eigene App einrichten und das Konto autorisieren. Profil und optional freigegebene Unternehmensseiten werden als bestätigte Ziele angeboten. Ein manueller Zielname verbindet kein Konto.",
    documentation: [
      {
        label: "LinkedIn: eigener Profilbeitrag",
        url: "https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin",
      },
      {
        label: "LinkedIn: Unternehmensseiten",
        url: "https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview?view=li-lms-2026-10",
      },
    ],
    nativeConnector: true,
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    formats: ["Text", "Link", "Bild", "Reel"],
    summary: "Beiträge und Videos für eine eigene verwaltete Facebook-Seite planen.",
    manualHint:
      "Seite als Ziel eintragen, Text kopieren und Medien in Facebook oder der Meta Business Suite veröffentlichen.",
    apiSummary:
      "Der Facebook-Connector verwendet die Pages API für ausdrücklich ausgewählte verwaltete Seiten. Nach Autorisierung und Seitenprüfung kann er freigegebene Texte, Links, JPEG-Bilder und MP4-Reels senden. Private Facebook-Profile werden hier nicht als Veröffentlichungsziel verbunden.",
    requirements: [
      "Eine eigene Meta-App mit Facebook Login und Pages API sowie eine verwaltete Facebook-Seite einrichten.",
      "pages_show_list, pages_read_engagement und pages_manage_posts müssen für den Anwendungsfall freigegeben und autorisiert sein. Erforderliche App-Prüfungen abschließen.",
      "Die passende Seite aus den vom Anbieter bestätigten Zielen auswählen und die Seitenrolle prüfen lassen.",
      "Geeignete eigene Medien, Warteschlange und eine ausdrückliche Freigabe für Seite, Inhalt und Zeitpunkt verwenden.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ Facebook wählen, die eigene Meta-App hinterlegen, das Konto autorisieren und eine verwaltete Seite auswählen. Der Seiten-Connector ist vorhanden; der Instagram-Zugang verbindet Facebook weiterhin nicht automatisch.",
    documentation: [
      { label: "Meta: Facebook Pages API", url: "https://developers.facebook.com/docs/pages-api/" },
      { label: "Meta: eigene Entwickler-App", url: "https://developers.facebook.com/apps/" },
    ],
    nativeConnector: true,
  },
  pinterest: {
    id: "pinterest",
    label: "Pinterest",
    formats: ["Bild-Pin", "Video-Pin"],
    summary: "Pins mit Motiv, Ziel-Link und ausdrücklich gewählter Pinnwand planen.",
    manualHint:
      "Pinnwand im Zielfeld vermerken. Motiv exportieren und den Pin mit dem gewünschten Website-Link in Pinterest anlegen.",
    apiSummary:
      "Der Pinterest-Connector kann freigegebene Bild- und Video-Pins auf einer ausdrücklich ausgewählten vorhandenen Pinnwand anlegen. Mit Trial-Zugriff erzeugte Pins sind nur für die erstellende Person sichtbar. Reguläre Sichtbarkeit benötigt den passenden Standard-Zugriff.",
    requirements: [
      "Eine eigene Pinterest-App und die erforderliche API-Freigabe einrichten.",
      "Das Zielkonto per OAuth autorisieren und die angezeigten Pin-/Pinnwand-Rechte erteilen. Die Pinnwand wird aus den bestätigten Zielen ausgewählt.",
      "Trial-Zugriff ist für Erprobung vorgesehen: erstellte Pins bleiben nur für die erstellende Person sichtbar. Für regulär sichtbare Pins Standard-Zugriff beantragen.",
      "Geeignete eigene Medien und gegebenenfalls einen HTTPS-Ziel-Link vorbereiten. Inhalt, Pinnwand und Zeitpunkt ausdrücklich freigeben.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ Pinterest wählen, die eigene App hinterlegen, das Konto autorisieren und die Pinnwand auswählen. Anmeldung, Pinnwand-Auswahl und Pin-Versand sind vorhanden; die App-Zugriffsstufe bestimmt weiterhin die Sichtbarkeit.",
    documentation: [
      {
        label: "Pinterest: Zugriff und Sichtbarkeit",
        url: "https://developers.pinterest.com/docs/key-concepts/access-tiers/",
      },
      { label: "Pinterest: API-Referenz", url: "https://developers.pinterest.com/docs/api/v5/" },
    ],
    nativeConnector: true,
  },
  threads: {
    id: "threads",
    label: "Threads",
    formats: ["Text", "Link", "Bild", "Video"],
    summary: "Kurze Gedanken und eigene Medien nach Freigabe auf Threads veröffentlichen.",
    manualHint: "Text kopieren, gegebenenfalls Medien exportieren und den Beitrag in Threads veröffentlichen.",
    apiSummary:
      "Der Threads-Connector erstellt und veröffentlicht freigegebene Text-, Bild- und Videobeiträge über einen geprüften eigenen Threads-Zugang. Eine eigene Threads-App und die passenden Veröffentlichungsrechte bleiben erforderlich.",
    requirements: [
      "Eine eigene Meta-App für Threads einrichten und die exakte Callback-Adresse hinterlegen.",
      "threads_basic und threads_content_publish müssen für die App freigegeben und vom Zielkonto autorisiert sein. Erforderliche App-Prüfungen abschließen.",
      "Das bestätigte Threads-Profil ausdrücklich auswählen und die Verbindung prüfen.",
      "Eigene geeignete Inhalte und eine Freigabe für Profil und Zeitpunkt verwenden. Instagram- und Threads-Zugänge werden getrennt verwaltet.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ Threads wählen, die eigene App speichern, das Threads-Konto autorisieren und das bestätigte Profil auswählen. Der Connector ist vorhanden; ein Instagram-Zugang ersetzt die Threads-Verbindung nicht.",
    documentation: [
      { label: "Meta: Threads API", url: "https://developers.facebook.com/docs/threads/" },
      { label: "Meta: eigene Entwickler-App", url: "https://developers.facebook.com/apps/" },
    ],
    nativeConnector: true,
  },
  bluesky: {
    id: "bluesky",
    label: "Bluesky",
    formats: ["Text", "Link", "Bild", "Video"],
    summary: "Eigene Texte, Bilder und kleine Videos für die Bluesky-Community planen.",
    manualHint:
      "Text und Link kopieren, Bilder oder Videos exportieren und den Beitrag in Bluesky anlegen. Die Kürze des Textes dort vor dem Senden prüfen.",
    apiSummary:
      "Der Bluesky-Connector verbindet ein von Bluesky gehostetes Konto mit einem eigenen App-Passwort und verwaltet anschließend die Sitzung. Er kann freigegebene Texte, Bilder und kleine MP4-Videos veröffentlichen. Eine eigene Entwickler-App wird für diesen Anmeldeweg nicht benötigt.",
    requirements: [
      "Ein von Bluesky gehostetes Konto und ein eigenes App-Passwort unter Bluesky → Einstellungen → Datenschutz und Sicherheit → App-Passwörter verwenden.",
      "Unter „Kanäle verbinden“ den Handle, das App-Passwort und eine Bezeichnung eingeben. Identität und Zielprofil werden vor der Verbindung geprüft.",
      "Bluesky erlaubt bis zu 300 sichtbare Zeichen. Eigene Bilder und H.264-MP4-Videos müssen zusätzlich die Grenzen des Planers bis 4 MB erfüllen.",
      "Vor einem Videoupload die E-Mail-Adresse im Bluesky-Konto bestätigen. Die aktuellen Upload-Limits des Kontos gelten zusätzlich.",
    ],
    connectionHint:
      "Unter „Kanäle verbinden“ Bluesky wählen und ein eigenes App-Passwort verwenden. Der Connector für Text, Bild und Video ist vorhanden; er unterstützt Bluesky-gehostete Konten, keine beliebigen eigenen AT-Protocol-Server.",
    documentation: [
      { label: "Bluesky: Beiträge und Medien", url: "https://docs.bsky.app/docs/tutorials/creating-a-post" },
      { label: "Bluesky: Videos", url: "https://docs.bsky.app/docs/tutorials/video" },
      { label: "Bluesky: App-Passwort erstellen", url: "https://bsky.app/settings/app-passwords" },
    ],
    nativeConnector: true,
  },
};
export function platformGuide(id: PublicationPlatform) {
  return PLATFORM_GUIDES[id];
}
