## Format

```text
---
title: Titel der Präsentation
subtitle: Anlass · Datum
lang: de
---

layout: title
eyebrow: Anlass · Datum
title: Die Headline als ganzer Satz.
subtitle: Die zweite, ruhigere Zeile.
chips: Thema A | Thema B | Thema C
notes: |
  Was ich auf dieser Folie sage, 40 bis 90 Wörter.

---

layout: cards
title: Drei Gründe, warum es sich lohnt.
items:
  - icon: shield
    title: Sicher
    text: Ein Satz Erklärung.
  - icon: bolt
    title: Schnell
    text: Ein Satz Erklärung.
  - icon: team
    title: Gemeinsam
    text: Ein Satz Erklärung.
notes: |
  Sprechertext.
```

- Kopfblock ganz oben zwischen zwei Zeilen `---`: `title`, `subtitle`, `lang` (`de` oder `en`).
- Jede Folie beginnt mit `layout:` und endet vor einer Zeile `---`.
- Felder: `feld: Wert`, am Zeilenanfang, klein geschrieben, englische Feldnamen wie unten.
- Listen: `items:` und darunter `  - title: …`; weitere Felder desselben Eintrags mit vier Leerzeichen darunter.
- `notes: |` ist das letzte Feld jeder Folie; jede Zeile darunter mit zwei Leerzeichen eingerückt.
- Zweisprachig (Deutsch und Englisch mit Umschalter): im Kopfblock `languages: de, en` und `title@en:`. Zu jedem Textfeld die Übersetzung `feld@en:` direkt darunter, auch in Listen-Einträgen, und `notes@en: |` nach `notes`.
- Hervorhebung im Text: `**fett**`, `*Akzent*` – höchstens eine pro Text.

## Layouts – nach der Form des Inhalts

Das Studio hat 58 Layouts. Wähle für jede Folie zuerst die **Form des Inhalts** (Zahl, Ablauf, Vergleich …), dann ein Layout aus dieser Gruppe – nicht für alles `bullets` oder `cards`. Kommt eine Form wieder, nimm ein anderes Layout derselben Gruppe. Nur diese Layouts, mit diesen Feldern. Jede Folie kann `eyebrow` (Überzeile), `title`, `subtitle`, `lead` (ein erklärender Satz) und `notes` haben.

**Auftakt und Gliederung**
- `title` – Auftakt: `chips: A | B | C`
- `agenda` – Ablauf: `items` (title, text)
- `chapter` – Kapiteltrenner: `title`, `lead`
- `closing` – Abschluss: `title`, `lead`, `contacts` (Liste: E-Mail, Telefon, Link)

**Atempause, eine Aussage**
- `statement` – Aussage groß, Pointe auf Klick: `text`, `accent`
- `bigtext` – ein Absatz groß (Haltung, Mission): `text`, `source`
- `quote` – echtes Zitat: `quote`, `name`, `role`
- `fullbleed` – Vollbild-Foto mit Titel: `image` (Bildidee), `title`, `lead`

**Gründe, Prinzipien, Angebote**
- `bullets` – 3–5 Punkte, Klick für Klick: `items` (title, text)
- `cards` – 2–6 Karten: `items` (icon, title, text)
- `areas` – 2–9 nummerierte Felder, Name groß: `items` (title, text)
- `textcols` – 2–4 Textspalten: `items` (title, text)
- `icongrid` – Raster aus bis zu 12 Symbolen: `items` (icon, title, text)
- `summary` – Zusammenfassung: `items` (title, text), `recommendation`

**System, Aufbau, Zusammenhang**
- `orbit` – Kern mit 4–6 Stationen: `core`, `items` (icon, title)
- `hub` – Frage links, Kern mit 2–4 Bausteinen: `core`, `coreicon`, `items` (icon, title, text)
- `tree` – Organigramm, Kopf mit 2–5 Zweigen: `core`, `items` (icon, title, text)
- `pyramid` – 3–5 Ebenen von der Spitze zur Basis: `items` (title, text)
- `venn` – Schnittmenge aus 2–3 Kreisen: `items` (title, text), `core`

**Zahlen**
- `stats` – 2–4 große Zahlen: `items` (value, label, text), `source`
- `versus` – 2–3 Zahlen im direkten Vergleich: `items` (label, value, text), `highlight`, `source`
- `rings` – 2–4 Prozent-Ringe: `items` (value, label, text), `source`
- `kpi` – bis 6 Kennzahl-Kacheln: `items` (label, value, delta, note), `source`
- `progress` – Fortschritt je Bereich: `items` (title, text, value in %, state: grün | gelb | rot)

