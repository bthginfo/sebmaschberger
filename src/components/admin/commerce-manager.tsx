"use client";
import { CommerceRules } from "./commerce-rules";
import { BusinessNumberInput } from "./business-number-input";
import { catalogRuleIssues } from "@/lib/commerce/pricing";

import { useCallback, useEffect, useRef, useState } from "react";
import { Package, Settings2, ShoppingBag } from "lucide-react";
import type { CommerceProduct, MediaAsset, SiteModules, WebsiteContent } from "@/lib/types";
import type { CommerceOrder } from "@/lib/commerce/model";
import { commerceStatusLabel, type CommerceAdminSnapshot, type CommerceSetupCheck } from "@/lib/commerce/contracts";
import {
  commerceMessage,
  commerceProductIssues,
  newCommerceProductSlug,
  prepareCommercePages,
  shippingAddressLines,
} from "./commerce-admin-model";
import {
  ApiError,
  Button,
  EmptyState,
  Field,
  Input,
  Notice,
  SearchField,
  Select,
  Textarea,
  Toggle,
  api,
  errorMessage,
  formatBytes,
  formatDate,
} from "./admin-ui";
import { commercePageRoutes } from "@/lib/commerce/pages";
import { ImageEditor } from "./media-manager";
import "@/styles/commerce-admin.css";
import shopStyles from "./shop-private-navigation.module.css";
import { useAdminLanguage } from "@/components/admin/admin-language";

type Props = {
  liveStatus?: boolean;
  onSetLive?: (value: boolean) => void;
  liveBusy?: boolean;
  isolated?: boolean;
  ordersOnly?: boolean;
  content: WebsiteContent;
  savedContent?: WebsiteContent;
  media?: MediaAsset[];
  onUpload?: (file: File) => Promise<MediaAsset>;
  onChange: (value: WebsiteContent) => void;
  onSave: () => Promise<void>;
  onOpenEditor?: () => void;
  onOpenTemplates?: () => void;
  onOpenSettings?: () => void;
  dirty: boolean;
  busy: boolean;
};
const setupAreas = [
  { id: "setup", label: "Einrichtung" },
  { id: "groups", label: "Gruppen" },
  { id: "taxes", label: "Steuern" },
  { id: "shipping", label: "Versand" },
] as const;
type Tab = "products" | "orders" | "setup" | "groups" | "taxes" | "shipping";
const emptyConfig: NonNullable<SiteModules["commerce"]> = {
  enabled: false,
  currency: "EUR",
  shippingCents: 0,
  products: [],
};
const money = (cents: number) =>
  Number.isFinite(cents)
    ? new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100)
    : "Preis prüfen";
const commerceError = (reason: unknown) =>
  reason instanceof TypeError ? "Die Verbindung ist unterbrochen. Bitte erneut versuchen." : errorMessage(reason);
