"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Clock3, Footprints, X } from "lucide-react";
import manifestData from "@/data/help-guides.json";
import {
  guideCapture,
  guideSearchText,
  type GuideManifest,
  type GuideShot,
  type GuideView,
  type HelpGuide,
} from "@/lib/help-guides";
import { useAdminLanguage } from "./admin-language";
import styles from "./help-guides.module.css";

const manifest = manifestData as unknown as GuideManifest;

/** "Im CMS zeigen": opens the area of a guide (and a settings tab) and, where the guide names one, starts the live tour at that step. */
export type GuideTarget = HelpGuide["target"];

const areaNames: Record<GuideView, string> = {
  dashboard: "Übersicht",
  pages: "Seiten bearbeiten",
  editor: "Seiten bearbeiten",
  blog: "Beiträge",
  media: "Medien",
  inquiries: "Anfragen",
  settings: "Einstellungen",
  account: "Mein Zugang",
  appointments: "Termine",
  commerce: "Shop",
  newsletter: "Newsletter",
  "restaurant-menu": "Speisen & Getränke",
  reservations: "Reservierungen",
  club: "Vereinsverwaltung",
  flyers: "Flyer Studio",
  presentations: "Präsentationen",
};

function useNarrow(query = "(max-width: 640px)") {
  // The viewer only opens after a click, so the first render already knows the screen size.
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return narrow;
}

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Enlargement that lets the highlight fill most of a small picture (phones), at most 2.6 times. */
export function focusZoom(shot: GuideShot): number {
  const share = Math.max(shot.highlight.width / shot.width, shot.highlight.height / shot.height);
  return Math.round(Math.min(2.6, Math.max(1, 0.8 / share)) * 100) / 100;
}

/**
 * A screenshot with the spotlight drawn over it: the picture twice, dimmed and desaturated below, the highlighted part
 * clear on top, a white frame with a soft ring in the CMS accent colour, and the pointer. Everything scales with the
 * picture, because positions are fractions of the captured viewport. `zoom`: the enlargement of the manifest, `focus`
 * an automatic one around the highlight (phones), `false` none.
 */
export function GuideFrame({
  shot,
  src = shot.src,
  alt,
  cursor = true,
  zoom = true,
  eager = false,
  className = "",
}: {
  shot: GuideShot;
  src?: string;
  alt: string;
  cursor?: boolean;
  zoom?: boolean | "focus";
  eager?: boolean;
  className?: string;
}) {
  const { width: w, height: h, highlight: rect } = shot;
  const left = rect.x / w,
    top = rect.y / h,
    right = (rect.x + rect.width) / w,
    bottom = (rect.y + rect.height) / h;
  const scale =
    zoom === "focus" ? Math.max(focusZoom(shot), shot.zoom ?? 1) : zoom && shot.zoom && shot.zoom > 1 ? shot.zoom : 1;
  // Enlarged pictures keep the highlight in the middle without showing anything outside the picture.
  const centre = (from: number, to: number) => Math.min(0, Math.max(1 - scale, 0.5 - (scale * (from + to)) / 2));
  const radius = ((rect.radius ?? 12) / w) * 100;
  const style = {
    "--frame-ratio": `${w} / ${h}`,
    "--spot-left": `${left * 100}%`,
    "--spot-top": `${top * 100}%`,
    "--spot-width": `${(right - left) * 100}%`,
    "--spot-height": `${(bottom - top) * 100}%`,
    "--spot-radius": `${radius}cqw`,
    "--spot-clip": `inset(${top * 100}% ${(1 - right) * 100}% ${(1 - bottom) * 100}% ${left * 100}% round ${radius}cqw)`,
    "--frame-zoom": scale,
    "--frame-shift": `translate(${centre(left, right) * 100}%, ${centre(top, bottom) * 100}%) scale(${scale})`,
    ...(shot.cursor
      ? { "--cursor-x": `${(shot.cursor.x / w) * 100}%`, "--cursor-y": `${(shot.cursor.y / h) * 100}%` }
      : {}),
  } as CSSProperties;
  const loading = eager ? "eager" : "lazy";
  // Spans, so the picture may also sit inside the button of a card.
  return (
    <span className={`${styles.frame} ${className}`} style={style}>
      <span className={styles.frameLayer} data-zoomed={scale > 1 || undefined}>
        <img
          className={styles.frameDim}
          src={src}
          alt=""
          aria-hidden="true"
          width={w}
          height={h}
          loading={loading}
          decoding="async"
          draggable={false}
        />
        <img
          className={styles.frameLit}
          src={src}
          alt={alt}
          width={w}
          height={h}
          loading={loading}
          decoding="async"
          draggable={false}
        />
        <span className={styles.ring} aria-hidden="true" />
        {cursor && shot.cursor && (
          <svg className={styles.cursor} viewBox="0 0 24 30" aria-hidden="true" focusable="false">
            <path d="M3 2.5v21.2l5.6-5.3 3.6 8.6 3.6-1.5-3.6-8.4h7.7Z" />
          </svg>
        )}
      </span>
    </span>
  );
}

