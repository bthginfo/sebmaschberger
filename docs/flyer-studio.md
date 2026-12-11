# Flyer Studio

Optionales Modul, standardmäßig aus. Im CMS werden Flyer, Falzflyer, Postkarten, Gutscheine und Aushänge im Browser gestaltet und als PDF für den eigenen Drucker oder eine Druckerei geladen. Farben, Schriften und Logo kommen aus **Design**, Name, Kontaktdaten, Adresse und Öffnungszeiten aus den **Einstellungen**, Bilder aus der **Medienbibliothek**.

## Aktivieren

- **Neue Website:** `node scripts/create-site.mjs … --features flyer-studio` oder im Briefing `modules.flyerStudio.enabled: true`.
- **Bestehende Website:** CMS → Einstellungen → Allgemein → „Flyer Studio aktivieren“ und den Entwurf speichern. Eine Veröffentlichung ist dafür nicht nötig.
- Danach steht „Flyer Studio“ im Hauptmenü unter **Tagesgeschäft** (`/admin/flyers`). Die Schnellsuche (Strg/⌘ K) findet „Neuen Flyer gestalten“, die Hilfe erklärt den Bereich.
- **Rechte:** Inhaber und Redaktion. Das Shop-Team hat keinen Zugriff.
- **Ausgeschaltet** gibt es den Bereich nicht: `/admin/flyers`, `/api/admin/flyers/**` und die Schriftdateien antworten mit 404, die Navigation zeigt keinen Eintrag, das CMS lädt keinen Code des Studios. Gespeicherte Flyer bleiben erhalten und sind nach dem Einschalten wieder da.

## Formate

| Typ (`type`) | Seiten in Leserichtung | Druckbögen im PDF | Duplex |
| --- | --- | --- | --- |
| `a4-1`, `a5-1` | Vorderseite | eine Seite im Endformat, A5 optional 2× auf A4 | – |
| `a4-2`, `a5-2`, `a6-2`, `dl-2` | Vorderseite, Rückseite | je Seite eine PDF-Seite; A5 2×, A6 4×, DIN lang 3× auf A4 als Option | Hochformat lange Kante, Querformat kurze Kante |
| `wickelfalz` | Titel, Innen links, Klappe außen, Innen Mitte, Innen rechts, Rückseite | Außenseite [Klappe 97 · Rückseite 100 · Titel 100], Innenseite [Innen links 100 · Mitte 100 · rechts 97] | kurze Kante |
| `zickzack` | Titel, Innen links, Innen Mitte, Innen rechts, Außen links, Außen Mitte | Außen [Außen links · Außen Mitte · Titel], Innen [links · Mitte · rechts], je 99 mm | kurze Kante |
| `klappkarte` | Titel, Innen links, Innen rechts, Rückseite | Außen [Rückseite · Titel], Innen [links · rechts], je 148,5 mm | kurze Kante |

Die Rückseite eines Bogens ist der horizontal gespiegelte Vorderbogen. Die Geometrie steht in `src/lib/flyers/formats.ts` (Tests: `tests/flyers.test.ts`). Optional erzeugt der Export 3 mm Beschnitt mit Schnitt- und Falzmarken (TrimBox/BleedBox gesetzt), standardmäßig aus.

## Vorlagen

`src/lib/flyers/templates.ts` enthält elf neutrale Vorlagen, mindestens eine je Format:

| Vorlage | Format |
| --- | --- |
| Unternehmensprofil (Titelbild, Vorstellung, Ablauf in drei Schritten, Angebot, Statement, Kontakt) | Wickelfalz |
| Leistungen auf einen Blick (Rack-Card) | DIN lang hoch |
| Angebot und Leistungen | A5 beidseitig hoch |
| Aktion oder Neuheit | A5 einseitig quer |
| Leistungen und Preise (Preisliste mit drei Kategorien) | Zickzackfalz |
| Aushang Öffnungszeiten | A4 einseitig hoch |
| Stellenanzeige (Aufgaben, Profil, Angebot, Bewerbung per E-Mail-QR-Code) | A4 beidseitig hoch |
| Einladung zur Veranstaltung | A6 Postkarte quer |
| Terminkarte | A6 Postkarte hoch |
| Gutschein | DIN lang quer |
| Grußkarte zum Jahreswechsel | Klappkarte |

