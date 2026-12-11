import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeError, formatErrorLog, redactLogText } from "../src/lib/error-log";

const env = {
  DATABASE_URL: "postgres://app:s3cret-pass@db.example.test/site",
  AUTH_SECRET: "auth-secret-value-123",
  NEXT_PUBLIC_SITE_URL: "https://example.test",
  NODE_ENV: "test",
};

test("log text loses configured secrets, URL credentials, tokens and e-mail addresses", () => {
  assert.equal(
    redactLogText("connect postgres://app:s3cret-pass@db.example.test/site failed", env),
    "connect [geheim] failed",
  );
  assert.equal(redactLogText("signed with auth-secret-value-123", env), "signed with [geheim]");
  assert.equal(redactLogText("fetch https://user:pw12345@host.test/x", {}), "fetch https://[geheim]@host.test/x");
  assert.equal(redactLogText("Authorization: Bearer abcdefgh12345678", {}), "Authorization: Bearer [geheim]");
  assert.equal(
    redactLogText('url?token=abcd1234&x=1 password: "hunter22"', {}),
    'url?token=[geheim]&x=1 password: "[geheim]"',
  );
  assert.equal(
    redactLogText("Key (email)=(anna@example.org) already exists", {}),
    "Key (email)=([e-mail]) already exists",
  );
  assert.equal(
    redactLogText("open https://example.test/seite", env),
    "open https://example.test/seite",
    "public values stay readable",
  );
});

test("an error is described with name, message, stack and its causes", () => {
  const error = new TypeError("outer anna@example.org", {
    cause: new RangeError("inner auth-secret-value-123", { cause: "root" }),
  });
  const entry = describeError(error, env);
  assert.equal(entry.name, "TypeError");
  assert.equal(entry.message, "outer [e-mail]");
  assert.match(entry.stack || "", /error-log\.test\.ts/);
  assert.doesNotMatch(entry.stack || "", /anna@example\.org/);
  assert.deepEqual(entry.causes, [
    { name: "RangeError", message: "inner [geheim]" },
    { name: "UnknownError", message: "root" },
  ]);
  assert.deepEqual(describeError({ code: 7 }, env), { name: "UnknownError", message: '{"code":7}' });
  const loop = new Error("a");
  loop.cause = loop;
  assert.equal(describeError(loop, env).causes, undefined, "a circular cause ends the chain");
});

test("long messages and stacks are cut", () => {
  const error = new Error("x".repeat(5000));
  error.stack = `Error: x\n${"    at frame (file.ts:1:1)\n".repeat(500)}`;
  const entry = describeError(error, env);
  assert.ok(entry.message.length < 1100 && entry.message.endsWith("[gekürzt]"));
  assert.ok((entry.stack || "").length < 4100 && (entry.stack || "").endsWith("[gekürzt]"));
});

test("the log block carries tag, context, frames and causes", () => {
  const error = new Error("failed", { cause: new Error("database down") });
  const text = formatErrorLog(
    "ws-api:1a2b3c4d",
    error,
    { method: "POST", path: "/api/contact", skipped: undefined },
    env,
  );
  const lines = text.split("\n");
  assert.equal(lines[0], "[ws-api:1a2b3c4d] Error: failed (method=POST path=/api/contact)");
  assert.match(lines[1], /^\s+at /);
  assert.equal(lines.at(-1), "  Ursache: Error: database down");
});

test("apiError logs the prepared error and answers with the reference only", () => {
  const http = readFileSync("src/lib/http.ts", "utf8");
  assert.match(http, /console\.error\(formatErrorLog\(`ws-api:\$\{reference\}`, ?error\)\);/);
  assert.match(
    http,
    /error: `Die Anfrage konnte gerade nicht verarbeitet werden\. Bitte versuchen Sie es erneut\. Fehlerkennung: \$\{reference\}`,\s*\},\s*500,/,
  );
  const hook = readFileSync("src/instrumentation.ts", "utf8");
  assert.match(hook, /export const onRequestError: Instrumentation\.onRequestError/);
  assert.match(hook, /request\.path\.split\(["']\?["']\)\[0\]/);
  assert.doesNotMatch(hook, /request\.headers/);
});
