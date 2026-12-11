import type { AdminRole } from "../auth-session";
import type { SiteModules } from "../types";

export const workspaceRoles = ["owner", "editor", "shop"] as const;
const editorViews = new Set([
  "pages",
  "editor",
  "design",
  "blog",
  "templates",
  "media",
  "restaurant-menu",
  "flyers",
  "presentations",
]);

export function workspaceHome(role: AdminRole) {
  // Editors start with the page overview, the entry to "Seiten bearbeiten".
  return role === "editor" ? "pages" : role === "shop" ? "commerce" : "dashboard";
}

export function canOpenWorkspace(role: AdminRole, view: string) {
  // Every account has its own access settings and the Help page (with the guides its role may use).
  return (
    role === "owner" ||
    view === "account" ||
    view === "help" ||
    (role === "editor" ? editorViews.has(view) : view === "commerce")
  );
}

/**
 * Whether an area belongs in the navigation of this role with the website's modules. `modules` is the configuration
 * being edited, `saved` the saved draft (the large separate tools only appear once their module is saved). The CMS
 * navigation, the tour and the Help guides (src/lib/help-guides.ts) all follow it.
 */
export function workspaceViewVisible(
  role: AdminRole,
  view: string,
  modules: SiteModules = {},
  saved: SiteModules = modules,
) {
  if (!canOpenWorkspace(role, view)) return false;
  const owner = role === "owner";
  switch (view) {
    case "account":
      return !owner;
    case "appointments":
      return modules.consultations?.enabled === true;
    case "restaurant-menu":
      return modules.restaurantMenu?.enabled === true;
    case "reservations":
      return Boolean(modules.reservations);
    case "commerce":
      return role === "shop" || Boolean(modules.commerce || modules.creator?.enabled);
    case "coach":
      return owner && saved.coachStudio?.enabled === true;
    case "club":
      return owner && saved.clubManagement?.enabled === true;
    case "social":
      return owner && saved.socialStudio?.enabled === true;
    case "planner":
      return owner && saved.socialStudio?.enabled === true && saved.socialPublishing?.enabled === true;
    // The Flyer Studio: owners and the editorial team, once the saved draft switches the module on (the API checks the same).
    case "flyers":
      return saved.flyerStudio?.enabled === true;
    // The Presentation Studio: the same rule; each presentation can narrow it further (its API checks both).
    case "presentations":
      return saved.presentationStudio?.enabled === true;
    default:
      return true;
  }
}

export function canUseAdminAction(role: AdminRole, action: string, method: string) {
  if (role === "owner") return true;
  if ((action === "second-factor" && method === "GET") || (action.startsWith("second-factor/") && method === "POST"))
    return true;
  if (
    (["bootstrap", "revision"].includes(action) && method === "GET") ||
    (["logout", "password"].includes(action) && method === "POST")
  )
    return true;
  return (
    role === "editor" &&
    ((action === "content" && method === "PUT") || (action === "media" && ["GET", "POST", "PATCH"].includes(method)))
  );
}