- **Befüllung beim Anlegen** (`officeFromConfig` in `src/lib/flyers/brand.ts`): Name, Firmenname, Slogan, Telefon, E-Mail, Adresse, Öffnungszeiten (gruppiert, z. B. „Mo, Di, Mi“), Website-Adresse aus Einstellungen → Allgemein (nur eine echte HTTPS-Adresse, sonst ein Platzhalter), Logo aus Design → Logo. Fehlt das Logo, steht der Name als Wortmarke. QR-Codes führen auf die Website oder enthalten die Kontaktdaten als vCard; Bewerbung und Anmeldung öffnen eine E-Mail mit Betreff.
- **Marke:** `brandPalette` leitet aus Haupt-, Akzent- und Hintergrundfarbe eine Druckpalette ab und prüft Kontraste (weiße Schrift auf der Hauptfarbe ≥ 4,5 : 1, Akzent ≥ 3 : 1). Überschriften und Fließtext verwenden die Schriften aus Design (`headingFont`, `bodyFont`, sonst die Vorgaben des Designs).
- **Bilder:** Bildflächen nehmen die neuesten Fotos der Medienbibliothek (Raster, mindestens 900 × 600 px, ohne Logo). Ohne Fotos zeigen sie gestaltete Farbflächen in den Markenfarben mit ruhigen geometrischen Motiven. Es werden keine Stockfotos mitgeliefert.
- **Sprache:** Die Vorlagentexte erscheinen auf Deutsch oder Englisch. Voreingestellt ist die Sprache, in der die Website-Angaben vorliegen (Englisch nur mit englischer Fassung unter `locales.en`), umschaltbar im Dialog „Neuer Flyer“. Ohne englische Fassung bleiben deutsche Öffnungszeiten mit englischen Tagesnamen stehen, der deutsche Slogan entfällt.
- **Platzhalter:** Was eine Website nicht wissen kann (Termine, Preise, Stellenbezeichnung), steht in eckigen Klammern, etwa `[Datum]` oder `[Preis]`. Leistungen sind wie in den Startseiten der Profile als Beispiel benannt. Keine erfundenen Preise, Referenzen oder Versprechen.
- **Grafiken:** Neun Vorlagen setzen dezent eine Grafik der Bibliothek ein, immer in den Farben der Website: Viertelbögen in der Ecke des Unternehmensprofils, eine Welle mit Akzentband am Bildrand von Angebot und Stellenanzeige, ein Halbton-Verlauf im Kopf des Aushangs, Konfetti auf der Einladung, eine Umlaufbahn auf der Terminkarte, Eckwinkel um die Felder des Gutscheins, Funkeln am Jahreskreis der Grußkarte und vor „Neu bei uns“ in der Aktion.
- **Druckregeln** (geprüft in `tests/flyer-templates.test.ts`, für Deutsch und Englisch, mit und ohne Fotos und Logo): Text ab 7 pt, Text, Logo, QR-Code und Symbole im Sicherheitsabstand von 5 mm, QR-Codes ab 18 mm mit weißem Grund, Textfelder überlappen nicht, nichts reicht über einen Falz, Fotos, Farbflächen und Grafiken an einem beschnittenen Rand laufen 3 mm in den Beschnitt.
- **Galerie** (`template-gallery.tsx`): Filter nach Format, jede Karte zeigt Vorder- und Rückseite bzw. Titel und aufgeklappte Innenseite mit Falzlinien.

## Aufbau

