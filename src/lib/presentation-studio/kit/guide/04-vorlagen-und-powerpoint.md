# 04 · Vorlagen nutzen, anpassen und PowerPoint überführen

Dieser Teil ist das Handwerk: die richtige Vorlage wählen, sie sauber anpassen, Vorlagen kombinieren, eine bestehende Präsentation ändern und eine alte PowerPoint ins Design der Marke überführen. Wie du eigene Szenen von Grund auf entwirfst, steht in Teil 05.

## 1. Was eine Vorlage ist

Eine Vorlage (Archetyp) ist eine fertige, erprobte Folie im Skript-Format: Layout, Felder, Animation und Beispielinhalte. Alle Vorlagen sind zweisprachig (`feld` = Deutsch, `feld@en` = Englisch) und funktionieren dunkel wie hell. Du übernimmst die **Struktur** und ersetzt den **Inhalt**.

Beispiel – die Vorlage `karten`:

```text
layout: cards
eyebrow: Drei Säulen
eyebrow@en: Three pillars
title: Worauf die Lösung steht.
title@en: What the solution stands on.
items:
  - icon: devices
    title: Mobile Erfassung
    title@en: Mobile capture
    text: Erfassung direkt vor Ort, auch offline.
    text@en: Capture right on site, even offline.
    tag: Vor Ort
    tag@en: On site
  - icon: hub
    title: Gemeinsame Plattform
    title@en: Shared platform
    text: Ein Datenbestand für alle Abteilungen.
    text@en: One data set for all departments.
    tag: Zentral
    tag@en: Central
  - icon: doc
    title: Automatischer Bericht
    title@en: Automatic report
    text: Aus den Daten entsteht der Bericht auf Knopfdruck.
    text@en: The report is generated from the data at one click.
    tag: Ergebnis
    tag@en: Result
highlight: 2
```

| Teil | Art | Was du tust |
| --- | --- | --- |
| `layout: cards` | Struktur | bleibt |
| `eyebrow`, `title`, `subtitle`, `lead` | Inhalt | neu schreiben – Headline-Formel aus Teil 03 |
| `items:` mit `icon`, `title`, `text`, `tag` | Inhalt und Menge | alle Texte neu, Anzahl im guten Bereich des Layouts (hier 2–6), Icons passend zum Inhalt |
| `highlight: 2` | Gestaltung | auf den Eintrag setzen, der zählt – oder löschen |
| `…@en`-Zeilen | Sprache | bei einsprachigen Präsentationen löschen |

Zahlen, Namen und Texte in Vorlagen sind **Beispieldaten** – nie übernehmen. Die vollständigen Skripte aller Vorlagen: (Vorlagen-Katalog in Abschnitt 06 oder Python: `archetyp('id')`).

## 2. Die richtige Vorlage finden

Wähle nach der **Aussage** und der **Form des Inhalts** – nicht nach der Optik. Drei Fragen pro Folie:

1. Was soll das Publikum nach dieser Folie wissen, denken oder tun? Dieser Satz wird der `title`.
2. Welche Form hat der Inhalt: eine Zahl, eine Reihe über Zeit, Anteile, eine Liste gleichwertiger Punkte, ein Vergleich, ein Ablauf, ein System, Menschen, ein Produkt, Fließtext?
3. Wie viele Elemente sind es? Jedes Layout hat einen guten Bereich.

| Inhalt | Passende Layouts | Gute Anzahl |
| --- | --- | --- |
| Eine Zahl, die wirken soll | `stats`, `rings`, `versus`, `bigtext` | 1–4 Werte |
| Entwicklung über Zeit | `line`, `columns`, `timeline` | 3–12 Punkte |
| Anteile, Zusammensetzung, Brücke | `donut`, `waterfall` | 2–6 Teile |
| Kennzahlen-Überblick, Status | `kpi`, `stats`, `progress`, `rings` | 3–6 |
| Optionen zur Entscheidung | `options`, `table`, `versus`, `matrix` | 2–4 Optionen |
| Vorher / nachher, heute / morgen | `compare`, freie Szene `text-zu-szene` | 2–4 je Seite |
| Ablauf, Vorgehen, Methode | `process`, `phases`, `pipeline`, `cycle`, `stairs` | 3–6 Schritte |
| Plan, Zeitachse, nächste Schritte | `roadmap`, `timeline`, `checklist` | 3–7 |
| System, Plattform, Architektur | `orbit`, `hub`, `kit`, `tree`, `pyramid`, `venn` | 3–8 Bausteine |
| Gründe, Prinzipien, Angebote | `cards`, `bullets`, `areas`, `textcols`, `icongrid` | 3–6 |
| Bewertung, Stärken und Schwächen | `swot`, `matrix`, `table` | 2–5 je Feld |
| Menschen, Zielgruppen, Stimmen | `people`, `persona`, `quote`, `insight` | 1–6 |
| Produkt, Software, Screens | `device`, `mockup`, `media`, `sequence`, `insight` | 1–3 Geräte |
| Text zum Nachlesen | `prose`, `text`, `textcols`, `qa`, `letter` | 1–3 Spalten |
| Atempause, Kernsatz, Kapitel | `statement`, `bigtext`, `chapter`, `fullbleed`, `quote` | 1 Aussage |
| Abschluss | `summary`, `checklist`, `closing` | 3–4 Punkte |

