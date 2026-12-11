"use client";

import { useState, type FormEvent } from "react";
import { LOGIN_URL } from "@/lib/admin-request";
import { useAdminLanguage } from "./admin-language";
import { Button, Eye, EyeOff, Field, IconButton, Input, Modal, Notice } from "./admin-ui";

/** Sign in again without leaving the workspace. The interrupted request continues afterwards. */
export function SessionDialog({
  staffLogin,
  onDone,
  onBackup,
}: {
  staffLogin?: string;
  onDone: (signedIn: boolean) => void;
  onBackup?: () => void;
}) {
  const { t } = useAdminLanguage();
  const [login, setLogin] = useState(staffLogin ?? "");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [code, setCode] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const field = event.currentTarget.elements.namedItem("password");
    setBusy(true);
    setError("");
    try {
      const response = await fetch(LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          login: staffLogin !== undefined ? login.trim() : undefined,
          code: needCode ? code.trim() : undefined,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : "Die Anmeldung ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
        );
      if (result.secondFactor) {
        setNeedCode(true);
        setBusy(false);
        return;
      }
      onDone(true);
    } catch (reason) {
      setError(
        reason instanceof TypeError
          ? "Die Verbindung konnte nicht hergestellt werden. Bitte prüfen Sie Ihr Netz und versuchen Sie es erneut."
          : reason instanceof Error
            ? reason.message
            : String(reason),
      );
      setBusy(false);
      // The button was switched off meanwhile and lost the focus; the next thing to do is to type the password again.
      if (field instanceof HTMLInputElement) {
        field.focus();
        field.select();
      }
    }
  }
  return (
    <Modal
      title={t("Bitte erneut anmelden")}
      description={t(
        "Ihre Sitzung ist abgelaufen. Ihre Änderungen sind noch in diesem Fenster und werden nach der Anmeldung gespeichert.",
      )}
      busy={busy}
      onClose={() => onDone(false)}
    >
      <form className="cms-session-form" onSubmit={submit}>
        {staffLogin !== undefined && (
          <Field label={t("Benutzername")}>
            <Input
              name="username"
              autoComplete="username"
              data-autofocus={staffLogin === "" || undefined}
              required
              value={login}
              onChange={event => setLogin(event.target.value)}
            />
          </Field>
        )}
        <Field label={t("Passwort")}>
          <span className="cms-password">
            <Input
              type={visible ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              autoFocus
              // The dialog starts where something is missing: an empty user name comes first.
              data-autofocus={staffLogin !== "" || undefined}
              required
              value={password}
              onChange={event => setPassword(event.target.value)}
            />
            <IconButton
              label={visible ? t("Passwort verbergen") : t("Passwort anzeigen")}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </IconButton>
          </span>
        </Field>
        {needCode && (
          <Field
            label={t("Code aus der App")}
            hint={t("Sechs Ziffern aus der Authenticator-App oder ein Notfallcode.")}
          >
            <Input
              name="code"
              required
              autoFocus
              autoComplete="one-time-code"
              maxLength={40}
              value={code}
              onChange={event => setCode(event.target.value)}
            />
          </Field>
        )}
        {error && <Notice tone="error">{t(error)}</Notice>}
        <div className="cms-session-actions">
          {onBackup && (
            <Button variant="quiet" disabled={busy} onClick={onBackup}>
              {t("Änderungen als Datei sichern")}
            </Button>
          )}
          <span className="cms-spacer" />
          <Button disabled={busy} onClick={() => onDone(false)}>
            {t("Später")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            busy={busy}
            disabled={!password || (staffLogin !== undefined && !login.trim()) || (needCode && code.trim().length < 6)}
          >
            {t("Anmelden und fortfahren")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