**Diagramme**
- `columns` – Säulen: `unit`, `items` (label, value), `source`
- `chart` – waagrechte Balken: `items` (label, value), `highlight`, `source`
- `line` – Verlauf, bis 4 Reihen: `labels: 2023 | 2024 | 2025`, `unit`, `items` (label, values: 1 | 2 | 3), `source`
- `donut` – Anteile am Ganzen: `items` (label, value), `center`, `source`
- `waterfall` – vom Start- zum Endwert: `unit`, `items` (label, value – erster = Startwert, dann +/−), `source`
- `funnel` – Trichter mit 3–6 Stufen: `items` (label, value, text), `source`

**Ablauf, Vorgehen**
- `process` – 3–6 Schritte: `items` (icon, title, text)
- `phases` – Phasen mit „Wir sind hier“: `items` (icon, title, text), `current` (Nummer)
- `pipeline` – Listen führen zu einem Ergebnis: `items` (icon, title, `text: |` mit `- `-Zeilen), `result`, `resulttext`
- `cycle` – Kreislauf: `core`, `items` (icon, title, text)
- `stairs` – Reifegrad-Treppe: `items` (title, text), `current` (Stufe „Heute“)

**Zeit und Plan**
- `timeline` – Meilensteine: `items` (date, title, text), `current` (Nummer)
- `roadmap` – Vorhaben über Zeit: `labels: Q1 | Q2 | Q3 | Q4`, `items` (lane, title, from, to)
- `journey` – Kunden- oder Mitarbeiterreise mit Stimmung: `items` (stage, icon, title, text, score von -2 bis 2)
- `checklist` – Aufgaben mit Status: `items` (title, text, state: done | next | open | risk)

**Vergleich, Entscheidung**
- `compare` – vorher / nachher: `left`, `leftitems`, `right`, `rightitems` (je title, text)
- `table` – Vergleichstabelle: `labels: Kriterium | A | B`, `items` (title, values: x | y), `highlight`
- `options` – 2–4 Varianten: `items` (title, value, text, features: a | b), `highlight` (empfohlene)
- `matrix` – 2×2-Matrix: `yaxis`, `xaxis`, `items` (vier Quadranten: title, text)
- `swot` – SWOT: `strengths`, `weaknesses`, `opportunities`, `threats` (je Liste mit `  - title: …`)

**Text zum Nachlesen**
- `prose` – Textseite: `body: |` (Absätze)
- `text` – Fließtext mit Faktenspalte: `body: |`, `items` (value, label) oder `quote` + `source`
- `qa` – Fragen und Antworten: `items` (title = Frage, text = Antwort)
- `letter` – Brief, Vorwort: `greeting`, `body: |`, `signoff`, `name`, `role`
- `code` – Code oder Prompt: `file`, `code: |`

**Menschen und Bilder**
- `people` – Team: `items` (name, role, text)
- `persona` – Persona: `name`, `role`, `quote`, `items` (icon, title, `text: |` mit `- `-Zeilen)
- `media` – Bild und Text: `image` (Bildidee in einem Satz), `items` (2–4 kurze Punkte)

**Produkt, Screens, Vorgehen**
- `sequence` – 3–5 Bildkacheln mit Pfeilen (Bedarf → Konzept → Produkt): `items` (title = Bildunterschrift, visual: person | wire | screen | phone | number | icon, text, value)
- `insight` – Nutzerstimme → Entscheidung → Screen: `quote`, `decision`, `screen`, `status`, `items` (title, state: done | next)
- `device` – Funktionen neben Phone oder Browser: `items` (icon, title, text), `screen`, `status`, `rightitems` (title, text, value)
- `kit` – gemeinsame Bausteine links, Produkte rechts: `left`, `right`, `items` (title, text, visual: pill | button | input | chip | toggle | check), `rightitems` (icon, title, text)
- `mockup` – Screenshots in MacBook, Tablet, Phone: `items` (device: laptop | tablet | phone, image)

Das 58. Layout, `custom` (eigene Szene mit HTML), braucht die volle Anleitung und ist hier nicht erlaubt.

**Varianten.** Kommt ein Layout ein zweites Mal, dann in einer anderen Variante:
- `prose`: `columns: 1` | `2` | `3`, `headline: side`, `dropcap: yes`, Merkkasten mit `asidetitle` + `aside: |`
- `textcols`: `numbered: yes` (große Nummern) oder `rows: yes` (untereinander)
- `cards`, `icongrid`, `areas`, `kpi`: `columns: 2` | `3` | `4`
- `qa`: `columns: 1` oder `terms: yes` (Glossar)
- `bullets`, `title`: `image` (Bildidee) daneben; `title` mit `visual: orbit` (`core`, `items`) oder `cta`
- `bigtext`: `align: center` · `statement`: `icon`
- `cards`, `chart`, `columns`, `donut`, `versus`, `table`, `options`: `highlight` (Nummer), dazu `badge` bei `versus`, `table`, `options`
- `columns`: `target` + `targetlabel` (Ziellinie) · `donut`: `centerlabel`
- `process`: `loop: yes` · `phases`: `current`, `bandtitle` + `band` · `pipeline`: `resulticon`
- `roadmap`: `today` + `todaylabel` · `stairs`: `current` + `todaylabel`
- `hub`, `device`, `mockup`: `side: left` · `device`, `media`: `frame: browser`