/** Guides whose pictures exist; a guide without pictures stays off the Help page until the capture has run. */
export function capturedGuides(guides: readonly HelpGuide[], language: "de" | "en"): HelpGuide[] {
  return guides.filter(guide => {
    const capture = guideCapture(manifest, guide.id, language);
    return Boolean(capture && guide.steps.every(step => capture.steps[step.id]));
  });
}

/** Back to the card that opened the guide, after the dialog has gone (two frames: WebKit moves the focus itself first). */
function returnFocus(target: HTMLElement | null) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (target?.isConnected) target.focus({ preventScroll: true });
    }),
  );
}

/** The cards of the visual guides on the Help page and the viewer they open. `guides` is already limited to what the person may do. */
export function HelpGuides({
  guides,
  query,
  onShowInCms,
}: {
  guides: HelpGuide[];
  query: string;
  onShowInCms: (target: GuideTarget) => void;
}) {
  const { t, language } = useAdminLanguage();
  const available = useMemo(() => capturedGuides(guides, language), [guides, language]);
  const shown = query ? available.filter(guide => guideSearchText(guide, t, language).includes(query)) : available;
  const [open, setOpen] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const headingId = useId();
  const guide = available.find(candidate => candidate.id === open);
  if (!shown.length) return null;
  return (
    <section className={`cms-help-visual ${styles.guides}`} aria-labelledby={headingId} data-help="help-guides">
      <div className={styles.sectionHead}>
        <h2 id={headingId}>{t("Schritt für Schritt")}</h2>
        <p>
          {t("Bildschirmfotos aus Ihrer Verwaltung zeigen, wo Sie klicken.")}{" "}
          {shown.length === 1 ? t("1 Anleitung") : t("{count} Anleitungen", { count: shown.length })}
        </p>
      </div>
      <ul className={styles.cards}>
        {shown.map(item => {
          const capture = guideCapture(manifest, item.id, language)!;
          const step = item.steps.find(candidate => candidate.id === capture.cover.step) ?? item.steps[0];
          // The title is the button; its ::after covers the whole card, so the card stays one click target with a short name.
          return (
            <li key={item.id} className={styles.card}>
              <GuideFrame
                shot={capture.steps[step.id]}
                src={capture.cover.src}
                alt=""
                cursor={false}
                zoom={false}
                className={styles.cardFrame}
              />
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-describedby={`${headingId}-${item.id}`}
                    data-guide={item.id}
                    onClick={event => {
                      opener.current = event.currentTarget;
                      setOpen(item.id);
                    }}
                  >
                    {t(item.title)}
                  </button>
                </h3>
                <span id={`${headingId}-${item.id}`} className={styles.cardSummary}>
                  {t(item.summary)}
                </span>
                <span className={styles.cardMeta}>
                  <span>
                    <Clock3 size={14} aria-hidden="true" />
                    {t("ca. {count} Min.", { count: item.minutes })}
                  </span>
                  <span>
                    <Footprints size={14} aria-hidden="true" />
                    {t("{count} Schritte", { count: item.steps.length })}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {guide && (
        <GuideViewer
          key={guide.id}
          guide={guide}
          onClose={() => {
            setOpen(null);
            returnFocus(opener.current);
          }}
          onShowInCms={target => {
            setOpen(null);
            onShowInCms(target);
          }}
        />
      )}
    </section>
  );
}

/** One guide as a dialog: large picture with the spotlight, the step beside it (below on smaller screens), arrows and dots. */
export function GuideViewer({
  guide,
  onClose,
  onShowInCms,
  initialStep = 0,
}: {
  guide: HelpGuide;
  onClose: () => void;
  onShowInCms: (target: GuideTarget) => void;
  initialStep?: number;
}) {
  const { t, language } = useAdminLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(Math.min(Math.max(0, initialStep), guide.steps.length - 1));
  // The previous picture stays below the new one until the new one has faded in.
  const [leaving, setLeaving] = useState<number | null>(null);
  const narrow = useNarrow();
  const id = useId();
  const capture = guideCapture(manifest, guide.id, language);
  const step = guide.steps[index];
  const last = index === guide.steps.length - 1;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
    return () => {
      if (element?.open) element.close();
    };
  }, []);

  // The following picture is loaded ahead, so the next step appears without waiting.
  useEffect(() => {
    const upcoming = guide.steps[index + 1];
    const shot = upcoming && capture?.steps[upcoming.id];
    if (shot) {
      const image = new Image();
      image.decoding = "async";
      image.src = shot.src;
    }
  }, [guide, index, capture]);

  // The dialog closes before React removes it, so the browser returns the focus to the card (WebKit on touch devices
  // ignores a later focus() outside a user gesture).
  const close = useCallback(() => {
    const element = dialog.current;
    if (element?.open) element.close();
    onClose();
  }, [onClose]);

  const go = useCallback(
    (target: number) => {
      if (target < 0 || target >= guide.steps.length || target === index) return;
      setLeaving(reducedMotion() ? null : index);
      setIndex(target);
    },
    [guide.steps.length, index],
  );

  function keydown(event: ReactKeyboardEvent<HTMLDialogElement>) {
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (typing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      go(index + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      go(0);
    } else if (event.key === "End") {
      event.preventDefault();
      go(guide.steps.length - 1);
    }
  }

  const frames = [leaving, index].filter(
    (value, position, list): value is number => value !== null && list.indexOf(value) === position,
  );
  const target = guide.target;
  const area = t(
    target.settings === "security"
      ? "Zugang"
      : target.settings === "app"
        ? "App & Benachrichtigungen"
        : areaNames[target.view],
  );
  const targetText = target.tour
    ? t("Öffnet „{area}“ und zeigt dort die Schritte live.", { area })
    : t("Öffnet „{area}“.", { area });
  const count = { step: index + 1, total: guide.steps.length };

  return (
    <dialog
      ref={dialog}
      className={styles.viewer}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      data-help="guide-viewer"
      data-guide-viewer={guide.id}
      onCancel={event => {
        event.preventDefault();
        close();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={keydown}
    >
      <div className={styles.viewerInner}>
        <header className={styles.viewerHead}>
          <div>
            <p className={styles.eyebrow}>
              {t("Anleitung")} · {t("ca. {count} Min.", { count: guide.minutes })} ·{" "}
              {t("{count} Schritte", { count: guide.steps.length })}
            </p>
            <h2 id={`${id}-title`}>{t(guide.title)}</h2>
          </div>
          <button
            type="button"
            className={`cms-icon-button ${styles.close}`}
            aria-label={t("Anleitung schließen")}
            title={t("Schließen")}
            onClick={close}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.viewerBody}>
          <div className={styles.stage}>
            {frames.map(position => {
              const item = guide.steps[position];
              const shot = capture?.steps[item.id];
              if (!shot) return null;
              const current = position === index;
              return (
                <figure
                  key={item.id}
                  className={styles.stageFrame}
                  data-current={current || undefined}
                  data-leaving={!current || undefined}
                  aria-hidden={!current || undefined}
                  onAnimationEnd={event => {
                    if (current && event.target === event.currentTarget) setLeaving(null);
                  }}
                >
                  <GuideFrame shot={shot} alt={current ? t(item.alt) : ""} zoom={narrow ? "focus" : true} eager />
                </figure>
              );
            })}
          </div>
          <div className={styles.stepPanel}>
            <p className={styles.stepCount}>
              <span className={styles.badge} aria-hidden="true">
                {index + 1}
              </span>
              {t("Schritt {step} von {total}", count)}
            </p>
            <div className={styles.stepCopy} key={step.id}>
              <h3>{t(step.title)}</h3>
              <p id={`${id}-text`}>{t(step.text)}</p>
            </div>
            <p className="cms-visually-hidden" aria-live="polite" aria-atomic="true">
              {t("Schritt {step} von {total}", count)}: {t(step.title)}. {t(step.text)}
            </p>
            <div className={styles.dots} role="group" aria-label={t("Schritte")}>
              {guide.steps.map((item, position) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.dot}
                  aria-label={t("Schritt {step}: {title}", { step: position + 1, title: t(item.title) })}
                  aria-current={position === index ? "step" : undefined}
                  data-done={position < index || undefined}
                  onClick={() => go(position)}
                >
                  <span />
                </button>
              ))}
            </div>
            <div className={styles.controls}>
              <button
                type="button"
                className="cms-button cms-button--default"
                disabled={index === 0}
                onClick={() => go(index - 1)}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                {t("Zurück")}
              </button>
              <button
                ref={next}
                type="button"
                className="cms-button cms-button--primary"
                onClick={() => (last ? close() : go(index + 1))}
              >
                {last ? (
                  <>
                    {t("Fertig")}
                    <Check size={16} aria-hidden="true" />
                  </>
                ) : (
                  <>
                    {t("Weiter")}
                    <ArrowRight size={16} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
            <p className={styles.keys} aria-hidden="true">
              <kbd>←</kbd>
              <kbd>→</kbd> {t("blättern")} · <kbd>Esc</kbd> {t("schließen")}
            </p>
            <div className={styles.cmsLink}>
              <button
                type="button"
                className="cms-button cms-button--quiet"
                onClick={() => onShowInCms(target)}
                aria-describedby={`${id}-target`}
              >
                {t("Im CMS zeigen")}
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
              <span id={`${id}-target`}>{targetText}</span>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
