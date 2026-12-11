import type { ConnectorProvider } from "./model";
import { CONNECTOR_SETUP } from "./setup-guide";
export type SetupJourneyStep = { label: string; title: string; where: string; instructions: string[]; done: string };
const appSteps: Record<ConnectorProvider, [string[], string[]]> = {
  instagram: [
    [
      "Öffnen Sie „Meine Apps“ bei Meta und wählen Sie „App erstellen“.",
      "Wählen Sie „Messaging und Content auf Instagram verwalten“ und Ihr eigenes Business-Portfolio. Das Instagram-Profil muss dort verfügbar sein.",
    ],
    [
      "Fügen Sie instagram_basic und instagram_content_publish hinzu. Andere Rechte sind für diesen Planer nicht nötig.",
      "Für den eigenen Test: Instagram-Tester einladen und die Einladung in Instagram im Web unter Einstellungen → Website-Berechtigungen → Apps und Websites → Tester-Einladungen annehmen.",
      "Für fremde Konten: In Meta „App-Review abschließen“ öffnen, Advanced Access für diese Rechte beantragen und die App nach Genehmigung live schalten. Meta entscheidet über die Freigabe.",
    ],
  ],
  facebook: [
    [
      "Erstellen Sie unter „Meine Apps“ eine Meta-App für Ihre Website.",
      "Richten Sie Facebook Login und die Pages API ein. Verwendet wird eine Facebook-Seite, kein persönliches Profil.",
    ],
    [
      "Aktivieren Sie pages_show_list, pages_read_engagement und pages_manage_posts.",
      "Zum Testen braucht Ihr Facebook-Konto eine App-Rolle und Veröffentlichungsrechte auf der Seite.",
      "Für weitere Nutzer: Die benötigten Rechte in Meta zur Prüfung einreichen und die App nach Freigabe veröffentlichen.",
    ],
  ],
  threads: [
    [
      "Erstellen Sie bei Meta eine App mit dem Threads-Anwendungsfall.",
      "Verwenden Sie die dort angezeigte Threads App-ID. Die Instagram-Verbindung reicht hierfür nicht.",
    ],
    [
      "Beantragen Sie threads_basic und threads_content_publish.",
      "Eigene Tester in der App hinzufügen und die Einladung im Threads-Konto annehmen.",
      "Für andere Konten die verlangte App-Review abschließen und den Zugriff freigeben lassen.",
    ],
  ],
  linkedin: [
    [
      "Wählen Sie im LinkedIn-Entwicklerportal „Create app“.",
      "Hinterlegen Sie die Angaben zur App und die verlangte zugehörige LinkedIn-Seite.",
    ],
    [
      "Unter „Products“ die Produkte „Share on LinkedIn“ und „Sign In with LinkedIn using OpenID Connect“ hinzufügen.",
      "Für das eigene Profil werden openid, profile und w_member_social benötigt.",
      "Unternehmensseiten sind eine zusätzliche Einrichtung: Community-Management-Zugriff beantragen und erst nach Freigabe die Unternehmensoption im CMS einschalten.",
    ],
  ],
  pinterest: [
    [
      "Erstellen Sie im Pinterest-Entwicklerportal eine eigene App.",
      "Halten Sie Ihr Pinterest-Business-Konto, Ihre Website und Datenschutzseite bereit.",
    ],
    [
      "Beantragen Sie user_accounts:read, boards:read, boards:write, pins:read und pins:write. Diese Rechte verlangt Pinterest für das Lesen eigener Pinnwände und das Erstellen eigener Pins.",
      "Trial-Zugriff ist zum Testen gedacht; so erstellte Pins sind nur für Sie sichtbar.",
      "Für regulär sichtbare Pins Standard-Zugriff beantragen. Im Portal die verlangten Angaben und den funktionierenden Ablauf zur Prüfung einreichen.",
    ],
  ],
  tiktok: [
    [
      "Erstellen Sie im TikTok-Entwicklerportal eine App mit der Plattform „Web“.",
      "Fügen Sie „Login Kit“ und „Content Posting API“ mit „Upload to TikTok“ hinzu.",
    ],
    [
      "Beantragen Sie user.info.basic und video.upload und folgen Sie den Review-Aufgaben im Portal.",
      "Der Planer überträgt die Videodatei direkt. Eine Domain-Bestätigung ist für diesen Datei-Upload nicht nötig; TikTok verlangt sie bei einer anderen Übergabe per Medien-URL.",
      "Diese Verbindung übergibt in die TikTok-Inbox. Die öffentliche Veröffentlichung bestätigen Sie anschließend in TikTok. Direct Post erfordert eine andere, von TikTok genehmigte Integration mit video.publish.",
    ],
  ],
  youtube: [
    [
      "Erstellen oder wählen Sie in Google Cloud ein eigenes Projekt.",
      "Öffnen Sie „APIs & Dienste → Bibliothek“ und aktivieren Sie „YouTube Data API v3“.",
    ],
    [
      "Öffnen Sie Google Auth Platform und richten Sie Branding, Zielgruppe und die verlangten Rechtsseiten ein.",
      "Fügen Sie https://www.googleapis.com/auth/youtube.force-ssl als benötigten Zugriff hinzu. Damit kann der Planer Videos privat vorbereiten, ihren Status prüfen und nach Ihrer Freigabe veröffentlichen. Im Testmodus Ihr Google-Konto als Testnutzer aufnehmen.",
      "Für weitere Nutzer beziehungsweise einen dauerhaften produktiven Zugang die von Google verlangte OAuth-Verifizierung erledigen. Bei externen Apps im Testmodus können Refresh-Tokens bereits nach sieben Tagen ablaufen.",
    ],
  ],
  bluesky: [
    [
      "Öffnen Sie in Bluesky „Einstellungen → Erweitert → App-Passwörter“.",
      "Erstellen Sie ein eigenes App-Passwort für Ihren Post-Planer. Eine Entwickler-App brauchen Sie nicht.",
    ],
    [
      "Geben Sie nur das eigens erstellte App-Passwort im geschützten CMS-Feld ein.",
      "Ihr normales Kontopasswort wird nicht benötigt. Für Video-Uploads muss gegebenenfalls die E-Mail-Adresse bei Bluesky bestätigt sein.",
    ],
  ],
};
export function connectionJourney(platform: ConnectorProvider): SetupJourneyStep[] {
  const setup = CONNECTOR_SETUP[platform],
    simple = platform === "bluesky";
  return [
    {
      label: simple ? "App-Passwort" : "App anlegen",
      title: simple ? "Einen eigenen Zugang erstellen" : "Einmal einen Zugang für den Planer anlegen",
      where: "Beim Anbieter",
      instructions: appSteps[platform][0],
      done: simple ? "Ein eigenes App-Passwort liegt vor." : "Die App ist im Entwicklerportal sichtbar.",
    },
    {
      label: "Freigabe prüfen",
      title: "Welche Freigabe brauche ich?",
      where: "Beim Anbieter",
      instructions: appSteps[platform][1],
      done: "Ihr Konto darf die benötigten Funktionen nutzen. Eine gespeicherte App-ID allein bestätigt das noch nicht.",
    },
    {
      label: "Daten eintragen",
      title: simple ? "Handle und App-Passwort eintragen" : "Die beiden Seiten miteinander verbinden",
      where: "Anbieterportal und CMS",
      instructions: simple
        ? [
            "Tragen Sie unten den vollständigen Handle und das App-Passwort ein.",
            "Wählen Sie einen Namen, an dem Sie die Verbindung wiedererkennen.",
          ]
        : [
            "Kopieren Sie die Rücksprungadresse unten unverändert in das Anbieterfeld „Redirect URI“, „Callback URL“ oder „Autorisierte Weiterleitungs-URIs“.",
            ...(platform === "instagram"
              ? [
                  "Unter Facebook Login for Business eine Konfiguration mit Systemnutzer-Token und Instagram-Konto erstellen. Sie muss „Kompatibel mit Instagram-Login“ anzeigen. Die Rücksprungadresse dort registrieren.",
                ]
              : platform === "youtube"
                ? ["Legen Sie unter „Clients“ einen OAuth-Client vom Typ „Webanwendung“ an."]
                : []),
            "Kopieren Sie " + setup.clientIdLabel + " und das zugehörige Secret in die gleichnamigen CMS-Felder.",
            ...(platform === "instagram"
              ? ["Zusätzlich die Konfigurations-ID eintragen. Für neue Apps „Unified Login“ verwenden."]
              : []),
            "Wählen Sie „App-Daten speichern“. Das Secret bleibt im geschützten Serverbereich.",
          ],
      done: simple
        ? "Die Eingabefelder sind vollständig."
        : "Das CMS zeigt „App gespeichert“. Ihr Konto wird erst im nächsten Schritt verbunden.",
    },
    {
      label: "Konto verbinden",
      title: "Mit dem richtigen Konto anmelden",
      where: "Vom CMS zur offiziellen Anmeldung",
      instructions: simple
        ? ["Wählen Sie „Bluesky verbinden und prüfen“.", "Das CMS prüft den Handle und den Kontozugriff."]
        : [
            "Klicken Sie unten auf „Bei " +
              (platform === "youtube"
                ? "YouTube"
                : platform === "instagram"
                  ? "Instagram"
                  : platform === "linkedin"
                    ? "LinkedIn"
                    : platform === "pinterest"
                      ? "Pinterest"
                      : platform === "threads"
                        ? "Threads"
                        : platform === "facebook"
                          ? "Facebook"
                          : "TikTok") +
              " anmelden“. Ihr normales Passwort geben Sie ausschließlich beim Anbieter ein.",
            ...(platform === "instagram"
              ? [
                  "Wählen Sie Ihr eigenes Business-Portfolio und das gewünschte Instagram-Profil. Prüfen Sie beides vor „Weiter“.",
                  "Fehlt das Profil: In Meta Business Suite → Einstellungen → Konten → Instagram-Konten prüfen, ob das Profil zum Portfolio gehört und Ihr Facebook-Konto unter „Personen“ mindestens „Inhalte“ verwalten darf. Accounts Center allein genügt nicht.",
                ]
              : []),
            "Prüfen Sie den angeforderten Zugriff und bestätigen Sie die Anmeldung. Kehren Sie danach ins CMS zurück.",
            "Wählen Sie das bestätigte Konto aus und klicken Sie „Ausgewähltes Konto verbinden“. Fehlt es, prüfen Sie die Kontorolle und App-Freigabe beim Anbieter.",
          ],
      done: "Das gewünschte Konto wird mit dem Status „Verbunden“ angezeigt.",
    },
    {
      label: "Ersten Beitrag planen",
      title: platform === "tiktok" ? "Die erste Inbox-Übergabe planen" : "Den ersten automatischen Beitrag planen",
      where: "Im Post-Planer",
      instructions: [
        "Wählen Sie ein Design oder laden Sie einen fertigen Beitrag hoch. Ergänzen Sie die Caption.",
        "Wählen Sie „" +
          (platform === "tiktok" ? "TikTok · zur Inbox übergeben" : "automatisch nach Freigabe") +
          "“, das verbundene Konto und einen zukünftigen Termin.",
        "Bereiten Sie die Medien vor. Prüfen Sie alle Bilder beziehungsweise das Video und bestätigen Sie die Versandfreigabe.",
        platform === "tiktok"
          ? "Der Planer übernimmt den Upload zur gewählten Zeit. Anschließend das Video in der TikTok-Inbox prüfen und selbst veröffentlichen."
          : "Der Status „Geplant“ bestätigt die Warteschlange. Der Browser darf geschlossen werden. Erst „Veröffentlicht“ bestätigt die erfolgreiche Anbieterantwort.",
      ],
      done:
        platform === "tiktok"
          ? "Das Video ist in TikTok zur Fertigstellung verfügbar."
          : "Ihr erster Beitrag ist freigegeben und in der Warteschlange.",
    },
  ];
}
