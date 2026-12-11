"use client";

import { draftPartLabel, draftPartLabels, type DraftConflict } from "@/lib/draft-merge";
import { useAdminLanguage } from "./admin-language";
import { Button, Notice } from "./admin-ui";

/**
 * Shown when a save was refused because the stored draft changed. Parts that collide are named and the editor chooses
 * a version for exactly those; everything else it changed stays. Nothing is discarded without that choice.
 */
export function DraftConflictNotice({
  conflicts,
  busy,
  onBackup,
  onSync,
}: {
  conflicts: readonly DraftConflict[];
  busy: boolean;
  onBackup: () => void;
  /** Loads the stored draft and merges the local changes into it; a side decides the colliding parts. */
  onSync: (prefer?: "ours" | "theirs") => void;
}) {
  const { t } = useAdminLanguage();
  const invalid = conflicts.find(conflict => conflict.reason === "invalid");
  const named = conflicts.filter(conflict => conflict.reason !== "invalid");
  const note = (conflict: DraftConflict) =>
    conflict.reason === "deleted-there"
      ? " " + t("(an anderer Stelle gelöscht)")
      : conflict.reason === "deleted-here"
        ? " " + t("(hier gelöscht, an anderer Stelle geändert)")
        : "";
  const names = [...new Set(named.map(conflict => draftPartLabel(conflict, t) + note(conflict)))];
  const list = draftPartLabels(named, t, 8);
  if (named.length) {
    return (
      <Notice tone="error">
        <div className="cms-conflict" data-draft-conflict="parts">
          <span>
            {t("Nicht gespeichert, weil inzwischen auch an anderer Stelle geändert:")}{" "}
            <strong>{names.join(", ")}</strong>.{" "}
            {t(
              "Ihre Änderungen sind noch in diesem Fenster. Wählen Sie für diese Teile eine Fassung; alles andere bleibt erhalten.",
            )}
          </span>
          <Button onClick={onBackup}>{t("Browser-Entwurf sichern")}</Button>
          <Button
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  t("Ihre ungespeicherten Änderungen an diesen Teilen werden ersetzt: {p1}. Fortfahren?", { p1: list }),
                )
              )
                onSync("theirs");
            }}
          >
            {t("Andere Fassung übernehmen")}
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  t("Die an anderer Stelle gespeicherte Fassung dieser Teile wird überschrieben: {p1}. Fortfahren?", {
                    p1: list,
                  }),
                )
              )
                onSync("ours");
            }}
          >
            {t("Meine Fassung speichern")}
          </Button>
        </div>
      </Notice>
    );
  }
  return (
    <Notice tone="error">
      <div className="cms-conflict" data-draft-conflict={invalid ? "invalid" : "stale"}>
        <span>
          {invalid
            ? t(
                "Nicht gespeichert: Ihre Änderungen und die inzwischen an anderer Stelle gespeicherten passen nicht zusammen.",
              ) + (invalid.detail ? " " + t(invalid.detail) : "")
            : t("Der Entwurf wurde inzwischen an anderer Stelle geändert.")}{" "}
          {t("Übernehmen Sie den aktuellen Stand. Ihre ungespeicherten Änderungen bleiben dabei erhalten.")}
        </span>
        <Button onClick={onBackup}>{t("Browser-Entwurf sichern")}</Button>
        <Button variant="primary" disabled={busy} onClick={() => onSync()}>
          {t("Aktuellen Stand übernehmen")}
        </Button>
      </div>
    </Notice>
  );
}
