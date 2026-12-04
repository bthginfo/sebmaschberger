# 01 · Design-System

So sehen alle Präsentationen von {{brand.name}} aus – egal wer sie baut. Das Studio setzt Design und Animation automatisch um; dieser Abschnitt erklärt die Regeln dahinter und listet die Bausteine für freie Folien (`custom`). Farben, Schriften und Logo kommen aus dem Markenpaket der Datei. Visuelle Vorbilder: die Bibliothek (Übersicht am Ende von Abschnitt 00, Skripte im Vorlagen-Katalog 06).

## 0. Markenrahmen – fest

Innerhalb dieses Rahmens ist alles erlaubt: neue Folien, eigene Szenen, eigene Komponenten (`x-`), Animationen, Grafiken, Texte, Bilder. Der Rahmen selbst ist nicht verhandelbar – das Studio erzwingt ihn, damit jede Folie zur Marke passt:

| Fest | Was das Studio tut |
| --- | --- |
| **Bühne**: Jede Folie liegt auf der Bühne von {{brand.name}} – {{brand.stage.dark}} oder {{brand.stage.light}}. | Hintergrund, Textfarbe und Filter für die ganze Folie (Angaben direkt im `css:` oder in `& { … }`) werden ignoriert. |
| **Keine Vollflächen** in Schwarz, Grau, Weiß oder Fremdfarben über die Folie. Fotos (`fullbleed`, `image`) sind erlaubt. | „Layout prüfen“ im Studio meldet große Flächen außerhalb der Palette als Fehler (`brand`). |
| **Farben** nur über Tokens (`var(--kn-…)`) und deren Transparenzen (`rgba(var(--kn-accent-rgb), 0.3)`); Verläufe aus den Akzenttönen. | Tokens umdefinieren (`--kn-bg: …`) wird ignoriert; nur die Schriftgrößen `--kn-size-…` dürfen angepasst werden. |
| **Schrift**: {{brand.font}} (`var(--kn-font)`), Code in `var(--kn-mono)`. | Andere Schriften werden ignoriert. |
| **Kopfzeile** mit Logo, Titel und Kapitel bleibt. | `chrome: off` nur für einzelne Vollbild-Momente. |

Eigene Flächen für eigene Elemente: `var(--kn-surface)`, `var(--kn-glass)`, `var(--kn-accent-tint)`, Verläufe aus `--kn-accent`, `--kn-accent-strong` und `--kn-brand`; helle Produktflächen mit `var(--kn-paper)` in `kn-browser`/`kn-phone`.

## 1. Charakter

{{brand.character}}

## 1a. Dunkel und hell

- **Dunkel** ist der Standard. **Hell** für die ganze Präsentation: im Kopfblock `mode: light`. Einzelne Folien weichen ab mit `mode: dark` oder `mode: light` (z. B. helle Präsentation, Titel- und Kapitelfolien dunkel). Im Studio: Sonne/Mond-Schalter oben in der Folienleiste (ganze Präsentation), kleiner Knopf an jeder Folie in der Seitenleiste (nur diese), Knopf in der Werkzeugleiste (Auswahl für beides), beim Start einer neuen Präsentation wählbar, Tasten `D` (Präsentation) und `Shift+D` (Folie).
- **Hell** = helle Bühne, dunkle Schrift (`--kn-ink` `{{brand.ink.light}}`), Akzent `{{brand.accent.light}}`, kräftigere Signalfarben und Diagrammreihen vom dunklen zum hellen Ton (Werte in Teil 2).
- **Alle Vorlagen, Layouts, Diagramme und Elemente** funktionieren in beiden Modi – nichts extra bauen. Wer Farben über `var(--kn-…)` setzt, bekommt automatisch die passende Variante.
- **Feste Farben** in eigenem CSS, in `style="…"` und in SVG (`fill`, `stroke`, `stop-color`) rechnet das Studio für helle Folien um: Weiß wird zur dunklen Schriftfarbe, dunkle Flächen werden hell, der Akzent der dunklen Bühne wird zum Akzent der hellen. Trotzdem Tokens bevorzugen.
- **Weiße Logos und Grafiken** (PNG/SVG auf transparentem Grund): `class="kn-invert-light"` kehrt sie auf hellen Folien um. Oder zwei Varianten: `<img class="kn-dark-only" …>` und `<img class="kn-light-only" …>`.
- **Fotos** bleiben unverändert. Dunkle Vollbild-Fotos wirken auf heller Bühne als Bruch – solche Folien lieber `mode: dark` lassen.
- In eigenen Skripten (`js: |`) liest `kit.color('--kn-ink')` immer die Farbe des Modus dieser Folie; `kit.slide.classList.contains('kn-mode-light')` sagt, ob die Folie hell ist.

