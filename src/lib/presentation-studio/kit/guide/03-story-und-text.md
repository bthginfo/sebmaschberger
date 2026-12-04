# 03 · Story und Text

Das Design kommt automatisch. Die Wirkung entsteht durch Story und Sprache – darauf kommt es bei deiner Arbeit an.

## 1. Der Bogen: vier Akte

| Akt | Ziel | Typische Layouts |
| --- | --- | --- |
| **1 · Haken** (10 %) | Aufmerksamkeit in 30 Sekunden: Frage, überraschende Zahl, Bild, persönlicher Moment | `title`, `statement`, `fullbleed`, `stats` |
| **2 · Spannung** (25 %) | Was steht auf dem Spiel? Warum jetzt? Was passiert, wenn nichts passiert? | `compare`, `stats`, `chart`, `bullets`, `quote` |
| **3 · Beweis** (50 %) | Lösung, Vorgehen, Demo, Ergebnisse – konkret und ehrlich | `process`, `orbit`, `cards`, `media`, `code`, `timeline`, `custom` |
| **4 · Aufruf** (15 %) | Was soll das Publikum morgen anders machen? Nächste Schritte, Bitte, Entscheidung | `statement`, `cards`, `timeline`, `closing` |

**Kernbotschaften:** Lege 2–4 Kernsätze fest („Die vier Sätze"). Jeder Kernsatz bekommt ein eigenes Kapitel oder ein Statement – und taucht am Ende in der Zusammenfassung wieder auf. Beispiel aus einer echten Keynote: *„Implemented is not done." · „Good input beats clever prompts." · „Check the interface, not just the code." · „Feedback steers the next change – a person decides."*

## 2. Muster-Gliederungen

**10 Minuten (10–12 Folien):** title · statement (Haken) · compare oder stats (Problem) · chapter-lose Kernteil: 2× cards/process/media · stats (Ergebnis) · statement (Kernsatz) · closing.

**20 Minuten (16–20 Folien):** title · agenda · chapter 1 · statement · compare · stats · chapter 2 · process · media · bullets · cards · chapter 3 · orbit oder custom · timeline · quote/fullbleed · statement (Aufruf) · closing.

**Projekt-Update:** title · stats (wo wir stehen) · timeline (`current`) · cards (was gut läuft / Risiken mit `tone`) · compare (Plan vs. Ist) · bullets (Entscheidungen, die wir brauchen) · closing.

**Pitch / Idee:** title · statement (Problem als Frage) · stats (Größe des Problems) · compare (heute vs. mit Lösung) · orbit (wie es funktioniert) · media (Prototyp im Browser-Rahmen) · timeline (nächste Schritte) · statement (die Bitte) · closing.

**Workshop-Einstieg:** title · agenda · statement (Ziel des Tages) · people (wer ist da) · process (Ablauf) · cards (Spielregeln) · closing („Los geht’s").

## 3. Headlines – die wichtigste Regel

**Formel: Zeile 1 = Aussage (weiß). Zeile 2 = Einordnung oder Kontrast (gedimmt).** Beide als Satz mit Punkt, je max. ~8 Wörter.

| Gut | Schwach |
| --- | --- |
| `title: Implemented is not done.` / `subtitle: Three statuses, three owners.` | `title: Status-Übersicht` |
| `title: One loop.` / `subtitle: With a written record in the middle.` | `title: Unser Prozess` |
| `title: Robot safety without slowdown.` / `subtitle: Safe or fast? Pick both!` | `title: Physical AI Sicherheit` |
| `title: Drei Spannungsfelder` / `subtitle: prägen Physical AI.` | `title: Marktanalyse 2026` |
| `title: Weniger Folienbau.` / `subtitle: Mehr Wirkung.` | `title: Vorteile des Kits` |

- Die Headline sagt, **was** man aus der Folie mitnehmen soll – nicht, **worüber** sie ist.
- Kurze Hauptsätze. Verben. Keine Doppelpunkt-Konstruktionen.
- `subtitle` darf auch fehlen – dann trägt die erste Zeile allein.

## 4. Die anderen Textebenen

- **Eyebrow:** Kontext in 2–6 Wörtern: „Teil 2 · Frontend", „Der Markt · Kontext", „Satz 1 von 4", „Real application · 1 of 2". Gibt Orientierung im Kapitel.
- **Lead:** Ein Satz, max. ~25 Wörter, erklärt oder verbindet. Nicht die Headline wiederholen.
- **Listenpunkte:** Titel 2–6 Wörter, Text max. ~14 Wörter. 3–5 Punkte. Parallel formuliert (alle mit Verb oder alle als Nomen).
- **Karten:** Titel 1–4 Wörter, Text 1 Satz. Tags 1–2 Wörter.
- **Zahlen:** Wert + Einheit kurz („42 %", „1.200", „3x", „< 2 s"), Label 1–3 Wörter, Text 1 Satz mit Kontext. Immer `source`.

## 5. Sprechernotizen (`notes`)

- 40–90 Wörter pro Folie, in gesprochener Sprache, so wie man es sagen würde.
- Erste Zeile: der Kernsatz der Folie. Danach Beispiel, Beleg oder Geschichte, die **nicht** auf der Folie steht.
- Bei Klick-Folien: was bei welchem Klick passiert, z. B. `[Klick] Jetzt die Pointe …`.
- Regie in eckigen Klammern: `[Pause]`, `[Frage ans Publikum]`, `[Demo öffnen]`.
- Letzter Satz leitet zur nächsten Folie über („Und genau da setzt Schritt zwei an.").
- Fehlende Fakten markieren: `[Zahl von Team X einholen]`.

## 6. Sprache und Typografie

- Aktiv, konkret, ehrlich. Wir-Form für das Team, Sie/du je nach Publikum (im Zweifel Sie). Keine Buzzword-Ketten.
- Deutsch: Anführungszeichen „…", Gedankenstrich mit Leerzeichen –, Apostroph ’, Tausenderpunkt 1.200, Prozent mit geschütztem Leerzeichen 42 %, Dezimalkomma 3,5.
- Englisch: “…”, en dash –, 1,200, 42%.
- Fachbegriffe beim ersten Auftreten kurz erklären (Lead oder Notiz).
- Abkürzungen nur, wenn das Publikum sie kennt.

## 7. Interaktion und Rhythmus

- Alle 4–6 Folien eine Atempause, abwechselnd `statement`, `bigtext`, `quote`, `fullbleed` oder ein Kapitel (`chapter`).
- Fragen ans Publikum als `statement` (`text: Was glauben Sie: Wie viele …?` + `accent:` mit der Auflösung auf Klick).
- Kapitel (`chapter`) ab ca. 12 Folien; 3–4 Kapitel sind ideal.
- Nie zweimal dasselbe Layout direkt hintereinander, kein Layout öfter als zweimal (bei mehr als 16 Folien: Folienzahl ÷ 8). Wiederholt sich die Form des Inhalts, wechselt das Layout innerhalb der Gruppe: drei Zahlen einmal als `stats`, dann als `versus`, `kpi` oder `rings`.
- Die letzte inhaltliche Folie ist ein Aufruf, nicht „Fragen?".

## 8. Vermeiden

- „In der heutigen schnelllebigen Welt …", „Lassen Sie uns gemeinsam …", „Revolutionär", „Game Changer".
- Agenda mit mehr als 6 Punkten.
- Folien, die nur aus Stichworten ohne Aussage bestehen.
- Erfundene Kundennamen, Zahlen, Zitate oder Studien.
- Emojis, Ausrufezeichen-Ketten, Großbuchstaben-Wörter zur Betonung.
