# 02 · Skript-Format und Layouts

Das Deck-Skript ist reiner Text. Das Präsentations-Studio liest ihn und baut daraus die Folien – mit Design, Animation und Sprechernotizen. Halte dich exakt an dieses Format. Zu fast jedem Layout gibt es einen fertigen Archetyp in der Bibliothek (Vorlagen-Katalog in Abschnitt 06 oder Python: `archetyp('id')`).

## 1. Aufbau

```text
---
title: Titel der Präsentation
subtitle: Anlass oder Untertitel
lang: de
---

layout: title
eyebrow: Anlass · Datum
title: Erste Zeile der Headline.
subtitle: Zweite, gedimmte Zeile.
notes: |
  Was ich auf dieser Folie sage.

---

layout: statement
text: Die nächste Folie.
notes: |
  Sprechertext.
```

- **Kopfblock** zwischen zwei `---`: `title` (erscheint oben links auf jeder Folie), `subtitle` (darunter, solange kein Kapitel aktiv ist), `lang` (`de` oder `en`). Optional `mode: light` (helle Bühne für alle Folien; Standard ist dunkel, siehe 01 Abschnitt 1a), `css: |` (eigene Komponenten für alle Folien) und `js: |` (gemeinsame Helfer, siehe 05). Automatisches Abspielen: `autopace: slow | normal | fast` (Tempo für Folien ohne `duration`), `autoloop: yes` (nach der letzten Folie von vorne), `autoplay: yes` (startet beim Öffnen von selbst – für Bildschirme ohne Bedienung).
- **Jede Folie** beginnt mit `layout:` und endet vor der nächsten Zeile `---`. Auf jeder Folie möglich: `mode: dark` / `mode: light` (weicht vom Modus der Präsentation ab), `hidden: yes` (beim Präsentieren übersprungen, bleibt in der Datei), `chrome: off` (Kopfzeile aus), `id:` (vom Studio vergeben, nicht ändern).
- **Felder**: `feld: Wert` – immer am Zeilenanfang, Kleinbuchstaben.
- **Listen**: `items:` und darunter Einträge mit `  - `. Ein Eintrag mit mehreren Feldern:

```text
items:
  - icon: shield
    title: Kurzer Titel
    text: Ein Satz Erklärung.
  - icon: bolt
    title: Zweiter Punkt
    text: Ein Satz Erklärung.
```

  Ein Eintrag mit nur einem Titel darf kurz sein: `  - Nur ein Titel`.
- **Mehrzeiliger Text** (Notizen, Code, HTML, CSS, längere Texte): `feld: |` und darunter **jede Zeile mit zwei Leerzeichen eingerückt**. In Listen-Einträgen genauso, nur tiefer eingerückt (`    text: |` und die Zeilen darunter mit sechs Leerzeichen).
- **Hervorhebungen im Text**: `**fett**` (weiß, bold), `_kursiv_`, `*Akzent*` (Akzentfarbe), `==Marker==` (Unterstreichung in der Akzentfarbe), `` `code` ``. Sparsam: höchstens eine Hervorhebung pro Text.
- **Listen im Text**: In Textfeldern (`text`, `lead`, `body`, `quote`, `aside`, `note`) beginnt eine Zeile mit `- ` für einen Aufzählungspunkt oder mit `1. ` für eine nummerierte Liste. In `body` macht `### ` eine Zwischenüberschrift.
- **Notizen**: `notes: |` als letztes Feld jeder Folie. Erscheinen nur in der Referentenansicht.
- **Kapitel**: Ein `chapter`-Layout startet ein neues Kapitel (Name = Titel). Alternativ bei beliebiger Folie `chapter: Name`. Das Kapitel steht oben links in der Kopfzeile und rechts in der Kapitel-Navigation.

## 2. Felder, die bei jeder Folie gehen

