"use client";

import { Bot, ChevronDown, ClipboardCopy, Download, FileText, HardDriveDownload, Link2, Sparkles } from "lucide-react";
import { useEffect, useId, useState, type MouseEvent, type ReactNode } from "react";
import type { AiConnection } from "@/lib/presentations/model";
import { Button } from "../admin-ui";
import { usePresentationText } from "./i18n";
import styles from "./presentations.module.css";

export const OFFLINE_STUDIO_URL = "/api/admin/presentations/offline";
/** "KI & Agenten" keeps this address; its anchors open one provider's guide or the list of connected AIs. */
export const AGENTS_URL = "/admin/agents";
const PROVIDERS = [
  { id: "claude", name: "Claude" },
  { id: "chatgpt", name: "ChatGPT" },
  { id: "gemini", name: "Gemini" },
  { id: "copilot", name: "Copilot" },
] as const;
const STORAGE_KEY = "cms-presentations-ai-guide";

function storedOpen(): boolean | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "open" ? true : value === "closed" ? false : null;
  } catch {
    return null;
  }
}
function storeOpen(open: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, open ? "open" : "closed");
  } catch {
    /* private mode or blocked storage: open state stays for this visit */
  }
}

/** Download link of the offline studio (start deck or a blank title slide), styled as a CMS button. */
export function OfflineStudioLink({
  deck = "start",
  variant = "default",
  children,
}: {
  deck?: "start" | "blank";
  variant?: "default" | "quiet";
  children: ReactNode;
}) {
  return (
    <a
      className={`cms-button cms-button--${variant}`}
      href={`${OFFLINE_STUDIO_URL}?deck=${deck}`}
      download
      data-offline-studio={deck}
    >
      {children}
    </a>
  );
}

/**
 * A link into "KI & Agenten" (/admin/agents#…). A plain click stays in the CMS (the page saves first and keeps its state);
 * a new tab or window opens the address itself.
 */
function AgentsLink({
  anchor,
  onOpenAgents,
  className,
  children,
}: {
  anchor?: string;
  onOpenAgents: (anchor?: string) => void;
  className?: string;
  children: ReactNode;
}) {
  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpenAgents(anchor);
  };
  return (
    <a
      className={className}
      href={anchor ? `${AGENTS_URL}#${anchor}` : AGENTS_URL}
      onClick={open}
      data-agents-link={anchor ?? ""}
    >
      {children}
    </a>
  );
}

/**
 * "Mit KI arbeiten – drei Wege": connected AI, copy in and out of the studio, or the offline file – the same ways, names
 * and order as both "Mit KI" dialogs. Collapsible; the choice is remembered in this browser (open on the first visit and
 * while there are no presentations yet). Only people who may manage AI connections (the owner) get the way into them.
 */
