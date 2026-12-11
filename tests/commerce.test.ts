import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  applyPaymentEvent,
  emptyCommerceStore,
  priceCart,
  reserveOrder,
  verifyStripeSignature,
  validAccess,
  signAccess,
  type CommerceOrder,
} from "../src/lib/commerce/model";
const config = {
  enabled: true,
  currency: "EUR" as const,
  shippingCents: 490,
  freeShippingAboveCents: 5000,
  products: [
    {
      id: "shirt",
      slug: "shirt",
      title: "Shirt",
      description: "",
      kind: "physical" as const,
      priceCents: 3000,
      stock: 2,
      variants: ["M", "L"],
      active: true,
    },
    {
      id: "pack",
      slug: "pack",
      title: "Pack",
      description: "",
      kind: "digital" as const,
      priceCents: 1000,
      active: true,
    },
  ],
};
const order = (id: string, key = id): CommerceOrder => ({
  id,
  requestKey: key,
  requestDigest: "cart",
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
  status: "pending",
  items: [
    { productId: "shirt", variant: "M", quantity: 1, title: "Shirt", kind: "physical", unitPriceCents: 3000, stock: 2 },
  ],
  subtotalCents: 3000,
  shippingCents: 490,
  totalCents: 3490,
  currency: "EUR",
  fulfillment: "pending",
  mail: { status: "pending", kind: "paid", attempts: 0 },
  grants: [],
});
test("server catalog chooses prices, combines duplicate quantities and validates variants", () => {
  assert.equal(priceCart(config, [{ productId: "shirt", variant: "M", quantity: 1 }]).totalCents, 3490);
  assert.equal(priceCart(config, [{ productId: "pack", quantity: 1 }]).shippingCents, 0);
  assert.equal(priceCart(config, [{ productId: "shirt", variant: "M", quantity: 2 }]).shippingCents, 0);
  assert.throws(() => priceCart(config, [{ productId: "shirt", variant: "XL", quantity: 1 }]));
  assert.throws(() =>
    priceCart(config, [
      { productId: "shirt", variant: "M", quantity: 15 },
      { productId: "shirt", variant: "M", quantity: 15 },
    ]),
  );
  assert.throws(() => priceCart({ ...config, enabled: false }, [{ productId: "pack", quantity: 1 }]));
});
test("idempotency returns the original reservation and stock is shared across variants", () => {
  let state = reserveOrder(emptyCommerceStore(), order("a"));
  state = reserveOrder(state, order("ignored", "a"));
  assert.equal(state.orders.length, 1);
  state = reserveOrder(state, { ...order("b"), items: [{ ...order("b").items[0], variant: "L" }] });
  assert.throws(() => reserveOrder(state, order("c")));
  assert.throws(() => reserveOrder(state, { ...order("different", "a"), requestDigest: "different-cart" }));
});
test("delayed payment retains stock; duplicate paid/refund events never restore revoked grants", () => {
  let state = reserveOrder(emptyCommerceStore(), order("a"));
  state = applyPaymentEvent(state, { id: "processing", type: "processing", orderId: "a", sessionId: "cs_a" });
  assert.equal(state.orders[0].status, "processing");
  state = applyPaymentEvent(state, {
    id: "paid",
    type: "paid",
    orderId: "a",
    sessionId: "cs_a",
    amountCents: 3490,
    currency: "eur",
    grants: [{ id: "grant", productId: "pack", expiresAt: new Date(Date.now() + 10000).toISOString(), downloads: 0 }],
  });
  assert.equal(state.orders[0].grants.length, 1);
  assert.deepEqual(
    applyPaymentEvent(state, { id: "paid", type: "paid", orderId: "a", amountCents: 1, currency: "usd" }),
    state,
  );
  state = applyPaymentEvent(state, { id: "refund", type: "refunded", orderId: "a" });
  assert.equal(state.orders[0].grants.length, 0);
  state = applyPaymentEvent(state, {
    id: "late-paid",
    type: "paid",
    orderId: "a",
    sessionId: "cs_a",
    amountCents: 3490,
    currency: "eur",
  });
  assert.equal(state.orders[0].status, "refunded");
  assert.equal(state.orders[0].grants.length, 0);
});
test("wrong totals/session cannot unlock fulfillment", () => {
  const state = reserveOrder(emptyCommerceStore(), { ...order("a"), stripeSessionId: "cs_real" });
  assert.throws(() =>
    applyPaymentEvent(state, {
      id: "bad",
      type: "paid",
      orderId: "a",
      sessionId: "cs_real",
      amountCents: 1,
      currency: "eur",
    }),
  );
  assert.throws(() =>
    applyPaymentEvent(state, {
      id: "bad2",
      type: "paid",
      orderId: "a",
      sessionId: "cs_other",
      amountCents: 3490,
      currency: "eur",
    }),
  );
});
test("Stripe signature covers exact raw body, timestamp and supports rotated v1 signatures", () => {
  const secret = "whsec_test";
  const body = '{"payment":"paid"}';
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret)
    .update(timestamp + "." + body)
    .digest("hex");
  assert(verifyStripeSignature(body, `t=${timestamp},v1=${"0".repeat(64)},v1=${signature}`, secret));
  assert(!verifyStripeSignature(body + " ", `t=${timestamp},v1=${signature}`, secret));
  assert(!verifyStripeSignature(body, `t=${timestamp},v1=${signature}`, secret, Date.now() + 360000));
  assert(!verifyStripeSignature(body, "t=NaN,v1=" + signature, secret));
});
test("signed receipt/download capabilities reject altered resource identifiers", () => {
  const token = signAccess("order:a", "secret");
  assert(validAccess("order:a", token, "secret"));
  assert(!validAccess("order:b", token, "secret"));
  assert(!validAccess("order:a", token.slice(1), "secret"));
  assert(!validAccess("order:a", "\u00e4".repeat(43), "secret"));
});
