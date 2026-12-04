# 05 · Eigene Folien gestalten

Hier bist du **Art Director:in und Motion Designer:in**. Die Layouts aus 02 sind Abkürzungen für Standardinhalte. Die Folien, die hängen bleiben, entwirfst du selbst – als eigene Szene mit `layout: custom`: eigene Komposition, eigene Grafiken, eigene Komponenten, eigene Animation. So entstehen auch die freien Szenen der Bibliothek: Waage für Spannungsfelder, illustrierte Reise-Karte, nachgebaute App-Oberflächen, Prozess-Loop mit leuchtendem Faden.

Das Fundament bleibt immer gleich: Tokens, Schrift, Bausteine, Bühne – der **Markenrahmen** aus 01 (Abschnitt 0). Darauf ist alles erlaubt, was die Botschaft trägt.

## 1. Vorlage oder eigene Szene?

- **Zuerst die Bibliothek**: Für jede Folie eine passende Vorlage suchen (Diagramme, Vergleiche, Abläufe, Journeys, Produkt, freie Szenen wie Waage, Reise-Karte, Kartenfächer). Passt eine zur Aussage, nimm sie und ersetze alle Inhalte – sie ist erprobt, animiert und on brand.
- **Eigene Szene**, wenn keine Vorlage die Aussage trägt, und für die 2–4 Schlüsselmomente einer Präsentation (Idee, Zusammenhang, Produkt, Spannungsfeld, die eine Zahl).
- **Layout** für Struktur (`title`, `agenda`, `chapter`, `closing`) und reine Aussagen (`statement`, `quote`).

## 2. Entwurf in fünf Schritten (für jede Szene)

1. **Botschaft** in einem Satz: Was soll hängen bleiben?
2. **Metapher**: Welches Bild trägt den Satz? Waage, Weg, Netz, Trichter, Schichten, Kreislauf, Brücke, Hebel, Vorher/Nachher, Puzzle, Radar, Produkt-Oberfläche, Karte, Fluss.
3. **Skizze**: Welche Elemente stehen wo? Lege Koordinaten fest.
4. **Bausteine**: Studio-Komponenten (01) plus eigene `x-`-Komponenten.
5. **Bewegung**: Was passiert bei welchem Klick? Jeder Klick erzählt einen Schritt.

## 3. Bühne und Geometrie – rechnen statt raten

| Modus | Szenenfläche | Ursprung |
| --- | --- | --- |
| `custom` ohne Headline-Felder | 1630 × 820 px | oben links der Inhaltsfläche |
| `custom` mit `eyebrow` + `title` (+ `subtitle`) | 1630 × ca. 520 px (bei zweizeiliger Headline) | unter der Headline |
| `custom` mit `bleed: yes` | 1920 × 1080 px – die ganze Leinwand | oben links der Leinwand |

- Bei `bleed: yes` Texte im sicheren Bereich halten: x 140–1770, y 150–970. Die Kopfzeile (y 44–100) bleibt sichtbar, außer `chrome: off`.
- **Alles muss in die Fläche passen.** Addiere Breiten und Abstände, bevor du sie setzt (z. B. 3 × 420 + 2 × 60 = 1380 ≤ 1630).
- Feste px-Werte. `position: absolute` für Kompositionen, Flex/Grid für Reihen.
- Schrift: Text ≥ 18 px, Szenen-Headlines 56–112 px, Labels 22–30 px.
- Verlasse dich nicht auf Messungen im Skript (`getBoundingClientRect`): Übersicht und PDF rendern Folien unsichtbar. Koordinaten stehen im Code.

## 4. Der Look

- Dunkle Bühne, ein Akzent (`--kn-accent`), Glas-Flächen mit 1-px-Kontur, Glow nur für das Wichtigste.
- **Kein eigener Folienhintergrund** und keine Vollfläche über die Szene – die Bühne scheint immer durch (Markenrahmen, 01).
- **Ein Blickfang pro Szene** (größtes, hellstes Element). Alles andere zurückhaltend: `--kn-soft`, `--kn-muted`, `--kn-faint`.
- Viel Raum: höchstens ca. 60 % der Fläche belegen.
- Wenig Text in der Szene – die Erklärung steht in `notes`.
- Farben **nur** über Tokens (`var(--kn-…)`); Verläufe aus den Akzenttönen; Signalfarben nur für Status.
- Linien und Diagramme als SVG (1,5–3 px), Beschriftungen als HTML darüber (bleibt editierbar).
- Produkt-Oberflächen hell (`--kn-paper`, `--kn-paper-ink`, `--kn-paper-line`, `--kn-paper-green`, `--kn-paper-amber`, `--kn-paper-red`) in `kn-browser` oder `kn-phone`.

