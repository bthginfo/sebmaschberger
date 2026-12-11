import type { SiteModules } from "../types";
import { documentTotals } from "../business/money";
export interface ProductGroup {
  id: string;
  name: string;
  description?: string;
}
export interface TaxRule {
  id: string;
  name: string;
  rate: number;
  note?: string;
}
export interface ShippingZone {
  id: string;
  name: string;
  countries: string[];
  shippingCents: number;
  freeAboveCents?: number;
  taxRuleId?: string;
  active: boolean;
}
export const DELIVERY_COUNTRIES: Record<string, string> = {
  DE: "Deutschland",
  AT: "Österreich",
  CH: "Schweiz",
  NL: "Niederlande",
  BE: "Belgien",
  LU: "Luxemburg",
  FR: "Frankreich",
  IT: "Italien",
  ES: "Spanien",
  PT: "Portugal",
  PL: "Polen",
  CZ: "Tschechien",
  SK: "Slowakei",
  DK: "Dänemark",
  SE: "Schweden",
  FI: "Finnland",
  NO: "Norwegen",
  IS: "Island",
  IE: "Irland",
  GB: "Vereinigtes Königreich",
  EE: "Estland",
  LV: "Lettland",
  LT: "Litauen",
  HU: "Ungarn",
  SI: "Slowenien",
  HR: "Kroatien",
  RO: "Rumänien",
  BG: "Bulgarien",
  GR: "Griechenland",
  CY: "Zypern",
  MT: "Malta",
  LI: "Liechtenstein",
  US: "USA",
  CA: "Kanada",
  AU: "Australien",
  NZ: "Neuseeland",
  JP: "Japan",
  SG: "Singapur",
  KR: "Südkorea",
  BR: "Brasilien",
  MX: "Mexiko",
  AE: "Vereinigte Arabische Emirate",
  ZA: "Südafrika",
  IL: "Israel",
  TR: "Türkei",
  IN: "Indien",
  TH: "Thailand",
  MY: "Malaysia",
  TW: "Taiwan",
  HK: "Hongkong",
};
export class PricingError extends Error {
  constructor(
    message: string,
    public code = "PRICE_INVALID",
  ) {
    super(message);
  }
}
export function quoteCommerce(
  config: NonNullable<SiteModules["commerce"]>,
  cart: { productId: string; variant?: string; quantity: number }[],
  country?: string,
) {
  const rules = config.taxRules || [],
    taxEnabled = rules.length > 0;
  const rule = (id?: string) => rules.find(r => r.id === id);
  const items = cart.map(line => {
    const product = config.products.find(p => p.id === line.productId && p.active);
    if (!product)
      throw new PricingError(
        "Ein Produkt ist nicht mehr verfügbar. Bitte den Warenkorb aktualisieren.",
        "CART_CHANGED",
      );
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20)
      throw new PricingError("Bitte eine Menge zwischen 1 und 20 wählen.");
    if (!Number.isSafeInteger(product.priceCents) || product.priceCents < 50 || product.priceCents > 99999999)
      throw new PricingError("Ein Produktpreis ist ungültig.");
    if (
      (product.variants?.length && !product.variants.includes(line.variant || "")) ||
      (!product.variants?.length && line.variant)
    )
      throw new PricingError("Bitte eine verfügbare Variante wählen.", "CART_CHANGED");
    const tax = rule(product.taxRuleId);
    if (taxEnabled && !tax)
      throw new PricingError("Für ein Produkt fehlt die Steuerregel. Bitte den Shop kontaktieren.", "TAX_UNCONFIGURED");
    return {
      ...line,
      title: product.title,
      kind: product.kind,
      unitPriceCents: product.priceCents,
      ...(product.stock !== undefined ? { stock: product.stock } : {}),
      ...(tax ? { taxRate: tax.rate, taxNote: tax.note || "" } : {}),
    };
  });
  const subtotalCents = items.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0),
    physical = items.some(p => p.kind === "physical");
  let shippingCents = 0,
    zone: ShippingZone | undefined;
  if (physical) {
    if (config.shippingZones?.length) {
      if (!country) throw new PricingError("Bitte zuerst das Lieferland auswählen.", "SHIPPING_COUNTRY_REQUIRED");
      zone = config.shippingZones.find(z => z.active && z.countries.includes(country));
      if (!zone)
        throw new PricingError("In dieses Land ist derzeit keine Lieferung eingerichtet.", "SHIPPING_UNAVAILABLE");
      shippingCents =
        zone.freeAboveCents !== undefined && subtotalCents >= zone.freeAboveCents ? 0 : zone.shippingCents;
    } else
      shippingCents =
        config.freeShippingAboveCents !== undefined && subtotalCents >= config.freeShippingAboveCents
          ? 0
          : config.shippingCents;
  }
  const totalCents = subtotalCents + shippingCents;
  if (!Number.isSafeInteger(totalCents) || totalCents < 50 || totalCents > 99999999)
    throw new PricingError("Die Bestellsumme muss zwischen 0,50 € und 999.999,99 € liegen.", "TOTAL_INVALID");
  const shippingTax = rule(zone?.taxRuleId);
  if (taxEnabled && shippingCents > 0 && !shippingTax)
    throw new PricingError(
      "Für die Versandkosten fehlt eine Steuerregel. Bitte den Shop kontaktieren.",
      "TAX_UNCONFIGURED",
    );
  const pricedLines = items.map(i => ({
    description: i.title,
    quantity: i.quantity,
    unitPriceCents: i.unitPriceCents,
    taxRate: i.taxRate || 0,
  }));
  if (shippingCents)
    pricedLines.push({
      description: "Versand",
      quantity: 1,
      unitPriceCents: shippingCents,
      taxRate: shippingTax?.rate || 0,
    });
  const taxes = taxEnabled ? documentTotals(pricedLines, "gross") : undefined;
  return {
    items,
    subtotalCents,
    shippingCents,
    totalCents,
    currency: config.currency,
    ...(physical && country ? { shippingCountry: country } : {}),
    ...(zone ? { shippingZoneName: zone.name } : {}),
    ...(taxes
      ? {
          netCents: taxes.netCents,
          taxCents: taxes.taxCents,
          taxGroups: taxes.groups,
          shippingTaxRate: shippingTax?.rate || 0,
        }
      : {}),
  };
}
export function catalogRuleIssues(config: NonNullable<SiteModules["commerce"]>): string[] {
  const issues: string[] = [],
    groups = config.productGroups || [],
    rules = config.taxRules || [],
    zones = config.shippingZones || [];
  for (const product of config.products) {
    if (product.groupId && !groups.some(g => g.id === product.groupId))
      issues.push("Die Produktgruppe von „" + product.title + "“ fehlt.");
    if (
      (product.taxRuleId && !rules.some(r => r.id === product.taxRuleId)) ||
      (rules.length > 0 && product.active && !product.taxRuleId)
    )
      issues.push("Bitte eine Steuerregel für „" + product.title + "“ wählen.");
  }
  for (const group of groups) if (!group.name.trim()) issues.push("Bitte jeder Produktgruppe einen Namen geben.");
  for (const rule of rules)
    if (
      !rule.name.trim() ||
      !Number.isFinite(rule.rate) ||
      rule.rate < 0 ||
      rule.rate > 100 ||
      Math.abs(rule.rate * 100 - Math.round(rule.rate * 100)) > 0.000001
    )
      issues.push("Bitte gültige Steuerregeln mit höchstens zwei Nachkommastellen verwenden.");
  if (
    rules.length &&
    config.products.some(p => p.active && p.kind === "physical") &&
    !zones.length &&
    config.shippingCents > 0
  )
    issues.push("Für Versand mit Steuerausweis bitte ein Liefergebiet mit einer Versand-Steuerregel anlegen.");
  const countries = new Set<string>();
  for (const zone of zones) {
    if (!zone.name.trim() || !zone.countries.length)
      issues.push("Jedes Liefergebiet braucht einen Namen und mindestens ein Land.");
    if (!Number.isInteger(zone.shippingCents) || zone.shippingCents < 0 || zone.shippingCents > 100000)
      issues.push("Bitte gültige Versandkosten verwenden.");
    if (zone.freeAboveCents !== undefined && (!Number.isInteger(zone.freeAboveCents) || zone.freeAboveCents < 0))
      issues.push("Die Versandfreigrenze ist ungültig.");
    if (
      (zone.taxRuleId && !rules.some(r => r.id === zone.taxRuleId)) ||
      (rules.length > 0 && zone.active && zone.shippingCents > 0 && !zone.taxRuleId)
    )
      issues.push("Bitte eine Steuerregel für die Versandkosten von „" + zone.name + "“ wählen.");
    for (const country of zone.countries) {
      if (!DELIVERY_COUNTRIES[country]) issues.push("Das Lieferland „" + country + "“ wird hier nicht unterstützt.");
      if (zone.active && countries.has(country))
        issues.push("Ein Lieferland darf nur einem aktiven Liefergebiet zugeordnet sein.");
      if (zone.active) countries.add(country);
    }
  }
  return [...new Set(issues)];
}
