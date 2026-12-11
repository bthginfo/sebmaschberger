# Starter-Version in eine Website übernehmen

`scripts/apply-starter-release.mjs` bringt die Änderungen einer oder mehrerer Starter-Versionen in das Repository einer Website. Es ersetzt den Handgriff aus `git diff` der Version und `git apply --3way`.

## Aufruf

Im Stammordner der Website, mit sauberem Git-Stand:

```sh
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter
node ../website-starter/scripts/apply-starter-release.mjs https://github.com/<konto>/website-starter.git --to 1.59.1
```

Das Argument ist der Ordner eines Starter-Checkouts oder dessen Git-Adresse. Eine Adresse wird in einen temporären Ordner geholt und danach gelöscht. Das Skript läuft aus dem Starter und wird nicht in die Website kopiert. Liegt dort eine ältere Kopie von `scripts/apply-starter-release.mjs` oder `tests/apply-starter-release.test.ts`, bleibt sie bei einem Lauf unverändert. `--remove-old-copy` löscht beide und merkt die Löschung vor.

| Option | Bedeutung |
| --- | --- |
| `--from <Version\|Commit>` | Ausgangsstand. Standard: `version` in `template.manifest.json` der Website |
| `--to <Version\|Commit>` | Zielstand. Standard: neueste Version des Starters |
| `--ref <Branch>` | Branch des Starters, Standard `HEAD` |
| `--mode patch` | alle Änderungen in einem Schritt (Standard) |
| `--mode commits` | Commit für Commit; hält nach dem ersten Commit mit Konflikten an und nennt den Befehl zum Fortsetzen |
| `--commit` | saubere Schritte gleich committen (ein Commit je Starter-Commit oder einer für alles) |
| `--dry-run` | zeigt, was geschehen würde, und schreibt nichts. Mit `--mode commits` gilt die Anzeige für den ersten Commit sicher, für spätere nur ohne Überschneidungen |
| `--diff` | zeigt die Konflikte, auch im Probelauf: zuerst je Datei die Zahl der Stellen und Zeilen, dann jede Stelle mit Zeilennummern und drei Zeilen Umgebung |
| `--diff <Datei>` | zeigt nur diese Datei, ungekürzt |
| `--json` | gibt das Ergebnis als JSON aus (Schritte, Konflikte, `noise`, `formatted`, `dependents`, `missingImports`, `splits`, `starterTests`, `origin`, `versionPending`) |
| `--allow-dirty` | arbeitet auch mit ungespeicherten Änderungen |

Nach einem Lauf, ohne Starter-Angabe:

| Option | Bedeutung |
| --- | --- |
| `--check` | nennt je offener Datei in einer Zeile, worauf sie wartet und welcher Befehl sie löst; Status 2, solange etwas offen ist. Schreibt nichts |
| `--diff` / `--diff <Datei>` | zeigt die offenen Konfliktstellen, wie sie jetzt in den Dateien stehen |
| `--take starter\|website <Datei>[:n]` | löst eine Datei oder einzelne Stellen (`:2`, `:1,3`) mit einer Seite; alles Übrige in der Datei bleibt |
| `--continue` | trägt nach dem Lösen die neue Starter-Version in `template.manifest.json` und `project/origin.json` ein und merkt beide Dateien vor (`git add` ist dafür nicht nötig) |
| `--abort` | nimmt den letzten Lauf zurück |
| `--remove-old-copy` | löscht eine alte Kopie des Skripts und seines Tests in der Website (vorgemerkt wie `git rm`) |

Eine Version ist der Commit, der sie in `template.manifest.json` einträgt. Commits danach gehören zur nächsten Version und werden erst mit ihr übernommen.

## Was geschieht

Jede im Starter geänderte Datei wird dreifach zusammengeführt: Starter vorher, Datei der Website, Starter nachher. Unveränderte Dateien werden ersetzt, eigene Anpassungen bleiben neben den Starter-Änderungen stehen. Sauber übernommene Dateien sind danach im Index vorgemerkt (`git diff --cached`).

