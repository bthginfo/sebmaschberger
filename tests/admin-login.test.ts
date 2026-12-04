import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";

test("sign-in accepts fields a password manager filled before the page was interactive", () => {
  const login = readFileSync("src/components/admin/admin-login.tsx", "utf8");
  assert.match(login, /const form = new FormData\(event\.currentTarget\);/);
  assert.match(login, /const value = String\(form\.get\('password'\) \|\| password\), user = String\(form\.get\('username'\) \|\| login\)\.trim\(\);/);
  assert.match(login, /body: JSON\.stringify\(\{ password: value, login: team \? user : undefined \}\)/);
  assert.match(login, /<Button type="submit" variant="primary" busy=\{busy\}>/, "the button is not held disabled until React sees typing");
  for (const text of ["Bitte geben Sie Ihr Passwort ein.", "Bitte geben Sie Ihren Benutzernamen ein.", "Inhaber-Zugang", "Team-Zugang"]) assert.ok(Object.hasOwn(adminCoreEnglish, text), text);
  assert.match(readFileSync("src/components/admin/admin-app.tsx", "utf8"), /<span className="cms-avatar" role="img" aria-label=\{owner \? adminText\("Inhaber-Zugang"\) : adminText\("Team-Zugang"\)\}>/);
});
