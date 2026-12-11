// Prepares unexpected errors for the server log: name, message, stack and the chain of causes,
// with credentials and e-mail addresses removed. Free of imports, so the instrumentation hook can use it in any runtime.

const SECRET_ENV_NAME = /SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|PRIVATE_KEY|DATABASE_URL|POSTGRES|SMTP_/i;
const MAX_MESSAGE = 1000,
  MAX_STACK = 4000,
  MAX_CAUSES = 3;

function secretValues(env: Record<string, string | undefined>): string[] {
  const values: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!value || value.length < 8 || name.startsWith("NEXT_PUBLIC_") || !SECRET_ENV_NAME.test(name)) continue;
    values.push(value);
  }
  // Longer values first: a connection string is replaced before the password inside it.
  return values.sort((a, b) => b.length - a.length);
}

/** Removes configured secrets, credentials in URLs, bearer tokens and e-mail addresses from a log text. */
export function redactLogText(text: string, env: Record<string, string | undefined> = process.env): string {
  let result = text;
  for (const value of secretValues(env)) result = result.split(value).join("[geheim]");
  return result
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@:]*:[^\s/@]*@/gi, "$1[geheim]@")
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [geheim]")
    .replace(/\b(password|passwort|secret|token|api[_-]?key)(["']?\s*[=:]\s*["']?)[^\s"'&,;)}]{4,}/gi, "$1$2[geheim]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi, "[e-mail]");
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)} … [gekürzt]` : text;
}

export type ErrorLogEntry = {
  name: string;
  message: string;
  stack?: string;
  digest?: string;
  causes?: { name: string; message: string }[];
};

/** Name, message and stack of a thrown value, safe to write to the server log. */
export function describeError(error: unknown, env: Record<string, string | undefined> = process.env): ErrorLogEntry {
  const read = (value: unknown) =>
    value instanceof Error
      ? { name: value.name || "Error", message: clip(redactLogText(value.message, env), MAX_MESSAGE) }
      : {
          name: "UnknownError",
          message: clip(redactLogText(typeof value === "string" ? value : safeJson(value), env), MAX_MESSAGE),
        };
  const entry: ErrorLogEntry = read(error);
  if (error instanceof Error && error.stack) entry.stack = clip(redactLogText(error.stack, env), MAX_STACK);
  if (typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string")
    entry.digest = error.digest;
  const causes: { name: string; message: string }[] = [];
  const seen = new Set<unknown>([error]);
  let cause = error instanceof Error ? error.cause : undefined;
  while (cause !== undefined && cause !== null && causes.length < MAX_CAUSES && !seen.has(cause)) {
    seen.add(cause);
    causes.push(read(cause));
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  if (causes.length) entry.causes = causes;
  return entry;
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** One log block: the tagged headline with name and message, then the stack and the causes. */
export function formatErrorLog(
  tag: string,
  error: unknown,
  details: Record<string, string | undefined> = {},
  env: Record<string, string | undefined> = process.env,
): string {
  const entry = describeError(error, env);
  const context = Object.entries(details)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${redactLogText(String(value), env)}`)
    .join(" ");
  const lines = [`[${tag}] ${entry.name}: ${entry.message}${context ? ` (${context})` : ""}`];
  // The stack repeats "Name: message" in its first line; keep the frames only.
  if (entry.stack) {
    const frames = entry.stack.split("\n").filter(line => /^\s+at /.test(line));
    if (frames.length) lines.push(frames.join("\n"));
  }
  for (const cause of entry.causes || []) lines.push(`  Ursache: ${cause.name}: ${cause.message}`);
  return lines.join("\n");
}
