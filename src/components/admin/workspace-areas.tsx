"use client";

// The areas of the workspace. Each one is a file of its own that the browser fetches when the area is opened (or is
// about to be), so the workspace frame (admin-app.tsx) starts without the editors, and areas of modules that are
// switched off are never downloaded: they have no entry in the navigation and are never rendered.
// The four studios keep their own loaders next to this file (flyer-studio-loader.tsx and its siblings).
// tests/admin-bundle-boundaries.test.ts keeps every module listed here out of the frame's own code.
import { useEffect, type ComponentProps, type ComponentType } from "react";
import dynamic from "next/dynamic";
import {
  AreaLoading,
  AreaUnavailable,
  OverlayLoading,
  OverlayUnavailable,
  loadArea,
  preloadQuietly,
  useIdlePreload,
} from "./workspace-area";

const modules = {
  dashboard: () => import("./dashboard-help"),
  helpPanel: () => import("./help-panel"),
  designStudio: () => import("./design-studio"),
  pageOverview: () => import("./page-overview"),
  pageEditor: () => import("./page-editor"),
  routeTemplateEditor: () => import("./route-template-editor"),
  blogManager: () => import("./blog-manager"),
  mediaManager: () => import("./media-manager"),
  inquiryInbox: () => import("./inquiry-inbox"),
  commerceManager: () => import("./commerce-manager"),
  restaurantMenuManager: () => import("./restaurant-menu-manager"),
  reservationsManager: () => import("./reservations-manager"),
  appointmentsManager: () => import("./appointments-manager"),
  businessStudio: () => import("./business-studio"),
  siteSettings: () => import("./site-settings"),
  securityCenter: () => import("./security-center"),
  teamPanel: () => import("./team-panel"),
  workspaceAppSettings: () => import("@/components/workspace-app/workspace-app-settings"),
  publicationReview: () => import("./publication-review"),
  guidedTour: () => import("./guided-tour"),
};

/** An area inside the workspace's main region; `label` is its name in the navigation. */
function area<Props extends object>(label: string, load: () => Promise<ComponentType<Props>>) {
  return dynamic(
    () => loadArea(load, ({ busy, onRetry }) => <AreaUnavailable label={label} busy={busy} onRetry={onRetry} />),
    { ssr: false, loading: () => <AreaLoading label={label} /> },
  );
}

/** A part that opens above the workspace and can be closed. */
function overlay<Props extends { onClose: () => void }>(label: string, load: () => Promise<ComponentType<Props>>) {
  return dynamic(
    () =>
      loadArea(load, ({ props, busy, onRetry }) => (
        <OverlayUnavailable label={label} busy={busy} onRetry={onRetry} onClose={props.onClose} />
      )),
    { ssr: false, loading: () => <OverlayLoading label={label} /> },
  );
}

const DashboardArea = area("Übersicht", () => modules.dashboard().then(module => module.Dashboard));
const PageOverviewArea = area("Seiten bearbeiten", () => modules.pageOverview().then(module => module.PageOverview));