- `package.json` und `package-lock.json` behalten Name und Version der Website. Neue Abhängigkeiten und Skripte kommen mit; danach `npm install` ausführen.
- `template.manifest.json` wird mit übernommen. Die Version darin steht erst auf dem Ziel, wenn der ganze Bereich übernommen und kein Konflikt offen ist. Bis dahin steht die Datei unter „Übernommen“ mit dem Zusatz „übrige Felder übernommen; „version“ bleibt …, bis --continue … einträgt“.
- `project/origin.json` bekommt mit der Version auch `version` und `sourceCommit` des Zielstands, sofern die Datei vorhanden ist. Das ist die einzige Ausnahme vom Schutz für `project/`: `npm run upgrade:site` liest dort den Ausgangspunkt. Die Ausgabe nennt alten und neuen Wert. Stand dort eine ältere Version als der Ausgangsstand des Laufs (frühere Übernahmen haben die Datei nicht nachgeführt), sagt die Zeile das dazu.
- `.env.example` ist eine Vorlage ohne Werte und wird wie Quelltext zusammengeführt. Neue Variablen danach in `.env.local` und beim Hoster nachtragen.
- Dateien mit Windows-Zeilenenden (CRLF) werden für den Vergleich in LF gelesen und im Zeilenende der Website zurückgeschrieben. Eine kleine Ergänzung bleibt damit eine kleine Ergänzung.
- Nie angefasst werden `src/data/content.json`, `project/` (bis auf die zwei Felder in `project/origin.json`), `public/media/`, `.env`-Dateien (außer `.env.example`), `.data/`, `.git`, `.vercel` und `node_modules`. Sie stehen in der Ausgabe unter „Geschützt“.

## Ausgabe und Konflikte

Die Ausgabe listet übernommene Dateien (neu, aktualisiert, zusammengeführt, entfernt), Dateien ohne Änderung, geschützte Dateien und Konflikte. Bei Konflikten endet der Befehl mit Status 2.

- Überschneiden sich Änderungen, stehen Konfliktmarken (`<<<<<<< Website`) in der Datei.
- Hat die Website eine Datei gelöscht oder verändert, die der Starter ändert oder entfernt, bleibt die Datei der Website, und die Zeile nennt den Grund. Ist die gelöschte Datei ein Test, steht dabei, dass sein Schutz in der Website fehlt.
- Binärdateien, die auf beiden Seiten verändert sind, bleiben unverändert.
- Jeder Konflikt steht wie bei einem Merge im Index: Stufe 1 ist der Starter vorher, 2 die Website, 3 der Starter nachher. `git status` zeigt die Datei als ungelöst, und `git mergetool` und `git diff` arbeiten damit. `git add <Datei>` kennzeichnet sie als gelöst.

Weitere Listen der Ausgabe:

