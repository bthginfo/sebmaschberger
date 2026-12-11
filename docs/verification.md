# Prüfstand · 30. Oktober 2026

Der Starter wurde aus dem in `template.manifest.json` dokumentierten CMS-Stand abgeleitet. Neutrale Inhalte, eigene Beispielgrafiken, der Projektgenerator und der Skill wurden ergänzt. Kundenspezifische Daten und Infrastrukturverknüpfungen sind ausgeschlossen.

## Erfolgreiche Prüfungen

- **Saubere Installation, Typprüfung, 22 Tests und Produktions-Build:** [GitHub Actions](https://github.com/bthginfo/website-starter/actions/runs/41026823191), Code-Commit `7e82893eb64eb512530a1f287befb485739135cd`, Node 24 auf Ubuntu.
- **CMS gegen den echten Produktionsserver:** nicht angemeldeter Zugriff, unzulässige Schreibherkunft, Anmeldung, Cookie-Eigenschaften, Entwurf speichern, veraltete Revision ablehnen, Entwurf öffentlich unsichtbar, Veröffentlichung einschließlich Cache-Aktualisierung, Anfrage speichern, Export, Wiederherstellung und Abmeldung. Derselbe GitHub-Lauf bestätigt diesen Ablauf mit deaktiviertem SMTP und synthetischen Daten.
- **Generator:** alle vier Profile erzeugen valide eigenständige Projekte; Namen, Kontakt, Farben, Blogprofil und Briefing werden übernommen. Bestehende Ziele werden erhalten. Zugangsdaten, Laufzeitdaten, vorhandene Git-Historie und Hostingverknüpfungen werden ausgeschlossen.
- **Inhalt und Sicherheit:** Abschnittsregistry, interne Links, öffentliche Blogprojektionen, Scrypt, authentifizierte Verschlüsselung, sichere Links und Escaping strukturierter Daten geprüft.
- **Abhängigkeiten:** `npm audit --package-lock-only --json` meldete nach der Korrektur einer indirekten Zod-Abhängigkeit am Prüftag null bekannte Schwachstellen. Die Korrektur verwendet Zod 4.6.7; [zugehöriger Sicherheitshinweis](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
- **Skill:** formale Prüfung erfolgreich; die installierte persönliche Kopie und der Repository-Quelltext sind identisch. Automatische Auswahl ist zugelassen.
- **Repository:** privat und als GitHub-Template angelegt.

## Einordnung der Umgebung

Die lokale Windows-Neuinstallation und Browser-/Development-Laufzeitversuche liefen in Zeitüberschreitungen. Lokale Typ- und Modultests verwendeten vorübergehend bestehende Abhängigkeiten. Der vollständige Nachweis mit sauber installierten Paketen und Produktionsserver erfolgte deshalb in GitHub Actions. Die vorübergehende Verknüpfung wird nicht mit der Vorlage ausgeliefert.

Für diesen Starter wurden keine produktiven Neon-, Blob- oder SMTP-Ressourcen angelegt. Echte Uploads und Mailzustellung benötigen die eigene Einrichtung und Prüfung je Website. Neue Kundendesigns werden zusätzlich visuell und auf Bedienbarkeit geprüft; die enthaltenen Rechtstextseiten und Unternehmensangaben sind bewusst Platzhalter.

## Gestaltungsabnahme im Browser · Dezember 2026

Für öffentliche Seiten gibt es neben `npm run review:visual` zwei vollständige Durchläufe. Beide nutzen eine vorhandene Playwright-Installation, lesen nur und finden die Seiten über `sitemap.xml`, sonst über die Navigation.

- **`npm run review:mobile -- <adresse>`** scrollt jede Seite auf iPhone 14 (WebKit) und Pixel 7 (Chromium) in kleinen Schritten bis zum Ende und zurück, nimmt jeden Bildschirm auf und legt je Seite und Engine einen Kontaktbogen in `.checks/mobile/<zeitpunkt>/`. Automatische Befunde: durchsichtige Leisten über Inhalt, Überbreite, Elemente über dem Rand, nicht abgeschlossene Einblendungen, Seitenfehler. WebKit wird verwendet, wenn es installiert ist (`npx playwright install webkit`) oder über `--webkit-path` angegeben wird; sonst nennt der Bericht die fehlende iPhone-Prüfung.
- **`npm run review:visual -- <adresse>`** geht am Desktop zusätzlich den Tastaturweg der ersten 40 Stationen ab und meldet als Hinweis jeden Fokusrahmen, dessen Farbe weniger als 3:1 Kontrast zur Fläche dahinter hat (etwa `currentColor` an einem gefüllten Button). Stationen über einem Foto oder Verlauf werden nicht bewertet. Den ersten Bildschirm mit Einwilligungskarte misst sie am Desktop zweimal: bei 1440 × 900 und bei Laptop-Höhe (1366 × 700, `*-desktop-0-laptop.png`). Verdeckt die Karte H1 oder Hauptaktion, ist das ein Fehler; weitere Reiter, Schalter und Links unter der Karte nennt ein Hinweis.
- **`npm run review:links -- <adresse>`** crawlt alle erreichbaren Seiten bei 1440 und 390 px und prüft Linkziele, Sprungmarken, Dateien, Telefon- und E-Mail-Links, verdeckte Links sowie verdeckte Buttons, Tabs und Auswahlfelder im Inhalt per `elementFromPoint`, gestreckte Kartenlinks an neun Messpunkten der Karte, Scheinlinks sowie doppelte Bilder je Seite und gleiche Einstiegsbilder über mehrere Seiten. Bericht in `.checks/links/<zeitpunkt>/`.

Der Test `tests/generator.test.ts` stellt für alle Standardprofile sicher, dass kein Bild zweimal auf einer erzeugten Seite steht, kein Ausschnitt im selben Abschnitt wie sein Ausgangsmotiv und keine zwei Seiten mit demselben Bild beginnen.

Abnahme der überarbeiteten Startdesigns am 1. Dezember 2026 mit erzeugten Projekten (`services`, `consulting`, `portfolio`, dazu `editorial` als Gegenprobe), lokal mit `next dev`:

| Prüfung | Vorher (1.52.1) | Nachher |
| --- | --- | --- |
| `review:links`, Fehler / Hinweise | services 4 / 1, consulting 5 / 1, portfolio 3 / 1, jeweils doppelte Bilder und gleiche Einstiegsbilder | alle vier Profile 0 / 0 |
| `review:mobile`, WebKit und Chromium, je 9 Seiten | ohne automatische Befunde | ohne automatische Befunde; alle Kontaktbögen angesehen |
| `npm run typecheck`, `npm test` (659 Tests), `npm run build` | — | bestanden |

Abnahme des CMS-Editors 1.54 am 1. Dezember 2026, lokal mit `next dev` und einer Kopie der Daten mit Testzugang (Musterstudio, erzeugtes `services`-Projekt, Design Noir):

| Prüfung | Ergebnis |
| --- | --- |
| Editor angemeldet, Startseite, Leistungen, Über uns, Kontakt, Desktop 1440 px und 390 px | Link-Griffe mit sichtbarem Symbol auf hellen und dunklen Knöpfen, „Bild bearbeiten“ kompakt auf Porträts, leere Zusatzfelder nur im gewählten Abschnitt, Kopf- und Fußbereich sowie Statuskarte und Kontaktangaben öffnen die Einstellungen |
| Öffentliche Seiten vorher/nachher, Pixel und sichtbares Markup, Startseite und drei Unterseiten, 1440 und 390 px | Markup gleich; Pixel gleich bis auf die Kantenglättung einer Bildbeschriftung, die auch mit dem unveränderten Code auftritt |
| `review:links` auf dem erzeugten `services`-Projekt | 0 Fehler, 0 Hinweise (9 Seiten, 1440 und 390 px) |
| `review:mobile` auf dem erzeugten `services`-Projekt | Chromium ohne Befunde, Kontaktbögen angesehen; WebKit in dieser Umgebung nicht installiert (Hinweis des Skripts) |

Abnahme 1.55 am 1. Dezember 2026, lokal mit `next dev` an frisch erzeugten Projekten (WebKit-Binary über `--webkit-path`) und an der Musterseite des Starters:

| Prüfung | Ergebnis |
| --- | --- |
| `review:mobile` mit WebKit (iPhone 14), `services`, `consulting`, `portfolio`, je 7 Seiten | ohne automatische Befunde; Kontaktbögen angesehen. Befund aus den Bögen: Die Auswahlliste langer Projektübersichten war in WebKit auf dunklen Abschnitten unlesbar, behoben |
| `review:links`, `services`, `consulting`, `portfolio` | je 0 Fehler, 0 Hinweise (8–9 Seiten, 1440 und 390 px) |
| Beispiel `tax-office` (LINDENKONTOR): `review:mobile` WebKit und Chromium, `review:links` | ohne Befunde (6 Seiten), auch nach den Korrekturen aus der Durchsicht der Bögen: Umbruch der E-Mail-Adressen in Teamkarten, Fußzeilen-Name neben der Aktion, abgeschnittene Kategorie-Chips |
| `consulting` mit Themen-Suche und Gesichterreihe: `review:mobile` WebKit und Chromium für `/`, `/team`, `/ablauf` | ohne automatische Befunde; aus den Bögen behoben: viermal dieselbe Büroadresse in den Beispielrollen der Teamseite, umbrechend im Knopf |
| `review:mobile` und `review:links` an einer Prüfseite mit `color-mix()`-Leisten und ausgeblendetem Link | Leiste mit 92 % und Blur ohne Befund, Leiste mit 50 % als „Deckkraft 0.5“ gemeldet (vorher 0); Hinweis zum fehlenden Blur dieses WebKit; ausgeblendeter Link nicht als verdeckt gemeldet |
| CMS mit Sandbox-Daten (Wegwerfzugang), Desktop und 390 px | Themen-Suche und Gesichterreihe in Vorschau und Inspektor („Suchtexte“, „Suchbegriffe und Synonyme“, Hinweis auf die Teamseite); Beschriftung geändert, gespeichert, veröffentlicht und öffentlich sichtbar; Suche „minijob“ findet „Löhne abrechnen“, leerer Zustand mit Kontaktweg; `/kontakt?thema=…` füllt den Betreff |
| Öffentliche Seiten der Musterseite vorher (1.54.0) / nachher, Startseite, Kontakt, Team, Über uns, Designs 2–5 für Kontakt und Team, 1440 und 390 px, ohne Animation | pixelgleich; Abweichungen nur in der WebGL-Skulptur von Noir und an vier Pixeln einer Navy-Kante, die beide auch zwischen zwei Läufen desselben Stands wechseln |
| `npm run typecheck`, `npm test` (679 Tests), `npm run build` | bestanden |

Abnahme 1.56 (Präsentations-Studio) am 2. Dezember 2026, lokal mit `next dev` und `next start` auf einer Wegwerf-Kopie der Musterdaten (`scripts/help-guides/sandbox.mjs`, Inhaber und „Alex Beispiel“ aus der Redaktion), Chromium über Playwright:

| Prüfung | Ergebnis |
| --- | --- |
| Zwei Personen gleichzeitig (zwei Browser-Kontexte) | Präsenz mit Folie und Zeitpunkt beim anderen sichtbar; Änderungen an verschiedenen Folien in beiden Studios zusammengeführt, ohne Rückfrage; dieselbe Folie gleichzeitig geändert → Dialog „Gleichzeitig geändert“, „Beide behalten“ ergibt beide Fassungen |
| Kommentare | Kommentar mit Erwähnung angelegt; Zähler „Erwähnungen“ beim erwähnten Redaktionskonto 1 |
| Anlegen | Startfolge (6 Folien), „Mit KI“ (Prompt kopiert, Antwort mit Prosa und Codeblock eingefügt, bereinigt), Folienskript aus dem eigenen `.md`-Export (8 Folien), PowerPoint-Import der eigenen PPTX (8 Folien), Bild aus der Medienbibliothek als private Kopie |
| Exporte aus dem CMS-Menü | PowerPoint 1,03 MB (7 Folien), Offline-HTML 1,78 MB, Folie als PNG 0,69 MB, Folienskript `.md` 2,3 KB, PDF-Druckpfad ausgelöst; die Offline-Datei läuft ohne Netz, ohne Host-Block, mit KI-Anleitung, PDF daraus 8 Seiten, 1,0 MB, Schriften eingebettet |
| PowerPoint-Größe | Comondi-Startdeck 3 Folien 3,54 MB → 1,44 MB (Export 17 s → 8 s); neutrales Prüfdeck 1,44 MB → 0,29 MB |
| MCP mit dem offiziellen Client (Streamable HTTP, Schlüssel mit `presentations:read/write`) | 8 Werkzeuge gelistet; Anleitung, Katalog, Prüfung; Anlegen aus Gliederung, Wiederholung mit derselben `operationId` ohne Doppelanlage; folienweise Änderung (replace + insert) mit Revision, veraltete Revision abgelehnt; Version „Vor der Änderung durch einen KI-Agenten“ vorhanden |
| Teilen-Link | Gast-Seite auf 390 px, Geheimnis aus der Adresse entfernt, `X-Robots-Tag: noindex, nofollow, noarchive`; Ansehen-Link kann nicht speichern, widerrufener Link sofort 404 |
| Darstellung | Übersicht und Editor bei 1440 und 390 px ohne Überlauf; Hilfe-Bilder Deutsch und Englisch angesehen |
| `npm run presentation:verify` | 155 Vorlagen hell und dunkel ohne Layoutfehler, PDF, PowerPoint, Bedienung, Sandbox-Iframe mit Brücke: keine Befunde |

Prüfung des PowerPoint-Exports für 1.57.0 am 2. Dezember 2026, Chromium über Playwright, Export über `KeynoteStudio.export('pptx')`, Folien beider Fassungen mit LibreOffice gerendert (1920 × 1080) und Pixel für Pixel verglichen:

| Prüfung | Ergebnis |
| --- | --- |
| Comondi-Markenpaket, 12 Folien (Titel mit Ringplanet zweimal, sechs Kapitelplaneten, Ablauf, Aussage, Abschluss) | 5,49 MB → 0,64 MB; Planeten-PNG (480–620 KB je Folie) jetzt im Hintergrund-JPEG (36–108 KB), gleiche Planeten und Logo einmal; mittlere Abweichung höchstens 0,33 von 255, Texte bearbeitbar |
| Comondi-Startdeck 3 Folien / 5 helle und dunkle Folien | 1,44 → 0,37 MB / 2,91 → 0,45 MB; auf hellen Folien erscheint die Kopfzeile (vorher von der Folienfläche verdeckt) |
| Neutrale Marke: Startfolge 7 Folien / Prüfdeck 1 Folie | 0,92 → 0,40 MB (Leuchten 351 → 9 KB, Ringe 194 → 58 KB) / 0,29 MB unverändert, pixelgleich |
| Alle 155 Vorlagen als ein Deck, dunkel und hell | 20,9 → 14,4 MB und 28,2 → 14,3 MB; unterhalb der Kopfzeile auf keiner Folie eine Abweichung über 24 Tonwerte; keine doppelten oder ungenutzten Medienteile |
| `npm run typecheck`, `npm test` (708 Tests), `npm run build` | bestanden |
| `npm run presentation:verify` (neutral und Comondi-Markenpaket) | 155 Vorlagen hell und dunkel ohne Layoutfehler, PDF, PowerPoint (mit der neuen Prüfung auf doppelte und ungenutzte Medienteile), Bedienung, Sandbox-Iframe: keine Befunde |

Abnahme 1.57 am 2. Dezember 2026 nach dem Zusammenführen (KI-Dialoge, PowerPoint-Import, PowerPoint-Größe, OAuth für den MCP-Zugang, Übersicht des CMS, Offline-Studio, Sicherheitsupdate), Production-Build mit `next start` auf einer Wegwerf-Kopie der Musterdaten (`scripts/help-guides/sandbox.mjs`, Präsentations-Studio eingeschaltet), Chrome über Playwright:

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck`, `npm test` (742 Tests), `npm run build` | bestanden |
| `npm run presentation:verify` | 155 Vorlagen hell und dunkel ohne Layoutfehler, PDF, PowerPoint (ohne doppelte oder ungenutzte Medienteile), Bedienung, PowerPoint-Import (26 Folien, eine ausgeblendet), Sandbox-Iframe mit Brücke: keine Befunde |
| `npm audit` | 0 Schwachstellen (vorher 1 kritisch, 2 hoch); Lockfile nur in den Einträgen von cross-spawn, minimatch und `@isaacs/nonrecursive-glob-match` geändert |
| OAuth Ende-zu-Ende (offizieller MCP-SDK-Client mit OAuth-Provider, Headless-Chrome auf der Freigabeseite, Client-Seite auf eigenem Port) | 51 von 51 Prüfungen: standardmäßig aus (404), ein Schalter, Metadaten und 401 mit `resource_metadata`, DCR mit Loopback-Warnung, Gültigkeit 1–365 Tage, Freigabe erst nach echter Interaktion, CIMD von claude.ai und ChatGPT, Namensfälschung markiert, Fehler ohne automatische Weiterleitung, OAuth-App mit `client_secret_post`, Refresh-Rotation, „Trennen“ sofort wirksam, Ausschalten → 404, keine Konsolenfehler, 1440 und 390 px ohne Überlauf |
| Übersicht bei 1440 und 390 px | Schnellzugriffe nur für genutzte Bereiche (mit Präsentations-Studio: „Präsentation erstellen“, „Medien“), „Technik“ mit Betriebscheck und Startcheck am Ende, „Startcheck öffnen“ öffnet und fokussiert den Startcheck, kein Überlauf |
| Präsentationen: Übersicht, Karte „Mit KI arbeiten – drei Wege“, Offline-Studio | Karte offen ohne Präsentationen, drei Wege, claude.ai, ChatGPT, Gemini und Copilot als verfügbar, Links nach `/admin/agents`, `#claude` … `#copilot`; Download `musterstudio-praesentations-studio.html` (1,8 MB, mit KI-Anleitung), leere Titelfolie mit `private, no-store` und `sandbox`-CSP; Karte klappt ein und auf |
| „Mit KI“-Dialog bei 1440 und 390 px | Verbundene KI, Im Studio, Offline-Datei in dieser Reihenfolge; „Offline-Datei“ mit demselben Download; „KI verbinden“ öffnet `/admin/agents`; mit einer Verbindung (`presentations:write`) Beispielsätze und „Im Studio“ eingeklappt |
| KI & Agenten aus der Karte | `/admin/agents#gemini` öffnet die Gemini-Anleitung im sichtbaren Bereich unter der Kopfzeile und bleibt nach dem Neuladen dort; verbunden führt „Verbundene KIs ansehen“ nach `#verbunden`; die Redaktion sieht nur den Hinweis, die Inhaberin oder den Inhaber zu fragen; keine Konsolen- oder Seitenfehler |

Prüfung für 1.57.1 am 2. Dezember 2026 (exportierte PowerPoint öffnet wieder, Fotos aus PowerPoint bleiben), Chromium über Playwright, Dateien geprüft mit dem Open XML SDK 3.3 (Office 2019) und eigenen Prüfungen auf Inhaltstypen, Beziehungen, Form-IDs und Animationsziele:

| Prüfung | Ergebnis |
| --- | --- |
| Ursache „konnte nicht repariert werden“ (PowerPoint Android) | Theme des Masters mit `<a:srgbClr val="NANNANNAN"/>` in den Diagrammfarben; nach der Korrektur 0 Schemafehler im Startdeck, in allen 155 Vorlagen, im Foto-Deck und in einer mit der KI-Anleitung erzeugten Präsentation |
| Foto-Deck mit 6 Folien: Porträt im Bildplatzhalter, Bild mit Zuschnitt, Kreis mit Bildfüllung, Foto in Gruppe, Bild in `mc:AlternateContent`, Foto als Folienhintergrund | jede Folie bekommt ein Layout mit Bildplatz und ihr Foto (`asset:ppt…`); Export 0,29 MB, 0 Schemafehler, 0 Befunde der eigenen Prüfungen |
| Ältere Studio-Datei (`.html`) auf ein neues Studio gezogen | Folien und Bilder übernommen, Export öffnet |
| KI-Anleitung in einer nachgestellten Claude-Umgebung (`/mnt/user-data/uploads`, `/mnt/user-data/outputs`) | PowerPoint gefunden, Fotos als `folieNN_M` gelesen, von `keynote_datei` eingebettet, Ergebnis im Ausgabeordner |
| `npm run typecheck`, `npm test` (743 Tests), `npm run build` | bestanden |
| `npm run presentation:verify` | keine Befunde, mit der neuen Prüfung auf sechsstellige Hex-Farben und `NaN` in Maßen |

Prüfung für 1.58.0 am 3. Dezember 2026 (KI-Anleitungen mit allen Layouts und allen 155 Vorlagen, Regel Abwechslung, CMS auf dem Handy), Chromium über Playwright mit Pixel 7 (412 × 915) und iPhone SE (320 × 568), Sandbox mit allen Modulen:

| Prüfung | Ergebnis |
| --- | --- |
| Vorlagenverzeichnis in jedem KI-Weg | Prompt „Mit KI“ im Studio (de 32.513, en 31.586 Zeichen) und im CMS-Dialog, Anfang der Offline-Datei (1,82 MB) und `presentation_guide` `overview`: alle 155 Kennungen mit Layout und Optionen, 0 fehlend |
| `presentation_guide` nach Teilen | `overview` endet vor `# 01`, `design` beginnt mit `# 01 · `, `format` mit `# 02 · `, `custom` mit `# 05 · ` (vorher um einen Teil verschoben) |
| Regel Abwechslung | `presentation_validate` meldet bei einem eintönigen Deck Wiederholung, Häufung und zu wenig Abwechslung als Hinweise mit Alternativen; Speichern bleibt möglich (Test) |
| CMS-Bereiche auf beiden Handys (26 Wege) | Beitrags- und Präsentationsübersicht scrollen; „Mein Konto“ des Inhabers öffnet Zugang; Einstellungen, Sicherheit, Webanalyse, Newsletter und KI-Verbindungen enden über der Tab-Leiste; verbleibende Treffer „unter der Leiste“ in Übersicht und KI & Agenten sind eingeklappte Hilfetexte (Bildschirmfotos geprüft) |
| Social Studio bei 320 × 568 | Zeitleiste unten angeschnitten, Bereich scrollt nicht (bekannte Grenze); bei 412 × 915 vollständig |
| `npm run typecheck`, `npm test` (745 Tests), `npm run build` | bestanden |
| `npm run presentation:verify` | keine Befunde |

Prüfung für 1.58.1 am 3. Dezember 2026 (CMS auf kleinen Handys: Social Studio, Seiten- und Vorlageneditor, Schrift und Tippflächen), Chromium über Playwright mit Pixel 7 (412 × 915) und iPhone SE (320 × 568) mit Touch, Sandbox mit allen Modulen:

| Prüfung | Ergebnis |
| --- | --- |
| Seiteneditor bei 320 × 568 | Kopf zeigt „Startseite“ ganz (vorher „S…“); Aktionsleiste 300 px breit im Bildschirm (vorher endete „Veröffentlichen“ bei 324 px) |
| Vorlageneditor bei 320 × 568 | keine Tab-Leiste, Aktionsleiste frei; Hinweis „Das Layout gilt für alle Seiten dieses Typs“ in eigener Zeile |
| Social Studio bei 320 × 568 | Kopf 159 statt 248 px; Wischen auf der grauen Fläche scrollt die mittlere Spalte (scrollTop 0 → 135 → 165), Zeitleiste erreichbar. Der Audit meldet weiter „scrollt nicht“, weil sein Wischen in der Bildschirmmitte die Arbeitsfläche trifft, die Ebenen verschiebt |
| Gezielter Handy-Audit (Editor, Vorlagen, Social Studio, Verein, Coach, Webanalyse) | Vereinsverwaltung ohne Befund; Coach Studio und Webanalyse nur noch DE/EN-Umschalter (29 px); Schrift unter 12 px nur noch in der Website-Vorschau und in den Werkzeugnamen des Social Studio (11 px, wie eine Tab-Leiste) |
| `npm run typecheck`, `npm test` (745 Tests), `npm run build` | bestanden |

Prüfung für 1.58.2 am 3. Dezember 2026 (Post-Planer auf Tablets, Coach-Editor auf dem Handy), Chromium über Playwright mit Touch, Sandbox mit Social Studio, Veröffentlichen und Coach Studio; der Planer mit 13 Beispielbeiträgen in einer Woche:

| Prüfung | Ergebnis |
| --- | --- |
| Planer, Woche und Monat bei 768 × 1024, 820 × 1180, 1024 × 768, 1180 × 820 und 1440 × 900 | Kanal, Uhrzeit, Marke und „Manuell“ 12 px (vorher 8 px); kein Text außerhalb der Karte (bei 768 px lief „Veröffentlicht“ vorher über den Rand); Titel und Status mit Silbentrennung |
| Kopfzeile des Coach-Editors bei 320, 360 und 412 px | Rückgängig/Wiederholen 36 × 44 px bei 320 px, 40 × 44 px ab 360 px (vorher 24 × 35 und 27 × 35 px); Zeile ohne Überlauf |
| Sprachwahl im Coach-Editor bei 360 px | nur „EN“ sichtbar; Antippen schaltet auf Englisch („Undo“), danach steht dort „DE“ |
| `npm run typecheck`, `npm test` (745 Tests), `npm run build` | bestanden |

Prüfung für 1.58.3 am 4. Dezember 2026 (Abgleich mit den Fehlerbehebungen der übrigen CMS), lokaler Produktions-Build auf Port 3102 mit `.data/`, SMTP aus, Chromium über Playwright bei 1440 × 900, 390 × 844 und 320 × 568 (Touch), hell und dunkel:

| Prüfung | Ergebnis |
| --- | --- |
| Seitenleiste, Übersicht, Seitenübersicht, Editor mit gewähltem Abschnitt und Einstellungen in sechs Kombinationen | kein seitliches Scrollen; Navigationszeilen 44 px; Tab-Leiste bei 320 px mit ganzen Beschriftungen (12 px); Einleitung der Einstellungsbereiche im dunklen Modus grau statt grün |
| Editorleiste bei 1024, 1280 und 1440 px | keine Überschneidung von Seitenauswahl, Vorschaugröße, Status und Aktionen; „Seiteneinstellungen und SEO“ liegt oben (`elementFromPoint`); Seitenauswahl 121/141/142 px |
| Suchvorschau und Teilen-Vorschau | zeigen `localhost:3102` (Website-Adresse aus den Einstellungen) statt „ihre-domain.de“ |
| Menü der Website auf der Leinwand (Fotobühne, Noir, Navy; Handy-Vorschau am Desktop und am Handy) | öffnet in der Vorschau (`show()`, nicht modal), bleibt innerhalb der Leinwand; Tippen daneben schließt es |
| Beitragsliste bei ausgeschalteten Beiträgen | Seitenaufbau „Nicht auf der Website · Beiträge sind ausgeschaltet“, Inspektor mit „Beiträge öffnen“ |
| Dialog „Neue Seite anlegen“ im dunklen Modus | helle Schrift auf dunklem Glas, Eingabefelder dunkel |
| Einstellungen | Suchfeld 42 px (Handy 44 px), Eingabe in voller Höhe; 10 px zwischen Standard-Vorschaubild und Hinweis |
| `npm run verify:local -- http://localhost:3102` | Login, Herkunftsschutz, Entwurf, Konfliktschutz, Veröffentlichung/Cache, Kontaktpostfach und Export erfolgreich |
| `npm run typecheck`, `npm test` (759 Tests), `npm run build` | bestanden |

Prüfung für 1.58.4 am 4. Dezember 2026 (Präsentationsübersicht auf Smartphones), lokaler Produktions-Build auf Port 3109 mit Sandbox-Daten, Präsentations-Studio an, 18 Präsentationen, Chromium über Playwright bei iPhone 13, 320 × 568 (Touch) und 1440 × 900:

| Prüfung | Ergebnis |
| --- | --- |
| Breite der Übersicht bei 320, 360 und 390 px | Seite so breit wie der Bildschirm (vorher 371 px bei 320 und 360 px, weil die Filterzeile „Alle · Von mir · Erwähnungen · Archiv“ die Spalte verbreiterte); die Filterzeile scrollt seitlich |
| Scrollen bis zum Ende auf iPhone 13 und bei 320 × 568 | letzte Karte endet über der Tab-Leiste (563 < 592 px, 467 < 496 px) |
| Geöffnete Präsentation | füllt weiter den Bildschirm (Höhe = Fensterhöhe, `overflow: hidden`) |
| `npm run typecheck`, `npm test` (760 Tests), `npm run build` | bestanden |

Prüfung für 1.58.5 am 4. Dezember 2026 (Grenzen des KI-Zugangs nach der Sicherheitsprüfung eines anderen CMS derselben Linie), lokaler Produktions-Build auf Port 3112 mit Sandbox-Daten (`scripts/help-guides/sandbox.mjs`), Präsentations-Studio an, SMTP aus:

| Prüfung | Ergebnis |
| --- | --- |
| KI-Zugang aus: `GET`/`POST /api/mcp` (ohne, mit Schlüssel) und Freigabeseite | 404; keine neue Zeile in der Ratenbegrenzung |
| KI-Zugang an: ohne Schlüssel, `Bearer cmsmcp_nope`, `Basic` | 401 mit `resource_metadata`; keine neue Zeile in der Ratenbegrenzung |
| Eine Anfrage mit einem JSON-RPC-Stapel aus 70 `cms_workspace`-Aufrufen | 60 ausgeführt, 10 mit `AGENT_RATE_LIMIT` abgewiesen; Tageszähler 60 |
| `presentation_create` aus einer Gliederung | angelegt; Eingabe zählt gegen das Tageskontingent (`mcp-write-kb`) |
| Passwort der Inhaberin geändert | Antwort `agentKeysEnded: 2`; der Schlüssel antwortet danach mit 401; Schalter bleibt an, beide Schlüssel widerrufen im Verlauf |
| `npm run typecheck`, `npm test` (764 Tests), `npm run build` | bestanden |

Prüfung für 1.58.6 am 5. Dezember 2026 (Starter-Versionen übernehmen, Vorschau ohne Datenbank, Ladezeit auf Telefonen), lokaler Produktions-Build auf Port 3186 mit `.data`, SMTP aus:

| Prüfung | Ergebnis |
| --- | --- |
| `scripts/apply-starter-release.mjs` in einem Klon auf Stand 1.58.3 gegen diesen Starter | 1.58.3 → 1.58.5: 19 Dateien übernommen, `package.json`/`package-lock.json` ohne Änderung (nur Version), 0 Konflikte; Ergebnis gleicht 1.58.5 bis auf die Paketversion |
| Build mit `VERCEL=1 VERCEL_ENV=preview` ohne `DATABASE_URL` | bestanden, alle Seiten vorgerendert; kein `.data` angelegt |
| Derselbe Build gestartet: `/`, `/leistungen`, `/kontakt`, `/sitemap.xml` | 200 mit den Startinhalten |
| `/admin` → `/admin/login`; `POST /api/admin/login`; `GET /api/admin/bootstrap` | Hinweis statt Formular; 503 mit der Vorschau-Meldung; 401 |
| Production ohne Datenbank (`VERCEL_ENV=production`, Test in eigenem Prozess) | weiter 503 „Für die veröffentlichte Website ist DATABASE_URL erforderlich.“ |
| Kopf der Startseite (Gestaltung in Manrope) | ein Font-Preload (`/cms-fonts/manrope-latin-wght-normal.woff2`), bisher DM Sans vorgeladen und Manrope erst nach den Stylesheets angefragt |
| Titelbild und Bild im vierten Abschnitt (WebP 1600 px, 110 und 106 kB) | über `srcset` als AVIF 828 px: 21 und 24 kB |
| `npm run typecheck`, `npm test` (778 Tests), `npm run build` | bestanden |

Lighthouse 12 mobil (`--form-factor=mobile`, Chromium 1243 headless), Startseite der Startinhalte mit Foto als Titelbild (`/placeholders/visual-starter/fassade.webp`) und einem Foto im vierten Abschnitt, je 5 Läufe, Median, vorher (1.58.5) und nachher mit denselben Daten:

| Messung | 1.58.5 | 1.58.6 |
| --- | --- | --- |
| LCP, simulierte Drosselung (Standard) | 3,47 s | 3,23 s |
| FCP, simulierte Drosselung | 1,67 s | 1,21 s |
| TBT, simulierte Drosselung | 120 ms | 87 ms |
| LCP, angewandte Drosselung (`--throttling-method=devtools`) | 2,37 s | 2,03 s |
| FCP, angewandte Drosselung | 2,06 s | 2,03 s |
| Übertragung vor dem LCP: Schriften / Bilder | 63 kB / 216 kB | 25 kB / 46 kB |

Der simulierte LCP rechnet alles mit, was im ungedrosselten Messlauf vor dem ersten Bild fertig war. Lokal und auf den Live-Seiten sind das auch alle Skripte der Seite (218 kB übertragen, 13 Dateien); ohne sie läge der simulierte LCP dieser Seite bei 2,1 s. Schriften und Bilder erklären deshalb nur einen Teil. Nicht geändert: Skriptmenge der öffentlichen Seite, fünf render-blockierende Stylesheets (38 kB). Nicht geprüft: Messung an einer Live-Domain, Vercel-Bildoptimierung (lokal lief die Optimierung von `next start`), Blob-Bilder.

Prüfung für 1.58.7 am 5. Dezember 2026 (weniger JavaScript auf öffentlichen Seiten, Bildbreiten, Starter-Update, Schrift-Cache), lokaler Produktions-Build auf Port 3188 mit `.data`, SMTP aus; Vergleichsstand 1.58.6 als eigener Build auf Port 3187 mit denselben Inhalten:

| Prüfung | Ergebnis |
| --- | --- |
| Startseite, Skripte bis zur Ruhe (Chromium, 390 px) | 13 Dateien, 194,1 kB übertragen (602 kB entpackt); vorher 13 Dateien, 218,2 kB (676 kB). Davon laden Einwilligung (7,8 kB) und Design-Umschalter (1,8 kB) erst nach der Hydration |
| Startseite, Stylesheets | 2 Dateien, 33,6 kB; vorher 5 Dateien, 37,8 kB |
| `/kontakt` (mit Formular) | 14 Skripte, 199,7 kB, 3 Stylesheets 34,7 kB; vorher 13 Skripte, 218,2 kB, 5 Stylesheets |
| zod im Bündel der Startseite | weder vorher noch nachher enthalten (Quellzuordnung der Chunks); die CSP-Einstellung und die Sprachdatei betreffen Seiten mit Formularprüfung und das CMS |
| 9 öffentliche Seiten bei 390 und 1440 px, Bildschirmfotos der ganzen Seite gegen 1.58.6 | 17 von 18 pixelgleich; Startseite 1440 px weicht in einem Foto ab (Drittelspalte lädt 828 statt 1920 Pixel, Platz 594 px). Keine Konsolen- oder Netzwerkfehler. HTML gleich bis auf React-IDs, Suspense-Marken und `sizes` |
| Gewählte Bildbreiten Startseite: 390 px bei 3× / 1440 px bei 1× | 1200, 1200, 1200 (unverändert) / 1920, 828, 828 (vorher 1920, 828, 1920); keine Fassung schmaler als ihr Platz |
| CMS, „Startseite bearbeiten“ bei 1440 und 390 px | 39 bearbeitbare Textfelder und 3 Bildschaltflächen wie in 1.58.6; Tippen in die Überschrift kommt an, Bilddialog öffnet; keine Konsolenfehler |
| `npm run verify:local -- http://localhost:3188` | bestanden (Login, Herkunftsschutz, Entwurf, Konfliktschutz, Veröffentlichung/Cache, Kontaktpostfach, Export) |
| `scripts/apply-starter-release.mjs` in einem Klon auf Stand 1.58.6 gegen diesen Starter, danach `--abort` | 1.58.6 → 1.58.7: 45 Dateien übernommen, 0 Konflikte, Skript und sein Test nicht kopiert, `tests/public-loading.test.ts` als Test mit Starter-Vorgaben genannt; Ergebnis gleicht 1.58.7 bis auf Paketversion und Werkzeug. `--abort` stellt den Stand davor wieder her (`git status` leer) |
| `/cms-fonts/manrope-latin-wght-normal.woff2?v=a4566175` / ohne `?v=` | `public, max-age=31536000, immutable` / `public, max-age=86400, stale-while-revalidate=604800` |
| `npm run typecheck`, `npm test` (786 Tests), `npm run build` | bestanden |

Lighthouse 12 mobil (`--form-factor=mobile`, Chromium 1243 headless, simulierte Drosselung), Startseite wie bei 1.58.6 mit Foto als Titelbild, je 5 Läufe im Wechsel, Median:

| Messung | 1.58.6 | 1.58.7 |
| --- | --- | --- |
| LCP | 3,23 s | 2,95 s |
| FCP | 1,21 s | 0,91 s |
| TBT | 86 ms | 74 ms |
| Speed Index | 1,21 s | 1,00 s |
| Time to Interactive | 3,51 s | 3,09 s |
| Leistungswert | 93 | 94 |
| Skripte übertragen | 218,2 kB, 13 Dateien | 194,1 kB, 13 Dateien |

Rund 148 kB der Skripte sind React und der Client von Next.js. Sie bleiben, solange der Renderer der öffentlichen Seite (`SiteView`) eine Client-Komponente ist; eine Aufteilung in Server-Komponenten ist nicht Teil dieser Version. Nicht geändert: globale Stylesheets (Reihenfolge mit `project.css`), seltene Zweige im Abschnitts-Renderer, `sizes` für Porträt-Hero, eingebettete Hero-Varianten und Bilder im Fließtext. Nicht geprüft: Messung an einer Live-Domain und mit angewandter Drosselung, Vercel-Bildoptimierung, Blob-Bilder, Seiten mit Terminbuchung, Newsletter, Bildbühne oder Fotogeschichte im Browser (die Startinhalte enthalten sie nicht; abgedeckt durch `tests/public-bundle-boundaries.test.ts`).

Prüfung für 1.58.8 am 5. Dezember 2026 (Starter-Update: Konflikte lesen und lösen; Creator-Einstieg vom Seiten-Renderer getrennt), lokale Produktions-Builds mit `.data`, SMTP aus: 1.58.6 auf Port 4586, 1.58.7 auf Port 4587, dieser Stand auf Port 4588, jeweils mit denselben Inhalten; dazu 1.58.7 und dieser Stand mit aktiviertem Creator-Modul auf den Ports 4597 und 4598:

| Prüfung | Ergebnis |
| --- | --- |
| Stylesheets je Seite, übertragen (Chromium, CDP) | siehe Tabelle unten; 1.58.8 gleicht 1.58.7 bis auf 0,01 kB |
| Stylesheets im HTML des Servers / im DOM nach dem Laden | Startseite 2 / 2, `/kontakt` 3 / 3; mit Creator-Modul 6 / 6. Kein Stylesheet kommt erst nach der Hydration |
| 9 öffentliche Seiten bei 390 und 1440 px, reduzierte Bewegung, Bildschirmfotos der ganzen Seite gegen 1.58.7 | 18 von 18 mit 0 abweichenden Pixeln; keine Konsolen- oder Netzwerkfehler |
| Creator-Modul: `/`, `/videos`, `/demo/creator` bei 390 und 1440 px gegen 1.58.7 | 6 Stylesheets, 86,14 kB (vorher 86,15 kB); 8 von 8 Fotos pixelgleich. `/videos` bei 390 px wich im ersten Lauf ab (Ersatzschrift beim ersten Besuch), zwei Wiederholungen pixelgleich |
| Versuchsaufbau: drei zusätzliche Stylesheets, importiert unter `site-view.tsx`, Creator-Modul nicht aktiv | vorher ein gemeinsamer Chunk mit den Stylesheets von Social, Shop und Commerce (122 kB entpackt); nachher eigener Chunk (78,7 kB), Social, Shop und Commerce getrennt (58,4 kB) und auf der Seite nicht geladen |
| `experimental.cssChunking: 'graph'` | verworfen: fasst `contact-feedback.css` mit Stylesheets der Verwaltung zusammen oder teilt die Creator-Stylesheets in 12 bis 18 Anfragen |
| CMS, „Startseite bearbeiten“ bei 1440 und 390 px | 39 bearbeitbare Textfelder und 3 Bildschaltflächen wie in 1.58.7; Tippen in die Überschrift kommt an; keine Konsolenfehler (nicht gespeichert) |
| `scripts/apply-starter-release.mjs` im Klon einer Website mit eigenen Änderungen, 1.58.6 → 1.58.7 | 4 Konflikte; `--check`, `--diff`, `--diff <Datei>`, `--take`, `--continue` und `--abort` durchlaufen; Zeile zu `project/origin.json` nennt alten und neuen Stand |
| dasselbe in einem Klon des Starters auf Stand 1.58.6 | 45 Dateien übernommen, 0 Konflikte, kein Hinweis auf fehlende Importe |
| `npm run typecheck`, `npm test`, `npm run build` | bestanden |

| Seite | 1.58.6 | 1.58.7 | 1.58.8 | ungenutzt (1.58.6 / 1.58.7 / 1.58.8, entpackt) |
| --- | --- | --- | --- | --- |
| Startseite | 5 Dateien, 37,76 kB | 2 Dateien, 33,57 kB | 2 Dateien, 33,58 kB | 151,1 kB von 170,8 / 145,3 von 165,3 / unverändert |
| `/kontakt` | 5 Dateien, 37,76 kB | 3 Dateien, 34,71 kB | 3 Dateien, 34,71 kB | 152,9 kB von 170,8 / 148,3 von 166,4 / unverändert |
| `/impressum` | 5 Dateien, 37,76 kB | 2 Dateien, 33,57 kB | 2 Dateien, 33,58 kB | 158,7 kB von 170,8 / 153,0 von 165,3 / unverändert |

Der Starter selbst lädt seit 1.58.7 weniger CSS als in 1.58.6. Mehr wurde es nur in Websites, die unter `site-view.tsx` eigene Stylesheets importieren: `creator-public-site.tsx` importierte den Seiten-Renderer direkt nach den Creator-Stylesheets, Turbopack fasste die Nachbarn zu einem Chunk zusammen. Seit 1.58.8 bekommt der Creator-Einstieg den Renderer als Eigenschaft; `tests/public-bundle-boundaries.test.ts` hält das fest. Nicht geändert: globale Stylesheets für nachgeladene Teile (Blog-Liste, Personen und Themen, Lightbox, Bildabschnitte, Design-Rahmen; zusammen rund 13,6 kB übertragen) bleiben in `globals.css`, weil ein Verschieben ihre Reihenfolge gegenüber `project.css` und den Stilvorgaben ändert. Nicht geprüft: Messung an einer Live-Domain, ein Neuaufbau einer bestehenden Website mit dieser Version, Build mit webpack, Seiten mit Terminbuchung, Newsletter, Bildbühne oder Fotogeschichte im Browser, `--abort` bei Dateien mit CRLF-Zeilenenden.

Prüfung für 1.59.0 am 11. Dezember 2026 (Bedienung, Formatierung, Prüfwerkzeuge), lokale Produktions-Builds mit `.data`, SMTP aus, Chromium:

| Prüfung | Ergebnis |
| --- | --- |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | sauber; ESLint 0 Fehler, 19 Hinweise |
| `npm test` | 908 von 908 |
| `npm run build` | erfolgreich |
| `npm run verify:local`, `npm run verify:editor` | bestanden; Editor auf 1440 × 900 und 390 × 844 |
| Anmeldeseite, JS und CSS übertragen (CDP, leerer Cache) | 196,8 kB statt 361,7 kB |
| Anmeldung bis Startansicht, ohne Vorausladen | 410 kB statt 759 kB |
| `review:visual` auf erzeugten Websites | `material-studio`, `night-programme`, `field-notes`, `tax-office`, `--profile creator`, `services`, `portfolio`, `editorial`, `consulting`, Photo Atlas: 0 Fehler; Liquid Glass: 1 Fehler (siehe unten) |
| Erzeugte Website (`--profile services`) | `prettier --check` sauber, ESLint 0 Fehler, Build erfolgreich |
| Öffentliche Seiten | weiter vorgerendert (`x-nextjs-prerender: 1`), `theme-color` aus dem Hintergrund der Website |

Im Browser bei 1280 und 390 px durchgegangen, mit Stichproben bei 320 px: alle Bereiche des CMS-Kerns, Shop bis zur Übergabe an den Zahlungsanbieter, Bestellungen in acht Zuständen, Angebotsfreigabe, Reservierungsformular mit Doppelbuchung des letzten Tischs, Terminbuchung mit Absage, Newsletter-Editor, Vereinsverwaltung und Mitgliederbereich, die drei Studios und der Beitragsplaner. Offen: Bei Liquid Glass liegt die Einwilligungskarte auf `/kontakt` am Smartphone über dem Telefonlink (das Glas-Panel schiebt die Kontaktliste rund 87 px tiefer als im Standard). Wer ein Präsentations-Studio mit ungespeichertem Folientext über die Seitenleiste verlässt, bekommt eine Warnung; bestätigt man sie, ist der Text verworfen. Ein gebuchter Termin lässt sich im CMS nicht absagen. Meta-Beschreibungen der erzeugten Unterseiten sind Platzhalter mit 41–54 Zeichen. Nicht geprüft: Safari und iOS (WebKit fehlt in der Prüfumgebung), echte HEIC-Dateien, der Postgres-Pfad des Zusammenführens, echte Zahlungen, Mail- und Newsletterversand, Kanal-Anbindungen des Social Studios, KI-Funktionen, Messung an einer Live-Domain.

Prüfung für 1.59.1 am 11. Dezember 2026: Skript-Richtlinie von CMS und Mitgliederbereich (Nonce je Aufruf über `src/proxy.ts`), lokaler Produktions-Build mit Sandbox-Daten (`scripts/help-guides/sandbox.mjs`), Präsentations-Studio, Flyer-Studio, Vereinsverwaltung, Coach Studio, Termine und Speisekarte an, Chromium über Playwright bei 1440 × 900 und als Pixel 7:

| Prüfung | Ergebnis |
| --- | --- |
| Antwortkopf auf 26 Adressen unter `/admin` und `/members` (alle CMS-Ansichten, Studios, Newsletter, Statistik, Verein, Coach, Termine, Vorlagen, Sicherheit, KI-Zugänge, Anmeldung, Beitritt), beide Größen | überall `script-src 'self' 'nonce-…' 'strict-dynamic'; worker-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'`, Nonce je Aufruf neu |
| Skript-Tags der Anmeldeseite | 15 von 15 tragen den Nonce der Antwort |
| `securitypolicyviolation` und Konsole auf diesen Seiten | 0 Verstöße, 0 Konsolenfehler; jede Seite hydriert |
| Anmeldung im Browser über das Formular | führt nach `/admin` |
| Service Worker der CMS-App (`/workspace-sw.js`, Bereich `/admin`) | registriert |
| Gegenprobe im Editor: `<img onerror>` per `innerHTML`, `new Function` | beide blockiert (`script-src-attr`, `script-src eval`) |
| Startseite `/` | bisherige Richtlinie ohne Nonce, `s-maxage=31536000`, `x-nextjs-cache: HIT` |
| `/admin/social`, `/admin/social/planner` | 404 mit der Richtlinie (Modul in der Sandbox aus), nicht geprüft |
| `npm run verify:local -- http://localhost:3102` (`.data`, SMTP aus) | bestanden (Login, Herkunftsschutz, Entwurf, Konfliktschutz, Veröffentlichung/Cache, Kontaktpostfach, Export) |
| `npm run typecheck`, `npm test` (794 Tests), `npm run build` | bestanden |

Dieselbe Richtlinie zusammen mit dem Stand 1.59.0 (Bereiche und englische Texte des CMS werden erst bei Bedarf geladen), lokaler Produktions-Build mit `.data`, Chromium 1280 × 800 und 390 × 844:

| Prüfung | Ergebnis |
| --- | --- |
| 20 erreichbare CMS-Ansichten nach Anmeldung über das Formular, deutsch (Desktop) und englisch (Smartphone, `ws_admin_language=en`) | überall Antwortkopf mit Nonce, 0 `securitypolicyviolation`, 0 Konsolenfehler, englische Überschriften geladen |
| `/admin/presentations`, `/admin/flyers`, `/admin/social`, `/admin/club`, `/admin/coach` | 404 mit der Richtlinie (Module lokal aus), in diesem Lauf nicht geprüft |
| `npm run verify:local -- http://localhost:3111`, `npm run verify:editor -- http://localhost:3111` | bestanden (Desktop und Smartphone) |
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` (923 Tests), `npm run build` | bestanden, ESLint ohne Fehler (19 Hinweise) |
| Anmeldung in zwei Schritten (TOTP, Notfallcodes) | nur über `tests/second-factor.test.ts` und `tests/admin-login-limits.test.ts`; Einrichtung und Anmeldung mit Code in diesem Lauf nicht im Browser geprüft |

Prüfung für 1.59.2 am 11. Dezember 2026, lokaler Produktions-Build mit `.data`, Chromium über Playwright bei 1280 × 800 und 390 × 844:

| Prüfung | Ergebnis |
| --- | --- |
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` (925 Tests), `npm run build`, `node scripts/build-login-css.mjs --check` | bestanden, ESLint ohne Fehler (19 Hinweise) |
| `npm run verify:local -- http://localhost:3530`, `npm run verify:editor -- http://localhost:3530` | bestanden (Desktop und Smartphone) |
| 21 erreichbare CMS-Ansichten nach Anmeldung über das Formular | 0 `securitypolicyviolation`, 0 Konsolenfehler |
| Worker aus einer `blob:`-Adresse auf `/admin/login` | läuft (`worker-src 'self' blob:`); mit dem Stand 1.59.1 blockiert (`worker-src blob`) |
| Handy-Menü bei 390 px öffnen, Fenster auf 1280 px verbreitern, zurück auf 390 px | Seite gesperrt, scrollt bei 1280 px wieder (600 px per Mausrad), bei 390 px wieder gesperrt; mit dem Stand 1.59.1 blieb sie bei 1280 px gesperrt |
| Jede Testdatei einzeln, Änderungszeit und Dateizahl von `.data` davor und danach | keine Testdatei schreibt in `.data` |
| Tests und `verify:editor` in fünf Websites mit eigenen Inhalten (zwei Künstlerseiten, Vereinsplattform, zwei Unternehmensseiten) auf dem Stand 1.59.1 | 17 bis 22 Fehlschläge je Website kamen aus Annahmen über den Erstimport; dieselben Tests laufen in diesem Stand mit `tests/fixtures/starter-content.json` |
| Video-Export des Social Studios mit einem Clip mit Transparenz, Mitglieder-Anmeldung auf dem Handy, Safari und iOS | in diesem Lauf nicht im Browser geprüft |
