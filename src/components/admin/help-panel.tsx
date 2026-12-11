"use client";

import { HelpCards } from "./help-cards";
import { capturedGuides, HelpGuides, type GuideTarget } from "./help-guide-viewer";
import { guideSearchText, helpGuides, visibleGuides } from "@/lib/help-guides";
import { useAdminLanguage } from "./admin-language";
import { useContext, useMemo, useState } from "react";
import { CreatorLibraryContext } from "./section-library-context";
import { sectionLibrary } from "@/lib/section-library";
import { ArrowRight, Button, CircleHelp, Download, Notice, SearchField } from "./admin-ui";
import { SectionPreview as SectionDiagram } from "./section-preview";
import type { AdminView } from "./admin-app";
import { contextualHelp } from "./guided-tour";

/**
 * Short text guides for everything the visual step-by-step guides (src/lib/help-guides.ts) do not show: technical
 * settings, SEO, icons and versions. `view` keeps a guide to the people whose navigation contains that area.
 */
const guides: { id: string; view: AdminView; title: string; terms: string; paragraphs: string[] }[] = [
  {
    id: "new-pages",
    view: "pages",
    title: "Eine neue Seite anlegen",
    terms: "neue seite erstellen anlegen adresse url navigation",
    paragraphs: [
      "Öffnen Sie „Seiten bearbeiten“ und wählen Sie in der Übersicht „Neue Seite“. „Unterseite anlegen“ im Menü einer Karte legt die Seite unterhalb dieser Adresse an. Geben Sie den Seitennamen und eine kurze, eindeutige Seitenadresse ein.",
      "Fügen Sie Abschnitte aus der Bibliothek hinzu und bearbeiten Sie Texte direkt in der Vorschau. Unter „SEO & Seiteneinstellungen“ legen Sie Titel, Beschreibung und Vorschaubild fest.",
      "Eine neue Seite erscheint nicht automatisch im Menü. Ergänzen Sie den Link unter „Einstellungen → Navigation & Fußbereich“, wenn sie dort erreichbar sein soll. Speichern und veröffentlichen Sie den Entwurf nach der Prüfung.",
    ],
  },
  {
    id: "canvas",
    view: "editor",
    title: "Karten direkt auf der Seite bearbeiten",
    terms: "canvas karte card eintrag hinzufügen duplizieren löschen bearbeiten",
    paragraphs: [
      "Klicken Sie einen Abschnitt in der Vorschau an. Seine Werkzeugleiste bietet das Einfügen, Verschieben, Duplizieren und Entfernen von Abschnitten.",
      "Wählen Sie eine Karte oder einen anderen wiederkehrenden Eintrag aus. Über die zugehörige Werkzeugleiste ergänzen Sie weitere Einträge und ändern deren Reihenfolge. Die Inhalte der einzelnen Karten bleiben unabhängig voneinander bearbeitbar.",
      "Texte ändern Sie durch Anklicken direkt im gestalteten Abschnitt. Für Links, Kontaktdaten und weitere Angaben verwenden Sie die beschrifteten Felder rechts. Änderungen bleiben bis zur Veröffentlichung im Entwurf.",
      "Leere Zusatzfelder wie eine Zeile über der Überschrift oder eine zweite Schaltfläche erscheinen nur im ausgewählten Abschnitt, denn die Website zeigt sie nicht. Kopf- und Fußbereich, Kontaktangaben und Öffnungszeiten kommen aus den Einstellungen: Ein Klick darauf nennt die Quelle und öffnet sie.",
    ],
  },
  {
    id: "icons",
    view: "editor",
    title: "Ein Symbol auswählen",
    terms: "icon icons symbol bibliothek suche auswählen",
    paragraphs: [
      "Klicken Sie ein bearbeitbares Symbol in der Vorschau oder die Symbolauswahl eines Eintrags rechts an. Es öffnet sich eine Übersicht mit sichtbaren Symbolen.",
      "Suchen Sie zum Beispiel nach „Haus“, „Vertrag“, „Telefon“ oder „Familie“. Klicken Sie das gewünschte Symbol an. Die Vorschau übernimmt es sofort.",
      "Über „Kein Symbol“ entfernen Sie das Symbol aus dem jeweiligen Eintrag. Alle Änderungen werden erst mit dem Entwurf gespeichert.",
    ],
  },
  {
    id: "navigation-footer",
    view: "settings",
    title: "Menü und Fußbereich ändern",
    terms: "navigation menü footer fußbereich links spalten sortieren",
    paragraphs: [
      "Unter „Einstellungen → Navigation & Fußbereich“ bearbeiten Sie Bezeichnungen, Linkziele und Reihenfolge des Hauptmenüs. Klicken Sie auf „Linkziel“, wählen Sie zuerst die Seite und bei Bedarf einen Abschnitt dieser Seite. Mit den Pfeilen verschieben Sie einen Menüpunkt.",
      "Im Fußbereich lassen sich Kontaktaufruf, Texte und Linkspalten bearbeiten. Ergänzen oder entfernen Sie einzelne Links und entscheiden Sie, ob Anschrift, Kontaktdaten und Bürozeiten angezeigt werden.",
      "Änderungen an Menü und Fußbereich gelten für alle Seiten. Speichern Sie den Entwurf und veröffentlichen Sie ihn anschließend im Seiteneditor.",
      "Im Seiteneditor führt ein Klick auf den Kopf- oder Fußbereich der Vorschau mit „Navigation bearbeiten“ oder „Fußbereich bearbeiten“ direkt hierher.",
    ],
  },
  {
    id: "design",
    view: "design",
    title: "Farben, Schrift und Abstände ändern",
    terms: "gestaltung design radius rahmen animation typography spalten",
    paragraphs: [
      "Wählen Sie im Seitenaufbau einen Abschnitt und wechseln Sie rechts zu „Gestaltung“. Die Farbschemata sorgen für zusammenpassende Vorder- und Hintergründe.",
      "Eigene Farben, Schriftgröße, Abstände, Spalten, Bildseite und Ecken lassen sich je Abschnitt einstellen. Manche Einstellungen wirken sich nur auf passende Bausteine aus; eine Spaltenzahl betrifft zum Beispiel eine Liste mit mehreren Einträgen.",
      "Die Grundeinstellungen für die ganze Website finden Sie unter „Einstellungen → Gestaltung“. Achten Sie bei eigenen Farben darauf, dass Text gut lesbar bleibt. Prüfen Sie Ihre Änderungen auch auf einem Smartphone.",
    ],
  },
  {
    id: "smtp",
    view: "settings",
    title: "E-Mail-Benachrichtigungen einrichten",
    terms: "smtp host port tls passwort versand test email",
    paragraphs: [
      "Öffnen Sie „Einstellungen → E-Mail-Versand“. Die benötigten Zugangsdaten erhalten Sie von Ihrem E-Mail-Anbieter. Häufig wird Port 587 mit STARTTLS oder Port 465 mit direktem TLS verwendet.",
      "Tragen Sie Server, Port, Benutzername und Passwort ein. Geben Sie eine freigegebene Absender-Adresse und die gewünschte Empfänger-Adresse für Anfragen an. Aktivieren und speichern Sie die Verbindung.",
      "„Test-E-Mail senden“ schickt ausdrücklich eine Nachricht an die gespeicherte Empfänger-Adresse. Prüfen Sie bei Problemen auch den Spam-Ordner und die Anmeldedaten. Anfragen bleiben unabhängig vom E-Mail-Versand unter „Anfragen“ erhalten.",
    ],
  },
  {
    id: "seo",
    view: "editor",
    title: "Seiten für Suchmaschinen vorbereiten",
    terms:
      "seo aiseo meta suchmaschinen titel beschreibung indexing vorschau teilen share open graph whatsapp linkedin facebook vorschaubild",
    paragraphs: [
      "Öffnen Sie im Editor die Seiteneinstellungen über das Zahnrad oder in der Seitenübersicht „SEO & Seiteneinstellungen“ im Menü einer Karte. Geben Sie jeder Seite einen passenden SEO-Titel und eine kurze Beschreibung, die ihren tatsächlichen Inhalt zusammenfasst. Die Karten der Übersicht zeigen, wo Titel oder Beschreibung fehlen oder zu kurz oder zu lang sind.",
      "Google zeigt einen Titel vollständig, solange er in etwa 580 Pixel passt, meist 55–65 Zeichen. Ohne eigenen SEO-Titel wird der Name der Website nur angehängt, wenn dafür Platz ist. Beschreibungen sind mit 120–155 Zeichen ideal; auf dem Smartphone erscheinen etwa die ersten 120. Dieselbe Regel gilt für Beiträge. „Veröffentlichung prüfen“ nennt geänderte Seiten und Beiträge, deren Titel zu breit oder deren Beschreibung zu kurz oder zu lang ist; das blockiert die Veröffentlichung nicht.",
      "Verwenden Sie verständliche Überschriften und Begriffe, nach denen Kundinnen und Kunden suchen. Ergänzen Sie Inhalte nur dann, wenn sie für die Unternehmen sachlich zutreffen. Keyword-Wiederholungen helfen Ihren Besuchern nicht.",
      "Die Website erzeugt strukturierte Daten, eine Sitemap und maschinenlesbare Hinweise aus den gespeicherten Inhalten. Korrekte Kontaktdaten und eindeutige Seiteninhalte bilden dafür die Grundlage.",
      "Mit „Von Suchmaschinen ausschließen“ wird eine Seite auf noindex gesetzt. Dies ersetzt keinen Passwortschutz. Das Vorschaubild wird beim Teilen der Seite verwendet, soweit der jeweilige Dienst es unterstützt.",
      "Geteilte Links zeigen Titel und Beschreibung aus der Suche. Mit „Eigene Texte fürs Teilen“ unter der Google-Vorschau legen Sie für WhatsApp, LinkedIn oder Facebook eigene Texte fest. Das Standard-Vorschaubild für alle Seiten und Beiträge ohne eigenes Bild wählen Sie unter Einstellungen → Allgemein.",
    ],
  },
  {
    id: "privacy",
    view: "settings",
    title: "Cookie-Hinweis und Statistik verwalten",
    terms: "cookies consent banner google analytics matomo tracking datenschutz",
    paragraphs: [
      "Unter „Einstellungen → Cookies & Statistik“ bearbeiten Sie die Texte des Einwilligungsbanners und hinterlegen bei Bedarf eine Google-Analytics-Mess-ID oder Ihre Matomo-Verbindung.",
      "Statistikdienste werden erst nach einer entsprechenden Einwilligung der Besucher geladen. Lassen Sie die Felder leer, wenn Sie keine Statistikdienste verwenden.",
      "Wenn Sie Dienste hinzufügen oder ändern, prüfen Sie auch die Angaben in Ihrer Datenschutzerklärung. Die Texte dieser Seite können Sie im Seiteneditor wie andere Seiten bearbeiten.",
    ],
  },
  {
    id: "revisions",
    view: "editor",
    title: "Eine frühere Fassung wiederherstellen",
    terms: "version sicherung backup undo rückgängig wiederherstellen",
    paragraphs: [
      "Unter „Versionen“ im Seiteneditor sehen Sie gespeicherte Fassungen. Wählen Sie „Wiederherstellen“, um eine Fassung als neuen Entwurf zu laden.",
      "Dabei wird der aktuelle Entwurf ersetzt. Ungespeicherte Änderungen gehen verloren. Prüfen Sie die wiederhergestellte Fassung vor dem Veröffentlichen.",
      "Eine Inhaltsdatei können Sie unter „Einstellungen → Allgemein“ herunterladen. Diese Sicherung enthält Entwurf und veröffentlichte Inhalte, aber keine Passwörter und keine Kontaktanfragen.",
    ],
  },
];

