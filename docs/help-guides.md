# Bebilderte Anleitungen im Hilfebereich

Seit 1.50.0 zeigt die Hilfe (`/admin?view=help`, Fragezeichen oben rechts) Schritt-für-Schritt-Anleitungen mit echten
Bildschirmfotos der Verwaltung. Über jedem Foto liegt eine Hervorhebung: der Rest ist abgedunkelt und entsättigt, das
Element steht frei in einem weißen, abgerundeten Rahmen mit leuchtendem Ring in der CMS-Akzentfarbe, ein Mauszeiger
zeigt auf die nächste Aktion. Texte, Hervorhebung und Zeiger zeichnet der Browser; in den Bildern ist nichts davon
eingebrannt. Daneben stehen Schritt-Titel und ein bis zwei Sätze, „Weiter“ und „Zurück“, Punkte für jeden Schritt und
die Pfeiltasten (Pos1/Ende springen an den Anfang oder das Ende, Esc schließt). „Im CMS zeigen“ öffnet den Bereich der
Anleitung und startet, wo es passt, die geführte Tour an der passenden Stelle.

Ein Erklärvideo gehört nicht dazu.

## Welche Anleitungen es gibt

| Anleitung | Bereich | Für wen |
| --- | --- | --- |
| Erste Schritte in der Verwaltung | Übersicht | Inhaber |
| Text auf einer Seite ändern | Seiten bearbeiten (Tour ab „Seiten“) | Inhaber, Redaktion |
| Ein Bild austauschen | Seiteneditor (Tour ab „Antippen“) | Inhaber, Redaktion |
| Abschnitte hinzufügen, verschieben, ausblenden | Seiteneditor (Tour ab „Antippen“) | Inhaber, Redaktion |
| Änderungen prüfen und veröffentlichen | Seiteneditor (Tour ab „Veröffentlichen“) | Inhaber |
| Einen Beitrag schreiben | Beiträge | Inhaber, Redaktion |
| Bilder hochladen und beschreiben | Medien | Inhaber, Redaktion |
| Anfragen bearbeiten | Anfragen (Kontaktformular-Postfach) | Inhaber |
| Passwort, Darstellung und Sprache | Einstellungen → Zugang | Inhaber |
| Passwort, Darstellung und Sprache | Mein Zugang | Redaktion, Shop-Team |
| Termine freigeben | Termine | Inhaber, nur mit Modul `consultations` |
| Produkte im Shop pflegen | Shop | Inhaber und Shop-Team, nur mit Shop |
| Speisen und Getränke pflegen | Speisen & Getränke | Inhaber, Redaktion, nur mit Modul `restaurantMenu` |
| Tischreservierungen annehmen | Reservierungen | Inhaber, nur mit Modul `reservations` |
| Einen Newsletter schreiben | Newsletter | Inhaber |
| Flyer gestalten | Flyer Studio | Inhaber, Redaktion, nur mit Modul `flyerStudio` (seit 1.51.0) |
| Präsentation erstellen und teilen | Präsentationen | Inhaber, Redaktion, nur mit Modul `presentationStudio` (seit 1.56.0) |

Eine Anleitung erscheint nur, wenn ihr Bereich in der Navigation der angemeldeten Person steht: dieselbe Regel wie im
Menü (`workspaceViewVisible` in `src/lib/team/permissions.ts`, Rolle und aktive Module). Anleitungen mit
`audience: "owner"` brauchen Inhaberrechte (Veröffentlichen, eigenes Passwort in den Einstellungen), `audience: "staff"`
gilt für persönliche Teamzugänge. Die Hilfe selbst darf seit 1.50.0 jede Rolle öffnen; die Textanleitungen und das
Sichern der Inhalte bleiben auf die Bereiche der Rolle beschränkt.

Technische Themen (E-Mail-Versand, Sicherheit, Team und Rollen, Design, Webanalyse, Datensicherung) bleiben kurze
Textanleitungen unter „Weitere Anleitungen“.

## Sprache und Aussehen

