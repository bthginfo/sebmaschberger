import { z } from "zod";
// Only the German locale: `z.locales` is the namespace of all languages and would ship every one of them to the browser
// wherever a client bundle validates with zod (the CMS, public demos).
import de from "zod/v4/locales/de.js";

// German default messages for every schema of the server (validation.ts loads this file). Explicit messages in a schema
// still take precedence. Without it, limits read like "Too small: expected number to be >=7".
z.config(de());
z.config({
  customError: issue => {
    if (issue.code === "too_big")
      return issue.origin === "string"
        ? `Bitte höchstens ${issue.maximum} Zeichen verwenden.`
        : issue.origin === "array"
          ? `Bitte höchstens ${issue.maximum} Einträge anlegen.`
          : issue.origin === "number"
            ? `Bitte höchstens ${issue.maximum} angeben.`
            : undefined;
    if (issue.code === "too_small")
      return issue.origin === "string"
        ? Number(issue.minimum) <= 1
          ? "Bitte füllen Sie dieses Feld aus."
          : `Bitte mindestens ${issue.minimum} Zeichen verwenden.`
        : issue.origin === "array"
          ? `Bitte mindestens ${issue.minimum} Einträge anlegen.`
          : issue.origin === "number"
            ? `Bitte mindestens ${issue.minimum} angeben.`
            : undefined;
    if (issue.code === "invalid_format")
      return issue.format === "email"
        ? "Bitte geben Sie eine gültige E-Mail-Adresse an."
        : issue.format === "url"
          ? "Bitte geben Sie eine vollständige Adresse an."
          : "Das Format dieser Angabe ist nicht gültig.";
    return undefined;
  },
});
