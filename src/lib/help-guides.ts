// Visual step-by-step guides of the Help page. The texts live here (German; English in admin-i18n/help-guides.en.ts),
// the screenshots and the position of each highlight come from src/data/help-guides.json, written by
// `npm run help:capture` (scripts/help-guides/capture.mjs, see docs/help-guides.md).
// Only everyday work is covered. Technical settings (e-mail delivery, security, roles, design, backups) keep their
// short text guides on the Help page.
import type { AdminLanguage } from "./admin-i18n/locale";

/** The areas of the CMS a guide may work in; the same ids as `AdminView` in admin-app.tsx. */
export type GuideView =
  | "dashboard"
  | "pages"
  | "editor"
  | "blog"
  | "media"
  | "inquiries"
  | "settings"
  | "account"
  | "appointments"
  | "commerce"
  | "newsletter"
  | "restaurant-menu"
  | "reservations"
  | "club"
  | "flyers"
  | "presentations";

/** Steps of the live tour a guide can start at ("Im CMS zeigen"); see guided-tour.tsx. */
export type GuideTourStep = "pages" | "tap" | "change" | "publish";

export type HelpGuideStep = {
  /** Stable key shared with the capture recipe and the manifest. */
  id: string;
  title: string;
  /** One or two sentences in plain language. */
  text: string;
  /** Describes the screenshot for people who cannot see it. */
  alt: string;
};

export type HelpGuide = {
  id: string;
  title: string;
  /** One line for the card. */
  summary: string;
  /** Rough reading and doing time. */
  minutes: number;
  /** Everyday search words besides title and step texts (German and English). */
  terms: string;
  /** The area the guide works in. The guide is hidden when the area is not in the person's navigation (role or module). */
  view: GuideView;
  /** `owner`: steps only the owner can do (publishing, the owner's password); `staff`: personal team accounts. */
  audience?: "owner" | "staff";
  /** Optional module the area belongs to (documentation and tests; the navigation decides whether it is there). */
  module?:
    | "consultations"
    | "commerce"
    | "newsletter"
    | "restaurantMenu"
    | "reservations"
    | "clubManagement"
    | "flyerStudio"
    | "presentationStudio";
  /** "Im CMS zeigen": the area to open, a settings tab, and where it fits the step of the live tour to start at. */
  target: { view: GuideView; settings?: "security" | "app"; tour?: GuideTourStep };
  /** Step whose screenshot is the picture on the card (default: the first). */
  cover?: string;
  steps: HelpGuideStep[];
};

