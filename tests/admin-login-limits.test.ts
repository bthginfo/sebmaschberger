import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// CMS sign-in limits, tested through the real admin route with the same rules as the club sign-in: strangers must not be
// able to lock the owner or a team member out, a correct password never uses up the allowance, and guessing one account
// stays bounded per network.

// See club-login-limits.test.ts: "server-only" and next/headers resolve to stand-ins, data lives in a temporary directory.
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-admin-login-"));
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

type AdminRoute = typeof import("../src/app/api/admin/[...action]/route");
let route: AdminRoute;
const owner = "inhaber-passwort-1";
const lena = { login: "lena", password: "lena-passwort-1" };

before(async () => {
  const db = await import("../src/lib/db");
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

async function login(network: string, password: string, account?: string): Promise<number> {
  const request = new Request("http://localhost/api/admin/login", {
    method: "POST",
    body: JSON.stringify({ password, ...(account ? { login: account } : {}) }),
    headers: { origin: "http://localhost", "content-type": "application/json", "x-vercel-forwarded-for": network },
  });
  return (await route.POST(request)).status;
}

test("strangers on several networks cannot lock the owner out", async () => {
  for (const network of ["203.0.113.1", "203.0.113.2", "2001:db8:1:1::1"]) {
    for (let attempt = 0; attempt < 5; attempt++)
      assert.equal(await login(network, `falsch-${attempt}`), 401, `${network} ${attempt}`);
    assert.equal(await login(network, "noch-falscher"), 429, network);
  }
  assert.equal(await login("198.51.100.1", owner), 200);
  assert.equal(await login("198.51.100.1", lena.password, lena.login), 200);
});

test("guessing one account is bounded per network and does not block other accounts", async () => {
  for (let attempt = 0; attempt < 5; attempt++)
    assert.equal(await login(`2001:db8:2:2::${attempt + 1}`, `falsch-${attempt}`, lena.login), 401);
  // The guessing network gets no further try on this account, not even with the right password.
  assert.equal(await login("2001:db8:2:2:aaaa::1", lena.password, lena.login), 429);
  assert.equal(await login("198.51.100.2", lena.password, lena.login), 200);
  // The owner on the guessing network is not affected.
  assert.equal(await login("2001:db8:2:2::1", owner), 200);
  // Logins that do not exist are limited like existing ones, and every attempt counts against the network.
  for (let attempt = 0; attempt < 5; attempt++)
    assert.equal(await login("203.0.113.40", "falsch", "gibt-es-nicht"), 401);
  assert.equal(await login("203.0.113.40", "falsch", "gibt-es-nicht"), 429);
  for (let attempt = 0; attempt < 12; attempt++)
    assert.equal(await login("203.0.113.40", "falsch", `zufall-${attempt}`), 401);
  assert.equal(await login("203.0.113.40", "falsch", "zufall-x"), 429);
});

test("correct sign-ins never use up the account allowance", async () => {
  for (let attempt = 0; attempt < 4; attempt++) assert.equal(await login("203.0.113.30", `vertippt-${attempt}`), 401);
  for (let attempt = 0; attempt < 10; attempt++)
    assert.equal(await login("203.0.113.30", owner), 200, `sign-in ${attempt}`);
});
