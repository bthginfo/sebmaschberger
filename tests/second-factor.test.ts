import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { base32Encode, matchTotp, totpCode, totpStep } from "../src/lib/totp";

// The optional second sign-in step of the CMS, tested through the real admin routes: codes follow RFC 6238, a code works
// once, recovery codes are single-use, and wrong codes stay bounded per account.

// See club-login-limits.test.ts: "server-only" and next/headers resolve to stand-ins, data lives in a temporary directory.
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-second-factor-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
writeFileSync(
  path.join(root, "next-headers.cjs"),
  "const jar=new Map();exports.cookies=async()=>({get:name=>jar.has(name)?{name,value:jar.get(name)}:undefined,has:name=>jar.has(name),set:(name,value)=>{jar.set(name,value);},delete:name=>{jar.delete(name);}});exports.headers=async()=>new Headers();",
);
const nextHeaders = pathToFileURL(path.join(root, "next-headers.cjs")).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "server-only"
      ? { url: serverOnly, shortCircuit: true }
      : specifier === "next/headers"
        ? { url: nextHeaders, shortCircuit: true }
        : next(specifier, context),
});
process.chdir(root);
process.env.AUTH_SECRET = "test-secret-for-the-second-factor-0123456789";

type AdminRoute = typeof import("../src/app/api/admin/[...action]/route");
type Db = typeof import("../src/lib/db");
let route: AdminRoute, db: Db;
const owner = "inhaber-passwort-1";
const lena = { login: "lena", password: "lena-passwort-1" };
let network = 0;

before(async () => {
  db = await import("../src/lib/db");
  const { hashPassword } = await import("../src/lib/security");
  await db.getState();
  await db.setRecord("auth", "admin", {
    hash: await hashPassword(owner),
    version: randomUUID(),
    changedAt: new Date().toISOString(),
  });
  await db.setRecord("staff-accounts", lena.login, {
    login: lena.login,
    name: "Lena",
    role: "editor",
    enabled: true,
    hash: await hashPassword(lena.password),
    version: randomUUID(),
    changedAt: new Date().toISOString(),
  });
  route = await import("../src/app/api/admin/[...action]/route");
});

// Every call comes from its own network unless one is given, so only the limits a test is about come into play.
async function call(method: "GET" | "POST", action: string, body?: unknown, from = `198.51.100.${++network}`) {
  const request = new Request("http://localhost/api/admin/" + action, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { origin: "http://localhost", "content-type": "application/json", "x-vercel-forwarded-for": from },
  });
  const response = await route[method](request);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}
const login = (password: string, account?: string, code?: string, from?: string) =>
  call("POST", "login", { password, ...(account ? { login: account } : {}), ...(code ? { code } : {}) }, from);

/** Signs the account in and switches the second step on; returns the app secret, the step used and the recovery codes. */
async function enable(password: string, account?: string) {
  assert.equal((await login(password, account)).body.ok, true);
  assert.equal((await call("POST", "second-factor/setup", { currentPassword: "falsch" })).status, 400);
  const setup = await call("POST", "second-factor/setup", { currentPassword: password });
  assert.equal(setup.status, 200);
  const secret = String(setup.body.secret);
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.match(String(setup.body.qr), /^<svg /);
  assert.equal((await call("GET", "second-factor")).body.enabled, false, "not active before a code confirmed the app");
  assert.equal(
    (
      await call("POST", "second-factor/enable", {
        code: "000000" === totpCode(secret, totpStep()) ? "000001" : "000000",
      })
    ).status,
    400,
  );
  const step = totpStep();
  const enabled = await call("POST", "second-factor/enable", { code: totpCode(secret, step) });
  assert.equal(enabled.status, 200);
  const recovery = enabled.body.recoveryCodes as string[];
  assert.equal(recovery.length, 10);
  assert.deepEqual(
    (await call("GET", "second-factor")).body.recoveryCodes,
    10,
    "the session continues after switching on",
  );
  return { secret, step, recovery };
}