- **Datenmodell** (`src/lib/flyers/schema.ts`): Projekt mit Name, Revision, Sprache der Vorlage und Dokument; Dokument mit Typ, Ausrichtung und Seiten; je Seite Hintergrund (Farbe, optional Bild mit Ausschnitt) und Elemente in Ebenenreihenfolge. Elemente: Text (Absätze aus Läufen), Bild, Form (Flächen, Linien, Pfeile, Kurven), Logo, QR-Code (URL, Telefon, E-Mail, vCard), Symbol und Grafik. Maße in mm, Schriftgrößen und Linienstärken in pt. Bildquellen sind auf die Medienbibliothek begrenzt: Blob-Store der Website, lokaler Speicher (`/api/media/local/…`) und `public/media`.
- **Speicherung:** je Flyer ein Datensatz in `ws_records`, Collection `flyers`. Keine Schemaänderung, keine Migration. Ein Bild, das ein Flyer verwendet, lässt sich in der Medienbibliothek nicht löschen (`src/lib/media-references.ts`).
- **API** `src/app/api/admin/flyers/[[...operation]]/route.ts`: zuerst die Modulprüfung (aus → 404), dann Sitzung (Inhaber, Redaktion), bei Schreibzugriffen Herkunft, Größe und Rate-Limit. Liste, Anlegen, Laden, Speichern mit Revisionsprüfung (409 bei fremder Änderung, bewusstes Überschreiben möglich; die Revision wird im Schreibvorgang selbst noch einmal verglichen, von zwei gleichzeitigen Speicherungen auf derselben Revision gewinnt also genau eine), Umbenennen, Duplizieren, Löschen, Schriften (`fonts/…`) und eine gleiche-Herkunft-Kopie von Blob-Bildern für den PDF-Export (`asset?src=…`, nur der eigene Blob-Store). Anlegen und Löschen erscheinen im Aktivitätsprotokoll.
- **Bilder hochladen:** über die Medienbibliothek (`/api/admin/media`, WebP bis 2560 px). Größere Fotos verkleinert der Browser vorher mit der gemeinsamen Bildvorbereitung des CMS (`src/lib/media-upload-prepare.ts`) auf höchstens 2560 px und unter 4 MB; transparente PNGs behalten dabei ihre Transparenz. Eine Bilddatei lässt sich auch direkt auf den Editor ziehen oder aus der Zwischenablage einfügen: Sie landet in der Medienbibliothek und mittig auf der Seite. Der Export warnt, wenn ein Bild gedruckt weniger als 150 dpi hat.
- **Editor** (`src/components/admin/flyers/`): Seiten werden mit fest 8 px/mm gesetzt und nur per CSS-Transform gezoomt; Zeilenumbrüche hängen nicht vom Zoom ab. Text direkt auf der Fläche bearbeiten, Auswahl mit Griffen, Drehen, Einrasten mit Hilfslinien, Ausrichten/Verteilen („Position“), Ebenen, Kopieren/Einfügen, Rückgängig, automatisches Speichern. Telefon und Tablet haben eine eigene Touch-Bedienung (Werkzeugleiste, Kontextleiste, Panels, Zwei-Finger-Zoom); Knöpfe der Werkzeugleiste, das Kartenmenü, der Name und die Seitenleiste sind dort mindestens 44 px groß. Zwischen 1100 und 1439 px Fensterbreite – neben dem CMS-Menü bleibt dem Editor rund 250 px weniger – steht der Speicherstand unter dem Namen statt daneben.
- **Übersicht:** Im Kartenmenü wandern Pfeiltasten, Pos1 und Ende durch die Einträge; Esc schließt und gibt den Fokus an den Knopf zurück. „Umbenennen“ setzt den Cursor in das markierte Namensfeld. Im Dialog „Neuer Flyer“ sind Ausgangspunkt und Textsprache auf Touch-Geräten 44 px hoch.
- **PDF** (`src/lib/flyers/pdf-render.ts`, Aufruf in `pdf-export.ts`): pdf-lib im Browser. Der Browser misst jedes Textfeld mit denselben Schriftdateien wie im Editor; das PDF übernimmt Zeilen und Wortpositionen und setzt echten Text mit eingebetteten TrueType-Teilmengen (CIDFontType2, Identity-H, ToUnicode, keine Type-3-Schriften). Bilder werden auf den sichtbaren Ausschnitt beschnitten und auf 300 dpi der Druckgröße gerechnet; Formen, Symbole, Grafiken und QR-Codes bleiben Vektoren.
- **Laden:** `flyer-studio-loader.tsx` lädt das Studio per `next/dynamic` erst beim Öffnen; Editor, Vorlagen, pdf-lib und `qrcode` liegen in eigenen Chunks, der Grafik-Katalog in einem weiteren, der erst beim ersten Bedarf lädt. Das englische Wörterbuch (`src/lib/admin-i18n/flyers.en.ts`) lädt nur bei englischer CMS-Sprache.

## Schriften

37 frei lizenzierte Familien (SIL Open Font License 1.1), 132 Schnitte. Lizenzvermerke: `src/assets/flyer-fonts/LICENSE.txt`. Definition: `src/lib/flyers/fonts.ts`.

