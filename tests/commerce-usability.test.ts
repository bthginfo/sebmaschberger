import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { typedCartQuantity } from "../src/lib/commerce/cart-quantity";
import { formatBusinessNumber, parseBusinessNumber } from "../src/lib/business/number-input";
import { commerceMessage, commerceProductIssues } from "../src/components/admin/commerce-admin-model";
import { catalogRuleIssues } from "../src/lib/commerce/pricing";
import { commerceStatusLabel } from "../src/lib/commerce/contracts";
import { proposalChange, proposalStatusLabels } from "../src/lib/proposals/model";
import { businessSettingsInput, businessSettingsMessage, initialBusinessSettings } from "../src/lib/business/settings";
import { activityLabels } from "../src/lib/team/model";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { interpolateAdminMessage, type AdminTranslator } from "../src/lib/admin-i18n/locale";
import type { CommerceProduct, SiteModules, WebsiteContent } from "../src/lib/types";
import seed from "./fixtures/starter-content.json";

const read = (path: string) => readFileSync(path, "utf8");
const english = (message: string) =>
  Object.hasOwn(adminCoreEnglish, message)
    ? adminCoreEnglish[message]
    : Object.hasOwn(adminModuleEnglish, message)
      ? adminModuleEnglish[message]
      : undefined;
/** Translates like the English workspace and fails on a sentence that would silently stay German. */
const strict: AdminTranslator = (message, values) => {
  const text = english(message);
  assert(text, `English text for "${message}"`);
  return interpolateAdminMessage(text, values);
};

test("clearing the basket quantity to type a new one never counts as a quantity", () => {
  for (const typing of ["", " ", "0", "00", "-2", "1,5", "1.5", "abc", "1e2", "1000"])
    assert.equal(typedCartQuantity(typing), null, JSON.stringify(typing));
  assert.equal(typedCartQuantity("1"), 1);
  assert.equal(typedCartQuantity(" 12 "), 12);
  assert.equal(typedCartQuantity("020"), 20);
  const storefront = read("src/components/creator/commerce-storefront.tsx");
  assert.doesNotMatch(
    storefront,
    /quantity\([^)]*Number\(event\.target\.value\)/,
    "an emptied field reads as 0 and would drop the line",
  );
  assert.match(storefront, /typedCartQuantity\(event\.target\.value\)/);
  assert.match(storefront, /onClick=\{\(\) => quantity\(line\.productId, line\.variant, 0\)\}/, "Entfernen removes");
});

