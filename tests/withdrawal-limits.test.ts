import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Withdrawal limits, tested through the real route: the declaration is always received, the limit per recipient only
// holds back the receipt mail (staff can send it again from the inbox), and the limit per network still bounds abuse.

// Server modules import "server-only" (an empty module on the Next.js server) and cache through next/cache, which needs
// a Next.js server. The test resolves both to stand-ins, replaces the mail module with one that records receipts, and
// keeps its data in an empty temporary directory, never in the project's .data store.
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
const root = mkdtempSync(path.join(tmpdir(), "ws-withdrawal-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
const stub = (name: string, source: string) => {
  writeFileSync(path.join(root, name), source);
  return pathToFileURL(path.join(root, name)).href;
};
const nextCache = stub(
  "next-cache.cjs",
  "exports.unstable_cache=fn=>fn;exports.revalidateTag=()=>{};exports.revalidatePath=()=>{};",
);
const mail = stub(
  "mail.cjs",
  'const sent=globalThis.__withdrawalReceipts=[];exports.sendWithdrawalReceipt=async inquiry=>{sent.push({to:inquiry.email,id:inquiry.id});return "sent";};',
);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: serverOnly, shortCircuit: true };
    if (specifier === "next/cache") return { url: nextCache, shortCircuit: true };
    const resolved = next(specifier, context);
    return resolved.url.endsWith("/src/lib/mail.ts") ? { url: mail, shortCircuit: true } : resolved;
  },
});
process.chdir(root);

type Receipt = { id: string; receivedAt: string; confirmation: string; delivery: string };
const sent = () =>
  (globalThis as unknown as { __withdrawalReceipts: { to: string; id: string }[] }).__withdrawalReceipts;
let route: typeof import("../src/app/api/commerce/withdrawal/route");

before(async () => {
  const db = await import("../src/lib/db");
  await db.getState();
  const file = path.join(root, ".data", "cms.json");
  const store = JSON.parse(readFileSync(file, "utf8"));
  store.state.published.config.modules = {
    ...store.state.published.config.modules,
    commerce: { enabled: true, consumerSales: true, currency: "EUR", shippingCents: 0, products: [] },
  };
  writeFileSync(file, JSON.stringify(store));
  route = await import("../src/app/api/commerce/withdrawal/route");
});

async function withdraw(network: string, email: string, requestId: string = randomUUID()) {
  const response = await route.POST(
    new Request("http://localhost/api/commerce/withdrawal", {
      method: "POST",
      body: JSON.stringify({ requestId, name: "Rosa Testperson", email, contract: "Bestellung A-42, Artikel 2" }),
      headers: { origin: "http://localhost", "content-type": "application/json", "x-vercel-forwarded-for": network },
    }),
  );
  return { status: response.status, body: (await response.json()) as Receipt & { error?: string } };
}
const stored = async (id: string) =>
  (await import("../src/lib/db")).getRecord<{ kind: string; emailStatus: string; email: string }>("inquiries", id);

test("a used-up receipt allowance never blocks the withdrawal itself", async () => {
  // Strangers send eight withdrawals in the customer's name from eight networks: each receipt goes out.
  for (let attempt = 0; attempt < 8; attempt++) {
    const { status, body } = await withdraw(`203.0.113.${attempt + 1}`, "kundin@example.org");
    assert.equal(status, 201);
    assert.equal(body.delivery, "sent");
  }
  assert.equal(sent().filter(mail => mail.to === "kundin@example.org").length, 8);
  // The customer's own withdrawal is received, stored and confirmed on screen; only the mail is held back.
  const { status, body } = await withdraw("198.51.100.1", "kundin@example.org");
  assert.equal(status, 201);
  assert.equal(body.delivery, "failed");
  assert.match(body.confirmation, /^Eingangsbestätigung für Ihren Widerruf\n/);
  assert(body.confirmation.includes("Bestellung A-42, Artikel 2") && body.confirmation.includes("Vorgang: " + body.id));
  assert.equal(sent().filter(mail => mail.to === "kundin@example.org").length, 8);
  const record = await stored(body.id);
  assert.equal(record?.kind, "withdrawal");
  assert.equal(record?.emailStatus, "failed");
  // Staff send the receipt again from the inbox (the action behind "Bestätigung erneut senden").
  const { deliverWithdrawalReceipt } = await import("../src/lib/commerce/withdrawal-service");
  assert.equal((await deliverWithdrawalReceipt(body.id)).emailStatus, "sent");
  assert.deepEqual(sent().at(-1), { to: "kundin@example.org", id: body.id });
  assert.equal((await stored(body.id))?.emailStatus, "sent");
});

test("a normal withdrawal is stored and its receipt sent once", async () => {
  const requestId = randomUUID();
  const first = await withdraw("198.51.100.2", "kunde@example.org", requestId);
  assert.equal(first.status, 201);
  assert.equal(first.body.delivery, "sent");
  assert.equal(first.body.id, "widerruf-" + requestId);
  assert.equal((await stored(first.body.id))?.emailStatus, "sent");
  // Sending the same form again (a double click or a retry) neither stores a second withdrawal nor sends a second mail.
  const again = await withdraw("198.51.100.2", "kunde@example.org", requestId);
  assert.equal(again.status, 201);
  assert.equal(again.body.confirmation, first.body.confirmation);
  assert.equal(sent().filter(mail => mail.to === "kunde@example.org").length, 1);
});

test("the limit per network still bounds abuse", async () => {
  for (let attempt = 0; attempt < 5; attempt++)
    assert.equal((await withdraw("203.0.113.50", `person-${attempt}@example.net`)).status, 201);
  const requestId = randomUUID();
  assert.equal((await withdraw("203.0.113.50", "person-x@example.net", requestId)).status, 429);
  assert.equal(await stored("widerruf-" + requestId), null);
});
