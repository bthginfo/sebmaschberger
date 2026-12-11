# Qualitätsmaßstab für öffentliche Seiten

Dieser Maßstab ist die messbare Untergrenze jeder Website aus dem Starter. Er ersetzt keine gestalterische Idee aus [Design und Inhalte](design-and-content.md), sondern verhindert, dass eine gute Idee an Details scheitert: zu kleine Schrift, verrutschte Szenen, fehlende Hauptaktion, Platzhalter im Livegang.

## Prüfablauf

1. Lokale Vorschau starten (`npm run dev`) und in einem zweiten Terminal `npm run review:visual -- http://localhost:3000` ausführen. Ohne Pfade prüft das Skript die Startseite und bis zu vier verlinkte Unterseiten. `--design 1…5` wählt ein Ausgangslayout, `--tablet` ergänzt 834 px, `--pages <n>` ändert die Seitenzahl.
2. In `.checks/visual/<zeitpunkt>/` die **Kontaktbögen** (`*-bogen-*.png`) für Desktop und Smartphone tatsächlich ansehen. Sie zeigen jede Bildschirmhöhe der Seite nebeneinander, auch Zwischenzustände von Scroll-Szenen. Dazu `*-0-mit-einwilligung.png` (erster Bildschirm mit Einwilligungsdialog), `*-desktop-0-laptop.png` (derselbe Einstieg bei 1366 × 700) und `*-mobile-ruhig.png` (reduzierte Bewegung).
3. `report.md` lesen. **Fehler** vor jeder Abnahme beheben. Jeden **Hinweis** entweder beheben oder im Abschlussbericht begründen.
4. Nach Korrekturen erneut prüfen. Vor dem Livegang dieselbe Prüfung gegen die echte Domain laufen lassen.

Playwright wird nicht als Projektabhängigkeit mitgeliefert. Ist es nicht vorhanden, nennt das Skript die einmalige Einrichtung.

## Mobil-, Link- und Bildprüfung

Die visuelle Abnahme nimmt Stichproben. Zwei weitere Prüfungen gehen jede Seite vollständig durch; beide lesen nur und finden die Seiten über `sitemap.xml`, sonst über die Navigation.

1. `npm run review:mobile -- http://localhost:3000` scrollt jede Seite auf einem iPhone (WebKit) und einem Android-Gerät (Chromium) in kleinen Schritten bis zum Ende, nimmt jeden Bildschirm auf und scrollt in der Mitte zurück, damit eine ausgeblendete Kopfleiste wiederkommt. Automatische Befunde: durchsichtige Leisten über Inhalt, Überbreite, Elemente über dem Rand, Inhalte, die mitten im Bild nicht eingeblendet sind, Seitenfehler. `--se` ergänzt 320 px, `--engine webkit` prüft nur das iPhone, `--webkit-path` nennt ein eigenes WebKit-Binary. Ist WebKit nicht installiert, meldet der Bericht das und prüft nur Chromium; vor einer Abnahme `npx playwright install webkit` ausführen.
2. `npm run review:links -- http://localhost:3000` crawlt alle erreichbaren Seiten bei 1440 und 390 px. Fehler: Ziel nicht erreichbar, fehlende Sprungmarke, leeres Linkziel, verdeckter Link, verdecktes Bedienelement (Button, Tab oder Auswahl im Inhalt), Karte nur teilweise klickbar, Scheinlink, ungültige Telefonnummer oder E-Mail, fehlende Datei, Bild doppelt auf einer Seite. Hinweis: dasselbe Einstiegsbild auf mehreren Seiten. `--external` ruft auch externe Links ab.
3. Berichte und Kontaktbögen liegen in `.checks/mobile/<zeitpunkt>/` und `.checks/links/<zeitpunkt>/`. Jeden mobilen Kontaktbogen vollständig ansehen, auch das Bild „hoch“. Ein automatischer Befund ist immer ein Fehler; eine leere Liste ersetzt das Ansehen nicht.

## Messbare Untergrenzen

### Typografie