- Passt eine Vorlage nur fast, nimm eine andere oder entwirf eine eigene Szene (Teil 05) – eine verbogene Vorlage sieht schlechter aus als beides.
- Abwechslung ist Teil der Qualität (Regel 8 in 00): nie zweimal direkt hintereinander dasselbe Layout, kein Layout öfter als zweimal, und gleiche Inhalte nicht immer in `bullets` oder `cards` packen. Jede Zeile der Tabelle hat mehrere Layouts – kommt eine Form wieder, nimm das nächste: Gründe als `cards`, dann `areas`, dann `icongrid`; Schritte als `process`, dann `phases` oder `cycle`; Zahlen als `stats`, dann `versus`, `kpi` oder `rings`.

## 3. Eine Vorlage anpassen – Schritt für Schritt

1. **Skript holen** (Vorlagen-Katalog in Abschnitt 06 oder Python: `archetyp('id')`) und komplett übernehmen.
2. **Sprache bereinigen.** Einsprachig Deutsch: alle `…@en`-Zeilen löschen. Einsprachig Englisch: die englischen Texte ohne `@en` schreiben, die deutschen weglassen. Zweisprachig: beide behalten, jede Übersetzung direkt unter ihrem Feld.
3. **Struktur stehen lassen:** `layout`, Feldnamen, Einrückung, Listen-Aufbau und Gestaltungsfelder (`visual`, `frame`, `side`, `columns`, `build`, `loop`, `numbered`, `float` …). Bei freien Szenen (`custom`) außerdem Klassen, Koordinaten und `data-at`.
4. **Inhalte ersetzen:** Headline nach der Formel (Aussage + Einordnung), Einträge kurz und parallel formuliert, Icons passend zum Inhalt (nur Namen aus der Icon-Liste in Teil 02), Zahlen nur echte – sonst `[…]` und `source: Beispieldaten`.
5. **Menge anpassen:** Einträge löschen oder ergänzen, solange die Anzahl im guten Bereich bleibt. Mehr Inhalt → zweite Folie oder anderes Layout. Nie quetschen.
6. **Gestaltung einstellen** – Tabelle unten.
7. **Notizen schreiben:** `notes: |`, 40–90 gesprochene Wörter (Teil 03).
8. **Prüfen** – Checkliste in Abschnitt 7.

Gestaltungsfelder, die du gezielt setzen darfst:

| Feld | Wirkung | Typisch bei |
| --- | --- | --- |
| `highlight: n` | hebt Eintrag, Balken, Säule oder Spalte n hervor | `cards`, `chart`, `columns`, `donut`, `table`, `options`, `versus`, `matrix` |
| `current: n` | markiert den aktuellen Schritt („Wir sind hier“, „Heute“) | `timeline`, `phases`, `agenda`, `stairs` |
| `build: step` / `build: all` | Klick für Klick / alles gestaffelt ohne Klick | jede Folie |
| `mode: light` / `mode: dark` | diese eine Folie hell oder dunkel | jede Folie |
| `columns: n` | Spaltenzahl | `cards`, `areas`, `icongrid`, `kpi`, `prose`, `qa` |
| `tone` | Farbe eines Eintrags: `green`, `amber`, `red`, `muted`, `solid`; bei `roadmap` `done`, `now`, `next`, `risk`; bei `kpi` `up`, `down`; bei `waterfall` `total` (Summen-Balken) | `cards`, `roadmap`, `kpi`, `waterfall` |
| `state` | Status: `done`, `next`, `risk`, `open` bzw. `grün`, `gelb`, `rot` | `checklist`, `progress`, `insight` |
| `badge` | Etikett am Favoriten | `table`, `options`, `versus` |
| `chips` | Schlagworte, getrennt mit ` \| ` | `title`, `orbit`, `persona`, `closing` |
| `image` | Bildplatz: Bildidee in einem Satz oder `asset:name` | `media`, `fullbleed`, `title`, `people`, `mockup` |
| `chrome: off` | Kopfzeile aus | nur für Vollbild-Momente |
| `hidden: yes` | beim Präsentieren übersprungen | nur auf Wunsch des Nutzers |

### Beispiel: Vorlage `karten` → fertige Folie

Briefing: Präsentation an die IT, Deutsch, Folie „Warum das Online-Studio“.