- „Nur Kommentare, Leerraum oder Anführungszeichen verschieden: Starter-Fassung übernommen“: Stellen in JS-, TS- und CSS-Dateien, an denen sich die Zeilen der Website von denen des Starters (oder von dessen vorherigem Stand) nur in ganzen Kommentarzeilen, Einrückung, Leerzeilen, mehrfachen Leerzeichen, der Art der Anführungszeichen oder dem Semikolon hinter einem bloßen `import "…"` unterscheiden. Sie gelten nicht als Konflikt, die Zeilen des Starters stehen in der Datei, ein Kommentar der Website an dieser Stelle entfällt. Der Vergleich ist eng gefasst: Zeilenumbrüche, Leerzeichen innerhalb einer Zeile (`a=1` und `a = 1`), Kommentare hinter Code, Text in Zeichenketten und alles in Template-Literalen zählen als Unterschied und bleiben ein Konflikt.
- „Vom Starter neu formatiert: Website-Fassung vor dem Zusammenführen gleich formatiert (Prettier)“: Seit 1.59.0 ist der Quelltext des Starters mit Prettier formatiert. Eine Version, die eine Datei neu formatiert, ändert jede ihrer Zeilen; eigene Anpassungen der Website stoßen dann mit allen zusammen. Entsteht in einer JS-, TS- oder CSS-Datei ein Konflikt, formatiert das Skript deshalb Starter vorher, Website und Starter nachher mit den Regeln der Zielversion (`.prettierrc`, `.prettierignore`) und führt erneut zusammen. Bleibt danach weniger oder nichts offen, gilt dieses Ergebnis: Die Datei der Website ist dann formatiert wie der Starter, eigene Änderungen bleiben erhalten, und nur Stellen, die beide Seiten wirklich geändert haben, tragen noch Marken. Prettier kommt aus dem Starter-Checkout (dort einmal `npm ci` ausführen) oder aus der Website. Ohne Prettier bleibt es beim zeilenweisen Ergebnis.
- „Sauber übernommen, lädt aber eine Datei mit Konflikt“: Dateien, die ohne Konflikt aktualisiert wurden und eine Konfliktdatei importieren. Sie bauen erst wieder, wenn der Konflikt gelöst ist.
- „Sauber übernommen, importiert aber etwas, das es in der Website nicht gibt“: neue oder aktualisierte Dateien mit einem relativen oder `@/`-Import auf eine Starter-Datei, die der Website fehlt, etwa weil sie eine Funktion nie übernommen oder entfernt hat. Die Zeile lautet „importiert X, das es in der Website nicht gibt“. Entweder die fehlende Datei aus dem Starter holen (`git -C ../website-starter show <Version-Commit>:<Datei> > <Datei>`) oder den Import in der Website entfernen.
- „Im Starter aufgeteilte Dateien“: Der Starter hat Code aus einer Datei in eine neue Datei verschoben, und die Website hat die alte Datei verändert. Die Zeile lautet „Eigene Änderungen in X können in die neue Datei Y gehören“ und nennt, wie viele Zeilen gewandert sind und wie viele davon die Website geändert hatte. Eigene Anpassungen an diesen Zeilen von Hand in Y nachziehen; im Konflikt von X die Starter-Seite nehmen. Die Erkennung ist eine Schätzung ab acht gemeinsamen Zeilen.
- „Tests mit Vorgaben des Starters“: Tests, die Standardwerte des Starters festhalten, etwa `tests/public-loading.test.ts` (Schriften, Startinhalte) und `tests/public-bundle-boundaries.test.ts` (Client-Einstiege mit zod, Ersatzschrift, Cache-Kopfzeilen). Eine Website mit eigenen Schriften, eigenen Einstiegen oder ohne Seed passt die Erwartungen an oder entfernt die betroffenen Prüfungen. Im Starter trägt ein solcher Test die Zeile `// starter-defaults: <was er festhält>`. Mit `// starter-defaults-entries: <Modul>` sagt ein Test, dass er jede Datei aufzählt, die dieses Modul importiert; Dateien der Website, die es importieren und im Test nicht vorkommen, stehen dann darunter („importiert @/lib/zod-csp, steht aber nicht im Test“) und gehören in die Liste des Tests.

### Konflikte ansehen

`--diff` gibt zuerst eine Übersicht aus (Datei, Zahl der Stellen, Zeilen je Seite, längste Zeile), danach jede Stelle als „Stelle n von m“. Zeilen über 220 Zeichen (minifiziertes CSS, lange JSX-Zeilen) sind auf ein Fenster um das erste Wort gekürzt, das sich von der anderen Seite unterscheidet; die Zeile nennt Länge, Position und das Wort. Besteht eine Stelle auf beiden Seiten aus einer Zeile, folgt darunter, welche Wörter sich geändert haben:

```text
       Website gegenüber vorher: „value40“ → „site40“
       Starter gegenüber vorher: „value100“ → „starter100“
```

`--diff <Datei>` zeigt eine Datei ungekürzt. Beides geht mit Starter-Angabe (auch im Probelauf) und nach einem Lauf ohne sie.