export function AiGuide({
  ai,
  empty,
  onOpenAgents,
  onImport,
}: {
  ai?: AiConnection;
  empty: boolean;
  onOpenAgents?: (anchor?: string) => void;
  onImport: () => void;
}) {
  const { t } = usePresentationText();
  const id = useId();
  const site = ai?.site || "Website";
  const [open, setOpen] = useState(() => storedOpen() ?? true);
  useEffect(() => {
    if (empty) setOpen(true);
  }, [empty]);
  const toggle = () =>
    setOpen(value => {
      storeOpen(!value);
      return !value;
    });

  return (
    <section className={styles.guide} aria-labelledby={`${id}-title`} data-ai-guide={open ? "open" : "closed"}>
      <button
        type="button"
        className={styles.guideHead}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={toggle}
      >
        <Sparkles size={18} aria-hidden="true" />
        <span className={styles.guideTitle}>
          <strong id={`${id}-title`}>{t("Mit KI arbeiten – drei Wege")}</strong>
          <small>
            {t("Verbunden, per Kopieren im Studio oder mit der Offline-Datei – je nachdem, welche KI Sie nutzen.")}
          </small>
        </span>
        <span className={styles.guideToggle}>
          {open ? t("Ausblenden") : t("Anzeigen")}
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div id={`${id}-body`} className={styles.ways}>
          <article className={styles.way} data-way="connected">
            <h3>
              <Bot size={17} aria-hidden="true" />
              {t("Verbundene KI")}
            </h3>
            <p className={styles.wayLead}>{t("Kein Kopieren: Die KI legt die Präsentation direkt hier an.")}</p>
            <p className={styles.wayWhen}>
              {t("Sinnvoll, wenn Sie regelmäßig mit Claude, ChatGPT, Gemini oder Copilot arbeiten.")}
            </p>
            <ol className={styles.waySteps}>
              <li>
                {t(
                  "Unter „KI & Agenten“ Claude, ChatGPT, Gemini oder Microsoft Copilot mit dem CMS verbinden – ohne Schlüssel, Sie geben den Zugriff im CMS frei.",
                )}
              </li>
              <li>
                {t(
                  "Im Chat schreiben, z. B. „Erstelle in {site} eine Präsentation für den Kundentermin mit … über …“.",
                  { site },
                )}
              </li>
              <li>{t("Die Präsentation erscheint hier in der Übersicht.")}</li>
            </ol>
            <p className={styles.wayNote}>
              {ai?.connected
                ? t("Eine KI ist verbunden und darf Präsentationen anlegen.")
                : t(
                    "Jetzt verfügbar für claude.ai (auch Desktop und App), ChatGPT, Gemini und Microsoft Copilot; Claude Code und eigene Programme mit API-Schlüssel.",
                  )}
            </p>
            {onOpenAgents ? (
              <>
                <div className={styles.wayActions}>
                  <AgentsLink
                    className="cms-button cms-button--default"
                    anchor={ai?.connected ? "verbunden" : undefined}
                    onOpenAgents={onOpenAgents}
                  >
                    <Link2 size={16} aria-hidden="true" />
                    {ai?.connected ? t("Verbundene KIs ansehen") : t("KI verbinden")}
                  </AgentsLink>
                </div>
                <p className={styles.wayNote}>
                  {t("Anleitung für")}{" "}
                  {PROVIDERS.map((provider, index) => (
                    <span key={provider.id}>
                      {index > 0 && " · "}
                      <AgentsLink anchor={provider.id} onOpenAgents={onOpenAgents}>
                        {provider.name}
                      </AgentsLink>
                    </span>
                  ))}
                </p>
              </>
            ) : (
              <p className={styles.wayNote}>{t("Zum Verbinden bitte die Inhaberin oder den Inhaber fragen.")}</p>
            )}
          </article>
          <article className={styles.way} data-way="studio">
            <h3>
              <ClipboardCopy size={17} aria-hidden="true" />
              {t("Im Studio")}
            </h3>
            <p className={styles.wayLead}>{t("Einmal hin, einmal zurück kopieren.")}</p>
            <p className={styles.wayWhen}>
              {t("Funktioniert mit jeder KI, auch ohne Verbindung – auch mit internen Modellen.")}
            </p>
            <ol className={styles.waySteps}>
              <li>
                {t(
                  "„Mit KI erstellen“ wählen (in einer Präsentation oben „KI“), beschreiben, worum es geht, und „Anleitung kopieren“.",
                )}
              </li>
              <li>{t("In der KI einfügen und abschicken.")}</li>
              <li>
                {t(
                  "Die Antwort der KI kopieren und unter „Antwort einfügen“ einfügen – das Studio baut daraus die Folien im Look von {site}.",
                  { site },
                )}
              </li>
            </ol>
          </article>
          <article className={styles.way} data-way="offline">
            <h3>
              <HardDriveDownload size={17} aria-hidden="true" />
              {t("Offline-Datei")}
            </h3>
            <p className={styles.wayLead}>
              {t("Die Datei enthält die Anleitung schon – nichts kopieren, einfach in den KI-Chat ziehen.")}
            </p>
            <p className={styles.wayWhen}>{t("Sinnvoll für KI-Chats mit Datei-Upload und alte PowerPoints.")}</p>
            <ol className={styles.waySteps}>
              <li>
                {t(
                  "Offline-Studio herunterladen, in den KI-Chat ziehen (Claude, ChatGPT, Gemini mit Datei-Upload) und beschreiben, was Sie brauchen – gern mit alter PowerPoint.",
                )}
              </li>
              <li>{t("Die KI liefert die Datei oder das Folienskript zurück.")}</li>
              <li>
                {t("Hier „Neue Präsentation“ → „Folienskript“ wählen und die .html-Datei oder den Text importieren.")}
              </li>
            </ol>
            <p className={styles.wayNote}>
              {t(
                "Auch ohne Internet: per Doppelklick öffnen, bearbeiten, präsentieren, als PDF oder PowerPoint speichern.",
              )}
            </p>
            <div className={styles.wayActions}>
              <OfflineStudioLink>
                <Download size={16} aria-hidden="true" />
                {t("Offline-Studio herunterladen")}
              </OfflineStudioLink>
              <Button variant="quiet" onClick={onImport}>
                <FileText size={16} aria-hidden="true" />
                {t("Folienskript importieren")}
              </Button>
            </div>
            <p className={styles.wayNote}>
              <a href={`${OFFLINE_STUDIO_URL}?deck=blank`} download data-offline-studio="blank">
                {t("Offline-Studio mit leerer Titelfolie")}
              </a>
            </p>
          </article>
        </div>
      )}
    </section>
  );
}