test("codes follow RFC 6238 and are refused once used", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  assert.equal(totpCode(secret, Math.floor(59 / 30)), "287082");
  assert.equal(totpCode(secret, Math.floor(1111111109 / 30)), "081804");
  assert.equal(totpCode(secret, Math.floor(1234567890 / 30)), "005924");
  const now = 1234567890_000,
    step = totpStep(now);
  assert.equal(matchTotp(secret, "005 924", now), step);
  assert.equal(matchTotp(secret, totpCode(secret, step - 1), now), step - 1, "one step of clock drift");
  assert.equal(matchTotp(secret, totpCode(secret, step - 2), now), null);
  assert.equal(matchTotp(secret, "005924", now, step), null, "used before");
  assert.equal(matchTotp(secret, "abcdef", now), null);
});

test("the owner signs in with password and code, each code once, recovery codes once", async () => {
  const { secret, step, recovery } = await enable(owner);
  const stored = JSON.stringify(await db.getRecord("auth", "admin"));
  assert.ok(
    !stored.includes(secret) && !recovery.some(code => stored.includes(code)),
    "secret and recovery codes are not stored readable",
  );

  const first = await login(owner);
  assert.deepEqual([first.status, first.body.ok, first.body.secondFactor], [200, false, true]);
  assert.equal(
    (await login("falsch", undefined, totpCode(secret, step + 1))).status,
    401,
    "a code does not replace the password",
  );
  assert.equal(
    (await login(owner, undefined, totpCode(secret, step))).status,
    401,
    "the code that confirmed the setup is used up",
  );
  assert.equal((await login(owner, undefined, totpCode(secret, step + 1))).body.ok, true);
  assert.equal(
    (await login(owner, undefined, totpCode(secret, step + 1))).status,
    401,
    "no second sign-in with the same code",
  );

  assert.equal((await login(owner, undefined, recovery[0].toUpperCase())).body.ok, true);
  assert.equal((await login(owner, undefined, recovery[0])).status, 401);
  assert.equal((await call("GET", "second-factor")).body.recoveryCodes, 9);

  const renewed = await call("POST", "second-factor/recovery", { currentPassword: owner, code: recovery[1] });
  assert.equal((renewed.body.recoveryCodes as string[]).length, 10);
  assert.equal((await login(owner, undefined, recovery[2])).status, 401, "old recovery codes end with new ones");
  const fresh = renewed.body.recoveryCodes as string[];

  assert.equal((await call("POST", "second-factor/disable", { currentPassword: owner, code: "123456" })).status, 400);
  assert.equal(
    (await call("POST", "second-factor/disable", { currentPassword: "falsch", code: fresh[0] })).status,
    400,
  );
  assert.equal((await call("POST", "second-factor/disable", { currentPassword: owner, code: fresh[0] })).status, 200);
  assert.equal((await call("GET", "second-factor")).body.enabled, false);
  assert.equal((await login(owner)).body.ok, true);
});

test("wrong codes are bounded per account across networks, and a reset by the owner is the way back", async () => {
  const { recovery } = await enable(lena.password, lena.login);
  for (const from of ["203.0.113.1", "203.0.113.2"]) {
    for (let attempt = 0; attempt < 5; attempt++)
      assert.equal((await login(lena.password, lena.login, "00000" + attempt, from)).status, 401);
    assert.equal(
      (await login(lena.password, lena.login, recovery[0], from)).status,
      429,
      "this network is done with the account",
    );
  }
  assert.equal(
    (await login(lena.password, lena.login, recovery[0])).status,
    429,
    "ten wrong codes pause the second step everywhere",
  );
  assert.equal((await login(owner)).body.ok, true, "other accounts are not affected");

  const account = await db.getRecord<{ version: string }>("staff-accounts", lena.login);
  const team = await import("../src/app/api/admin/team/route");
  const reset = await team.PATCH(
    new Request("http://localhost/api/admin/team", {
      method: "PATCH",
      body: JSON.stringify({ login: lena.login, version: account!.version, action: "reset" }),
      headers: {
        origin: "http://localhost",
        "content-type": "application/json",
        "x-vercel-forwarded-for": "198.51.100.250",
      },
    }),
  );
  const result = (await reset.json()) as { password: string; account: Record<string, unknown> };
  assert.equal(reset.status, 200);
  assert.ok(!("totp" in result.account) && !("hash" in result.account));
  assert.equal((await login(result.password, lena.login)).body.ok, true, "the new password signs in without a code");
});