export const helpGuides: HelpGuide[] = [
  {
    id: "erste-schritte",
    title: "Erste Schritte in der Verwaltung",
    summary: "Übersicht, Navigation, Schnell finden und Hilfe kennenlernen.",
    minutes: 2,
    terms:
      "start anfang einstieg übersicht dashboard navigation menü suche schnell finden strg k tastatur hilfe einführung tour getting started overview search shortcut",
    view: "dashboard",
    target: { view: "dashboard" },
    steps: [
      {
        id: "uebersicht",
        title: "Die Übersicht",
        text: "Nach der Anmeldung sehen Sie hier, ob alles veröffentlicht ist und ob neue Anfragen da sind.",
        alt: "Die Übersicht der Verwaltung mit den Karten „Website-Stand“ und „Neue Anfragen“.",
      },
      {
        id: "aufgaben",
        title: "Was als Nächstes ansteht",
        text: "„Zu erledigen“ sammelt offene Punkte, etwa Hinweise vor dem Start. Ein Klick führt direkt an die richtige Stelle.",
        alt: "Die Karte „Zu erledigen“ mit Hinweisen und je einer Schaltfläche, die den passenden Bereich öffnet.",
      },
      {
        id: "navigation",
        title: "Alle Bereiche auf einen Blick",
        text: "Links finden Sie alle Bereiche, mit denen Sie arbeiten dürfen. Auf dem Handy erreichen Sie sie über die Leiste unten.",
        alt: "Die Navigationsleiste links mit den Gruppen Website und Tagesgeschäft.",
      },
      {
        id: "schnell-finden",
        title: "Schnell finden mit Strg + K",
        text: "Drücken Sie Strg + K (am Mac ⌘ + K) und tippen Sie los. Seiten, Bereiche und Einstellungen erscheinen sofort.",
        alt: "Das Fenster „Wohin möchten Sie?“ mit einem Suchbegriff und den passenden Treffern.",
      },
      {
        id: "hilfe",
        title: "Hilfe, wann immer Sie sie brauchen",
        text: "Das Fragezeichen oben öffnet diese Anleitungen. „Einführung wiederholen“ zeigt die wichtigsten Handgriffe direkt in der Verwaltung.",
        alt: "Die Schaltfläche „Hilfe“ mit dem Fragezeichen oben rechts in der Verwaltung.",
      },
    ],
  },
  {
    id: "text-aendern",
    title: "Text auf einer Seite ändern",
    summary: "Seite wählen, Text anklicken, tippen und speichern.",
    minutes: 2,
    terms:
      "text ändern bearbeiten korrigieren tippfehler überschrift absatz schreiben seite inhalt speichern rückgängig edit text typo heading paragraph save undo",
    view: "editor",
    target: { view: "pages", tour: "pages" },
    cover: "tippen",
    steps: [
      {
        id: "seite-waehlen",
        title: "Seite wählen",
        text: "Öffnen Sie „Seiten bearbeiten“ und klicken Sie auf die Karte der Seite. Die Suche darüber findet jede Seite nach Titel oder Adresse.",
        alt: "Die Seitenübersicht mit der großen Karte der Startseite und dem Suchfeld darüber.",
      },
      {
        id: "text-anklicken",
        title: "Text anklicken",
        text: "Die Seite erscheint so, wie Besucher sie sehen. Klicken Sie direkt in die Überschrift oder den Absatz, den Sie ändern möchten.",
        alt: "Der Seiteneditor mit der Startseite; der Mauszeiger zeigt auf einen Absatz.",
      },
      {
        id: "tippen",
        title: "Einfach lostippen",
        text: "Schreiben Sie wie in einem Textprogramm. Rechts sehen Sie den gewählten Abschnitt, „Fertig“ schließt diesen Bereich wieder.",
        alt: "Der Absatz ist zum Bearbeiten markiert und um einen Satz ergänzt.",
      },
      {
        id: "speichern",
        title: "Speichern",
        text: "„Speichern“ sichert Ihre Änderung als Entwurf, ebenso Strg + S. Besucher sehen sie erst nach dem Veröffentlichen.",
        alt: "Die Schaltfläche „Speichern“ oben rechts im Seiteneditor.",
      },
      {
        id: "rueckgaengig",
        title: "Vertippt? Kein Problem",
        text: "Der Pfeil „Rückgängig“ oder Strg + Z nimmt die letzte Änderung zurück. „Wiederholen“ stellt sie wieder her.",
        alt: "Die Pfeile „Rückgängig“ und „Wiederholen“ in der Werkzeugleiste des Seiteneditors.",
      },
    ],
  },
  {
    id: "bild-austauschen",
    title: "Ein Bild austauschen",
    summary: "Foto auswählen oder hochladen, Ausschnitt und Beschreibung festlegen.",
    minutes: 2,
    terms:
      "bild foto austauschen ersetzen ändern hochladen mediathek ausschnitt fokus bildbeschreibung alt-text alternativtext image photo replace upload crop alt text",
    view: "editor",
    target: { view: "editor", tour: "tap" },
    cover: "mediathek",
    steps: [
      {
        id: "bild-bearbeiten",
        title: "„Bild bearbeiten“ anklicken",
        text: "Jedes Bild in der Vorschau hat die Schaltfläche „Bild bearbeiten“. Ein Klick öffnet die Bildauswahl.",
        alt: "Ein Bild im Seiteneditor mit der Schaltfläche „Bild bearbeiten“.",
      },
      {
        id: "mediathek",
        title: "Neues Foto aussuchen",
        text: "Wählen Sie unter „Aus der Mediathek auswählen“ ein Foto. Die Vorschau zeigt es sofort an seiner neuen Stelle.",
        alt: "Das Fenster „Bild bearbeiten“ mit der Auswahl von Fotos aus der Mediathek.",
      },
      {
        id: "hochladen",
        title: "Oder ein eigenes Foto hochladen",
        text: "„Neues Bild hochladen“ nimmt auch große Fotos direkt vom Handy und verkleinert sie selbst. Das Foto landet zugleich in den Medien.",
        alt: "Die Schaltfläche „Neues Bild hochladen“ im Fenster „Bild bearbeiten“.",
      },
      {
        id: "ausschnitt",
        title: "Ausschnitt festlegen",
        text: "Mit den neun Punkten bestimmen Sie, welcher Teil des Fotos sichtbar bleibt, bei Porträts zum Beispiel das Gesicht.",
        alt: "Die Bildvorschau und das Raster aus neun Punkten unter „Bildausschnitt“.",
      },
      {
        id: "beschreibung",
        title: "Kurz beschreiben",
        text: "Die Bildbeschreibung sagt in wenigen Worten, was zu sehen ist. Sie wird vorgelesen und hilft Suchmaschinen.",
        alt: "Das Feld „Bildbeschreibung“ im Fenster „Bild bearbeiten“.",
      },
      {
        id: "uebernehmen",
        title: "Übernehmen und speichern",
        text: "„Übernehmen“ schließt das Fenster. Prüfen Sie das neue Bild in der Vorschau und klicken Sie auf „Speichern“.",
        alt: "Die Schaltfläche „Übernehmen“ unten im Fenster „Bild bearbeiten“.",
      },
    ],
  },
  {
    id: "abschnitte",
    title: "Abschnitte hinzufügen, verschieben, ausblenden",
    summary: "Den Aufbau einer Seite mit Bausteinen aus der Bibliothek ändern.",
    minutes: 3,
    terms:
      "abschnitt baustein bibliothek hinzufügen einfügen verschieben reihenfolge ausblenden einblenden auge löschen entfernen seitenaufbau section block library add move hide remove",
    view: "editor",
    target: { view: "editor", tour: "tap" },
    cover: "bibliothek",
    steps: [
      {
        id: "aufbau",
        title: "Der Seitenaufbau",
        text: "Links stehen alle Abschnitte der Seite in ihrer Reihenfolge. Ein Klick wählt einen Abschnitt aus und springt in der Vorschau dorthin.",
        alt: "Die Liste „Seitenaufbau“ links im Seiteneditor mit den Abschnitten der Startseite.",
      },
      {
        id: "hinzufuegen",
        title: "Abschnitt hinzufügen",
        text: "Die Leiste über dem gewählten Abschnitt fügt mit „Davor“ oder „Danach“ einen neuen Baustein ein. Links unten geht es auch mit „Abschnitt hinzufügen“.",
        alt: "Die Leiste über dem gewählten Abschnitt mit „Davor“, „Danach“, den Pfeilen, „Duplizieren“ und dem Papierkorb.",
      },
      {
        id: "bibliothek",
        title: "Baustein aussuchen",
        text: "Suchen Sie nach einem Zweck wie „Fragen“ oder „Kontakt“ oder wählen Sie eine Kategorie. Ein Klick auf den Baustein fügt ihn ein.",
        alt: "Die Abschnittsbibliothek mit Suchfeld, Kategorien und Bausteinen mit Vorschau.",
      },
      {
        id: "verschieben",
        title: "Reihenfolge ändern",
        text: "Mit den Pfeilen im Seitenaufbau rückt ein Abschnitt nach oben oder unten.",
        alt: "Die Pfeile „nach oben“ und „nach unten“ bei einem Abschnitt im Seitenaufbau.",
      },
      {
        id: "ausblenden",
        title: "Vorübergehend ausblenden",
        text: "Das Auge blendet einen Abschnitt aus, ohne seinen Inhalt zu löschen. Ein weiterer Klick zeigt ihn wieder.",
        alt: "Ein ausgeblendeter Abschnitt im Seitenaufbau mit dem durchgestrichenen Auge.",
      },
      {
        id: "entfernen",
        title: "Entfernen, mit Rückweg",
        text: "Der Papierkorb in der Leiste entfernt den gewählten Abschnitt nach einer Rückfrage. „Rückgängig“ oder Strg + Z holt ihn zurück.",
        alt: "Die Rückfrage „Abschnitt entfernen?“ mit den Schaltflächen „Behalten“ und „Abschnitt entfernen“.",
      },
    ],
  },
  {
    id: "veroeffentlichen",
    title: "Änderungen prüfen und veröffentlichen",
    summary: "Sehen, was sich geändert hat, und den Entwurf online stellen.",
    minutes: 2,
    terms:
      "veröffentlichen online freigeben live entwurf prüfen vergleichen änderungen vorschau handy smartphone versionen wiederherstellen publish review compare preview mobile versions restore",
    view: "editor",
    audience: "owner",
    target: { view: "editor", tour: "publish" },
    cover: "pruefen",
    steps: [
      {
        id: "stand",
        title: "Was ist noch nicht online?",
        text: "Die Seitenübersicht zeigt oben, wann der Entwurf gespeichert und zuletzt veröffentlicht wurde. Der Filter „Mit Änderungen“ listet die geänderten Seiten.",
        alt: "Die Seitenübersicht mit dem Stand des Entwurfs und dem Filter „Mit Änderungen“.",
      },
      {
        id: "karte",
        title: "Geänderte Seiten erkennen",
        text: "Karten mit „Änderungen nicht veröffentlicht“ zeigen, wo gearbeitet wurde. Ein Klick öffnet die Seite im Editor.",
        alt: "Die Karte der Startseite mit dem Stand „Änderungen nicht veröffentlicht“.",
      },
      {
        id: "vorschau",
        title: "Auch auf dem Handy prüfen",
        text: "Oben wechseln Sie zwischen Smartphone, Tablet und Desktop. So sehen Sie, wie Ihre Änderung auf jedem Gerät wirkt.",
        alt: "Der Seiteneditor in der Smartphone-Vorschau; der Umschalter für Smartphone, Tablet und Desktop ist hervorgehoben.",
      },
      {
        id: "veroeffentlichen",
        title: "Veröffentlichen",
        text: "„Veröffentlichen“ sichert noch offene Änderungen und zeigt Ihnen, was online gehen wird.",
        alt: "Die Schaltfläche „Veröffentlichen“ oben rechts im Seiteneditor.",
      },
      {
        id: "pruefen",
        title: "Vergleichen und freigeben",
        text: "Durchgestrichen steht der bisherige Text, darunter der neue. Passt alles, klicken Sie auf „Jetzt veröffentlichen“.",
        alt: "Das Fenster „Veröffentlichung prüfen“ mit dem alten und dem neuen Text des geänderten Abschnitts.",
      },
      {
        id: "versionen",
        title: "Frühere Fassung zurückholen",
        text: "Die Uhr oben öffnet „Gespeicherte Versionen“. „Wiederherstellen“ lädt eine Fassung als neuen Entwurf.",
        alt: "Das Fenster „Gespeicherte Versionen“ mit früheren Fassungen.",
      },
    ],
  },
  {
    id: "beitrag",
    title: "Einen Beitrag schreiben",
    summary: "Beitrag anlegen, Text schreiben und einzeln veröffentlichen.",
    minutes: 3,
    terms:
      "beitrag blog artikel news aktuelles neuigkeiten schreiben anlegen autor datum veröffentlichen blog-einstellungen post article write publish blog settings",
    view: "blog",
    target: { view: "blog" },
    cover: "text",
    steps: [
      {
        id: "anlegen",
        title: "Beitrag anlegen",
        text: "Unter „Beiträge“ beginnen Sie mit „Beitrag anlegen“. Jeder Beitrag bleibt ein Entwurf, bis er freigegeben wird.",
        alt: "Der Bereich „Beiträge“ mit der Schaltfläche „Beitrag anlegen“ oben rechts.",
      },
      {
        id: "angaben",
        title: "Titel und Angaben",
        text: "Rechts tragen Sie Titel, Adresse, Kurzbeschreibung, Autorin oder Autor und das Datum ein.",
        alt: "Die Beitragsangaben rechts mit den Feldern Beitragstitel, Beitragsadresse und Kurzbeschreibung.",
      },
      {
        id: "text",
        title: "Text direkt schreiben",
        text: "Klicken Sie in der Vorschau in Überschrift oder Absatz und schreiben Sie los. „Inhalt hinzufügen“ ergänzt Bilder, Listen und mehr.",
        alt: "Die Vorschau des Beitrags mit einem Absatz, der gerade geschrieben wird.",
      },
      {
        id: "speichern",
        title: "Speichern oder veröffentlichen",
        text: "„Entwurf speichern“ sichert Ihre Arbeit. „Beitrag veröffentlichen“ gibt nur diesen Beitrag frei, andere Änderungen bleiben unberührt.",
        alt: "Die Schaltflächen „Entwurf speichern“ und „Beitrag veröffentlichen“ oben rechts.",
      },
      {
        id: "blog",
        title: "Den Blog einschalten",
        text: "Solange der Blog ausgeblendet ist, sieht niemand die Beiträge. In den „Blog-Einstellungen“ wird er eingeschaltet und seine Darstellung gewählt.",
        alt: "Die Beitragsliste mit dem Hinweis „Blog im Entwurf ausgeblendet“ und der Schaltfläche „Einstellungen öffnen“.",
      },
    ],
  },
  {
    id: "medien",
    title: "Bilder hochladen und beschreiben",
    summary: "Dateien hochladen, beschreiben und den Bildfokus setzen.",
    minutes: 2,
    terms:
      "medien mediathek bilder fotos dateien hochladen upload bildbeschreibung alt-text bildfokus verwendung suchen media library images files describe focus usage",
    view: "media",
    target: { view: "media" },
    cover: "beschreiben",
    steps: [
      {
        id: "hochladen",
        title: "Dateien hochladen",
        text: "Ziehen Sie Fotos auf das Feld oder klicken Sie auf „Dateien auswählen“. Große Fotos von Handy oder Kamera werden vor dem Hochladen automatisch verkleinert.",
        alt: "Das Feld „Bilder hochladen“ mit der Schaltfläche „Dateien auswählen“ im Bereich „Medien“.",
      },
      {
        id: "suchen",
        title: "Dateien finden",
        text: "Das Suchfeld findet Bilder nach Namen und Beschreibung. Ein Klick auf ein Bild öffnet seine Angaben.",
        alt: "Das Suchfeld „Dateien durchsuchen“ über den Bildern der Mediathek.",
      },
      {
        id: "beschreiben",
        title: "Bild beschreiben",
        text: "Ergänzen Sie die Bildbeschreibung, zum Beispiel „Team beim Aufbau im Laden“. Sie hilft Menschen, die sich Seiten vorlesen lassen, und Suchmaschinen.",
        alt: "Das Fenster „Datei bearbeiten“ mit einem Bild und dem Feld „Bildbeschreibung“.",
      },
      {
        id: "fokus",
        title: "Bildfokus setzen",
        text: "Der markierte Punkt bleibt sichtbar, wenn das Bild zugeschnitten wird. Er gilt für neue Verwendungen des Bildes.",
        alt: "Das Raster „Standard-Bildfokus“ mit neun Punkten.",
      },
      {
        id: "verwendung",
        title: "Wo wird die Datei verwendet?",
        text: "Unter „Verwendung“ stehen die Seiten, auf denen das Bild vorkommt. „Speichern“ übernimmt Ihre Angaben.",
        alt: "Die Liste „Verwendung“ und die Schaltfläche „Speichern“ im Fenster „Datei bearbeiten“.",
      },
    ],
  },
  {
    id: "anfragen",
    title: "Anfragen bearbeiten",
    summary: "Nachrichten aus dem Kontaktformular lesen, einordnen und notieren.",
    minutes: 2,
    terms:
      "anfragen postfach inbox nachrichten kontaktformular e-mail status notiz erledigt csv export inquiries messages contact form note done",
    view: "inquiries",
    target: { view: "inquiries" },
    cover: "lesen",
    steps: [
      {
        id: "postfach",
        title: "Neue Anfragen",
        text: "Nachrichten aus dem Kontaktformular landen hier, auch ohne eingerichteten E-Mail-Versand. Neue Anfragen sind markiert.",
        alt: "Das Postfach „Anfragen“ mit der Liste der eingegangenen Nachrichten.",
      },
      {
        id: "lesen",
        title: "Anfrage lesen",
        text: "Ein Klick öffnet die Nachricht mit allen Angaben. E-Mail-Adresse und Telefonnummer öffnen direkt Ihr Mailprogramm oder Telefon.",
        alt: "Eine geöffnete Anfrage mit Name, E-Mail-Adresse, Telefonnummer und Nachricht.",
      },
      {
        id: "status",
        title: "Bearbeitungsstand festhalten",
        text: "Setzen Sie den Status, etwa „In Bearbeitung“ oder „Erledigt“. So weiß jeder, was noch offen ist.",
        alt: "Die Auswahl des Bearbeitungsstatus in der geöffneten Anfrage.",
      },
      {
        id: "notiz",
        title: "Interne Notiz",
        text: "Halten Sie Absprachen fest und klicken Sie auf „Notiz speichern“. Die Notiz bleibt in der Verwaltung.",
        alt: "Das Feld für die interne Notiz mit der Schaltfläche „Notiz speichern“.",
      },
      {
        id: "finden",
        title: "Suchen und exportieren",
        text: "Suche und Statusfilter finden einzelne Anfragen. Der CSV-Export enthält alle gespeicherten Anfragen.",
        alt: "Das Suchfeld, der Statusfilter und der CSV-Export über der Liste der Anfragen.",
      },
    ],
  },
  {
    id: "zugang",
    title: "Passwort, Darstellung und Sprache",
    summary: "Das eigene Passwort ändern, hell oder dunkel und Deutsch oder Englisch wählen.",
    minutes: 1,
    terms:
      "profil konto zugang passwort ändern darstellung dunkel hell dark mode sprache deutsch englisch password appearance language account profile",
    view: "settings",
    audience: "owner",
    target: { view: "settings", settings: "security" },
    cover: "passwort",
    steps: [
      {
        id: "oeffnen",
        title: "Einstellungen öffnen",
        text: "Die Einstellungen finden Sie links unter „Einstellungen & Hilfe“.",
        alt: "Der Eintrag „Einstellungen“ in der Navigationsleiste links.",
      },
      {
        id: "passwort",
        title: "Passwort ändern",
        text: "Unter „Zugang“ geben Sie Ihr aktuelles und zweimal das neue Passwort ein, mindestens 12 Zeichen. „Passwort ändern“ übernimmt es.",
        alt: "Die Karte „Passwort ändern“ mit den Feldern für das aktuelle und das neue Passwort.",
      },
      {
        id: "darstellung",
        title: "Hell oder dunkel",
        text: "Unter „App & Benachrichtigungen“ wählen Sie, ob die Verwaltung hell, dunkel oder wie Ihr Gerät erscheint. Das gilt nur in diesem Browser.",
        alt: "Die Auswahl „Automatisch“, „Hell“ und „Dunkel“ unter „Darstellung der Verwaltung“.",
      },
      {
        id: "sprache",
        title: "Deutsch oder Englisch",
        text: "Oben rechts wechseln Sie die Sprache der Verwaltung. Ihre Wahl gilt für diesen Browser.",
        alt: "Der Umschalter „DE“ und „EN“ oben rechts in der Verwaltung.",
      },
    ],
  },
  {
    id: "mein-zugang",
    title: "Passwort, Darstellung und Sprache",
    summary: "Das eigene Passwort ändern, hell oder dunkel und Deutsch oder Englisch wählen.",
    minutes: 1,
    terms:
      "profil konto mein zugang passwort ändern darstellung dunkel hell dark mode sprache deutsch englisch password appearance language account profile",
    view: "account",
    audience: "staff",
    target: { view: "account" },
    cover: "passwort",
    steps: [
      {
        id: "oeffnen",
        title: "„Mein Zugang“ öffnen",
        text: "Ihren Zugang finden Sie links unter „Mein Zugang“. Auf dem Handy erreichen Sie ihn über die Leiste unten.",
        alt: "Der Eintrag „Mein Zugang“ in der Navigationsleiste links.",
      },
      {
        id: "passwort",
        title: "Passwort ändern",
        text: "Geben Sie Ihr aktuelles und Ihr neues Passwort ein, mindestens 12 Zeichen. „Passwort ändern“ übernimmt es.",
        alt: "Die Felder „Aktuelles Passwort“ und „Neues Passwort“ unter „Mein Zugang“.",
      },
      {
        id: "darstellung",
        title: "Hell oder dunkel",
        text: "Wählen Sie, ob die Verwaltung hell, dunkel oder wie Ihr Gerät erscheint. Das gilt nur in diesem Browser.",
        alt: "Die Auswahl „Automatisch“, „Hell“ und „Dunkel“ unter „Darstellung der Verwaltung“.",
      },
      {
        id: "sprache",
        title: "Deutsch oder Englisch",
        text: "Oben rechts wechseln Sie die Sprache der Verwaltung. Ihre Wahl gilt für diesen Browser.",
        alt: "Der Umschalter „DE“ und „EN“ oben rechts in der Verwaltung.",
      },
    ],
  },
  // Optional modules: the area is only in the navigation while the module is on, and so is its guide.
  {
    id: "termine",
    title: "Termine freigeben",
    summary: "Zeitfenster für Erstgespräche anbieten und Buchungen sehen.",
    minutes: 2,
    module: "consultations",
    terms:
      "termine terminbuchung erstgespräch zeitfenster kalender buchung umbuchung absage appointments booking slots calendar",
    view: "appointments",
    target: { view: "appointments" },
    steps: [
      {
        id: "zeitfenster",
        title: "Zeitfenster eintragen",
        text: "Wählen Sie Datum, Uhrzeit und Dauer. „Zeitfenster freigeben“ macht den Termin auf Ihrer Website buchbar.",
        alt: "Das Formular „Zeitfenster“ mit Datum, Uhrzeit, Dauer und der Schaltfläche „Zeitfenster freigeben“.",
      },
      {
        id: "liste",
        title: "Freie Zeitfenster",
        text: "Freigegebene Zeitfenster stehen in der Liste darunter. Eine Zeit, die nicht mehr passt, entfernen Sie dort wieder.",
        alt: "Die Liste der freigegebenen Zeitfenster mit Datum, Uhrzeit und Dauer.",
      },
      {
        id: "buchungen",
        title: "Buchungen im Blick",
        text: "Unter „Buchungen“ sehen Sie neue Buchungen, Umbuchungen und Absagen. Gäste erhalten einen persönlichen Link für Änderungen.",
        alt: "Der Bereich „Buchungen“ der Terminverwaltung.",
      },
    ],
  },
  {
    id: "shop",
    title: "Produkte im Shop pflegen",
    summary: "Produkt anlegen, Preis und Bild festlegen und den Shop veröffentlichen.",
    minutes: 3,
    module: "commerce",
    terms:
      "shop produkt produkte preis sortiment bestellungen kasse verkaufen veröffentlichen product price orders checkout sell",
    view: "commerce",
    target: { view: "commerce" },
    cover: "produkt",
    steps: [
      {
        id: "sortiment",
        title: "Ihr Sortiment",
        text: "Unter „Produkte“ stehen alle Produkte. „Produkt hinzufügen“ legt ein neues an, das zunächst privat im Entwurf bleibt.",
        alt: "Der Shop mit dem Reiter „Produkte“ und der Schaltfläche „Produkt hinzufügen“.",
      },
      {
        id: "produkt",
        title: "Name, Preis und Bild",
        text: "Tragen Sie Name, Preis und eine kurze Beschreibung ein und wählen Sie ein Bild. Erst „Produkt im Shop anbieten“ macht es kaufbar.",
        alt: "Die Angaben eines Produkts mit Name, Preis und Beschreibung.",
      },
      {
        id: "bestellungen",
        title: "Bestellungen",
        text: "Unter „Bestellungen“ finden Sie eingegangene Bestellungen mit Status und Beleg.",
        alt: "Der Reiter „Bestellungen“ im Shop.",
      },
      {
        id: "veroeffentlichen",
        title: "Speichern und veröffentlichen",
        text: "„Shop-Entwurf speichern“ sichert Ihre Arbeit. Erst „Vorschau & veröffentlichen“ ändert Produkte und Preise auf der Website.",
        alt: "Die Schaltflächen „Shop-Entwurf speichern“ und „Vorschau & veröffentlichen“ oben im Shop.",
      },
    ],
  },
  {
    id: "speisekarte",
    title: "Speisen und Getränke pflegen",
    summary: "Kategorien und Einträge mit Preisen anlegen und veröffentlichen.",
    minutes: 2,
    module: "restaurantMenu",
    terms:
      "speisekarte getränkekarte speisen getränke karte kategorie gericht preis portion restaurant menu food drinks dish price",
    view: "restaurant-menu",
    target: { view: "restaurant-menu" },
    cover: "eintrag",
    steps: [
      {
        id: "kategorie",
        title: "Kategorie anlegen",
        text: "Gliedern Sie Ihre Karte in Kategorien, etwa „Vorspeisen“ oder „Offene Weine“. „Kategorie hinzufügen“ legt die nächste an.",
        alt: "Die Liste „Kategorien“ mit der Schaltfläche „Kategorie hinzufügen“.",
      },
      {
        id: "eintrag",
        title: "Speise oder Getränk eintragen",
        text: "Name, Beschreibung und Preis genügen. Mehrere Größen bekommen je einen eigenen Preis.",
        alt: "Ein Eintrag der Karte mit Name, Beschreibung und Preis.",
      },
      {
        id: "veroeffentlichen",
        title: "Speichern und veröffentlichen",
        text: "„Entwurf speichern“ sichert die Karte, „Veröffentlichen“ zeigt sie auf der Website. Alle Kartenabschnitte übernehmen die Änderung.",
        alt: "Die Schaltflächen „Entwurf speichern“ und „Veröffentlichen“ oben rechts.",
      },
    ],
  },
  {
    id: "reservierungen",
    title: "Tischreservierungen annehmen",
    summary: "Tische und Zeiten festlegen, Anfragen annehmen oder ablehnen.",
    minutes: 3,
    module: "reservations",
    terms:
      "reservierung reservierungen tisch tische buchungszeiten anfrage zusage absage gäste restaurant reservations tables booking times accept decline",
    view: "reservations",
    target: { view: "reservations" },
    cover: "anfragen",
    steps: [
      {
        id: "tische",
        title: "Tische und Buchungszeiten",
        text: "Unter „Tische & Buchungszeiten“ legen Sie Ihre Tische, die buchbaren Zeiten je Wochentag und Schließtage fest.",
        alt: "Der Reiter „Tische & Buchungszeiten“ mit Tischen und Zeiten.",
      },
      {
        id: "anfragen",
        title: "Anfragen prüfen",
        text: "Neue Reservierungen erscheinen unter „Anfragen“. „Offen“, Datum und Status grenzen die Liste ein.",
        alt: "Die Liste „Kommende Anfragen“ mit Datum, Status und einer offenen Reservierung.",
      },
      {
        id: "zusagen",
        title: "Annehmen oder ablehnen",
        text: "„Annehmen“ bestätigt den Tisch, „Ablehnen“ sagt nach einer Rückfrage ab. Mit eingerichtetem E-Mail-Versand erhält der Gast eine Nachricht.",
        alt: "Eine offene Reservierung mit den Schaltflächen „Annehmen“ und „Ablehnen“.",
      },
    ],
  },
  {
    id: "newsletter",
    title: "Einen Newsletter schreiben",
    summary: "Ausgabe anlegen, Empfänger wählen und nach einem Test versenden.",
    minutes: 3,
    module: "newsletter",
    terms:
      "newsletter ausgabe e-mail rundschreiben empfänger gruppen abonnenten versand test issue recipients groups subscribers send",
    view: "newsletter",
    target: { view: "newsletter" },
    cover: "ausgabe",
    steps: [
      {
        id: "neu",
        title: "Neue Ausgabe",
        text: "Unter „Ausgaben“ beginnen Sie mit „Neue Ausgabe“. Entwürfe und versendete Ausgaben bleiben hier gesammelt.",
        alt: "Der Bereich „Newsletter“ mit der Schaltfläche „Neue Ausgabe“.",
      },
      {
        id: "ausgabe",
        title: "Ausgabe gestalten",
        text: "Betreff, Text und Bilder bearbeiten Sie direkt, die Vorschau zeigt die fertige E-Mail.",
        alt: "Der Editor einer Newsletter-Ausgabe mit Betreff, Inhalt und Vorschau.",
      },
      {
        id: "empfaenger",
        title: "Empfänger und Gruppen",
        text: "Unter „Empfänger & Gruppen“ sehen Sie bestätigte Kontakte und ordnen sie Gruppen zu.",
        alt: "Der Reiter „Empfänger & Gruppen“ mit der Liste der Kontakte.",
      },
      {
        id: "einrichtung",
        title: "Einrichtung",
        text: "Unter „Einrichtung“ schalten Sie den Newsletter ein. Versendet wird erst, wenn der E-Mail-Versand eingerichtet ist.",
        alt: "Der Reiter „Einrichtung“ des Newsletters.",
      },
    ],
  },
  {
    id: "flyer",
    title: "Flyer gestalten",
    summary: "Vorlage wählen, Text, Grafik und Position anpassen und als PDF laden.",
    minutes: 3,
    module: "flyerStudio",
    terms:
      "flyer falzflyer aushang plakat postkarte gutschein einladung drucksache druck drucken pdf vorlage grafik form pfeil schrift beschnitt print leaflet notice poster postcard voucher invitation template graphic shape arrow font bleed",
    view: "flyers",
    target: { view: "flyers" },
    cover: "vorlage",
    steps: [
      {
        id: "neu",
        title: "Neuer Flyer",
        text: "Öffnen Sie „Flyer Studio“ unter „Tagesgeschäft“ und klicken Sie auf „Neuer Flyer“. Gespeicherte Flyer stehen in der Liste darunter.",
        alt: "Das Flyer Studio mit der Schaltfläche „Neuer Flyer“ oben rechts.",
      },
      {
        id: "vorlage",
        title: "Vorlage wählen",
        text: "Wählen Sie Format und Vorlage. Name, Kontaktdaten, Öffnungszeiten, Logo, Farben und Schriften kommen aus Ihrer Website.",
        alt: "Das Fenster „Neuer Flyer“ mit Formatfilter und Vorlagen; eine Vorlage ist ausgewählt.",
      },
      {
        id: "text",
        title: "Text ändern",
        text: "Doppelklicken Sie auf einen Text und tippen Sie. Schrift, Größe und Farbe wählen Sie rechts unter „Eigenschaften“.",
        alt: "Der Flyer-Editor mit einer markierten Überschrift und den Texteigenschaften rechts.",
      },
      {
        id: "grafik",
        title: "Grafik oder Form einfügen",
        text: "„Grafiken“ fügt Wellen, Muster, Rahmen und Akzente in den Farben Ihrer Website ein, „Form“ Flächen, Linien und Pfeile.",
        alt: "Das Fenster „Grafik einfügen“ mit Suche, Kategorien, Farbsätzen und Vorschaubildern.",
      },
      {
        id: "position",
        title: "Ausrichten",
        text: "Beim Ziehen zeigen Hilfslinien die Mitte und gleiche Abstände. „Position“ zentriert, richtet aus und verteilt die Auswahl.",
        alt: "Das Fenster „Position“ mit den Schaltflächen zum Ausrichten und „Auf der Seite zentrieren“.",
      },
      {
        id: "pdf",
        title: "Als PDF laden",
        text: "„PDF laden“ prüft Ränder, Bildschärfe und QR-Codes. Für eine Druckerei schalten Sie Schnittmarken und 3 mm Beschnitt ein.",
        alt: "Das Fenster „PDF zum Drucken“ mit Vorschau, Prüfung und der Schaltfläche „PDF erstellen und laden“.",
      },
    ],
  },
  {
    id: "praesentation",
    title: "Präsentation erstellen und teilen",
    summary: "Im Markenlook anlegen, gemeinsam bearbeiten, teilen und herunterladen.",
    minutes: 4,
    module: "presentationStudio",
    terms:
      "präsentation folien vortrag pitch keynote powerpoint pptx pdf präsentieren kommentar teilen link versionen ki mcp claude offline presentation slides deck comment share version ai",
    view: "presentations",
    target: { view: "presentations" },
    cover: "studio",
    steps: [
      {
        id: "neu",
        title: "Neue Präsentation",
        text: "Öffnen Sie „Präsentationen“ unter „Tagesgeschäft“ und klicken Sie auf „Neue Präsentation“. Vorhandene Präsentationen stehen mit Vorschau in der Liste.",
        alt: "Die Übersicht „Präsentationen“ mit der Schaltfläche „Neue Präsentation“ oben rechts.",
      },
      {
        id: "anlegen",
        title: "Ausgangspunkt wählen",
        text: "Beginnen Sie mit der Startfolge, leer, mit einem Folienskript, einer PowerPoint-Datei oder „Mit KI“. Farben, Schriften und Logo kommen aus dem Design.",
        alt: "Das Fenster „Neue Präsentation“ mit den fünf Ausgangspunkten, dem Titel und der Sprache.",
      },
      {
        id: "studio",
        title: "Folien bearbeiten",
        text: "Klicken Sie auf einen Text und tippen Sie. Mit + fügen Sie Folien aus der Bibliothek hinzu; gespeichert wird automatisch.",
        alt: "Das Studio mit der Folienleiste links, der Titelfolie in der Mitte und den Sprechernotizen darunter.",
      },
      {
        id: "kommentare",
        title: "Gemeinsam bearbeiten",
        text: "Wer gerade mitarbeitet, steht oben. Kommentare gelten je Folie; mit @ erwähnen Sie jemanden aus dem Team.",
        alt: "Die Seitenleiste „Kommentare“ mit einem Kommentar zur aktuellen Folie und den Schaltflächen zum Erwähnen.",
      },
      {
        id: "teilen",
        title: "Teilen",
        text: "„Teilen“ erstellt ablaufende Links zum Ansehen oder Mitbearbeiten für Menschen ohne CMS-Zugang. Dort legen Sie auch fest, wer im Team mitarbeitet.",
        alt: "Die Seitenleiste „Teilen und Zugriff“ mit Teilen-Links, Rechten im Team und dem Markenlook.",
      },
      {
        id: "herunterladen",
        title: "Herunterladen",
        text: "„Herunterladen“ erzeugt PDF, PowerPoint, eine Offline-Datei zum Präsentieren ohne Internet oder das Folienskript für eine KI. „Offline-Studio herunterladen“ in der Übersicht liefert das Studio mit Startfolge, etwa für einen KI-Chat mit Datei-Upload.",
        alt: "Das geöffnete Menü „Herunterladen“ mit PDF, PowerPoint, Offline-Datei, Folie als Bild und Folienskript.",
      },
    ],
  },
];

