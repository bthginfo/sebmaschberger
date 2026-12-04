@AGENTS.md

## Claude Code

- Arbeite in Phasen: Briefing, Gestaltung, Bausteine, Texte, Abnahme. Lies Referenzen aus `skills/website-starter/references/` erst in ihrer Phase. Ist das Plugin projektzentrale installiert, schließe jede Phase mit dem Skill `handover` ab und empfiehl `/clear`.
- Gib `npm run typecheck`, `npm test` und `npm run build` an den Subagent `runner`, `npm run review:visual`, `npm run review:mobile` und `npm run review:links` an `verifier` und Fragen zu `node_modules/next/dist/docs/` an `docs-lookup`. Ohne diese Subagents lange Ausgaben in eine Datei umleiten und nur die Fehlerstellen lesen.
- Lies aus `template.manifest.json` nur die benötigten Schlüssel und aus `docs/features.md` nur die passenden Abschnitte.

# Compact instructions

Bewahre Ziel, Vorgaben aus `project/brief.json`, Gestaltungsentscheidungen mit Grund, geänderte Dateien, Prüfergebnisse und den nächsten Schritt. Lasse Tool-Ausgaben, Logs und Bildbeschreibungen weg.