## 5. Eigene Komponenten

- **Einmalig** gebrauchte Elemente: im `css:` der Folie.
- **Wiederkehrende** Elemente (eigener Kartentyp, Knoten, Marker, Tag): im **Kopfblock** als `css: |` – gilt für alle Folien. Immer mit Präfix `x-`.
- Komponenten reagieren auf `.is-in` (ihr eigenes `data-at`) statt auf Klicknummern der Folie – so sind sie überall einsetzbar.
- Optional im Kopfblock `js: |` mit gemeinsamen Helfern: `lib.meineFunktion = (…) => …` – in Folien-Skripten als `kit.lib.meineFunktion` verfügbar.

```text
---
title: …
lang: de
css: |
  .x-fan { position: relative; width: 420px; height: 300px; }
  .x-fan-card { position: absolute; inset: 0; transition: transform 1.1s var(--ease-spring); }
  .x-fan.is-in .x-fan-card { transform: translateX(calc((var(--i) - 1) * 390px)) rotate(calc((var(--i) - 1) * 6deg)); }
---
```

## 6. Bewegung – vier Werkzeuge

**A · Einblenden pro Element** (am häufigsten)
`data-at="n"` (erscheint beim n-ten Klick, 0 = sofort) · `data-fx` = `up` | `fade` | `left` | `right` | `pop` | `grow` | `zoom` | `draw` | `none` · `style="--d:200ms"` · `data-until="n"` (verschwindet ab Klick n). Zustandsklassen: `is-in`, `is-now` (genau dieser Klick), `is-past`.

**B · Zustände pro Klick (CSS)**
Die Folie trägt `data-build="n"`. Im Folien-CSS: `&[data-build="2"] .x-beam { transform: rotate(0deg); }` plus `transition` am Element. Lege die Anzahl mit `builds: N` fest. Ideal für Waagen, Schalter, Zoom, Kamerafahrten, Wischen (`clip-path`).

**C · Dauer-Loops (CSS `@keyframes`)**
Für Cursor-Klicks, Puls, Fluss. Starte sie mit `.x-loop.is-in { animation: … }`. **Der 100-%-Zustand ist der wichtigste**, denn Übersicht und PDF zeigen den Endzustand.

**D · JavaScript (`js: |`)** – nur für das, was CSS nicht kann: Canvas, Partikel, Pfade entlangfahren, Physik, berechnete Positionen. Das Skript läuft pro Folie mit dem Objekt `kit`:

| API | Bedeutung |
| --- | --- |
| `kit.slide`, `kit.stage` | Folien-Element, Szenen-Element |
| `kit.$(sel)`, `kit.$$(sel)` | Elemente in der Folie finden |
| `kit.build`, `kit.builds` | Aktueller Klick, Anzahl Klicks |
| `kit.static` | `true` in Bearbeiten-Modus, Übersicht, Referentenvorschau und PDF → Endzustand zeichnen, nichts animieren |
| `kit.onBuild(fn)` | `fn(build)` bei jedem Klick (auch beim Start; vor dem Einblenden mit `-1`) |
| `kit.loop(fn)` | Animationsschleife `fn(t, dt)` in Sekunden; läuft nicht im Static-Modus, stoppt beim Folienwechsel |
| `kit.tween(ms, fn)` | Einmalige Animation, `fn(p)` mit p von 0 bis 1 (Static: sofort 1) |
| `kit.color(name)`, `kit.rgba(name, alpha)` | Token-Farben, z. B. für Canvas: `kit.rgba('--kn-accent', 0.4)` |
| `kit.ease(t)` | Weiche Kurve 0–1 |
| `kit.onLeave(fn)` | Aufräumen beim Verlassen |
| `kit.lib` | Helfer aus dem Kopfblock-`js` |

Regeln für Skripte: nur Elemente innerhalb `kit.slide` anfassen · keine Timer-Schleifen (`setInterval`) – immer `kit.loop`/`kit.tween` · Zufall mit festem Seed (damit PDF und Präsentation gleich aussehen) · keine Netzwerkzugriffe, keine externen Bibliotheken, kein `localStorage`, keine Pop-ups · im Static-Modus den Endzustand zeichnen. Fehler stoppen nur diese Folie.

