# Präsentations-Studio

Optionales Modul, standardmäßig aus. Im CMS entstehen Präsentationen im Look der Website: Farben, Logo, Schrift, Name, Claim und Fußzeile kommen automatisch aus **Design** und **Einstellungen**. Mehrere Personen bearbeiten eine Präsentation gemeinsam, kommentieren Folien, teilen sie über ablaufende Links und laden sie als PDF, PowerPoint, Offline-Datei, Folienskript oder Folienbild. Eine KI arbeitet über den vorhandenen MCP-Zugang mit, über „Mit KI erstellen“ mit jedem beliebigen Assistenten oder offline mit der heruntergeladenen Datei.

Die Engine ist das markenfähige Kit aus `src/lib/presentation-studio/` (58 Layouts, 155 Vorlagen, 74 Elemente, 8 Szenen, 153 Symbole, Referentenansicht, PowerPoint-Import und -Export); der Abschnitt „Kit“ unten beschreibt es.

## Aktivieren

- **Neue Website:** `node scripts/create-site.mjs … --features presentation-studio` oder im Briefing `modules.presentationStudio.enabled: true`.
- **Bestehende Website:** CMS → Einstellungen → Allgemein → „Präsentations-Studio aktivieren“ und den Entwurf speichern. Eine Veröffentlichung ist nicht nötig.
- Danach steht „Präsentationen“ unter **Tagesgeschäft** (`/admin/presentations`, eine Präsentation unter `/admin/presentations/<id>`, präsentieren mit `?present=1`). Die Schnellsuche (Strg/⌘ K) findet „Neue Präsentation erstellen“; die bebilderte Hilfe zeigt „Präsentation erstellen und teilen“.
- **Ausgeschaltet** gibt es den Bereich nicht: Seiten, `/api/admin/presentations/**`, `/api/presentations/**` und `/praesentation/**` antworten mit 404, die Navigation zeigt nichts, das CMS lädt keinen Code des Studios, der MCP-Zugang bietet keine Präsentations-Werkzeuge an. Gespeicherte Präsentationen bleiben erhalten.
- **Keine Migration, keine neuen Pflicht-Umgebungsvariablen.** Optional `PRIVATE_PRESENTATION_BLOB_READ_WRITE_TOKEN` (siehe „Bilder“).

## Rechte

| Wer | Darf |
| --- | --- |
| Inhaber | Alles, in jeder Präsentation |
| Redaktion | Alle Präsentationen bearbeiten, solange eine Präsentation nicht auf „Nur ausgewählte Personen“ steht; dann gilt das Recht, das der Inhaber oder die verwaltende Person vergibt: **Verwalten** (umbenennen, archivieren, löschen, Zugriff, Teilen-Links, Markenlook), **Bearbeiten**, **Ansehen** (präsentieren, kommentieren, herunterladen) oder kein Zugriff |
| Shop-Team | Kein Zugriff |
| Gast mit Teilen-Link | „Ansehen und präsentieren“ oder „Mitbearbeiten“ genau dieser Präsentation, bis zum Ablauf oder Widerruf |
| KI-Agent (MCP) | Mit `presentations:read` lesen, mit `presentations:write` anlegen und ändern; im Namen des Inhabers, der den Schlüssel erstellt hat |

Wer eine Präsentation anlegt, verwaltet sie. Löschen verlangt die Eingabe des Titels.

## Im CMS

