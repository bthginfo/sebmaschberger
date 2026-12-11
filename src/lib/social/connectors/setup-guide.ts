import type { ConnectorProvider } from "./model";

type SetupGuide = { url: string; product: string; clientIdLabel: string; steps: string[]; review: string };
export const CONNECTOR_SETUP: Record<ConnectorProvider, SetupGuide> = {
  instagram: {
    url: "https://developers.facebook.com/apps/",
    clientIdLabel: "Meta App-ID",
    product:
      "Neue Meta-Apps verwenden die Instagram API mit Unified Login. Dafür brauchen Sie ein Business-Portfolio, Meta App-ID, Meta App-Secret und die Konfigurations-ID.",
    steps: [
      "Instagram als Business- oder Creator-Konto verwenden. Das Profil muss dem ausgewählten Business-Portfolio gehören oder dort freigegeben sein; Accounts Center allein ersetzt dies nicht. Eine Facebook-Seite ist nicht erforderlich.",
      "Meta-App mit „Messaging und Content auf Instagram verwalten“ erstellen und dem eigenen Business-Portfolio zuordnen. Unter Berechtigungen instagram_basic und instagram_content_publish hinzufügen.",
      "Unter Facebook Login for Business eine allgemeine Konfiguration mit Systemnutzer-Token und erforderlichen Instagram-Konten anlegen. Nur Profilzugriff und Veröffentlichung auswählen. Die Konfiguration muss „Kompatibel mit Instagram-Login“ anzeigen.",
      "Die Callback-Adresse unten in der Unified-Login-Einrichtung unverändert registrieren. Meta App-ID, Meta App-Secret und Konfigurations-ID hier speichern; dann anmelden, Portfolio auswählen und das bestätigte Instagram-Profil verbinden.",
      "Nur für vorhandene Apps mit bisherigem Instagram Login: diesen Modus im CMS wählen, Instagram App-ID und Instagram App-Secret verwenden, instagram_business_basic und instagram_business_content_publish freigeben. Bestehende Verbindungen nicht ungefragt umstellen.",
    ],
    review:
      "Eigene Testkonten brauchen eine App-/Instagram-Testerrolle und die in Instagram im Web angenommene Einladung. Für fremde Kundenkonten verlangt Meta Live-/Advanced Access und App Review, gegebenenfalls Unternehmensprüfung. Systemnutzer-Tokens können ablaufen oder widerrufen werden; bei Ablauf hier erneut anmelden. Das CMS ersetzt keine Meta-Freigabe.",
  },
  facebook: {
    url: "https://developers.facebook.com/apps/",
    clientIdLabel: "Meta App-ID",
    product: "Meta-App mit Facebook Login und Pages API. Sie benötigen eine verwaltete Facebook-Seite.",
    steps: [
      "Meta-App anlegen und Facebook Login sowie Pages API einrichten.",
      "Die Callback-Adresse als gültige OAuth Redirect-URI erlauben und die genannten Seitenrechte freigeben.",
      "App-ID und App-Secret hier speichern; anschließend bei Facebook anmelden.",
      "Im CMS die vom Anbieter bestätigte Seite ausdrücklich auswählen. Persönliche Profile sind hier keine Veröffentlichungsziele.",
    ],
    review:
      "Für Personen außerhalb der App-Rollen sind die benötigten Rechte von Meta prüfen und freigeben zu lassen. Die anmeldende Person benötigt zusätzlich die passenden Rechte auf der Zielseite.",
  },
  threads: {
    url: "https://developers.facebook.com/apps/",
    clientIdLabel: "Threads App-ID",
    product: "Meta-App mit Threads-Anwendungsfall und eigener Threads-Konfiguration.",
    steps: [
      "Threads-Anwendungsfall in Meta anlegen.",
      "Die Callback-Adresse und die Threads-Rechte im Entwicklerportal eintragen.",
      "Threads App-ID und App-Secret hier speichern. Instagram-Tokens funktionieren dafür nicht.",
      "Bei Threads anmelden und das bestätigte Profil im CMS auswählen.",
    ],
    review:
      "Tester müssen zur App passen; weitere Kundennutzer benötigen den von Meta verlangten freigegebenen Zugriff. Eine andere Meta-Integration erteilt nicht automatisch Threads-Rechte.",
  },
  linkedin: {
    url: "https://www.linkedin.com/developers/apps",
    clientIdLabel: "LinkedIn Client-ID",
    product: "LinkedIn-App mit „Share on LinkedIn“ und „Sign In with LinkedIn using OpenID Connect“.",
    steps: [
      "Eigene LinkedIn-App und die genannten Produkte einrichten.",
      "Die Callback-Adresse im Bereich Auth als Redirect-URL hinterlegen.",
      "Client-ID und Client-Secret hier speichern. Für Unternehmensseiten die zusätzliche Option erst nach genehmigtem Community-Management-Zugriff aktivieren.",
      "Mit LinkedIn anmelden und das angebotene Profil beziehungsweise die berechtigte Unternehmensseite auswählen.",
    ],
    review:
      "Profilbeiträge und Unternehmensseiten haben unterschiedliche Rechte. Unternehmensseiten benötigen zusätzlich Produktfreigabe und eine passende Seitenrolle; eine Client-ID allein reicht nicht.",
  },
  pinterest: {
    url: "https://developers.pinterest.com/apps/",
    clientIdLabel: "Pinterest App-ID",
    product: "Pinterest-App mit Zugriff auf eigene Pinnwände und Pins.",
    steps: [
      "Pinterest-Entwickler-App anlegen und die unten genannten Rechte beantragen.",
      "Die Callback-Adresse als Redirect-URI hinterlegen.",
      "App-ID und App-Secret hier speichern und bei Pinterest anmelden.",
      "Die bestätigte eigene öffentliche Pinnwand im CMS auswählen.",
    ],
    review:
      "Im Trial-Zugang sehen Sie die erstellten Pins nur selbst. Reguläre öffentliche Sichtbarkeit benötigt Standard-Zugriff von Pinterest.",
  },
  tiktok: {
    url: "https://developers.tiktok.com/portal/apps",
    clientIdLabel: "TikTok Client-Key",
    product: "TikTok-App mit Login Kit und Content Posting API für „Upload to TikTok“.",
    steps: [
      "TikTok-Entwickler-App mit Web-Plattform anlegen und Login Kit sowie Content Posting API hinzufügen.",
      "Die Callback-Adresse in Login Kit eintragen. user.info.basic und video.upload beantragen und die App-Prüfung abschließen.",
      "Client-Key und Client-Secret hier speichern. Danach mit TikTok anmelden und das bestätigte Konto auswählen.",
      "In TikTok unter „Manage URL properties“ die eigene HTTPS-Website oder den Präfix /api/social/publishing-media/ verifizieren. Der Planer stellt die freigegebene Datei über eine kurzlebige signierte Adresse bereit. TikTok ruft sie erst zum Termin ab. Danach den Beitrag in der TikTok-Inbox fertigstellen.",
    ],
    review:
      "Hier wird zur TikTok-Inbox übergeben, nicht automatisch öffentlich gepostet. TikTok Direct Post ist für ein reines internes Upload-Tool eigener oder betreuter Konten nicht zugelassen; eine erfolgreiche Anmeldung hebt diese Grenze nicht auf. TikTok erlaubt derzeit höchstens zehn Redirect-URIs pro App.",
  },
  youtube: {
    url: "https://console.cloud.google.com/apis/library/youtube.googleapis.com",
    clientIdLabel: "Google OAuth Client-ID",
    product: "Google-Cloud-Projekt mit YouTube Data API v3 und OAuth-Client vom Typ „Webanwendung“.",
    steps: [
      "YouTube Data API v3 im eigenen Google-Projekt aktivieren.",
      "OAuth-Zustimmungsbildschirm mit korrektem App-Namen, Supportkontakt und den eigenen veröffentlichten Rechtsseiten einrichten.",
      "Web-OAuth-Client anlegen und die Callback-Adresse bei den autorisierten Weiterleitungs-URIs hinterlegen. Client-ID und Client-Secret hier speichern.",
      "Mit Google anmelden und den bestätigten YouTube-Kanal auswählen. Bei jedem Video angeben, ob es speziell für Kinder bestimmt ist.",
    ],
    review:
      "Google kann eine OAuth-Prüfung für den Kontozugriff verlangen. Eine YouTube-Compliance-Prüfung wird unter anderem für zusätzliche Quoten benötigt. Sichtbarkeit und Verarbeitung werden pro Video geprüft; gespeicherte App-Daten bestätigen noch keinen erfolgreichen Upload.",
  },
  bluesky: {
    url: "https://bsky.app/settings/app-passwords",
    clientIdLabel: "",
    product: "Keine Entwickler-App nötig. Verwenden Sie ein eigenes Bluesky-App-Passwort.",
    steps: [
      "Im eigenen Bluesky-Konto unter App-Passwörter einen Zugang für diesen Planer erstellen.",
      "Handle und dieses App-Passwort unten eingeben. Das normale Kontopasswort wird nicht benötigt.",
      "Eine Bezeichnung wählen und „Bluesky verbinden und prüfen“ ausführen.",
      "Für Videos gegebenenfalls die E-Mail-Adresse im Bluesky-Konto bestätigen.",
    ],
    review:
      "Hier werden bei Bluesky gehostete Konten unterstützt. Das eingegebene App-Passwort wird nur zum Sitzungsaustausch verwendet und danach aus dem Formular entfernt.",
  },
};

export const APP_OWNERSHIP_HELP = {
  heading: "Einmal einrichten oder für jedes Konto?",
  app: "Die Vorbereitung erledigen Sie einmal je Plattform in diesem CMS. Danach können Sie mehrere berechtigte Konten verbinden. Jedes Konto meldet sich selbst an und bestätigt den Zugriff.",
  customer:
    "Jedes Kundenkonto braucht seine eigene Zustimmung. Niemand erhält dadurch Zugriff auf andere Konten. Die Verbindung lässt sich später wieder trennen.",
  installation:
    "Ein getrenntes Kunden-CMS hat eine eigene Einrichtung. Ein gemeinsamer Kantiq-Zugang für alle Kunden-CMS wäre eine zusätzliche zentrale Anbindung; diese ist hier noch nicht enthalten.",
  external:
    "Die erste Vorbereitung und mögliche Prüfungen erledigen Sie beim Anbieter. Die Daten tragen Sie danach hier ein. Anschließend starten Sie die Anmeldung, wählen das Konto und verwalten die Verbindung direkt im CMS.",
};