- Fließtext mindestens 16 px, längere Lesetexte am Desktop 17–19 px, Zeilenhöhe 1,45–1,7, Zeilenlänge etwa 45–75 Zeichen.
- Der Einstiegstext unter der Hauptüberschrift ist am Desktop mindestens 18 px groß. Eine 120-px-Headline neben einem 13-px-Absatz wirkt unfertig.
- Sekundärtexte wie Bildunterschriften, Metadaten, Formularhilfen, Footer und rechtliche Links mindestens 12 px. 11 px nur für kurze Versal-Labels mit Laufweite. Nie darunter, auch nicht für Markenzusätze im Header.
- Schriftgrößen neuer Layouts kommen aus der gemeinsamen Skala in `src/styles/site.css` (`--ws-text-xs` 12 px, `--ws-text-sm` 14 px, `--ws-text-base` 16 px, `--ws-text-read` 17 px, `--ws-text-lede` 18–20 px, `--ws-heading-s` bis `--ws-heading-xl`). Feste Pixelwerte nur mit Begründung; die Tabelle steht in `DESIGN.md` unter „Öffentliche Typografie“.
- Höchstens zwei Schriftfamilien, optional eine Monospace für Daten. Jede Familie wird lokal ausgeliefert und vollständig geladen. Eine Glyphen-Schrift (etwa ein Logo-Buchstabe über `unicode-range`) steht im Stack nur vor einer vollwertigen Markenschrift, nie direkt vor `sans-serif`. Sonst erscheinen alle übrigen Zeichen in einer Systemschrift.
- Markenschriften für Überschriften mit `font-display: swap` oder `fallback` laden und nur die tatsächlich verwendeten Schnitte vorladen. `optional` lässt die Systemschrift bei langsamer Verbindung dauerhaft stehen. Eine Schrift mit `optional` wird deshalb auf jeder Seite vorgeladen, die sie zeigt, auch wenn ein Modul sie mitbringt und das Design der Website eine andere nennt (`src/lib/font-preload.ts`). Die visuelle Prüfung meldet, welche Schrift Chromium wirklich gezeichnet hat, und als Fehler jeden Schriftstapel, dessen erste Familie weder eine deklarierte Schrift noch eine Systemschrift ist. Das betrifft etwa die Variablen von `next/font`: Sie tragen je nach Bundler einen erzeugten Namen. Schriften deshalb im CSS mit ihrem echten Familiennamen ansprechen.
- Große Überschriften am Desktop ohne Silbentrennung. Lieber umformulieren, die Spalte verbreitern oder den Schriftgrad anpassen. Auf dem Smartphone ist die Trennung langer Komposita erlaubt. Dort bleiben Überschriftenwörter bis zwölf Buchstaben ganz („selbständig“).
- Im Fließtext werden nur lange Wörter getrennt: ab zwölf Buchstaben am Desktop, ab zehn auf dem Smartphone, mit mindestens vier Buchstaben vor und nach dem Trennstrich. Kurze Absätze wie Einstiegstext, Kartentext und Bildunterschrift bleiben am Desktop ohne Trennung. Die Grundstile setzen das über `hyphenate-limit-chars`; eigene Abschnitte übernehmen die Regel und setzen kein `hyphens: auto` ohne Grenze.
- Überschriften tragen auf allen Seiten dieselbe Schrift. Die visuelle Prüfung meldet eine zweite Familie in H1 und H2. Ein Layout mit eigener Auszeichnungsschrift setzt `--ws-display` für alle Abschnitte darunter.
- Genau eine sichtbare H1 je Seite.

### Kontrast

- Text mindestens 4,5:1, große Schrift ab 24 px mindestens 3:1. Das gilt auch für Grau auf dunklem Grund, Text auf Fotos und Bedienelemente in eingebetteten Demos.
- Sekundäre Buttons auf Fotos erhalten eine eigene Fläche oder einen Verlauf darunter. Ein dünner Rahmen auf unruhigem Bild reicht nicht.
- Text auf einer Akzentfläche (Kachel, Plakette, Schrittnummer) nimmt die Text- oder die Hintergrundfarbe der Website, je nachdem, welche den höheren Kontrast zum Akzent hat. Die Grundstile liefern sie als `--ws-on-accent`.

