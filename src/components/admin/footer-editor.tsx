"use client";

import { LinkPicker } from "./link-picker";

import type { FooterConfig, NavItem, SiteConfig } from "@/lib/types";
import { footerConfig } from "@/lib/site-config";
import { ArrowDown, ArrowUp, Button, Field, IconButton, Input, Plus, Toggle, Trash2, newId } from "./admin-ui";
import { useAdminLanguage } from "@/components/admin/admin-language";

type ConfigEditorProps = { config: SiteConfig; onChange: (config: SiteConfig) => void };

function LinkList({
  links,
  onChange,
  label,
}: {
  links: NavItem[];
  onChange: (links: NavItem[]) => void;
  label: string;
}) {
  const { t } = useAdminLanguage();
  function move(index: number, direction: number) {
    const next = [...links];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }
  return (
    <div className="cms-footer-link-list">
      {links.map((link, index) => (
        <div className="cms-footer-link-row" key={index}>
          <div>
            <Field label={t("{0} {1} · Bezeichnung", { 0: label, 1: index + 1 })}>
              <Input
                value={link.label}
                placeholder={t("Bezeichnung des Links")}
                onChange={event =>
                  onChange(
                    links.map((item, position) => (position === index ? { ...item, label: event.target.value } : item)),
                  )
                }
              />
            </Field>
            <Field label={t("Linkziel")}>
              <LinkPicker
                allowEmpty={false}
                label={t("Ziel für {0} {1}", { 0: label, 1: index + 1 })}
                value={link.href}
                onChange={href =>
                  onChange(links.map((item, position) => (position === index ? { ...item, href } : item)))
                }
              />
            </Field>
          </div>
          <div className="cms-row">
            <IconButton
              label={t("{0} {1} nach oben verschieben", { 0: label, 1: index + 1 })}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUp size={15} />
            </IconButton>
            <IconButton
              label={t("{0} {1} nach unten verschieben", { 0: label, 1: index + 1 })}
              disabled={index === links.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown size={15} />
            </IconButton>
            <IconButton
              label={t("{0} {1} entfernen", { 0: label, 1: index + 1 })}
              onClick={() => onChange(links.filter((_, position) => position !== index))}
            >
              <Trash2 size={15} />
            </IconButton>
          </div>
        </div>
      ))}
      <Button onClick={() => onChange([...links, { label: "", href: "" }])}>
        <Plus size={15} />
        {t("Link hinzufügen")}
      </Button>
    </div>
  );
}

export function NavigationEditor({ config, onChange }: ConfigEditorProps) {
  const { t } = useAdminLanguage();
  return (
    <div className="cms-form-section cms-footer-editor">
      <h3>{t("Hauptnavigation")}</h3>
      <p>
        {t(
          "Wählen Sie für jeden Menüpunkt eine Seite, einen Abschnitt oder eine andere Adresse. Mit den Pfeilen ändern Sie die Reihenfolge.",
        )}
      </p>
      <LinkList
        label={t("Menüpunkt")}
        links={config.navigation}
        onChange={navigation => onChange({ ...config, navigation })}
      />
    </div>
  );
}

export function FooterEditor({ config, onChange }: ConfigEditorProps) {
  const { t } = useAdminLanguage();
  const footer = footerConfig(config);
  function field<K extends keyof FooterConfig>(key: K, value: FooterConfig[K]) {
    onChange({ ...config, footer: { ...footer, [key]: value } });
  }
  function moveColumn(index: number, direction: number) {
    const columns = [...footer.columns];
    const target = index + direction;
    if (target < 0 || target >= columns.length) return;
    [columns[index], columns[target]] = [columns[target], columns[index]];
    field("columns", columns);
  }
  return (
    <div className="cms-footer-editor">
      <div className="cms-form-section">
        <h3>{t("Marke & Kontaktaufruf im Footer")}</h3>
        <p>
          {t(
            "Der Footer ist der untere Bereich jeder Seite. Seine Angaben werden in allen fünf Gestaltungen verwendet.",
          )}
        </p>
        <Field label={t("Markenname im Footer")}>
          <Input value={footer.brandText} onChange={event => field("brandText", event.target.value)} />
        </Field>
        <div className="cms-form-grid">
          <Field label={t("Kontaktaufruf · Beschriftung")}>
            <Input
              value={footer.ctaLabel}
              placeholder={t("Beschriftung")}
              onChange={event => field("ctaLabel", event.target.value)}
            />
          </Field>
          <Field label={t("Kontaktaufruf · Linkziel")}>
            <LinkPicker
              allowEmpty={false}
              label={t("Ziel des Kontaktaufrufs im Fußbereich")}
              value={footer.ctaHref}
              onChange={href => field("ctaHref", href)}
            />
          </Field>
        </div>
      </div>
      <div className="cms-form-section">
        <h3>{t("Angaben ein- und ausblenden")}</h3>
        <Toggle
          label={t("Anschrift anzeigen")}
          checked={footer.showAddress}
          onChange={value => field("showAddress", value)}
        />
        {footer.showAddress && (
          <Field label={t("Überschrift der Anschrift")}>
            <Input value={footer.addressHeading} onChange={event => field("addressHeading", event.target.value)} />
          </Field>
        )}
        <Toggle
          label={t("Kontaktdaten anzeigen")}
          checked={footer.showContact}
          onChange={value => field("showContact", value)}
        />
        {footer.showContact && (
          <Field label={t("Überschrift der Kontaktdaten")}>
            <Input value={footer.contactHeading} onChange={event => field("contactHeading", event.target.value)} />
          </Field>
        )}
        <Toggle
          label={t("Öffnungszeiten anzeigen")}
          checked={footer.showHours}
          onChange={value => field("showHours", value)}
        />
        <Toggle
          label={t("Cookie-Einstellungen verlinken")}
          checked={footer.showCookieSettings}
          onChange={value => field("showCookieSettings", value)}
          hint={t("Der Link wird angezeigt, wenn das Einwilligungsbanner aktiviert ist.")}
        />
        <Toggle
          label={t("Zum Seitenanfang anzeigen")}
          checked={footer.showBackToTop}
          onChange={value => field("showBackToTop", value)}
        />
        <Field label={t("Überschrift der Seitennavigation")}>
          <Input value={footer.navigationHeading} onChange={event => field("navigationHeading", event.target.value)} />
        </Field>
      </div>
      <div className="cms-form-section">
        <div className="cms-inline-heading">
          <h3>{t("Linkspalten")}</h3>
          <span className="cms-count">{footer.columns.length}</span>
        </div>
        <p>{t("Ergänzen Sie eigene Spalten und Links. Mit den Pfeilen legen Sie die Reihenfolge fest.")}</p>
        {footer.columns.map((column, index) => (
          <details key={column.id} className="cms-footer-column" open>
            <summary>
              <span>{column.title || t("Spalte {0}", { 0: index + 1 })}</span>
              <span>
                {column.links.length} {column.links.length === 1 ? "Link" : "Links"}
              </span>
            </summary>
            <div>
              <div className="cms-footer-column-controls">
                <IconButton
                  label={t("Spalte {0} nach vorn verschieben", { 0: index + 1 })}
                  disabled={index === 0}
                  onClick={() => moveColumn(index, -1)}
                >
                  <ArrowUp size={15} />
                </IconButton>
                <IconButton
                  label={t("Spalte {0} nach hinten verschieben", { 0: index + 1 })}
                  disabled={index === footer.columns.length - 1}
                  onClick={() => moveColumn(index, 1)}
                >
                  <ArrowDown size={15} />
                </IconButton>
                <IconButton
                  label={t("Spalte {0} entfernen", { 0: index + 1 })}
                  onClick={() =>
                    field(
                      "columns",
                      footer.columns.filter(item => item.id !== column.id),
                    )
                  }
                >
                  <Trash2 size={15} />
                </IconButton>
              </div>
              <Field label={t("Spaltenüberschrift")}>
                <Input
                  value={column.title}
                  placeholder={t("Überschrift dieser Linkgruppe")}
                  onChange={event =>
                    field(
                      "columns",
                      footer.columns.map(item =>
                        item.id === column.id ? { ...item, title: event.target.value } : item,
                      ),
                    )
                  }
                />
              </Field>
              <LinkList
                label="Link"
                links={column.links}
                onChange={links =>
                  field(
                    "columns",
                    footer.columns.map(item => (item.id === column.id ? { ...item, links } : item)),
                  )
                }
              />
            </div>
          </details>
        ))}
        <Button onClick={() => field("columns", [...footer.columns, { id: newId(), title: "", links: [] }])}>
          <Plus size={15} />
          {t("Spalte hinzufügen")}
        </Button>
      </div>
      <div className="cms-form-section">
        <h3>{t("Rechtliche Links")}</h3>
        <p>
          {t(
            "Diese Links erscheinen in der unteren Fußzeile. Achten Sie darauf, dass Impressum und Datenschutzerklärung leicht erreichbar bleiben.",
          )}
        </p>
        <LinkList
          label={t("Rechtlicher Link")}
          links={footer.legalLinks}
          onChange={links => field("legalLinks", links)}
        />
      </div>
      <div className="cms-form-section">
        <h3>{t("Copyright-Zeile")}</h3>
        <Field
          label={t("Text der Fußzeile")}
          hint={t("{year} wird durch das aktuelle Jahr ersetzt, {name} durch den Namen der Website.")}
        >
          <Input value={footer.copyright} onChange={event => field("copyright", event.target.value)} />
        </Field>
        <p className="cms-footer-copyright-preview">
          {t("Vorschau:") + " "}
          {footer.copyright.replaceAll("{year}", String(new Date().getFullYear())).replaceAll("{name}", config.name)}
        </p>
      </div>
    </div>
  );
}