Alle Texte stehen deutsch in `src/lib/help-guides.ts`, die englischen in `src/lib/admin-i18n/help-guides.en.ts` (was
`core.en.ts` oder `modules.en.ts` schon übersetzt, wird dort nicht wiederholt). Die Bilder gibt es je CMS-Sprache:
`public/admin-help/guides/de/…` und `…/en/…`. Fehlt eine Sprache, zeigt die Hilfe die deutschen Bilder.

Der Viewer (`src/components/admin/help-guide-viewer.tsx`, `help-guides.module.css`) nutzt nur die Tokens aus
`src/styles/cms-glass.css`: hell und dunkel, Akzent aus der Markenfarbe (auch bei Liquid Glass und Photo Atlas),
Glas mit Unschärfe oder deckend bei „Transparenz reduzieren“, kräftigere Linien bei höherem Kontrast, Systemfarben im
Modus „Erzwungene Farben“. Auf dem Handy (bis 640 px) wird das Fenster zum Vollbild-Blatt; das Bild zoomt dort
automatisch auf den hervorgehobenen Teil (`focusZoom`), damit Schaltflächen lesbar bleiben. Bilder laden träge
(`loading="lazy"`), nur das Bild des offenen Schritts sofort, das nächste wird vorgeladen.

## Bausteine

| Datei | Inhalt |
| --- | --- |
| `src/lib/help-guides.ts` | Anleitungen, `visibleGuides()` (Rechte), `manifestProblems()` (Prüfung des Manifests) |
| `src/lib/admin-i18n/help-guides.en.ts` | Englische Texte |
| `src/data/help-guides.json` | Manifest, vom Skript erzeugt: je Sprache und Schritt Bild, Hervorhebung, Zeiger, Vergrößerung, Größe |
| `public/admin-help/guides/<sprache>/<id>/` | `1.webp` … je Schritt (gleiche Ansichten teilen sich eine Datei), `cover.webp` für die Karte |
| `scripts/help-guides/capture.mjs` | Erzeugt Bilder und Manifest |
| `scripts/help-guides/recipes.mjs` | Was vor jedem Foto passiert und was hervorgehoben wird |
| `scripts/help-guides/sandbox.mjs` | Wegwerf-Kopie der Inhalte mit erfundenen Konten und eigenem Server |
| `tests/help-guides.test.ts` | Texte, Übersetzungen, Bilder, Größe, Rechte, Rezepte |

Koordinaten im Manifest sind CSS-Pixel des aufgenommenen Fensters (1440 × 900), Ursprung oben links. Aufgenommen wird
mit doppelter Pixeldichte, gespeichert mit 1680 px Breite als WebP (Qualität 64, Titelbilder 640 px); die Hervorhebung
rechnet in Prozent und skaliert mit. Schritte mit derselben Ansicht teilen sich eine Datei. Die mitgelieferten Bilder (17 Anleitungen,
Deutsch und Englisch) sind 164 Dateien mit zusammen rund 5,6 MB; der Test erlaubt höchstens 8 MB.

## Pro Website neu fotografieren

Die mitgelieferten Bilder zeigen den neutralen Seed des Starters („Musterstudio“). Jede Website hat eigene Inhalte und
Farben, deshalb gehört vor die Abnahme:

```bash
npm run build                                    # Production-Build, den das Skript startet
npm run help:capture                             # alle Anleitungen, Deutsch und Englisch
npm run build                                    # neue Bilder und Manifest in den Build übernehmen
npm test                                         # prüft Manifest, Bilder, Größe und Rechte
```

Weitere Möglichkeiten:

```bash
npm run help:capture -- --only=medien,anfragen   # einzelne Anleitungen; die übrigen bleiben unverändert
npm run help:capture -- --lang=de                # nur eine CMS-Sprache
npm run help:capture -- --content=inhalte.json   # Inhalte der Live-Website („Inhalte sichern“ in der Hilfe)
npm run help:capture -- --data=../kopie/.data    # anderer lokaler Datenordner
npm run help:capture -- --port=3911              # anderer Port (Standard 3491)
```

Auf einer gemeinsam genutzten Maschine Build und Aufnahme mit `flock <lockdatei> …` ausführen.

Was das Skript tut:

1. Es kopiert den Build (`.next` ohne Cache) in einen temporären Ordner. Der eigene Build des Projekts bleibt
   unverändert, und die Kopie beginnt mit leeren Caches.