### Erster Bildschirm

- Desktop (1440 × 900) und Smartphone (390 × 844) zeigen ohne Scrollen: das Angebot in Klartext als H1, eine Hauptaktion als Button außerhalb der Navigation und das Hauptmotiv. Auf dem Smartphone mindestens H1 und Hauptaktion.
- Der Einwilligungsdialog ist eine kompakte Karte: am Desktop höchstens 440 px breit in einer Ecke, auf dem Smartphone höchstens ein Drittel der Bildschirmhöhe. Er verdeckt weder H1 noch Hauptaktion; beide Antworten sind gleich groß und ohne Scrollen erreichbar. Die Karte der Grundstile steht links unten und wechselt am Desktop in die rechte Ecke, wenn sie links Überschrift, Aktion, Reiter oder Formularfeld der Seite berührt und rechts deutlich weniger verdeckt; Überschrift und erste Aktion zählen dabei voll, weitere Links und Knöpfe weniger, ein leeres Feld am wenigsten. Auf einem Laptop (1366 × 700) reicht die Karte bis in Einleitung und Hauptaktion; die visuelle Prüfung lädt den Einstieg deshalb auch in dieser Größe und meldet dieselbe Überdeckung als Fehler. Legt ein Auftritt die Ecke selbst fest, gilt seine Wahl für beide Größen. Die visuelle Prüfung misst Fläche und Überdeckung und nennt am Desktop Reiter, Schalter und Links, die zu mehr als der Hälfte unter der Karte liegen.
- Ein Bedienelement im Header (etwa ein Theme-Schalter) verdrängt auf dem Smartphone nicht Logo oder Menü.

### Einstieg und Abschnitte

- Der Einstieg ist höchstens eine Bildschirmhöhe hoch; der nächste Abschnitt ist am Desktop im ersten Bildschirm zu ahnen. Bei Dienstleistung und Beratung stehen unter der Hauptaktion bis zu drei überprüfbare Belege.
- Höchstens zwei Abschnitte aus Überschrift und Absatz folgen aufeinander; dazwischen ein Foto, eine UI-Karte, Schritte oder Kennzahlen.

### Inhalt und Belege

- Spätestens im zweiten Bildschirm ein überprüfbarer Beleg: Arbeitsprobe, echte Produktansicht, nachvollziehbarer Ablauf, Kennzahl mit Quelle oder freigegebene Kundenstimme.
- Keine wiederholten Aussagen. Zwischenüberschrift und Abschlussaufruf formulieren unterschiedliche Fragen.
- Nummerierte Abfolgen vollständig und in sich schlüssig. Raster mit 1, 2, 3 und mehr Einträgen prüfen.
- Dienstleistungsseiten beantworten vor dem Abschlussaufruf die drei Entscheidungsfragen: Was kostet es ungefähr oder wovon hängt es ab, wie läuft es ab, wie lange dauert es.
- Fiktive Beispiele bleiben als Beispiele gekennzeichnet. Vor dem Livegang keine Musterdaten wie `example.invalid`, Musterstraße oder `+49 000` mehr.

### Bewegung und Scroll-Szenen

- Jede Szene hat einen ruhigen, vollständig lesbaren Anfangs- und Endzustand. Kein Zwischenstand mit halb abgeschnittenen Überschriften, verzerrten Bildern oder leeren Flächen über mehr als eine halbe Bildschirmhöhe. Jede Stufe im Kontaktbogen prüfen.
- Eine gepinnte Szene dauert höchstens etwa 2,5 Bildschirmhöhen und bietet einen Sprung zum nächsten Abschnitt.
- Bedienelemente einer Szene bleiben nicht über dem folgenden Abschnitt stehen.
- Nach vollständigem Scrollen ist kein Inhalt mehr unsichtbar. Bei reduzierter Bewegung ist alles sofort sichtbar.