- **Gruppen der Auswahl:** zuoberst „Im Dokument verwendet“, dann **„Schriften der Website“** (Überschrift und Fließtext aus Design), danach Serifenlos, Serif und Antiqua, Display und Plakat, Schmal, Handschrift, Festbreite. Alle Schriften, die der Design-Bereich anbietet, sind enthalten (DM Sans, Manrope, Inter, Outfit, Archivo, Oswald, Space Grotesk, Fraunces, Playfair Display, Cormorant Garamond, Fira Code). Suche nach Name, Beschreibung und Stil, auch mit englischen Stilwörtern („condensed“, „handwriting“).
- **Dateien:** `src/assets/flyer-fonts/<id>-<Stärke>-<normal|italic>.ttf`, lateinische Teilmengen (Basic Latin, Latin-1, Latin Extended-A, rumänische Kommabuchstaben, „“ ‚‘ – — € …, ohne Hinting, Layout-Features `kern`, `locl`, `ccmp`, `mark`, `mkmk`) der statischen Google-Fonts-Ausgaben aus `@expo-google-fonts/*`. Dazu je Familie `preview/<id>.woff2` mit nur den Buchstaben des Namens (1–2 KB) für die Auswahl. Neu erzeugen mit `scripts/flyers/subset-fonts.py` (Anleitung im Kopf der Datei, benötigt fontTools).
- **Größe:** 6,4 MB auf der Festplatte, etwa 3,2 MB komprimiert im Repository. Gegenüber dem Ausgangsprojekt wurden Schnitte auf zwei bis drei Stärken je Familie (mit Kursiven bei Textschriften) und der Zeichenumfang auf Latin Extended-A begrenzt.
- **Nur mit aktivem Modul:** Die Dateien liegen nicht in `public/`. Sie werden ausschließlich über `/api/admin/flyers/fonts/…` an angemeldete CMS-Nutzer ausgeliefert (privat, einen Tag im Browser-Cache) und gelangen über `outputFileTracingIncludes` nur in das Server-Bundle dieser einen Route. Ist das Modul aus, antwortet die Route mit 404; das statische Build-Ergebnis enthält keine Flyer-Schriften.
- **Laden nach Bedarf:** Die `@font-face`-Regeln laden nichts; der Browser holt eine Datei erst, wenn Text sie braucht (`font-display: block`, danach misst der Editor neu). Die Auswahl lädt Vorschaudateien nur für sichtbare Zeilen.
- **Stärken und Kursiv:** `resolveFace` wählt die nächstliegende vorhandene Stärke; „Fett“ ist bei Schriften ohne Stärke ab 600 aus, „Kursiv“ bei Schriften ohne Kursive. Keine nachgemachten Schnitte (`font-synthesis: none`).
- **PDF:** pdf-lib benennt Teilmengen `Name-1234` statt `ABCDEF+Name`, deshalb zeigt `pdffonts` in der Spalte „sub“ „no“.
- **Lizenzhinweise:** Die SIL Open Font License 1.1 erlaubt, die Schriften im CMS anzuzeigen, in PDF-Dateien einzubetten und mit der Website weiterzugeben; einzeln verkauft werden dürfen sie nicht. `src/assets/flyer-fonts/LICENSE.txt` (Copyright-Vermerke aller Familien und Lizenztext) bleibt immer bei den Dateien, auch in abgeleiteten Projekten. Die Teilmengen gelten als bearbeitete Fassungen. Fünf Familien haben einen „Reserved Font Name“ (Lato, Raleway, IBM Plex, Playfair Display, Lora); wer die Dateien außerhalb des Studios weitergibt oder anders zuschneidet, prüft die Namensregel der Lizenz und benennt die Familien bei Bedarf um. Das Einbetten in PDF-Dokumente ist ausdrücklich erlaubt.

## Symbole

136 Symbole aus Lucide (ISC-Lizenz, derselbe Satz wie im CMS) als Pfaddaten mit deutschen und englischen Namen und Suchwörtern: `src/lib/flyers/icon-catalog.json`, neu erzeugen mit `node scripts/flyers/build-icon-catalog.mjs`.

## Grafiken

Eine kleine Bibliothek eigener Vektorgrafiken für Hintergründe und Akzente: 57 Grafiken in sechs Kategorien. Alle sind für den Starter gezeichnet bzw. aus wenigen Zahlen berechnet (Radien eines Blobs, Punkte einer Handlinie, Schrittweite eines Musters). Es gibt keine fremden Grafikpakete und keine Stockgrafiken; jede Website aus dem Starter darf sie ohne weitere Lizenz verwenden.

