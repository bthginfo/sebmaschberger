"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Clock3, Plus, Trash2, Undo2 } from "lucide-react";
import { appointmentText, appointmentWallTime } from "@/lib/consultations/format";
import type { Appointment, AppointmentSlot } from "@/lib/consultations/model";
import { api, Button, Field, Input, Notice, errorMessage } from "./admin-ui";
import { useAdminLanguage } from "./admin-language";
import styles from "./appointments-manager.module.css";

type Snapshot = { slots: AppointmentSlot[]; bookings: Omit<Appointment, "tokenHash">[]; smtp: boolean };

export function AppointmentsManager() {
  const { language, t: translate } = useAdminLanguage();
  const t = (de: string, en: string) => (language === "en" ? en : de);
  const [data, setData] = useState<Snapshot>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  // What went wrong with the form or a list entry is said next to it; `error` is for the page that did not load. Both
  // keep the server's German text, the English workspace translates it when it is shown.
  const [problem, setProblem] = useState<{ place: "form" | "slots" | "bookings"; text: string }>();
  const [section, setSection] = useState<"slots" | "bookings">("slots");
  const [refresh, setRefresh] = useState(0);
  const [feedback, setFeedback] = useState<"add" | "remove" | "restore" | "seen">();
  const [removed, setRemoved] = useState<AppointmentSlot>();
  const timeInput = useRef<HTMLInputElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const problemId = useId();
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void api<Snapshot>("/api/admin/consultations", { signal: controller.signal })
      .then(snapshot => {
        if (!controller.signal.aborted) setData(snapshot);
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(errorMessage(reason));
      });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    // The removed entry had the focus: it moves to the way back.
    if (feedback === "remove") undoButton.current?.focus();
  }, [feedback]);
  async function update(
    values: {
      action: "add" | "remove" | "seen";
      slot?: { time: string; minutes: number; sample?: boolean };
      id?: string;
    },
    place: "form" | "slots" | "bookings",
    done: "add" | "remove" | "restore" | "seen" = values.action,
  ) {
    if (busy || !data) return false;
    setBusy(true);
    setProblem(undefined);
    setFeedback(undefined);
    try {
      setData(await api<Snapshot>("/api/admin/consultations", { method: "POST", body: JSON.stringify(values) }));
      setFeedback(done);
      return true;
    } catch (reason) {
      setProblem({ place, text: errorMessage(reason) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const added = await update(
      {
        action: "add",
        slot: {
          time: String(fields.get("time")),
          minutes: Number(fields.get("minutes")),
          sample: fields.has("sample"),
        },
      },
      "form",
    );
    if (added) {
      form.reset();
      setRemoved(undefined);
    }
    // The button is disabled while it saves and loses the focus; the next slot starts in the same field.
    timeInput.current?.focus({ preventScroll: true });
  }
  async function remove(slot: AppointmentSlot) {
    if (await update({ action: "remove", id: slot.id }, "slots")) setRemoved(slot);
  }
  async function restore(slot: AppointmentSlot) {
    const restored = await update(
      // A removed sample time comes back as a sample time, not as a bookable one.
      { action: "add", slot: { time: appointmentWallTime(slot.start), minutes: slot.minutes, sample: slot.sample } },
      "slots",
      "restore",
    );
    if (restored) setRemoved(undefined);
    timeInput.current?.focus({ preventScroll: true });
  }
  const unread = data?.bookings.filter(item => item.unread).length ?? 0;
  const taken = new Set(data?.bookings.filter(item => item.status === "confirmed").map(item => item.slot.id));
  const status = (value: string) =>
    (
      ({
        sent: t("Gesendet", "Sent"),
        failed: t("Versandfehler", "Delivery failed"),
        pending: t("Ausstehend", "Pending"),
        unconfigured: t("SMTP noch offen", "SMTP setup pending"),
      }) as Record<string, string>
    )[value];
  return (
    <div className="cms-page cms-appointments">
      <div className="cms-page-heading">
        <div>
          <h1>{t("Termine", "Appointments")}</h1>
          <p>
            {t(
              "Geben Sie Zeitfenster frei und sehen Sie neue Buchungen, Umbuchungen und Absagen.",
              "Open time slots and review new bookings, changes and cancellations.",
            )}
          </p>
        </div>
      </div>
      {error && <Notice tone="error">{translate(error)}</Notice>}
      {data && !data.smtp && (
        <Notice>
          {t(
            "E-Mail-Benachrichtigungen können Sie unter Einstellungen → E-Mail-Versand verbinden. Gäste erhalten ihren persönlichen Terminlink auch direkt nach der Buchung.",
            "Connect email notifications under Settings → Email. Guests also receive their appointment link directly after booking.",
          )}
        </Notice>
      )}
      {!data &&
        (error ? (
          <Button onClick={() => setRefresh(value => value + 1)}>{t("Erneut versuchen", "Try again")}</Button>
        ) : (
          <p role="status">{t("Termine werden geladen …", "Loading appointments…")}</p>
        ))}
      <div
        className={styles.sections}
        role="group"
        data-help="appointments-tabs"
        aria-label={t("Terminverwaltung", "Appointment management")}
      >
        <button type="button" data-tab="slots" aria-pressed={section === "slots"} onClick={() => setSection("slots")}>
          {t("Zeitfenster", "Availability")}
        </button>
        <button
          type="button"
          data-tab="bookings"
          aria-pressed={section === "bookings"}
          onClick={() => setSection("bookings")}
        >
          {t("Buchungen", "Bookings")}
          {unread > 0 && (
            <span>
              {unread} {t("neu", "new")}
            </span>
          )}
        </button>
      </div>
      <div className={styles.layout}>
        <section className={styles.panel} hidden={section !== "slots"}>
          <div className={styles.title}>
            <CalendarDays size={21} aria-hidden="true" />
            <h2>{t("Zeitfenster", "Availability")}</h2>
          </div>
          <form className={styles.form} data-help="appointments-form" onSubmit={add}>
            <Field label={t("Datum und Uhrzeit in Berlin", "Date and time in Berlin")}>
              <input
                ref={timeInput}
                className="cms-input"
                type="datetime-local"
                name="time"
                min={appointmentWallTime(Date.now())}
                required
                aria-invalid={problem?.place === "form" || undefined}
                aria-errormessage={problem?.place === "form" ? problemId : undefined}
                onInput={() => {
                  if (problem?.place === "form") setProblem(undefined);
                }}
              />
            </Field>
            <Field label={t("Dauer in Minuten", "Duration in minutes")}>
              <Input type="number" name="minutes" min={15} max={90} step={5} defaultValue={20} required />
            </Field>
            <label className={styles.sample}>
              <input type="checkbox" name="sample" />
              {t("Als Beispieltermin für die Vorschau anlegen", "Add as a sample time for the preview")}
            </label>
            <Button type="submit" variant="primary" busy={busy} disabled={busy || !data}>
              <Plus size={16} aria-hidden="true" />
              {t("Zeitfenster freigeben", "Open time slot")}
            </Button>
            {problem?.place === "form" && (
              <p id={problemId} className={styles.problem} role="alert">
                {translate(problem.text)}
              </p>
            )}
          </form>
          {problem?.place === "slots" && <Notice tone="error">{translate(problem.text)}</Notice>}
          {(feedback === "add" || feedback === "remove" || feedback === "restore") && (
            <Notice tone="success">
              <span className={styles.feedback}>
                {feedback === "remove"
                  ? t("Zeitfenster entfernt.", "Time slot removed.")
                  : feedback === "restore"
                    ? t("Zeitfenster wieder freigegeben.", "Time slot opened again.")
                    : t("Zeitfenster freigegeben.", "Time slot opened.")}
                {feedback === "remove" && removed && (
                  <button
                    ref={undoButton}
                    type="button"
                    className="cms-button cms-button--default"
                    disabled={busy}
                    onClick={() => void restore(removed)}
                  >
                    <Undo2 size={15} aria-hidden="true" />
                    {t("Rückgängig", "Undo")}
                  </button>
                )}
              </span>
            </Notice>
          )}
          {data && !data.slots.length && (
            <p>{t("Aktuell sind keine Zeitfenster eingetragen.", "There are no time slots yet.")}</p>
          )}
          <ul className={styles.list} data-help="appointments-slots">
            {data?.slots.map(slot => (
              <li key={slot.id}>
                <div>
                  <strong>{appointmentText(slot, language)}</strong>
                  <p>
                    {slot.minutes} min ·{" "}
                    {slot.sample
                      ? t("Beispieltermin", "Sample time")
                      : taken.has(slot.id)
                        ? t("Gebucht", "Booked")
                        : t("Frei", "Available")}
                  </p>
                </div>
                {!taken.has(slot.id) && (
                  <Button
                    disabled={busy}
                    aria-label={t("Entfernen", "Remove") + ": " + appointmentText(slot, language)}
                    onClick={() => void remove(slot)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    {t("Entfernen", "Remove")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.panel} data-help="appointments-bookings" hidden={section !== "bookings"}>
          <div className={styles.title}>
            <Clock3 size={21} aria-hidden="true" />
            <h2>{t("Buchungen", "Bookings")}</h2>
            {unread > 0 && (
              <span className={styles.badge}>
                {unread} {t("neu", "new")}
              </span>
            )}
          </div>
          {problem?.place === "bookings" && <Notice tone="error">{translate(problem.text)}</Notice>}
          {feedback === "seen" && (
            <Notice tone="success">{t("Buchung als gelesen markiert.", "Booking marked as read.")}</Notice>
          )}
          {data && !data.bookings.length && (
            <p>{t("Neue Buchungen erscheinen hier.", "New bookings will appear here.")}</p>
          )}
          <ul className={styles.list}>
            {data?.bookings.map(booking => (
              <li key={booking.id}>
                <div>
                  <strong>{booking.name}</strong>
                  <p>
                    {appointmentText(booking.slot, language)} ·{" "}
                    {booking.status === "confirmed" ? t("Bestätigt", "Confirmed") : t("Abgesagt", "Cancelled")}
                  </p>
                  <p>
                    <a href={`mailto:${booking.email}`}>{booking.email}</a>
                  </p>
                  <p>
                    {t("Gast", "Guest")} · {status(booking.delivery.guest)}
                    <br />
                    {t("Host", "Host")} · {status(booking.delivery.host)}
                  </p>
                </div>
                {booking.unread && (
                  <Button disabled={busy} onClick={() => void update({ action: "seen", id: booking.id }, "bookings")}>
                    {t("Als gelesen markieren", "Mark as read")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