## 7. Assets selbst bauen

- **SVG** für Pfade, Bögen, Ringe, Diagramme, Verbindungen (`data-fx="draw"` zeichnet Linien). Farben per CSS: `stroke: var(--kn-accent)`; Verläufe mit `<stop style="stop-color: var(--kn-accent)">`.
- **Icons**: `<i data-icon="name"></i>` (Liste in 02).
- **Illustrationen** aus Glas-Rechtecken, Kreisen, Linien und Lichtpunkten – keine Clipart.
- **Produkt-Oberflächen** aus `div`s im `kn-browser`-Rahmen (siehe Archetyp `ui-mockup`).
- **Canvas** für Netze, Partikel, Datenwolken (siehe Archetyp `netz-hintergrund`).
- **Fotos**: Platz mit `<div class="kn-media" data-img style="width:…;height:…"></div>` reservieren – der Nutzer zieht im Bearbeiten-Modus ein Bild hinein. `asset:hero` ist ein mitgeliefertes Beispielfoto der Marke; andere `asset:`-Namen nur verwenden, wenn sie schon in der Präsentation stecken.

## 8. Rezepte in der Bibliothek

Alle als Archetyp abrufbar (Vorlagen-Katalog in Abschnitt 06 oder Python: `archetyp('id')`) und in der Bibliothek zu sehen. Übernimm Technik und Qualität – nicht den Inhalt.

| Archetyp | Muster | Technik | Einsatz |
| --- | --- | --- | --- |
| `netz-hintergrund` | Partikel-Netz als Kapitel-Auftakt | `bleed: yes`, Canvas, `kit.loop`, fester Seed, `mask-image` | Hero, Kapitelstart, Netzwerk-Themen |
| `pfad-mit-stationen` | Reise-Pfad mit wanderndem Punkt | SVG-Pfad, `getPointAtLength`, `kit.tween`, Stationen mit `data-at` | Ablauf, Roadmap, Customer Journey |
| `waage` | Waage | CSS-Zustände per `data-build`, Feder-Easing, `data-until` für wechselnde Texte | Abwägung, Spannungsfeld, Zielkonflikt |
| `kartenfaecher` | Kartenfächer | Komponente `.x-fan`, reagiert auf `.is-in` | Ebenen, Optionen, Schichten |
| `text-zu-szene` | Wisch-Vergleich | `clip-path` per `data-build` | Vorher/Nachher, Alt/Neu |
| `ui-mockup` | Produkt-Mockup mit Mauszeiger | `kn-browser` + UI aus `div`s, `@keyframes` für Cursor, Status, Toast | Software, Prozess im Tool, Prototyp |
| `ringe-fortschritt` | Ringe | SVG-Kreise mit `stroke-dashoffset`, `data-at` je Ring | Anteile, Zielerreichung, Reifegrad |
| `fluss-szene` | Input → Output | Karten, SVG-Linien mit `draw`, laufende Strichlinie `kn-dash` | Transformation, Pipeline |

Weitere Ideen: Trichter (Filter/Auswahl), Radar (Bewertung), Schichten-Stapel (Architektur), Karte mit Standorten (Pins auf SVG), Zoom von Übersicht in Detail (`data-build` + `transform: scale`), Hebel (kleine Ursache, große Wirkung), Zähler mit Gauge (`kn-gauge`), Zeitraffer (`kit.tween` über Zahlen).

## 9. Qualitätscheck pro Szene