| Kategorie | Grafiken |
| --- | --- |
| Blasen & Blobs (9) | Weicher Blob, Blob breit, Blob mit Kontur, Zwei Blobs, Eck-Blob, Blasen-Cluster, Aufsteigende Blasen, Weicher Kreis, Überlappende Kreise |
| Wellen & Bänder (8) | Welle oben, Welle unten, Wellen geschichtet, Welle seitlich, Wellenlinien, Schwung, Schwunglinien, Eckband |
| Muster (10) | Punktraster, Punktraster versetzt, Linienraster, Diagonalen, Kreuze, Kreise-Muster, Wellenmuster, Zickzack, Halbton-Verlauf, Halbton aus der Ecke |
| Abstrakt (8) | Ringe, Viertelbögen, Konfetti, Linienschwung, Strahlen, Geometrisch, Punktkreis, Umlaufbahn |
| Rahmen & Ecken (8) | Eckwinkel, Eckwinkel einzeln, Feiner Rahmen, Doppelrahmen, Rahmen mit betonten Ecken, Rahmen mit Lücke, Eckige Klammern, Runde Klammern |
| Akzente (14) | Unterstreichung (einfach, doppelt, mit Schwung), Kringel, Marker-Strich, Pfeil handgezeichnet, Pfeil mit Schlaufe, Funkeln (einzeln, Gruppe), Siegel mit Zacken, Siegel gewellt, Trenner mit Raute, Trenner mit Punkten, Betonungsstriche |

- **Code:** `src/lib/flyers/graphics.ts` (Kategorien, Farbsätze, Einpassen, Kachelung, Zeichnen als Pfade, Laden), `src/lib/flyers/graphics-catalog.ts` (die Grafiken mit deutschen und englischen Namen und Suchwörtern), `src/components/admin/flyers/graphic-view.tsx` (SVG), `graphic-picker.tsx` (Auswahl), `graphic-fields.tsx` (Eigenschaften), `graphics.module.css`. Im übrigen Editor nur kleine Anschlüsse (Elementtyp, Werkzeugleiste, Kontextleiste, Inspector, PDF).
- **Elementtyp `graphic`** (additive Schema-Erweiterung, keine Migration): `graphic` (Kennung im Katalog), `colors` (1–3 Farb-Slots in der Reihenfolge Hauptfarbe, Zweitfarbe, Akzent), optional `flipX`/`flipY`, `strokeWidth` (pt, nur Grafiken mit Linien) und `scale` (Kachelgröße eines Musters, 50–300 %); Deckkraft und Drehung wie bei jedem Element. Eine Kennung, die der Katalog nicht (mehr) kennt, erscheint im Editor als gestrichelter Rahmen, fehlt im PDF und wird vor dem Export gemeldet.
- **Einpassen:** `fixed` (Kreise, Siegel, Pfeile, Funkeln: Seitenverhältnis fest, mittig im Rahmen), `free` (Blobs, Wellen, Unterstreichungen, Rahmen: dehnen sich mit dem Rahmen; Rahmen und Trenner werden in Millimetern gezeichnet, ihre Ecken verzerren nicht) und `pattern` (Muster wiederholen ihre Kachel in Originalgröße; Punkte als ganze Motive mit gleichen Rändern, Linien werden am Rahmen geschnitten). Höchstens 2400 Motive je Muster.
- **Farben aus der Website:** Die Farbsätze entstehen aus Haupt-, Akzent- und Hintergrundfarbe unter **Design** (über die Druckpalette `brandPalette`): „Website-Farben“ (Hauptfarbe, helle Tönung, Akzent), „Zart“, „Akzent“, „Neutral“ (Grautöne mit der Hauptfarbe als Akzent) und „Hell auf Dunkel“ (Weiß und Tönungen auf der Hauptfarbe). Auf dunklen Seiten ist „Hell auf Dunkel“ vorgewählt. Im Inspector lassen sich alle Slots auf einmal (Farbsatz) oder einzeln umfärben, Website-Farben zuerst.
- **Einfügen:** Desktop „Grafiken“ in der Werkzeugleiste öffnet ein Popover mit Suche (deutsche und englische Wörter), Kategorien, Farbsatz und Vorschau-Kacheln im gewählten Farbsatz; Klick fügt ein, Pfeiltasten bewegen im Raster, Esc schließt. Telefon und Tablet: „Grafiken“ in der unteren Leiste öffnet dasselbe als Panel mit Zielen ab 44 px. Wellen für Kopf, Fuß und Seite landen gleich an ihrem Rand (mit Beschnitt, höchstens 30 % der Seite), alles andere mittig.
- **Bearbeiten:** Inspector „Farben“, „Darstellung“ (Deckkraft, spiegeln, Strichstärke, Mustergröße) und „Als Hintergrund“: „In den Hintergrund“ legt die Auswahl hinter alles und sperrt sie (abschaltbar), „Seite füllen“ deckt die Seite samt 3 mm Beschnitt an beschnittenen Kanten ab (nicht über einen Falz); Wellen laufen dabei an ihrem Rand entlang. Auf dem Telefon trägt die Kontextleiste Farben, Stil, Seite füllen und Hintergrund. Rahmen und Unterstreichungen nehmen den Zeiger nur auf ihren Linien an. Hilfslinien, Position, Ebenen, Kopieren und Rückgängig wie bei jedem Element.
- **PDF:** Editor, Vorschauen und Galerie zeichnen SVG-Pfade, das PDF dieselben Pfade mit `drawSvgPath` (nur M, L, C, Z), ohne Rasterbilder. Durchscheinende Teile bekommen ihre Deckkraft als ExtGState; ist die Deckkraft des ganzen Elements unter 100 %, zeichnet das PDF die Teile in eine Transparenzgruppe und blendet sie als Ganzes, wie der Browser.
- **Schlank:** Der Katalog ist ein eigener Chunk (dynamischer Import in `loadGraphicCatalog`) und lädt erst, wenn das Panel öffnet oder eine Seite eine Grafik zeigt.