### Bedienung

- Hauptaktionen und Navigation mindestens 44 × 44 px groß, kein Bedienelement unter 24 × 24 px. Links im Footer sind am Desktop mindestens 32 px hoch, auf dem Smartphone 44 px; der Weg zum Seitenanfang ist ein Kreis von 44 px.
- Sichtbarer Fokus und vollständiger Tastaturweg durch Navigation, Menü, Tabs und Formular. Der Fokusrahmen hat mindestens 3:1 Kontrast zur Fläche, auf der er liegt. Ein Rahmen in `currentColor` verschwindet an gefüllten Buttons und gedrückten Filtern, deren Textfarbe die Farbe des Bandes ist; dort nimmt er die Textfarbe des Abschnitts (`--section-fg`). Die visuelle Prüfung geht am Desktop den Tastaturweg ab und meldet Rahmen unter 3:1.
- Bildlegenden, Plaketten und Tafeln liegen nie über einem Bedienelement. `review:links` prüft jeden Button, jeden Tab und jede Auswahl im Inhalt an der Mitte und meldet verdeckte als Fehler.
- Die Datenschutzeinstellungen sind auf jeder Seite über genau ein Bedienelement erreichbar: „Cookie-Einstellungen“ im Footer. Der Eintrag unter der Seite erscheint nur, wenn dieser Button ausgeblendet ist.
- Formulare zeigen Senden, laufenden Versand, bestätigten Erfolg und Fehler mit erhaltenen Eingaben. Ein Feld ohne gültige Eingabe ist nach dem ersten Sendeversuch an Ort und Stelle markiert (`:user-invalid`), der Fokus steht im ersten betroffenen Feld. Eingabefelder sind mindestens 16 px groß, damit iOS nicht hineinzoomt, und tragen passende `autocomplete`- und `type`-Angaben.
- Menü, Dialoge und Auswahllisten schließen mit Escape und geben den Fokus an ihren Auslöser zurück. Beschriftungen für Bildschirmleser folgen der Seitensprache.
- Eingebettete Demos zeigen beim Laden ein Vorschaubild oder Skelett statt einer leeren Fläche.

### Smartphone und WebKit

- Prüfung auf iPhone (WebKit) und Android (Chromium) mit echter Bewegung über **jeden** Bildschirm jeder Seite, nicht stichprobenartig und nicht nur mit reduzierter Bewegung. Danach einmal mit reduzierter Bewegung.
- Kopf-, Kapitel- und Anrufleisten, die über Inhalt liegen, sind deckend: Hintergrund-Alpha ≥ 0,97, oder ein Blur mit `-webkit-backdrop-filter` und einer Tönung ≥ 0,85. Das gilt auch für den Hintergrund auf einem Pseudo-Element. Nur über dem eigenen Einstieg ganz oben darf die Kopfleiste durchsichtig sein.
- Keine Überbreite bei 320–430 px und kein Element über dem Rand außerhalb eines bewusst scrollbaren Bereichs.
- WebKit-Fallen prüfen: `backdrop-filter` immer zusätzlich mit `-webkit-backdrop-filter`; Höhen von Bühnen, Sheets und Paletten in `svh` oder `dvh` statt `vh`; `animation-timeline` nur hinter `@supports` und mit sichtbarem Endzustand ohne Unterstützung; Abstände in Flex-Layouts für ältere Safari-Versionen prüfen; `subgrid` nur mit brauchbarem Rückfall; `position: sticky` funktioniert nicht, wenn ein Elternelement `overflow: hidden` oder `auto` hat (dann `overflow: clip` oder die Struktur ändern); Rahmen und Radius verschachtelter Karten in WebKit ansehen.
- Einblendungen sind nach 700 ms im Bild abgeschlossen. Nichts steht mitten im Bild mit Deckkraft unter 0,5, Zähler zeigen ihren Endwert.
- Hover-Zustände bleiben auf Touch nicht hängen (`@media (hover: hover)`).

### Links und Karten