**Vorlagen.** Zu jedem Layout gibt es fertige Vorlagen, 155 insgesamt. Diese Anleitung enthält ihr Verzeichnis (Kennung, Layout mit Optionen, wofür). Wähle für jede Inhaltsfolie zuerst die passende Vorlage und nimm ihr Layout mit diesen Optionen, statt mit einem leeren Layout zu beginnen. Mit der Offline-Datei oder MCP-Zugang holst du ihr Skript – `archetyp('id')` bzw. `presentation_catalog` (kind `templates`, `id`) – und passt es an. Beispieldaten immer ersetzen.

Icons – nur diese Namen: `add` · `api` · `apps` · `arrowBack` · `arrowDown` · `arrowForward` · `arrowUp` · `audit` · `award` · `bolt` · `box` · `brain` · `bug` · `building` · `calendar` · `call` · `camera` · `cancel` · `car` · `cart` · `certificate` · `chart` · `chat` · `check` · `checkCircle` · `checklist` · `chevronLeft` · `chevronRight` · `chip` · `clock` · `close` · `cloud` · `code` · `compass` · `construction` · `contrast` · `copy` · `darkMode` · `dashboard` · `database` · `delete` · `devices` · `doc` · `dot` · `download` · `edit` · `energy` · `error` · `euro` · `expand` · `eye` · `eyeOff` · `factory` · `feedback` · `filter` · `fingerprint` · `flag` · `folder` · `fullscreen` · `fullscreenExit` · `globe` · `grid` · `handshake` · `health` · `heart` · `help` · `history` · `home` · `hub` · `idea` · `image` · `info` · `insights` · `inspect` · `key` · `lab` · `language` · `law` · `layers` · `leaf` · `lightMode` · `link` · `lock` · `loop` · `mail` · `map` · `medical` · `mic` · `money` · `more` · `motion` · `move` · `northEast` · `notes` · `palette` · `panelClose` · `panelOpen` · `pause` · `person` · `phone` · `pie` · `pin` · `plane` · `play` · `policy` · `print` · `puzzle` · `question` · `quote` · `recycle` · `redo` · `remove` · `replay` · `robot` · `robotArm` · `rocket` · `route` · `save` · `saveAs` · `school` · `science` · `search` · `sensor` · `settings` · `shield` · `ship` · `slideshow` · `solar` · `sparkle` · `speed` · `star` · `target` · `team` · `terminal` · `text` · `thumb` · `timeline` · `tools` · `train` · `tree` · `trend` · `trendDown` · `trophy` · `truck` · `tune` · `undo` · `upload` · `userCheck` · `verified` · `video` · `warehouse` · `warning` · `water`

## Regeln

1. Eine Aussage pro Folie. `title` ist ein ganzer Satz mit Punkt (höchstens etwa 8 Wörter), `subtitle` die zweite Zeile.
2. Listen mit 3–5 Einträgen, Texte kurz (höchstens etwa 14 Wörter).
3. **Abwechslung:** Erst den Folienplan machen – je Folie Form und Layout (`4 · Ablauf · phases`), dann schreiben. Nie zweimal direkt hintereinander dasselbe Layout. Kein Layout öfter als zweimal, bei mehr als 16 Folien höchstens Folienzahl ÷ 8 (aufgerundet) – `title`, `agenda`, `chapter`, `closing` ausgenommen. Mindestens drei von fünf Inhaltsfolien mit verschiedenem Layout (10 Inhaltsfolien → mindestens 6 verschiedene). Alle 4–6 Folien eine Atempause, abwechselnd `statement`, `bigtext`, `quote` oder `fullbleed`; ab 12 Folien Kapitel.
4. Etwa eine Folie pro Minute: 10 Minuten → 10–12 Folien, 20 Minuten → 16–20 Folien.
5. Keine erfundenen Zahlen, Zitate, Namen oder Quellen. Fehlt etwas: Platzhalter `[…]` und in `notes` darauf hinweisen.
6. Kein HTML, keine Links, keine Dateinamen. Bilder: `image:` mit einer Bildidee in einem Satz – daraus wird ein Platzhalter, den der Nutzer ersetzt.
7. Kein Emoji.
