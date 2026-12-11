"use client";

import { ProposalPanel } from "./proposal-panel";
import type { ProposalView } from "@/lib/proposals/model";
import { useEffect, useRef, useState } from "react";
import type { Inquiry } from "@/lib/types";
import { inquirySubject } from "@/lib/inquiry-subject";
import {
  ArrowLeft,
  Button,
  Check,
  Download,
  EmptyState,
  Field,
  IconButton,
  Mail,
  MessageSquare,
  Modal,
  Notice,
  Phone,
  SearchField,
  Select,
  Textarea,
  Trash2,
  api,
  errorMessage,
  formatDate,
} from "./admin-ui";
import { useAdminLanguage } from "@/components/admin/admin-language";

export const inquiryStatusLabels: Record<Inquiry["status"], string> = {
  new: "Neu",
  "in-progress": "In Bearbeitung",
  done: "Erledigt",
  spam: "Spam",
};
const emailStatusLabels: Record<Inquiry["emailStatus"], string> = {
  pending: "E-Mail-Versand ausstehend",
  sent: "E-Mail wurde versendet",
  failed: "E-Mail-Versand fehlgeschlagen",
  "not-configured": "E-Mail-Versand nicht eingerichtet",
};

export function InquiryInbox({
  inquiries,
  onUpdate,
  onDelete,
  onDirtyChange,
  onRetryWithdrawal,
  proposalsEnabled = false,
  onProposal,
  onOpenEmailSettings,
  emailReady = true,
}: {
  onOpenEmailSettings?: () => void;
  emailReady?: boolean;
  proposalsEnabled?: boolean;
  onProposal?: (id: string, proposal?: ProposalView) => void;
  onRetryWithdrawal?: (id: string) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  inquiries: Inquiry[];
  onUpdate: (inquiry: Inquiry, changes: { status?: Inquiry["status"]; note?: string }) => Promise<void>;
  onDelete: (inquiry: Inquiry) => Promise<void>;
}) {
  const { language, t } = useAdminLanguage();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const selected = inquiries.find(inquiry => inquiry.id === selectedId);
  useEffect(() => {
    setNote(selected?.note || "");
    setError("");
  }, [selected?.id, selected?.note]);
  // The overview carries only the beginning of long messages; the full text loads when the inquiry is opened.
  const [fullMessages, setFullMessages] = useState<Record<string, string>>({});
  const shortened = selected?.messageLength ? selected.id : null;
  useEffect(() => {
    if (!shortened || fullMessages[shortened] !== undefined) return;
    let active = true;
    api<{ inquiry: Inquiry }>(`/api/admin/inquiries?id=${encodeURIComponent(shortened)}`)
      .then(result => {
        if (active) setFullMessages(previous => ({ ...previous, [shortened]: result.inquiry.message }));
      })
      .catch(error => {
        if (active) setError(errorMessage(error));
      });
    return () => {
      active = false;
    };
  }, [shortened, fullMessages]);
  const noteDirty = Boolean(selected) && note !== selected?.note;
  useEffect(() => {
    onDirtyChange?.(noteDirty);
    return () => onDirtyChange?.(false);
  }, [noteDirty, onDirtyChange]);
  function selectInquiry(id: string | null) {
    if (busy) return;
    if (noteDirty && !window.confirm(t("Die interne Notiz ist noch nicht gespeichert. Notiz verwerfen und wechseln?")))
      return;
    setSelectedId(id);
  }
  // Phone: the opened inquiry replaces the list. The focus follows to its heading and returns to the row afterwards,
  // so the keyboard and a screen reader stay where the person is. Side by side (desktop) the row keeps the focus.
  const inbox = useRef<HTMLDivElement>(null);
  const lastOpened = useRef<string | null>(null);
  useEffect(() => {
    const root = inbox.current;
    if (!root) return;
    const list = root.querySelector<HTMLElement>(".cms-inbox-list");
    const detail = root.querySelector<HTMLElement>(".cms-inquiry-detail");
    if (selectedId) {
      lastOpened.current = selectedId;
      if (list && getComputedStyle(list).display === "none") {
        detail?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
        detail?.scrollIntoView({ block: "start" });
      }
    } else if (lastOpened.current && detail && getComputedStyle(detail).display === "none") {
      const row = root.querySelector<HTMLElement>(`[data-inquiry-id="${CSS.escape(lastOpened.current)}"]`);
      lastOpened.current = null;
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);
  const filtered = [...inquiries]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter(
      inquiry =>
        (status === "all" || inquiry.status === status) &&
        (kind === "all" || (inquiry.kind ?? "contact") === kind) &&
        `${inquiry.name} ${inquiry.email} ${inquiry.phone} ${inquiry.subject} ${inquiry.message}`
          .toLocaleLowerCase("de")
          .includes(search.toLocaleLowerCase("de")),
    );
  async function retryWithdrawal() {
    if (!selected || !onRetryWithdrawal || busy) return;
    setBusy(true);
    setError("");
    try {
      await onRetryWithdrawal(selected.id);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function update(changes: { status?: Inquiry["status"]; note?: string }) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await onUpdate(selected, changes);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await onDelete(selected);
      setSelectedId(null);
      setDeleting(false);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  if (!inquiries.length)
    return (
      <div className="cms-page cms-inquiries-page">
        <div className="cms-page-heading">
          <div>
            <h1>{t("Anfragen")}</h1>
            <p>{t("Kontakt, Kooperationen und Rückmeldungen an einem Ort.")}</p>
          </div>
        </div>
        <section className="cms-inbox-empty">
          <EmptyState
            icon={Mail}
            headingLevel="h2"
            title={t("Noch keine Anfragen")}
            action={
              <div className="cms-row cms-inbox-empty-actions">
                <a className="cms-button" href="/" target="_blank" rel="noopener noreferrer">
                  {t("Website öffnen")}
                </a>
                {!emailReady && onOpenEmailSettings && (
                  <Button onClick={onOpenEmailSettings}>{t("E-Mail-Benachrichtigung einrichten")}</Button>
                )}
              </div>
            }
          >
            {t(
              "Nachrichten aus dem Kontaktformular Ihrer Website erscheinen hier, auch wenn der E-Mail-Versand noch nicht eingerichtet ist. Senden Sie zum Ausprobieren eine Testnachricht über Ihr Kontaktformular.",
            )}
          </EmptyState>
        </section>
      </div>
    );
  return (
    <div className="cms-page cms-inquiries-page">
      <div className="cms-page-heading">
        <div>
          <h1>{t("Anfragen")}</h1>
          <p>{t("Kontakt, Kooperationen und Rückmeldungen an einem Ort.")}</p>
        </div>
        <a className="cms-button" data-help="inquiries-export" href="/api/admin/inquiries/export" download>
          <Download size={16} />
          {t("CSV exportieren")}
        </a>
      </div>
      <div className="cms-inquiry-toolbar" data-help="inquiries-toolbar">
        <SearchField value={search} onChange={setSearch} placeholder={t("Name, E-Mail oder Nachricht suchen …")} />
        <Select
          aria-label={t("Anfragen nach Status filtern")}
          value={status}
          onChange={event => setStatus(event.target.value)}
        >
          <option value="all">{t("Alle Status")}</option>
          {Object.entries(inquiryStatusLabels).map(([value, label]) => (
            <option value={value} key={value}>
              {t(label)}
            </option>
          ))}
        </Select>
        <Select aria-label={t("Art der Anfrage")} value={kind} onChange={event => setKind(event.target.value)}>
          <option value="all">{t("Alle Arten")}</option>
          <option value="contact">{t("Kontakt")}</option>
          <option value="partnership">{t("Kooperation")}</option>
          <option value="withdrawal">{t("Widerruf")}</option>
        </Select>
        <span className="cms-muted">
          {filtered.length} {filtered.length === 1 ? t("Anfrage") : t("Anfragen")}
        </span>
      </div>
      <div ref={inbox} className={`cms-inbox ${selected ? "cms-inbox--selected" : ""}`}>
        <section className="cms-inbox-list" data-help="inquiries-list" aria-label={t("Anfragenliste")}>
          {!filtered.length ? (
            <EmptyState
              icon={Mail}
              headingLevel="h2"
              title={
                search || status !== "all" || kind !== "all" ? t("Keine passenden Anfragen") : t("Noch keine Anfragen")
              }
            >
              {search || status !== "all" || kind !== "all"
                ? t("Passen Sie Ihre Suche oder den Statusfilter an.")
                : t(
                    "Nachrichten aus dem Kontaktformular werden hier sicher gespeichert. Auch wenn der E-Mail-Versand noch nicht eingerichtet ist.",
                  )}
            </EmptyState>
          ) : (
            filtered.map(inquiry => (
              <button
                type="button"
                data-inquiry-id={inquiry.id}
                className={`cms-inquiry-row ${selectedId === inquiry.id ? "cms-inquiry-row--active" : ""} ${inquiry.status === "new" ? "cms-inquiry-row--new" : ""}`}
                key={inquiry.id}
                disabled={busy}
                onClick={() => selectInquiry(inquiry.id)}
              >
                <span className="cms-inquiry-row-top">
                  <strong>{inquiry.name}</strong>
                  <time dateTime={inquiry.createdAt}>{formatDate(inquiry.createdAt, false, language)}</time>
                </span>
                <span className="cms-inquiry-subject">{inquirySubject(inquiry.subject, t)}</span>
                <span className="cms-inquiry-excerpt">{inquiry.message}</span>
                <span className={`cms-status cms-status--${inquiry.status}`}>
                  {t(inquiryStatusLabels[inquiry.status])}
                </span>
              </button>
            ))
          )}
        </section>
        <section className="cms-inquiry-detail" data-help="inquiry-detail" aria-label={t("Ausgewählte Anfrage")}>
          {selected ? (
            <>
              <div className="cms-inquiry-detail-header" data-help="inquiry-header">
                <Button className="cms-inbox-back" variant="quiet" disabled={busy} onClick={() => selectInquiry(null)}>
                  <ArrowLeft size={16} />
                  {t("Zur Liste")}
                </Button>
                <div className="cms-row">
                  <span className={`cms-status cms-status--${selected.status}`}>
                    {t(inquiryStatusLabels[selected.status])}
                  </span>
                  <span className="cms-spacer" />
                  <IconButton
                    label={t("Anfrage endgültig löschen")}
                    onClick={() => {
                      setDeleting(true);
                      setError("");
                    }}
                  >
                    <Trash2 size={17} />
                  </IconButton>
                </div>
                <h2 tabIndex={-1}>{inquirySubject(selected.subject, t)}</h2>
                <p className="cms-inquiry-sender">
                  <strong>{selected.name}</strong>
                  <time dateTime={selected.createdAt}>{formatDate(selected.createdAt, true, language)}</time>
                </p>
                <div className="cms-inquiry-quick">
                  <a
                    className="cms-button cms-button--primary"
                    href={`mailto:${selected.email}?subject=${encodeURIComponent(selected.subject ? "Re: " + selected.subject : t("Ihre Anfrage"))}`}
                    onClick={() => {
                      if (selected.status === "new") void update({ status: "in-progress" });
                    }}
                  >
                    <Mail size={16} />
                    {t("Per E-Mail antworten")}
                  </a>
                  {selected.status !== "done" && selected.status !== "spam" && (
                    <Button disabled={busy} onClick={() => void update({ status: "done" })}>
                      <Check size={16} />
                      {t("Als erledigt markieren")}
                    </Button>
                  )}
                </div>
                <div className="cms-inquiry-contact">
                  <a href={`mailto:${selected.email}`}>
                    <Mail size={15} />
                    {selected.email}
                  </a>
                  {selected.phone && (
                    <a href={`tel:${selected.phone.replace(/[^+\d]/g, "")}`}>
                      <Phone size={15} />
                      {selected.phone}
                    </a>
                  )}
                </div>
              </div>
              <div className="cms-inquiry-message">
                {shortened ? (fullMessages[shortened] ?? `${selected.message} …`) : selected.message}
              </div>
              {selected.kind !== "withdrawal" &&
                selected.status !== "spam" &&
                (proposalsEnabled || selected.proposal) &&
                onProposal && (
                  <ProposalPanel
                    key={selected.id}
                    inquiry={selected}
                    enabled={proposalsEnabled}
                    onChange={proposal => onProposal(selected.id, proposal)}
                  />
                )}
              <div className="cms-inquiry-work">
                <Field help="inquiry-status" label={t("Bearbeitungsstatus")}>
                  <Select
                    value={selected.status}
                    disabled={busy}
                    onChange={event => void update({ status: event.target.value as Inquiry["status"] })}
                  >
                    {Object.entries(inquiryStatusLabels).map(([value, label]) => (
                      <option value={value} key={value}>
                        {t(label)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  help="inquiry-note"
                  label={t("Interne Notiz")}
                  hint={t("Diese Notiz ist nur hier in der Verwaltung sichtbar.")}
                >
                  <Textarea
                    rows={5}
                    disabled={busy}
                    value={note}
                    onChange={event => setNote(event.target.value)}
                    placeholder={t("Zum Beispiel: Rückruf am Dienstag vereinbart.")}
                  />
                </Field>
                <Button
                  data-help="inquiry-note-save"
                  onClick={() => void update({ note })}
                  busy={busy}
                  disabled={note === selected.note}
                >
                  <Check size={16} />
                  {t("Notiz speichern")}
                </Button>
                {error && <Notice tone="error">{t(error)}</Notice>}
              </div>
              <div className="cms-inquiry-meta">
                <span>
                  {selected.kind === "withdrawal"
                    ? t("Eingangsbestätigung") + " · " + t(emailStatusLabels[selected.emailStatus])
                    : t(emailStatusLabels[selected.emailStatus])}
                </span>
                {selected.consentAt && (
                  <span>
                    {t("Datenschutzhinweise bestätigt:") + " "}
                    {formatDate(selected.consentAt, true, language)}
                  </span>
                )}
                {selected.kind === "withdrawal" && selected.emailStatus !== "sent" && onRetryWithdrawal && (
                  <Button variant="quiet" disabled={busy} onClick={() => void retryWithdrawal()}>
                    {t("Bestätigung erneut senden")}
                  </Button>
                )}
                <span>
                  {t("Anfrage-ID:") + " "}
                  {selected.id}
                </span>
              </div>
            </>
          ) : (
            <EmptyState icon={MessageSquare} headingLevel="h2" title={t("Eine Anfrage auswählen")}>
              {t(
                "Öffnen Sie eine Nachricht aus der Liste, um sie zu lesen, zuzuordnen und mit einer internen Notiz zu versehen.",
              )}
            </EmptyState>
          )}
        </section>
      </div>
      {deleting && selected && (
        <Modal
          title={t("Anfrage endgültig löschen?")}
          onClose={() => {
            if (!busy) setDeleting(false);
          }}
          footer={
            <>
              <Button disabled={busy} onClick={() => setDeleting(false)}>
                {t("Behalten")}
              </Button>
              <Button variant="danger" busy={busy} onClick={() => void remove()}>
                {t("Anfrage löschen")}
              </Button>
            </>
          }
        >
          <p>
            {t("Die Nachricht von") + " "}
            {selected.name}
            {" " + t("und alle zugehörigen Notizen werden gelöscht. Dies kann nicht rückgängig gemacht werden.")}
          </p>
          {error && <Notice tone="error">{t(error)}</Notice>}
        </Modal>
      )}
    </div>
  );
}