- Jedes Element, das wie ein Link aussieht (Pfeil, Chevron, „Mehr“), ist ein Link oder Button mit gültigem Ziel. Interne Ziele antworten mit 200, Sprungmarken existieren auf der Zielseite.
- Ein gestreckter Kartenlink (`::after` mit `inset: 0`) deckt die ganze Karte. Titel, Labels und Bilder darüber erhalten `pointer-events: none` oder liegen unter dem Link; kein positioniertes Element mit höherem `z-index` fängt den Klick ab. Weitere Links in derselben Karte liegen sichtbar darüber.
- Telefonlinks im internationalen Format (`tel:+49…`), E-Mail-Links mit gültiger Adresse.

### Bilder auf einer Seite

- Kein Bild doppelt auf einer Seite, auch nicht in verschiedenen Größen. Ein Ausschnitt steht nie im selben Abschnitt wie sein Ausgangsbild.
- Jedes Thema und jede Unterseite hat ein eigenes Einstiegsmotiv. Platzhalterporträts füllen keine Galerie. Runde Porträts zeigen ein Foto, Initialen oder eine Figur, nie einen leeren Kreis.

### Bilder und Ladezeit

- Hauptmotiv als AVIF oder WebP, möglichst unter 250 KB, mit passenden `sizes`. Vorrang nur für das Hauptmotiv, alles darunter lädt verzögert.
- Startseite auf dem Smartphone möglichst unter 1,5 MB Übertragung. Lokale Richtwerte: LCP bis 2,5 s, CLS bis 0,1. Werte echter Besucher in Speed Insights prüfen.
- Keine unscharfen Bilder (Quelle kleiner als 0,7 × Anzeigegröße × Pixeldichte) und keine stark übergroßen Dateien.
- Videos mit Poster, ohne automatisches Vorladen der ganzen Datei, pausiert außerhalb des Sichtbereichs.

### Technik und Auffindbarkeit

- Keine Konsolenfehler, keine fehlgeschlagenen Anfragen.
- Titel vollständig sichtbar: höchstens 580 px in Arial 20 px, meist 55–65 Zeichen, mindestens 15 Zeichen. Beschreibung 70–155 Zeichen, ideal 120–155, das Wichtigste in den ersten 120. Eigene kanonische Adresse, Vorschaubild und Sprachattribut je URL. Jeder Titel und jede Beschreibung nur einmal.
- Überschriften im Hauptinhalt ohne übersprungene Ebene (h2 → h4), die H1 steht vor allen anderen Überschriften des Hauptinhalts. Jedes `<img>` trägt ein `alt`, leer nur für Dekoration.
- Strukturierte Daten lesbar und passend zur Seite: Organisation (bei Anschrift und Öffnungszeiten LocalBusiness oder ein zutreffender Untertyp), WebSite, WebPage oder Untertyp (ContactPage, AboutPage, CollectionPage), BreadcrumbList auf Unterseiten, FAQPage nur bei sichtbaren Fragen, BlogPosting für Beiträge.
- `robots.txt` nennt die Sitemap und lässt Such- und KI-Crawler zu, soweit der Betreiber nichts anderes entschieden hat. Die Sitemap enthält nur indexierbare, erreichbare kanonische Adressen und bleibt in der Entwurfsphase leer. `llms.txt` nennt Kontakt und jede indexierbare Seite mit ihrer Beschreibung.
- Keine unersetzten Platzhalter wie `{year}`, `{name}`, `undefined` oder Blindtext.
- Genau ein `main`-Bereich. Bearbeitungselemente des CMS erscheinen nie im öffentlichen HTML.

## Gestalterische Gegenprobe

Messwerte allein machen keine hervorragende Website. Bewerte nach der Prüfung jede Dimension von 1 bis 5 und halte die Werte im Abschlussbericht fest. Veröffentlicht wird erst, wenn keine Dimension unter 4 liegt.