## 2. Farb-Tokens

{{brand.tokens}}

Zu jeder deckenden Farbe gibt es die RGB-Kanäle für Transparenzen, z. B. `rgba(var(--kn-accent-rgb), 0.3)`. `--kn-blue` heißt aus historischen Gründen so und ist die Aktionsfarbe der Marke (auch als `--kn-action`).

## 3. Typografie

{{brand.typography}}

| Rolle | Größe (Canvas 1920×1080) | Stil |
| --- | --- | --- |
| Titel-Headline (`title`, `fullbleed`) | 100–112 px | 700, Zeilenabstand 0,96, Laufweite −0,035em |
| Kapitel-Headline | 96 px | 700 |
| Folien-Headline | 76 px | 700, Zeilenabstand 1,02 |
| Statement | 76 px | 700 |
| Zitat | 62 px | 500 |
| Große Zahl | 136 px | 700, Verlauf `--kn-ink` → `--kn-accent-pale` |
| Karten-/Listen-Titel | 27–31 px | 700 |
| Lead | 27 px | 400, `--kn-soft` |
| Fließtext | 20–24 px | 400, `--kn-soft` |
| Eyebrow | 17 px | 700, Großbuchstaben, Laufweite 0,22em, `--kn-accent` |
| Fußnote | 15 px | `--kn-faint` |

Zu lange Texte werden automatisch stufenweise verkleinert – besser ist kürzen.

## 4. Raster

- Canvas **1920 × 1080**, skaliert auf jede Bildschirmgröße.
- Innenränder: oben 150, rechts 150, unten 110, links 140 → Inhaltsfläche **1630 × 820**.
- Kopfzeile (automatisch): Logo, Präsentationstitel, aktuelles Kapitel, Folienzähler, Fortschrittslinie.
- Abstände in 8er-Schritten: 12 / 18 / 26 / 40 / 56 px. Kartenabstand 26 px.
- Radien: 12 (klein), 18 (Fenster), 26 (Karten), Pill für Chips und Buttons.

## 5. Bausteine (Komponenten)

Alle Layouts bestehen aus diesen Bausteinen. In `custom`-Folien darfst du sie frei kombinieren.

