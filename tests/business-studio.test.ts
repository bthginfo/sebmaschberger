import test from "node:test";
import assert from "node:assert/strict";
import { documentTotals } from "../src/lib/business/money";
import { documentDesignSchema, defaultDocumentDesign, brandedEmail, logoBytes } from "../src/lib/business/design";
import { initialBusinessSettings, storedBusinessSettings, businessSettingsInput } from "../src/lib/business/settings";
import { quoteCommerce, catalogRuleIssues } from "../src/lib/commerce/pricing";
import { limitedBody, BodyLimitError } from "../src/lib/business/request-body";
import seed from "./fixtures/starter-content.json";
import type { WebsiteContent } from "../src/lib/types";

test("net amounts use exact fractional quantities and one rounding per VAT group", () => {
  const t = documentTotals([
    { description: "A", quantity: 1, unitPriceCents: 3, taxRate: 19 },
    { description: "B", quantity: 1, unitPriceCents: 3, taxRate: 19 },
    { description: "C", quantity: 1.125, unitPriceCents: 100, taxRate: 7 },
  ]);
  assert.deepEqual([t.netCents, t.taxCents, t.totalCents], [119, 9, 128]);
});
test("gross end prices retain their exact paid total with mixed and zero VAT", () => {
  const t = documentTotals(
    [
      { description: "A", quantity: 2, unitPriceCents: 1190, taxRate: 19 },
      { description: "B", quantity: 1, unitPriceCents: 1070, taxRate: 7 },
      { description: "C", quantity: 1, unitPriceCents: 500, taxRate: 0 },
    ],
    "gross",
  );
  assert.deepEqual([t.netCents, t.taxCents, t.totalCents], [3500, 450, 3950]);
  for (const g of t.groups) assert.equal(g.netCents + g.taxCents, g.grossCents);
});
test("cent totals remain safe and reject invalid precision, NaN, negatives and overflow", () => {
  for (const patch of [
    { quantity: 1.0001 },
    { quantity: NaN },
    { quantity: 0 },
    { unitPriceCents: 0.1 },
    { unitPriceCents: -1 },
    { taxRate: 19.001 },
    { taxRate: 101 },
    { quantity: 1000000, unitPriceCents: Number.MAX_SAFE_INTEGER },
  ])
    assert.throws(() =>
      documentTotals([{ description: "A", quantity: 1, unitPriceCents: 100, taxRate: 19, ...patch }]),
    );
  for (let i = 1; i < 300; i++) {
    const t = documentTotals(
      [
        { description: "A", quantity: (i % 17) + 1, unitPriceCents: i * 997, taxRate: [0, 7, 19][i % 3] },
        { description: "B", quantity: 2, unitPriceCents: i, taxRate: 19 },
      ],
      "gross",
    );
    assert.equal(t.netCents + t.taxCents, t.totalCents);
    assert.equal(t.totalCents, ((i % 17) + 1) * i * 997 + 2 * i);
  }
});
test("designs normalize site colors, enforce readable text and reject executable logos", () => {
  assert.equal(defaultDocumentDesign("Test", "#abc").accent, "#aabbcc");
  assert(documentDesignSchema.safeParse(defaultDocumentDesign("Test", "invalid")).success);
  assert(!documentDesignSchema.safeParse({ ...defaultDocumentDesign(), ink: "#ffffff" }).success);
  assert(
    !documentDesignSchema.safeParse({ ...defaultDocumentDesign(), logoDataUrl: "data:image/svg+xml,<svg/>" }).success,
  );
  assert.throws(() => logoBytes({ logoDataUrl: "data:image/png;base64,not-a-logo" }));
});
test("email HTML escapes all editable content and refuses executable links", () => {
  const html = brandedEmail({
    subject: "<script>",
    heading: "<img onerror=bad>",
    body: "<script>alert(1)</script>",
    footer: "<a href=x>",
    preheader: "preview",
    actionUrl: "https://example.test/order?x=1&y=2",
    design: defaultDocumentDesign(),
  });
  assert(!html.includes("<script>"));
  assert(html.includes("&lt;script&gt;"));
  assert(html.includes("x=1&amp;y=2"));
  assert(html.includes("mso-hide:all"));
  for (const url of ["javascript:alert(1)", "https://user:pw@example.test"])
    assert.throws(() =>
      brandedEmail({ subject: "Test", heading: "Test", body: "Test", actionUrl: url, design: defaultDocumentDesign() }),
    );
});
test("saved business settings accept their revision and reject stale/unreadable configuration", () => {
  const s = initialBusinessSettings((seed as WebsiteContent).config);
  assert.deepEqual(storedBusinessSettings({ ...s, revision: 3 }), { ...s, revision: 3 });
  assert.throws(() => storedBusinessSettings({ ...s, revision: -1 }));
  const { revision, ...input } = s;
  assert(!businessSettingsInput.safeParse({ ...input, invoiceEnabled: true }).success);
  assert(
    !businessSettingsInput.safeParse({ ...input, profile: { ...s.profile, iban: "DE88 3704 0044 0532 0130 00" } })
      .success,
  );
});
function shop() {
  return {
    enabled: true,
    currency: "EUR" as const,
    shippingCents: 490,
    products: [
      {
        id: "a",
        slug: "a",
        title: "Produkt",
        description: "",
        kind: "physical" as const,
        priceCents: 1190,
        active: true,
        taxRuleId: "vat19",
        groupId: "goods",
      },
    ],
    productGroups: [{ id: "goods", name: "Produkte" }],
    taxRules: [
      { id: "vat19", name: "Standard", rate: 19 },
      { id: "vat7", name: "Ermäßigt", rate: 7 },
    ],
    shippingZones: [
      {
        id: "de",
        name: "Deutschland",
        countries: ["DE"],
        shippingCents: 595,
        freeAboveCents: 2380,
        taxRuleId: "vat19",
        active: true,
      },
      { id: "at", name: "Österreich", countries: ["AT"], shippingCents: 1070, taxRuleId: "vat7", active: true },
    ],
  };
}
test("country zones, gross shipping VAT and inclusive free threshold agree with the final total", () => {
  const c = shop();
  assert.equal(catalogRuleIssues(c).length, 0);
  const one = quoteCommerce(c, [{ productId: "a", quantity: 1 }], "DE");
  assert.deepEqual(
    [one.subtotalCents, one.shippingCents, one.netCents, one.taxCents, one.totalCents],
    [1190, 595, 1500, 285, 1785],
  );
  assert.equal(quoteCommerce(c, [{ productId: "a", quantity: 2 }], "DE").shippingCents, 0);
  const at = quoteCommerce(c, [{ productId: "a", quantity: 1 }], "AT");
  assert.equal(at.taxGroups?.length, 2);
  for (const country of [undefined, "CH"])
    assert.throws(() => quoteCommerce(c, [{ productId: "a", quantity: 1 }], country));
});
test("invalid groups, missing tax profiles and overlapping delivery countries block the draft", () => {
  const c = shop();
  c.shippingZones[1].countries = ["DE"];
  c.products[0].taxRuleId = "missing";
  c.products[0].groupId = "missing";
  assert(catalogRuleIssues(c).length >= 3);
  assert.throws(() => quoteCommerce(c, [{ productId: "a", quantity: 1 }], "DE"));
});
test("digital products and services do not acquire physical shipping charges", () => {
  const c = shop();
  c.products[0].kind = "digital" as any;
  assert.equal(quoteCommerce(c, [{ productId: "a", quantity: 1 }]).shippingCents, 0);
  c.products[0].kind = "service" as any;
  assert.equal(quoteCommerce(c, [{ productId: "a", quantity: 1 }]).shippingCents, 0);
});
test("chunked bodies are limited by actual UTF-8 bytes without trusting Content-Length", async () => {
  const body = (chunks: string[]) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        chunks.forEach(s => c.enqueue(new TextEncoder().encode(s)));
        c.close();
      },
    });
  const a = new Request("https://example.test", {
    method: "POST",
    body: body(["123", "456"]),
    duplex: "half",
  } as RequestInit);
  await assert.rejects(limitedBody(a, 5), BodyLimitError);
  const b = new Request("https://example.test", { method: "POST", body: "äö" });
  assert.equal((await limitedBody(b, 4)).length, 4);
  const c = new Request("https://example.test", {
    method: "POST",
    headers: { "content-length": "1" },
    body: body(["abcdef"]),
    duplex: "half",
  } as RequestInit);
  await assert.rejects(limitedBody(c, 5), BodyLimitError);
});