| Dimension | Woran 5 erkennbar ist |
| --- | --- |
| Idee | Ohne Logo bleibt erkennbar, für wen und wofür die Seite gemacht ist. Ein Element ist eindeutig projekteigen. |
| Typografie | Klare Rangfolge mit wenigen Größen, sauberer Zeilenfall, keine Waisen in Überschriften, ruhige Laufweiten. |
| Rhythmus | Abschnitte wechseln Maßstab und Dichte bewusst. Weißraum trennt Gedanken, keine zufälligen Lücken. |
| Bildregie | Ausschnitte sind pro Gerät gewählt, Motive tragen Inhalt, Licht und Farbe passen zusammen. |
| Interaktion | Die wichtigste Handlung ist vollständig ausgearbeitet und gibt sichtbares Feedback. Bewegung erklärt eine Veränderung. |
| Lesbarkeit | Alle Untergrenzen oben sind erfüllt. Die Seite lässt sich in 30 Sekunden überfliegen. |
| Vertrauen | Belege, Ansprechperson, Ablauf, Preise oder Preislogik und rechtliche Angaben sind leicht zu finden. |
| Smartphone | Eigene Komposition statt gestapelter Desktopseite. Daumenreichweite und Ladezeit sind berücksichtigt. |

## Häufige Befunde und ihre Lösung

| Befund | Lösung |
| --- | --- |
| Hellgraue 12–13-px-Absätze auf dunklem Grund | Absatz auf 16–18 px, Farbe auf mindestens 4,5:1 anheben. Hierarchie über Größe und Gewicht statt über Blässe bilden. |
| Überschriften fallen auf eine Systemschrift zurück | Schriftstapel um die vollwertige Markenschrift ergänzen und die Datei lokal laden. |
| Scroll-Szene zeigt zwischendurch leere Fläche oder Fragmente | Zustände neu takten, Zwischenstufen mit Inhalt füllen oder die Szene kürzen. |
| Einwilligungsdialog liegt über Einstiegstext oder Hauptmotiv | Kompakte Karte der Grundstile verwenden (`.ws-consent`), eigene Dialoge auf höchstens 440 px Breite und ein Drittel der Smartphone-Höhe begrenzen. |
| Kurze Wörter am Zeilenende getrennt („spä-ter“, „All-tag“) | `hyphenate-limit-chars` der Grundstile übernehmen, kein eigenes `hyphens: auto` ohne Grenze. |
| Unterseite zeigt Überschriften in einer zweiten Schrift | Überschriftenschrift des Profils in allen Abschnitten setzen (`design.headingTypeface`) oder als Schrift der Website festlegen. |
| Startbildschirm ohne Hauptaktion | Primären Button in den Einstieg setzen. Die Navigation ersetzt ihn nicht. |
| Footer, Bildunterschriften, Tagline in 6–10 px | Auf 12 px anheben oder den Inhalt streichen. |
| Bildlegende liegt als Plakette über Umschaltern, Kennzahlen erscheinen als Kacheln statt als Tabelle | Die Grundstile gestalten Legende (`.ws-visual-caption`) und Kennzahlen (`.ws-stats`) mit hoher Spezifität. Ein eigenes Stylesheet setzt Position, Fläche und Raster ausdrücklich zurück und wird nach jedem Update der Grundstile im Browser geprüft. |
| Fokusrahmen an gefülltem Button oder gedrücktem Filter nicht zu sehen | `outline-color: var(--section-fg, currentColor)` statt `currentColor`. |
| Footer zeigt zwei gleiche Überschriften über der Navigation | `footer.navigationHeading` und den Titel der einzigen Spalte gleich benennen; die Spaltenüberschrift entfällt dann. |
| Abschluss wiederholt eine frühere Überschrift | Abschluss als konkrete nächste Handlung formulieren, etwa „Termin für ein Erstgespräch wählen“. |
| Demo-Iframe zeigt beim Laden nur „wird geöffnet …“ | Standbild der Demo als Platzhalter, danach austauschen. |
| Großes Hauptmotiv als PNG oder JPEG über 500 KB | Als AVIF oder WebP in passenden Breiten ausliefern, `sizes` setzen. |