```text
layout: cards
eyebrow: Warum online
title: Drei Gründe für das Online-Studio.
subtitle: Gemeinsam, sicher, direkt.
items:
  - icon: team
    title: Gemeinsam live
    text: Mehrere Personen bearbeiten dieselbe Präsentation gleichzeitig.
    tag: Zusammenarbeit
  - icon: lock
    title: Im eigenen System
    text: Anmeldung mit dem Firmenkonto, Ablage im CMS.
    tag: Sicherheit
  - icon: sparkle
    title: KI direkt
    text: Der Assistent ändert Folien, alle sehen es sofort.
    tag: KI
highlight: 3
notes: |
  Drei Gründe, warum wir das Studio online bringen wollen. Erstens arbeiten
  wir heute mit Kopien, die jemand zusammenführen muss. Zweitens bleibt alles
  bei uns – Anmeldung, Rechte, Ablage. Und drittens, der eigentliche
  Sprung: Der KI-Assistent arbeitet direkt in der Präsentation. Darauf gehe ich gleich ein.
```

Was passiert ist: Struktur und Gestaltungsfelder sind geblieben, alle Texte sind neu, die `@en`-Zeilen sind weg (einsprachig), die Icons passen zum Inhalt, `highlight` liegt auf der Karte, die das Publikum mitnehmen soll, und die Notizen erzählen, was nicht auf der Folie steht.

## 4. Vorlagen kombinieren und erweitern

- **Freie Szenen der Bibliothek** (`waage`, `kartenfaecher`, `pfad-mit-stationen`, `fluss-szene`, `ui-mockup`, `ringe-fortschritt`, `text-zu-szene`, `netz-hintergrund`) sind `custom`-Folien mit `html`, `css` und teils `js`. Anpassen: Texte im HTML ersetzen – bei zweisprachigen Präsentationen die Paare `<span data-lang="de">…</span><span data-lang="en">…</span>` –, Klassen und Koordinaten behalten. Mehr oder weniger Elemente: Geometrie neu rechnen (Teil 05, Abschnitt 3), `data-at`-Reihenfolge und `builds` prüfen.
- **Technik übernehmen, Inhalt neu:** Eine Vorlage zeigt, wie etwas gebaut wird – die Waage Zustände pro Klick, der Pfad einen SVG-Weg mit wanderndem Punkt, das UI-Mockup eine Oberfläche aus `div`s. Für eine neue Metapher die Technik übernehmen und die Komposition neu entwerfen.
- **Wiederkehrende eigene Elemente** (z. B. ein Status-Tag auf mehreren Folien) als `x-`-Komponente im Kopfblock (`css: |`) anlegen – Teil 05, Abschnitt 5.
- **Ein Layout pro Folie.** Zwei Vorlagen auf einer Folie gibt es nicht – wird es zu viel, sind es zwei Folien.
- **Nicht von Hand schreiben:** `id`, `layer`, `anim`, `geo`, `tweaks`. Diese Felder entstehen im Bearbeiten-Modus des Studios.

## 5. Eine bestehende Präsentation ändern

1. **Skript vollständig lesen** – mit Python `print(skript())`, sonst steht es in der Datei im Block `deck-script` (dort sind `<\/script` und `<\!--` maskiert).
2. **Nur ändern, was gewünscht ist.** Alles andere Zeichen für Zeichen stehen lassen.
3. **Unverändert lassen:** `id` (adressiert die Folie), `layer`, `anim`, `geo`, `tweaks` (Anpassungen aus dem Bearbeiten-Modus), `asset:`-Verweise (eingebettete Bilder und Videos), `hidden`.
4. **Neue Folien** ohne `id` – das Studio vergibt sie. **Verschieben** = ganzen Block samt `id` verschieben. **Löschen** = ganzen Block entfernen.
5. Typische Aufträge:
   - „Folie 4 als Zeitstrahl“: `layout` wechseln, Inhalte in die Felder des neuen Layouts übertragen (`items` mit `date`, `title`, `text`), `id` und `layer` behalten, `anim`, `geo` und `tweaks` dieser Folie entfernen – sie gehören zum alten Layout.
   - „Englisch dazu“: Kopfblock `languages: de, en` und `title@en:`, zu jedem Textfeld `feld@en:` direkt darunter, auch in Listen-Einträgen, und `notes@en: |`.
   - „Hell“: Kopfblock `mode: light`; Titel, Kapitel und Folien mit dunklen Vollbild-Fotos mit `mode: dark`.
   - „Kürzer“: Texte straffen, Details in die Notizen, ähnliche Folien zusammenlegen.
   - „Schöner“ oder „mehr Wirkung“: Layout-Mix prüfen, Bullet-Folien in `cards`, `process`, `stats` oder eine eigene Szene verwandeln, Atempausen einbauen, Headlines als Aussagen schärfen.
6. Die Präsentation komplett neu bauen – mit Python `keynote_datei(DECK)` und Download-Link; ohne Python das komplette Skript als einen Codeblock (Abschnitt 00, „Ausgabe – ohne Code-Interpreter“).

## 6. Eine alte PowerPoint ins Design der Marke überführen

Der Nutzer legt **beide Dateien** in den Chat – die Studio-Datei und die alte PowerPoint (.pptx) – und schreibt zum Beispiel: „Überführe diese PowerPoint ins Design der Marke. Publikum: Bereichsleitung, Dauer: 20 Minuten.“