/** What the signed-in person may do: the areas of their navigation (role and modules) and whether they own the CMS. */
export type GuideAccess = { views: readonly string[]; owner: boolean };

/** Guides for areas in the person's navigation, written for their role. */
export function visibleGuides(guides: readonly HelpGuide[], access: GuideAccess): HelpGuide[] {
  return guides.filter(
    guide =>
      access.views.includes(guide.view) &&
      access.views.includes(guide.target.view) &&
      (!guide.audience || guide.audience === (access.owner ? "owner" : "staff")),
  );
}

/** Lower-case text the Help search looks through, in the language shown: title, summary, search words and every step. */
export function guideSearchText(
  guide: HelpGuide,
  t: (text: string) => string = text => text,
  language: AdminLanguage = "de",
): string {
  return [t(guide.title), t(guide.summary), guide.terms, ...guide.steps.flatMap(step => [t(step.title), t(step.text)])]
    .join(" ")
    .toLocaleLowerCase(language);
}

/** Every German text of the guides; each needs an English translation in admin-i18n/help-guides.en.ts. */
export function guideTexts(guides: readonly HelpGuide[] = helpGuides): string[] {
  return [
    ...new Set(
      guides.flatMap(guide => [
        guide.title,
        guide.summary,
        ...guide.steps.flatMap(step => [step.title, step.text, step.alt]),
      ]),
    ),
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// Screenshot manifest (src/data/help-guides.json)
// ---------------------------------------------------------------------------------------------------------------

export const guideLanguages = ["de", "en"] as const satisfies readonly AdminLanguage[];

/** A rectangle in the coordinates of the screenshot (CSS pixels of the captured viewport, origin top left). */
export type GuideRect = { x: number; y: number; width: number; height: number; radius?: number };
export type GuideShot = {
  /** Public path of the picture, e.g. /admin-help/guides/de/text-aendern/1.webp. */
  src: string;
  /** Coordinate space of `highlight` and `cursor`: the viewport the picture was taken in. */
  width: number;
  height: number;
  highlight: GuideRect;
  cursor?: { x: number; y: number };
  /** Shows the picture enlarged around the highlight, for small details such as text being typed. */
  zoom?: number;
  bytes: number;
};
export type GuideCover = { src: string; width: number; height: number; bytes: number; step: string };
export type GuideCapture = { cover: GuideCover; steps: Record<string, GuideShot> };
export type GuideManifest = {
  version: 2;
  capturedAt: string;
  viewport: { width: number; height: number };
  languages: Partial<Record<AdminLanguage, Record<string, GuideCapture>>>;
};

/** Pictures of one guide in the CMS language, falling back to German when a language has not been captured. */
export function guideCapture(
  manifest: GuideManifest,
  guideId: string,
  language: AdminLanguage,
): GuideCapture | undefined {
  return manifest.languages[language]?.[guideId] ?? manifest.languages.de?.[guideId];
}

/** Each picture file once, with its size (steps that look the same share one file). */
export function manifestFiles(manifest: GuideManifest): Map<string, number> {
  const files = new Map<string, number>();
  for (const captures of Object.values(manifest.languages))
    for (const capture of Object.values(captures ?? {})) {
      files.set(capture.cover.src, capture.cover.bytes);
      for (const shot of Object.values(capture.steps)) files.set(shot.src, shot.bytes);
    }
  return files;
}

/** Checks the manifest against the guide texts; returns readable problems (empty when everything fits). */
export function manifestProblems(manifest: GuideManifest, guides: readonly HelpGuide[] = helpGuides): string[] {
  const problems: string[] = [];
  const inside = (shot: GuideShot, label: string) => {
    const { highlight: rect, cursor } = shot;
    if (!(shot.width > 0 && shot.height > 0)) problems.push(`${label}: Bildgröße fehlt`);
    if (!(rect.width >= 8 && rect.height >= 8)) problems.push(`${label}: Hervorhebung ist zu klein`);
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.width > shot.width + 0.5 || rect.y + rect.height > shot.height + 0.5)
      problems.push(`${label}: Hervorhebung liegt außerhalb des Bildes`);
    if (cursor && (cursor.x < 0 || cursor.y < 0 || cursor.x > shot.width || cursor.y > shot.height))
      problems.push(`${label}: Mauszeiger liegt außerhalb des Bildes`);
    if (shot.zoom !== undefined && !(shot.zoom >= 1 && shot.zoom <= 3))
      problems.push(`${label}: Vergrößerung ${shot.zoom} liegt nicht zwischen 1 und 3`);
    if (!/^\/admin-help\/guides\/(de|en)\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(shot.src))
      problems.push(`${label}: unerwarteter Bildpfad ${shot.src}`);
  };
  for (const language of guideLanguages) {
    const captures = manifest.languages[language];
    if (!captures) {
      problems.push(`${language}: keine Bildschirmfotos`);
      continue;
    }
    for (const guide of guides) {
      const capture = captures[guide.id];
      if (!capture) {
        problems.push(`${language}/${guide.id}: keine Bildschirmfotos`);
        continue;
      }
      if (guide.steps.length < 3 || guide.steps.length > 7)
        problems.push(`${guide.id}: ${guide.steps.length} Schritte (erwartet 3 bis 7)`);
      if (!guide.steps.some(step => step.id === capture.cover.step))
        problems.push(`${language}/${guide.id}: Titelbild ohne Schritt`);
      for (const step of guide.steps) {
        const shot = capture.steps[step.id];
        if (!shot) {
          problems.push(`${language}/${guide.id}/${step.id}: kein Bildschirmfoto`);
          continue;
        }
        inside(shot, `${language}/${guide.id}/${step.id}`);
      }
      for (const id of Object.keys(capture.steps))
        if (!guide.steps.some(step => step.id === id))
          problems.push(`${language}/${guide.id}/${id}: Bildschirmfoto ohne Schritt`);
    }
    for (const id of Object.keys(captures))
      if (!guides.some(guide => guide.id === id)) problems.push(`${language}/${id}: Bildschirmfotos ohne Anleitung`);
  }
  return problems;
}
