import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Member sign-in limits, tested through the real club route: strangers must not be able to lock a member out, a correct
// password must never be refused because of someone else's attempts, and guessing stays bounded per network.

// Route modules import "server-only", which Next.js resolves to an empty module on the server, and keep the session in a
// cookie through next/headers, which only works inside a Next.js request. The test resolves both to stand-ins and keeps
// its data in an empty temporary directory, never in the project's .data store.
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-club-login-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
writeFileSync(
  path.join(root, "next-headers.cjs"),
  "const jar=new Map();exports.cookies=async()=>({get:name=>jar.has(name)?{name,value:jar.get(name)}:undefined,set:(name,value)=>{jar.set(name,value);},delete:name=>{jar.delete(name);}});exports.headers=async()=>new Headers();",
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

type ClubRoute = typeof import("../src/app/api/club/[...action]/route");
let route: ClubRoute;
const mila = { email: "mila@example.org", password: "mila-passwort-1" };
const jonas = { email: "jonas@example.org", password: "jonas-passwort-1" };

before(async () => {
  const db = await import("../src/lib/db");
  const { hashPassword } = await import("../src/lib/security");
  await db.getState();
  const file = path.join(root, ".data", "cms.json");
  const store = JSON.parse(readFileSync(file, "utf8"));
  store.state.draft.config.modules = { ...store.state.draft.config.modules, clubManagement: { enabled: true } };
  writeFileSync(file, JSON.stringify(store));
  const member = async (name: string, login: { email: string; password: string }) => ({
    id: randomUUID(),
    revision: 1,
    name,
    email: login.email,
    role: "member",
    status: "active",
    teamIds: [],
    position: "",
    jersey: null,
    bio: "",
    avatar: false,
    sessionVersion: randomUUID(),
    hash: await hashPassword(login.password),
  });
  await db.setRecord("club", "directory", {
    people: [await member("Mila", mila), await member("Jonas", jonas)],
    teams: [],
  });
  route = await import("../src/app/api/club/[...action]/route");
});

async function login(network: string, email: string, password: string): Promise<number> {
  const request = new Request("http://localhost/api/club/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
    headers: { origin: "http://localhost", "content-type": "application/json", "x-vercel-forwarded-for": network },
  });
  return (await route.POST(request, { params: Promise.resolve({ action: ["login"] }) })).status;
}

test("strangers on several networks cannot lock a member out", async () => {
  // 27 wrong passwords for one member from three networks, each up to its own limit: three times the former limit of nine
  // attempts per address, which locked the member out everywhere.
  for (const network of ["203.0.113.1", "203.0.113.2", "2001:db8:1:1::1"]) {
    for (let attempt = 0; attempt < 9; attempt++)
      assert.equal(await login(network, mila.email, `falsch-${attempt}`), 401, `${network} ${attempt}`);
    assert.equal(await login(network, mila.email, "noch-falscher"), 429, network);
  }
  assert.equal(await login("198.51.100.1", mila.email, mila.password), 200);
  assert.equal(await login("198.51.100.1", jonas.email, jonas.password), 200);
});

test("guessing is bounded per network, also across the addresses of one IPv6 network", async () => {
  for (let attempt = 0; attempt < 9; attempt++)
    assert.equal(await login(`2001:db8:2:2::${attempt + 1}`, mila.email, `falsch-${attempt}`), 401);
  assert.equal(await login("2001:db8:2:2::ff", mila.email, "noch-falscher"), 429);
  // The guessing network gets no further try, not even with the right password, so it cannot learn whether it was right.
  assert.equal(await login("2001:db8:2:2:aaaa::1", mila.email, mila.password), 429);
  // The member signs in from another network, and other members on the guessing network are not affected.
  assert.equal(await login("198.51.100.2", mila.email, mila.password), 200);
  assert.equal(await login("2001:db8:2:2::1", jonas.email, jonas.password), 200);
  // Every attempt also counts against the network, so made-up addresses do not get around the limit either.
  for (let attempt = 0; attempt < 18; attempt++)
    assert.equal(await login("203.0.113.40", `zufall-${attempt}@example.net`, "falsch"), 401);
  assert.equal(await login("203.0.113.40", "zufall-x@example.net", "falsch"), 429);
});

test("correct sign-ins never use up the allowance", async () => {
  // The club house shares one address: a member who mistyped several times still gets in, and repeated correct sign-ins
  // pass up to the limit of the network.
  for (let attempt = 0; attempt < 8; attempt++)
    assert.equal(await login("203.0.113.30", mila.email, `vertippt-${attempt}`), 401);
  for (let attempt = 0; attempt < 10; attempt++)
    assert.equal(await login("203.0.113.30", mila.email, mila.password), 200, `sign-in ${attempt}`);
});
