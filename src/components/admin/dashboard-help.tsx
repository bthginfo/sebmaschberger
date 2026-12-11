"use client";

import styles from "./dashboard-clarity.module.css";

import { useAdminLanguage } from "./admin-language";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { OperationsCheck } from "./operations-check";
import type { OperationAction } from "@/lib/operations/model";
import {
  CalendarDays,
  CircleAlert,
  Info,
  Newspaper,
  Pencil,
  Presentation,
  Printer,
  ShoppingBag,
  Users,
} from "lucide-react";
import { DashboardDisclosure } from "./dashboard-disclosure";
import { launchPublicationIssues } from "@/lib/launch-content.mjs";
import { searchReadinessIssues } from "@/lib/search-readiness.mjs";
import { overviewTasks, publicationSummary, type OverviewTarget } from "@/lib/admin-overview";
import { inquirySubject } from "@/lib/inquiry-subject";
import type { AdminBootstrap, WebsiteContent } from "@/lib/types";
import {
  ArrowRight,
  Button,
  Check,
  CircleHelp,
  ExternalLink,
  Image,
  Mail,
  Notice,
  ShieldCheck,
  formatDate,
} from "./admin-ui";
import type { AdminView } from "./admin-app";

// The Help page is a file of its own (help-panel.tsx): the start view does not carry the guides and the section
// library along.
export function Dashboard({
  data,
  content,
  dirty,
  onNavigate,
  onCompleteOnboarding,
  onStartTour,
  onOperation,
  onPublish,
}: {
  data: AdminBootstrap;
  content: WebsiteContent;
  dirty: boolean;
  onNavigate: (view: AdminView) => void;
  onCompleteOnboarding: () => Promise<void>;
  onStartTour?: () => void;
  onOperation: (action: OperationAction) => void;
  onPublish?: () => void;
}) {
  const { t: adminText, language } = useAdminLanguage();
  const [completing, setCompleting] = useState(false);
  const launch = useRef<HTMLDetailsElement>(null);
  const launchIssues = useMemo(
    () => launchPublicationIssues(data.state.published, data.settings.siteUrl, adminText),
    [data.state.published, data.settings.siteUrl, adminText],
  );
  const searchIssues = useMemo(
    () => searchReadinessIssues(data.state.published, adminText),
    [data.state.published, adminText],
  );
  // The launch check lives in the "Technik" area; a task opens it there and moves the focus to its header.
  function openLaunchCheck() {
    if (!launch.current) return;
    launch.current.open = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    launch.current.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
    launch.current.querySelector("summary")?.focus({ preventScroll: true });
  }
  const newInquiries = data.inquiries.filter(inquiry => inquiry.status === "new").length;
  const publication = useMemo(
    () =>
      publicationSummary({
        draft: data.state.draft,
        published: data.state.published,
        publishedAt: data.state.publishedAt,
        unsaved: dirty,
      }),
    [data.state.draft, data.state.published, data.state.publishedAt, dirty],
  );
  const differsFromPublished = publication.state === "pending" || publication.state === "first";
  const publishFirst = Boolean(onPublish) && differsFromPublished && !dirty;
  const tasks = overviewTasks({
    publication,
    newInquiries,
    media: data.media,
    launchIssues: launchIssues.length,
    smtpReady: data.system.smtp,
    owner: Boolean(onPublish),
  }).filter(task => task.id !== "publish" && task.id !== "inquiries");
  function openTask(target: OverviewTarget) {
    if (target === "publish") onPublish?.();
    else if (target === "settings-email") onOperation("email");
    else if (target === "launch-check") openLaunchCheck();
    else onNavigate(target);
  }
  // The large tools appear once their module is saved, as in the navigation (src/lib/team/permissions.ts).
  const saved = data.state.draft.config.modules;
  const studioEnabled = saved?.socialStudio?.enabled === true;
  const plannerEnabled = studioEnabled && saved?.socialPublishing?.enabled === true;
  const presentationsEnabled = saved?.presentationStudio?.enabled === true;
  const flyersEnabled = saved?.flyerStudio?.enabled === true;
  // The blog stays hidden until it is switched on; posts can be prepared before that.
  const blogInUse = content.config.blog?.enabled === true || (content.posts?.length ?? 0) > 0;
  // Everyday ways in, only for what this website uses. "Seiten bearbeiten" appears once: here only while publishing is
  // the main action above. Settings and Help stay in the navigation and the header.
  // Shop and appointments follow the edited configuration like the navigation; the coaching clients are always there.
  const quickActions: { id: string; label: string; icon: ReactNode; view: AdminView }[] = [
    ...(publishFirst
      ? [{ id: "pages", label: "Seiten bearbeiten", icon: <Pencil size={18} />, view: "pages" as const }]
      : []),
    ...(content.config.modules?.commerce
      ? [
          {
            id: "commerce",
            label: language === "de" ? "Shop verwalten" : "Manage shop",
            icon: <ShoppingBag size={18} />,
            view: "commerce" as const,
          },
        ]
      : []),
    ...(content.config.modules?.consultations?.enabled
      ? [
          {
            id: "appointments",
            label: language === "de" ? "Termine verwalten" : "Manage appointments",
            icon: <CalendarDays size={18} />,
            view: "appointments" as const,
          },
        ]
      : []),
    {
      id: "client-portal",
      label: language === "de" ? "Coaching-Kunden" : "Coaching clients",
      icon: <Users size={18} />,
      view: "client-portal",
    },
    ...(blogInUse
      ? [{ id: "blog", label: "Beitrag schreiben", icon: <Newspaper size={18} />, view: "blog" as const }]
      : []),
    ...(presentationsEnabled
      ? [
          {
            id: "presentations",
            label: "Präsentation erstellen",
            icon: <Presentation size={18} />,
            view: "presentations" as const,
          },
        ]
      : []),
    ...(flyersEnabled
      ? [{ id: "flyers", label: "Flyer gestalten", icon: <Printer size={18} />, view: "flyers" as const }]
      : []),
    { id: "media", label: "Medien", icon: <Image size={18} />, view: "media" },
    ...(studioEnabled
      ? [
          {
            id: "social",
            label: plannerEnabled ? "Social planen" : "Social gestalten",
            icon: <CalendarDays size={18} />,
            view: (plannerEnabled ? "planner" : "social") as AdminView,
          },
        ]
      : []),
  ];
  return (
    <div className={"cms-page cms-dashboard " + styles.overview}>
      <header className={styles.heading}>
        <h1>{adminText("Übersicht")}</h1>
        <a href="/" target="_blank" rel="noopener noreferrer" className="cms-button">
          {adminText("Website ansehen")}
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      </header>
      <div className={styles.work} data-help="dashboard-status">
        <section className={styles.publication}>
          <h2>{adminText("Website-Stand")}</h2>
          <div className="cms-publication-status">
            <span
              className={"cms-publication-dot" + (dirty || differsFromPublished ? " cms-publication-dot--draft" : "")}
            />
            <strong>
              {dirty
                ? adminText("Ungespeicherte Änderungen")
                : publication.state === "first"
                  ? adminText("Erste Veröffentlichung vorbereiten")
                  : differsFromPublished
                    ? adminText("Ein Entwurf wartet auf Veröffentlichung")
                    : adminText("Website ist veröffentlicht")}
            </strong>
          </div>
          <p className={styles.statusDetail}>
            {publication.state === "unsaved"
              ? adminText(
                  "Speichern Sie Ihre Änderungen im Editor. Die Website zeigt weiter den veröffentlichten Stand.",
                )
              : differsFromPublished
                ? publication.changes
                  ? adminText(publication.changes === 1 ? "1 Änderung: {p1}" : "{p2} Änderungen: {p1}", {
                      p1: publication.names.join(" · ") + (publication.changes > publication.names.length ? " …" : ""),
                      p2: publication.changes,
                    })
                  : adminText("Der gespeicherte Entwurf ist bereit für die erste Veröffentlichung.")
                : data.state.publishedAt
                  ? adminText("Zuletzt veröffentlicht: {p1}", {
                      p1: formatDate(data.state.publishedAt, true, language),
                    })
                  : adminText("Prüfen Sie Inhalte und Kontaktangaben vor dem Start.")}
          </p>
          <div className={styles.actions}>
            {publishFirst ? (
              <Button variant="primary" onClick={onPublish}>
                {adminText("Prüfen und veröffentlichen")}
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            ) : (
              <Button variant="primary" onClick={() => onNavigate(dirty ? "editor" : "pages")}>
                {dirty ? adminText("Weiter bearbeiten") : adminText("Seiten bearbeiten")}
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            )}
          </div>
          <DashboardDisclosure variant="inline" title={language === "en" ? "Website details" : "Details zur Website"}>
            <dl className={styles.facts}>
              <div>
                <dt>{adminText("Zuletzt bearbeitet")}</dt>
                <dd>{formatDate(data.state.updatedAt, true, language)}</dd>
              </div>
              <div>
                <dt>{adminText("Zuletzt veröffentlicht")}</dt>
                <dd>{formatDate(data.state.publishedAt, true, language)}</dd>
              </div>
              <div>
                <dt>{adminText("Umfang")}</dt>
                <dd>
                  {content.pages.length} {adminText(content.pages.length === 1 ? "Seite" : "Seiten")} ·{" "}
                  {data.media.length} {adminText(data.media.length === 1 ? "Datei" : "Dateien")}
                </dd>
              </div>
            </dl>
          </DashboardDisclosure>
        </section>
        <section className={"cms-dashboard-inquiries " + styles.inquiries}>
          <div className="cms-inline-heading">
            <h2>{adminText("Neue Anfragen")}</h2>
            <span className="cms-count">{newInquiries}</span>
          </div>
          {newInquiries ? (
            <div className="cms-recent-inquiries">
              {data.inquiries
                .filter(inquiry => inquiry.status === "new")
                .slice(0, 3)
                .map(inquiry => (
                  <button key={inquiry.id} type="button" onClick={() => onNavigate("inquiries")}>
                    <Mail size={17} aria-hidden="true" />
                    <span>
                      <strong>{inquiry.name}</strong>
                      <small>{inquirySubject(inquiry.subject, adminText)}</small>
                    </span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                ))}
            </div>
          ) : (
            <div className="cms-dashboard-inbox-empty">
              <Mail size={28} strokeWidth={1.3} aria-hidden="true" />
              <p>{adminText("Zurzeit gibt es keine neuen Anfragen.")}</p>
            </div>
          )}
          <Button onClick={() => onNavigate("inquiries")}>
            {adminText("Anfragen öffnen")}
            <ArrowRight size={15} aria-hidden="true" />
          </Button>
        </section>
      </div>
      <section className={styles.tasks} aria-labelledby="cms-overview-tasks" data-help="dashboard-tasks">
        <h2 id="cms-overview-tasks">{adminText("Zu erledigen")}</h2>
        {tasks.length ? (
          <ul>
            {tasks.map(task => (
              <li key={task.id} data-tone={task.tone}>
                <span className={styles.taskIcon} aria-hidden="true">
                  {task.tone === "attention" ? <CircleAlert size={18} /> : <Info size={18} />}
                </span>
                <span className={styles.taskText}>
                  <strong>{adminText(task.title, task.values)}</strong>
                  <small>{adminText(task.detail)}</small>
                </span>
                <Button onClick={() => openTask(task.target)}>
                  {adminText(task.action)}
                  <ArrowRight size={15} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.allDone}>
            <Check size={17} aria-hidden="true" />
            {adminText("Alles erledigt. Gerade braucht nichts Ihre Aufmerksamkeit.")}
          </p>
        )}
      </section>
      <nav className={styles.quickActions} aria-label={adminText("Schnellzugriff")}>
        {quickActions.map(action => (
          <button key={action.id} type="button" onClick={() => onNavigate(action.view)}>
            <span aria-hidden="true">{action.icon}</span>
            {adminText(action.label)}
          </button>
        ))}
      </nav>
      {!data.settings.onboardingComplete && (
        <DashboardDisclosure icon={<CircleHelp size={18} />} title={adminText("Eine Änderung in drei Schritten")}>
          <ol className={styles.guide}>
            <li>
              <span>1</span>
              <div>
                <strong>{adminText("Seite bearbeiten")}</strong>
                <p>{adminText("Text direkt in der Vorschau anklicken. Bilder und Gestaltung daneben ändern.")}</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>{adminText("Entwurf speichern")}</strong>
                <p>
                  {adminText(
                    "Ihre Arbeit sichern. Die öffentliche Website bleibt bis zur Freigabe auf dem bisherigen Stand.",
                  )}
                </p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>{adminText("Veröffentlichen")}</strong>
                <p>{adminText("Desktop- und Smartphone-Vorschau prüfen und den gespeicherten Entwurf freigeben.")}</p>
              </div>
            </li>
          </ol>
          <div className={styles.panelActions}>
            {onStartTour && (
              <Button onClick={onStartTour}>
                {adminText("Geführte Tour starten")}
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            )}
            <Button
              disabled={completing}
              onClick={() => {
                setCompleting(true);
                void onCompleteOnboarding().finally(() => setCompleting(false));
              }}
            >
              {completing ? adminText("Wird gespeichert …") : adminText("Einführung abschließen")}
              <Check size={14} aria-hidden="true" />
            </Button>
          </div>
        </DashboardDisclosure>
      )}
      <div className={styles.technical} role="group" aria-labelledby="cms-overview-technical">
        <h2 id="cms-overview-technical">{adminText("Technik")}</h2>
        <OperationsCheck onAction={onOperation} />
        <DashboardDisclosure
          detailsRef={launch}
          icon={<ShieldCheck size={18} />}
          title={adminText("Startcheck & Verbindungen")}
        >
          <div className={styles.panelBlock}>
            <h3>{adminText("Veröffentlichte Inhalte")}</h3>
            {launchIssues.length ? (
              <ul>
                {launchIssues.map(issue => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : (
              <p>{adminText("Die formalen Inhalts- und Domaineinstellungen sind ausgefüllt.")}</p>
            )}
          </div>
          <DashboardDisclosure
            variant="inline"
            title={
              <>
                {adminText("Suchergebnis-Titel und Beschreibungen")} · {searchIssues.length}
              </>
            }
          >
            {searchIssues.length ? (
              <ul className={styles.issueList}>
                {searchIssues.map(issue => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : (
              <p className={styles.panelNote}>
                {adminText("Die veröffentlichten Seiten und Beiträge haben eigene Titel und Beschreibungen.")}
              </p>
            )}
            <Button onClick={() => onNavigate("editor")}>
              {adminText("Zum Seiteneditor")}
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </DashboardDisclosure>
          <div className={styles.panelBlock}>
            <h3>{adminText("Verbindungen")}</h3>
            <ul className={styles.connections}>
              {[
                {
                  label: "Datenbank",
                  ready: data.system.database,
                  detail: data.system.database ? data.settings.databaseRegion : "Noch nicht verbunden",
                },
                {
                  label: "Medienspeicher",
                  ready: data.system.blob,
                  detail: data.system.blob ? "Zugang hinterlegt" : "Noch nicht verbunden",
                },
                {
                  label: "E-Mail-Versand",
                  ready: data.system.smtp,
                  detail: data.system.smtp ? "SMTP gespeichert · Testmail prüfen" : "In Einstellungen einrichten",
                },
              ].map(item => (
                <li key={item.label}>
                  <span
                    className={"cms-system-dot" + (item.ready ? " cms-system-dot--ready" : "")}
                    aria-hidden="true"
                  />
                  <span>
                    <strong>{adminText(item.label)}</strong>
                    <small>{item.detail ? adminText(item.detail) : adminText("Verbunden")}</small>
                  </span>
                </li>
              ))}
            </ul>
            {(!data.system.database || !data.system.blob) && (
              <Notice>
                {adminText(
                  "Mindestens eine Verbindung fehlt. Prüfen Sie vor der produktiven Nutzung Datenbank und Medienspeicher.",
                )}
              </Notice>
            )}
            <p className={styles.panelNote}>
              {adminText("Prüfen Sie Uploads und Testmails mit den Zugängen dieses Projekts.")}
            </p>
            <Button onClick={() => onNavigate("settings")}>
              {adminText("Einstellungen öffnen")}
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </div>
        </DashboardDisclosure>
      </div>
    </div>
  );
}