/**
 * The Help page. `availableViews` are the areas of the person's navigation (role and modules): visual guides, text
 * guides and area guides only cover those. `owner` picks the guides for publishing and the owner's own password.
 * The next-step cards (help-cards.tsx; `commerce`, `appointments`, `onEmail`) lead into the owner's areas such as
 * coaching clients and Google Ads, so they stay with the owner.
 */
export function HelpPanel({
  onNavigate,
  onStartTour,
  onShowInCms,
  availableViews,
  owner = true,
  commerce,
  appointments,
  onEmail,
}: {
  onNavigate: (view: AdminView) => void;
  onStartTour?: () => void;
  onShowInCms?: (target: GuideTarget) => void;
  availableViews?: readonly AdminView[];
  owner?: boolean;
  commerce?: boolean;
  appointments?: boolean;
  onEmail?: () => void;
}) {
  const { t: adminText, language } = useAdminLanguage();
  const enabled = useContext(CreatorLibraryContext);
  const library = sectionLibrary.filter(item => !item.type.startsWith("creator-") || enabled);
  const may = (view: AdminView) => !availableViews || availableViews.includes(view);
  const editsPages = may("editor");
  // Optional areas the account can open get their own short guide with a direct way into the area.
  const areaGuides: { id: string; title: string; terms: string; paragraphs: string[]; view?: AdminView }[] =
    contextualHelp
      .filter(topic => may(topic.view))
      .map(topic => ({
        id: "area-" + topic.view,
        title: topic.area,
        terms: topic.terms,
        paragraphs: [topic.title, topic.text, topic.hint],
        view: topic.view,
      }));
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase(language);
  const visual = useMemo(
    () => capturedGuides(visibleGuides(helpGuides, { views: availableViews ?? [], owner }), language),
    [availableViews, owner, language],
  );
  const visualMatches = query
    ? visual.filter(guide => guideSearchText(guide, adminText, language).includes(query)).length
    : visual.length;
  const allGuides: typeof areaGuides = [...guides.filter(guide => may(guide.view)), ...areaGuides];
  const filtered = allGuides.filter(guide =>
    [adminText(guide.title), guide.terms, ...guide.paragraphs.map(paragraph => adminText(paragraph))]
      .join(" ")
      .toLocaleLowerCase(language)
      .includes(query),
  );
  return (
    <div className="cms-page cms-help-page">
      <div className="cms-page-heading">
        <div>
          <h1>{adminText("Wie können wir helfen?")}</h1>
          <p>
            {adminText(
              visual.length
                ? "Bebilderte Anleitungen Schritt für Schritt und kurze Erklärungen für die Arbeit mit Ihrer Website."
                : "Kurze Anleitungen für die Arbeit mit Ihrer Website.",
            )}
          </p>
        </div>
        <div className="cms-tour-launch-actions">
          {onStartTour && (
            <Button variant="primary" onClick={onStartTour}>
              <CircleHelp size={16} />
              {adminText("Einführung wiederholen")}
            </Button>
          )}
          {editsPages && (
            <Button onClick={() => onNavigate("pages")}>
              {adminText("Seiten bearbeiten")}
              <ArrowRight size={15} />
            </Button>
          )}
        </div>
      </div>
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder={adminText("Zum Beispiel Bild austauschen, Beitrag oder Passwort …")}
        label={adminText("Hilfe durchsuchen")}
      />
      {owner && !query && (
        <HelpCards commerce={commerce} appointments={appointments} onNavigate={onNavigate} onEmail={onEmail} />
      )}
      <HelpGuides
        guides={visual}
        query={query}
        onShowInCms={target => (onShowInCms ? onShowInCms(target) : onNavigate(target.view))}
      />
      <div className="cms-help-layout">
        <section className="cms-help-guides" aria-labelledby="cms-help-more">
          <h2 id="cms-help-more">{adminText(visualMatches ? "Weitere Anleitungen" : "Anleitungen")}</h2>
          {filtered.length ? (
            filtered.map(guide => (
              <details key={guide.id} className="cms-help-guide" open={Boolean(query) || undefined}>
                <summary>{adminText(guide.title)}</summary>
                <div>
                  {guide.paragraphs.map(paragraph => (
                    <p key={paragraph}>{adminText(paragraph)}</p>
                  ))}
                  {guide.view && (
                    <Button onClick={() => onNavigate(guide.view!)}>
                      {adminText("Bereich öffnen")}
                      <ArrowRight size={15} />
                    </Button>
                  )}
                </div>
              </details>
            ))
          ) : visualMatches ? (
            <p className="cms-hint">{adminText("Zu diesem Suchbegriff passen die bebilderten Anleitungen oben.")}</p>
          ) : (
            <Notice>
              {adminText(
                "Zu diesem Suchbegriff gibt es keine Anleitung. Versuchen Sie es mit „Bild“, „Anfrage“, „E-Mail“ oder „Veröffentlichen“.",
              )}
            </Notice>
          )}
        </section>
        <aside className="cms-help-aside">
          <div>
            <h2>{adminText("Gut zu wissen")}</h2>
            <p>
              {adminText(
                "Ein Entwurf ist noch nicht öffentlich. Erst „Veröffentlichen“ gibt die gespeicherten Inhalte für alle Besucher frei.",
              )}
            </p>
          </div>
          <div>
            <h3>{adminText("Tastatur")}</h3>
            <dl>
              <div>
                <dt>
                  <kbd>{adminText("Strg")}</kbd> + <kbd>K</kbd>
                </dt>
                <dd>{adminText("Schnell finden")}</dd>
              </div>
              <div>
                <dt>
                  <kbd>{adminText("Strg")}</kbd> + <kbd>S</kbd>
                </dt>
                <dd>{adminText("Entwurf speichern")}</dd>
              </div>
              <div>
                <dt>
                  <kbd>{adminText("Strg")}</kbd> + <kbd>Z</kbd>
                </dt>
                <dd>{adminText("Änderung rückgängig")}</dd>
              </div>
              <div>
                <dt>
                  <kbd>Esc</kbd>
                </dt>
                <dd>{adminText("Dialog schließen")}</dd>
              </div>
              <div>
                <dt>
                  <kbd>Tab</kbd>
                </dt>
                <dd>{adminText("Zum nächsten Feld")}</dd>
              </div>
            </dl>
            <p className="cms-hint">
              {adminText(
                "Auf dem Mac verwenden Sie ⌘ statt Strg. In Textfeldern gelten die üblichen Tastaturbefehle des Browsers.",
              )}
            </p>
          </div>
          {owner && (
            <a href="/api/admin/export" className="cms-text-link" download>
              <Download size={16} />
              {adminText("Inhalte sichern")}
            </a>
          )}
        </aside>
      </div>
      {editsPages && (
        <section className="cms-help-library">
          <h2>{adminText("Ihre Abschnittsbibliothek")}</h2>
          <p>
            {adminText("Alle {count} Bausteine sind im Seiteneditor unter „Abschnitt hinzufügen“ verfügbar.", {
              count: library.length,
            })}
          </p>
          <div>
            {library
              .filter(
                item =>
                  !query ||
                  [adminText(item.name), adminText(item.description)]
                    .join(" ")
                    .toLocaleLowerCase(language)
                    .includes(query),
              )
              .map(item => (
                <div key={item.type}>
                  <SectionDiagram type={item.type} mini />
                  <div>
                    <strong>{adminText(item.name)}</strong>
                    <span>{adminText(item.description)}</span>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