export const HelpPanel = area("Hilfe", () => modules.helpPanel().then(module => module.HelpPanel));
export const DesignStudio = area("Design", () => modules.designStudio().then(module => module.DesignStudio));
export const PageEditor = area("Seiten bearbeiten", () => modules.pageEditor().then(module => module.PageEditor));
export const RouteTemplateEditor = area("Seitenvorlagen", () =>
  modules.routeTemplateEditor().then(module => module.RouteTemplateEditor),
);
export const BlogManager = area("Beiträge", () => modules.blogManager().then(module => module.BlogManager));
export const MediaManager = area("Medien", () => modules.mediaManager().then(module => module.MediaManager));
export const InquiryInbox = area("Anfragen", () => modules.inquiryInbox().then(module => module.InquiryInbox));
export const CommerceManager = area("Shop", () => modules.commerceManager().then(module => module.CommerceManager));
export const RestaurantMenuManager = area("Speisen & Getränke", () =>
  modules.restaurantMenuManager().then(module => module.RestaurantMenuManager),
);
export const ReservationsManager = area("Reservierungen", () =>
  modules.reservationsManager().then(module => module.ReservationsManager),
);
export const AppointmentsManager = area("Termine", () =>
  modules.appointmentsManager().then(module => module.AppointmentsManager),
);
export const BusinessStudio = area("Vorlagen", () => modules.businessStudio().then(module => module.BusinessStudio));
export const SiteSettingsPanel = area("Einstellungen", () =>
  modules.siteSettings().then(module => module.SiteSettingsPanel),
);
export const SecurityCenter = area("Sicherheit", () => modules.securityCenter().then(module => module.SecurityCenter));
export const TeamPanel = area("Team & Zugänge", () => modules.teamPanel().then(module => module.TeamPanel));
export const PersonalAccount = area("Mein Zugang", () => modules.teamPanel().then(module => module.PersonalAccount));
export const WorkspaceAppSettings = area("App & Benachrichtigungen", () =>
  modules.workspaceAppSettings().then(module => module.WorkspaceAppSettings),
);
export const PublicationReview = overlay("Veröffentlichung prüfen", () =>
  modules.publicationReview().then(module => module.PublicationReview),
);
export const GuidedTour = overlay("Geführte Tour", () => modules.guidedTour().then(module => module.GuidedTour));

/** What opening an area of the navigation fetches. Areas without an entry load nothing ahead of time. */
const byView: Partial<Record<string, readonly (keyof typeof modules)[]>> = {
  dashboard: ["dashboard"],
  help: ["helpPanel"],
  design: ["designStudio"],
  pages: ["pageOverview"],
  editor: ["pageEditor"],
  templates: ["routeTemplateEditor"],
  blog: ["blogManager"],
  media: ["mediaManager"],
  inquiries: ["inquiryInbox"],
  commerce: ["commerceManager"],
  "restaurant-menu": ["restaurantMenuManager"],
  reservations: ["reservationsManager"],
  appointments: ["appointmentsManager"],
  documents: ["businessStudio"],
  settings: ["siteSettings"],
  security: ["securityCenter"],
  team: ["teamPanel"],
  account: ["teamPanel", "workspaceAppSettings"],
};

/**
 * Fetches an area's code before it is opened: the navigation calls this when the pointer or the keyboard focus
 * reaches an entry. Only areas the navigation shows can be reached this way.
 */
export function preloadWorkspaceArea(view: string) {
  for (const name of byView[view] ?? []) preloadQuietly(modules[name]);
}

/** Areas every workspace has. The areas of optional modules are fetched only once the workspace shows them. */
const coreViews = new Set([
  "dashboard",
  "help",
  "design",
  "pages",
  "editor",
  "templates",
  "blog",
  "media",
  "inquiries",
  "documents",
  "settings",
  "security",
  "team",
  "account",
]);

/**
 * Rendered by the page next to the workspace: the area the address opens is fetched while the workspace still loads
 * its data, not after it.
 */
export function WorkspaceAreaPreload({ view }: { view: string }) {
  useEffect(() => {
    if (coreViews.has(view)) for (const name of byView[view] ?? []) void modules[name]().catch(() => {});
  }, [view]);
  return null;
}

// The usual way through the CMS is overview → page list → page editor → publish. Each step fetches the next one
// once the browser is idle, so the click finds the code already there.
const nextSteps = (publishing: boolean) => () => {
  preloadQuietly(modules.pageOverview);
  preloadQuietly(modules.pageEditor);
  if (publishing) preloadQuietly(modules.publicationReview);
};

export function Dashboard(props: ComponentProps<typeof DashboardArea>) {
  useIdlePreload(nextSteps(Boolean(props.onPublish)));
  return <DashboardArea {...props} />;
}

export function PageOverview(props: ComponentProps<typeof PageOverviewArea>) {
  useIdlePreload(nextSteps(Boolean(props.onPublish)));
  return <PageOverviewArea {...props} />;
}
