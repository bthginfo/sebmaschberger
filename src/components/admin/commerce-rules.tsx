"use client";
import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { SiteModules } from "@/lib/types";
import { DELIVERY_COUNTRIES, catalogRuleIssues } from "@/lib/commerce/pricing";
import { Button, Field, Input, Textarea, Select, Toggle, Notice } from "./admin-ui";
import { BusinessNumberInput } from "./business-number-input";
import { useAdminLanguage } from "@/components/admin/admin-language";
type Config = NonNullable<SiteModules["commerce"]>;
export function CommerceRules({
  tab,
  config,
  onChange,
}: {
  tab: "groups" | "taxes" | "shipping";
  config: Config;
  onChange: (config: Config) => void;
}) {
  const { t } = useAdminLanguage();
  // A half-typed rate is not a number yet; say so instead of showing "NaN %".
  const rateLabel = (rate: number | undefined) =>
    rate !== undefined && Number.isFinite(rate) ? `${rate.toLocaleString("de-DE")} %` : t("Satz prüfen");
  const [selected, setSelected] = useState("");
  const groups = config.productGroups || [],
    rules = config.taxRules || [],
    zones = config.shippingZones || [];
  const list = tab === "groups" ? groups : tab === "taxes" ? rules : zones,
    active = list.some(x => x.id === selected) ? selected : list[0]?.id;
  const issues = catalogRuleIssues(config);
  function add() {
    const id = crypto.randomUUID();
    if (tab === "groups")
      onChange({ ...config, productGroups: [...groups, { id, name: "Neue Produktgruppe", description: "" }] });
    else if (tab === "taxes")
      onChange({ ...config, taxRules: [...rules, { id, name: "Neue Steuerregel", rate: 0, note: "" }] });
    else
      onChange({
        ...config,
        shippingZones: [...zones, { id, name: "Neues Liefergebiet", countries: [], shippingCents: 0, active: true }],
      });
    setSelected(id);
  }
  return (
    <section className="commerce-rules">
      <header className="commerce-rules-heading">
        <div>
          <h2>{tab === "groups" ? t("Produktgruppen") : tab === "taxes" ? t("Steuerregeln") : t("Liefergebiete")}</h2>
          <p>
            {tab === "groups"
              ? t("Ordnen Sie Ihr Sortiment. Kunden können die Gruppen im Shop auswählen.")
              : tab === "taxes"
                ? t("Wählen Sie pro Produkt eine klare Preisregel. Alle Shop-Preise sind Endpreise.")
                : t("Länder, Versandkosten und Versandfreigrenzen direkt hier verwalten.")}
          </p>
        </div>
        <Button onClick={add} disabled={list.length >= (tab === "groups" ? 50 : tab === "taxes" ? 30 : 20)}>
          <Plus size={16} />
          {tab === "groups" ? t("Gruppe anlegen") : tab === "taxes" ? t("Regel anlegen") : t("Liefergebiet anlegen")}
        </Button>
      </header>
      {issues.length > 0 && (
        <Notice tone="error">
          <strong>{t("Noch vervollständigen:")}</strong>
          <ul>
            {issues.slice(0, 5).map(issue => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </Notice>
      )}
      <div className="commerce-rules-layout">
        <nav
          aria-label={
            tab === "groups"
              ? t("Produktgruppe auswählen")
              : tab === "taxes"
                ? t("Steuerregel auswählen")
                : t("Liefergebiet auswählen")
          }
        >
          {list.map(item => (
            <button
              type="button"
              key={item.id}
              aria-current={active === item.id ? "page" : undefined}
              onClick={() => setSelected(item.id)}
            >
              <strong>{item.name || t("Ohne Namen")}</strong>
              <span>
                {tab === "groups"
                  ? t("{0} Produkte", { 0: config.products.filter(p => p.groupId === item.id).length })
                  : tab === "taxes"
                    ? rateLabel(rules.find(r => r.id === item.id)?.rate)
                    : zones
                        .find(z => z.id === item.id)
                        ?.countries.map(c => DELIVERY_COUNTRIES[c] || c)
                        .join(", ") || t("Länder auswählen")}
              </span>
            </button>
          ))}
        </nav>
        <div className="commerce-rule-editor">
          {!list.length ? (
            <div className="cms-commerce-setup-help">
              <h3>
                {tab === "groups"
                  ? t("Mehr Übersicht im Sortiment.")
                  : tab === "taxes"
                    ? t("Steuern bewusst festlegen.")
                    : t("Passende Liefergebiete anlegen.")}
              </h3>
              <p>
                {tab === "taxes"
                  ? t(
                      "Eine Regel enthält einen Namen, den gewählten Steuersatz und bei Bedarf einen Hinweis. Sobald Regeln eingerichtet sind, braucht jedes aktive Produkt eine Auswahl.",
                    )
                  : tab === "shipping"
                    ? t(
                        "Zum Beispiel Deutschland mit einer Versandpauschale und ein weiteres Gebiet für Österreich und die Schweiz. Regeln gelten erst nach Speichern und Veröffentlichen.",
                      )
                    : t("Legen Sie zum Beispiel Merch, Downloads und persönliche Leistungen als Gruppen an.")}
              </p>
            </div>
          ) : tab === "groups" ? (
            groups
              .filter(x => x.id === active)
              .map(group => (
                <div key={group.id}>
                  <Field label={t("Name der Produktgruppe")}>
                    <Input
                      maxLength={120}
                      value={group.name}
                      onChange={e =>
                        onChange({
                          ...config,
                          productGroups: groups.map(g => (g.id === group.id ? { ...g, name: e.target.value } : g)),
                        })
                      }
                    />
                  </Field>
                  <Field label={t("Beschreibung")} hint={t("Optional. Hilft bei der Einordnung des Sortiments.")}>
                    <Textarea
                      maxLength={500}
                      rows={3}
                      value={group.description || ""}
                      onChange={e =>
                        onChange({
                          ...config,
                          productGroups: groups.map(g =>
                            g.id === group.id ? { ...g, description: e.target.value } : g,
                          ),
                        })
                      }
                    />
                  </Field>
                  <Button
                    disabled={config.products.some(p => p.groupId === group.id)}
                    onClick={() => {
                      if (window.confirm(t("Diese leere Produktgruppe entfernen?")))
                        onChange({ ...config, productGroups: groups.filter(g => g.id !== group.id) });
                    }}
                  >
                    <Trash2 size={15} />
                    {t("Leere Gruppe entfernen")}
                  </Button>
                  {config.products.some(p => p.groupId === group.id) && (
                    <p className="cms-hint">{t("Ordnen Sie die Produkte zuerst einer anderen Gruppe zu.")}</p>
                  )}
                </div>
              ))
          ) : tab === "taxes" ? (
            rules
              .filter(x => x.id === active)
              .map(rule => (
                <div key={rule.id}>
                  <Field label={t("Name der Steuerregel")}>
                    <Input
                      maxLength={100}
                      value={rule.name}
                      onChange={e =>
                        onChange({
                          ...config,
                          taxRules: rules.map(r => (r.id === rule.id ? { ...r, name: e.target.value } : r)),
                        })
                      }
                    />
                  </Field>
                  <Field
                    label={t("Umsatzsteuer in Prozent")}
                    hint={t("Der Satz ist im Endpreis enthalten, er wird nicht aufgeschlagen.")}
                  >
                    <BusinessNumberInput
                      value={rule.rate}
                      min={0}
                      max={100}
                      onChange={v =>
                        onChange({
                          ...config,
                          taxRules: rules.map(r => (r.id === rule.id ? { ...r, rate: v ?? Number.NaN } : r)),
                        })
                      }
                    />
                  </Field>
                  <Field
                    label={t("Steuerhinweis")}
                    hint={t("Optional, zum Beispiel die für Ihr Unternehmen zutreffende Steuerbefreiung.")}
                  >
                    <Textarea
                      rows={3}
                      maxLength={400}
                      value={rule.note || ""}
                      onChange={e =>
                        onChange({
                          ...config,
                          taxRules: rules.map(r => (r.id === rule.id ? { ...r, note: e.target.value } : r)),
                        })
                      }
                    />
                  </Field>
                  <p className="cms-hint">
                    {t(
                      "Diese feste Regel wird den ausgewählten Produkten zugeordnet. Eine automatische länderabhängige Steuerbestimmung ist damit nicht aktiviert.",
                    )}
                  </p>
                  <Button
                    disabled={
                      config.products.some(p => p.taxRuleId === rule.id) || zones.some(z => z.taxRuleId === rule.id)
                    }
                    onClick={() => {
                      if (window.confirm(t("Diese ungenutzte Steuerregel entfernen?")))
                        onChange({ ...config, taxRules: rules.filter(r => r.id !== rule.id) });
                    }}
                  >
                    <Trash2 size={15} />
                    {t("Ungenutzte Regel entfernen")}
                  </Button>
                </div>
              ))
          ) : (
            zones
              .filter(x => x.id === active)
              .map(zone => (
                <div key={zone.id}>
                  <Field label={t("Name des Liefergebiets")}>
                    <Input
                      maxLength={100}
                      value={zone.name}
                      onChange={e =>
                        onChange({
                          ...config,
                          shippingZones: zones.map(z => (z.id === zone.id ? { ...z, name: e.target.value } : z)),
                        })
                      }
                    />
                  </Field>
                  <Field label={t("Land hinzufügen")} hint={t("Jedes Land gehört zu höchstens einem aktiven Gebiet.")}>
                    <Select
                      value=""
                      onChange={e => {
                        if (e.target.value)
                          onChange({
                            ...config,
                            shippingZones: zones.map(z =>
                              z.id === zone.id ? { ...z, countries: [...z.countries, e.target.value] } : z,
                            ),
                          });
                      }}
                    >
                      <option value="">{t("Land auswählen")}</option>
                      {Object.entries(DELIVERY_COUNTRIES)
                        .filter(
                          ([code]) =>
                            !zone.countries.includes(code) &&
                            !zones.some(z => z.id !== zone.id && z.active && z.countries.includes(code)),
                        )
                        .map(([code, name]) => (
                          <option value={code} key={code}>
                            {name}
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <div className="commerce-country-chips">
                    {zone.countries.map(c => (
                      <button
                        type="button"
                        key={c}
                        aria-label={t("{0} aus dem Liefergebiet entfernen", { 0: DELIVERY_COUNTRIES[c] })}
                        onClick={() =>
                          onChange({
                            ...config,
                            shippingZones: zones.map(z =>
                              z.id === zone.id ? { ...z, countries: z.countries.filter(v => v !== c) } : z,
                            ),
                          })
                        }
                      >
                        {DELIVERY_COUNTRIES[c]}
                        <X size={13} />
                      </button>
                    ))}
                  </div>
                  <div className="cms-form-grid">
                    <Field label={t("Versandkosten in EUR")}>
                      <BusinessNumberInput
                        value={zone.shippingCents}
                        money
                        max={100000}
                        onChange={v =>
                          onChange({
                            ...config,
                            shippingZones: zones.map(z =>
                              z.id === zone.id ? { ...z, shippingCents: v ?? Number.NaN } : z,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label={t("Kostenlos ab EUR")} hint={t("Optional. Leer = keine Versandfreigrenze.")}>
                      <BusinessNumberInput
                        value={zone.freeAboveCents}
                        optional
                        money
                        max={10000000}
                        onChange={v =>
                          onChange({
                            ...config,
                            shippingZones: zones.map(z => (z.id === zone.id ? { ...z, freeAboveCents: v } : z)),
                          })
                        }
                      />
                    </Field>
                  </div>
                  {rules.length > 0 && (
                    <Field label={t("Steuerregel für Versandkosten")}>
                      <Select
                        value={zone.taxRuleId || ""}
                        onChange={e =>
                          onChange({
                            ...config,
                            shippingZones: zones.map(z =>
                              z.id === zone.id ? { ...z, taxRuleId: e.target.value || undefined } : z,
                            ),
                          })
                        }
                      >
                        <option value="">{t("Steuerregel wählen")}</option>
                        {rules.map(r => (
                          <option key={r.id} value={r.id}>
                            {r.name} · {rateLabel(r.rate)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  <Toggle
                    label={t("Liefergebiet anbieten")}
                    checked={zone.active}
                    onChange={active =>
                      onChange({ ...config, shippingZones: zones.map(z => (z.id === zone.id ? { ...z, active } : z)) })
                    }
                  />
                  <p className="cms-hint">
                    {t(
                      "Das Lieferland wird vor der Kasse gewählt. Die Kasse lässt anschließend ausschließlich dieses Land zu. Bereits begonnene Bestellungen behalten ihren bestätigten Preis.",
                    )}
                  </p>
                  <Button
                    onClick={() => {
                      if (
                        window.confirm(
                          t("Dieses Liefergebiet aus dem Entwurf entfernen? Bestehende Bestellungen bleiben erhalten."),
                        )
                      )
                        onChange({ ...config, shippingZones: zones.filter(z => z.id !== zone.id) });
                    }}
                  >
                    <Trash2 size={15} />
                    {t("Liefergebiet entfernen")}
                  </Button>
                </div>
              ))
          )}
        </div>
      </div>
    </section>
  );
}
