# Starter-Version in eine Website übernehmen

`scripts/apply-starter-release.mjs` bringt die Änderungen einer oder mehrerer Starter-Versionen in das Repository einer Website. Es ersetzt den Handgriff aus `git diff` der Version und `git apply --3way`.

## Aufruf

Im Stammordner der Website, mit sauberem Git-Stand:

```sh
node ../website-starter/scripts/apply-starter-release.mjs ../website-starter
node ../website-starter/scripts/apply-starter-release.mjs https://github.com/<konto>/website-starter.git --to 1.58.6
```

Das Argument ist der Ordner eines Starter-Checkouts oder dessen Git-Adresse. Eine Adresse wird in einen temporären Ordner geholt und danach gelöscht. Das Skript muss nicht in der Website liegen; es läuft aus dem Starter.

| Option | Bedeutung |
| --- | --- |
| `--from <Version\|Commit>` | Ausgangsstand. Standard: `version` in `template.manifest.json` der Website |
| `--to <Version\|Commit>` | Zielstand. Standard: neueste Version des Starters |
| `--ref <Branch>` | Branch des Starters, Standard `HEAD` |
| `--mode patch` | alle Änderungen in einem Schritt (Standard) |
| `--mode commits` | Commit für Commit; hält nach dem ersten Commit mit Konflikten an und nennt den Befehl zum Fortsetzen |
| `--commit` | saubere Schritte gleich committen (ein Commit je Starter-Commit oder einer für alles) |
| `--dry-run` | zeigt, was geschehen würde, und schreibt nichts. Mit `--mode commits` gilt die Anzeige für den ersten Commit sicher, für spätere nur ohne Überschneidungen |
| `--allow-dirty` | arbeitet auch mit ungespeicherten Änderungen |

Eine Version ist der Commit, der sie in `template.manifest.json` einträgt. Commits danach gehören zur nächsten Version und werden erst mit ihr übernommen.

## Was geschieht

Jede im Starter geänderte Datei wird dreifach zusammengeführt: Starter vorher, Datei der Website, Starter nachher. Unveränderte Dateien werden ersetzt, eigene Anpassungen bleiben neben den Starter-Änderungen stehen. Sauber übernommene Dateien sind danach im Index vorgemerkt (`git diff --cached`).

- `package.json` und `package-lock.json` behalten Name und Version der Website. Neue Abhängigkeiten und Skripte kommen mit; danach `npm install` ausführen.
- `template.manifest.json` wird mit übernommen und steht nach einem vollständigen Lauf auf der Zielversion.
- Nie angefasst werden `src/data/content.json`, `project/`, `public/media/`, `.env`-Dateien (außer `.env.example`), `.data/`, `.git`, `.vercel` und `node_modules`. Sie stehen in der Ausgabe unter „Geschützt“.

## Ausgabe und Konflikte

Die Ausgabe listet übernommene Dateien (neu, aktualisiert, zusammengeführt, entfernt), Dateien ohne Änderung, geschützte Dateien und Konflikte. Bei Konflikten endet der Befehl mit Status 2.

- Überschneiden sich Änderungen, stehen Konfliktmarken (`<<<<<<< Website`) in der Datei. Die Datei ist nicht vorgemerkt.
- Hat die Website eine Datei gelöscht oder verändert, die der Starter ändert oder entfernt, bleibt die Datei der Website, und die Zeile nennt den Grund.
- Binärdateien, die auf beiden Seiten verändert sind, bleiben unverändert.

Nach dem Lösen: `npm install`, `npm run typecheck`, `npm test`, `npm run build`, dann committen. Datenbankschritte einer Version stehen in [Funktionen](features.md) und werden gesondert ausgeführt.

`npm run upgrade:site` ([Wartung](maintenance.md)) bleibt der Weg für eine getrennte Vorschau aus dem Basis-Commit in `project/origin.json`. Dieses Skript ändert `project/origin.json` nicht.