2. Je Anleitung und Sprache legt es eine Wegwerf-Kopie der Inhalte an: aus `.data/cms.json` (oder `--data`,
   `--content`, sonst dem Seed aus `src/data`), dazu die Mediendateien aus `.data/media`. Übernommen werden nur Entwurf,
   veröffentlichte Fassung, Mediathek und Website-Einstellungen. Anfragen, Buchungen, Bestellungen,
   Newsletter-Empfänger, Mitglieder, Statistik, Sitzungen, Push-Geräte, Teamzugänge und verbundene Dienste bleiben
   draußen; der E-Mail-Versand ist aus. Es gibt zwei erfundene Konten mit Zufallspasswort: den Inhaber und
   „Alex Beispiel“ (Redaktion, Anmeldename `redaktion.beispiel`).
3. Es startet `next start` auf `127.0.0.1` mit dieser Kopie (`WS_LOCAL_DATA_DIR`). `.env.local` wird nicht gelesen;
   Datenbank, Blob-Store, Zahlungen, KI und Queues sind leer gesetzt, damit nichts die Dienste der Website erreicht.
   Module, die eine Anleitung braucht (Termine, Shop, Speisekarte, Reservierungen), schaltet das Rezept nur in der
   Kopie ein.
4. Es meldet sich über die API an, setzt die CMS-Sprache und führt die Schritte aus `recipes.mjs` in Chromium aus
   (Browsersprache passend, reduzierte Bewegung, helle Darstellung). Erfundene Anfragen und Buchungen laufen über die
   öffentlichen Formulare der Kopie (`example.com`-Adressen).
5. Für jeden Schritt misst es das Element (`getBoundingClientRect`), den Zeiger und speichert das Foto. Danach werden
   Server, Kopien und der temporäre Build entfernt und die Gesamtgröße gemeldet. Schlägt ein Schritt fehl, bleiben
   die bisherigen Bilder der Anleitung erhalten und ein Bildschirmfoto liegt in `.checks/help-guides/`.

Playwright kommt aus dem Projekt, aus `PLAYWRIGHT_MODULES`, `NODE_PATH` oder `/opt/node22/lib/node_modules`.

### Stabile Selektoren

Die Rezepte suchen Elemente ausschließlich über Datenattribute: `data-help="…"` an den Bereichen und Dialogen
(`Modal` und `Field` nehmen dafür `help` an), `data-action`, `data-tab`, `data-area`, `data-device`, `data-filter` und
vorhandene Attribute wie `data-admin-view` oder `data-page-overview-home`. Keine sichtbaren Texte, keine
CSS-Modul-Klassen. Wer eine Komponente umbaut, behält diese Attribute; `tests/help-guides.test.ts` prüft, dass jedes
`data-help` der Rezepte im CMS vorkommt.

### Eine Anleitung ändern oder hinzufügen

1. In `src/lib/help-guides.ts` die Anleitung mit 3–7 Schritten anlegen (je ein bis zwei Sätze, Alternativtext).
   `view` ist der Bereich, `audience` optional die Rolle, `target` das Ziel für „Im CMS zeigen“ mit optionalem
   Einstellungsreiter und Tour-Schritt (`pages`, `tap`, `change`, `publish`).
2. Die englischen Texte in `src/lib/admin-i18n/help-guides.en.ts` ergänzen.
3. In `scripts/help-guides/recipes.mjs` unter derselben `id` je Schritt eine Funktion ergänzen, die die Oberfläche in
   den gewünschten Zustand bringt und `{ highlight, cursor, pad, zoom }` zurückgibt; fehlende `data-help`-Attribute in
   der Komponente ergänzen. `setup(store)` bereitet die Kopie vor (Modul einschalten).
4. `npm run build`, `npm run help:capture -- --only=<id>`, `npm run build` und das Ergebnis in der Hilfe ansehen.

Die Tests verlangen 3–7 Schritte, höchstens zwei Sätze je Schritt in beiden Sprachen, Alternativtexte, keine
Admin-Themen, Bilder für beide Sprachen, WebP, Größen wie im Manifest, Rechtecke und Zeiger im Bild, alle Bilder
zusammen unter 8 MB und die Sichtbarkeit je Rolle und Modul.