Das Ziel ist **nicht** eine Kopie der alten Folien im neuen Look, sondern **die beste Keynote zu diesem Inhalt**: dieselben Fakten, eine klarere Story, eine Aussage pro Folie, erprobte Vorlagen und für die Schlüsselmomente eigene Szenen.

### Schritt 1 · Alles lesen

- **Mit Python:** den Baustein am Ende dieses Abschnitts ausführen, dann `folien = pptx_lesen()` und `pptx_uebersicht(folien)`. Er liest jede Folie in der richtigen Reihenfolge: Titel, Texte mit Einrückungsebene (auch in Gruppen), Tabellen, Diagrammwerte, Bilder (entpackt nach `pptx_bilder/` – auch Fotos in Platzhaltern, als Füllung runder Formen, in Gruppen und als Folienhintergrund –, mit Flächenanteil und fertigem Verweis `asset:folieNN_M`), Sprechernotizen und ob die Folie ausgeblendet ist. Er braucht keine Zusatzpakete.
- **Ohne Python:** die PowerPoint mit den Mitteln deiner Plattform lesen. Diagrammwerte, Tabellen und Notizen besonders sorgfältig übernehmen; was du nicht lesen kannst, als `[…]` markieren und in der Antwort nennen.

### Schritt 2 · Inventar

Schreib dir je alter Folie eine Zeile: `Nr · Kernaussage in einem Satz · Inhaltsform (Liste, Tabelle, Diagramm, Prozess, Foto …) · Daten · Bilder · behalten / zusammenlegen / in die Notizen / streichen`. Ausgeblendete Folien und reine Deko-Folien (Logo-Seiten, leere Trenner, „Vielen Dank“) übernimmst du nur, wenn der Nutzer es will.

### Schritt 3 · Story neu bauen

- Publikum, Ziel und 2–4 Kernbotschaften bestimmen – aus der PowerPoint ableiten, sonst kurz nachfragen oder eine Annahme nennen.
- Bogen aus Teil 03: Haken → Spannung → Beweis → Aufruf. Kapitel ab 12 Folien, alle 4–6 Folien eine Atempause.
- **Eine Aussage pro Folie:** Textwüsten aufteilen, Wiederholungen zusammenlegen, Details in die Notizen.
- Die Folienzahl richtet sich nach der Dauer (etwa eine Folie pro Minute), nicht nach der Zahl der alten Folien.
- Bei mehr als 15 Folien zuerst die Gliederung vorlegen (`Nr · Vorlage · Headline`), außer der Nutzer will direkt das Ergebnis.

### Schritt 4 · Vorlage je Folie

| In der PowerPoint | Im Präsentations-Studio |
| --- | --- |
| Titelfolie | `title`, mit `chips` für die Kapitel |
| Agenda | `agenda` mit höchstens 6 Punkten – bei kurzen Vorträgen weglassen |
| Abschnittstrenner | `chapter` |
| Aufzählung mit 3–5 Punkten | `bullets`; `cards` oder `areas`, wenn es Säulen, Angebote oder Prinzipien sind |
| Aufzählung mit 6+ Punkten, Fließtext | aufteilen; `textcols`, `prose`, `qa`; Details in `notes` |
| Zwei Spalten, Vorher – Nachher | `compare` |
| Tabelle | `table` (bis etwa 5 Spalten und 7 Zeilen), `options` (Varianten), `checklist` (Aufgaben), `progress` (Status) |
| Säulendiagramm | `columns` |
| Balkendiagramm, Rangliste | `chart` |
| Liniendiagramm | `line` |
| Kreis- oder Ringdiagramm | `donut` |
| Wasserfall | `waterfall` |
| Kennzahlen-Folie | `stats`, `kpi`, `rings` |
| SmartArt Prozess, Pfeilkette | `process`, `phases`, `pipeline` |
| SmartArt Zyklus | `cycle` |
| SmartArt Hierarchie, Organigramm | `tree`, `pyramid` |
| Zeitachse, Gantt | `timeline`, `roadmap` |
| 2×2-Matrix, Portfolio | `matrix`; SWOT → `swot` |
| Architektur- oder Systembild | `orbit`, `hub`, `kit` – oder eine eigene Szene |
| Team, Ansprechpartner | `people` |
| Zitat, Kundenstimme | `quote`, `bigtext` |
| Großes Foto | `fullbleed` als Atempause, `media` mit Bild und Punkten |
| Screenshot einer Anwendung | `media` mit `frame: browser`, `device`, `mockup` |
| Fazit | `summary` |
| Nächste Schritte | `checklist`, `timeline` |
| Danke, Kontakt | `closing` |

Für die 2–4 wichtigsten Momente – die zentrale Idee, das Systembild, die eine Zahl – entwirfst du eine **eigene Szene** (Teil 05), wenn keine Vorlage die Aussage so stark trägt.

### Schritt 5 · Daten und Fakten exakt

- Zahlen aus Tabellen und Diagrammen **unverändert** übernehmen, mit Einheit. Die Quelle (meist in der Fußzeile der Folie) gehört in `source:`.
- Nichts ergänzen, was nicht in der PowerPoint oder im Briefing steht. Fehlt etwas: `[…]` und ein Hinweis in `notes`.
- Namen, Produktbezeichnungen und Fachbegriffe genau wie im Original schreiben.

