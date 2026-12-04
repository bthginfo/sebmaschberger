# Muster und Anti-Muster für moderne öffentliche Seiten

Lies diese Datei in der Phase Gestaltung, nach [Design und Inhalte](design-and-content.md) und [Frontend-Richtungen](frontend-directions.md). Sie sammelt Abschnittsmuster, die sich in Kundenprojekten bewährt haben, und die Fehler, die erst in mehreren Entwurfsrunden sichtbar wurden. Die Untergrenzen zum Messen stehen im [Qualitätsmaßstab](quality-bar.md).

## Was mehrere Entwurfsrunden gelehrt haben

In einer Runde mit zehn Entwürfen für eine Kanzlei hat der Auftraggeber dieselben Punkte wiederholt beanstandet. Jeder Punkt ist hier als Regel formuliert, damit der erste Entwurf ihn bereits erfüllt.

| Rückmeldung im Kern | Regel für den ersten Entwurf |
| --- | --- |
| Der Einstieg ist oft viel zu groß. | Der erste Bildschirm zeigt Angebot, Hauptaktion, Belege und den Anfang des nächsten Abschnitts. Eine Überschrift mit drei Wörtern braucht keine 8 rem. |
| Zu textlastig, zu wenig Bilder, zu sehr Standard. | Jeder Abschnitt trägt ein Foto, eine bedienbare UI-Karte oder eine starke typografische Geste. Höchstens zwei reine Textabschnitte folgen aufeinander. |
| Ein Mittelweg, nicht nur Bilder: modern, ein wenig wie SaaS, auf iOS-Niveau. | Fotos zeigen Menschen, Orte und Arbeit. UI-Karten zeigen Zustände, Zahlen und nächste Schritte. Beides wechselt sich ab. |
| Alle Entwürfe unterschiedlich, nur Logo und Farbwelt sind gesetzt. | Entwürfe unterscheiden sich in mindestens drei der fünf Achsen unter [Mehrere Designsprachen](#mehrere-designsprachen-entwerfen), nicht nur in der Farbe. |
| Ein paar leicht animierte Elemente. | Ein bewegtes Element pro Abschnitt, mit lesbarem Endzustand ohne Unterstützung des Browsers. |
| Auf dem Smartphone noch nicht gut, immer noch Fehler. | Jede Seite wird auf iPhone und Android mit echter Bewegung über jeden Bildschirm geprüft, mit `npm run review:mobile`. |
| Bilder werden zu oft wiederholt. | Kein Bild zweimal auf einer Seite, jedes Thema mit eigenem Motiv. `npm run review:links` meldet Wiederholungen. |
| Das lässt sich nicht anklicken. | Was wie ein Link aussieht, ist einer, und die ganze Karte reagiert. `npm run review:links` prüft Trefferflächen. |

## Musterkatalog

Jedes Muster hat eine Aufgabe. Setze es ein, wenn der Inhalt diese Aufgabe stellt, und lass es weg, wenn nur die Fläche gefüllt würde. „Im Starter“ nennt den vorhandenen Baustein; alle Texte, Bilder und Links bleiben im CMS.

### Kompakter Einstieg mit Hauptaktion und Belegchips

- **Wann:** Dienstleistung, Beratung, Praxis, Handwerk. Besucher wollen in Sekunden wissen, was angeboten wird und wie es weitergeht.
- **Aufbau:** H1 mit dem Angebot in Klartext, ein bis zwei Sätze, eine Hauptaktion und eine leise zweite Aktion, darunter drei Belegchips mit Symbol (höchstens etwa 35 Zeichen je Chip). Daneben oder darunter ein eigenes Hauptmotiv. Der nächste Abschnitt beginnt im ersten Bildschirm.
- **Nicht:** Chips mit Werbefloskeln („Höchste Qualität“), erfundenen Zahlen oder Bewertungen. Ein Chip ist eine überprüfbare Tatsache: „Feste Ansprechperson“, „Festpreis oder Tagessatz“, „Vor Ort oder per Video“.
- **Im Starter:** Bildbühne (`showcase-hero`) mit Einträgen als Belegchips. Die Profile `services`, `consulting` und `portfolio` beginnen damit.

### Status-Widget „Jetzt geöffnet“

- **Wann:** Erreichbarkeit entscheidet über den nächsten Schritt: Praxis, Kanzlei, Laden, Werkstatt, Hotline.
- **Aufbau:** Eine deckende Karte auf dem Hauptmotiv oder im Kontaktbereich: Punkt, Zustand („Jetzt geöffnet“ / „Geschlossen“) und Detail („bis 17:00 Uhr“ / „öffnet morgen um 08:00 Uhr“). Der Zustand wird im Browser berechnet, die statische Seite zeigt die erste Zeile der Öffnungszeiten.
- **Nicht:** Ohne feste Zeiten einen Live-Zustand vortäuschen. „Termine nach Vereinbarung“ bleibt als Text stehen. Keine erfundenen Zeiten in Entwürfen.
- **Im Starter:** Schalter „Erreichbarkeit im Bild zeigen“ an der Bildbühne; die Zeiten kommen aus den Einstellungen (`openingHours`), berechnet von `src/lib/opening-status.ts`.

### Themen-Suche oder Themen-Chips

- **Wann:** Ab etwa acht Themen, die Besucher in eigenen Worten suchen („Kündigung“, „Unfall“, „Zahnschmerzen“).
- **Aufbau:** Suchfeld mit Beispielbegriffen als Platzhalter, darunter Filter-Chips als Buttons mit `aria-pressed`, Trefferliste mit sofortigem Ergebnis, leerer Zustand mit direktem Kontaktweg. Suchbegriffe und Synonyme im CMS pflegbar.
- **Nicht:** Bei drei bis fünf Themen. Dann genügen direkte Karten oder ein Register mit Tabs.
- **Im Starter:** Themen-Suche (`topic-search`, seit 1.55): Suchfeld mit Beispielbegriffen, Kategorie-Chips aus der Zusatzzeile, Trefferzahl und leerer Zustand mit Kontaktweg. Je Thema pflegen Sie Suchbegriffe und Synonyme; die Suche filtert im Browser, ohne Anfrage pro Tastendruck, und findet „Kündigung“ auch als „kuendigung“. Jedes Thema kann direkt zu `/kontakt?thema=…` führen, das Formular übernimmt den Betreff. Das Profil `consulting` beginnt damit. Bei wenigen Themen genügen Themenverzeichnis (`editorial-index`) oder filterbare Projektübersicht (`project-index`).

### Bento mit Bild und UI-Karte

- **Wann:** Vier bis sechs unterschiedlich gewichtete Fakten: eine Kennzahl, ein Ablauf, eine Person, ein Ort, ein Foto.
- **Aufbau:** Die wichtigste Aussage bekommt die größte Kachel. Mindestens eine Kachel ist ein Foto, mindestens eine eine UI-Karte mit Zustand oder Zahl. Gleichmäßige Abstände (10–18 px), ein Radius, keine Schlagschatten-Orgie.
- **Nicht:** Für gleichrangige Leistungen. Ein Bento mit sechs gleich großen Kacheln ist ein Kartenraster.
- **Im Starter:** Kennzahlen (`stats`) erscheinen in den Profilen als Bento mit Akzentkachel. Mit einem Bild im Abschnitt (seit 1.55) steht daneben eine Fotokachel.

### Gesichterreihe

- **Wann:** Ein Team mit echten, freigegebenen Porträts und die Person ist Teil der Entscheidung (Beratung, Medizin, Recht).
- **Aufbau:** Vier bis sieben runde Porträts, leicht überlappend, daneben „Ihre Ansprechpersonen“ als Link zur Teamseite. Auf dem Telefon in einer Zeile ohne Umbruch.
- **Nicht:** Mit Platzhaltern oder einer einzelnen Person. Dann eine Personenkarte mit Foto, Rolle und direkten Kontaktwegen.
- **Im Starter:** Gesichterreihe (`face-row`, seit 1.55). Sie zeigt die Personen der Seite, auf die ihr Link zeigt (meist `/team`), bis zu sieben Porträts und „+n“ für weitere; Personen ohne Foto erscheinen mit Initialen. Gepflegt werden die Personen nur auf der Teamseite. Das Profil `consulting` zeigt sie unter der Themen-Suche. Eine einzelne Person erscheint in den Profilen als kompakte Karte mit E-Mail- und Telefon-Schaltflächen (`team`).

### Schritte

- **Wann:** Der Ablauf nimmt Unsicherheit: Erstgespräch, Angebot, Umsetzung, Übergabe.
- **Aufbau:** Drei bis fünf Karten mit Nummer, kurzem Titel und zwei Sätzen. Ein Link „Ablauf im Detail“ führt zur Unterseite.
- **Nicht:** Für mehr als sechs Schritte oder für Leistungen ohne Reihenfolge.
- **Im Starter:** Ablauf (`steps`), in den Profilen als Karten mit Nummernkreis.

### Kapitelleiste

- **Wann:** Lange Detailseiten ab etwa fünf Abschnitten, zum Beispiel ein Rechtsgebiet, eine Behandlung oder eine Leistung.
- **Aufbau:** Unter der Kopfleiste haftende Leiste mit Sprungmarken, aktuelle Stelle mit `aria-current="true"`, auf dem Telefon waagerecht scrollbar. Deckender Hintergrund (siehe Qualitätsmaßstab).
- **Nicht:** Auf kurzen Seiten oder als zweite Hauptnavigation.

### Ratgeberkarten

- **Wann:** Es gibt echte Ratgebertexte, die eine konkrete Situation beantworten.
- **Aufbau:** Titel als Situation („Kündigung erhalten?“), ein Satz Antwort, Lesedauer, eigenes Motiv oder Symbol. Die ganze Karte ist ein Link.
- **Nicht:** Als Platzhalter ohne Inhalt oder mit „Mehr erfahren“ ohne Ziel.
- **Im Starter:** Karten (`cards`) mit Symbol, Lesedauer in der Zusatzzeile und Link auf eine Sprungmarke der Ratgeberseite; das Beispiel `tax-office` macht die ganze Karte zum Link.

### Abschluss-CTA

- **Wann:** Am Ende jeder Seite, die zu einer Handlung führen soll.
- **Aufbau:** Eine konkrete Handlung als Überschrift („Termin für ein Erstgespräch wählen“), ein Satz zum Ablauf, eine Hauptaktion, daneben der zweite Weg (Telefon). Kontrastfläche in der Akzentfarbe.
- **Nicht:** Die Überschrift des Einstiegs wiederholen oder zwei gleich starke Hauptaktionen anbieten.

### Leistungsregister mit Tabs

- **Wann:** Drei bis sechs Leistungen mit je Umfang, Ergebnis und Link.
- **Aufbau:** Links die Liste als Tabs, rechts Bild und Detailkarte des gewählten Eintrags. Auf dem Telefon springt die Auswahl zur Detailkarte.
- **Im Starter:** Leistungen (`services`).

## Anti-Muster

| Anti-Muster | Woran du es erkennst | Besser |
| --- | --- | --- |
| Übergroßer Einstieg | Der Einstieg füllt mehr als einen Bildschirm, der nächste Abschnitt ist nicht zu ahnen, die Hauptaktion liegt auf dem Telefon unter dem Rand. | Bildschirmhöhe als Obergrenze, H1 nach Wortzahl skalieren, Bild auf dem Telefon kleiner und nach der Hauptaktion. |
| Textwüste | Drei Abschnitte hintereinander bestehen aus Überschrift und Absatz. Karten haben mehr als vier Zeilen Fließtext. | Text kürzen und in Chips, Schritte, Kennzahlen oder ein Foto mit Bildunterschrift übersetzen. |
| Austauschbare Leistungskarten | Drei oder sechs gleiche Karten mit Symbol, Titel und zwei Zeilen. Logo tauschen, und die Seite passt zu jedem Anbieter. | Leistungsregister mit Detail, Bento mit Gewichtung oder ein konkretes Beispiel je Leistung. |
| Bildwiederholung | Dieselbe Datei erscheint zweimal auf einer Seite, mehrere Unterseiten beginnen mit demselben Foto, ein Ausschnitt steht neben seinem Ausgangsbild. | Ein Motiv je Thema. Bei wenig Material Ausschnitte in getrennten Abschnitten oder UI-Karten statt Fotos. |
| 0815-Raster | Jeder Abschnitt hat denselben Kopf (H2 links, Satz rechts), dieselben Abstände, dieselben Karten. | Maßstab und Dichte wechseln: Bildbühne, kompakte Liste, Bento, Zitat, Schritte. |
| Scheinlinks | Pfeil, Chevron oder „Mehr“ ohne Link. Ein Label über einer Karte fängt den Klick ab. | Echter Link mit Ziel, gestreckter Link über die ganze Karte, dekorative Ebenen mit `pointer-events: none`. |
| Durchsichtige Leisten | Beim Zurückscrollen scheint Text durch Kopf-, Kapitel- oder Anrufleiste, besonders in Safari. | Deckender Hintergrund oder Blur mit `-webkit-backdrop-filter` und Tönung ab 0,85. |
| Hängende Einblendungen | Karten bleiben in WebKit halb transparent, Zähler stehen auf 0. | Endzustand als Grundzustand, Animation nur als Ergänzung (siehe [Bewegung](#bewegung)). |
| Hover als einzige Information | Details erscheinen nur beim Überfahren, auf Touch bleibt ein Hover-Zustand kleben. | Information sichtbar setzen, Hover-Bewegung nur unter `@media (hover: hover)`. |

## Mehrere Designsprachen entwerfen

Werden mehrere Entwürfe bestellt, bleiben Inhalt, Logo und Farbwelt gleich. Unterschiedlich werden fünf Achsen. Jede Richtung bekommt außerdem eine eigene Informationsarchitektur, nicht nur eine andere Oberfläche.

| Achse | Mögliche Pole |
| --- | --- |
| Typografie | Grotesk mit enger Laufweite · Serife mit kursivem Akzent · Mono für Daten · kondensierte Plakatschrift |
| Raster | asymmetrisch 7 + 5 · Seitenleiste mit Inhalt · Bento · Magazinspalten · geteilte Bildschirme |
| Navigation | Kopfleiste · schwebende Kapsel · Seitenleiste mit Suche · Tab-Leiste auf dem Telefon · geführter Weg in Schritten |
| Bildführung | randlose Fotos · gerahmte Bildkarten · Duoton · Porträts zuerst · UI-Karten statt Fotos |
| Bewegung | ruhige Einblendungen · haftende Bühne · Kapitel mit Fortschritt · Zähler · Mikroreaktionen an Bedienelementen |

Beispiel für sechs Richtungen mit demselben Inhalt:

| Richtung | Kombination |
| --- | --- |
| Produktseite | hell, große zentrierte Überschriften, Pill-Buttons, Bildkarten-Karussell, haftende Ablaufbühne |
| App | iOS-artig, große Titel, gruppierte Listen, Tab-Leiste und Sheets auf dem Telefon, Sofortsuche |
| Magazin | Serifen-Überschriften, asymmetrisches Raster, Coverfoto, Register als Typoliste mit Bildvorschau |
| Nacht | dunkle Flächen, Haarlinien, Bento mit Live-Widget, Themenkacheln |
| Wegweiser | geführt in drei Fragen, Fortschrittsbalken, am Ende die passende Ansprechperson |
| Support-Center | Seitenleiste mit Suche, Brotkrumen, Drill-down-Liste auf dem Telefon |

Gegenprobe: Lege die ersten Bildschirme nebeneinander und blende das Logo aus. Wirken zwei Entwürfe wie dieselbe Vorlage, ändere bei einem mindestens zwei Achsen.

## Bewegung

Bewegung zeigt, was sich ändert, und bleibt leicht. Ein bewegtes Element pro Abschnitt genügt: Karten treten gestaffelt ein, ein Statuspunkt pulsiert, ein Zähler läuft hoch, ein gedrückter Button gibt nach.

- **Endzustand zuerst.** Inhalte sind ohne JavaScript, ohne Unterstützung des Browsers und bei reduzierter Bewegung vollständig sichtbar. Die Animation beginnt erst, wenn eine Klasse gesetzt ist oder die Funktion unterstützt wird. Nie `opacity: 0` als Grundzustand im CSS.
- **Scroll-gekoppelte Einblendung** nur hinter `@supports (animation-timeline: view())` und mit einem Bereich, der vor dem Ende des Sichtbereichs abschließt. Safari unterstützt sie seit Version 26, Firefox noch nicht; beide zeigen dann den Endzustand.

  ```css
  .reveal { opacity: 1; }
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      .reveal { animation: reveal linear both; animation-timeline: view(); animation-range: entry 0% entry 70%; }
    }
  }
  @keyframes reveal { from { opacity: 0; translate: 0 16px; } to { opacity: 1; translate: none; } }
  ```

- **IntersectionObserver als Ersatz** mit Rand von etwa 15 % unterhalb der Kante, damit WebKit nicht zu spät meldet. Einmal eingeblendet, bleibt der Zustand.
- **Zähler** stehen mit dem Endwert im HTML und zählen nur sichtbar und ohne reduzierte Bewegung. Keine CSS-Zähler über `@property`, die in WebKit bei 0 stehen bleiben.
- **Dauer und Weg:** Einblendungen 400–600 ms mit 8–16 px Weg, Rückmeldung auf Druck 120–180 ms, Pulsieren langsam (2–3 s). Haftende Bühnen höchstens 2,5 Bildschirmhöhen, auf dem Telefon vereinfacht.
- **Reduzierte Bewegung:** keine Transformationen und kein Pulsieren, Inhalte sofort sichtbar, Status und Auswahl bleiben verständlich.
- **Touch:** Hover-Bewegungen nur unter `@media (hover: hover)`. Filter-Übergänge an Porträts auf Telefonen weglassen; sie haben WebKit schon zum Absturz gebracht.

## Mobile Navigation und Leisten

- Kopfleiste über Inhalt deckend (Alpha ≥ 0,97) oder mit Blur, `-webkit-backdrop-filter` und Tönung ab 0,85. Über dem eigenen Einstieg darf sie durchsichtig sein.
- Eine Handlungsleiste am unteren Rand (Anrufen, Termin) liegt in Daumenreichweite, berücksichtigt `env(safe-area-inset-bottom)`, verdeckt weder Einwilligung noch Abschluss-CTA und verschwindet, wenn der Abschluss im Bild ist.
- Menü als ganzflächiges Sheet mit Fokusfalle, 44-px-Zielen und sichtbarem Schließen. Höhen mit `svh` oder `dvh`, nie `vh` für Sheets und Paletten.
- Eine Tab-Leiste nach iOS-Vorbild nur für drei bis fünf Hauptbereiche und nur zur Navigation, nicht für Aktionen.

## Quellen

[Apple HIG: Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) · [Apple HIG: Motion](https://developer.apple.com/design/human-interface-guidelines/motion) · [WebKit: Scroll-driven Animations](https://webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/) · [Safari 26: Neue Funktionen](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) · [Chrome: Scrollytelling](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/scrollytelling) · [Smashing Magazine: The Thumb Zone](https://www.smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users/) · [web.dev: INP optimieren](https://web.dev/articles/optimize-inp)