| Feld | Bedeutung |
| --- | --- |
| `eyebrow` | Kleine Überzeile in Großbuchstaben (Kontext, Kapitel, „Teil 2 · …"). |
| `title` | Headline-Zeile 1 (weiß). Ganzer Satz mit Punkt. |
| `subtitle` | Headline-Zeile 2 (gedimmt, gleiche Größe). Kontrast oder Einordnung. |
| `lead` | Ein erklärender Satz unter der Headline (max. ~25 Wörter). |
| `notes` | Sprechernotizen. |
| `build` | `step` = Klick für Klick, `all` = alles erscheint zusammen (gestaffelt). Ohne Angabe gilt der Standard des Layouts. |
| `chrome` | `off` blendet die Kopfzeile aus (nur für besondere Vollbild-Momente). |
| `duration` | Optional: Sekunden, die die Folie beim automatischen Abspielen (Taste A) stehen bleibt (bei Klick-für-Klick-Folien auf die Schritte verteilt). Ohne Angabe richtet sich das Tempo nach der Textmenge. Im Bearbeiten-Modus über das Uhr-Symbol für alle Folien einstellbar. |
| `chapter` | Setzt den Kapitelnamen ab dieser Folie. |
| `hidden` | `yes` blendet die Folie beim Präsentieren aus (wie in PowerPoint): Sie bleibt im Deck und in der Seitenleiste, wird beim Weiterklicken, im Auto-Modus und im PDF übersprungen. Nur setzen, wenn der Nutzer es will. |
| `sound` | `yes` spielt ein eingebettetes Video der Folie mit Ton (sonst stumm). |
| `controls` | `yes` zeigt Wiedergabe-Steuerung am Video. |
| `css` | Eigenes CSS nur für diese Folie (siehe `custom`). |
| `id` | Stabile Folien-id (`s-ab12c`). Vergibt das Studio selbst – **nie ändern oder erfinden**. |
| `layer` | Freie Elemente über der Folie (Texte, Formen, Linien, Karten …) – schreibt der Bearbeiten-Modus. Unverändert lassen. |
| `anim` | Animations-Anpassungen aus dem Bearbeiten-Modus (`schlüssel = at fx tempo verzögerung`). Unverändert lassen. |
| `geo` | Geometrie-Anpassungen aus dem Bearbeiten-Modus (z. B. der per Ankerpunkt verbogene Rückpfeil bei `process` mit `loop: yes`). Unverändert lassen. |

### Sprache: Deutsch, Englisch oder beides

Frag vor dem Schreiben, welche Sprache gewünscht ist.

- **Eine Sprache**: Kopfblock `lang: de` oder `lang: en`, alle Texte in dieser Sprache.
- **Zweisprachig** (Umschalter DE/EN in Folien, Notizen und Referentenansicht): Kopfblock `lang: de` (Grundsprache) und `languages: de, en`. Jedes Textfeld bekommt seine Übersetzung als `feld@en:` direkt darunter – auch in Listen-Einträgen, im Kopfblock (`title@en:`) und bei den Notizen (`notes@en: |`). Zahlen, Icons, Bilder und Layout-Felder werden nicht übersetzt.

```text
---
title: Strategie 2027
title@en: Strategy 2027
lang: de
languages: de, en
---

layout: bullets
title: Drei Hebel.
title@en: Three levers.
items:
  - title: Daten
    title@en: Data
    text: Einmal erfassen.
    text@en: Capture once.
notes: |
  Deutscher Sprechertext.
notes@en: |
  English speaker notes.
```

- In `html: |` (eigene Szenen) zweisprachige Texte als `<span data-lang="de">…</span><span data-lang="en">…</span>` schreiben.
- `pruefen()` im Python-Baustein meldet fehlende Übersetzungen.

### Tabellen: Ampeln und Marken

In `table`-Zellen werden `grün`/`gelb`/`rot` (auch `green`/`amber`/`red`) zu Ampel-Punkten, `ja`/`nein`/`teilweise` zu Häkchen, Strich und Teil-Markierung.

## 3. Die Layouts

Standard-Animation in Klammern: **Klick** = ein Element pro Klick, **gestaffelt** = alles erscheint nacheinander ohne Klick.

### `title` – Auftakt (gestaffelt)
Große Headline links, rechts ein Visual. Erste Folie jeder Präsentation.
Felder: `eyebrow`, `title`, `subtitle`, `lead`, `chips` (2–4, getrennt mit ` | `), `cta` (Button-Text, z. B. „Los geht’s"), `visual` (`orbit` | `image` | `rings` | `none`).
- `visual: orbit` braucht `items` (4–6 Stationen mit `icon` + `title`) und `core` (Text in der Mitte) + optional `coreicon`.
- `visual: image` braucht `image:`.
- Ohne `visual`: mit `image` → Bild, mit `items` → Orbit, sonst `rings` (dezente Lichtringe).

```text
layout: title
eyebrow: Physical AI · Unsere 12-Monats-Reise · November 2026
title: Robot safety without slowdown.
subtitle: Safe or fast? Pick both!
lead: Zwölf Monate vom ersten Pitch bis zum Prototyp – und wohin es geht.
chips: Die Reise | Der Markt | Das Produkt | Der Ausblick
cta: Keynote starten
```

### `agenda` – Ablauf (gestaffelt)
Felder: `eyebrow`, `title` (Standard „Agenda"), `subtitle`, `items` (3–6, je `title`, optional `text`, `tag` z. B. „10 min"), `current` (Nummer des hervorgehobenen Punkts). Ohne `items` werden die Kapitel automatisch gelistet.

### `chapter` – Kapiteltrenner (gestaffelt)
Große, leuchtende Ziffer rechts. Felder: `title` (= Kapitelname), `lead`, optional `eyebrow` (Standard „Kapitel 02"), `number` (Standard: automatisch gezählt).

### `statement` – Kernaussage (Klick)
Eine Aussage groß, auf Klick die Pointe in Akzentfarbe. Felder: `eyebrow`, `text` (die Aussage), `accent` (Pointe), `source` (Quelle), `icon` (optional, großes Icon darüber).
Nutze es für Thesen, Fragen ans Publikum, Übergänge. Text max. ~15 Wörter, Pointe max. ~15 Wörter.

### `bullets` – Punkte (Klick)
Headline links, nummerierte Punkte rechts; der aktuelle Punkt ist hervorgehoben. Mit `image` wandert die Liste unter die Headline und das Bild nach rechts.
Felder: Kopf-Felder, `items` (3–5, je `title` + optional `text`, optional `icon` statt Nummer), `image`.

### `cards` – Karten (gestaffelt)
Headline oben, 2–6 Karten unten. Felder: Kopf-Felder, `items` (je `icon`, `title`, `text`, optional `tag` + `tone`), `highlight` (Nummer der Karte mit Akzent-Hintergrund), `columns` (optional).
`tone` färbt den Tag: `green` | `amber` | `red` | `muted` | `solid`.

### `process` – Ablauf (Klick)
3–6 Stationen nebeneinander, verbunden. Felder: Kopf-Felder, `items` (je `icon`, `title`, `text`), `loop: yes` (Rückpfeil vom letzten zum ersten Schritt), `record` (leuchtende Linie darunter mit Text – „der rote Faden"), `icon` (Icon für `record`).
Rückpfeil und Linie erscheinen nach dem letzten Schritt. Start, Spitze und Bogen des Rückpfeils verschiebt der Nutzer im Studio mit Ankerpunkten (gespeichert in `geo`).

### `timeline` – Zeitstrahl (Klick)
3–7 Meilensteine. Felder: Kopf-Felder, `items` (je `date`, `title`, `text`), `current` (Nummer des „Heute"-Punkts – pulsiert; spätere Punkte wirken als Zukunft gedimmt).

### `stats` – Große Zahlen (gestaffelt, Zahlen zählen hoch)
2–4 Zahlen. Felder: Kopf-Felder, `items` (je `value` z. B. „42 %", „1.200", „3x", `label` (2–3 Wörter), `text`), `source` (Quelle unten links – Pflicht bei echten Daten).

### `compare` – Vergleich (Klick)
Links gedimmt („vorher"), rechts mit Akzent („nachher"), Pfeil dazwischen. Felder: Kopf-Felder, `left` (Überschrift links), `leftitems`, `right` (Überschrift rechts), `rightitems` (je 2–4 Einträge, `title` + optional `text`).

### `media` – Bild + Text (gestaffelt)
Felder: Kopf-Felder, `image`, `frame` (`plain` | `browser` | `phone`), `url` (Text in der Browser-Adresszeile), `side` (`right` Standard | `left`), `caption`, `items` (2–4 kurze Punkte mit Häkchen; optional `icon`).
Für Screenshots von Anwendungen: `frame: browser`. Für mobile Apps: `frame: phone`.

### `fullbleed` – Vollbild-Foto (gestaffelt)
Foto über die ganze Folie, Text unten links auf einem Verlauf. Felder: `eyebrow`, `title`, `subtitle`, `lead`, `image`. Ideal als Atempause oder Kapitelauftakt.

### `quote` – Zitat (gestaffelt)
Felder: `quote` (max. ~30 Wörter), `name`, `role`, `image` (optional Porträt; sonst Initialen). Nur echte, belegbare Zitate.

### `chart` – Balken (gestaffelt, Balken wachsen)
Headline links, horizontale Balken rechts. Felder: Kopf-Felder, `items` (3–8, je `label` + `value` – die erste Zahl im Wert bestimmt die Balkenlänge), `max` (optional), `highlight` (Nummer des hervorgehobenen Balkens), `source`.

### `orbit` – System / Zusammenhang (gestaffelt)
Text links, rechts ein Kern mit 3–8 Stationen auf einem Ring; die Stationen leuchten nacheinander auf. Signature-Element. Felder: Kopf-Felder, `core`, `coreicon`, `items` (je `icon` + `title`, max. 2 Wörter), `chips` (optional).

### `code` – Code / Prompt (gestaffelt)
Text links, rechts ein Editor-Fenster. Felder: Kopf-Felder, `file` (Dateiname im Fensterkopf), `code: |` (eingerückt). Zeilen-Markierungen am Zeilenanfang: `++ ` grün (neu), `-- ` rot (entfernt), `!! ` gelb (Achtung), `>> ` Akzentfarbe (Schlüsselzeile), `~~ ` gedimmt. Zeilen mit `#` am Anfang werden weiß und fett.

### `people` – Team (gestaffelt)
2–6 Karten mit Avatar. Felder: Kopf-Felder, `items` (je `name`, `role`, `text`, optional `image`). Ohne Bild erscheinen Initialen.

### `closing` – Abschluss (gestaffelt)
Felder: `title` (Standard „Danke."), `subtitle`, `lead` (der Aufruf), `contacts` (Liste: E-Mail, Telefon, Link – Icon wird erkannt), `chips`, `image` (z. B. QR-Code) + `caption`.

### Diagramme, Vergleiche, Abläufe – die Archetyp-Layouts

Alle animiert, alle mit Beispiel in der Bibliothek. Werte in Zeilenlisten trennst du mit ` | `. Zahlen dürfen Einheiten tragen („4,2 Mio. €“) – gerechnet wird mit der ersten Zahl. Bei echten Daten immer `source:`, sonst `source: Beispieldaten`.

| Layout | Wofür | Felder |
| --- | --- | --- |
| `columns` | Säulendiagramm (3–12 Säulen, wachsen nacheinander) | Kopf-Felder, `unit`, `items` (je `label`, `value`), `highlight`, `target` + `targetlabel` (Ziellinie), `source` |
| `line` | Verlauf über Zeit, bis 4 Reihen (Klick je Reihe) | Kopf-Felder, `labels` (Zeitpunkte mit \|), `unit`, `items` (je `label`, `values` mit \| – gleich viele wie labels), `highlight` (Reihe), `source` |
| `donut` | Anteile am Ganzen (2–6 Segmente, Prozente automatisch) | Kopf-Felder, `items` (je `label`, `value`), `highlight`, `center`, `centerlabel`, `source` |
| `matrix` | 2×2-Matrix mit Punkten | Kopf-Felder, `yaxis`, `xaxis`, `items` (4 Quadranten: oben links, oben rechts, unten links, unten rechts; je `title`, `text`), `highlight`, `dots` (je `label`, `x`, `y` in Prozent von links unten) |
| `funnel` | Trichter mit Umwandlungsraten (Klick je Stufe) | Kopf-Felder, `items` (3–6, je `label`, `value`, optional `text`), `source` |
| `journey` | Customer/Employee Journey mit Stimmungskurve | Kopf-Felder, `items` (3–6, je `stage`, `icon`, `title`, `text`, `score` von -2 bis 2; ≤ -1 = Schmerzpunkt) |
| `roadmap` | Vorhaben in Spuren über Perioden | Kopf-Felder, `labels` (Perioden mit \|), `today` (z. B. `2.5` = Mitte der 2. Periode), `todaylabel`, `items` (je `lane`, `title`, optional `text`, `from`, `to` = Periodennummern, `tone`: `done` \| `now` \| `next` \| `risk`) |
| `table` | Vergleichstabelle, Favorit markiert | Kopf-Felder, `labels` (Kopfzeile mit \|, erste Spalte = Kriterium), `items` (je `title`, `values` mit \|), `highlight` (Spaltennummer ohne Kriterium), `badge`. `ja`/`nein`/`teilweise` werden zu Symbolen. |
| `options` | 2–4 Varianten zur Entscheidung | Kopf-Felder, `items` (je `title`, `value`, `text`, `features` mit \|), `highlight` (empfohlene), `badge` |
| `kpi` | KPI-Dashboard (bis 6 Kacheln) | Kopf-Felder, `items` (je `label`, `value`, `delta`, `note`, `trend` = Werte mit \| für eine Mini-Kurve, `tone: up/down` überschreibt die Farbe), `columns`, `source` |
| `text` | Fließtext zum Nachlesen | Kopf-Felder, `body: \|` (ein Absatz pro Zeile), dazu entweder `items` (Faktenspalte, je `value`, `label`) oder `quote` + `source` |
| `summary` | Executive Summary | Kopf-Felder, `items` (3–4 Kernpunkte, je `title`, `text`, optional `icon`), `kpis` (bis 4, je `value`, `label`), `recommendation` |
| `swot` | SWOT-Analyse | Kopf-Felder, `strengths`, `weaknesses`, `opportunities`, `threats` (je Liste mit 2–5 kurzen Punkten) |
| `pyramid` | Ebenen, die aufeinander aufbauen (Klick von unten) | Kopf-Felder, `items` (3–5, von der Spitze zur Basis, je `title`, `text`) |
| `rings` | KPI-Ringe (2–4 Ringe füllen sich) | Kopf-Felder, `items` (je `value` z. B. „82 %“, `label`, optional `text`), `max` (Standard 100), `source` |
| `progress` | Fortschritt je Bereich mit Ampel (Balken wachsen) | Kopf-Felder, `items` (3–7, je `title`, optional `text`, `value` in %, `state`: `grün` \| `gelb` \| `rot`), `source` |
| `cycle` | Kreislauf, z. B. PDCA (Klick je Station) | Kopf-Felder, `core` (Mitte), `coreicon`, `items` (3–6, je `icon`, `title`, `text`) |
| `venn` | Schnittmenge aus 2–3 Kreisen | Kopf-Felder, `items` (2–3, je `title`, `text`), `core` (Text in der Schnittmenge) |
| `tree` | Organigramm / Baum: Kopf und 2–5 Zweige | Kopf-Felder, `core` (oberster Knoten), `coreicon`, `centerlabel` (Rolle), `items` (je `icon`, `title`, `text`, `features` mit \| als Unterpunkte) |
| `icongrid` | Raster aus Icons oder Wortmarken (bis 12) | Kopf-Felder, `items` (je `icon`, `title`, optional `text`; ohne `icon` = Wortmarken-Kachel, z. B. Partner), `columns` |
| `waterfall` | Wasserfall: vom Start- zum Endwert | Kopf-Felder, `unit`, `items` (erster = Startwert, dann Veränderungen mit Vorzeichen, `tone: total` für Summen-Balken; je `label`, `value`), `source` |
| `versus` | 2–3 Zahlen im direkten Vergleich | Kopf-Felder, `items` (je `label`, `value`, `text`), `highlight` (Gewinner), `badge`, `source` |
| `stairs` | Reifegrad-Treppe (Stufen steigen auf) | Kopf-Felder, `items` (3–6, je `title`, `text`), `current` (Stufe „Heute“), `todaylabel` |
| `checklist` | Aufgaben mit Status, zählt „n / m erledigt“ | Kopf-Felder, `items` (je `title`, optional `text`, `state`: `done` \| `next` \| `risk` \| `open`, `tag` z. B. Termin oder Name) |

### Reine Text-Folien – schön gesetzt statt Text draufgeklatscht

| Layout | Wofür | Felder |
| --- | --- | --- |
| `prose` | Textseite: ein-, zwei- oder dreispaltig, mit oder ohne Headline | Kopf-Felder (alle optional – ohne Titel steht der Text groß und mittig), `body: \|` (Absätze, `### ` Zwischenüberschrift, `- ` / `1. ` Listen), `columns` (1–3, ohne Angabe nach Textmenge), `headline: side` (Headline links, Text rechts) oder `headline: none`, `dropcap: yes` (große Initiale), `asidetitle` + `aside` (Merkkasten rechts; `**fett**` im Kasten wird zur großen Kennzahl) |
| `textcols` | 2–4 Textspalten mit Zwischenüberschrift oder nummerierte Absätze | Kopf-Felder, `items` (je `title`, `text` – Listen erlaubt, optional `icon`), `numbered: yes` (große Nummern), `rows: yes` (Absätze untereinander, bis 5) |
| `bigtext` | Ein Absatz in großer Schrift: Haltung, Mission, Leitgedanke, Kundenstimme | `eyebrow`, `text` (`**fett**` wird weiß, `*Akzent*` leuchtet), `source`, `align: center` |
| `qa` | Fragen und Antworten, Interview oder Glossar | Kopf-Felder, `items` (je `title` = Frage/Begriff, `text` = Antwort/Erklärung), `columns` (1–2), `terms: yes` (Glossar: Begriff links, Erklärung rechts) |
| `letter` | Brief, Vorwort, Editorial mit Unterschrift | Kopf-Felder (optional, dann links), `greeting`, `body: \|`, `signoff`, `name`, `role`, optional `image` (Porträt) |

### Produkt, UX und Vorgehen – Folien wie auf einer Konferenz

Light-Mockups (Screens, Phones, Status-Pillen) entstehen aus Text – kein Screenshot nötig. Pillen färben sich nach dem Wort: *freigegeben, genehmigt, erledigt, live* = grün, *geplant, wartet, Entwurf* = gelb, *Verzug, blockiert, Risiko* = rot, sonst Akzentfarbe.

| Layout | Wofür | Felder |
| --- | --- | --- |
| `hub` | Große Frage links, Kern mit 2–4 Bausteinen rechts (Einstieg, Angebot, Disziplinen) | Kopf-Felder (kurzer Titel ≤ 22 Zeichen wird riesig), `core`, `coreicon`, `items` (2–4, je `icon`, `title`, `text`), `side: left` (Bild links) |
| `phases` | Phasen mit großen Icons und Pfeilen | Kopf-Felder, `items` (3–6, je `icon`, `title`, optional `text`), `current` (Nummer der aktuellen Phase: davor Haken, „Wir sind hier“), `bandtitle` + `band` (Liste: Tätigkeit, die alle Phasen begleitet), `caption` |
| `pipeline` | Listen, die mit Pfeilen zu einem Ergebnis führen | Kopf-Felder, `items` (1–3 Spalten, je `title`, `icon`, `text: \|` mit `- `-Zeilen), `result`, `resulttext`, `resulticon` (hervorgehobene Ergebniskarte), `caption` |
| `insight` | Nutzerstimme → Entscheidung → Screen | Kopf-Felder, `source` (Label über dem Zitat), `quote`, `caption` (Label der Entscheidung), `decision`; Screen: `icon`, `screen` (Titel), `name`, `status` (Pille), `items` (Schritte, je `title`, `state: done` \| `next`), `nexttitle` + `next`. Ohne `quote`: Text links (mit `lead`), Screen rechts |
| `sequence` | 3–5 Bildkacheln mit Pfeilen (Bedarf → Konzept → UI → Produkt) | Kopf-Felder, `items` (je `title` = Bildunterschrift, `visual`: `person` (Icon + Zitat in `text`) \| `wire` (Skizze) \| `screen` \| `phone` (Mini-Screen: `text` = Titel, `value` = Pille) \| `parts` (`value` = Pille, `text` = Button) \| `number` (`value` groß, `text`) \| `icon` \| `image`), `caption` |
| `kit` | Gemeinsame Bausteine links, Produkte rechts, die sie nutzen (Design-System, Plattform) | Kopf-Felder, `left`, `right` (Spalten-Labels), `items` (2–4 Bausteine, je `title` = Art, `text` = Beispiel, `visual`: `pill` \| `button` \| `input` \| `chip` \| `toggle` \| `check`), `rightitems` (1–3 Screens, je `icon`, `title`, `text` = Zeile – Pille, Button und Suche kommen aus den Bausteinen), `caption` |
| `areas` | Nummerierte Felder: Name groß, ein Satz (Einsatzfelder, Prinzipien, Programm) | Kopf-Felder, `items` (2–9, je `title`, `text`, optional `icon`, sonst ✦), `columns` |
| `device` | Text neben Phone oder Browser mit Mock-Screen | Kopf-Felder, `items` (Funktionen links, je `icon`, `title`, optional `text`), `frame: browser` (sonst Phone), `url`, `icon`, `screen`, `status`, `rightitems` (Zeilen im Screen, je `title`, `text`, `value` = Pille, optional `icon`), `cta` (Button), `side: left` |
| `persona` | Persona-Karte mit Zielen, Hürden, Bedürfnissen | Kopf-Felder (rechts), `name`, `role`, `image` (optional, sonst Avatar-Icon `icon`), `chips`, `quote`, `items` (2–3 Spalten, je `icon`, `title`, `text: \|` mit `- `-Zeilen) |
| `mockup` | Screenshots in MacBook, Tablet und Phone, schweben sanft | Kopf-Felder, `items` (1–3 Geräte, je `device`: `laptop` \| `tablet` \| `phone`, `image` = Screenshot, bei drei Phones `caption`), `chips`, `caption`, `side: left`, `float: no` (ohne Schweben). Kombinationen: MacBook, MacBook + Phone, Tablet, Tablet + Phone, Phone, zwei oder drei Phones, MacBook + Tablet + Phone. Ohne Screenshot zeigt der Screen eine neutrale Beispiel-Oberfläche |

### `custom` – Eigene Szene (das wichtigste Layout)
Für jede Folie, die etwas zeigt. Wie du sie entwirfst: Abschnitt **eigene-folien** (05). Felder:
- Kopf-Felder (`eyebrow`, `title`, `subtitle`, `lead`) optional – dann steht die Szene darunter (Szenenfläche ca. 1630 × 520 px), sonst 1630 × 820 px.
- `bleed: yes` – die Szene füllt die ganze Leinwand (1920 × 1080 px); Texte im sicheren Bereich x 140–1770, y 150–970.
- `html: |` – deine Szene: Studio-Komponenten (01), eigene `x-`-Elemente, `div`/`span`/`p`/`h2`/`h3`/`ul`/`svg`/`canvas`/`img`.
- `css: |` – CSS nur für diese Folie (automatisch begrenzt). Zustände pro Klick mit `&[data-build="n"] .x-… { … }`. Eigene `@keyframes` erlaubt.
- `js: |` – optional JavaScript mit der `kit`-API (Canvas, Pfade, Partikel …), siehe 05.
- `builds:` – Anzahl Klicks (nötig bei Zuständen per `data-build`; sonst aus `data-at`/`data-until` ermittelt).

Regeln für `custom`:
1. Feste px-Koordinaten; `position: absolute` für Kompositionen, Flex/Grid für Reihen. Geometrie nachrechnen.
2. Animation pro Element: `data-at="0"`, `"1"`, `"2"` … (0 = beim Erscheinen). Effekt: `data-fx="up"` (Standard) | `fade` | `left` | `right` | `pop` | `grow` | `zoom` | `draw` (SVG-Linien zeichnen sich) | `none`. Verzögerung: `style="--d:300ms"`. Ausblenden ab Klick n: `data-until="n"`.
3. Für Positionierung `transform` verwenden – die Einblend-Animation nutzt `translate`/`scale` und kommt sich damit nicht in die Quere.
4. Icons: `<i data-icon="shield"></i>`. Zahlen, die hochzählen: `class="kn-count"`. Orbit mit automatischer Anordnung: `<div class="kn-orbit" data-orbit>` mit `.kn-orbit-core` und `.kn-orbit-node`-Kindern. Ring-Anzeige: `<div class="kn-gauge" style="--v:.7">`.
5. Bildplatz: `<div class="kn-media" data-img style="width:600px;height:400px"></div>` – der Nutzer zieht später ein Bild hinein.
6. Eigene Klassen mit Präfix `x-`; wiederkehrende Komponenten im Kopfblock (`css: |` zwischen den ersten `---`).
7. Verboten: `<script>`-Tags und `on…`-Attribute im HTML (Code gehört in `js:`), externe Dateien/URLs, `<iframe>`, Formulare, Farben außerhalb der Tokens, Schriftgrößen unter 18 px, Text in SVG (`<text>`) – Beschriftungen als HTML darüberlegen.

```text
layout: custom
eyebrow: Freie Gestaltung
title: Vom Prompt zur Bühne.
subtitle: Eigene Szenen, gleiche Bausteine.
html: |
  <div class="x-scene">
    <svg class="x-beam" viewBox="0 0 1630 420" data-at="1" data-fx="draw" aria-hidden="true">
      <path d="M380 210 C 500 210, 560 210, 690 210"/>
    </svg>
    <div class="kn-card x-a" data-at="0" data-fx="left">
      <span class="kn-icon-tile"><i data-icon="chat"></i></span>
      <h3>Briefing</h3>
      <p>Thema, Publikum und Ziel.</p>
    </div>
    <div class="x-core" data-at="1" data-fx="pop" style="--d:300ms">
      <span class="kn-icon-tile is-lg is-solid kn-pulse"><i data-icon="sparkle"></i></span>
      <b>Deck-Skript</b>
    </div>
  </div>
css: |
  .x-scene { position: relative; height: 100%; }
  .x-beam { position: absolute; top: 40px; left: 0; width: 1630px; height: 420px; overflow: visible; }
  .x-beam path { fill: none; stroke: var(--kn-accent); stroke-width: 2.5; }
  .x-a { position: absolute; top: 110px; left: 0; width: 380px; }
  .x-core { position: absolute; top: 150px; left: 50%; display: grid; justify-items: center; gap: 14px; transform: translateX(-50%); }
  .x-core b { font-size: 30px; }
notes: |
  Sprechertext.
```

## 4. Bilder

- `image: Bildidee in einem Satz` → erscheint als gestalteter Platzhalter; im Bearbeiten-Modus steht die Bildidee darauf. Der Nutzer zieht das echte Bild hinein.
- `image: asset:abc123` → bereits eingebettetes Bild. **Niemals ändern oder erfinden.**
- `image: https://…` oder `image: foto.jpg` wird aus Sicherheitsgründen **nicht geladen** (die Datei baut keine Verbindungen nach außen auf) – es erscheint der Platzhalter, der Nutzer lädt das Bild hoch.
- Pro Präsentation 2–6 Bilder: Titel, Atempausen (`fullbleed`), Produkt-Screens (`media` mit `frame: browser`).
- **Videos** (MP4, WebM, MOV) zieht der Nutzer im Bearbeiten-Modus genauso in jeden Bildplatz (auch in Geräte-Mockups und eigene Szenen). Sie stehen danach als `image: asset:…` im Skript, laufen stumm in Schleife, sobald die Folie beim Präsentieren erscheint (`sound: yes` mit Ton, `controls: yes` mit Steuerung). Links zu YouTube & Co. werden nicht geladen.

## 5. Icons

Nur diese Namen verwenden:

`add` · `api` · `apps` · `arrowBack` · `arrowDown` · `arrowForward` · `arrowUp` · `audit` · `award` · `bolt` · `box` · `brain` · `bug` · `building` · `calendar` · `call` · `camera` · `cancel` · `car` · `cart` · `certificate` · `chart` · `chat` · `check` · `checkCircle` · `checklist` · `chevronLeft` · `chevronRight` · `chip` · `clock` · `close` · `cloud` · `code` · `compass` · `construction` · `contrast` · `copy` · `darkMode` · `dashboard` · `database` · `delete` · `devices` · `doc` · `dot` · `download` · `edit` · `energy` · `error` · `euro` · `expand` · `eye` · `eyeOff` · `factory` · `feedback` · `filter` · `fingerprint` · `flag` · `folder` · `fullscreen` · `fullscreenExit` · `globe` · `grid` · `handshake` · `health` · `heart` · `help` · `history` · `home` · `hub` · `idea` · `image` · `info` · `insights` · `inspect` · `key` · `lab` · `language` · `law` · `layers` · `leaf` · `lightMode` · `link` · `lock` · `loop` · `mail` · `map` · `medical` · `mic` · `money` · `more` · `motion` · `move` · `northEast` · `notes` · `palette` · `panelClose` · `panelOpen` · `pause` · `person` · `phone` · `pie` · `pin` · `plane` · `play` · `policy` · `print` · `puzzle` · `question` · `quote` · `recycle` · `redo` · `remove` · `replay` · `robot` · `robotArm` · `rocket` · `route` · `save` · `saveAs` · `school` · `science` · `search` · `sensor` · `settings` · `shield` · `ship` · `slideshow` · `solar` · `sparkle` · `speed` · `star` · `target` · `team` · `terminal` · `text` · `thumb` · `timeline` · `tools` · `train` · `tree` · `trend` · `trendDown` · `trophy` · `truck` · `tune` · `undo` · `upload` · `userCheck` · `verified` · `video` · `warehouse` · `warning` · `water`

Synonyme, die auch funktionieren: `arrow`, `build`, `bulb`, `users`, `gear`, `document`, `time`, `growth`, `analytics`, `ai`, `security`, `quality`, `world`, `email`, `network`, `process`.
