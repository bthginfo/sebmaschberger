# Starter-Version in eine Website übernehmen

`scripts/apply-starter-release.mjs` bringt die Änderungen einer oder mehrerer Starter-Versionen in das Repository einer Website. Es ersetzt den Handgriff aus `git diff` der Version und `git apply --3way`.

## Aufruf

Im Stammordner der Website, mit sauberem Git-Stand:

```sh
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter
node ../website-starter/scripts/apply-starter-release.mjs https://github.com/<konto>/website-starter.git --to 1.58.7
```

Das Argument ist der Ordner eines Starter-Checkouts oder dessen Git-Adresse. Eine Adresse wird in einen temporären Ordner geholt und danach gelöscht. Das Skript läuft aus dem Starter und wird nicht in die Website kopiert. Liegt dort eine ältere Kopie von `scripts/apply-starter-release.mjs` oder `tests/apply-starter-release.test.ts`, bleibt sie unverändert und kann gelöscht werden.

| Option | Bedeutung |
| --- | --- |
| `--from <Version\|Commit>` | Ausgangsstand. Standard: `version` in `template.manifest.json` der Website |
| `--to <Version\|Commit>` | Zielstand. Standard: neueste Version des Starters |
| `--ref <Branch>` | Branch des Starters, Standard `HEAD` |
| `--mode patch` | alle Änderungen in einem Schritt (Standard) |
| `--mode commits` | Commit für Commit; hält nach dem ersten Commit mit Konflikten an und nennt den Befehl zum Fortsetzen |
| `--commit` | saubere Schritte gleich committen (ein Commit je Starter-Commit oder einer für alles) |
| `--dry-run` | zeigt, was geschehen würde, und schreibt nichts. Mit `--mode commits` gilt die Anzeige für den ersten Commit sicher, für spätere nur ohne Überschneidungen |
| `--diff` | gibt die Konfliktstellen mit Zeilennummern und drei Zeilen Umgebung aus, auch im Probelauf |
| `--json` | gibt das Ergebnis als JSON aus (Schritte, Konflikte, abhängige Dateien, Tests mit Starter-Vorgaben, `versionPending`) |
| `--allow-dirty` | arbeitet auch mit ungespeicherten Änderungen |

Nach einem Lauf, ohne Starter-Angabe:

| Option | Bedeutung |
| --- | --- |
| `--check` | listet Dateien mit Konfliktmarken und im Index ungelöste Dateien; Status 2, solange etwas offen ist. Schreibt nichts |
| `--continue` | trägt nach dem Lösen die neue Starter-Version ein |
| `--abort` | nimmt den letzten Lauf zurück |

Eine Version ist der Commit, der sie in `template.manifest.json` einträgt. Commits danach gehören zur nächsten Version und werden erst mit ihr übernommen.

## Was geschieht

Jede im Starter geänderte Datei wird dreifach zusammengeführt: Starter vorher, Datei der Website, Starter nachher. Unveränderte Dateien werden ersetzt, eigene Anpassungen bleiben neben den Starter-Änderungen stehen. Sauber übernommene Dateien sind danach im Index vorgemerkt (`git diff --cached`).

- `package.json` und `package-lock.json` behalten Name und Version der Website. Neue Abhängigkeiten und Skripte kommen mit; danach `npm install` ausführen.
- `template.manifest.json` wird mit übernommen. Die Version darin steht erst auf dem Ziel, wenn der ganze Bereich übernommen und kein Konflikt offen ist. Bis dahin bleibt die alte Version stehen, und die Ausgabe sagt das.
- `project/origin.json` bekommt mit der Version auch `version` und `sourceCommit` des Zielstands, sofern die Datei vorhanden ist. Das ist die einzige Ausnahme vom Schutz für `project/`: `npm run upgrade:site` liest dort den Ausgangspunkt.
- `.env.example` ist eine Vorlage ohne Werte und wird wie Quelltext zusammengeführt. Neue Variablen danach in `.env.local` und beim Hoster nachtragen.
- Dateien mit Windows-Zeilenenden (CRLF) werden für den Vergleich in LF gelesen und im Zeilenende der Website zurückgeschrieben. Eine kleine Ergänzung bleibt damit eine kleine Ergänzung.
- Nie angefasst werden `src/data/content.json`, `project/` (bis auf die zwei Felder in `project/origin.json`), `public/media/`, `.env`-Dateien (außer `.env.example`), `.data/`, `.git`, `.vercel` und `node_modules`. Sie stehen in der Ausgabe unter „Geschützt“.