## Hilfe

Mit aktivem Modul zeigt die Hilfe (`/admin?view=help`) die bebilderte Anleitung **„Flyer gestalten“** in sechs Schritten: Neuer Flyer, Vorlage wählen, Text ändern, Grafik oder Form einfügen, Ausrichten, Als PDF laden. Sie folgt derselben Regel wie das Menü (`workspaceViewVisible`: Inhaber und Redaktion, gespeicherter Modulschalter) und fehlt ohne Modul. Texte in `src/lib/help-guides.ts` und `src/lib/admin-i18n/help-guides.en.ts`, Aufnahme-Rezept `flyer` in `scripts/help-guides/recipes.mjs` (schaltet das Modul nur in der Wegwerf-Kopie ein), Bilder in `public/admin-help/guides/<de|en>/flyer/`. Neu fotografieren mit `npm run help:capture -- --only=flyer` (siehe [Bebilderte Hilfe](help-guides.md)). Die Rezepte greifen über `data-help` an „Neuer Flyer“, dem Dialog, „Anlegen und öffnen“, den Werkzeugen „Grafiken“ und „Position“, „Auf der Seite zentrieren“, „PDF laden“ und dem Exportdialog zu; diese Attribute bleiben bei Umbauten erhalten.

## Sprache der Oberfläche

Alle Texte des Studios sind zweisprachig. Wie im übrigen CMS sind die deutschen Texte die Schlüssel; die englischen stehen in `src/lib/admin-i18n/flyers.en.ts` und folgen der CMS-Sprache (Einstellung des Arbeitsbereichs oder DE/EN-Schalter). Texte außerhalb des Studios (Menü, Einstellung, Hilfe, Suche) stehen in `modules.en.ts`.

## Prüfen

- `npm test`: `tests/flyers*.test.ts` (Formate, Schema, Rich Text, QR-Codes, Hilfslinien, Touch, Formen, Grafiken, Schriften mit `pdffonts`, PDF-Renderer mit `pdftoppm`; Grafiken als Vektoren und Transparenzgruppen, Farben im gerenderten PDF), `tests/flyer-templates.test.ts` (Vorlagen aus den Website-Daten, jedes Format, Druckregeln, keine Inhalte anderer Projekte) und `tests/flyer-studio-module.test.ts` (Modul aus: keine Route, keine Schriften, keine Navigation, kein Code im CMS-Bundle; Modul an: Rechte, Herkunft, Revision, Anlegen bis Löschen).
- Browser: Vorlage wählen, Text ändern, Form, Pfeil und Grafik einfügen, Schrift wählen, „Position“ und Hilfslinien, PDF laden und mit `pdffonts` (alle Schriften eingebettet, keine Type 3) und `pdfimages` (Grafiken ohne Rasterbilder) prüfen. Desktop, Smartphone mit Touch (Chromium „Pixel 7“, WebKit „iPhone 14“), CMS auf Deutsch und Englisch. Mit ausgeschaltetem Modul: `/admin/flyers` 404, kein Menüeintrag.
