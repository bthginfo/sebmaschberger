"use client";
import { useEffect, useState } from "react";
import { Save, ImagePlus, Eye, SlidersHorizontal, RotateCcw } from "lucide-react";
import { Button, Field, Input, Select, Textarea, Toggle, Notice, api, errorMessage } from "./admin-ui";
import type { BusinessSettings } from "@/lib/business/settings";
import type { DocumentDesign } from "@/lib/business/design";
import { defaultEmailTemplates } from "@/lib/email-templates";
import { BusinessPdfPreview } from "./business-pdf-preview";
import "@/styles/business-studio.css";
import { useAdminLanguage } from "@/components/admin/admin-language";
const kinds = [
  { id: "order", label: "Bestellbestätigung" },
  { id: "refund", label: "Vollständige Rückerstattung" },
  { id: "partialRefund", label: "Teilrückerstattung" },
  { id: "contact", label: "Neue Kontaktanfrage" },
] as const;
type EmailKind = (typeof kinds)[number]["id"];
export function BusinessStudio({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { t } = useAdminLanguage();
  const [settings, setSettings] = useState<BusinessSettings | null>(null),
    [saved, setSaved] = useState(""),
    [tab, setTab] = useState<"document" | "email" | "sender">("document"),
    [pane, setPane] = useState<"preview" | "edit">("preview"),
    [emailKind, setEmailKind] = useState<EmailKind>("order"),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [bytes, setBytes] = useState<Uint8Array | null>(null),
    [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  const dirty = Boolean(settings && JSON.stringify(settings) !== saved);
  useEffect(() => {
    const abort = new AbortController();
    void api<{ settings: BusinessSettings }>("/api/admin/business-documents", { signal: abort.signal })
      .then(r => {
        if (!abort.signal.aborted) {
          setSettings(r.settings);
          setSaved(JSON.stringify(r.settings));
        }
      })
      .catch(e => {
        if (!abort.signal.aborted) setError(errorMessage(e));
      });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!settings) return;
    const { revision, ...input } = settings;
    const abort = new AbortController(),
      timer = setTimeout(async () => {
        setLoading(true);
        try {
          const r = await fetch("/api/admin/business-documents", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: tab === "email" ? "email" : "pdf", settings: input, emailKind }),
            signal: abort.signal,
          });
          if (!r.ok) {
            const v = await r.json();
            throw new Error(v.error || "Die Vorschau konnte nicht erstellt werden.");
          }
          if (tab === "email") {
            const v = await r.json();
            if (!abort.signal.aborted) setMail(v);
          } else {
            const v = new Uint8Array(await r.arrayBuffer());
            if (!abort.signal.aborted) setBytes(v);
          }
          if (!abort.signal.aborted) setError("");
        } catch (e) {
          if (!abort.signal.aborted) setError(errorMessage(e));
        } finally {
          if (!abort.signal.aborted) setLoading(false);
        }
      }, 550);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [settings, tab, emailKind]);
  function design<K extends keyof DocumentDesign>(key: K, value: DocumentDesign[K]) {
    setSettings(s => (s ? { ...s, design: { ...s.design, [key]: value } } : s));
  }
  function profile<K extends keyof BusinessSettings["profile"]>(key: K, value: BusinessSettings["profile"][K]) {
    setSettings(s => (s ? { ...s, profile: { ...s.profile, [key]: value } } : s));
  }
  async function save() {
    if (!settings || busy) return;
    setBusy(true);
    setError("");
    try {
      const { revision, ...input } = settings;
      const result = await api<{ settings: BusinessSettings }>("/api/admin/business-documents", {
        method: "POST",
        body: JSON.stringify({ action: "save", settings: input, baseRevision: revision }),
      });
      setSettings(result.settings);
      setSaved(JSON.stringify(result.settings));
      setNotice(
        "Gespeichert. Neue Belege und E-Mails verwenden Ihre Vorlagen. Bestehende Bestellbelege bleiben unverändert.",
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function logo(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error("Bitte ein Logo bis 2 MB wählen.");
      const r = await fetch("/api/admin/business-documents", {
          method: "POST",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        }),
        v = await r.json();
      if (!r.ok) throw new Error(v.error || "Das Logo konnte nicht geladen werden.");
      design("logoDataUrl", v.logoDataUrl);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (!settings)
    return (
      <div className="cms-page">
        <div className="cms-page-heading">
          <h1>{t("Vorlagen")}</h1>
        </div>
        {error ? <Notice tone="error">{t(error)}</Notice> : <p role="status">{t("Ihre Vorlagen werden geladen …")}</p>}
      </div>
    );
  const d = settings.design,
    subjectKey = (emailKind + "Subject") as keyof typeof defaultEmailTemplates,
    bodyKey = (emailKind + "Body") as keyof typeof defaultEmailTemplates;
  const preview = (
    <div className={`business-preview ${pane !== "preview" ? "business-mobile-hidden" : ""}`}>
      {tab === "email" ? (
        <section className="business-mail-preview">
          <div className="business-preview-bar">
            <strong>{mail?.subject || t("E-Mail-Vorschau")}</strong>
            <span aria-live="polite">{loading ? t("Wird aktualisiert …") : t("Beispieldaten · kein Versand")}</span>
          </div>
          <iframe
            title={t("Gestaltete E-Mail-Vorschau")}
            srcDoc={mail?.html || ""}
            sandbox=""
            referrerPolicy="no-referrer"
          />
        </section>
      ) : (
        <BusinessPdfPreview bytes={bytes} loading={loading} />
      )}
    </div>
  );
  return (
    <div className="cms-page">
      <div className="cms-page-heading">
        <div>
          <h1>{t("Vorlagen")}</h1>
          <p>{t("Logo, Belege und automatische E-Mails. Direkt mit Vorschau.")}</p>
        </div>
        <Button variant="primary" busy={busy} disabled={!dirty} onClick={() => void save()}>
          <Save size={16} />
          {t("Vorlagen speichern")}
        </Button>
      </div>
      {error && <Notice tone="error">{t(error)}</Notice>}
      {notice && <Notice>{t(notice)}</Notice>}
      <nav className="business-kind-tabs" aria-label={t("Vorlagenbereiche")}>
        {(
          [
            { id: "document", label: "Dokumente" },
            { id: "email", label: "E-Mails" },
            { id: "sender", label: "Absender" },
          ] as const
        ).map(item => (
          <button
            type="button"
            key={item.id}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </nav>
      {tab === "email" && (
        <Field label={t("Nachricht auswählen")}>
          <Select value={emailKind} onChange={e => setEmailKind(e.target.value as EmailKind)}>
            {kinds.map(k => (
              <option value={k.id} key={k.id}>
                {t(k.label)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="business-mobile-tabs">
        <button type="button" className={pane === "preview" ? "active" : ""} onClick={() => setPane("preview")}>
          <Eye size={16} />
          {t("Vorschau")}
        </button>
        <button type="button" className={pane === "edit" ? "active" : ""} onClick={() => setPane("edit")}>
          <SlidersHorizontal size={16} />
          {t("Bearbeiten")}
        </button>
      </div>
      <div className="business-layout">
        {preview}
        <div className={`business-editor ${pane !== "edit" ? "business-mobile-hidden" : ""}`}>
          <fieldset className="business-fields" disabled={busy}>
            {tab === "document" ? (
              <>
                <h2>{t("Ihre Gestaltung")}</h2>
                <Field label={t("Markenname")}>
                  <Input maxLength={100} value={d.brandName} onChange={e => design("brandName", e.target.value)} />
                </Field>
                <div className="business-logo-control">
                  {d.logoDataUrl && <img src={d.logoDataUrl} alt={t("Aktuelles Logo")} />}
                  <label className="cms-button">
                    <ImagePlus size={16} />
                    {t("Logo hochladen")}
                    <input
                      className="cms-sr-only"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={e => void logo(e.target.files?.[0])}
                    />
                  </label>
                  {d.logoDataUrl && (
                    <Button variant="quiet" onClick={() => design("logoDataUrl", "")}>
                      {t("Logo entfernen")}
                    </Button>
                  )}
                  <small>{t("PNG, JPEG oder WebP · bis 2 MB. Wird vor Verwendung sicher aufbereitet.")}</small>
                </div>
                <Field label="Layout">
                  <Select value={d.layout} onChange={e => design("layout", e.target.value as DocumentDesign["layout"])}>
                    <option value="editorial">{t("Klar & großzügig")}</option>
                    <option value="classic">{t("Klassisch")}</option>
                    <option value="compact">{t("Kompakt")}</option>
                  </Select>
                </Field>
                <div className="cms-form-grid">
                  <Field label={t("Akzentfarbe")}>
                    <Input type="color" value={d.accent} onChange={e => design("accent", e.target.value)} />
                  </Field>
                  <Field label={t("Textfarbe")}>
                    <Input type="color" value={d.ink} onChange={e => design("ink", e.target.value)} />
                  </Field>
                </div>
                <Field label={t("Schrift der PDFs")}>
                  <Select value={d.font} onChange={e => design("font", e.target.value as DocumentDesign["font"])}>
                    <option value="outfit">Outfit</option>
                    <option value="manrope">Manrope</option>
                  </Select>
                </Field>
                <Field label={t("Abschlusstext")}>
                  <Textarea
                    rows={3}
                    maxLength={500}
                    value={d.paymentNote}
                    onChange={e => design("paymentNote", e.target.value)}
                  />
                </Field>
                <Field label={t("Zusätzliche Fußzeile")} hint={t("Die Anbieterangaben werden zusätzlich eingefügt.")}>
                  <Textarea
                    rows={3}
                    maxLength={500}
                    value={d.footer}
                    onChange={e => design("footer", e.target.value)}
                  />
                </Field>
                <details className="business-advanced">
                  <summary>{t("Weitere Gestaltung")}</summary>
                  <div className="cms-form-grid">
                    <Field label={t("Papierfarbe")}>
                      <Input type="color" value={d.paper} onChange={e => design("paper", e.target.value)} />
                    </Field>
                    <Field label={t("E-Mail-Hintergrund")}>
                      <Input
                        type="color"
                        value={d.emailBackground}
                        onChange={e => design("emailBackground", e.target.value)}
                      />
                    </Field>
                    <Field label={t("Logobreite")}>
                      <Input
                        type="number"
                        min={60}
                        max={200}
                        value={d.logoWidth}
                        onChange={e => design("logoWidth", Number(e.target.value))}
                      />
                    </Field>
                    <Field label={t("Logoposition")}>
                      <Select
                        value={d.logoAlign}
                        onChange={e => design("logoAlign", e.target.value as "left" | "right")}
                      >
                        <option value="left">{t("Linksbündig")}</option>
                        <option value="right">{t("Rechts")}</option>
                      </Select>
                    </Field>
                    <Field label={t("E-Mail-Button: Rundung")}>
                      <Input
                        type="number"
                        min={0}
                        max={20}
                        value={d.buttonRadius}
                        onChange={e => design("buttonRadius", Number(e.target.value))}
                      />
                    </Field>
                  </div>
                </details>
              </>
            ) : tab === "email" ? (
              <>
                <h2>{t(kinds.find(k => k.id === emailKind)?.label ?? "")}</h2>
                <Field label={t("Betreff")}>
                  <Input
                    maxLength={200}
                    value={settings.templates[subjectKey] ?? defaultEmailTemplates[subjectKey]}
                    onChange={e =>
                      setSettings({ ...settings, templates: { ...settings.templates, [subjectKey]: e.target.value } })
                    }
                  />
                </Field>
                <Field label={t("Nachricht")}>
                  <Textarea
                    rows={13}
                    maxLength={10000}
                    value={settings.templates[bodyKey] ?? defaultEmailTemplates[bodyKey]}
                    onChange={e =>
                      setSettings({ ...settings, templates: { ...settings.templates, [bodyKey]: e.target.value } })
                    }
                  />
                </Field>
                <details className="business-advanced">
                  <summary>{t("Platzhalter verwenden")}</summary>
                  <p>{t("Werte werden erst beim Versand sicher eingesetzt.")}</p>
                  <p className="business-placeholders">
                    {
                      "{brand} · {orderId} · {items} · {total} · {subtotal} · {tax} · {shipping} · {refundAmount} · {receiptUrl} · {createdAt} · {inquiryId} · {adminUrl}"
                    }
                  </p>
                </details>
                <p className="cms-hint">
                  {t(
                    "Logo und Farben stammen aus „Dokumente“. Versandzugang und Empfänger bleiben in den E-Mail-Einstellungen.",
                  )}
                </p>
              </>
            ) : (
              <>
                <h2>{t("Rechtlicher Absender")}</h2>
                <p className="cms-hint">
                  {t("Der Markenname und der rechtliche Anbieter können unterschiedlich sein.")}
                </p>
                <Field label={t("Vollständiger Anbietername")}>
                  <Input
                    maxLength={200}
                    value={settings.profile.name}
                    onChange={e => profile("name", e.target.value)}
                  />
                </Field>
                <Field label={t("Vollständige Anschrift")}>
                  <Textarea
                    rows={3}
                    maxLength={600}
                    value={settings.profile.address}
                    onChange={e => profile("address", e.target.value)}
                  />
                </Field>
                <Field label={t("E-Mail-Adresse")}>
                  <Input type="email" value={settings.profile.email} onChange={e => profile("email", e.target.value)} />
                </Field>
                <Field label={t("Telefon")}>
                  <Input
                    maxLength={100}
                    value={settings.profile.phone}
                    onChange={e => profile("phone", e.target.value)}
                  />
                </Field>
                <Field label={t("USt-IdNr. oder Steuernummer")}>
                  <Input
                    maxLength={100}
                    value={settings.profile.taxId}
                    onChange={e => profile("taxId", e.target.value)}
                  />
                </Field>
                <Field label="IBAN" hint={t("Optional, etwa wenn bereits online bezahlt wird.")}>
                  <Input maxLength={50} value={settings.profile.iban} onChange={e => profile("iban", e.target.value)} />
                </Field>
                <Field label={t("Steuerprofil")}>
                  <Select
                    value={settings.profile.taxMode}
                    onChange={e => profile("taxMode", e.target.value as "vat" | "small_business")}
                  >
                    <option value="vat">{t("Umsatzsteuerpflichtig")}</option>
                    <option value="small_business">{t("Kleinunternehmen · keine Umsatzsteuer")}</option>
                  </Select>
                </Field>
                <Toggle
                  label={t("Für neue bezahlte Shop-Bestellungen Rechnungen erstellen")}
                  checked={settings.invoiceEnabled}
                  onChange={invoiceEnabled => setSettings({ ...settings, invoiceEnabled })}
                  hint={t(
                    "Benötigt vollständigen Anbieter, Rechnungsadresse und ausdrücklich gewählte Steuerregeln. Ältere Bestellbelege bleiben erhalten.",
                  )}
                />
              </>
            )}
            <div className="business-save">
              <span aria-live="polite">{dirty ? t("Ungespeicherte Änderungen") : t("Gespeicherter Stand")}</span>
              <Button variant="primary" busy={busy} disabled={!dirty} onClick={() => void save()}>
                <Save size={16} />
                {t("Vorlagen speichern")}
              </Button>
              {dirty && (
                <Button
                  variant="quiet"
                  onClick={() => {
                    if (window.confirm(t("Ungespeicherte Vorlagen zurücksetzen?"))) setSettings(JSON.parse(saved));
                  }}
                >
                  <RotateCcw size={15} />
                  {t("Zurücksetzen")}
                </Button>
              )}
            </div>
          </fieldset>
        </div>
      </div>
    </div>
  );
}
