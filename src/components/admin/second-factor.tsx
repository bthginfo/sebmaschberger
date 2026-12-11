"use client";

import { useEffect, useState } from "react";
import { useAdminLanguage } from "./admin-language";
import { Button, Field, Input, Notice, ShieldCheck, api, errorMessage, formatDate } from "./admin-ui";

type Status = { enabled: boolean; enabledAt: string | null; recoveryCodes: number };
type Setup = { secret: string; qr: string };
const base = "/api/admin/second-factor";
const post = <T,>(step: string, body: object) =>
  api<T>(`${base}/${step}`, { method: "POST", body: JSON.stringify(body) });

/** Second sign-in step of the signed-in account: set up with an authenticator app, renew recovery codes, switch off. */
export function SecondFactorForm({ className = "cms-form-section" }: { className?: string }) {
  const { t, language } = useAdminLanguage();
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    api<Status>(base)
      .then(setStatus)
      .catch(reason => setError(errorMessage(reason)));
  }, []);
  async function run(step: string, action: () => Promise<void>) {
    setBusy(step);
    setError("");
    setNotice("");
    try {
      await action();
      setStatus(await api<Status>(base));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy("");
    }
  }
  const begin = () =>
    run("setup", async () => {
      setCodes(null);
      setSetup(await post<Setup>("setup", { currentPassword: password }));
      setPassword("");
    });
  const enable = () =>
    run("enable", async () => {
      const result = await post<{ recoveryCodes: string[] }>("enable", { code });
      setCodes(result.recoveryCodes);
      setSetup(null);
      setCode("");
    });
  const renew = () =>
    run("recovery", async () => {
      const result = await post<{ recoveryCodes: string[] }>("recovery", { currentPassword: password, code });
      setCodes(result.recoveryCodes);
      setPassword("");
      setCode("");
    });
  const disable = () =>
    run("disable", async () => {
      await post("disable", { currentPassword: password, code });
      setCodes(null);
      setPassword("");
      setCode("");
      setNotice("Die Anmeldung in zwei Schritten ist ausgeschaltet.");
    });
  const codeField = (
    <Field
      label={t("Code aus der App")}
      hint={
        status?.enabled
          ? t("Sechs Ziffern aus der Authenticator-App oder ein Notfallcode.")
          : t("Sechs Ziffern, die die App nach dem Scannen anzeigt.")
      }
    >
      <Input
        name="second-factor-code"
        inputMode={status?.enabled ? "text" : "numeric"}
        autoComplete="one-time-code"
        maxLength={40}
        value={code}
        onChange={event => setCode(event.target.value)}
      />
    </Field>
  );
  const passwordField = (
    <Field label={t("Aktuelles Passwort")}>
      <Input
        type="password"
        name="second-factor-password"
        autoComplete="current-password"
        value={password}
        onChange={event => setPassword(event.target.value)}
      />
    </Field>
  );
  return (
    <form
      className={`${className} cms-second-factor`}
      noValidate
      onSubmit={event => {
        event.preventDefault();
        if (busy) return;
        if (setup) void enable();
        else if (!status?.enabled) void begin();
      }}
    >
      <h3>{t("Anmeldung in zwei Schritten")}</h3>
      <p>
        {t(
          "Zusätzlich zum Passwort fragt die Anmeldung nach einem Code aus einer Authenticator-App auf Ihrem Smartphone. Ein erratenes oder gestohlenes Passwort reicht dann nicht mehr aus.",
        )}
      </p>
      {status && !status.enabled && !setup && !codes && (
        <>
          {passwordField}
          <div className="cms-row">
            <Button type="submit" variant="primary" busy={busy === "setup"} disabled={!password}>
              <ShieldCheck size={16} />
              {t("Einrichtung beginnen")}
            </Button>
          </div>
        </>
      )}
      {setup && (
        <>
          <p>
            {t(
              "Scannen Sie den Code mit Ihrer Authenticator-App oder tragen Sie den Schlüssel von Hand ein. Bestätigen Sie danach mit dem Code, den die App anzeigt.",
            )}
          </p>
          <img
            className="cms-second-factor-qr"
            width={196}
            height={196}
            alt={t("QR-Code für die Authenticator-App")}
            src={"data:image/svg+xml;utf8," + encodeURIComponent(setup.qr)}
          />
          <Field label={t("Schlüssel für die Eingabe von Hand")}>
            <Input
              readOnly
              value={setup.secret.replace(/(.{4})/g, "$1 ").trim()}
              onFocus={event => event.target.select()}
            />
          </Field>
          {codeField}
          <div className="cms-row">
            <Button
              variant="quiet"
              disabled={Boolean(busy)}
              onClick={() => {
                setSetup(null);
                setCode("");
                setError("");
              }}
            >
              {t("Abbrechen")}
            </Button>
            <Button type="submit" variant="primary" busy={busy === "enable"} disabled={code.trim().length < 6}>
              <ShieldCheck size={16} />
              {t("Einschalten")}
            </Button>
          </div>
        </>
      )}
      {codes && (
        <Notice tone="success">
          <span>
            {t(
              "Ihre Notfallcodes. Jeder Code gilt einmal und ersetzt den Code aus der App, wenn das Smartphone fehlt. Sie werden nur jetzt angezeigt: Bewahren Sie sie getrennt vom Passwort auf.",
            )}
          </span>
          <code className="cms-second-factor-codes">{codes.join("\n")}</code>
        </Notice>
      )}
      {status?.enabled && (
        <>
          <Notice>
            {t("Eingeschaltet seit {date}. Unbenutzte Notfallcodes: {count}.", {
              date: formatDate(status.enabledAt, false, language),
              count: status.recoveryCodes,
            })}
          </Notice>
          <p>
            {t(
              "Neue Notfallcodes oder das Ausschalten bestätigen Sie mit Passwort und Code. Beim Ausschalten enden die anderen Sitzungen dieses Zugangs.",
            )}
          </p>
          {passwordField}
          {codeField}
          <div className="cms-row">
            <Button
              busy={busy === "recovery"}
              disabled={Boolean(busy) || !password || code.trim().length < 6}
              onClick={() => void renew()}
            >
              {t("Neue Notfallcodes erzeugen")}
            </Button>
            <Button
              variant="danger"
              busy={busy === "disable"}
              disabled={Boolean(busy) || !password || code.trim().length < 6}
              onClick={() => void disable()}
            >
              {t("Ausschalten")}
            </Button>
          </div>
        </>
      )}
      {error && <Notice tone="error">{t(error)}</Notice>}
      {notice && <Notice tone="success">{t(notice)}</Notice>}
    </form>
  );
}
