import { AdminLanguageProvider } from "@/components/admin/admin-language-provider";
import { cmsMetadata, readAdminLanguagePreferences } from "@/lib/admin-i18n/server";
import { WorkspaceWorkerRegistration } from "@/components/workspace-app/worker-registration";
// Panels of statistics, newsletter and agents (.cm-*): CMS only, before admin.css so the CMS styles keep the last word.
import "@/lib/workspace/modules.css";
import "../../styles/admin.css";
import "../../styles/security-center.css";
import "../../styles/blog-admin.css";
import "../../styles/canvas-editor.css";
import "../../styles/admin-refinements.css";
import "../../styles/cms-collections.css";
import "../../styles/guided-tour.css";
import "../../styles/planner-board.css";
import "../../styles/social-workflow.css";
import "../../styles/cms-saas.css";
import "../../styles/team.css";
import "../../styles/hospitality-admin.css";
import "../../styles/cms-glass.css";
import { preloadWorkspaceFont } from "@/lib/font-preload";
export function generateMetadata() {
  return cmsMetadata("/admin");
}
export const dynamic = "force-dynamic";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  preloadWorkspaceFont();
  const { workspaceLanguage, preferredLanguage } = await readAdminLanguagePreferences();
  return (
    <AdminLanguageProvider initialWorkspaceLanguage={workspaceLanguage} initialPreferredLanguage={preferredLanguage}>
      <WorkspaceWorkerRegistration scope="cms" />
      {children}
    </AdminLanguageProvider>
  );
}