### Schritt 6 · Bilder

- **Immer übernehmen:** Fotos von Personen (Porträts neuer Kolleginnen und Kollegen, Team, Sprecher), Fotos von Orten und Produkten, Screenshots und inhaltliche Grafiken. Ein Porträt ist der Kern seiner Folie – nie durch einen Platzhalter ersetzen.
- **Weglassen:** Logos, Deko-Elemente und Icons der alten Vorlage (`pptx_uebersicht` markiert Bilder, die auf vielen Folien wiederkehren). Das Studio bringt eigene Icons und den Markenrahmen von {{brand.name}} mit.
- **Mit Python:** `pptx_uebersicht` zeigt je Bild den fertigen Verweis, z. B. `image: asset:folie05_1`. Genau so ins Skript schreiben – in `image:` der Folie (`media`, `fullbleed`, `title`, `persona`, `quote`, `mockup`) oder bei `people` in `items` je Person. `keynote_datei(DECK)` bettet diese Bilder selbst ein und meldet jedes fehlende Bild. Eigene Namen gehen über `bilder={'werkstatt': '/pfad/foto.jpg'}`.
- **Layout mit Bildplatz wählen:** Hat die alte Folie ein Foto, braucht die neue einen Bildplatz – eine Begrüßung mit Porträt und zwei Fragen wird `media` (Fragen als `items`), nicht `qa`.
- **Ohne Python** (oder über die CMS-Verbindung, die keine Bilddateien überträgt): `image:` mit einer Bildidee („Porträt von Philipp Gersten aus der alten Folie 5“) und dem Nutzer in der Antwort sagen, welche Fotos er einsetzen muss. Bei vielen Fotos besser: im Studio Menü (…) → „PowerPoint importieren“ – das übernimmt alle Fotos automatisch; danach kannst du die Präsentation überarbeiten (`asset:`-Verweise unverändert lassen).

### Schritt 7 · Sprechernotizen

Die Notizen der PowerPoint sind die Grundlage: auf 40–90 gesprochene Wörter bringen. Fehlen sie, aus dem Folieninhalt schreiben. Was von der Folie in die Notizen gewandert ist, gehört dort hinein.

### Schritt 8 · Qualitätsprüfung vor dem Bauen

- [ ] Jede Kernaussage der PowerPoint steht auf einer Folie oder bewusst in den Notizen – nichts verloren, nichts erfunden.
- [ ] Jede Headline ist eine Aussage (Satz mit Punkt), keine Überschrift wie „Ergebnisse“.
- [ ] Keine Folie mit mehr als 5 Punkten oder mehr als etwa 40 Wörtern sichtbarem Text.
- [ ] Jede Folie hat eine passende Vorlage oder eine bewusst entworfene eigene Szene. Abwechslung nach Regel 8 (00): nie zweimal dasselbe Layout hintereinander, keines öfter als zweimal, drei von fünf Inhaltsfolien mit verschiedenem Layout – auch wenn die PowerPoint selbst nur Aufzählungen hatte.
- [ ] Keine alten Farben, Schriften, Logos oder Rahmen – nur der Markenrahmen (Teil 01).
- [ ] Zahlen identisch mit dem Original, mit `source`.
- [ ] Jedes Foto der PowerPoint (vor allem Porträts) steht als `asset:folieNN_M` auf seiner Folie; `keynote_datei` meldet keine fehlenden Bilder.
- [ ] Sprache durchgehend; bei zweisprachigen Präsentationen alle `@en`-Felder.

### Schritt 9 · Antwort

Ergebnis ausliefern (mit Python `keynote_datei(DECK)` und Download-Link; ohne Python das komplette Skript als einen Codeblock (Abschnitt 00, „Ausgabe – ohne Code-Interpreter“)) und in zwei, drei Sätzen sagen: aus wie vielen PowerPoint-Folien wie viele Folien wurden, wie viele Fotos übernommen sind, was zusammengelegt oder in die Notizen verschoben wurde, welche Bilder noch fehlen.

Wer lieber selbst zuordnet, nutzt im Studio Menü (…) → „PowerPoint importieren“: ein Layout-Vorschlag je Folie mit Begründung, frei änderbar – auch ganz ohne KI.

### Python-Baustein: PowerPoint lesen