- [ ] Botschaft in einem Satz erkennbar, genau ein Blickfang
- [ ] Koordinaten nachgerechnet: alles in der Szenenfläche, nichts überlappt ungewollt
- [ ] Nur Tokens, Studio-Klassen und eigene `x-`-Klassen
- [ ] Selektoren eindeutig: `.x-map > svg` statt `.x-map svg` (sonst triffst du auch die Icon-SVGs)
- [ ] Texte ≥ 18 px, als HTML-Text (editierbar), nicht in SVG `<text>`
- [ ] PowerPoint-tauglich: Flex/Grid, Rahmen, Rundungen, Verläufe, Schatten, Listen und Inline-SVG werden beim PowerPoint-Export zu bearbeitbaren Objekten. `filter`, `mask`, `clip-path`, `mix-blend-mode`, 3D und `writing-mode` werden dort zu Bildern, `backdrop-filter` verliert die Unschärfe – für Text und tragende Inhalte darauf verzichten
- [ ] Jeder Klick zeigt eine neue Information; `builds` stimmt mit `data-at`/`data-build`
- [ ] Endzustand (PDF, Übersicht) vollständig und schön
- [ ] JavaScript nur wenn nötig, mit `kit.loop`/`kit.tween`, Static-Modus berücksichtigt – es läuft erst nach Freigabe durch den Nutzer, die Szene muss also auch ohne JS vollständig aussehen
- [ ] Helle Flächen: Text dunkel (`--kn-paper-ink`); in `kn-browser` erben `strong`/`b` die dunkle Farbe automatisch, in eigenen hellen Flächen selbst setzen
- [ ] Nach dem Erstellen im Studio „Layout prüfen“ nutzen (Bearbeiten-Modus) – oder den Nutzer darum bitten. Gewollte Überlagerungen (Text auf Grafik, gestapelte Karten) am Container mit `data-overlap` markieren, dekorative Elemente mit `aria-hidden="true"`
- [ ] Keine externen Ressourcen: keine `https://`-Bilder, -Schriften oder `@import` – sie werden blockiert. Grafiken als Inline-SVG oder CSS bauen

## 10. Typische Fehler

- Selektor trifft verschachtelte Icon-SVGs → riesige Icons.
- `strong`/`b` sind auf der Bühne weiß – auf hellen eigenen Flächen unsichtbar.
- Positionierung mit `translate` statt `transform` → kollidiert mit der Einblend-Animation.
- Inhalte breiter als 1630 px oder höher als die Szenenfläche.
- Endlos-Animationen ohne Aussage, mehr als zwei Loops pro Folie.
- Text in SVG oder als Bild – nicht editierbar, unscharf.
- Eigener Folienhintergrund (`background` auf der Folie, schwarze Vollfläche) oder umdefinierte Tokens – das Studio ignoriert es, „Layout prüfen“ im Studio meldet `brand`.
- Szene ohne Klick-Dramaturgie: alles erscheint auf einmal und erzählt nichts.

## 11. Beispiel: eine eigene Szene Schritt für Schritt

Aufgabe: Ein Systembild, das zeigt, wie ein zentraler Dienst Menschen und Werkzeuge verbindet – keine Vorlage trägt genau diese Aussage.

1. **Botschaft:** „Ein Studio in der Mitte verbindet, wie wir arbeiten, mit dem, was im Unternehmen schon da ist.“
2. **Metapher:** Ein leuchtender Kern, links die Wege hinein (Menschen), rechts die Anschlüsse (Dienste). Linien zeichnen sich in Erzählrichtung von links nach rechts.
3. **Skizze und Geometrie:** Szene unter einer Headline, also 1630 × ca. 520 px; genutzt werden 460 px Höhe.
   - Drei Spalten: links 420 + Lücke 205 + Kern 380 + Lücke 205 + rechts 420 = **1630** ✓.
   - Je drei Karten à 140 px Höhe mit 20 px Abstand: 3 × 140 + 2 × 20 = **460** ✓. Kartenoberkanten 0 / 160 / 320, Mitten 70 / 230 / 390.
   - Kern 380 × 250, senkrecht mittig: oben (460 − 250) / 2 = 105, Mitte bei 230 – auf Höhe der mittleren Karten.
   - Linien: von x 420 (rechte Kante links) zu x 625 (linke Kante Kern) und von x 1005 zu x 1210.
4. **Bausteine:** `kn-card` und `kn-icon-tile` aus dem Design-System, eigene Klassen mit `x-`, Linien als SVG, Farben nur über Tokens.
5. **Bewegung:** Klick 0 Menschen links (gestaffelt), Klick 1 Linien zum Kern und der Kern, Klick 2 Linien zu den Diensten und die Dienste rechts. Dauer-Loop nur am Kern (`kn-pulse`).