test("the storefront keeps the site's text colour and gives its buttons their own ink", () => {
  const storefront = read("src/components/creator/commerce-storefront.tsx"),
    css = read("src/components/creator/commerce.module.css");
  assert.doesNotMatch(storefront, /"--ws-ink":/, "--ws-ink is the page's text colour; overriding it turns copy white");
  assert.equal(storefront.match(/"--shop-button-ink": buttonInk\(/g)?.length, 3);
  assert.match(css, /\.store button \{[^}]*color: var\(--shop-button-ink, var\(--ws-ink, #142b27\)\);/);
  assert.match(css, /\.store \{[^}]*color: var\(--ws-palette-text, var\(--ws-ink, #142b27\)\);/);
  assert.match(
    css,
    /\.actions button \+ button \{[^}]*background: transparent;[^}]*color: inherit;/,
    "a transparent button takes the surrounding text colour, not the ink meant for the accent fill",
  );
  assert.match(css, /\.cart li \.remove \{[^}]*min-height: 44px;/);
});

test("amount fields read German grouping, keep cents exact and never clamp", () => {
  const money = { money: true, min: 0, max: 99999999 };
  assert.equal(parseBusinessNumber("4.250,50", money), 425050);
  assert.equal(parseBusinessNumber("4.250", money), 425000);
  assert.equal(parseBusinessNumber("1.234.567,89 €", money), Number.NaN, "above the permitted maximum");
  assert.equal(parseBusinessNumber("999.999,99", money), 99999999);
  assert.equal(parseBusinessNumber("19,99", money), 1999);
  assert.equal(parseBusinessNumber("19.99", money), 1999);
  assert.equal(parseBusinessNumber("0,07", money), 7);
  assert.equal(parseBusinessNumber("1,1", money), 110);
  assert.equal(parseBusinessNumber("12 €", money), 1200);
  assert.equal(parseBusinessNumber("0", money), 0);
  for (const typed of ["abc", "1,234", "1.23.4", "-5", "1,2,3", "4.25,50", "1e3"])
    assert(Number.isNaN(parseBusinessNumber(typed, money)), typed);
  assert.equal(parseBusinessNumber("12,", money), 1200, "a comma still being typed is not an error");
  assert(Number.isNaN(parseBusinessNumber("", money)), "a required amount may not be empty");
  assert.equal(parseBusinessNumber("  ", { ...money, optional: true }), undefined);
  assert(Number.isNaN(parseBusinessNumber("0,49", { money: true, min: 50 })), "below the minimum is not raised");
  assert(Number.isNaN(parseBusinessNumber("19,555", { max: 100 })), "a rate has at most two decimals");
  assert.equal(parseBusinessNumber("7,5", { max: 100 }), 7.5);
  assert.equal(formatBusinessNumber(1250, true), "12,50");
  assert.equal(formatBusinessNumber(1000, true), "10,00");
  assert.equal(formatBusinessNumber(7, true), "0,07");
  assert.equal(formatBusinessNumber(7.5), "7,5");
  assert.equal(formatBusinessNumber(undefined, true), "");
  assert.equal(formatBusinessNumber(Number.NaN, true), "");
  for (const cents of [0, 1, 50, 199, 1999, 425050, 99999999])
    assert.equal(parseBusinessNumber(formatBusinessNumber(cents, true), money), cents, "round trip " + cents);
  const input = read("src/components/admin/business-number-input.tsx");
  assert.match(input, /aria-invalid=\{invalid \|\| undefined\}/);
});

test("an English workspace has words for every shop state, setup check and catalogue message", () => {
  const manager = read("src/components/admin/commerce-manager.tsx"),
    engine = read("src/lib/commerce/engine.ts");
  const checks = engine.slice(engine.indexOf("const checks:"), engine.indexOf("const checkout = checks"));
  const sentences = [...checks.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)]
    .map(match => match[1])
    .filter(text => /^[A-ZÄÖÜ]/.test(text) && !/^[A-Z_]+$/.test(text));
  assert(sentences.length >= 35, "setup check labels and hints were found");
  for (const sentence of sentences) assert(english(sentence), `English text for "${sentence}"`);
  assert.equal(commerceMessage(strict, "3 aktive Produkte veröffentlicht."), "3 active products published.");
  for (const block of ["const mailLabels", "const checkLabels"]) {
    const start = manager.indexOf(block),
      labels = [...manager.slice(start, manager.indexOf("};", start)).matchAll(/: "([^"]+)"/g)].map(m => m[1]);
    assert(labels.length >= 4, block);
    for (const label of labels) assert(english(label), `English text for "${label}"`);
  }
  assert.match(manager, /\{t\(checkLabels\[check\.state\]\)\}/);
  assert.match(manager, /t\(mailLabels\[order\.mail\.status\] \?\? "Versandstatus prüfen"\)/);
  assert.match(manager, /t\(commerceStatusLabel\(order\)\)/);
  for (const order of [
    { status: "pending" },
    { status: "processing" },
    { status: "paid" },
    { status: "paid", refundedCents: 100 },
    { status: "expired" },
    { status: "failed" },
    { status: "refunded" },
  ] as const)
    strict(commerceStatusLabel(order));
  for (const status of Object.values(proposalStatusLabels)) strict(status);
  assert.match(read("src/components/admin/proposal-panel.tsx"), /t\(proposalStatusLabels\[proposal\.status\]\)/);
  strict(activityLabels["shop.reopen"]);

  const product = (patch: Partial<CommerceProduct>): CommerceProduct => ({
    id: "a",
    slug: "a",
    title: "Becher",
    description: "",
    kind: "physical",
    priceCents: 1500,
    active: true,
    ...patch,
  });
  const fieldIssues = commerceProductIssues([
    product({ title: " ", slug: "Kein Slug", priceCents: 10, variants: ["M", "M"], stock: 1.5 }),
    product({ id: "b", slug: "doppelt" }),
    product({ id: "c", slug: "doppelt" }),
  ]);
  const messages = Object.values(fieldIssues).flatMap(fields => Object.values(fields));
  assert.equal(new Set(messages).size, 6);
  for (const message of messages) strict(message);

  const config: NonNullable<SiteModules["commerce"]> = {
    enabled: true,
    currency: "EUR",
    shippingCents: 490,
    products: [
      product({ groupId: "gone" }),
      product({ id: "b", slug: "b", title: "Kurs", kind: "physical", taxRuleId: "gone" }),
    ],
    productGroups: [{ id: "g", name: " " }],
    taxRules: [{ id: "t", name: "Regel", rate: 19.555 }],
    shippingZones: [
      { id: "z1", name: "", countries: [], shippingCents: -1, freeAboveCents: -5, active: true },
      { id: "z2", name: "Alpen", countries: ["AT", "XX"], shippingCents: 500, active: true },
      { id: "z3", name: "Doppelt", countries: ["AT"], shippingCents: 0, active: true, taxRuleId: "t" },
    ],
  };
  const issues = catalogRuleIssues(config);
  assert(issues.length >= 9, "the fixture triggers the catalogue checks: " + issues.length);
  for (const issue of issues) {
    const translated = commerceMessage(strict, issue);
    assert.doesNotMatch(translated, /\{0\}/, issue);
  }
  assert.equal(
    commerceMessage(strict, "Bitte eine Steuerregel für „Kurs“ wählen."),
    "Please choose a tax rule for “Kurs”.",
  );
  const noShipping = catalogRuleIssues({ ...config, shippingZones: [], taxRules: [{ id: "t", name: "R", rate: 19 }] });
  for (const issue of noShipping) commerceMessage(strict, issue);

  const rules = read("src/components/admin/commerce-rules.tsx");
  assert.doesNotMatch(rules, /window\.confirm\(\s*"/, "confirmations go through the dictionary");
  assert.doesNotMatch(rules, /\.rate\} %/, "a half-typed rate must not render as NaN %");
  assert.doesNotMatch(manager, /rule\.rate\} %/);
  for (const text of [...rules.matchAll(/window\.confirm\(\s*t\(\s*"([^"]+)"/g)].map(m => m[1])) strict(text);
});

test("order details explain the total, and removing or shipping by mistake can be taken back", () => {
  const manager = read("src/components/admin/commerce-manager.tsx"),
    route = read("src/app/api/admin/commerce/route.ts");
  for (const part of ["order.subtotalCents", "order.shippingCents", "order.taxGroups", "order.documentNumber"])
    assert(manager.includes(part), part + " is shown with the order");
  assert.match(manager, /<code>\{order\.id\}<\/code>/, "the full order number can be read and copied");
  assert.match(manager, /action\(order, "reopen"\)/);
  assert.match(manager, /setRemovedProduct\(\{ product: p, index: config\.products\.indexOf\(p\) \}\)/);
  assert.match(route, /action: z\.enum\(\["fulfill", "reopen", "retry-mail"\]\)/);
  const post = route.slice(route.indexOf("export const POST"), route.indexOf("export const PUT"));
  assert(post.indexOf("sameOrigin(request)") < post.indexOf("reopenOrder("), "origin is checked first");
  assert(post.indexOf('requireAdmin(["owner", "shop"])') < post.indexOf("reopenOrder("), "session is checked first");
  assert.equal(
    manager.match(/shippingInvalid \|\| ruleIssues\.length > 0\}/g)?.length,
    2,
    "both save buttons wait for valid tax and shipping rules",
  );
});

test("a proposal with an unusable price is refused with a sentence about the price", () => {
  const base = { action: "issue", inquiryId: "41512952-0b18-44c0-ba9d-7fedadd9f017", revision: 0 };
  const details = { kind: "offer", title: "Relaunch", description: "Konzept, Design und Umsetzung.", validDays: 7 };
  const message = (proposal: Record<string, unknown>) => {
    const result = proposalChange.safeParse({ ...base, proposal });
    return result.success ? "" : result.error.issues[0].message;
  };
  for (const priceCents of [null, undefined, "abc", 12.5, -1, 100000000])
    assert.match(
      message({ ...details, priceCents }),
      /Gesamtpreis zwischen 0,00 € und 999\.999,99 €/,
      String(priceCents),
    );
  assert.equal(message({ ...details, priceCents: 0 }), "");
  assert.equal(message({ ...details, priceCents: 99999999 }), "");
  assert.match(message({ ...details, priceCents: 100, title: "A" }), /Titel mit mindestens 3 Zeichen/);
  assert.match(message({ ...details, priceCents: 100, description: "kurz" }), /mindestens 10 Zeichen/);
  assert.match(
    message({ ...details, kind: "appointment", time: "2026-12-20T10:30", minutes: 5 }),
    /Dauer zwischen 15 und 240 Minuten/,
  );
  const panel = read("src/components/admin/proposal-panel.tsx");
  assert.match(panel, /disabled=\{kind === "offer" && !priceReady\}/, "NaN from a mistyped price keeps the button off");
  assert.match(panel, /proposal\.priceCents !== undefined/, "the panel shows what was offered, not only its title");
  assert.match(panel, /Der Link wird nur jetzt angezeigt/);
  const decision = read("src/components/site/proposal-decision.tsx");
  assert.match(decision, /onClick=\{\(\) => setIntent\("accept"\)\}/, "the first tap only asks");
  assert.match(decision, /onClick=\{\(\) => setIntent\("decline"\)\}/);
  assert.match(decision, /onClick=\{\(\) => decide\(intent\)\}/, "the second tap sends the reply");
});

test("a rejected template form names the field that has to be corrected", () => {
  const settings = initialBusinessSettings((seed as WebsiteContent).config);
  const { revision: _revision, ...input } = settings;
  const message = (patch: (value: typeof input) => void) => {
    const value = structuredClone(input);
    patch(value);
    const result = businessSettingsInput.safeParse(value);
    return result.success ? "" : businessSettingsMessage(result.error);
  };
  assert.equal(
    message(() => {}),
    "",
  );
  assert.match(
    message(value => (value.design.logoWidth = 20)),
    /^Logobreite: /,
  );
  assert.match(
    message(value => (value.design.brandName = " ")),
    /^Markenname: /,
  );
  assert.match(
    message(value => (value.profile.email = "kein-at")),
    /^E-Mail-Adresse: /,
  );
  assert.match(
    message(value => (value.templates.orderSubject = "Zeile\nzwei")),
    /^Der Betreff darf keine Zeilenumbrüche/,
  );
  assert.equal(
    message(value => (value.profile.iban = "DE00123")),
    "Bitte eine gültige IBAN eingeben.",
  );
  assert.equal(
    message(value => {
      value.design.ink = "#ffffff";
      value.design.paper = "#ffffff";
    }),
    "Text und Papier brauchen einen höheren Kontrast.",
  );
  assert.match(read("src/lib/business/service.ts"), /throw new AppError\(businessSettingsMessage\(result\.error\)\)/);
  assert.match(read("src/lib/business/pdf.ts"), /day: "2-digit",\s+month: "2-digit",\s+year: "numeric"/);
});