```python
import io, os, posixpath, tempfile, zipfile
import xml.etree.ElementTree as ET
from collections import Counter

NS = {
    'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'c': 'http://schemas.openxmlformats.org/drawingml/2006/chart',
    'mc': 'http://schemas.openxmlformats.org/markup-compatibility/2006',
}
R_ID = '{%s}id' % NS['r']
R_EMBED = '{%s}embed' % NS['r']
EINBETTBAR = ('.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg')


def pptx_finden():
    """Neueste hochgeladene .pptx-Datei (Claude: /mnt/user-data/uploads, ChatGPT: /mnt/data)."""
    orte = dict.fromkeys(['/mnt/user-data/uploads', '/mnt/data', '/mnt/user-data/outputs', os.getcwd()])
    gefunden = [os.path.join(o, n) for o in orte if os.path.isdir(o) for n in os.listdir(o) if n.lower().endswith('.pptx')]
    if not gefunden:
        raise FileNotFoundError('Keine .pptx gefunden - Pfad angeben: pptx_lesen("/pfad/zur/datei.pptx").')
    return max(gefunden, key=os.path.getmtime)


def pptx_bilder_ordner():
    """Beschreibbarer Ordner für die entpackten Bilder; keynote_datei() sucht dort nach asset:folieNN_M."""
    for basis in (os.getcwd(), tempfile.gettempdir()):
        if os.access(basis, os.W_OK):
            return os.path.join(basis, 'pptx_bilder')
    raise PermissionError('Kein beschreibbarer Ordner für Bilder.')


def pptx_lesen(pfad=None, bilder_ordner=None):
    """Liest eine PowerPoint vollständig: je Folie Titel, Texte (mit Einrückungsebene), Tabellen,
    Diagrammwerte, Bilder und Sprechernotizen. Bilder werden entpackt – auch Fotos in Platzhaltern, als
    Füllung einer Form (runde Porträts), in Gruppen und als Folienhintergrund – und heißen wie ihr
    Verweis im Skript: folie05_1 → image: asset:folie05_1. Nur Standardbibliothek; mit PIL wird zugeschnitten."""
    pfad = pfad or pptx_finden()
    paket = zipfile.ZipFile(pfad)
    namen = set(paket.namelist())
    ziel = bilder_ordner or pptx_bilder_ordner()
    os.makedirs(ziel, exist_ok=True)
    try:
        from PIL import Image
    except ImportError:
        Image = None

    def lesen(teil):
        return ET.fromstring(paket.read(teil)) if teil in namen else None

    def beziehungen(teil):
        ordner, datei = posixpath.split(teil)
        wurzel = lesen(f'{ordner}/_rels/{datei}.rels')
        if wurzel is None:
            return {}
        return {rel.get('Id'): (None if rel.get('TargetMode') == 'External' else posixpath.normpath(posixpath.join(ordner, rel.get('Target'))), rel.get('Type', '').rsplit('/', 1)[-1]) for rel in wurzel}

    def absaetze(element):
        zeilen = []
        for p in element.iter('{%s}p' % NS['a']):
            text = ''.join(t.text or '' for t in p.iter('{%s}t' % NS['a'])).strip()
            if text:
                ppr = p.find('a:pPr', NS)
                zeilen.append('  ' * int(ppr.get('lvl', 0) if ppr is not None else 0) + text)
        return zeilen

    def diagramm(teil):
        wurzel = lesen(teil)
        if wurzel is None:
            return None
        plot = wurzel.find('.//c:plotArea', NS)
        art = next((k.tag.rsplit('}', 1)[-1] for k in plot if k.tag.endswith('Chart')), 'chart') if plot is not None else 'chart'
        reihen = []
        for ser in wurzel.iter('{%s}ser' % NS['c']):
            werte = [v.text for v in ser.findall('c:val//c:pt/c:v', NS)] or [v.text for v in ser.findall('c:yVal//c:pt/c:v', NS)]
            reihen.append({'name': ' '.join(v.text or '' for v in ser.findall('c:tx//c:v', NS)), 'kategorien': [v.text for v in ser.findall('c:cat//c:pt/c:v', NS)] or [v.text for v in ser.findall('c:xVal//c:pt/c:v', NS)], 'werte': werte})
        return {'art': art, 'titel': ' '.join(t.text or '' for t in wurzel.findall('.//c:title//a:t', NS)), 'reihen': reihen}

    platz_cache = {}

    def platzhalter(teil):
        """Größen der Platzhalter eines Layouts samt Master – Fotos in Platzhaltern erben dort ihre Größe."""
        if not teil or teil in platz_cache:
            return platz_cache.get(teil, {})
        groessen = {}
        wurzel = lesen(teil)
        if wurzel is not None:
            for ziel_teil, typ in beziehungen(teil).values():
                if typ == 'slideMaster' and ziel_teil:
                    groessen.update(platzhalter(ziel_teil))
            for form in wurzel.iter():
                if form.tag.rsplit('}', 1)[-1] not in ('sp', 'pic'):
                    continue
                ph = form.find('./*/p:nvPr/p:ph', NS)
                ext = form.find('p:spPr/a:xfrm/a:ext', NS)
                if ph is None or ext is None:
                    continue
                masse = (int(ext.get('cx')), int(ext.get('cy')))
                if ph.get('idx'):
                    groessen[('idx', ph.get('idx'))] = masse
                groessen[('type', ph.get('type', 'body'))] = masse
        platz_cache[teil] = groessen
        return groessen

    praesentation = lesen('ppt/presentation.xml')
    groesse = praesentation.find('p:sldSz', NS)
    breite, hoehe = (int(groesse.get('cx')), int(groesse.get('cy'))) if groesse is not None else (12192000, 6858000)
    prels = beziehungen('ppt/presentation.xml')
    folien = []
    for nr, eintrag in enumerate(praesentation.find('p:sldIdLst', NS), 1):
        teil = prels[eintrag.get(R_ID)][0]
        wurzel = lesen(teil)
        frels = beziehungen(teil)
        layout_teil = next((z for z, typ in frels.values() if typ == 'slideLayout'), None)
        folie = {'nr': nr, 'ausgeblendet': wurzel.get('show') == '0', 'titel': '', 'texte': [], 'tabellen': [], 'diagramme': [], 'bilder': [], 'notizen': ''}

        def bild(fuellung, form=None, hintergrund=False):
            blip = fuellung.find('a:blip', NS) if fuellung is not None else None
            quelle = frels.get(blip.get(R_EMBED), (None, ''))[0] if blip is not None else None
            if not quelle or quelle not in namen:
                return
            info = form.find('./*/p:cNvPr', NS) if form is not None else None
            ph = form.find('./*/p:nvPr/p:ph', NS) if form is not None else None
            ausdehnung = form.find('p:spPr/a:xfrm/a:ext', NS) if form is not None else None
            masse = (breite, hoehe) if hintergrund else (int(ausdehnung.get('cx')), int(ausdehnung.get('cy'))) if ausdehnung is not None else None
            if masse is None and ph is not None:
                groessen = platzhalter(layout_teil)
                masse = groessen.get(('idx', ph.get('idx'))) or groessen.get(('type', ph.get('type', 'body')))
            name = f"folie{nr:02d}_{len(folie['bilder']) + 1}"
            endung = posixpath.splitext(quelle)[1].lower()
            daten = paket.read(quelle)
            schnitt = fuellung.find('a:srcRect', NS)
            raender = [max(0, int(schnitt.get(k, 0))) / 100000 for k in 'ltrb'] if schnitt is not None else [0, 0, 0, 0]
            hinweis = ''
            if Image and (endung in ('.tif', '.tiff', '.bmp') or (sum(raender) > 0.005 and endung in ('.jpg', '.jpeg', '.png', '.webp'))):
                try:
                    foto = Image.open(io.BytesIO(daten))
                    b, h = foto.size
                    if sum(raender) > 0.005:
                        foto = foto.crop((round(b * raender[0]), round(h * raender[1]), round(b * (1 - raender[2])), round(h * (1 - raender[3]))))
                    puffer = io.BytesIO()
                    if endung in ('.jpg', '.jpeg'):
                        foto.convert('RGB').save(puffer, 'JPEG', quality=90)
                    else:
                        foto.save(puffer, 'PNG')
                        endung = '.png'
                    daten = puffer.getvalue()
                except Exception:
                    pass
            if endung not in EINBETTBAR:
                hinweis = f'nicht einbettbar ({endung}) - als Bildidee beschreiben'
            datei = None
            if not hinweis:
                datei = os.path.join(ziel, name + ('.jpg' if endung == '.jpeg' else endung))
                with open(datei, 'wb') as ausgabe:
                    ausgabe.write(daten)
            folie['bilder'].append({
                'asset': name if datei else None,
                'datei': datei,
                'quelle': quelle,
                'beschreibung': (info.get('descr') or info.get('name') or '') if info is not None else '',
                'flaeche_prozent': round(100 * masse[0] * masse[1] / (breite * hoehe)) if masse else None,
                'hintergrund': hintergrund,
                'hinweis': hinweis,
            })

        def formen(baum):
            for form in baum:
                art = form.tag.rsplit('}', 1)[-1]
                if art == 'AlternateContent':
                    zweig = form.find('mc:Fallback', NS)
                    zweig = zweig if zweig is not None else form.find('mc:Choice', NS)
                    if zweig is not None:
                        formen(zweig)
                elif art == 'grpSp':
                    formen(form)
                elif art == 'sp':
                    bild(form.find('p:spPr/a:blipFill', NS), form)
                    platz = form.find('p:nvSpPr/p:nvPr/p:ph', NS)
                    typ = platz.get('type', 'body') if platz is not None else 'text'
                    koerper = form.find('p:txBody', NS)
                    zeilen = absaetze(koerper) if koerper is not None else []
                    if not zeilen or typ in ('sldNum', 'dt', 'ftr'):
                        continue
                    if typ in ('title', 'ctrTitle') and not folie['titel']:
                        folie['titel'] = ' '.join(z.strip() for z in zeilen)
                    else:
                        folie['texte'].append({'art': typ, 'zeilen': zeilen})
                elif art == 'graphicFrame':
                    tabelle = form.find('.//a:tbl', NS)
                    if tabelle is not None:
                        folie['tabellen'].append([[' '.join(z.strip() for z in absaetze(zelle)) for zelle in zeile.findall('a:tc', NS)] for zeile in tabelle.findall('a:tr', NS)])
                    verweis = form.find('.//c:chart', NS)
                    if verweis is not None and verweis.get(R_ID) in frels:
                        daten = diagramm(frels[verweis.get(R_ID)][0])
                        if daten:
                            folie['diagramme'].append(daten)
                elif art == 'pic':
                    bild(form.find('p:blipFill', NS), form)

        bild(wurzel.find('p:cSld/p:bg/p:bgPr/a:blipFill', NS), hintergrund=True)
        formen(wurzel.find('p:cSld/p:spTree', NS))
        for ziel_teil, typ in frels.values():
            if typ == 'notesSlide' and ziel_teil:
                notiz = lesen(ziel_teil)
                for form in notiz.iter('{%s}sp' % NS['p']):
                    platz = form.find('p:nvSpPr/p:nvPr/p:ph', NS)
                    if platz is not None and platz.get('type') == 'body':
                        folie['notizen'] = '\n'.join(absaetze(form))
        folien.append(folie)
    # Dasselbe Bild auf vielen Folien ist Logo oder Deko der alten Vorlage.
    haeufig = Counter(b['quelle'] for f in folien for b in {x['quelle']: x for x in f['bilder']}.values())
    for f in folien:
        for b in f['bilder']:
            b['wiederkehrend'] = haeufig[b['quelle']] if haeufig[b['quelle']] >= 3 else 0
    return folien


def pptx_uebersicht(folien):
    """Druckt den Inhalt kompakt – die Grundlage für Gliederung und Zuordnung, mit dem fertigen Bildverweis."""
    for f in folien:
        print(f"\n=== Folie {f['nr']}{' (ausgeblendet)' if f['ausgeblendet'] else ''}: {f['titel'] or '(ohne Titel)'}")
        for block in f['texte']:
            print('\n'.join('  ' + zeile for zeile in block['zeilen']))
        for tabelle in f['tabellen']:
            print('  [Tabelle] ' + ' / '.join(' | '.join(zeile) for zeile in tabelle))
        for d in f['diagramme']:
            print(f"  [Diagramm {d['art']}] {d['titel']}")
            for reihe in d['reihen']:
                print(f"    {reihe['name']}: " + ', '.join(f'{k} = {w}' for k, w in zip(reihe['kategorien'], reihe['werte'])))
        for b in f['bilder']:
            art = 'Hintergrundbild' if b['hintergrund'] else 'Bild'
            groesse = f"{b['flaeche_prozent']} % der Folie" if b['flaeche_prozent'] is not None else 'Größe unbekannt'
            if b['hinweis']:
                print(f"  [{art}, {groesse}] {b['hinweis']} {b['beschreibung']}")
            elif b['wiederkehrend']:
                print(f"  [{art}, {groesse}, auf {b['wiederkehrend']} Folien - Logo oder Deko, weglassen] asset:{b['asset']}")
            else:
                print(f"  [{art}, {groesse}] image: asset:{b['asset']}  {b['beschreibung']}")
        if f['notizen']:
            print('  Notizen: ' + f['notizen'].replace('\n', ' '))
    anzahl = sum(1 for f in folien for b in f['bilder'] if b['asset'] and not b['wiederkehrend'])
    if anzahl:
        print(f"\n{anzahl} Bilder entpackt. Den Verweis (image: asset:folieNN_M) so ins Skript schreiben - keynote_datei() bettet die Bilder selbst ein.")
```