| Klasse | Zweck | Beispiel |
| --- | --- | --- |
| `kn-eyebrow` | Überzeile | `<p class="kn-eyebrow">Teil 2 · Markt</p>` |
| `kn-title` + `kn-muted` | Zweifarbige Headline | `<h2 class="kn-title"><span>Aussage.</span><span class="kn-muted">Einordnung.</span></h2>` |
| `kn-hero-title` | Sehr große Headline | `<h1 class="kn-hero-title">…</h1>` |
| `kn-lead` | Erklärsatz | `<p class="kn-lead">…</p>` |
| `kn-statement` | Große Aussage | `<p class="kn-statement">…</p>` |
| `kn-h3`, `kn-body`, `kn-small`, `kn-mono` | Textstufen | |
| `kn-accent`, `kn-soft`, `kn-muted` | Textfarben | `<span class="kn-accent">…</span>` |
| `kn-chip` (+ `kn-chips`) | Schlagwort-Pill | `<span class="kn-chip"><i data-icon="shield"></i>Sicher</span>` |
| `kn-badge` (+ `is-green` `is-amber` `is-red` `is-muted` `is-solid`) | Status-Pill | `<span class="kn-badge is-green">Bestanden</span>` |
| `kn-cta` (+ `is-ghost`) | Leuchtender Button | `<span class="kn-cta">Los geht’s</span>` |
| `kn-card` (+ `is-accent` `is-outline` `is-solid`) | Glas-Karte | `<div class="kn-card"><h3>…</h3><p>…</p></div>` |
| `kn-card-num` | Nummer oben rechts in Karte | `<span class="kn-card-num">01</span>` |
| `kn-icon-tile` (+ `is-lg` `is-solid`) | Icon-Kachel | `<span class="kn-icon-tile"><i data-icon="bolt"></i></span>` |
| `kn-node` (+ `is-on`) | Runder Knoten mit Icon | `<span class="kn-node is-on"><i data-icon="hub"></i></span>` |
| `kn-panel`, `kn-glass` | Größere Fläche / Glas mit Unschärfe | |
| `kn-list` | Nummerierte Zeilen | `<ol class="kn-list"><li><span class="kn-list-num">01</span><div><strong>…</strong><p>…</p></div></li></ol>` |
| `kn-checklist` | Zeilen mit Icon | `<ul class="kn-checklist"><li><i data-icon="check"></i><span>…</span></li></ul>` |
| `kn-flow` | Stationen in einer Reihe (`style="--n:4"`) | `<ol class="kn-flow" style="--n:3"><li><span class="kn-flow-num">01</span><h3>…</h3><p>…</p></li>…</ol>` |
| `kn-thread` | Leuchtende, fließende Linie mit Text | `<div class="kn-thread"><i></i><span><i data-icon="doc"></i><b>…</b></span></div>` |
| `kn-timeline` | Zeitstrahl (`--n`) mit `kn-tl-item`, `kn-tl-date`, `kn-tl-dot`, `kn-tl-seg` | siehe Layout `timeline` |
| `kn-stats` / `kn-stat` | Große Zahl mit Label | `<div class="kn-stat"><b class="kn-stat-value kn-count">42 %</b><span class="kn-stat-label">schneller</span></div>` |
| `kn-bars` | Balken (`--v` = 0…1) | `<ul class="kn-bars"><li style="--v:.7"><span class="kn-bars-label">A</span><b class="kn-bars-value">70 %</b><div class="kn-bar"><i></i></div></li></ul>` |
| `kn-gauge` | Ring, der sich füllt (`--v`) | `<div class="kn-gauge" style="--v:.72" data-at="0"><b class="kn-count">72 %</b></div>` |
| `kn-quote` + `kn-avatar` | Zitat, Person | |
| `kn-callout` | Merksatz-Pill mit Icon | `<p class="kn-callout"><i data-icon="idea"></i>Merksatz.</p>` |
| `kn-code` | Editor-Fenster | `<figure class="kn-code"><figcaption><i></i><i></i><i></i><span>prompt.md</span></figcaption><pre><span class="is-key">…</span></pre></figure>` |
| `kn-browser` | Browser-Fenster für Screenshots | `<div class="kn-browser"><div class="kn-browser-bar"><i></i><i></i><i></i><span>app.example.com</span></div><div class="kn-media" data-img style="height:500px"></div></div>` |
| `kn-phone` | Smartphone-Rahmen | `<div class="kn-phone" style="width:380px;height:760px"><div class="kn-media" data-img></div></div>` |
| `kn-media` (+ `is-framed` `is-contain`) | Bildplatz | `<div class="kn-media is-framed" data-img style="height:600px"></div>` |
| `kn-orbit` (+ `data-orbit`) | Kern mit Stationen auf Ring (780×780) | `<div class="kn-orbit" data-orbit data-at="0" data-fx="none"><div class="kn-orbit-core"><i data-icon="hub"></i><b>Kern</b></div><div class="kn-orbit-node"><span class="kn-node"><i data-icon="doc"></i></span><b>A</b></div>…</div>` |
| `kn-rings` | Dekorative Lichtringe (720×720) | `<div class="kn-rings"><i style="--r:0"></i><i style="--r:60"></i><i style="--r:130"></i><i style="--r:200"></i><b></b><span class="kn-rings-orbit"><em></em></span></div>` |
| `kn-glow` | Weicher Lichtfleck (absolut positionieren) | `<div class="kn-glow" style="top:-200px;right:-200px"></div>` |
| `kn-grid-bg` | Feines Raster, zur Mitte ausgeblendet | `<div class="kn-grid-bg"></div>` |
| `kn-divider` | Trennlinie | `<hr class="kn-divider">` |

