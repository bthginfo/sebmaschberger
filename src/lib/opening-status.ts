/**
 * Live availability for the status card in the entrance ("Jetzt geöffnet bis 17:00 Uhr"). Reads the opening hours
 * as editors write them in the settings: "Montag – Freitag" with "08:00–12:00 und 14:00–17:00 Uhr", also "Mo, Mi"
 * or "Sa" with "9–13 Uhr". Rows without times ("Nach Vereinbarung") give no live state; the card then shows the
 * row as written. Pure module: the public page computes the state only in the browser, after hydration, so the
 * static HTML from the CDN never depends on the time of the build.
 */
export interface OpeningRow {
  day: string;
  hours: string;
}
export type Span = [number, number];
export interface OpeningState {
  open: boolean;
  label: string;
  detail: string;
}

const dayWords: [RegExp, number][] = [
  [/^(montag|mo|monday|mon)$/, 1],
  [/^(dienstag|di|tuesday|tue)$/, 2],
  [/^(mittwoch|mi|wednesday|wed)$/, 3],
  [/^(donnerstag|do|thursday|thu)$/, 4],
  [/^(freitag|fr|friday|fri)$/, 5],
  [/^(samstag|sa|saturday|sat)$/, 6],
  [/^(sonntag|so|sunday|sun)$/, 0],
];
const names = {
  de: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

function dayNumber(word: string): number | undefined {
  const normalized = word.toLocaleLowerCase("de").replace(/\.$/, "");
  return dayWords.find(([pattern]) => pattern.test(normalized))?.[1];
}

/** Weekdays named in a row ("Montag – Freitag", "Mo, Mi, Fr", "Samstag"); 0 is Sunday. */
export function openingDays(text: string): number[] {
  const tokens = [...text.matchAll(/[A-Za-zÄÖÜäöüß]+\.?/g)]
    .map(match => ({ day: dayNumber(match[0]), index: match.index ?? 0, length: match[0].length }))
    .filter((token): token is { day: number; index: number; length: number } => token.day !== undefined);
  const days: number[] = [];
  tokens.forEach((token, position) => {
    const next = tokens[position + 1];
    if (next && /^\s*(–|-|bis|to)\s*$/i.test(text.slice(token.index + token.length, next.index))) {
      for (let day = token.day; ; day = (day + 1) % 7) {
        if (!days.includes(day)) days.push(day);
        if (day === next.day || days.length >= 7) break;
      }
    } else if (!days.includes(token.day)) days.push(token.day);
  });
  return days;
}

/** Opening spans in minutes per weekday (index 0 is Sunday). */
export function weeklySpans(rows: readonly OpeningRow[]): Span[][] {
  const week: Span[][] = Array.from({ length: 7 }, () => []);
  for (const row of rows) {
    const spans = [
      ...row.hours.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:Uhr\s*)?(?:–|-|bis|to)\s*(\d{1,2})(?:[:.](\d{2}))?/g),
    ]
      .map(([, h1, m1, h2, m2]) => [Number(h1) * 60 + Number(m1 || 0), Number(h2) * 60 + Number(m2 || 0)] as Span)
      .filter(([from, to]) => from < to && to <= 24 * 60);
    for (const day of openingDays(row.day)) week[day].push(...spans);
  }
  for (const spans of week) spans.sort((a, b) => a[0] - b[0]);
  return week;
}

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** Weekday and minute of the day in the given time zone. */
export function zonedNow(now: Date, timeZone = "Europe/Berlin"): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(value("weekday"));
  return { day: Math.max(0, day), minute: Number(value("hour")) * 60 + Number(value("minute")) };
}

/** Open now, or when it opens next. Undefined when the rows contain no times. */
export function openingState(
  rows: readonly OpeningRow[],
  now: Date,
  language: "de" | "en" = "de",
  timeZone = "Europe/Berlin",
): OpeningState | undefined {
  const week = weeklySpans(rows);
  if (!week.some(spans => spans.length)) return undefined;
  const en = language === "en";
  const { day, minute } = zonedNow(now, timeZone);
  const current = week[day].find(([from, to]) => minute >= from && minute < to);
  if (current)
    return {
      open: true,
      label: en ? "Open now" : "Jetzt geöffnet",
      detail: en ? `until ${clock(current[1])}` : `bis ${clock(current[1])} Uhr`,
    };
  for (let offset = 0; offset < 7; offset++) {
    const candidate = (day + offset) % 7;
    const next = week[candidate].find(([from]) => offset > 0 || from > minute);
    if (!next) continue;
    const when =
      offset === 0
        ? en
          ? "today"
          : "heute"
        : offset === 1
          ? en
            ? "tomorrow"
            : "morgen"
          : names[language][candidate];
    return {
      open: false,
      label: en ? "Closed" : "Geschlossen",
      detail: en ? `opens ${when} at ${clock(next[0])}` : `öffnet ${when} um ${clock(next[0])} Uhr`,
    };
  }
  return undefined;
}
