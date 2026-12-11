"use client";
import { useEffect, useState } from "react";
import { Activity, ArrowRight, RefreshCw } from "lucide-react";
import type { OperationAction, OperationCheck } from "@/lib/operations/model";
import { Button, Notice, api, errorMessage, formatDate } from "./admin-ui";
import { useAdminLanguage } from "@/components/admin/admin-language";
import { DashboardDisclosure } from "./dashboard-disclosure";
import styles from "./dashboard-clarity.module.css";

const stateLabels = { confirmed: "Bestätigt", waiting: "Einrichten oder prüfen", attention: "Aktion nötig" };
const actionLabels = {
  email: "E-Mail-Einstellungen",
  commerce: "Shop öffnen",
  planner: "Kalender öffnen",
  channels: "Kanäle prüfen",
};

/** Reads the operations once when opened and again only on "Aktualisieren"; no polling. */
export function OperationsCheck({ onAction }: { onAction: (action: OperationAction) => void }) {
  const { language, t } = useAdminLanguage();
  const [checks, setChecks] = useState<OperationCheck[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!refresh) return;
    const abort = new AbortController();
    setLoading(true);
    setError("");
    void api<{ checks: OperationCheck[] }>("/api/admin/operations", { signal: abort.signal })
      .then(data => setChecks(data.checks))
      .catch(error => {
        if (!abort.signal.aborted) setError(errorMessage(error));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [refresh]);
  return (
    <DashboardDisclosure
      icon={<Activity size={18} />}
      title={t("Betriebscheck")}
      onToggle={event => {
        if (event.currentTarget.open) setRefresh(value => value || 1);
      }}
    >
      <div className={styles.panelIntro}>
        <p>{t("Versand, Bestellungen und Kanäle anhand der letzten gespeicherten Vorgänge prüfen.")}</p>
        <Button onClick={() => setRefresh(value => value + 1)} busy={loading}>
          <RefreshCw size={16} aria-hidden="true" />
          {t("Aktualisieren")}
        </Button>
      </div>
      {error && <Notice tone="error">{t(error)}</Notice>}
      {loading && !checks && (
        <p role="status" className={styles.panelNote}>
          {t("Betriebsdaten werden geladen …")}
        </p>
      )}
      {checks && (
        <ul className={styles.checkList}>
          {checks.map(check => (
            <li key={check.id}>
              <div className={styles.checkHead}>
                <h3>{t(check.label)}</h3>
                <span className={styles.checkState} data-state={check.state}>
                  {t(stateLabels[check.state])}
                </span>
              </div>
              <p>{t(check.detail)}</p>
              {check.at && <small>{formatDate(check.at, true, language)}</small>}
              <Button variant="quiet" onClick={() => onAction(check.action)}>
                {t(actionLabels[check.action])}
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </DashboardDisclosure>
  );
}