**Übersicht:** Karten mit Vorschaubild (im Browser aus der ersten Folie erzeugt, kein Server-Rendering), Titel, Stand und Person, Folienzahl, offenen Kommentaren, Erwähnungen, aktiven Teilen-Links, fixiertem Markenlook und eingeschränktem Zugriff. Suche über Titel und Personen, Filter „Alle“, „Von mir“, „Erwähnungen“, „Archiv“. Menü je Karte: Öffnen, Präsentieren, Umbenennen, Duplizieren, Herunterladen, Archivieren, Löschen. Oben **Offline-Studio herunterladen**, **Mit KI erstellen** und **Neue Präsentation**, darunter die einklappbare Karte **„Mit KI arbeiten – drei Wege“** (siehe [Mit KI nutzen](#mit-ki-nutzen)).

**Anlegen** – fünf Wege:

1. **Startfolge:** sechs Folien (Titel, Ablauf, Kernaussage, drei Bausteine, nächste Schritte, Abschluss) mit dem Namen der Website. Hat das Projekt ein Markenpaket in `src/lib/presentation-studio/brands/site/` mit eigenem Startdeck (`deck` in `brand.json`), nehmen Präsentationen in dessen Sprache (`lang`, sonst Deutsch) dieses Deck; der Titel kommt nur in den Kopfblock.
2. **Leer:** eine Titelfolie; Vorlagen kommen im Studio aus der Bibliothek (+).
3. **Folienskript:** einfügen oder als `.md`/`.txt` hochladen. Auch eine **Offline-Datei** (`.html`) des Studios: Skript und eingebettete Bilder kommen zurück. Codeblöcke, Text um das Skript, deutsche Feldnamen und Nummerierungen werden bereinigt; die Prüfung zeigt Fehler und Hinweise, bevor angelegt wird.
4. **PowerPoint:** eine `.pptx` wählen; der Titel kommt aus der ersten Folie (sonst Dokumenttitel oder Dateiname), solange er nicht selbst geändert wurde. Das Studio öffnet seinen Import mit einem Vorschlag je Folie (Layout, Begründung, Vorschau, frei änderbar); Texte, Listen, Tabellen, Diagramme, Bilder und Notizen gehen in passende Layouts, Animationen und frei gezeichnete Formen werden vereinfacht. Was ein Layout nicht zeigen kann, steht in den Notizen der Folie (die Begründung nennt die Zahl), lange Tabellen gehen auf mehrere Folien, ausgeblendete Folien kommen mit und bleiben beim Präsentieren ausgeblendet.
5. **Mit KI:** drei Wege in derselben Reihenfolge wie im Studio-Dialog „Mit KI erstellen oder überarbeiten“: **Verbundene KI** (im Chat schreiben, die Präsentation erscheint in der Übersicht; sonst „KI verbinden“ für die Inhaberin bzw. den Inhaber), **Im Studio** (beschreiben, worum es geht, „Anleitung kopieren“, „Antwort einfügen“; Titel und Sprache kommen aus der Antwort, keine feste Folienzahl) und **Offline-Datei** (siehe „Mit KI nutzen“).

**Sprache:** Der Dialog schlägt die Sprache der Website vor: Deutsch, außer die Website hat englische Seitentexte (`locales.en`) und nennt Englisch zuerst (`studioLanguage()` in `src/lib/site-languages.ts`). `defaultWebsiteLanguage` allein entscheidet das nicht – im Starter steht dort „en“, obwohl die Seiten deutsch sind. Dieselbe Regel gilt für Startfolge, Offline-Studio, Markenpaket und Präsentationen, die ohne Sprachangabe entstehen.

**Studio:** die Engine des Kits in einem Iframe. Text anklicken und tippen, Folien aus der Bibliothek (in der Folienleiste über die gestrichelte Kachel „Folie hinzufügen“ am Ende oder „Hier einfügen“ zwischen zwei Folien bzw. über der ersten), Einfach/Erweitert, Sprechernotizen, Hell/Dunkel je Folie, Referentenansicht. Oben: Präsentieren (Vollbild), KI, Kommentare, Versionen, Teilen, Herunterladen, wer gerade dabei ist (Avatare mit Folie und Zeitpunkt).

**Bilder** aus der **Medienbibliothek** (Bild anklicken → „Aus der Medienbibliothek“, höchstens 2400 px, WebP oder PNG mit Transparenz) oder **vom Gerät** (Bilder auf 2400 px verkleinert, Videos bis 3 MB online). Jede Präsentation hat eigene, **private** Kopien: gespeichert nach Inhalt (SHA-256), einmal je Datei, auch über Versionen und Kopien hinweg. Lokal liegen sie in `.data/presentation-assets/`, live im privaten Blob-Store (`PRIVATE_PRESENTATION_BLOB_READ_WRITE_TOKEN`, sonst der private Store des Social-Studios `PRIVATE_SOCIAL_BLOB_READ_WRITE_TOKEN`), ohne privaten Store in der Datenbank (Metadaten in `presentation-assets`, Bytes in `presentation-asset-data`). Öffentlich erreichbar ist keine Datei.

**Speicherquote:** Jede Präsentation zählt alle Dateien, die sie gespeichert hat – auch solche, die nur noch ältere Versionen, Basis-Revisionen oder noch nicht gespeicherte Uploads verwenden. Grenzen: mit privatem Blob-Store (und lokal) **60 MB** je Präsentation; **ohne privaten Blob-Store** (Dateien in der Datenbank, Neon Free hat 0,5 GB) **25 MB** je Präsentation und **100 MB für alle Präsentationen zusammen** (Zähler `presentation-asset-usage`); höchstens 1000 verschiedene Dateien je Präsentation, 200 Bilder/Videos je Stand, 3 MB je Datei. Die Quote wird vor dem Speichern der Datei geprüft. **Aufräumen ohne Polling:** Fallen Basis-Revisionen (die letzten 40 bleiben) oder Versionen (bis 50) weg und bevor ein Upload die Quote überschreiten würde, werden Dateien freigegeben, die weder der aktuelle Stand noch eine behaltene Version oder Basis verwendet; Dateien, die eine andere Präsentation (z. B. eine Kopie) hält, bleiben gespeichert. Uploads und erneut hochgeladene Dateien der letzten 30 Minuten bleiben unangetastet. Für Websites mit vielen Bildern oder Videos einen privaten Blob-Store verbinden.

**Markenlook:** `brandFromSiteConfig()` leitet aus der aktiven Palette eine dunkle und eine helle Bühne mit geprüften Kontrasten ab, nimmt die Grundschrift des Designs (TrueType aus `src/assets/flyer-fonts`, in PowerPoint eingebettet), Name, Claim (Tagline) und Fußzeile (Rechtsname · Ort). Das Logo aus Design → Logo wird eingebettet; ein dunkles Logo mit Transparenz bekommt für dunkle Folien automatisch eine weiße Fassung. Ändert sich das Design, folgen alle Präsentationen beim nächsten Öffnen. **Markenelemente, die das Design nicht ausdrückt** (Motive, Kapitelbilder, Sternenfeld, eigene Claims, Bühnenhintergründe), legt ein Projekt als Markenpaket nach `src/lib/presentation-studio/brands/site/brand.json` (Format wie unten, nur die gewünschten Teile, z. B. `css`, `assets`, `stage`, `claims`, `texts`; `colors`, `logo` und `fonts` nur, wenn sie das Design ersetzen sollen). Das Paket gehört zum Website-Projekt, nicht zum Starter. „Teilen → Markenlook → Auf aktuellem Stand fixieren“ hält Farben, Schrift und Logo einer Präsentation fest (z. B. ein Angebot, das so verschickt wurde); „Wieder dem Website-Design folgen“ hebt das auf.

## Speichern und Versionen

- **Gebündelt:** Das Studio speichert drei Sekunden nach der letzten Änderung, mit Strg+S, beim Wechsel in einen anderen Tab, vor Exporten und beim Verlassen. Keine Anfrage pro Tastendruck.
- **Text, der gerade getippt wird:** Eine Folie ändert sich erst, wenn die Eingabe abgeschlossen ist (Klick daneben, Enter, Esc). Schon der erste Tastendruck meldet der Seite aber „Ungespeicherte Änderungen“ (`kn:dirty`): Schließen des Tabs fragt nach, und „Alle Präsentationen“ sowie jeder andere Weg aus dem Editor lässt das Studio die offene Eingabe übernehmen und speichern (`kn:flush`), bevor er schließt – auch wenn die Leiste noch „Gespeichert“ zeigt. Wurde getippt und nichts geändert, steht danach wieder „Gespeichert“.
- **Übersicht und Tastatur:** Das Menü einer Karte („Aktionen für …“) öffnet sich zu der Seite, auf der zwischen CMS-Kopfzeile und unterem Rand bzw. der Navigationsleiste des Smartphones mehr Platz ist, und rollt in sich, wenn es nirgends ganz hineinpasst; die Karte schneidet es nicht ab. Pfeiltasten, Pos1 und Ende wandern durch die Einträge, Esc schließt und gibt den Fokus an den Knopf zurück (ebenso im Menü „Herunterladen“). „Umbenennen“ und „Löschen“ setzen den Cursor ins Eingabefeld.
- **Teilen-Links** zeigen ihr Ablaufdatum als Datum mit Uhrzeit („bis 18.12.2026, 17:46“), ebenso „Fixiert am …“ beim Markenlook.
- **Touch:** Auf Geräten mit grobem Zeiger sind Sprachwahl im Anlegen-Dialog, Menüeinträge, „Wiederherstellen“ und die Knöpfe der geteilten Seite mindestens 44 px groß.
- **Datensatz:** `ws_records`, Collection `presentations` (Titel, Skript, Bildverweise, gespeicherte Dateien mit Größe, Revision, Folienzahl, Sprache, Personen, Zugriff, Teilen-Links nur als Hash, Revision des Vorschaubilds, Markenlook). Dazu `presentation-revs` (Skript je Revision als Basis zum Zusammenführen, die letzten 40), `presentation-versions` (bis zu 50, automatische zuerst gelöscht), `presentation-presence`, `presentation-comments`, `presentation-thumbnails` (Vorschaubild je Präsentation), `presentation-assets`, `presentation-asset-data` und `presentation-asset-usage` (nur ohne privaten Blob-Store). Keine Schemaänderung.
- **Prüfung auf dem Server:** Sitzung oder Teilen-Link, Herkunft (`sameOrigin`), Größe (Skript 600 KB, 150 Folien, Bild/Video 3 MB je Anfrage, Speicherquote siehe oben), Ratenbegrenzung (Gäste mit Mitbearbeiten-Link: 40 Uploads je 10 Minuten und Adresse, 120 je Stunde und Link), Revision. Antworten bleiben unter 4,3 MB (Vercel erlaubt 4,5 MB): Bilder werden vor dem Lesen nach ihrer Größe als data:-URL gemessen; was nicht mehr passt, nennt die Antwort unter `later` und kommt in der nächsten Anfrage. Die Übersicht liest nur Titel, Stand und Rechte (höchstens 500 Präsentationen, keine Skripte); Vorschaubilder kommen einzeln über `/api/admin/presentations/thumbnail?id=…&v=<revision>` (privat, einen Tag im Browser). Das Skript läuft durch den DOM-freien Parser (`deck-format.mjs`) und `validateDeck()` (`src/lib/presentations/validate.ts`): Kopfblock, bekannte Layouts, Notizen, kein `<script>`/`on…=`/`javascript:`, keine externen Dateien, keine Tabulatoren, fehlende Übersetzungen. Fehler verhindern Anlegen aus Skript, KI-Antwort und MCP.
- **Versionen:** automatisch nach 15 Minuten Pause oder wenn jemand anderes speichert, „Version sichern“ mit Namen, vor dem Wiederherstellen, vor dem Überschreiben („Vor dem Überschreiben“) und vor jeder Änderung durch einen KI-Agenten. „Wiederherstellen“ macht aus einer Version eine neue Revision; der ersetzte Stand bleibt als Version. Die Version des ersetzten Stands entsteht erst, wenn die Änderung gespeichert ist (kein Rest bei einem abgelehnten Versuch).
- **Gleichzeitiges Speichern:** Auf Neon schreibt `updateExistingRecord` per Vergleichen-und-Tauschen und wiederholt die Änderung, wenn jemand anderes zuerst gespeichert hat. Das Speichern wertet nur den letzten Durchlauf aus und prüft den geschriebenen Stand (Revision, Zeit, Person); ging der Tausch verloren, führt es neu zusammen. Bildverweise kommen immer aus dem gespeicherten Stand: Uploads anderer, die noch kein Skript verwendet, bleiben 30 Minuten erhalten. Fehlt dem Server eine Datei, die der Browser verwendet, antwortet er mit `reason: "assets"` und `missing`; die Seite lädt diese Dateien aus dem Studio erneut hoch und speichert noch einmal. Andere 409-Antworten sind Fehler mit Meldung, kein Angebot zum Überschreiben.

## Gemeinsam bearbeiten

**Ansatz: ereignisbasiert, ohne Polling und ohne Live-Kanal.** Die Projektregel lautet „keine Datenbankabfrage pro Tastendruck, kein Admin-Polling“. Das Studio spricht deshalb nur bei Ereignissen mit dem Server:

| Ereignis | Anfrage | Antwort |
| --- | --- | --- |
| Studio öffnet | Präsenz „open“ | Wer sonst dabei ist, gespeicherte Revision |
| Änderung (gebündelt nach 3 s), Strg+S, Tab wird verlassen | Speichern | Neue Revision; bei zwischenzeitlichen Änderungen anderer das zusammengeführte Skript |
| Fenster/Tab bekommt den Fokus zurück | Präsenz „focus“ | wie oben; neuere Revision → wird übernommen |
| Folienwechsel (gebündelt, 2,5 s nach dem letzten) | Präsenz „slide“ | wie oben |
| Seite wird verlassen | Präsenz „leave“ (`keepalive`) | – |

Gründe: (1) die Projektregel; (2) Neon im Free-Tarif pausiert ohne Abfragen – Polling oder ein dauerhaft offener Kanal hielten die Datenbank wach und verbrauchten Rechenzeit; (3) ein WebSocket- oder SSE-Kanal in Vercel Functions bräuchte für mehrere Instanzen einen Broker (Redis o. ä.), also neue Infrastruktur pro Website; (4) das folienweise Zusammenführen macht gleichzeitiges Arbeiten auch ohne Live-Kanal sicher. Der Preis: Änderungen anderer erscheinen beim nächsten eigenen Ereignis (Speichern, Folienwechsel, Fokus), nicht sekundengenau. Präsenz ohne neues Ereignis gilt nach 10 Minuten als beendet.

**Zusammenführen:** Jede Folie trägt eine feste `id`. Speichert jemand auf einer älteren Revision, führt der Server sein Skript dreifach (Basis, eigene Fassung, gespeicherte Fassung) Folie für Folie zusammen (`src/lib/presentations/merge.ts`): verschiedene Folien, neue Folien, gelöschte Folien und Reihenfolge werden ohne Rückfrage übernommen, das Ergebnis geht sofort ins Studio zurück (während jemand tippt, erst danach). **Echte Kollisionen** – dieselbe Folie auf beiden Seiten verschieden geändert, geändert gegen gelöscht, Kopfblock (Titel, Sprachen, Deck-CSS) verschieden – öffnen den Dialog „Gleichzeitig geändert“: je Folie „Meine Fassung“, „Fassung von …“ oder „Beide behalten“ (die eigene Fassung folgt als neue Folie). Schließen behält beide. Nichts wird stillschweigend überschrieben; „Überschreiben“ gibt es nur, wenn die Basis älter als 40 Revisionen ist, und der überschriebene Stand bleibt als Version „Vor dem Überschreiben“. Die Entscheidungen im Dialog gelten für genau die Revision, zu der er geöffnet wurde (`resolve.expect`); speichert inzwischen jemand anderes, kommen die Konflikte neu.

**Kommentare** je Folie mit Antworten, Erwähnung von Personen aus Team & Zugänge (Filter „Erwähnungen“ und Zähler in der Übersicht), „Erledigt“/„Wieder öffnen“, Löschen eigener Kommentare (Verwaltende: alle). Gelesen beim Öffnen der Seitenleiste und bei Fokus.

**Teilen-Links** (Verwalten-Recht): „Ansehen und präsentieren“ oder „Mitbearbeiten“, gültig 1, 7, 30 oder 90 Tage, höchstens 30 aktiv, jederzeit widerrufbar. Die Adresse `/praesentation/zugang#<id>.<geheimnis>` erscheint einmal; das Geheimnis steht nur im Fragment (nicht in Server-Logs), wird gegen ein httpOnly-Cookie dieser Präsentation getauscht (SameSite=strict, Laufzeit = Restgültigkeit) und als SHA-256 gespeichert. Ablauf und Widerruf gelten bei jeder Anfrage. Die Teilen-Seiten `/praesentation/zugang` und `/praesentation/<id>` sind `noindex`, `no-store`, `no-referrer`; `/praesentation/…` ist als Seitenadresse reserviert, eine CMS-Seite `/praesentation` bleibt möglich und normal indexierbar. Gäste sehen keine Teammitglieder und keine Kommentare, von Personen nur Namen (statt CMS-Anmeldenamen eine undurchsichtige Kennung je Präsentation); Mitbearbeiten speichert unter „Name (Link)“.

## Herunterladen

| Format | Weg | Größe (Messung 2. Dez. 2026) |
| --- | --- | --- |
| **PDF** | Drucken → „Als PDF speichern“ (eine Seite je Folie, Endzustand der Animationen, Vektortext mit eingebetteten Schriften) | Startfolge 7 Folien: ≈ 0,8–1,1 MB |
| **PowerPoint (.pptx)** | Im Browser auf dem Master der Marke (Theme, Layouts, Schriften eingebettet), Notizen als Sprechernotizen | Neutrale Startfolge 7 Folien: 0,4 MB (1.56.0: 0,9 MB); Comondi-Startdeck 3 Folien: 0,37 MB (1.56.0: 1,4 MB, davor 3,5 MB); Comondi 12 Folien mit Planeten: 0,64 MB (1.56.0: 5,5 MB) |
| **Offline-Datei (.html)** | Das ganze Studio mit Präsentation, Bildern und KI-Anleitung in einer Datei | ≈ 1,8 MB + Bilder |
| **Offline-Studio (.html)** | Übersicht → „Offline-Studio herunterladen“: das Studio im Markenlook mit Startfolge oder leerer Titelfolie, ohne Präsentation aus dem CMS | ≈ 1,8 MB |
| **Folie als Bild (.png)** | Aktuelle Folie in 1920 × 1080 | ≈ 0,3–0,7 MB |
| **Folienskript (.md/.txt)** | Vom Server; `.md` mit Gliederung und Rückweg-Hinweis | wenige KB |

**Kleinere PowerPoint-Dateien:** Nicht nativ darstellbare Teile (Unschärfe, Leuchten, Pseudo-Elemente, schattierte Formen) gehen weiter als Bild ein, aber: deckende Bühnenhintergründe als JPEG statt PNG (350 KB → 18 KB je Modus), große halbtransparente Teile mit höchstens 600 000 Pixeln (mindestens 1×) statt doppelter Auflösung, WebP/GIF/AVIF-Fotos als JPEG (nur mit Transparenz PNG), höchstens 2560 px. Der Export der Comondi-Startfolge sank von 3,5 auf 1,4 MB und von 17 auf 8 Sekunden.

Seit 1.57.0 (`kit/engine/35-pptx-export.js`):

- **Schmuck im Folienhintergrund:** Was ein Layout nur mit Pseudo-Elementen malt (Planeten, Umlaufbahnen, Ringe), Leuchten mit `filter: blur()` ohne Text und Bild und die deckende Fläche heller Folien gehen in das Hintergrund-JPEG der Folie statt als halbtransparentes PNG auf die Folie – nur ohne Animation und Drehung, nur wenn kein eigenständiges Objekt darunter liegt (die Folie sieht gleich aus, Texte und Formen bleiben bearbeitbar darüber) und nur, wenn die Datei kleiner wird. Kleine scharfe Teile behalten ihre doppelte Auflösung: der Hintergrund ist dann 3840 × 2160. Kapitelfolie mit Planet: 480–600 KB PNG → 36–53 KB JPEG; Titelfolie mit Ringplanet: 620 KB → 108 KB.
- **Weichgezeichnete Teile** werden mit einem Pixel je Sechstel des Blur-Radius gespeichert (höchstens 1×): das Leuchten der Aussagefolie (`blur(40px)`) 346 KB → 9 KB, ohne sichtbaren Unterschied.
- **Gleiche Bilder einmal:** Bytegleiche Bilder (Logo jeder Folie, wiederkehrende Planeten, gleiche Hintergründe) sind ein Medienteil, auf das alle Folien verweisen; ungenutzte Teile entfallen. `npm run presentation:verify` prüft das.
- **SVG-Symbole:** Der PNG-Ersatz für PowerPoint vor 2016 hat bei großen Zeichnungen höchstens 600 000 Pixel (mindestens 1×); PowerPoint ab 2016 zeigt das SVG.
- **Kopfzeile über der Folie:** Die Kopfzeile (Logo, Titel, Zähler, Fortschritt) liegt wie im Browser über dem Folieninhalt; auf hellen Folien verdeckte die Folienfläche sie bisher.

Die 155 Vorlagen als ein Deck: dunkel 20,9 → 14,4 MB, hell 28,2 → 14,3 MB. Mit LibreOffice gerendert und verglichen: Folien ohne Schmuck pixelgleich, Folien mit Planeten und helle Folien im Mittel unter 1 von 255 Tonwerten verschieden (JPEG statt PNG), sichtbar anders nur die Kopfzeile, die jetzt auf hellen Folien erscheint.

Seit 1.57.1:

- **Exportierte PowerPoint öffnet wieder:** Die Diagrammfarben im Theme des Masters (`kit/engine/36-pptx-master.js`) wurden aus CSS-Farben gelesen, als wären es Bildpixel, und als `NANNANNAN` geschrieben; PowerPoint (auch auf Android) meldete „konnte nicht repariert werden“. `npm run presentation:verify` prüft jetzt jede Farbe auf sechsstelliges Hex und Maße auf `NaN`.
- **Fotos aus PowerPoint bleiben:** Der Import liest auch Folienhintergründe mit Foto. Hat eine Folie ein Foto, verlieren Layouts ohne Bildplatz in der Vorschlagsliste an Gewicht, und die Vorschau sagt „ohne das Foto der Folie“. Zitate nehmen ein Porträt oder das Hauptfoto.
- **Ältere Studio-Datei weiterverwenden:** Eine mit dem Studio gespeicherte `.html` auf ein frisch heruntergeladenes Studio ziehen (oder im PowerPoint-Dialog wählen) übernimmt Folien und Bilder; danach exportiert das neue Studio.
- **KI-Anleitung:** Der PowerPoint-Leser findet Dateien in Claude (`/mnt/user-data/uploads`) und ChatGPT (`/mnt/data`), liest Fotos aus Gruppen, Formen, Platzhaltern und Hintergründen samt Zuschnitt und schreibt sie als `asset:folieNN_M`; `keynote_datei` bettet diese Bilder selbst ein und nennt fehlende.

Seit 1.58.0:

- **Abwechslungsreiche Folien mit KI:** Die Kurzanleitung, die jede KI liest (Studio-Dialog „Mit KI“, Anfang der Offline-Datei, MCP-Übersicht), nennt alle Layouts außer `custom` nach der Form des Inhalts (Zahlen, Diagramme, Ablauf, Zeit, Vergleich, System, Text, Menschen, Produkt und Screens) mit ihren Feldern: 57 der 58 (`custom` nur in der ganzen Anleitung), bis 1.57.1 waren es 24. Ein Block „Varianten“ nennt die Optionen, mit denen ein wiederholtes Layout anders aussieht (`columns`, `headline: side`, `dropcap`, `numbered`, `terms`, `highlight`/`badge`, Ziellinie, „Heute“-Marken, `side: left`, `frame: browser`).
- **Alle 155 Vorlagen in jedem KI-Weg:** Die Kurzanleitung endet mit einem Verzeichnis aller Vorlagen, das aus der Vorlagenbibliothek entsteht: Kennung, Layout mit den Optionen, die die Vorlage ausmachen, und wofür, z. B. `textseite-initiale (prose · columns: 2 · dropcap: yes)`. Es steht im Prompt von „Mit KI“ (Studio und CMS-Dialog), am Anfang der Offline-Datei und in der MCP-Übersicht (`presentation_guide`, auch über OAuth). Eine KI ohne Datei- oder MCP-Zugriff baut die Folie aus diesen Angaben nach; mit Offline-Datei holt sie das ganze Skript mit `archetyp('id')`, über MCP mit `presentation_catalog` (kind `templates`, `id`). Die MCP-Anweisungen verlangen, jede Inhaltsfolie bei der passenden Vorlage zu beginnen und ihre Beispieldaten zu ersetzen.
- **MCP-Anleitung in der richtigen Reihenfolge:** `presentation_guide` teilte die Anleitung an jeder Zeile, die mit `# ` beginnt; ein Kommentar im Python-Prüfblock verschob dadurch Gestaltung, Format, Dramaturgie, Vorlagen und `custom` um einen Teil. Geteilt wird jetzt nur an den nummerierten Teilen; ein Test prüft die Überschriften.
- **Regel Abwechslung:** erst ein Folienplan mit Form und Layout; nie zweimal direkt dasselbe Layout, keines öfter als zweimal (über 16 Folien: Folienzahl ÷ 8), mindestens drei von fünf Inhaltsfolien verschieden, Atempausen im Wechsel. `pruefen()` in der Offline-Datei und die CMS-Prüfung (`presentation_validate`, Anlegen, Aktualisieren, „Mit KI“) melden Verstöße als Hinweise mit Alternativen aus derselben Gruppe; Speichern bleibt möglich. Eine Gliederung ohne Layouts wechselt zwischen `cards`, `bullets`, `areas` und `textcols`.
- **Übersicht auf dem Handy:** Die Präsentationsübersicht scrollt wieder mit dem Finger; nur eine geöffnete Präsentation füllt den Bildschirm mit eigenen Scrollbereichen.
- **CMS auf dem Handy:** Auch die Beitragsübersicht scrollt wieder; „Mein Konto“ des Inhabers öffnet Einstellungen → Zugang statt einer leeren Fläche; jeder Bereich endet über der Tab-Leiste und dem Assistenten-Knopf; auf 320 px breiten Geräten bleibt der Bereichsname im Kopf lesbar.

Seit 1.58.1:

- **Social Studio auf kleinen Handys:** Bei 320 × 568 ist der Kopf 159 statt 248 px hoch; die mittlere Spalte scrollt mit dem Finger auf der grauen Fläche um die Arbeitsfläche, sodass die Zeitleiste erreichbar ist. Bis 400 px zeigen die Knöpfe oben nur ihr Symbol (der Name bleibt für Screenreader). Die Arbeitsfläche selbst verschiebt weiter Ebenen und scrollt nicht.
- **Seiteneditor bei 320 px:** Der Kopf zeigt den ganzen Seitennamen statt „S…“, weil die Vorschaugröße unter 381 px in die Statuszeile rückt. Die Aktionsleiste unten bleibt im Bildschirm („Veröffentlichen“ endete bei 324 px), der Versionen-Knopf ist 36 px hoch.
- **Vorlagen bearbeiten:** Die Tab-Leiste blendet sich im Vorlageneditor aus und verdeckt nicht mehr dessen Aktionsleiste.
- **Schrift und Tippflächen:** Beschriftungen im Social Studio, Achsen der Webanalyse, die Abschnittswahl in der Vorschau, der Hinweis im Beitragseditor und kleine Texte der Vereinsverwaltung sind mindestens 12 px groß. Größere Tippflächen auf Touch-Geräten: Zurück (44 px), Sprachwahl (36 px) und Symbole oben (40 px) in der Vereinsverwaltung, Anleitung im Coach Studio (44 px), Tageszahlen im Planer (40 px) und der KI-Schalter bei den Agenten.

Seit 1.58.2:

- **Post-Planer auf Tablets:** Kanal, Uhrzeit, Marke und „Manuell“ auf den Karten sind 12 px groß (unter 1201 px Breite waren es 8 px, „Manuell“ überall). In schmalen Wochenspalten rückt die Uhrzeit unter den Kanal, die Marke endet mit „…“, Titel und Status trennen nach Silben, statt mitten im Wort umzubrechen oder über den Kartenrand zu laufen.
- **Coach-Editor auf dem Handy:** Rückgängig und Wiederholen sind 40 px breit (unter 351 px 36 px, vorher 27 und 24 px), alle Knöpfe der Kopfzeile auf Touch-Geräten 44 px hoch. Unter 401 px zeigt der Editor nur die jeweils andere Sprache („EN“ oder „DE“) und lässt das Logo-Symbol weg; ab 351 px sind Hilfe, Export, Teilen und Speichern 36 px breit.

Seit 1.58.3:

- **CMS-Start bei vielen Anfragen:** Die Übersicht lädt höchstens 1000 Anfragen und von jeder Nachricht die ersten 2000 Zeichen; eine geöffnete Anfrage lädt ihren ganzen Text nach. Viele lange Anfragen hielten das CMS sonst vom Öffnen ab. Der CSV-Export enthält weiter die ganzen Nachrichten.
- **Dunkle Darstellung:** Hinweisleiste und leerer Zustand der Beiträge, der leere Posteingang und „Alles erledigt“ in der Übersicht, Bildflächen, Meldungen (sichtbarer Schließen-Knopf, Text neben dem Statuspunkt), die Anfragefilter, der Zähler im gedrückten Seitenfilter und die Einleitung unter jedem Einstellungsbereich verwenden die Farben des Arbeitsbereichs. Die Adresse in der Suchvorschau ist dunkler (5,2:1). „Mit Teamzugang anmelden“ sieht aus wie der Link daneben. Bei 320 px bleiben „Übersicht“ und „Website“ in der Tab-Leiste ganz.
- **Echte Adresse in den Vorschauen:** Suchergebnis- und Teilen-Vorschau von Seiten, Vorlagen und Beiträgen zeigen die Website-Adresse aus Einstellungen → Allgemein statt „ihre-domain.de“, ohne gültige Adresse die Adresse des CMS. In der Editorleiste wird ab 761 px zuerst die Seitenauswahl schmaler (bis 120 px), dann der Entwurfsstatus.
- **Leinwand:** Das Menü der Designs mit Menüknopf (Fotobühne, Noir, Navy) öffnet in der Vorschau statt über dem ganzen CMS; Tippen daneben, Escape oder ein Layout ohne Menüknopf schließt es. Werkzeugleisten, Hinweise zu abgeleiteten Teilen und das Namensschild des Abschnitts rücken unter Kopfbereiche, die über der Seite liegen, und unter ein offenes Menü. Auswahlrahmen, Textrahmen und Fokus folgen der CMS-Akzentfarbe; bearbeitbare Links sehen aus wie auf der Website. Auf dem Handy springt der Fokus nach der Wahl im Seitenaufbau in das Bearbeitungsblatt.
- **Warum ein Abschnitt fehlt:** Seitenaufbau und Inspektor nennen den Grund: „Ausgeblendet“ oder bei Beitragslisten „Nicht auf der Website · Beiträge sind ausgeschaltet“ bzw. „Noch kein veröffentlichter Beitrag“, mit „Beiträge öffnen“.
- **Veröffentlichung prüfen:** „Design geändert“ erscheint nur noch bei echten Änderungen; Farben, Logo und Glas werden nach Wert verglichen („#ABC“ = „#aabbcc“), die Seitenbilder markieren nur bearbeitete Abschnitte.
- **Verständliche Prüfmeldungen:** Ein neuer Beitrag, der mit einem Textabsatz ohne Überschrift beginnt, lässt sich veröffentlichen; Textabschnitte brauchen eine Überschrift oder Text. Grenzen lauten z. B. „Bitte mindestens 7 angeben.“ statt der englischen Rohmeldung; die Aufbewahrungsfrist nennt den erlaubten Bereich (7 bis 3650 Tage), das Passwortformular eigene Meldungen, auch für ein leeres aktuelles Passwort.
- **Anmeldung:** Ein Passwort, das der Passwortmanager vor dem Laden eingetragen hat, zählt; leere Felder bekommen eine deutsche Meldung. Das Kürzel oben rechts heißt „Inhaber-Zugang“ oder „Team-Zugang“.
- **Einstellungen:** Das Suchfeld ist in voller Höhe antippbar.

## Mit KI nutzen

Drei Wege, mit denselben Namen und in derselben Reihenfolge in „Neue Präsentation → Mit KI“, im Studio-Dialog „Mit KI erstellen oder überarbeiten“ (oben „KI“) und auf der Karte **„Mit KI arbeiten – drei Wege“** der Übersicht (einklappbar, der Zustand bleibt im Browser; offen, solange es keine Präsentation gibt):

| Weg | Für wen | So geht es |
| --- | --- | --- |
| **Verbundene KI** | Wer regelmäßig mit Claude, ChatGPT, Gemini oder Copilot arbeitet | Einmal unter **KI & Agenten** verbinden, danach im Chat schreiben; die Präsentation erscheint in der Übersicht bzw. ändert sich im Studio. Nichts zu kopieren. |
| **Im Studio** | Jede KI, auch ein internes Modell, ohne Verbindung und ohne Datei-Upload | Beschreiben, worum es geht → **Anleitung kopieren** → in der KI einfügen → **Antwort einfügen**. |
| **Offline-Datei** | KI-Chats mit Datei-Upload, alte PowerPoints, Arbeit ohne Internet | **Offline-Studio herunterladen** (Übersicht, Karte, Dialog) oder im Studio Herunterladen → Offline-Datei, im Chat anhängen; das Ergebnis kommt über **Folienskript** zurück. |

„Verbunden“ zeigen beide Dialoge, sobald der KI-Zugang an ist und mindestens eine nicht getrennte, nicht abgelaufene Verbindung „Präsentationen erstellen und ändern“ (`presentations:write`) darf – gleich ob per OAuth (claude.ai, ChatGPT, Gemini, Copilot) oder API-Schlüssel (`src/lib/presentations/connection.ts`). Dann sind „Im Studio“ eingeklappt und kopierbare Beispielsätze mit dem Website-Namen sichtbar. Ohne Verbindung bekommt die Inhaberin bzw. der Inhaber **KI verbinden**, alle anderen den Hinweis, sie zu fragen. „KI verbinden“ öffnet `/admin/agents` (im Studio nach dem Speichern über die Brücke `kn:navigate`); die Karte der Übersicht verlinkt zusätzlich die Anleitungen `/admin/agents#claude`, `#chatgpt`, `#gemini`, `#copilot` und mit Verbindung `#verbunden`. Die Übersicht lädt beim Zurückkehren in den Tab neu (höchstens alle 15 s, kein Polling), sodass eine im Chat angelegte Präsentation erscheint.

### 1. Verbundene KI (MCP, direkt im CMS)

Die KI liest und schreibt Präsentationen selbst; sie nutzt ihr eigenes Modell, das CMS braucht keinen KI-Schlüssel. Ausführlich je Anbieter: [KI verbinden](mcp-agent-access.md#je-anbieter).

1. CMS → **KI & Agenten** (`/admin/agents`, nur Inhaber) → **KI-Verbindungen erlauben** einschalten → Anbieter wählen.
2. Verbinden:
   - **claude.ai (auch Claude Desktop und App), ohne Schlüssel:** claude.ai → **Anpassen → Connectors** → **„+“ → Benutzerdefinierten Connector hinzufügen** → Name und `https://<ihre-domain>/api/mcp` eintragen, Client-ID und Secret leer lassen → **Hinzufügen** → **Verbinden**. Es öffnet sich die Freigabeseite des CMS (bei Bedarf erst anmelden): **„Präsentationen lesen“** und **„Präsentationen erstellen und ändern“** einschalten, Gültigkeit wählen, **Zugriff erlauben**. Die Verbindung steht danach unter „Verbundene KIs“ und lässt sich dort trennen. Im Chat den Connector über „+“ → Connectors einschalten.
   - **ChatGPT (nicht live verifiziert):** chatgpt.com, je nach Tarif im Entwicklermodus (**Einstellungen → Apps → Erweiterte Einstellungen → Entwicklermodus**) → eigene App mit MCP-Server anlegen → Server-URL `https://<ihre-domain>/api/mcp`, Authentifizierung **OAuth** → **Verbinden** → dieselbe CMS-Freigabe.
   - **Gemini Enterprise / Microsoft Copilot Studio (nicht live verifiziert):** Verbindung mit der Serveradresse anlegen; verlangt die Oberfläche Client-ID und Secret, im CMS unter dem Anbieter eine **OAuth-App** anlegen. Schritte: [KI verbinden](mcp-agent-access.md#gemini-nicht-live-verifiziert).
   - **Claude Code (Schlüssel):** unter **Für Entwickler** → **API-Schlüssel erstellen** (Rechte wie oben) → `claude mcp add --transport http website https://<ihre-domain>/api/mcp --header "Authorization: Bearer <Schlüssel>"`, danach in Claude Code `/mcp` prüfen. Ohne `--header` meldet sich Claude Code per OAuth über die Freigabeseite an.
   - **Claude Desktop mit Schlüssel** (statt Connector): in `claude_desktop_config.json` (Einstellungen → Entwickler → Konfiguration bearbeiten) über den Adapter `mcp-remote` (npm, MIT), der den Header mitsendet:
     ```json
     { "mcpServers": { "website": { "command": "npx", "args": ["-y", "mcp-remote", "https://<ihre-domain>/api/mcp", "--header", "Authorization:${CMS_MCP_AUTH}"], "env": { "CMS_MCP_AUTH": "Bearer <Schlüssel>" } } } }
     ```
     Claude Desktop neu starten; die Werkzeuge erscheinen unter dem Hammer-Symbol.
   - **Gemini CLI, OpenAI Responses API, eigene Programme:** API-Schlüssel als Bearer-Token, Vorlagen unter **Für Entwickler** und in [KI verbinden](mcp-agent-access.md#programme-und-apis-ohne-chat-oberfläche).
3. Beispiel-Prompts:
   - „Lies mit presentation_guide die Anleitung und erstelle eine Präsentation ‚Wartungsvertrag 2027‘ mit 8 Folien für Bestandskunden: Ausgangslage, drei Vorteile, Ablauf, Preisrahmen, nächste Schritte. Prüfe das Skript vorher mit presentation_validate.“
   - „Lies die Präsentation ‚Kundentermin Herbst‘ und schärfe alle Headlines zu ganzen Sätzen. Ändere nur die betroffenen Folien.“
   - „Füge nach Folie 3 eine Zeitleiste mit den Phasen aus dem Angebot ein (Layout aus presentation_catalog).“
   - „Gib mir den Link zum Präsentieren.“

**Werkzeuge:** `presentation_list`, `presentation_read` (Skript, Revision, Gliederung mit Folien-ids, offene Kommentare, Prüfhinweise), `presentation_create` (aus Skript oder einfacher Gliederung), `presentation_update` (ganzes Skript oder `replace`/`insert`/`remove`/`move` einzelner Folien, mit `baseRevision`), `presentation_validate`, `presentation_catalog` (Layouts, Vorlagen mit Skript, Elemente, Symbole), `presentation_guide` (markenbezogene Anleitung in Teilen), `presentation_link`. Schreibvorgänge mit eigener `operationId` (Wiederholung ohne Doppelanlage), atomar mit der Freigabe geprüft, im technischen Audit protokolliert; vor jeder Änderung entsteht eine Version. Präsentationen haben keine Entwurfsstufe: Gäste mit einem bestehenden Teilen-Link sehen die Änderung eines Agenten sofort. Teilen-Links, Löschen und Rechte bleiben Sache des CMS. Grenzen je Schlüssel oder Verbindung: 60 Werkzeugaufrufe pro Minute und 2000 pro Tag, 20 MB Eingabe schreibender Werkzeuge pro Tag; ab 150 Präsentationen legt ein Agent keine neue an ([KI verbinden](mcp-agent-access.md#betrieb-und-sicherheit)).

### 2. Im Studio (Anleitung kopieren, Antwort einfügen)

- **Neu:** Präsentationen → **Mit KI erstellen** → „Im Studio“: unter **Worum geht es?** frei beschreiben (Thema, Publikum, Anlass, Länge – oder leer lassen und in der KI ergänzen) → **Anleitung kopieren** → in Claude, ChatGPT, Gemini, Copilot oder ein internes Modell einfügen → die ganze Antwort unter **Antwort einfügen** einsetzen. Keine feste Folienzahl; Titel und Sprache kommen aus dem Kopfblock der Antwort, das Titelfeld erscheint, sobald die Antwort da ist. Prüfung und Bereinigung laufen sofort; „Anlegen und öffnen“.
- **Überarbeiten:** im Studio oben **KI** → „Im Studio“: beschreiben, was sich ändern soll, auf Wunsch die aktuelle Präsentation mitschicken (Kompakt oder Vollständig), **Anleitung kopieren**, die Antwort einfügen (Strg+V geht im Studio jederzeit). Das Ergebnis lässt sich wie jede Änderung rückgängig machen; vorher gesicherte Versionen bleiben.

Die Anleitung enthält Format, Layouts, Design-Regeln und Symbole, aber keine Daten aus dem CMS.

### 3. Offline-Datei

1. In der Übersicht **Offline-Studio herunterladen** (Kopfzeile, Karte „Mit KI arbeiten“ oder „Mit KI“ → „Offline-Datei“): das Studio im Markenlook mit Startfolge, über den Link darunter mit leerer Titelfolie, ohne CMS-Daten außer der Marke (`GET /api/admin/presentations/offline?deck=start|blank`, Sitzung mit Präsentationsrechten, privat, `no-store`, als Anhang mit `sandbox`-CSP, Dateiname aus dem Website-Namen, z. B. `atelier-nord-praesentations-studio.html`). Für eine bestehende Präsentation: öffnen → Herunterladen → **Offline-Datei (.html)**.
2. Per Doppelklick im Browser öffnen (Edge, Chrome, Firefox, Safari): bearbeiten, präsentieren (Referentenansicht), PDF und PowerPoint erzeugen – ohne Internet. Strg+S speichert in die Datei (Chrome/Edge) oder als Kopie.
3. **KI ohne MCP:** die Datei einem KI-Chat mit Datei-Upload geben (gern mit einer alten PowerPoint). Am Anfang steht die KI-Anleitung (Block `ki-anleitung`); mit Code-Ausführung setzt der Python-Baustein das neue Skript in eine Kopie ein, ohne Code-Ausführung gibt die KI das Skript als Codeblock aus, das im Studio mit Strg+V eingefügt wird.
4. **Zurück ins CMS:** Präsentationen → Neue Präsentation → **Folienskript** → die `.html`-Datei wählen (Skript und Bilder kommen mit) oder ein Skript einfügen. Alternativ die PowerPoint-Datei importieren.

## Technik

| Pfad | Inhalt |
| --- | --- |
| `src/lib/presentations/model.ts` | Grenzen, Schemas, Typen (auch im Browser) |
| `src/lib/presentations/merge.ts` | Folien-ids, Dreiwege-Zusammenführung, Gliederung |
| `src/lib/presentations/validate.ts` | Prüfung wie `pruefen()` der KI-Anleitung |
| `src/lib/presentations/store.ts` | Datensätze, Rechte, Speichern, Versionen, Präsenz, Kommentare, Teilen-Links, Exporte des Skripts |
| `src/lib/presentations/assets.ts`, `media.ts` | Private Dateien nach Inhalt; Medienbibliothek und Logo (weiße Fassung) |
| `src/lib/presentations/studio.ts` | Studio-Dokument aus Kit und Markenpaket (Kit im Speicher, eine Engine, ein CSP-Hash) |
| `src/lib/presentations/agent.ts`, `src/lib/server/agents/*` | Katalog, Anleitung, Folienoperationen; MCP-Werkzeuge |
| `src/app/api/admin/presentations/[[...operation]]` | CMS-API |
| `src/app/api/presentations/studio/[id]` | Studio-Dokument (CMS oder Teilen-Link) |
| `src/app/api/presentations/shared/[[...operation]]` | Teilen-Links: Zugang, Lesen, Speichern, Präsenz |
| `src/app/admin/presentations`, `src/app/praesentation` | Seiten |
| `src/components/admin/presentations/*`, `src/components/presentations/*` | Übersicht, Editor, Seitenleisten, Brücke (`studio-bridge.ts`), Teilen-Seite |
| `kit/engine/37-host.js` | Studio-Seite der Brücke (Protokoll 2) |

**Sicherheit:** Das Studio-Dokument trägt eine eigene CSP (`script-src 'sha256-…' 'unsafe-eval'`, `connect-src 'none'`, `frame-ancestors 'self'`, `sandbox allow-scripts allow-popups allow-modals allow-downloads`) und `X-Frame-Options: SAMEORIGIN`; die globale CSP schließt nur diese Route aus. Es läuft als Iframe ohne `allow-same-origin` in einem undurchsichtigen Ursprung – auch wenn jemand die Adresse direkt öffnet. Eigenes Folien-JavaScript (`js:`) läuft erst nach Zustimmung und erreicht weder CMS noch Netz. Die Seite gibt jedem Iframe einen zufälligen Schlüssel (`?k=…`), den das Studio mit jeder Nachricht zurückschickt; angenommen wird nur, was aus dem eigenen Iframe mit dem Ursprung `null` und diesem Schlüssel kommt. Beim Verlassen oder Neuladen meldet das Studio `kn:bye`; bis zum nächsten `kn:ready` mit Schlüssel schickt die Seite nichts ins Iframe – ein Dokument, zu dem das Iframe navigiert, bekommt weder Skript noch Präsenz und kann nicht speichern. Alles ist `private, no-store`.

**Brücke (Protokoll 2):** zusätzlich zu Phase 1 `kn:slide`, `kn:pick-image`, `kn:remote` (gespeicherte Fassung übernehmen), `kn:assets` (Bilder nach der ersten Folie), `kn:presence`, `kn:capture` (Folie als Bild), `kn:import` (PowerPoint), `kn:flush`, `kn:ai`, `kn:bye`, `kn:reload` („Neu laden“ im Konfliktbanner: die Seite schickt die gespeicherte Fassung, weil ein Neuladen des Sandbox-Iframes ohne Sitzungs- oder Link-Cookie liefe); `kn:save` sendet nur neue Bilder (`fresh`), die Antwort kann `merged` tragen; mit `host.key` tragen alle Nachrichten des Studios `key`. Beschreibung in `kit/engine/37-host.js`.

**Schnelles Öffnen:** Kit einmal je Server-Instanz gelesen; Bilder bis 1,5 MB stehen im Dokument, soweit sie neben dem Kit unter 4,3 MB passen (große Videos nie), der Rest folgt nach der ersten Folie über die Seite; Vorschaubilder entstehen im Browser (480 px WebP) und höchstens alle 90 Sekunden.

**Prüfungen:** `tests/presentation-studio-module.test.ts` (Modul aus, Rechte, Zusammenführen, Konflikte, Versionen, Teilen-Links, Studio-Dokument, Folienoperationen, Übersetzungen, verlorener Vergleichen-und-Tauschen-Durchlauf wie auf Neon, Uploads beim Speichern anderer, Quote und Aufräumen, Antwortgrößen, Schlüssel der Brücke, Gastsicht, Kopien), `tests/agent-access.test.ts`, `tests/presentation-kit.test.ts`, `npm run presentation:verify`.

## Kit

### Offline-Datei bauen

```bash
npm run presentation:build                                  # neutrales Starter-Paket → .checks/presentation-studio.html
npm run presentation:build -- --brand pfad/zum/markenpaket --out studio.html [--deck deck.txt] [--report]
npm run presentation:verify -- [--brand pfad] [--out .checks/presentation-kit]   # Browserprüfung, braucht Playwright
```

- `--report` zeigt Größen je Teil und die Kontraste der Farb-Tokens (WCAG; Text ≥ 4,5 : 1, Fußnoten ≥ 3 : 1).
- Die Datei öffnet per Doppelklick in einem aktuellen Browser, läuft ohne Internet und speichert sich selbst (Strg+S).
- Die Engine ist für jede Marke dieselbe Datei: ein CSP-Hash (`script-src 'sha256-…' 'unsafe-eval'`, `connect-src 'none'`). `'unsafe-eval'` braucht nur eigenes JavaScript in Folien (`js: |`), das erst nach Zustimmung läuft.

### Aufbau (`src/lib/presentation-studio/`)

| Pfad | Inhalt |
| --- | --- |
| `kit/engine/*.js` | Engine in Abschnitten (Strings, Layouts, Szenen, Archetypen, Präsentieren, Bearbeiten, Elemente, Bibliothek, Inspector, Datenbearbeitung, Layout-Prüfung, Symbole, Verbinder, PowerPoint-Import und -Export, PowerPoint-Master, Host-Brücke). Der Build hängt die Dateien in Namensreihenfolge in eine Funktion. |
| `kit/styles/*.css` | Folien, Layouts, helle Folien, Studio-Oberfläche, Hilfe. Farben nur über Tokens (`--kn-*`, `--kn-dark-*`, `--kn-light-*`). |
| `kit/library/*.json` | 155 Vorlagen in neun Kategorien: `id`, `layout`, Titel, Verwendung und Skript, je Deutsch und Englisch. Inhalte sind neutrale Platzhalter und Beispieldaten. |
| `kit/icons.json` | 153 Symbole (Pfade im Stil der Material Symbols, Apache-2.0) mit 27 Aliassen. |
| `kit/guide/*.md` | KI-Anleitung mit Platzhaltern (`{{brand.name}}`, `{{brand.tokens}}` …); Übersicht und Vorlagen-Katalog erzeugt der Build aus der Bibliothek. |
| `deck-format.mjs` | Deck-Skript lesen und schreiben (ohne DOM), auch für Server und MCP-Prüfungen. |
| `catalogue.mjs` | Vorlagen-Katalog schreiben und lesen. Die Bibliothek steht genau einmal in der Datei: im Katalog der KI-Anleitung, aus dem Engine und Python-Baustein lesen. |
| `compose.mjs` | Markenpaket prüfen und ergänzen, Tokens, Schriften, Anleitung, Dokument mit CSP. Ohne Dateizugriff. |
| `kit-files.mjs` | Kit und Markenpaket von der Festplatte lesen; `withSiteFonts()` ergänzt Schriften der Website. |
| `site-brand.ts` | `brandFromSiteConfig(config, { siteUrl, logo })`: Markenpaket aus den Design-Einstellungen (Farben mit Kontrastprüfung, Schrift, Name, Claim, Fußzeile). |
| `brands/neutral/` | Neutrales Starter-Paket: Musterfirma, Inter und Fira Code (OFL), Logo und Zeichen als SVG, Beispielfoto (Unsplash, siehe `project/design/visual-starter-assets.json`). |

Prüfungen: `tests/presentation-kit.test.ts` (Vorlagen, Layouts, Katalog, Parser, CSP, Markenfreiheit, Kontraste, Site-Paket), `scripts/presentation-kit/verify.mjs` (alle Vorlagen hell und dunkel mit Kontaktbogen, PDF, PowerPoint, Präsentieren und Bearbeiten, Einbettung im Sandbox-Iframe).

### Markenpaket (`brand.json`)

```jsonc
{
  "id": "beispiel", "name": "Beispiel", "legalName": "Beispiel GmbH", "domain": "beispiel.de", "lang": "de",
  "claims": ["Ein Satz, der auf importierten Folien als Markenelement erkannt wird."],
  "logo": { "dark": "logo-dark.svg", "light": "logo-light.svg", "mark": "zeichen.svg", "markLight": "zeichen-hell.svg" },
  "favicon": "zeichen.svg",
  "fonts": {
    "sans": { "family": "Inter", "files": { "400": "fonts/inter-400.woff", "500": "…", "700": "…" }, "metrics": "fonts/metrics.json", "license": "fonts/OFL-Inter.txt" },
    "mono": { "family": "Fira Code", "files": { "400": "fonts/fira-code-400.woff" } }
  },
  "colors": {
    "dark":  { "bg": "#…", "ink": "#ffffff", "accent": "#…", "action": "#…", "brand": "#…", "chart": ["#…", "…"] },
    "light": { "bg": "#ffffff", "ink": "#…", "accent": "#…", "action": "#…" },
    "paper": { "paper": "#…", "ink": "#…" }
  },
  "stage": { "dark": "radial-gradient(…), linear-gradient(…)" },
  "css": "brand.css",
  "assets": { "hero": "bilder/titel.webp" },
  "deck": "start.deck.txt",
  "texts": { "de": { "character": ["…"], "imagery": "…", "voice": "…", "footer": "…" } }
}
```

- **Farben:** Pflicht sind je Modus `bg`, `ink`, `accent`, `action`. Fehlende Rollen ergänzt der Build (Verläufe, Flächen, gedimmte Textstufen, Linien, Glas, Hover, Diagrammreihen, Signalfarben). Rollen und Token-Namen: `bg`, `bgTop`, `bgBottom`, `surface`, `surfaceCode`, `surfacePanel`, `ink`, `soft`, `muted`, `faint`, `line`, `lineStrong`, `glass`, `glassStrong`, `brand`, `action` (`--kn-blue`), `actionHover`, `actionDeep`, `onAction`, `accent`, `accentStrong`, `accentPale`, `accentTint`, `success` (`--kn-green`), `info` (`--kn-teal`), `warning` (`--kn-amber`), `danger` (`--kn-red`), `chart[6]`. Schrift auf `action` ist weiß; die Aktionsfarbe braucht dafür 4,5 : 1.
- **Schriften:** nur frei lizenzierte (SIL OFL o. ä.), Lizenztext liegt bei. `scripts/presentation-kit/prepare-fonts.py` macht aus einer variablen oder statischen Quelle die drei Schnitte 400/500/700 als WOFF (lateinische Teilmenge, `kern`, `liga`, `tnum`) und `metrics.json` für den PowerPoint-Export. WOFF statt WOFF2, weil der Browser WOFF selbst entpacken kann: dieselbe Datei dient CSS und den in PowerPoint eingebetteten Schriften.
- **Logo:** `dark` für dunkle, `light` für helle Folien; `mark` (quadratisch) ersetzt in der Kopfzeile das Logo. Der PowerPoint-Master trägt die passenden Varianten.
- **`css`:** Marken-Overrides ohne Eingriff in die Engine, z. B. Sternenfeld, Kapitelmotive (`.L-chapter[data-variant="0…3"]`), Titelbild für Titelfolien ohne Bild (`.L-title.is-rings`). `url(./datei)` wird eingebettet.
- **Ohne Markenpaket** gilt `brands/neutral`. Für eine Website liefert `brandFromSiteConfig()` das Paket aus Design-Einstellungen; `withSiteFonts()` nimmt die Schriften der Website aus `src/assets/flyer-fonts` (TrueType, OFL).

### Lizenzen

Engine, Vorlagen und Anleitung gehören zum Starter. Symbole: Material Symbols (Apache-2.0). Schriften des neutralen Pakets: Inter und Fira Code (SIL OFL 1.1, Lizenztexte unter `brands/neutral/fonts/`). Keine Cloud-Dienste, keine KI-Schlüssel.
