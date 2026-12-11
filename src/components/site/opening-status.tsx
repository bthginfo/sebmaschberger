"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { openingState, type OpeningRow, type OpeningState } from "@/lib/opening-status";
import { derivedFrom } from "./derived";

/**
 * Status card of the entrance. The server renders the first opening row as written; in the browser the card
 * switches to the live state ("Jetzt geöffnet · bis 17:00 Uhr") and refreshes it once a minute. Without times in
 * the settings it keeps the written row, for example "Termine · Nach Vereinbarung".
 */
export function OpeningStatus({
  rows,
  language = "de",
  editable,
}: {
  rows: readonly OpeningRow[];
  language?: "de" | "en";
  editable?: boolean;
}) {
  const key = JSON.stringify(rows);
  const [state, setState] = useState<OpeningState | undefined>();
  useEffect(() => {
    const parsed = JSON.parse(key) as OpeningRow[];
    const update = () => setState(openingState(parsed, new Date(), language));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [key, language]);
  const first = rows[0];
  if (!first) return null;
  return (
    <div
      className="ws-hero-status"
      data-open={state ? String(state.open) : undefined}
      {...derivedFrom(editable, "Der Status wird aus den Öffnungszeiten in den Einstellungen berechnet.", {
        settings: "contact",
      })}
    >
      {state ? (
        <span className="ws-hero-status-dot" aria-hidden="true" />
      ) : (
        <CalendarDays size={18} aria-hidden="true" />
      )}
      <span className="ws-hero-status-text">
        <strong>{state?.label ?? first.day}</strong>
        <span>{state?.detail ?? first.hours}</span>
      </span>
    </div>
  );
}
