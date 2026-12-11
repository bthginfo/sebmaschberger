"use client";

// Parts every on-demand area of the workspace shares (workspace-areas.tsx): the loading state, the message when an
// area's file cannot be fetched, and the helpers that fetch a likely next area ahead of the click.
import { useEffect, useReducer, useState, type ComponentType, type ReactNode } from "react";
import { Button, IconButton, LoaderCircle, RefreshCw, X } from "./admin-ui";
import { useAdminLanguage } from "./admin-language";

type AreaComponent<Props> = ComponentType<Props>;
type FailureProps<Props> = { props: Props; busy: boolean; onRetry: () => void };

/** Most areas arrive faster than this; the loading text appears only for the slower ones. */
const loadingDelay = 300;

function useLoadingVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), loadingDelay);
    return () => clearTimeout(timer);
  }, []);
  return visible;
}

/**
 * Shown while an area's code is fetched. The placeholder fills the area at once, so nothing jumps when the area
 * appears; spinner and text follow after a short delay and are announced through the status region.
 */
export function AreaLoading({ label }: { label: string }) {
  const { t } = useAdminLanguage();
  const visible = useLoadingVisible();
  return (
    <section className="cms-empty" style={{ flex: 1 }} role="status" aria-live="polite" data-area-loading="">
      {visible && (
        <>
          <LoaderCircle className="cms-spin" size={24} aria-hidden="true" />
          <p>{t("Der Bereich „{panel}“ wird geladen …", { panel: t(label) })}</p>
        </>
      )}
    </section>
  );
}

/** The same for parts that open above the workspace (guided tour, publication review): a note at the screen's edge. */
export function OverlayLoading({ label }: { label: string }) {
  const { t } = useAdminLanguage();
  const visible = useLoadingVisible();
  return (
    <div className="cms-toasts" role="status" aria-live="polite" data-area-loading="">
      {visible && (
        <div className="cms-toast">
          <LoaderCircle className="cms-spin" size={16} aria-hidden="true" />
          <span>{t("Der Bereich „{panel}“ wird geladen …", { panel: t(label) })}</span>
        </div>
      )}
    </div>
  );
}

function unavailableText(t: ReturnType<typeof useAdminLanguage>["t"], label: string) {
  return t(
    "Der Bereich „{panel}“ konnte nicht geladen werden. Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.",
    { panel: t(label) },
  );
}

function RetryButton({ busy, onRetry, className }: { busy: boolean; onRetry: () => void; className?: string }) {
  const { t } = useAdminLanguage();
  return (
    <Button className={className} busy={busy} onClick={onRetry}>
      {!busy && <RefreshCw size={16} aria-hidden="true" />}
      {t("Erneut versuchen")}
    </Button>
  );
}

/** An area whose file could not be fetched (offline, interrupted connection): the reason and another try, in place. */
export function AreaUnavailable({ label, busy, onRetry }: { label: string; busy: boolean; onRetry: () => void }) {
  const { t } = useAdminLanguage();
  return (
    <section className="cms-empty" style={{ flex: 1 }} data-area-unavailable="">
      <p role="alert">{unavailableText(t, label)}</p>
      <RetryButton busy={busy} onRetry={onRetry} />
    </section>
  );
}

/** The same for parts above the workspace. `onClose` leaves the part, because the workspace behind it may be inert. */
export function OverlayUnavailable({
  label,
  busy,
  onRetry,
  onClose,
}: {
  label: string;
  busy: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { t } = useAdminLanguage();
  return (
    <div className="cms-toasts" data-area-unavailable="">
      <div className="cms-toast cms-toast--error" role="alert">
        <span>{unavailableText(t, label)}</span>
        <RetryButton className="cms-toast-action" busy={busy} onRetry={onRetry} />
        <IconButton label={t("Meldung schließen")} onClick={onClose}>
          <X size={15} />
        </IconButton>
      </div>
    </div>
  );
}

/**
 * Loader for `next/dynamic`: resolves to the area, or — when its file cannot be fetched — to a stand-in that explains
 * the failure and asks again without reloading the page (unsaved work stays in the workspace). Once a later attempt
 * succeeds, the stand-in renders the area itself, also when the area is opened again.
 */
export function loadArea<Props extends object>(
  load: () => Promise<AreaComponent<Props>>,
  failure: (state: FailureProps<Props>) => ReactNode,
): Promise<AreaComponent<Props>> {
  let Loaded: AreaComponent<Props> | undefined;
  let pending: Promise<void> | undefined;
  const attempt = () =>
    (pending ??= load()
      .then(component => {
        Loaded = component;
      })
      .finally(() => {
        pending = undefined;
      }));
  function Recovering(props: Props) {
    const [busy, setBusy] = useState(false);
    const [, refresh] = useReducer((count: number) => count + 1, 0);
    // Opening the area again later asks once more without a click.
    useEffect(() => {
      if (Loaded) return;
      let mounted = true;
      attempt().then(
        () => mounted && refresh(),
        () => {},
      );
      return () => {
        mounted = false;
      };
    }, []);
    if (Loaded) return <Loaded {...props} />;
    const onRetry = () => {
      setBusy(true);
      attempt().then(refresh, () => setBusy(false));
    };
    return failure({ props, busy, onRetry });
  }
  return load().then(
    component => (Loaded = component),
    () => Recovering,
  );
}

/** Data saver and very slow connections fetch an area when it is opened, not ahead of time. */
function mayPreload() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection;
  return !connection?.saveData && !/(^|-)2g$/.test(connection?.effectiveType ?? "");
}

/** Fetches code for a likely next step. Failures are silent: opening the area asks again and reports them. */
export function preloadQuietly(load: () => Promise<unknown>) {
  if (typeof window === "undefined" || !mayPreload()) return;
  void load().catch(() => {});
}

/** Runs `preload` once the browser is idle after this component appeared (not on data saver). */
export function useIdlePreload(preload: () => void) {
  useEffect(() => {
    if (!mayPreload()) return;
    // Safari has no requestIdleCallback; a short pause after the first paint serves the same purpose.
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(preload, 1500);
      return () => clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(() => preload(), { timeout: 4000 });
    return () => window.cancelIdleCallback(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
