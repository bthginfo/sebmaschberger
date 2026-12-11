import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminApp, type AdminView } from "@/components/admin/admin-app";
import { WorkspaceAreaPreload } from "@/components/admin/workspace-areas";
import { canOpenWorkspace, workspaceHome } from "@/lib/team/permissions";

const views = new Set<AdminView>([
  "pages",
  "editor",
  "design",
  "help",
  "restaurant-menu",
  "reservations",
  "templates",
  "blog",
  "media",
  "inquiries",
  "settings",
  "documents",
  "commerce",
  "team",
  "account",
]);

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; page?: string | string[] }>;
}) {
  const session = await getSession();
  if (!session?.role) redirect("/admin/login");
  const role = session.role;
  const { view, page } = await searchParams;
  const requested =
    typeof view === "string" && views.has(view as AdminView) && canOpenWorkspace(role, view)
      ? (view as AdminView)
      : workspaceHome(role);
  // /admin?view=editor&page=<id> opens that page directly; the workspace checks that it exists in the draft.
  const initialPageId =
    requested === "editor" && typeof page === "string" && page.length > 0 && page.length <= 500 ? page : undefined;
  return (
    <>
      {/* The area this address opens is fetched while the workspace loads its data. */}
      <WorkspaceAreaPreload view={requested} />
      <AdminApp initialView={requested} initialPageId={initialPageId} role={role} />
    </>
  );
}