### Konflikte lösen

- Von Hand: Marken in der Datei auflösen, dann `git add <Datei>`.
- Eine Seite für einzelne Stellen: `--take starter <Datei>:2` oder `--take website <Datei>:1,3`. Die Nummern sind die aus `--diff <Datei>` und zählen nach jedem Aufruf neu. Ohne Nummer gilt die Seite für alle offenen Stellen der Datei. Was sauber zusammengeführt wurde, bleibt in beiden Fällen erhalten. Ist nichts mehr offen, merkt das Skript die Datei vor.
- `git checkout --theirs <Datei>` nimmt die ganze Datei des Starters. Damit gehen auch alle anderen Änderungen der Website in dieser Datei verloren, nicht nur die an den Konfliktstellen; `git checkout --ours <Datei>` verwirft umgekehrt alle Starter-Änderungen der Datei. Für „Starter-Seite an den Konfliktstellen“ ist `--take starter <Datei>` der richtige Befehl.
- Eintrag ohne Marken, eine Seite hat die Datei gelöscht (`git status` zeigt `DU` oder `UD`): `--check` nennt beide Befehle. „Im Starter geändert, in der Website gelöscht“: `git rm <Datei>` lässt sie gelöscht, `git checkout --theirs <Datei> && git add <Datei>` holt die Starter-Datei. „Im Starter entfernt, in der Website verändert“: `git add <Datei>` behält sie, `git rm <Datei>` entfernt sie. `--take starter|website <Datei>` tut dasselbe.
- `template.manifest.json` und `project/origin.json` brauchen kein `git add`: `--continue` trägt die Version ein und merkt beide vor.

`--check` gibt je offener Datei eine Zeile aus:

```text
src/app/view.ts · 1 Konfliktstelle mit Marken · in der Datei lösen (oder --take starter|website src/app/view.ts), dann: git add src/app/view.ts
src/lib/gone.ts · im Starter entfernt, in der Website verändert · behalten: git add src/lib/gone.ts · entfernen: git rm src/lib/gone.ts
```

Ablauf mit Konflikten:

```sh
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter --dry-run --diff   # ansehen
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter                    # anwenden
node ../website-starter/scripts/apply-starter-release.mjs --diff src/app/view.ts                # eine Datei ganz
node ../website-starter/scripts/apply-starter-release.mjs --take starter src/app/view.ts:2      # oder von Hand lösen, dann git add
node ../website-starter/scripts/apply-starter-release.mjs --check                               # nichts mehr offen?
node ../website-starter/scripts/apply-starter-release.mjs --continue                            # Version eintragen
npm install && npm run typecheck && npm test && npm run build
git commit -m "Starter 1.59.1"
```

Solange Konfliktmarken oder ungelöste Dateien vorhanden sind, verweigert das Skript einen weiteren Lauf. Mit `--mode commits` hält der Lauf nach dem ersten Commit mit Konflikten an; nach dem Lösen und Committen geht es mit dem genannten `--from <Commit>` weiter, die Version wird am Ende eingetragen.

## Zurück

`--abort` stellt jede Datei, die der letzte Lauf geschrieben oder entfernt hat, mit ihrem vorherigen Inhalt wieder her, entfernt neu angelegte Dateien und setzt den Index für diese Dateien auf `HEAD`. Der Stand vor dem Lauf liegt in `.git/starter-release.json`. Wurde seit dem Lauf committet (auch durch `--commit`), geht es nur mit Git zurück: `git reset --hard <Commit vor dem Lauf>` oder `git revert`; das Skript nennt den Commit.

## Danach

`npm install`, `npm run typecheck`, `npm test`, `npm run build`, dann committen. Datenbankschritte einer Version stehen in [Funktionen](features.md) und werden gesondert ausgeführt.

`npm run upgrade:site` ([Wartung](maintenance.md)) bleibt der Weg für eine getrennte Vorschau aus dem Basis-Commit in `project/origin.json`.