Aufruf:

```python
folien = pptx_lesen()        # neueste hochgeladene .pptx – oder pptx_lesen('/mnt/user-data/uploads/alt.pptx')
pptx_uebersicht(folien)      # Inventar zum Lesen; die Daten stecken in folien[i]['texte'], ['tabellen'], ['diagramme'], ['bilder'], ['notizen']
```

## 7. Typische Fehler – und wie es richtig ist

| Falsch | Richtig |
| --- | --- |
| `title: Ergebnisse` | `title: Die Durchlaufzeit sinkt.` + `subtitle: Bei gleicher Qualität.` |
| 8 Punkte auf `bullets` | 4 Punkte; der Rest auf eine zweite Folie oder in `notes` |
| Beispielzahlen aus der Vorlage stehen lassen | echte Zahlen oder `[…]` + `source: Beispieldaten` |
| `icon: rocket-launch` (gibt es nicht) | ein Name aus der Icon-Liste, z. B. `rocket` |
| `image: https://…/foto.jpg` | `image: Foto einer Technikerin an der Werkbank.` |
| `notes` fehlt oder ist ein Stichwort | 40–90 gesprochene Wörter, zwei Leerzeichen eingerückt |
| deutsche Feldnamen (`titel:`) | englische Feldnamen (`title:`) |
| eigene Farben (`#ff6600`), eigener Folienhintergrund | nur `var(--kn-…)`, die Bühne bleibt |
| alte Folien 1:1 nachgebaut | Story neu, eine Aussage pro Folie |
| fünfmal `bullets` hintereinander | Layout-Mix: `cards`, `process`, `stats`, `statement` … |
| alles erscheint auf einmal | Klick-Dramaturgie: pro Klick eine neue Information |