## Ausgabe und Konflikte

Die Ausgabe listet übernommene Dateien (neu, aktualisiert, zusammengeführt, entfernt), Dateien ohne Änderung, geschützte Dateien und Konflikte. Bei Konflikten endet der Befehl mit Status 2.

- Überschneiden sich Änderungen, stehen Konfliktmarken (`<<<<<<< Website`) in der Datei.
- Hat die Website eine Datei gelöscht oder verändert, die der Starter ändert oder entfernt, bleibt die Datei der Website, und die Zeile nennt den Grund.
- Binärdateien, die auf beiden Seiten verändert sind, bleiben unverändert.
- Jeder Konflikt steht wie bei einem Merge im Index: Stufe 1 ist der Starter vorher, 2 die Website, 3 der Starter nachher. `git status` zeigt die Datei als ungelöst, und `git mergetool`, `git checkout --ours <Datei>`, `git checkout --theirs <Datei>` und `git diff` arbeiten damit. `git add <Datei>` kennzeichnet sie als gelöst.
- „Sauber übernommen, lädt aber eine Datei mit Konflikt“ nennt Dateien, die ohne Konflikt aktualisiert wurden und eine Konfliktdatei importieren. Sie bauen erst wieder, wenn der Konflikt gelöst ist.
- „Tests mit Vorgaben des Starters“ nennt Tests, die Standardwerte des Starters festhalten, etwa `tests/public-loading.test.ts` mit Schriften und Startinhalten. Eine Website mit eigenen Schriften oder ohne Seed passt die Erwartungen an oder entfernt die betroffenen Prüfungen. Im Starter trägt ein solcher Test die Zeile `// starter-defaults: <was er festhält>`.

Ablauf mit Konflikten:

```sh
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter --dry-run --diff   # ansehen
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter                    # anwenden
git mergetool                                                                                  # oder von Hand lösen, dann git add
node ../website-starter/scripts/apply-starter-release.mjs --check                               # nichts mehr offen?
node ../website-starter/scripts/apply-starter-release.mjs --continue                            # Version eintragen
npm install && npm run typecheck && npm test && npm run build
git commit -m "Starter 1.58.7"
```

Solange Konfliktmarken oder ungelöste Dateien vorhanden sind, verweigert das Skript einen weiteren Lauf. Mit `--mode commits` hält der Lauf nach dem ersten Commit mit Konflikten an; nach dem Lösen und Committen geht es mit dem genannten `--from <Commit>` weiter, die Version wird am Ende eingetragen.

## Zurück

`--abort` stellt jede Datei, die der letzte Lauf geschrieben oder entfernt hat, mit ihrem vorherigen Inhalt wieder her, entfernt neu angelegte Dateien und setzt den Index für diese Dateien auf `HEAD`. Der Stand vor dem Lauf liegt in `.git/starter-release.json`. Wurde seit dem Lauf committet (auch durch `--commit`), geht es nur mit Git zurück: `git reset --hard <Commit vor dem Lauf>` oder `git revert`; das Skript nennt den Commit.

## Danach

`npm install`, `npm run typecheck`, `npm test`, `npm run build`, dann committen. Datenbankschritte einer Version stehen in [Funktionen](features.md) und werden gesondert ausgeführt.

`npm run upgrade:site` ([Wartung](maintenance.md)) bleibt der Weg für eine getrennte Vorschau aus dem Basis-Commit in `project/origin.json`.