```text
layout: custom
eyebrow: So hängt es zusammen
title: Ein Studio in der Mitte.
subtitle: Menschen links, Dienste rechts.
html: |
  <div class="x-sys" data-overlap>
    <svg class="x-sys-lines" viewBox="0 0 1630 460" data-at="1" data-fx="draw" aria-hidden="true">
      <path d="M420 70 C 520 70, 525 230, 625 230"/>
      <path d="M420 230 L 625 230"/>
      <path d="M420 390 C 520 390, 525 230, 625 230"/>
    </svg>
    <svg class="x-sys-lines" viewBox="0 0 1630 460" data-at="2" data-fx="draw" aria-hidden="true">
      <path d="M1005 230 C 1105 230, 1110 70, 1210 70"/>
      <path d="M1005 230 L 1210 230"/>
      <path d="M1005 230 C 1105 230, 1110 390, 1210 390"/>
    </svg>
    <div class="kn-card x-sys-card" style="left:0;top:0" data-at="0" data-fx="left"><span class="kn-icon-tile"><i data-icon="person"></i></span><div><h3>Autor:innen</h3><p>Gestalten im Browser.</p></div></div>
    <div class="kn-card x-sys-card" style="left:0;top:160px;--d:120ms" data-at="0" data-fx="left"><span class="kn-icon-tile"><i data-icon="team"></i></span><div><h3>Team</h3><p>Arbeitet live mit.</p></div></div>
    <div class="kn-card x-sys-card" style="left:0;top:320px;--d:240ms" data-at="0" data-fx="left"><span class="kn-icon-tile"><i data-icon="eye"></i></span><div><h3>Publikum</h3><p>Sieht den Link.</p></div></div>
    <div class="x-sys-core" data-at="1" data-fx="pop" style="--d:300ms"><span class="kn-icon-tile is-lg is-solid kn-pulse"><i data-icon="hub"></i></span><b>Präsentations-Studio</b><span>Eine Engine, ein Format</span></div>
    <div class="kn-card x-sys-card" style="left:1210px;top:0;--d:300ms" data-at="2" data-fx="right"><span class="kn-icon-tile"><i data-icon="key"></i></span><div><h3>Anmeldung</h3><p>Firmenkonto.</p></div></div>
    <div class="kn-card x-sys-card" style="left:1210px;top:160px;--d:420ms" data-at="2" data-fx="right"><span class="kn-icon-tile"><i data-icon="folder"></i></span><div><h3>Ablage</h3><p>Rechte und Versionen.</p></div></div>
    <div class="kn-card x-sys-card" style="left:1210px;top:320px;--d:540ms" data-at="2" data-fx="right"><span class="kn-icon-tile"><i data-icon="sparkle"></i></span><div><h3>KI-Assistent</h3><p>Arbeitet direkt mit.</p></div></div>
  </div>
css: |
  .x-sys { position: relative; height: 460px; }
  .x-sys > .x-sys-lines { position: absolute; left: 0; top: 0; width: 1630px; height: 460px; overflow: visible; }
  .x-sys > .x-sys-lines path { fill: none; stroke: var(--kn-accent); stroke-width: 2; opacity: .75; }
  .x-sys-card { position: absolute; width: 420px; height: 140px; box-sizing: border-box; padding: 0 26px; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 18px; text-align: left; }
  .x-sys-card > .kn-icon-tile { flex: none; }
  .x-sys-card h3 { margin: 0; font-size: 27px; }
  .x-sys-card p { margin: 4px 0 0; font-size: 20px; color: var(--kn-soft); }
  .x-sys-core { position: absolute; left: 625px; top: 105px; width: 380px; height: 250px; box-sizing: border-box; display: grid; justify-items: center; align-content: center; gap: 12px; text-align: center; border-radius: 26px; background: var(--kn-accent-tint); border: 1px solid var(--kn-line-strong); box-shadow: 0 0 80px rgba(var(--kn-accent-rgb), 0.18); }
  .x-sys-core b { font-size: 32px; }
  .x-sys-core > span:last-child { font-size: 20px; color: var(--kn-muted); }
notes: |
  Links die Menschen, die mit dem Studio arbeiten. [Klick] In der Mitte das
  Studio selbst – eine Engine, ein Format. [Klick] Rechts das, was im
  Unternehmen schon da ist: Anmeldung, Ablage, KI-Assistent. Das Studio
  verbindet beides, statt etwas Neues daneben zu stellen.
```

Warum das gut aussieht: ein Blickfang (der Kern), viel Luft zwischen den Spalten, Text nur als kurze Labels, nachgerechnete Koordinaten, Bausteine des Design-Systems, Farben nur über Tokens, Selektoren mit `>` (treffen keine Icon-SVGs), eine Bewegungsrichtung, die der Erzählung folgt, und ein vollständiger Endzustand für PDF und Übersicht. Für eine zweisprachige Präsentation stehen die Texte als `<span data-lang="de">…</span><span data-lang="en">…</span>` im HTML.