const mailLabels: Record<string, string> = {
  pending: "Versand ausstehend",
  sending: "Wird versendet",
  sent: "Versand bestätigt",
  failed: "Versand fehlgeschlagen",
  "not-configured": "E-Mail-Versand nicht eingerichtet",
};
const checkLabels = {
  ready: "Eingerichtet",
  missing: "Fehlt noch",
  unverified: "Noch zu prüfen",
  off: "Ausgeschaltet",
};
function SetupChecks({
  checks,
  onProducts,
  onSettings,
}: {
  checks: CommerceSetupCheck[];
  onProducts: () => void;
  onSettings?: () => void;
}) {
  const { t } = useAdminLanguage();
  return (
    <div className="cms-commerce-setup-list">
      {checks.map(check => (
        <div key={check.id}>
          <div>
            <h3>{t(check.label)}</h3>
            <p>{commerceMessage(t, check.detail)}</p>
            {["catalog", "assets"].includes(check.id) && check.state !== "ready" && (
              <Button onClick={onProducts}>{t("Produkte prüfen")}</Button>
            )}
            {check.id === "email" && onSettings && (
              <Button onClick={onSettings}>{t("E-Mail-Einstellungen öffnen")}</Button>
            )}
          </div>
          <span className="cms-commerce-state" data-state={check.state}>
            {t(checkLabels[check.state])}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CommerceManager({
  liveStatus,
  onSetLive,
  liveBusy,
  isolated = false,
  ordersOnly = false,
  content,
  savedContent,
  media = [],
  onUpload,
  onChange,
  onSave,
  onOpenEditor,
  onOpenTemplates,
  onOpenSettings,
  dirty,
  busy,
}: Props) {
  const { t, language } = useAdminLanguage();
  const config = content.config.modules?.commerce ?? emptyConfig;
  const canSetLive = !isolated && !ordersOnly && liveStatus !== undefined && Boolean(onSetLive);
  const english = language === "en";
  const [tab, setTab] = useState<Tab>(ordersOnly ? "orders" : "products"),
    [snapshot, setSnapshot] = useState<CommerceAdminSnapshot | null>(null),
    [loading, setLoading] = useState(!isolated),
    [loadError, setLoadError] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [failedUpload, setFailedUpload] = useState<{ productId: string; file: File } | null>(null);
  const [pending, setPending] = useState<Record<string, string>>({}),
    [numberDrafts, setNumberDrafts] = useState<Record<string, string>>({}),
    [variantDrafts, setVariantDrafts] = useState<Record<string, string>>({}),
    [tracking, setTracking] = useState<Record<string, string>>({}),
    [search, setSearch] = useState(""),
    [orderFilter, setOrderFilter] = useState("all"),
    [limit, setLimit] = useState(50);
  function openArea(next: Tab) {
    setTab(next);
    setError("");
    setNotice("");
  }
  const [selectedProduct, setSelectedProduct] = useState(""),
    [productSearch, setProductSearch] = useState(""),
    [removedProduct, setRemovedProduct] = useState<{ product: CommerceProduct; index: number } | null>(null);
  const selectedId = config.products.some(p => p.id === selectedProduct) ? selectedProduct : config.products[0]?.id;
  const ruleIssues = catalogRuleIssues(config);
  const locks = useRef(new Set<string>()),
    mounted = useRef(true),
    localConfig = useRef(config);
  useEffect(() => {
    if (localConfig.current !== config) {
      setNumberDrafts({});
      setVariantDrafts({});
    }
    localConfig.current = config;
  }, [config]);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (isolated) return;
      setLoading(true);
      setLoadError("");
      try {
        const result = await api<CommerceAdminSnapshot>("/api/admin/commerce", { signal });
        if (!signal?.aborted && mounted.current) setSnapshot(result);
      } catch (reason) {
        if (!signal?.aborted && mounted.current) setLoadError(commerceError(reason));
        throw reason;
      } finally {
        if (!signal?.aborted && mounted.current) setLoading(false);
      }
    },
    [isolated],
  );
  useEffect(() => {
    mounted.current = true;
    if (isolated) return;
    const controller = new AbortController();
    void refresh(controller.signal).catch(() => undefined);
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [isolated, refresh]);
  const savedCatalogKey = JSON.stringify(savedContent?.config.modules?.commerce),
    lastSavedCatalog = useRef(savedCatalogKey);
  useEffect(() => {
    if (lastSavedCatalog.current !== savedCatalogKey) {
      lastSavedCatalog.current = savedCatalogKey;
      setRemovedProduct(null);
      if (!isolated) void refresh().catch(() => undefined);
    }
  }, [savedCatalogKey, isolated, refresh]);
  function change(next: typeof config) {
    localConfig.current = next;
    onChange({ ...content, config: { ...content.config, modules: { ...content.config.modules, commerce: next } } });
  }
  function product(next: CommerceProduct) {
    change({ ...config, products: config.products.map(value => (value.id === next.id ? next : value)) });
  }
  function number(key: string, value: string, apply: (number: number) => void) {
    setNumberDrafts(previous => ({ ...previous, [key]: value }));
    const parsed = Number(value.replace(",", "."));
    apply(!value.trim() ? 0 : /^\d+(?:[.,]\d{0,2})?$/.test(value) && Number.isFinite(parsed) ? parsed : Number.NaN);
  }
  function lock(id: string, operation: string) {
    if (locks.current.has(id)) return false;
    locks.current.add(id);
    setPending(previous => ({ ...previous, [id]: operation }));
    setError("");
    setNotice("");
    return true;
  }
  function unlock(id: string) {
    locks.current.delete(id);
    if (mounted.current)
      setPending(previous => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
  }
  async function action(order: CommerceOrder, operation: "fulfill" | "reopen" | "retry-mail") {
    if (isolated || !lock(order.id, operation)) return;
    try {
      const result = await api<{ orders: CommerceOrder[] }>("/api/admin/commerce", {
        method: "POST",
        body: JSON.stringify({
          id: order.id,
          action: operation,
          ...(operation === "fulfill" ? { tracking: tracking[order.id] ?? order.tracking ?? "" } : {}),
        }),
      });
      setSnapshot(previous => (previous ? { ...previous, orders: result.orders } : previous));
      const next = result.orders.find(value => value.id === order.id);
      if (operation === "reopen")
        setNotice("Die Auslieferung ist zurückgenommen. Die Bestellung gilt wieder als noch nicht ausgeliefert.");
      else if (operation === "fulfill")
        setNotice(
          next?.fulfillment === "fulfilled"
            ? "Die Bestellung ist als ausgeliefert markiert."
            : "Die Bestellung wurde verarbeitet. Bitte den aktuellen Stand prüfen.",
        );
      else if (next?.mail.status === "sent") setNotice("Der Versand der Bestellmail wurde bestätigt.");
      else
        setError(
          next?.mail.status === "not-configured"
            ? "Die Bestellmail wurde nicht versendet. Richten Sie zuerst den E-Mail-Versand ein."
            : next?.mail.status === "failed"
              ? "Die Bestellmail konnte nicht versendet werden. Prüfen Sie die E-Mail-Verbindung und versuchen Sie es erneut."
              : "Der Versand ist noch nicht bestätigt. Aktualisieren Sie den Bestellstatus.",
        );
      await refresh().catch(() => undefined);
    } catch (reason) {
      setError(commerceError(reason));
    } finally {
      unlock(order.id);
    }
  }
  async function upload(productId: string, file?: File) {
    if (!file || isolated || !lock(productId, "upload")) return;
    try {
      if (!file.size || file.size > 4 * 1024 * 1024)
        throw new Error("Bitte wählen Sie eine ZIP-, PDF- oder Bilddatei bis 4 MB.");
      const form = new FormData();
      form.append("productId", productId);
      form.append("file", file);
      const result = await api<{ filename: string }>("/api/admin/commerce", { method: "PUT", body: form });
      setFailedUpload(null);
      setNotice(
        `„${result.filename}“ ist im privaten Speicher hinterlegt. Die Datei wird sofort für dieses Produkt verwendet.`,
      );
      await refresh().catch(() => undefined);
    } catch (reason) {
      setError(commerceError(reason));
      if (file.size > 0 && file.size <= 4 * 1024 * 1024 && (!(reason instanceof ApiError) || reason.status >= 500))
        setFailedUpload({ productId, file });
    } finally {
      unlock(productId);
    }
  }
  const pageRoutes = commercePageRoutes(content);
  const issues = commerceProductIssues(config.products),
    invalidProducts = Object.keys(issues).length;
  const shippingInvalid =
    !Number.isInteger(config.shippingCents) ||
    config.shippingCents < 0 ||
    config.shippingCents > 100000 ||
    (config.freeShippingAboveCents !== undefined &&
      (!Number.isInteger(config.freeShippingAboveCents) ||
        config.freeShippingAboveCents < 0 ||
        config.freeShippingAboveCents > 10000000));
  const orders = (snapshot?.orders ?? []).filter(
    order =>
      (orderFilter === "all" || order.status === orderFilter) &&
      `${order.id} ${order.email ?? ""} ${order.items.map(item => item.title).join(" ")}`
        .toLocaleLowerCase("de")
        .includes(search.toLocaleLowerCase("de")),
  );
  return (
    <div className="cms-page cms-commerce">
      <div className="cms-page-heading">
        <div>
          <h1>{ordersOnly ? t("Bestellungen") : isolated ? t("Produkte und Preise") : "Shop"}</h1>
          <p>
            {ordersOnly
              ? t("Bestellungen, Auslieferung und Belege an einem Ort.")
              : isolated
                ? t("Ihre Änderungen gelten nur für dieses lokale Beispiel.")
                : t("Produkte als Entwurf bearbeiten. Bestellungen und private Dateien getrennt verwalten.")}
          </p>
        </div>
        {!ordersOnly && (
          <div className="cms-commerce-heading-actions" data-help="commerce-actions">
            <Button
              variant="primary"
              onClick={() => void onSave()}
              disabled={!dirty || busy || Boolean(invalidProducts) || shippingInvalid || ruleIssues.length > 0}
              busy={busy}
            >
              {t("Shop-Entwurf speichern")}
            </Button>
            {onOpenEditor && <Button onClick={onOpenEditor}>{t("Vorschau & veröffentlichen")}</Button>}
            {onOpenTemplates && <Button onClick={onOpenTemplates}>{t("Seitenvorlagen")}</Button>}
          </div>
        )}
      </div>
      {canSetLive && (
        <div className="cms-commerce-visibility" data-help="commerce-visibility">
          <Toggle
            label={english ? "Show shop on the website" : "Shop auf der Website anzeigen"}
            hint={english ? "Changes take effect immediately." : "Die Änderung ist sofort live."}
            checked={liveStatus === true}
            disabled={liveBusy}
            onChange={enabled => onSetLive?.(enabled)}
          />
        </div>
      )}
      {ordersOnly ? null : isolated ? (
        <Notice>
          {t(
            "Lokales Shop-Beispiel. Es werden keine Zahlungen ausgelöst, Dateien ausgeliefert oder echten Bestellungen angelegt.",
          )}
        </Notice>
      ) : (
        <nav className={shopStyles.navigation} data-help="commerce-tabs" aria-label={t("Shop-Bereiche")}>
          {(
            [
              { id: "products", label: "Produkte", icon: Package },
              { id: "orders", label: "Bestellungen", icon: ShoppingBag },
            ] as const
          ).map(item => (
            <button
              type="button"
              key={item.id}
              data-tab={item.id}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => openArea(item.id)}
            >
              <item.icon size={17} aria-hidden="true" />
              {t(item.label)}
              {item.id === "orders" && Boolean(snapshot?.orders.length) && <span>{snapshot?.orders.length}</span>}
            </button>
          ))}
          <label>
            <Settings2 size={17} aria-hidden="true" />
            <span>{english ? "Shop settings" : "Shop-Einstellungen"}</span>
            <select
              value={tab === "products" || tab === "orders" ? "" : tab}
              onChange={event => {
                const item = setupAreas.find(area => area.id === event.target.value);
                if (item) openArea(item.id);
              }}
            >
              <option value="" disabled>
                {english ? "Select area" : "Bereich wählen"}
              </option>
              {setupAreas.map(area => (
                <option key={area.id} value={area.id}>
                  {t(area.label)}
                </option>
              ))}
            </select>
          </label>
        </nav>
      )}
      {error && <Notice tone="error">{t(error)}</Notice>}
      {notice && <Notice tone="success">{t(notice)}</Notice>}
      {!isolated && loadError && (
        <Notice tone="error">
          <div className="cms-commerce-notice-row">
            <span>
              {t("Der aktuelle Shopstatus konnte nicht geladen werden.") + " "}
              {loadError}
            </span>
            <Button busy={loading} onClick={() => void refresh().catch(() => undefined)}>
              {t("Erneut laden")}
            </Button>
          </div>
        </Notice>
      )}
      {(tab === "groups" || tab === "taxes" || tab === "shipping") && (
        <CommerceRules tab={tab} config={config} onChange={change} />
      )}
      {tab === "products" && (
        <fieldset className="cms-commerce-fields" disabled={busy}>
          <div className="cms-commerce-section-heading">
            <div>
              <h2>{t("Ihr Sortiment")}</h2>
              <p>
                {t(
                  "Speichern sichert den Entwurf. Erst die Veröffentlichung ändert Produkte und Preise auf der Website.",
                )}
              </p>
            </div>
            <Button
              data-help="commerce-add-product"
              onClick={() => {
                const item: CommerceProduct = {
                  id: crypto.randomUUID(),
                  slug: newCommerceProductSlug(config.products),
                  title: "Neues Produkt",
                  description: "",
                  priceCents: 1000,
                  kind: "physical",
                  active: false,
                };
                change({ ...config, products: [...config.products, item] });
                setSelectedProduct(item.id);
              }}
            >
              {t("Produkt hinzufügen")}
            </Button>
          </div>
          {removedProduct && !config.products.some(value => value.id === removedProduct.product.id) && (
            <Notice>
              <div className="cms-commerce-notice-row" role="status">
                <span>
                  {t("„{0}“ ist aus dem Entwurf entfernt. Bis zum Speichern können Sie das zurücknehmen.", {
                    0: removedProduct.product.title || t("Neues Produkt"),
                  })}
                </span>
                <Button
                  onClick={() => {
                    const products = [...config.products];
                    products.splice(Math.min(removedProduct.index, products.length), 0, removedProduct.product);
                    change({ ...config, products });
                    setSelectedProduct(removedProduct.product.id);
                    setRemovedProduct(null);
                  }}
                >
                  {t("Rückgängig")}
                </Button>
              </div>
            </Notice>
          )}
          {invalidProducts > 0 && (
            <Notice tone="error">
              {t("Bitte prüfen Sie die markierten Angaben bei") + " "}
              {invalidProducts === 1 ? t("einem Produkt") : t("{0} Produkten", { 0: invalidProducts })}
              {t(", bevor Sie den Entwurf speichern.")}
            </Notice>
          )}
          {!config.products.length && (
            <EmptyState icon={Package} title={t("Ihr erstes Produkt")}>
              {t(
                "Legen Sie ein Produkt mit Preis, Bild und Beschreibung an. Es bleibt zunächst inaktiv und privat im Entwurf.",
              )}
            </EmptyState>
          )}
          {config.products.length > 0 && (
            <div className="commerce-product-picker">
              <SearchField
                label={t("Produkte durchsuchen")}
                placeholder={t("Produkt suchen …")}
                value={productSearch}
                onChange={setProductSearch}
              />
              <div>
                {config.products
                  .filter(p =>
                    [p.title, p.slug].join(" ").toLocaleLowerCase("de").includes(productSearch.toLocaleLowerCase("de")),
                  )
                  .slice(0, 12)
                  .map(p => (
                    <button
                      type="button"
                      key={p.id}
                      aria-pressed={p.id === selectedId}
                      onClick={() => setSelectedProduct(p.id)}
                    >
                      <strong>{p.title || t("Neues Produkt")}</strong>
                      <span>
                        {money(p.priceCents)} · {p.active ? t("Aktiv") : t("Inaktiv")}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
          {ruleIssues.length > 0 && (
            <Notice tone="error">
              {ruleIssues
                .slice(0, 3)
                .map(issue => commerceMessage(t, issue))
                .join(" ")}
            </Notice>
          )}
          {config.products
            .filter(p => p.id === selectedId)
            .map(p => {
              const fieldErrors = issues[p.id] ?? {};
              const asset = snapshot?.assets.find(value => value.productId === p.id);
              const inventory = snapshot?.inventory.find(value => value.productId === p.id);
              const savedProduct = savedContent?.config.modules?.commerce?.products.find(
                value => value.id === p.id && value.kind === "digital",
              );
              const uploading = pending[p.id] === "upload";
              return (
                <details key={p.id} open data-help="commerce-product" className="cms-details cms-commerce-product">
                  <summary>
                    <span>
                      <strong>{p.title || t("Neues Produkt")}</strong>
                      <small>
                        {p.kind === "digital"
                          ? t("Digitaler Download")
                          : p.kind === "service"
                            ? t("Dienstleistung")
                            : t("Versandprodukt")}{" "}
                        · {p.active ? t("Aktiv im Entwurf") : t("Inaktiv")}
                      </small>
                    </span>
                    <span>
                      {money(p.priceCents)}
                      {issues[p.id] && <small className="cms-commerce-field-error">{t("Angaben prüfen")}</small>}
                    </span>
                  </summary>
                  <div className="cms-commerce-product-body">
                    <div className="cms-form-grid">
                      <Field label="Name" hint={fieldErrors.title && t(fieldErrors.title)}>
                        <Input
                          maxLength={500}
                          value={p.title}
                          aria-invalid={Boolean(fieldErrors.title)}
                          onChange={event => product({ ...p, title: event.target.value })}
                        />
                      </Field>
                      <Field label={english ? "Product title in English" : "Produktname auf Englisch"}>
                        <Input
                          maxLength={500}
                          value={p.titleEn ?? ""}
                          onChange={event => product({ ...p, titleEn: event.target.value })}
                        />
                      </Field>
                      <Field
                        label={t("Produktadresse")}
                        hint={
                          (fieldErrors.slug && t(fieldErrors.slug)) ||
                          t("Eindeutig, nur Kleinbuchstaben, Zahlen und Bindestriche, z. B. keramik-becher.")
                        }
                      >
                        <Input
                          maxLength={200}
                          spellCheck={false}
                          value={p.slug}
                          aria-invalid={Boolean(fieldErrors.slug)}
                          onChange={event => product({ ...p, slug: event.target.value })}
                        />
                      </Field>
                      <Field
                        label={t("Preis in EUR")}
                        hint={
                          (fieldErrors.priceCents && t(fieldErrors.priceCents)) ||
                          t("Endpreis inklusive gegebenenfalls enthaltener Steuer. Mindestens 0,50 €.")
                        }
                      >
                        <BusinessNumberInput
                          value={p.priceCents}
                          min={50}
                          max={99999999}
                          money
                          onChange={value => product({ ...p, priceCents: value ?? Number.NaN })}
                        />
                      </Field>
                      <Field label={t("Produkttyp")}>
                        <Select
                          value={p.kind}
                          onChange={event => product({ ...p, kind: event.target.value as CommerceProduct["kind"] })}
                        >
                          <option value="physical">{t("Versandprodukt")}</option>
                          <option value="digital">{t("Digitaler Download")}</option>
                          <option value="service">{t("Dienstleistung")}</option>
                        </Select>
                      </Field>
                      <Field label={t("Produktgruppe")}>
                        <Select
                          value={p.groupId || ""}
                          onChange={e => product({ ...p, groupId: e.target.value || undefined })}
                        >
                          <option value="">{t("Ohne Gruppe")}</option>
                          {config.productGroups?.map(group => (
                            <option key={group.id} value={group.id}>
                              {group.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label={t("Steuerregel")}
                        hint={
                          config.taxRules?.length
                            ? t("Die gewählte Steuer ist im Endpreis enthalten.")
                            : t("Unter Steuern können Sie Ihre Preisregeln anlegen.")
                        }
                      >
                        <Select
                          value={p.taxRuleId || ""}
                          onChange={e => product({ ...p, taxRuleId: e.target.value || undefined })}
                        >
                          <option value="">
                            {config.taxRules?.length ? t("Bitte Regel wählen") : t("Noch keine Steuerregeln")}
                          </option>
                          {config.taxRules?.map(rule => (
                            <option key={rule.id} value={rule.id}>
                              {rule.name} ·{" "}
                              {Number.isFinite(rule.rate) ? rule.rate.toLocaleString("de-DE") + " %" : t("Satz prüfen")}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label={t("Varianten")}
                        hint={
                          (fieldErrors.variants && t(fieldErrors.variants)) ||
                          t("Durch Komma trennen, z. B. S, M, L. Ohne Varianten leer lassen.")
                        }
                      >
                        <Input
                          value={variantDrafts[p.id] ?? p.variants?.join(", ") ?? ""}
                          aria-invalid={Boolean(fieldErrors.variants)}
                          onChange={event => {
                            setVariantDrafts(previous => ({ ...previous, [p.id]: event.target.value }));
                            product({
                              ...p,
                              variants: event.target.value
                                .split(",")
                                .map(value => value.trim())
                                .filter(Boolean),
                            });
                          }}
                        />
                      </Field>
                      <Field
                        label={t("Gesamtauflage")}
                        hint={
                          (fieldErrors.stock && t(fieldErrors.stock)) ||
                          t("Inklusive bereits bestellter Stücke, gemeinsam für alle Varianten. Leer = unbegrenzt.")
                        }
                      >
                        <Input
                          inputMode="numeric"
                          value={numberDrafts[p.id + ":stock"] ?? (p.stock === undefined ? "" : String(p.stock))}
                          aria-invalid={Boolean(fieldErrors.stock)}
                          onChange={event => {
                            const value = event.target.value;
                            setNumberDrafts(previous => ({ ...previous, [p.id + ":stock"]: value }));
                            product({ ...p, stock: value.trim() ? Number(value) : undefined });
                          }}
                        />
                      </Field>
                      <div className="cms-commerce-span">
                        <Field label={t("Beschreibung")}>
                          <Textarea
                            maxLength={30000}
                            rows={4}
                            value={p.description}
                            onChange={event => product({ ...p, description: event.target.value })}
                          />
                        </Field>
                      </div>
                      <div className="cms-commerce-span">
                        <Field label={english ? "Description in English" : "Beschreibung auf Englisch"}>
                          <Textarea
                            maxLength={30000}
                            rows={4}
                            value={p.descriptionEn ?? ""}
                            onChange={event => product({ ...p, descriptionEn: event.target.value })}
                          />
                        </Field>
                      </div>
                      <div className="cms-commerce-span">
                        {onUpload ? (
                          <ImageEditor
                            label={t("Produktbild")}
                            value={p.image}
                            media={media}
                            onUpload={onUpload}
                            onChange={image => product({ ...p, image })}
                          />
                        ) : (
                          <Field label={t("Bildbeschreibung")}>
                            <Input
                              value={p.image?.alt ?? ""}
                              onChange={event =>
                                product({
                                  ...p,
                                  image: {
                                    src: p.image?.src ?? "",
                                    alt: event.target.value,
                                    position: p.image?.position ?? "50% 50%",
                                  },
                                })
                              }
                            />
                          </Field>
                        )}
                      </div>
                    </div>
                    {inventory && (
                      <p className="cms-commerce-inventory">
                        {inventory.capacity === undefined
                          ? t("Unbegrenzte Auflage")
                          : t("{0} von {1} Stück verfügbar", {
                              0: inventory.available ?? 0,
                              1: inventory.capacity,
                            })}{" "}
                        · {inventory.allocated}
                        {" " + t("reserviert oder bereits bestellt.")}
                      </p>
                    )}
                    <Toggle
                      label={t("Produkt im Shop anbieten")}
                      checked={p.active}
                      onChange={active => product({ ...p, active })}
                      hint={t("Wird erst nach dem Speichern und Veröffentlichen auf der Website wirksam.")}
                    />
                    <Toggle
                      label={english ? "Sample product" : "Beispielprodukt"}
                      checked={p.sample === true}
                      hint={
                        english
                          ? "Visitors can try it in their cart. Payment is disabled for sample products."
                          : "Der Artikel kann im Warenkorb ausprobiert werden. Für Beispielprodukte ist die Zahlung gesperrt."
                      }
                      onChange={sample => product({ ...p, sample })}
                    />
                    {p.kind === "digital" && !isolated && (
                      <section className="cms-commerce-file">
                        <h3>{t("Geschützte Download-Datei")}</h3>
                        <p>
                          {asset?.status === "ready" ? (
                            <>
                              {t("Hinterlegt:") + " "}
                              <strong>{asset.filename}</strong>
                              {asset.size !== undefined ? ` · ${formatBytes(asset.size)}` : ""}
                              {asset.contentType ? ` · ${asset.contentType}` : ""}
                              <br />
                              {asset.createdAt ? t("Hochgeladen am {0}", { 0: formatDate(asset.createdAt) }) : ""}
                            </>
                          ) : (
                            t("Für dieses Produkt ist noch keine private Datei hinterlegt.")
                          )}
                        </p>
                        <Field
                          label={asset?.status === "ready" ? t("Datei ersetzen") : t("Datei hochladen")}
                          hint={
                            snapshot?.connection.privateDownloads === false
                              ? t(
                                  "Der geschützte Dateispeicher fehlt noch. Öffnen Sie „Einrichtung“ und lassen Sie ihn vor dem Upload verbinden.",
                                )
                              : !savedProduct
                                ? t(
                                    "Speichern Sie das digitale Produkt zuerst als Entwurf. Danach können Sie die Datei vor der Veröffentlichung hochladen.",
                                  )
                                : t(
                                    "ZIP, PDF, PNG, JPG oder WebP bis 4 MB. Der Upload wird sofort privat gespeichert; ein Dateitausch gilt auch für bestehende Download-Zugänge.",
                                  )
                          }
                        >
                          <Input
                            type="file"
                            disabled={
                              !savedProduct || uploading || busy || snapshot?.connection.privateDownloads === false
                            }
                            accept=".zip,.pdf,.png,.jpg,.jpeg,.webp"
                            aria-busy={uploading}
                            onChange={event => {
                              const file = event.target.files?.[0];
                              event.target.value = "";
                              void upload(p.id, file);
                            }}
                          />
                        </Field>
                        {snapshot?.connection.privateDownloads === false && (
                          <Button onClick={() => setTab("setup")}>{t("Dateispeicher einrichten")}</Button>
                        )}
                        {failedUpload?.productId === p.id && (
                          <Button disabled={uploading || busy} onClick={() => void upload(p.id, failedUpload.file)}>
                            {t("Upload erneut versuchen")}
                          </Button>
                        )}
                        {uploading && <p role="status">{t("Die Datei wird geprüft und privat hochgeladen …")}</p>}
                        {asset?.status === "missing" && p.active && (
                          <Notice>
                            {t(
                              "Vor dem Verkaufsstart eine private Datei hinterlegen. Ohne freigegebene Datei kann dieses Produkt nicht bezahlt werden.",
                            )}
                          </Notice>
                        )}
                      </section>
                    )}
                    <div className="cms-commerce-product-actions">
                      {dirty && (
                        <Button
                          variant="primary"
                          disabled={busy || Boolean(invalidProducts) || shippingInvalid || ruleIssues.length > 0}
                          busy={busy}
                          onClick={() => void onSave()}
                        >
                          {t("Produktentwurf speichern")}
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        disabled={Boolean(pending[p.id])}
                        onClick={() => {
                          setRemovedProduct({ product: p, index: config.products.indexOf(p) });
                          change({ ...config, products: config.products.filter(value => value.id !== p.id) });
                        }}
                      >
                        {t("Aus Produktentwurf entfernen")}
                      </Button>
                      <small>
                        {t("Die Änderung wird erst veröffentlicht. Bestehende Bestellungen bleiben erhalten.")}
                      </small>
                    </div>
                  </div>
                </details>
              );
            })}
        </fieldset>
      )}
      {tab === "orders" && !isolated && (
        <section data-help="commerce-orders">
          <div className="cms-commerce-section-heading">
            <div>
              <h2>{ordersOnly ? t("Übersicht") : t("Bestellungen")}</h2>
              <p>
                {t(
                  "Zahlungsstatus kommt vom Zahlungsanbieter. Auslieferung und E-Mail-Versand haben einen eigenen Status.",
                )}
              </p>
            </div>
            <Button busy={loading} onClick={() => void refresh().catch(() => undefined)}>
              {t("Status aktualisieren")}
            </Button>
          </div>
          {loading && !snapshot ? (
            <p role="status">{t("Bestellungen werden geladen …")}</p>
          ) : snapshot && !snapshot.orders.length && !loadError ? (
            <EmptyState icon={ShoppingBag} title={t("Noch keine Bestellungen")}>
              {t(
                "Sobald eine Bestellung angelegt wurde, sehen Sie hier ihren Zahlungs- und Auslieferungsstatus. Auch bei ausgeschaltetem Verkauf bleiben Bestellungen zugänglich.",
              )}
            </EmptyState>
          ) : snapshot && snapshot.orders.length > 0 ? (
            <>
              <div className="cms-commerce-order-filter">
                <SearchField
                  value={search}
                  onChange={value => {
                    setSearch(value);
                    setLimit(50);
                  }}
                  label={t("Bestellungen suchen")}
                  placeholder={t("Bestellnummer, E-Mail oder Produkt suchen")}
                />
                <Select
                  aria-label={t("Bestellungen nach Zahlungsstatus filtern")}
                  value={orderFilter}
                  onChange={event => {
                    setOrderFilter(event.target.value);
                    setLimit(50);
                  }}
                >
                  <option value="all">{t("Alle Zahlungsstände")}</option>
                  <option value="pending">{t("Zahlung offen")}</option>
                  <option value="processing">{t("Zahlung wird verarbeitet")}</option>
                  <option value="paid">{t("Bezahlt")}</option>
                  <option value="expired">{t("Abgelaufen")}</option>
                  <option value="failed">{t("Fehlgeschlagen")}</option>
                  <option value="refunded">{t("Erstattet")}</option>
                </Select>
              </div>
              {!orders.length ? (
                <EmptyState title={t("Keine passenden Bestellungen")}>
                  {t("Passen Sie Suchbegriff oder Zahlungsstatus an.")}
                </EmptyState>
              ) : (
                orders.slice(0, limit).map(order => (
                  <details className="cms-details cms-commerce-order" key={order.id}>
                    <summary>
                      <span>
                        <strong>
                          {t("Bestellung") + " "}
                          {order.id.slice(0, 8)}
                        </strong>
                        <small>
                          {formatDate(order.createdAt)} · {t(commerceStatusLabel(order))}
                        </small>
                      </span>
                      <strong>{money(order.totalCents)}</strong>
                    </summary>
                    <div className="cms-commerce-order-body">
                      <div>
                        <h3>{t("Produkte")}</h3>
                        <ul>
                          {order.items.map((item, index) => (
                            <li key={index}>
                              {item.quantity} × {item.title}
                              {item.variant ? ` · ${item.variant}` : ""}
                              <span>{money(item.unitPriceCents * item.quantity)}</span>
                            </li>
                          ))}
                        </ul>
                        <ul className="cms-commerce-order-sums">
                          <li>
                            {t("Zwischensumme")}
                            <span>{money(order.subtotalCents)}</span>
                          </li>
                          <li>
                            {t("Versand")}
                            {order.shippingZoneName ? ` · ${order.shippingZoneName}` : ""}
                            <span>{money(order.shippingCents)}</span>
                          </li>
                          {order.taxGroups?.map(group => (
                            <li key={group.rate}>
                              {t("Enthaltene Umsatzsteuer {0} %", {
                                0: group.rate.toLocaleString(english ? "en-GB" : "de-DE"),
                              })}
                              <span>{money(group.taxCents)}</span>
                            </li>
                          ))}
                          <li>
                            <strong>{t("Gesamt")}</strong>
                            <strong>{money(order.totalCents)}</strong>
                          </li>
                        </ul>
                        <p>
                          {t("Bestellnummer:") + " "}
                          <code>{order.id}</code>
                          {order.documentNumber && (
                            <>
                              <br />
                              {t("Belegnummer:") + " "}
                              <strong>{order.documentNumber}</strong>
                            </>
                          )}
                        </p>
                        {Boolean(order.refundedCents) && (
                          <p>
                            {t("Erstattet:") + " "}
                            <strong>{money(order.refundedCents!)}</strong>
                            {order.refundStatus === "partial" ? t(" · Teilweise Erstattung") : ""}
                          </p>
                        )}
                        <p className="cms-commerce-private">
                          {t("Diese Bestelldaten sind nur in der geschützten Verwaltung sichtbar.")}
                        </p>
                      </div>
                      <div>
                        <h3>{t("Kontakt & Lieferung")}</h3>
                        <p>{order.email || t("Keine E-Mail-Adresse hinterlegt")}</p>
                        {shippingAddressLines(order.shipping).map((line, index) => (
                          <p key={index}>{line}</p>
                        ))}
                        {!order.shipping && <p>{t("Keine Versandanschrift erforderlich oder hinterlegt.")}</p>}
                        {order.billing && (
                          <>
                            <h3>{t("Rechnungsanschrift")}</h3>
                            <p>{order.billing.name}</p>
                            {order.billing.address.split("\n").map((line, index) => (
                              <p key={index}>{line}</p>
                            ))}
                          </>
                        )}
                      </div>
                      <div>
                        <h3>{t("Auslieferung")}</h3>
                        <p>
                          {order.fulfillment === "fulfilled"
                            ? t("Als ausgeliefert markiert")
                            : t("Noch nicht als ausgeliefert markiert")}
                        </p>
                        <Field
                          label={t("Sendungsverfolgung oder Lieferhinweis (optional)")}
                          hint={t("Wird mit „Als ausgeliefert markieren“ gespeichert.")}
                        >
                          <Input
                            maxLength={500}
                            value={tracking[order.id] ?? order.tracking ?? ""}
                            disabled={
                              order.status !== "paid" || order.fulfillment === "fulfilled" || Boolean(pending[order.id])
                            }
                            onChange={event =>
                              setTracking(previous => ({ ...previous, [order.id]: event.target.value }))
                            }
                          />
                        </Field>
                        <Button
                          disabled={
                            order.status !== "paid" || order.fulfillment === "fulfilled" || Boolean(pending[order.id])
                          }
                          busy={pending[order.id] === "fulfill"}
                          onClick={() => void action(order, "fulfill")}
                        >
                          {t("Als ausgeliefert markieren")}
                        </Button>
                        {order.fulfillment === "fulfilled" && (
                          <Button
                            variant="quiet"
                            disabled={Boolean(pending[order.id])}
                            busy={pending[order.id] === "reopen"}
                            onClick={() => void action(order, "reopen")}
                          >
                            {t("Auslieferung zurücknehmen")}
                          </Button>
                        )}
                      </div>
                      <div>
                        <h3>{t("Beleg & Bestellmail")}</h3>
                        {["paid", "refunded"].includes(order.status) && (
                          <p>
                            <a
                              className="cms-button"
                              href={"/api/admin/business-documents/order/" + encodeURIComponent(order.id)}
                            >
                              {t("Beleg als PDF")}
                            </a>
                          </p>
                        )}
                        <p>{t(mailLabels[order.mail.status] ?? "Versandstatus prüfen")}</p>
                        <Button
                          disabled={
                            order.mail.status === "sent" ||
                            order.mail.status === "sending" ||
                            !["paid", "refunded"].includes(order.status) ||
                            Boolean(pending[order.id])
                          }
                          busy={pending[order.id] === "retry-mail"}
                          onClick={() => void action(order, "retry-mail")}
                        >
                          {t("Bestellmail erneut versuchen")}
                        </Button>
                        {order.mail.status === "not-configured" && onOpenSettings && (
                          <Button onClick={onOpenSettings}>{t("E-Mail-Einstellungen öffnen")}</Button>
                        )}
                      </div>
                    </div>
                  </details>
                ))
              )}
              {orders.length > limit && (
                <Button onClick={() => setLimit(value => value + 50)}>{t("Weitere Bestellungen anzeigen")}</Button>
              )}
            </>
          ) : null}
        </section>
      )}
      {tab === "setup" && !isolated && (
        <section>
          <div className="cms-commerce-section-heading">
            <div>
              <h2>{t("Den Shop vorbereiten")}</h2>
              <p>{t("Produkte, Zahlungsanbindung und Auslieferung prüfen, bevor Sie neue Verkäufe freigeben.")}</p>
            </div>
          </div>
          {canSetLive && liveStatus && (
            <a
              className="cms-button"
              href={english ? "/en/checkout/preview" : "/checkout/vorschau"}
              target="_blank"
              rel="noreferrer"
            >
              {english ? "Checkout, invoice and email preview" : "Kasse, Rechnung und Mails ansehen"}
            </a>
          )}
          {!canSetLive && (
            <Toggle
              label={t("Neue Verkäufe auf der Website aktivieren")}
              checked={config.enabled}
              onChange={enabled => change({ ...config, enabled })}
              hint={t(
                "Als Entwurf speichern und anschließend die Website veröffentlichen. Eine eingerichtete Zahlungsanbindung ist zusätzlich erforderlich. Bestellungen bleiben auch nach dem Ausschalten verwaltbar.",
              )}
            />
          )}
          <Notice>
            {snapshot?.connection.salesEnabled
              ? t("Neue Verkäufe sind im veröffentlichten Website-Stand aktiviert.")
              : t("Neue Verkäufe sind im veröffentlichten Website-Stand ausgeschaltet.")}{" "}
            {dirty ? t("Ihre aktuellen Änderungen sind noch nicht gespeichert.") : ""}
          </Notice>
          {snapshot && (
            <>
              <h3 className="cms-commerce-check-heading">{t("Vor dem Verkaufsstart prüfen")}</h3>
              <SetupChecks
                checks={snapshot.connection.checks.filter(check => check.required && check.state !== "ready")}
                onProducts={() => setTab("products")}
                onSettings={onOpenSettings}
              />
              {snapshot.connection.checks.some(check => check.state === "ready" && check.required) && (
                <details className="cms-details cms-commerce-check-details">
                  <summary>
                    {snapshot.connection.checks.filter(check => check.state === "ready" && check.required).length}
                    {" " + t("Voraussetzungen eingerichtet")}
                  </summary>
                  <SetupChecks
                    checks={snapshot.connection.checks.filter(check => check.state === "ready" && check.required)}
                    onProducts={() => setTab("products")}
                    onSettings={onOpenSettings}
                  />
                </details>
              )}
              <details className="cms-details cms-commerce-check-details">
                <summary>{t("Optional: Bestellmails und PayPal")}</summary>
                <SetupChecks
                  checks={snapshot.connection.checks.filter(check => !check.required)}
                  onProducts={() => setTab("products")}
                  onSettings={onOpenSettings}
                />
              </details>
            </>
          )}
          {loading && !snapshot && <p role="status">{t("Einrichtungsstand wird geladen …")}</p>}
          <div className="cms-commerce-setup-help">
            <h3>{t("Zahlungen über Stripe Checkout")}</h3>
            <p>
              {t(
                "Kartenzahlung und optional PayPal laufen über das eigene Stripe-Konto. Zahlungsdaten werden auf der gehosteten Stripe-Kasse eingegeben. Die serverseitige Einrichtung übernimmt Ihr technischer Ansprechpartner; Zugangsschlüssel gehören nicht in Website-Inhalte.",
              )}
            </p>
            <p>
              {t(
                "„Eingerichtet“ bestätigt die vorhandene Konfiguration. Freigabe des Händlerkontos und Zahlungsarten müssen vor dem Verkaufsstart beim Anbieter geprüft werden.",
              )}
            </p>
          </div>
          <div className="cms-commerce-setup-help">
            <h3>{t("Shop-Seiten und Warenkorb")}</h3>
            <p>
              {pageRoutes.catalog
                ? t("Produktübersicht: {0}", { 0: pageRoutes.catalog.href })
                : t("Eine Produktübersicht fehlt noch.")}
              <br />
              {pageRoutes.cart
                ? t("Warenkorb: {0}", { 0: pageRoutes.cart.href })
                : t("Eine Warenkorbseite fehlt noch.")}
            </p>
            <p>
              {t(
                "Vorhandene Seiten bleiben erhalten. Fehlende Shop-Seiten und ihre Menülinks lassen sich im aktuellen Entwurf vorbereiten. Prüfen Sie anschließend Vorschau und Navigation, speichern Sie den Entwurf und veröffentlichen Sie die Website.",
              )}
            </p>
            {(!pageRoutes.catalog || !pageRoutes.cart) && (
              <Button
                disabled={!content.config.modules?.creator?.enabled && !content.config.modules?.commerce}
                onClick={() => {
                  const next = prepareCommercePages(content);
                  onChange(next);
                  setNotice(
                    "Die Shop-Seiten sind im Browser-Entwurf vorbereitet. Bitte prüfen, speichern und anschließend veröffentlichen.",
                  );
                }}
              >
                {t("Shop-Seiten im Entwurf vorbereiten")}
              </Button>
            )}
            {onOpenEditor && <Button onClick={onOpenEditor}>{t("Seitenvorschau öffnen")}</Button>}
          </div>
          <div className="cms-commerce-setup-help">
            <h3>{t("Versand")}</h3>
            <Button onClick={() => setTab("shipping")}>{t("Liefergebiete verwalten")}</Button>
            <p>
              {t(
                "Versandkosten gelten nur für Versandprodukte. Lieferländer, Preise und Freigrenzen verwalten Sie unter „Versand“. Ohne eigene Liefergebiete gilt die bisherige Pauschale.",
              )}
            </p>
            <div className="cms-form-grid">
              <Field
                label={t("Versandkosten in EUR")}
                hint={
                  shippingInvalid
                    ? t("Bitte gültige Beträge verwenden. Versandkosten: 0 bis 1.000 €.")
                    : t("0 = kostenloser Versand.")
                }
              >
                <Input
                  inputMode="decimal"
                  value={numberDrafts.shipping ?? String(config.shippingCents / 100)}
                  aria-invalid={shippingInvalid}
                  onChange={event =>
                    number("shipping", event.target.value, value =>
                      change({ ...config, shippingCents: Math.round(value * 100) }),
                    )
                  }
                />
              </Field>
              <Field
                label={t("Kostenloser Versand ab EUR")}
                hint={t("Optional. Leer lassen, um diese Schwelle auszuschalten.")}
              >
                <Input
                  inputMode="decimal"
                  value={
                    numberDrafts.freeShipping ??
                    (config.freeShippingAboveCents === undefined ? "" : String(config.freeShippingAboveCents / 100))
                  }
                  onChange={event => {
                    const value = event.target.value;
                    setNumberDrafts(previous => ({ ...previous, freeShipping: value }));
                    change({
                      ...config,
                      freeShippingAboveCents: value.trim()
                        ? Math.round(Number(value.replace(",", ".")) * 100)
                        : undefined,
                    });
                  }}
                />
              </Field>
            </div>
          </div>
          <div className="cms-commerce-setup-help">
            <h3>{t("Dateien und Bestellmails")}</h3>
            <p>
              {t(
                "Digitale Produkte zuerst als Entwurf speichern, dann die geschützte Datei beim Produkt hochladen. Die Datei bleibt privat. Erst die bestätigte Zahlung gibt den persönlichen Download-Zugang frei.",
              )}
            </p>
            <p>
              {t(
                "Für Bestellmails muss der eigene E-Mail-Versand eingerichtet sein. Eine gespeicherte Bestellung bleibt auch bei fehlgeschlagenem Versand erhalten.",
              )}
            </p>
            {onOpenSettings && <Button onClick={onOpenSettings}>{t("E-Mail-Einstellungen öffnen")}</Button>}
          </div>
        </section>
      )}
    </div>
  );
}
