"use client";

// Download dialog: options, how the panels land on the paper, how to print, preflight hints and the PDF itself.

import { useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Download, Info } from "lucide-react";
import { formatInfo, imposition, nUpGrid, panelsFor, printAdvice } from "@/lib/flyers/formats";
import type { FlyerDocument } from "@/lib/flyers/schema";
import { formatMm } from "@/lib/flyers/units";
import { Button, LoaderCircle, Modal, Notice, Toggle, errorMessage } from "../admin-ui";
import { PanelView } from "./element-view";
import type { ExportIssue } from "./pdf-export";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export function ExportDialog({
  name,
  doc,
  author,
  onClose,
  onDone,
}: {
  name: string;
  doc: FlyerDocument;
  author: string;
  onClose: () => void;
  onDone: (fileName: string) => void;
}) {
  const { t, language, locale } = useFlyerText();
  const info = formatInfo[doc.type];
  const [cropMarks, setCropMarks] = useState(false);
  const [nUp, setNUp] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ExportIssue[] | null>(null);
  // "Druckfertig?": the check runs as soon as the dialog opens (it also loads the PDF code the download needs).
  const [check, setCheck] = useState<ExportIssue[] | null>(null);
  useEffect(() => {
    let active = true;
    void import("./pdf-export")
      .then(module => {
        if (active) setCheck(module.preflight(doc, {}, t));
      })
      .catch(() => {
        if (active) setCheck([]);
      });
    return () => {
      active = false;
    };
  }, [doc, t]);
  const shownIssues = issues ?? check;
  const warnings = (shownIssues ?? []).filter(issue => issue.severity === "warning").length;
  const [done, setDone] = useState<{ fileName: string; size: number } | null>(null);
  const grid = nUpGrid(doc.type, doc.orientation);
  const options = { orientation: doc.orientation, nUp: nUp && Boolean(grid), cropMarks: cropMarks && !(nUp && grid) };
  const pages = useMemo(
    () => imposition(doc.type, options),
    [doc.type, options.orientation, options.nUp, options.cropMarks],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const advice = printAdvice(doc.type, { ...options, locale });
  const specs = panelsFor(doc.type, doc.orientation);
  // The sheet previews fit the column, also in the narrow sheet on a phone (at most 380 px wide, as on the desktop).
  const previewRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(380);
  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    const update = () => setRoom(Math.max(160, Math.min(380, node.clientWidth - 24)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  async function create() {
    setBusy(t("Wird vorbereitet …"));
    setError("");
    setDone(null);
    try {
      const { exportFlyerPdf, downloadBytes } = await import("./pdf-export");
      const result = await exportFlyerPdf(
        name,
        doc,
        { cropMarks: options.cropMarks, nUp: options.nUp },
        author,
        setBusy,
        { t, language },
      );
      setIssues(result.issues);
      downloadBytes(result.bytes, result.fileName);
      setDone({ fileName: result.fileName, size: result.bytes.length });
      onDone(result.fileName);
    } catch (problem) {
      setError(errorMessage(problem, t));
    } finally {
      setBusy(null);
    }
  }

  const paper = advice.paper === "A4" ? t("A4-Papier") : t("Papier im Format {format}", { format: advice.paper });
  return (
    <Modal
      title={t("PDF zum Drucken")}
      description={`${name} · ${t(info.label)}`}
      onClose={onClose}
      wide
      busy={Boolean(busy)}
      help="flyer-export"
      footer={
        <>
          <Button onClick={onClose} disabled={Boolean(busy)}>
            {t("Schließen")}
          </Button>
          <Button
            variant="primary"
            data-help="flyer-export-create"
            onClick={() => void create()}
            busy={Boolean(busy)}
            disabled={Boolean(busy)}
          >
            <Download size={16} aria-hidden="true" />
            {done ? t("Erneut laden") : t("PDF erstellen und laden")}
          </Button>
        </>
      }
    >
      <div className={styles.exportLayout}>
        <div ref={previewRef} className={styles.sheetPreview}>
          {pages.map((page, index) => {
            const scale = Math.min(room / page.width, 230 / page.height);
            return (
              <figure key={page.sheet + index} className={styles.sheetFigure}>
                <div className={styles.sheetFrame}>
                  <div
                    className={styles.sheetCanvas}
                    style={{ width: page.width * scale, height: page.height * scale }}
                  >
                    {page.placements.map((placement, position) => {
                      const panel = doc.panels.find(entry => entry.id === placement.panel)!;
                      const spec = specs.find(entry => entry.id === placement.panel)!;
                      return (
                        <div
                          key={position}
                          style={{ position: "absolute", left: placement.x * scale, top: placement.y * scale }}
                        >
                          <PanelView panel={panel} width={spec.width} height={spec.height} scale={scale / 8} />
                          {page.placements.length <= 3 && (
                            <span className={styles.sheetName} style={{ left: (spec.width * scale) / 2 }}>
                              {t(spec.label)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {doc.type === "wickelfalz" || doc.type === "zickzack" || doc.type === "klappkarte"
                      ? page.placements
                          .slice(1)
                          .map(placement => (
                            <span
                              key={placement.panel}
                              className={styles.sheetFold}
                              style={{ left: placement.x * scale }}
                            />
                          ))
                      : null}
                  </div>
                </div>
                <figcaption>
                  {t("Seite {number}: {label}", {
                    number: index + 1,
                    label: page.copies
                      ? t("{label} ({count}× auf A4)", { label: t(page.label), count: page.copies })
                      : t(page.label),
                  })}{" "}
                  · {formatMm(page.width, page.height, locale)}
                </figcaption>
              </figure>
            );
          })}
        </div>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <section className={styles.group} aria-live="polite">
            <h3>{t("Druckfertig?")}</h3>
            {!shownIssues ? (
              <p className={styles.progress}>
                <LoaderCircle className="cms-spin" size={16} aria-hidden="true" />
                {t("Wird geprüft …")}
              </p>
            ) : !shownIssues.length ? (
              <p className={styles.readyNote}>
                <CircleCheck size={16} aria-hidden="true" />
                {t("Alles in Ordnung: Texte liegen im Sicherheitsabstand, Bilder sind scharf genug, QR-Codes lesbar.")}
              </p>
            ) : (
              <>
                <p className={styles.hint}>
                  {warnings
                    ? warnings === 1
                      ? t("Ein Punkt sollte vor dem Drucken geprüft werden.")
                      : t("{count} Punkte sollten vor dem Drucken geprüft werden.", { count: warnings })
                    : t("Hinweise zum Druck:")}{" "}
                  {t("Sie können das PDF trotzdem erstellen.")}
                </p>
                <ul className={styles.issues}>
                  {shownIssues.map((issue, index) => (
                    <li key={index} data-severity={issue.severity}>
                      {issue.severity === "warning" ? (
                        <CircleAlert size={15} aria-hidden="true" />
                      ) : (
                        <Info size={15} aria-hidden="true" />
                      )}
                      <span>
                        <strong>{t(specs.find(spec => spec.id === issue.panel)?.label ?? "")}:</strong> {issue.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section className={styles.group}>
            <h3>{t("So drucken Sie")}</h3>
            <ol className={styles.steps}>
              <li>{t("{paper} einlegen.", { paper })}</li>
              <li>{t("Im Druckdialog „Tatsächliche Größe“ bzw. „100 %“ wählen, nicht „An Seite anpassen“.")}</li>
              {advice.duplex ? (
                <li>
                  {advice.edge === "short"
                    ? t("Beidseitig drucken und an der kurzen Kante spiegeln (bei Querformat üblich).")
                    : t("Beidseitig drucken und an der langen Kante spiegeln.")}
                </li>
              ) : (
                <li>{t("Einseitig drucken.")}</li>
              )}
              {advice.fold && <li>{t(advice.fold)}</li>}
              {options.nUp && <li>{t("Entlang der kurzen Markierungen am Papierrand schneiden.")}</li>}
              <li>
                {t(
                  "Bürodrucker lassen am Rand meist 3–5 mm frei; deshalb liegen wichtige Inhalte innerhalb des Sicherheitsabstands.",
                )}
              </li>
            </ol>
            {advice.duplex && (
              <p className={styles.hint}>
                {t(
                  "Tipp: Drucken Sie zuerst ein Probeexemplar und halten Sie es gegen das Licht, um Vorder- und Rückseite zu prüfen.",
                )}
              </p>
            )}
          </section>
          <section className={styles.group}>
            <h3>{t("Optionen")}</h3>
            {grid && (
              <Toggle
                checked={nUp}
                onChange={setNUp}
                label={t("{count} Stück auf einem A4-Bogen", { count: grid.columns * grid.rows })}
                hint={t("Spart Papier; die Exemplare werden danach ausgeschnitten.")}
              />
            )}
            <Toggle
              checked={cropMarks}
              onChange={setCropMarks}
              disabled={Boolean(grid && nUp)}
              label={t("Schnittmarken und 3 mm Beschnitt")}
              hint={t("Nur für eine Druckerei. Für den eigenen Drucker ausgeschaltet lassen.")}
            />
          </section>
          {busy && (
            <p className={styles.progress} role="status">
              <LoaderCircle className="cms-spin" size={18} aria-hidden="true" />
              {busy}
            </p>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          {done && (
            <Notice tone="success">
              {t(
                pages.length === 1
                  ? "„{file}“ wurde erstellt ({size} KB, 1 Seite). Falls der Download nicht startet, prüfen Sie die Download-Einstellungen Ihres Browsers."
                  : "„{file}“ wurde erstellt ({size} KB, {pages} Seiten). Falls der Download nicht startet, prüfen Sie die Download-Einstellungen Ihres Browsers.",
                { file: done.fileName, size: Math.round(done.size / 1024), pages: pages.length },
              )}
            </Notice>
          )}
        </div>
      </div>
    </Modal>
  );
}
