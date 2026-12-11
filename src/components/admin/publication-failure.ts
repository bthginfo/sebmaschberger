import { ApiError, errorMessage } from "./admin-ui";

/** How a failed publication continues: "retry" (network, server, sign-in), "conflict" (load the current draft first) or "blocked" (fix the reported content). */
export type PublicationFailure = { message: string; kind: "retry" | "conflict" | "blocked" };
const conflictMessage =
  "Der Entwurf wurde zwischenzeitlich geändert. Laden Sie den aktuellen Stand neu, bevor Sie weiter speichern.";
export function publicationFailure(
  error: unknown,
  t: (message: string) => string = value => value,
): PublicationFailure {
  if (error instanceof ApiError && error.status === 409) return { message: t(conflictMessage), kind: "conflict" };
  const retry =
    !(error instanceof ApiError) ||
    error.status === 401 ||
    error.status === 408 ||
    error.status === 429 ||
    error.status >= 500;
  return { message: errorMessage(error, t), kind: retry ? "retry" : "blocked" };
}
