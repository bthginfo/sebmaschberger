"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, LoaderCircle } from "lucide-react";
import { IconButton } from "./admin-ui";
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import { useAdminLanguage } from "@/components/admin/admin-language";
export function BusinessPdfPreview({ bytes, loading }: { bytes: Uint8Array | null; loading: boolean }) {
  const { t } = useAdminLanguage();
  const host = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(600),
    [doc, setDoc] = useState<PDFDocumentProxy | null>(null),
    [page, setPage] = useState(1),
    [error, setError] = useState(""),
    [rendering, setRendering] = useState(false);
  useEffect(() => {
    if (!host.current) return;
    const observe = new ResizeObserver(() => setWidth(host.current?.clientWidth || 600));
    observe.observe(host.current);
    return () => observe.disconnect();
  }, []);
  useEffect(() => {
    if (!bytes) return;
    let cancelled = false,
      task: PDFDocumentLoadingTask | undefined;
    setError("");
    setRendering(true);
    void import("pdfjs-dist")
      .then(async pdf => {
        pdf.GlobalWorkerOptions.workerSrc = "/pdf-worker.mjs";
        task = pdf.getDocument({ data: bytes.slice() });
        const next = await task.promise;
        if (cancelled) {
          await task.destroy();
          return;
        }
        setDoc(next);
        setPage(1);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Die PDF-Vorschau konnte nicht geladen werden. Bitte die Vorschau erneut öffnen.");
          setRendering(false);
        }
      });
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [bytes]);
  useEffect(() => {
    if (!doc || !canvas.current) return;
    let cancelled = false,
      task: RenderTask | undefined;
    setRendering(true);
    void doc
      .getPage(page)
      .then(async p => {
        if (cancelled || !canvas.current) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2),
          viewport = p.getViewport({ scale: (Math.max(220, width) / p.getViewport({ scale: 1 }).width) * ratio });
        canvas.current.width = Math.ceil(viewport.width);
        canvas.current.height = Math.ceil(viewport.height);
        task = p.render({ canvas: canvas.current, viewport });
        await task.promise;
        if (!cancelled) setRendering(false);
      })
      .catch(reason => {
        if (!cancelled && reason?.name !== "RenderingCancelledException") {
          setError("Die PDF-Seite konnte nicht dargestellt werden.");
          setRendering(false);
        }
      });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, width]);
  function download() {
    if (!bytes) return;
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type: "application/pdf" })),
      a = document.createElement("a");
    a.href = url;
    a.download = "gestaltung-vorschau.pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return (
    <section className="business-pdf" aria-label={t("Originalgetreue PDF-Vorschau")}>
      <div className="business-preview-bar">
        <span aria-live="polite">
          {loading || rendering ? (
            <>
              <LoaderCircle size={15} className="cms-spin" />
              {t("Vorschau wird aktualisiert …")}
            </>
          ) : (
            t("Originalgetreue PDF-Vorschau")
          )}
        </span>
        <IconButton label={t("PDF-Vorschau herunterladen")} disabled={!bytes} onClick={download}>
          <Download size={17} />
        </IconButton>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="business-pdf-page" ref={host}>
        {!bytes && <p>{t("Ihre Vorschau wird vorbereitet.")}</p>}
        <canvas
          ref={canvas}
          role="img"
          aria-label={t("PDF-Vorschau, Seite {0} von {1}", { 0: page, 1: doc?.numPages || "…" })}
        />
      </div>
      <div className="business-preview-pages">
        <IconButton label={t("Vorherige PDF-Seite")} disabled={page <= 1} onClick={() => setPage(n => n - 1)}>
          <ChevronLeft size={18} />
        </IconButton>
        <span>
          {t("Seite") + " "}
          {page}
          {" " + t("von") + " "}
          {doc?.numPages || "…"}
        </span>
        <IconButton
          label={t("Nächste PDF-Seite")}
          disabled={!doc || page >= doc.numPages}
          onClick={() => setPage(n => n + 1)}
        >
          <ChevronRight size={18} />
        </IconButton>
      </div>
    </section>
  );
}