Bewegungs-Hilfen (dauerhafte, ruhige Loops): `kn-float` (schwebt), `kn-pulse` (pulsierender Ring), `kn-spin` (dreht langsam), `kn-breathe` (atmet), `kn-shimmer` (Lichtschimmer), `kn-dash` (laufende Strichlinie für SVG-Linien).

## 6. Bewegung

| Mittel | Wie | Wofür |
| --- | --- | --- |
| Folienwechsel | automatisch: Die alte Folie hebt sich in einer Viertelsekunde weg, die neue steigt direkt danach mit kurzer Unschärfe auf – ohne Überlagerung der Texte. Kapitel- und Titelfolien kommen mit sanftem Zoom, rückwärts läuft die Bewegung gespiegelt. Der Kapitelname in der Kopfzeile blendet über, die Fortschrittslinie gleitet. | – |
| Builds | `data-at="n"` erscheint beim n-ten Klick (0 = sofort) | Erzähltempo steuern |
| Effekte | `data-fx`: `up` (Standard: von unten, mit Unschärfe), `fade`, `left`, `right`, `pop` (federnd), `grow` (wächst von links), `zoom`, `draw` (SVG-Linie zeichnet sich), `none` | Charakter des Auftritts |
| Staffelung | `style="--d:120ms"` | Gruppen nacheinander |
| Zählen | `kn-count` | Zahlen zählen beim Erscheinen hoch |
| Signature | Orbit-Stationen leuchten reihum; Fortschrittslinie oben; fließende Linie (`kn-thread`); Kapitelziffer | Wiedererkennung |

Grundsätze:
1. Pro Klick **eine** neue Information.
2. Bewegung zeigt Reihenfolge, Ursache oder Zusammenhang – nie nur Dekoration.
3. Ruhige Kurven (`--ease`), Dauer 0,8–1,2 s, Staffelung 90–160 ms.
4. Dauer-Loops nur dezent und höchstens ein bis zwei pro Folie.
5. Im Bearbeiten-Modus, in der Übersicht und im PDF erscheint alles im Endzustand.

## 7. Bildsprache

- {{brand.imagery}}
- Keine Stock-Klischees (Handschlag vor Weiß, Glühbirnen, Puzzleteile), keine Clipart, keine Comics, kein Text im Bild.
- Screenshots von Anwendungen immer im Browser- oder Phone-Rahmen (`media` mit `frame`).
- Bilder aus generativer KI nur, wenn die Marke das erlaubt, und erkennbar als Illustration – nie als Beleg.

## 7a. Ton

{{brand.voice}}

## 8. Do & Don’t

| Do | Don’t |
| --- | --- |
| Eine Aussage pro Folie | Mehrere Themen auf einer Folie |
| Headline als Satz mit Punkt | Headline als Stichwort („Ergebnisse") |
| 3–5 Punkte, kurz | 7 Bullet-Points mit Nebensätzen |
| Details in die Notizen | Details auf die Folie |
| Akzentfarbe sparsam | Bunte Icons, Farbflächen, Verläufe in Fremdfarben |
| Folie auf der Bühne (dunkel oder hell), eigene Flächen aus Tokens | Schwarzer, grauer oder eigener weißer Folienhintergrund |
| Echte Zahlen mit Quelle | Erfundene Zahlen oder Zitate |
| Atempausen (Statement, Foto, Kapitel) | 20 dichte Folien am Stück |
