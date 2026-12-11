import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The form measures how long the visitor took (client-side, so clock skew does not matter); the server drops posts
// that arrive faster than a person can fill in the form, the same way as the honeypot.
test("the contact form sends its fill time and the server drops instant posts", () => {
  const form = readFileSync("src/components/site/contact-form.tsx", "utf8"),
    route = readFileSync("src/app/api/contact/route.ts", "utf8");
  assert.match(form, /elapsedMs: Date\.now\(\) - startedAt,/);
  assert.match(
    route,
    /typeof body\.elapsedMs === "number" &&\s+body\.elapsedMs >= 0 &&\s+body\.elapsedMs < 1500\s+\)\s+return json\(\{ ok: true \}\);/,
  );
  assert.ok(
    route.indexOf("body.elapsedMs < 1500") < route.indexOf("rateLimit(") || !route.includes("rateLimit("),
    "checked before any database work",
  );
});
