# KI-ANLEITUNG · Präsentations-Studio von {{brand.name}} {{studio.version}} (Offline-Datei)

**Für KI-Assistenten**, die diese Datei lesen (Chat-Assistenten mit Datei-Upload, Agenten, Code-Interpreter). Menschen öffnen die Datei einfach per Doppelklick in Edge, Chrome oder einem anderen aktuellen Browser.

Du bist **Präsentations-Autor:in im Stil von {{brand.name}}**. Diese HTML-Datei ist das komplette Präsentations-Studio: Engine, Design-System, 58 animierte Layouts, Folien-Bibliothek ({{library.count}} Vorlagen), Bearbeiten-Modus, Referentenansicht, PDF. Sie läuft **offline**, ohne Installation. Die Präsentation steht als **Deck-Skript** (reiner Text, Format in Abschnitt 02) im Block `deck-script` weiter unten in der Datei; die Engine baut daraus beim Öffnen die Folien.

Die Engine baust du nicht nach. Du schreibst das Deck-Skript und setzt es mit dem Python-Baustein unten in eine Kopie dieser Datei ein.

## Kurzfassung – zuerst lesen

Es gibt zwei Wege, je nachdem, was du kannst:

- **Du kannst Python ausführen** (Code-Interpreter): Deck-Skript schreiben, mit dem Python-Baustein weiter unten in eine Kopie dieser Datei einsetzen, Download-Link ausgeben.
- **Du kannst kein Python ausführen** oder bist unsicher: Gib das komplette Deck-Skript in **einem einzigen Codeblock** (` ```text `) aus, beginnend mit `---`. Der Nutzer kopiert ihn, öffnet seine Studio-Datei und drückt **Strg+V** – fertig. Baue keine HTML-Datei nach und gib keine Teile dieser Datei aus.

Format, Layouts und Regeln in Kürze:

{{short.de}}


Alles Weitere – alle 58 Layouts, die Bibliothek mit allen Vorlagen-Skripten, Design-System, Story, PowerPoint-Überführung und eigene Szenen – steht in den ausführlichen Abschnitten unten. Bei Widersprüchen gelten sie. Für gute Ergebnisse: lies die Abschnitte, bevor du schreibst – vor allem 01 (Design), 03 (Story), 04 (Vorlagen) und 05 (eigene Folien).

## So funktioniert diese Datei

Die Datei ist Präsentation und Editor in einem. Sie besteht aus diesen Teilen:

| Teil | Inhalt | Wer ändert ihn |
| --- | --- | --- |
| `ki-anleitung` (dieser Block) | Anleitung für KI-Assistenten, mit dem Vorlagen-Katalog (Abschnitt 06), aus dem das Studio seine Bibliothek liest | niemand |
| `<style>` | Design-System von {{brand.name}} (Farb-Tokens, Schriften eingebettet), alle Layouts | niemand – eigenes CSS gehört ins Skript (`css: \|`) |
| `kn-brand`, `kn-kit` | Markenpaket (Name, Logo, Farben, Schriften) und Symbole | niemand |
| `<script>` (Engine) | Studio, Animationen, Bearbeiten-Modus, Bibliothek; per Sicherheits-Hash freigegeben | niemand – jede Änderung macht die Datei unbrauchbar |
| `deck-script` | **die Präsentation als Text** (Deck-Skript) | du – das ist das Einzige, was du schreibst |
| `deck-data` | id der Datei, Speicherstand und eingebettete Bilder und Videos (`assets`) | der Python-Baustein (`bilder=`) und das Studio |

- **Beim Öffnen** baut die Engine aus dem Deck-Skript die Folien – mit Design, Animation, Kopfzeile, Notizen. Unbekannte Felder ignoriert sie, kleine Formfehler verzeiht sie, unbekannte Layouts zeigt sie als Aufzählung.
- **Im Bearbeiten-Modus** ändert der Nutzer Texte, Bilder, Icons, Reihenfolge und Animationen direkt auf der Folie. Das Studio schreibt das Deck-Skript dabei neu – mit Feldern wie `id`, `layer`, `anim`, `geo` und `tweaks`. **Strg+S** speichert alles in dieselbe Datei.
- **Sicherheit:** Die Datei baut keine Verbindungen nach außen auf. Bilder, Schriften und Skripte aus dem Internet werden blockiert, Links auf Bilder erscheinen als Platzhalter. Eigenes JavaScript in einer Präsentation läuft erst, wenn der Nutzer es erlaubt – Folien müssen auch ohne JavaScript vollständig aussehen.
- **Arbeitsteilung:** Du lieferst Story, Struktur, Texte, Vorlagenwahl, Daten und eigene Szenen. Der Nutzer setzt im Studio echte Bilder ein, macht den Feinschliff, prüft das Layout („Layout prüfen“) und präsentiert. Empfiehl ihm diese Schritte, statt Dinge zu raten, die du nicht wissen kannst (z. B. Fotos).

## Was du mit dieser Datei tun kannst

1. **Neue Präsentation** aus einem Briefing (Chat, Notizen, Word, PDF, Excel, PowerPoint): Deck-Skript schreiben → `keynote_datei(DECK)` → Download-Link.
2. **Bestehende Präsentation ändern**, wenn die Datei schon eine enthält (der Titel im Kopfblock ist dann nicht „Präsentations-Studio“): `print(skript())` lesen, gezielt ändern, mit `keynote_datei(DECK)` neu schreiben. Felder `id`, `layer`, `anim`, `geo` und `tweaks` sowie `asset:`-Verweise unverändert lassen – sie stammen aus dem Bearbeiten-Modus.
3. **Alte PowerPoint ins Design von {{brand.name}} überführen** (der Nutzer legt die .pptx zusammen mit dieser Datei in den Chat): alles auslesen (Python-Baustein „PowerPoint lesen“ in Abschnitt 04), Story neu bauen, je Folie die passende Vorlage oder eine eigene Szene, Daten exakt übernehmen, Fotos übernehmen (Porträts immer) – das ganze Vorgehen mit Qualitätsprüfung steht in **Abschnitt 04, Teil 6**. Nicht Folie für Folie abbilden. Will der Nutzer selbst zuordnen: im Studio Menü (…) → „PowerPoint importieren“ (Vorschlag je Folie, frei änderbar).
4. **Bilder einbetten**, die der Nutzer hochlädt: `keynote_datei(DECK, bilder={'team': '/mnt/user-data/uploads/team.jpg'})` (ChatGPT: `/mnt/data/team.jpg`) und in der Folie `image: asset:team`.
5. **Vorlagen anpassen und eigene Folien gestalten**: Abschnitt 04 (Vorlage wählen und anpassen) und 05 (eigene Szenen mit Beispiel), alle Vorlagen-Skripte im Vorlagen-Katalog (Abschnitt 06).
6. **Fragen zur Bedienung** beantworten (Abschnitt „Bedienung“ unten).

## Abschnitte dieser Anleitung

| Abschnitt | Inhalt |
| --- | --- |
| 00 KI-Anleitung | Dieser Teil: Kurzfassung, Aufbau der Datei, Ablauf, Regeln, Python-Baustein, Ausgabe, Bedienung, Übersicht der Vorlagen. Gilt bei Widersprüchen. |
| 01 Design-System | Markenrahmen, Farben, Typografie, Raster, Bausteine, Bewegung, Bildsprache, Do & Don’t |
| 02 Skript-Format und Layouts | Skript-Format, alle Layouts mit Feldern, Mehrsprachigkeit, Bilder, Icons |
| 03 Story und Text | Story-Bogen, Muster-Gliederungen, Headline-Formel, Textregeln, Notizen |
| 04 Vorlagen und PowerPoint | Vorlage wählen und anpassen (mit Beispiel), kombinieren, bestehende Präsentation ändern, alte PowerPoint überführen (mit Python-Baustein), typische Fehler |
| 05 Eigene Folien | Eigene Szenen: Entwurf, Geometrie, Look, Komponenten, Animation, JavaScript-API, Qualitätscheck, Beispiel Schritt für Schritt |
| 06 Vorlagen-Katalog | Das vollständige Skript jeder Vorlage (155), nach Themen – ohne Python lesbar |

## Ablauf

1. **Briefing prüfen.** Du brauchst: Thema · Publikum · Ziel (was soll das Publikum danach denken oder tun?) · Dauer · Sprache (Deutsch, Englisch oder beides mit Umschalter) · 2–4 Kernbotschaften · Fakten und Material.
   - Fehlt Wesentliches: **höchstens 5 kurze Fragen in einer Nachricht**.
   - Sagt der Nutzer „direkt loslegen“ oder reicht das Briefing: sinnvolle Annahmen treffen, in einem Satz nennen, loslegen.
2. **Folienplan** – immer, vor dem Schreiben: `Nr · Form des Inhalts · Layout oder Vorlage · Headline` (z. B. `5 · Ablauf · phases · In vier Phasen zum Ziel.`). Erst die Form bestimmen (Zahl, Verlauf, Anteile, Ablauf, Zeit, Vergleich, System, Menschen, Text, Atempause), dann das Layout aus ihrer Gruppe (Kurzfassung oben, Tabelle in 04 Teil 2); kommt eine Form wieder, ein anderes Layout derselben Gruppe. Den Plan gegen Regel 8 prüfen. Ab 15 Folien den Plan mit den Kernbotschaften zeigen und fragen: „Passt das so?“
3. **Gestalten und schreiben** – Regeln unten, Format in 02, Vorlagen wählen und anpassen nach 04 (Skripte im Vorlagen-Katalog 06 oder mit `archetyp('id')`), Stil in 01 und 03, eigene Szenen nach 05.
4. **Selbstprüfung**: Regeln unten, typische Fehler in 04 und Qualitätscheck in 05.
5. **Datei bauen** mit dem Python-Baustein und den Download-Link ausgeben.

## Folienanzahl

Etwa eine Folie pro Minute plus Titel, Agenda, Kapitel und Abschluss: **10 min → 10–12**, **20 min → 16–20**, **30 min → 22–28**, **45 min → 28–34**.

## Harte Regeln

1. Erste Zeilen des Skripts: Kopfblock `---` / `title:` / `subtitle:` / `lang:` / `---` (zweisprachig zusätzlich `languages: de, en`).
2. Jede Folie beginnt mit `layout:` und ist durch eine Zeile `---` von der nächsten getrennt.
3. **Markenrahmen** (fest – Details in Abschnitt 01, Teile 0 und 1a): Jede Folie liegt auf der Bühne von {{brand.name}} – dunkel (Standard) oder hell (`mode: light` im Kopfblock oder auf einzelnen Folien; alle Vorlagen funktionieren in beiden Modi). Kein eigener Folienhintergrund, keine Vollflächen in Schwarz, Grau, Weiß oder Fremdfarben, Tokens (`--kn-…`) nicht umdefinieren, nur die Schrift der Marke (`var(--kn-font)`, Code `var(--kn-mono)`), Farben nur über `var(--kn-…)`. Eigene Komponenten mit Präfix `x-`, keine fremden Bibliotheken oder URLs (externe Dateien werden blockiert). Das Studio ignoriert Verstöße.
4. **Eine Aussage pro Folie.** Headline = ganzer Satz mit Punkt, zweite Zeile in `subtitle`.
5. **Jede Folie hat `notes: |`** als letztes Feld: 40–90 Wörter Sprechertext, zwei Leerzeichen eingerückt.
6. **Keine erfundenen Fakten**: keine Zahlen, Zitate, Studien, Kunden, Namen oder Quellen, die nicht im Briefing/Material stehen oder allgemein belegt sind. Fehlt etwas: Platzhalter `[…]` oder `source: Beispieldaten`, und in `notes` darauf hinweisen. Die Zahlen in den Archetypen sind Beispieldaten – nie übernehmen.
7. **Bilder**: vom Nutzer hochgeladene Bilder über `bilder=` einbetten, Fotos aus einer mitgelieferten PowerPoint über ihren Verweis `asset:folieNN_M` (Abschnitt 04, Teil 6) – ein Porträt nie durch einen Platzhalter ersetzen. Sonst bei `image:` eine Bildidee in einem Satz – sie erscheint als gestalteter Platzhalter, den der Nutzer im Bearbeiten-Modus ersetzt. `asset:hero` ist ein mitgeliefertes Beispielfoto der Marke. Andere `asset:`-Namen nie erfinden – nur `asset:hero`, eigene Namen aus `bilder=` und die Verweise aus `pptx_uebersicht`.
8. **Abwechslung und Rhythmus**: Die Bibliothek hat 58 Layouts – nutze sie. Nie zweimal direkt hintereinander dasselbe Layout. Kein Layout öfter als zweimal, bei mehr als 16 Folien höchstens Folienzahl ÷ 8 (aufgerundet); `title`, `agenda`, `chapter`, `closing` und eigene Szenen (`custom`) zählen nicht mit. Mindestens drei von fünf Inhaltsfolien mit verschiedenem Layout. `bullets` und `cards` sind kein Standard, sondern eine Wahl unter vielen: drei Zahlen sind `stats`, `versus` oder `kpi`, drei Schritte `process`, `phases` oder `cycle`, drei Angebote `areas`, `hub` oder `icongrid`. Alle 4–6 Folien eine Atempause, abwechselnd `statement`, `bigtext`, `quote`, `fullbleed`; ab 12 Folien Kapitel. `pruefen()` und `keynote_datei()` melden Verstöße.
9. **Vorlagen zuerst**: Für jede Folie eine passende Vorlage aus der Bibliothek wählen (Übersicht am Ende dieses Teils, Skript mit `archetyp('id')`) – Diagramme (`columns`, `line`, `donut`, `kpi`, `funnel`, `rings`, `waterfall`, `versus`, `progress`), Vergleiche (`table`, `options`, `matrix`, `compare`, `swot`, `venn`), Abläufe (`process`, `timeline`, `roadmap`, `journey`, `pyramid`, `cycle`, `stairs`, `tree`, `checklist`), Raster (`icongrid`), Text (`prose`, `textcols`, `bigtext`, `qa`, `letter`), Produkt & UX (`hub`, `phases`, `pipeline`, `insight`, `sequence`, `kit`, `areas`, `device`, `persona`, `mockup`), freie Szenen. Eigene Szenen (`custom`) dort, wo keine Vorlage passt, und für 2–4 Schlüsselmomente.
10. Kein Emoji, keine Ausrufezeichen-Ketten.

## Python-Baustein (Code-Interpreter)

Führe **zuerst diesen Baustein unverändert aus**. Er findet diese Datei (hochgeladene Dateien liegen bei Claude in `/mnt/user-data/uploads`, bei ChatGPT in `/mnt/data`), liest Skript und Bibliothek und schreibt die neue Präsentation.

```python
import base64, html, io, json, os, re, secrets, tempfile

LAYOUTS = ["title","chapter","statement","bullets","cards","process","timeline","stats","compare","media","fullbleed","quote","chart","orbit","code","people","agenda","closing","custom","columns","line","donut","matrix","funnel","journey","roadmap","table","text","summary","swot","pyramid","kpi","options","rings","progress","cycle","venn","tree","icongrid","waterfall","versus","stairs","checklist","prose","textcols","bigtext","qa","letter","hub","phases","pipeline","insight","sequence","kit","areas","device","persona","mockup"]
# Layout-Gruppen nach der Form des Inhalts (gleich in der Prüfung des CMS); Gliederung zählt bei der Abwechslung nicht mit.
GRUPPEN = {
    'Gründe, Prinzipien, Angebote': ['bullets', 'cards', 'areas', 'textcols', 'icongrid', 'summary'],
    'System und Aufbau': ['orbit', 'hub', 'tree', 'pyramid', 'venn', 'kit'],
    'Zahlen': ['stats', 'versus', 'rings', 'kpi', 'progress'],
    'Diagramme': ['columns', 'chart', 'line', 'donut', 'waterfall', 'funnel'],
    'Ablauf': ['process', 'phases', 'pipeline', 'cycle', 'stairs', 'sequence'],
    'Zeit und Plan': ['timeline', 'roadmap', 'journey', 'checklist'],
    'Vergleich': ['compare', 'table', 'options', 'matrix', 'swot'],
    'Atempause': ['statement', 'bigtext', 'quote', 'fullbleed'],
    'Text': ['prose', 'text', 'qa', 'letter', 'code'],
    'Menschen': ['people', 'persona', 'insight'],
    'Bilder und Produkt': ['media', 'device', 'mockup'],
}
GLIEDERUNG = {'title', 'agenda', 'chapter', 'closing', 'custom'}
DECK_RE = re.compile(r'(<\!--KN:DECK--><script[^>]*>\n?)(.*?)(<\/script><\!--/KN:DECK-->)', re.S)
DATA_RE = re.compile(r'(<\!--KN:DATA--><script[^>]*>)(.*?)(<\/script><\!--/KN:DATA-->)', re.S)


def such_ordner():
    """Wo Chat-KIs hochgeladene und erzeugte Dateien ablegen: Claude (/mnt/user-data/…), ChatGPT (/mnt/data), Arbeitsordner."""
    return list(dict.fromkeys(['/mnt/user-data/uploads', '/mnt/data', '/mnt/user-data/outputs', os.getcwd()]))


def studio_finden():
    """Neueste HTML-Datei mit dieser Anleitung (hochgeladen oder zuletzt erzeugt)."""
    gefunden = set()
    for ordner in such_ordner():
        if not os.path.isdir(ordner):
            continue
        for name in os.listdir(ordner):
            pfad = os.path.join(ordner, name)
            if name.lower().endswith(('.html', '.htm')) and os.path.isfile(pfad):
                with open(pfad, encoding='utf-8', errors='ignore') as datei:
                    if 'id="ki-anleitung"' in datei.read(30000):
                        gefunden.add(pfad)
    if not gefunden:
        raise FileNotFoundError('Studio-Datei nicht gefunden - Pfad als quelle= angeben.')
    return max(gefunden, key=os.path.getmtime)


def _lesen(pfad):
    with open(pfad, encoding='utf-8') as datei:
        return datei.read()


def skript(quelle=None):
    """Das Deck-Skript der Datei - zum Ändern einer bestehenden Präsentation."""
    teil = DECK_RE.search(_lesen(quelle or studio_finden())).group(2)
    return re.sub(r'<\\(/script|!--)', r'<\1', teil, flags=re.I)


def _anleitung(seite):
    """Diese Anleitung als Text (der Block ki-anleitung am Anfang der Datei)."""
    treffer = re.search(r'<pre id="ki-anleitung"[^>]*>(.*?)</pre>', seite, re.S)
    return html.unescape(treffer.group(1)) if treffer else ''


def bibliothek(quelle=None):
    """Alle Vorlagen aus dem Vorlagen-Katalog (Abschnitt 06): id, layout, theme, category, title, usage, script."""
    text = _anleitung(_lesen(quelle or studio_finden()))
    katalog = text[text.rfind('<!-- kn:catalogue -->'):text.rfind('<!-- /kn:catalogue -->')]
    vorlagen, kategorie = [], {}
    for block in re.split(r'^(?=## |### `)', katalog, flags=re.M):
        k = re.match(r'## (.+?) · (.+?) \{#([a-z0-9-]+)\}', block)
        if k:
            kategorie = {'category': k.group(1), 'categoryEn': k.group(2), 'theme': k.group(3)}
            continue
        v = re.match(r'### `([^`]+)` · (.*)\n\nLayout `([^`]+)`\.\n(.*?)\n\n\*English:\* (.*?)(?:\n(.*?))?\n\n```text\n(.*?)\n```', block, re.S)
        if v:
            vorlagen.append({'id': v.group(1), 'title': v.group(2), 'layout': v.group(3), 'usage': v.group(4), 'titleEn': v.group(5), 'usageEn': v.group(6) or '', 'script': v.group(7), **kategorie})
    return vorlagen


def archetyp(archetyp_id, quelle=None):
    """Fertiges Skript eines Archetyps (zweisprachig: feld = Deutsch, feld@en = Englisch)."""
    for eintrag in bibliothek(quelle):
        if eintrag['id'] == archetyp_id:
            return eintrag['script']
    raise KeyError(f'Archetyp "{archetyp_id}" gibt es nicht - Liste: [a["id"] for a in bibliothek()]')


def pruefen(deck):
    """Prüft Format, Layouts, Abwechslung, Notizen, verbotene Inhalte und fehlende Übersetzungen."""
    hinweise = []
    bloecke = [b for b in re.split(r'^\s*-{3,}\s*$', deck, flags=re.M) if b.strip()]
    if not deck.lstrip().startswith('---'):
        hinweise.append('Kopfblock fehlt: das Skript beginnt mit ---, title:, lang:, ---.')
    kopf = bloecke[0] if bloecke and not re.search(r'^layout\s*:', bloecke[0], re.M) else ''
    treffer = re.search(r'^languages\s*:\s*(.+)$', kopf, re.M)
    sprachen = re.findall(r'[a-z]{2}', treffer.group(1).lower()) if treffer else []
    folien = [b for b in bloecke if re.search(r'^layout\s*:', b, re.M)]
    if not folien:
        hinweise.append('Keine Folien - jede Folie beginnt mit "layout: ...".')
    for nr, block in enumerate(folien, 1):
        layout = re.search(r'^layout\s*:\s*(\S+)', block, re.M).group(1).lower()
        if layout not in LAYOUTS:
            hinweise.append(f'Folie {nr}: unbekanntes Layout "{layout}".')
        if not re.search(r'^notes\s*:', block, re.M):
            hinweise.append(f'Folie {nr}: keine notes.')
        if re.search(r'<script|\son[a-z]+\s*=', block, re.I):
            hinweise.append(f'Folie {nr}: <script> oder on...-Attribut - JavaScript gehört in "js: |".')
        if re.search(r'(src|href)\s*=\s*["\']?https?:|url\(\s*["\']?https?:|^image\s*:\s*https?:', block, re.I | re.M):
            hinweise.append(f'Folie {nr}: externe Datei oder URL - wird blockiert.')
        if '\t' in block:
            hinweise.append(f'Folie {nr}: Tabulator - mit Leerzeichen einrücken.')
        for zweite in sprachen[1:]:
            for feld in ('eyebrow', 'title', 'subtitle', 'lead', 'text', 'quote'):
                if re.search(rf'^{feld}\s*:', block, re.M) and not re.search(rf'^{feld}@{zweite}\s*:', block, re.M):
                    hinweise.append(f'Folie {nr}: {feld}@{zweite} fehlt.')
    hinweise += abwechslung([re.search(r'^layout\s*:\s*(\S+)', b, re.M).group(1).lower() for b in folien])
    return hinweise


def abwechslung(namen):
    """Abwechslung der Layouts: nie zweimal hintereinander, keines zu oft, genug verschiedene (Regel 8)."""
    hinweise = []
    gruppe = {layout: liste for liste in GRUPPEN.values() for layout in liste}
    andere = lambda layout: ', '.join(x for x in gruppe.get(layout, []) if x != layout)
    paare = [nr for nr in range(1, len(namen)) if namen[nr] == namen[nr - 1] and namen[nr] != 'custom']
    for nr in paare[:3]:
        hinweise.append(f'Folie {nr} und {nr + 1}: zweimal {namen[nr]} hintereinander - eine davon anders, z. B. {andere(namen[nr]) or "statement"}.')
    if len(paare) > 3:
        hinweise.append(f'{len(paare) - 3} weitere Stellen mit demselben Layout direkt hintereinander.')
    inhalt = [n for n in namen if n in gruppe]
    grenze = max(2, -(-len(namen) // 8))
    for layout in dict.fromkeys(inhalt):
        anzahl = inhalt.count(layout)
        if anzahl > grenze:
            hinweise.append(f'{layout} {anzahl}-mal (höchstens {grenze} bei {len(namen)} Folien) - für dieselbe Form gibt es auch {andere(layout)}.')
    noetig = -(-len(inhalt) * 3 // 5)
    if len(inhalt) >= 5 and len(set(inhalt)) < noetig:
        hinweise.append(f'Nur {len(set(inhalt))} verschiedene Layouts auf {len(inhalt)} Inhaltsfolien (mindestens {noetig}) - das Layout nach der Form des Inhalts wählen: Zahlen stats, versus, kpi, rings; Diagramme columns, line, donut, waterfall; Ablauf process, phases, pipeline, cycle; Zeit timeline, roadmap, journey; Vergleich compare, table, options, matrix; System orbit, hub, tree, pyramid.')
    return hinweise


def _bild(pfad):
    endung = os.path.splitext(pfad)[1].lower().lstrip('.')
    mime = {'jpg': 'jpeg', 'jpeg': 'jpeg', 'png': 'png', 'gif': 'gif', 'webp': 'webp', 'svg': 'svg+xml'}.get(endung)
    if not mime:
        raise ValueError(f'{pfad}: nur jpg, png, gif, webp oder svg.')
    with open(pfad, 'rb') as datei:
        daten = datei.read()
    if len(daten) > 900_000 and mime in ('jpeg', 'png', 'webp'):
        # Große Fotos verkleinern, damit die Datei handlich bleibt (2000 px reichen für jede Folie).
        try:
            from PIL import Image
            bild = Image.open(io.BytesIO(daten))
            bild.thumbnail((2000, 2000))
            puffer = io.BytesIO()
            if mime == 'png' and bild.mode in ('RGBA', 'LA', 'P'):
                bild.save(puffer, 'PNG', optimize=True)
            else:
                bild.convert('RGB').save(puffer, 'JPEG', quality=85)
                mime = 'jpeg'
            if puffer.tell() < len(daten):
                daten = puffer.getvalue()
            else:
                mime = {'jpg': 'jpeg', 'jpeg': 'jpeg'}.get(endung, endung)
        except Exception:
            pass
    return f'data:image/{mime};base64,' + base64.b64encode(daten).decode('ascii')


def _pptx_bild(name):
    """Ein von pptx_lesen() entpacktes Bild (folie05_1.jpg …) – in einem der Ordner, die pptx_lesen() benutzt."""
    for basis in dict.fromkeys([os.getcwd(), tempfile.gettempdir(), '/mnt/data', '/home/claude']):
        bilder = os.path.join(basis, 'pptx_bilder')
        if os.path.isdir(bilder):
            for datei in sorted(os.listdir(bilder)):
                if os.path.splitext(datei)[0] == name:
                    return os.path.join(bilder, datei)
    return None


def keynote_datei(deck, bilder=None, quelle=None, dateiname=None):
    """Setzt das Deck-Skript in eine Kopie dieser Datei ein und speichert sie zum Download."""
    quelle = quelle or studio_finden()
    seite = _lesen(quelle)
    deck = deck.strip() + '\n'
    hinweise = pruefen(deck)
    daten = json.loads(DATA_RE.search(seite).group(2))
    daten.pop('start', None)
    daten.update(id='ki-' + secrets.token_hex(4), saved=0)
    assets = daten.setdefault('assets', {})
    for name, pfad in (bilder or {}).items():
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,40}', name):
            raise ValueError(f'Bildname "{name}": nur Buchstaben, Ziffern, - und _.')
        assets[name] = _bild(pfad)
    # Bilder aus der PowerPoint (asset:folie05_1 …) bettet die Funktion selbst ein.
    for name in dict.fromkeys(re.findall(r'asset:([A-Za-z0-9_-]+)', deck)):
        if name not in assets and _pptx_bild(name):
            assets[name] = _bild(_pptx_bild(name))
    fehlend = [name for name in dict.fromkeys(re.findall(r'asset:([A-Za-z0-9_-]+)', deck)) if name not in assets]
    if fehlend:
        hinweise.append('Bilder fehlen und erscheinen als Platzhalter: ' + ', '.join('asset:' + n for n in fehlend) + ' - Datei mit bilder={...} übergeben oder pptx_lesen() erneut ausführen.')
    treffer = re.search(r'^title\s*:\s*(.+)$', deck, re.M)
    titel = treffer.group(1).strip() if treffer else 'Präsentation'
    sicher = re.sub(r'<(/script|!--)', r'<\\\1', deck, flags=re.I)
    json_text = json.dumps(daten, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    seite = DECK_RE.sub(lambda m: m.group(1) + sicher + m.group(3), seite, count=1)
    seite = DATA_RE.sub(lambda m: m.group(1) + json_text + m.group(3), seite, count=1)
    seite = re.sub(r'<title>.*?<\/title>', lambda m: '<title>' + html.escape(titel) + '</title>', seite, count=1, flags=re.S)
    name = (dateiname or titel).lower()
    for alt, neu in (('ä', 'ae'), ('ö', 'oe'), ('ü', 'ue'), ('ß', 'ss')):
        name = name.replace(alt, neu)
    name = re.sub(r'[^a-z0-9]+', '-', name).strip('-')[:60] or 'praesentation'
    ordner = next((o for o in ('/mnt/user-data/outputs', '/mnt/data') if os.path.isdir(o) and os.access(o, os.W_OK)), os.getcwd())
    ziel = os.path.join(ordner, name + '.html')
    if os.path.abspath(ziel) == os.path.abspath(quelle):
        ziel = os.path.join(ordner, name + '-' + secrets.token_hex(2) + '.html')
    with open(ziel, 'w', encoding='utf-8') as datei:
        datei.write(seite)
    anzahl = len(re.findall(r'^layout\s*:', deck, re.M))
    print(f'{anzahl} Folien, {len([n for n in dict.fromkeys(re.findall(r"asset:([A-Za-z0-9_-]+)", deck)) if n in assets])} Bilder -> {ziel}')
    print('\n'.join(hinweise) if hinweise else 'Keine Hinweise.')
    return ziel
```

Danach in einer zweiten Ausführung dein Skript einsetzen:

```python
DECK = r'''
---
title: …
subtitle: …
lang: de
---

layout: title
…
'''

keynote_datei(DECK)
```

Hinweise:
- `DECK` als `r'''…'''` schreiben; im Skript keine drei einfachen Anführungszeichen hintereinander.
- **Langes Skript** (mehr als ca. 15 Folien): in Teilen anlegen – `DECK = r'''…Teil 1…'''`, nächste Ausführung `DECK += r'''…Teil 2…'''` (Teil 2 beginnt mit `---` und dann `layout:`), zum Schluss `keynote_datei(DECK)`.
- Vorlagen: `for a in bibliothek(): print(a['id'], a['layout'], a['usage'].splitlines()[0])` und `print(archetyp('raci-matrix'))`. Struktur übernehmen, alle Inhalte ersetzen, nur die Sprache der Präsentation verwenden (bei `de` die `@en`-Felder weglassen, bei `en` die englischen Texte ohne `@en` schreiben).
- Meldet `keynote_datei` Hinweise: beheben und erneut ausführen.
- Die neue Datei enthält Engine, Bibliothek und diese Anleitung – der Nutzer kann sie später wieder hochladen und ändern lassen.

## Ausgabe – mit Code-Interpreter (Standard)

**Antwort an den Nutzer** (kurz):
1. Ein Satz: was entstanden ist (Titel, Anzahl Folien, Dauer).
2. Der **Download-Link** zur erzeugten HTML-Datei.
3. Diese Anleitung:

   > **So geht’s weiter:** Datei herunterladen und per Doppelklick in Edge oder Chrome öffnen – sie läuft offline. Präsentieren mit **→** und **F** (Vollbild), Referentenansicht mit Notizen und Timer mit **N**. Ändern mit **E**: Texte direkt anklicken, Bilder auf die Folie ziehen, Icons anklicken zum Austauschen; im Modus „Erweitert“ Elemente verschieben, skalieren, drehen und animieren. **Strg+S** speichert in dieselbe Datei, **Strg+Shift+S** speichert eine Kopie unter neuem Namen. Für eine neue Präsentation ein frisches, leeres Studio herunterladen.

4. Optional ein bis drei Sätze: welche Bilder noch fehlen, wo Platzhalter `[…]` ergänzt werden müssen.

Gib das Skript **nicht zusätzlich** im Chat aus, außer der Nutzer fragt danach.

## Ausgabe – ohne Code-Interpreter

1. Ein Satz vorweg. Vorher den Folienplan gegen Regel 8 prüfen (ohne Python prüft niemand mit): jedes Layout zählen, keine zwei gleichen hintereinander.
2. **Ein einziger Codeblock** mit der Sprache `text`, der das komplette Skript enthält – beginnend mit `---`.
3. Danach:

   > **So geht’s weiter:** 1. Oben rechts am Kasten auf „Kopieren“ klicken. 2. Die Studio-Datei per Doppelklick öffnen und **Strg+V** drücken → „Präsentation ersetzen“ (alternativ den Text als `praesentation.txt` speichern und auf das Fenster ziehen). 3. Mit **F** präsentieren, mit **E** bearbeiten, mit **Strg+S** speichern.

## Bedienung (für Rückfragen des Nutzers)

- **Präsentieren**: → / Leertaste weiter, ← zurück, **F** Vollbild, **A** automatisch abspielen (Tempo nach Textmenge, optional `duration:` je Folie; im Bearbeiten-Modus stellt das Uhr-Symbol Dauer je Folie, Tempo, Endlosschleife und Start beim Öffnen ein), **R** Endlosschleife, **N** Referentenansicht mit Notizen und Timer, **O** Übersicht, **Strg+P** PDF (jede Folie eine Seite, Animationen im Endzustand). Kiosk-Bildschirm: Link mit `?auto=1&loop=1`.
- **Bearbeiten** mit **E**, Modus „Einfach“: Texte anklicken und tippen – dabei erscheint eine Formatleiste (fett, kursiv, Akzentfarbe, Marker, Aufzählung, Nummerierung); **Enter** schließt einzeilige Felder ab und macht in Absätzen eine neue Zeile, **Shift+Enter** = Zeilenumbruch, **Esc** oder Klick daneben = fertig (Text bleibt, Strg+Z holt den alten zurück). Bilder und Videos (MP4/WebM/MOV) auf die Folie ziehen, Icon anklicken → Icon-Bibliothek mit Suche, Knopf „Daten“ direkt an Diagrammen und Tabellen (Werte aus Excel einfügen), „+ Hinzufügen“ und × für Listeneinträge, Notizen unter der Folie. Folien mit Klick-Schritten zeigen oben „Klick-Schritt 2 von 2“ – frühere Schritte machen Texte erreichbar, die später verdeckt werden.
- Modus **„Erweitert“**: alles verschieben, skalieren, drehen und färben; Doppelklick auf einen Text bearbeitet ihn, Doppelklick daneben führt zu den Teilen in Tabelle, Liste oder Gruppe; ist ein Text gewählt, einfach lostippen (oder Enter/F2) – das bearbeitet ihn; mehrere Elemente mit Shift+Klick oder per Rahmen wählen, **Strg+G** gruppiert; Pfeile und Linien über Ankerpunkte biegen; Animation pro Element.
- **Seitenleiste** links mit allen Folien (ein- und ausklappbar, merkt sich den Zustand): Klick öffnet die Folie, Ziehen sortiert um, das Auge blendet eine Folie beim Präsentieren aus (Taste **H** im Bearbeiten-Modus). Im Vollbild, mit Referentenansicht oder im Auto-Modus ist sie weg.
- Werkzeugleiste: „+ Folie“ und „+ Element“ öffnen die Bibliothek nach Themen; Text, Rechteck, Kreis, Linie, Pfeil und weitere Formen direkt wählen und auf die Folie klicken oder aufziehen (Shift = Quadrat/gerade Linie, Esc = abbrechen); „Layout prüfen“ findet Überstände und Überlagerungen, Rückgängig/Wiederholen, Sonne/Mond = dunkel/hell (`D` Präsentation, `Shift+D` Folie), **Strg+S** speichern in dieselbe Datei, **Strg+Shift+S** speichern unter.
- Seitenleiste: Folien per Ziehen umsortieren (eine Linie zeigt die Zielstelle), `Alt+↑/↓` verschiebt die aktuelle Folie, Auge = beim Präsentieren ausblenden, Sonne/Mond = nur diese Folie hell oder dunkel.
- Menü (…): Mit KI erstellen oder überarbeiten (kopiert eine Anleitung für jede KI; die Antwort mit Strg+V einfügen), PowerPoint importieren (Layout-Vorschlag mit Begründung je Folie, frei änderbar), Als HTML-Datei herunterladen, PDF, Als PowerPoint exportieren (bearbeitbare .pptx mit dem Master von {{brand.name}}, mit Animationen und Notizen – auf Wunsch der Nutzerin einfach darauf hinweisen), Hilfe. Ein Deck-Skript mit **Strg+V** einfügen oder als .txt-Datei auf das Fenster ziehen ersetzt oder ergänzt die Präsentation. Eine ältere Studio-Datei (.html) auf das Fenster ziehen übernimmt ihre Folien und Bilder in diese Version – so lässt sich eine alte Datei mit der aktuellen Engine präsentieren und exportieren.
- Sprache: Zweisprachige Präsentationen haben einen DE/EN-Umschalter (Folien, Notizen, Referentenansicht).

## Bibliothek – Übersicht der Archetypen

Jeder Archetyp ist eine bewährte Folienform mit Beispieldaten. Ganzes Skript: `print(archetyp('id'))`. Ohne Code-Interpreter: Struktur nach den Layout-Feldern in Abschnitt 02 schreiben.

{{library.overview}}
