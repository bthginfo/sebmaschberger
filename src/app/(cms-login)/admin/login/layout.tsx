import { AdminLanguageProvider } from "@/components/admin/admin-language-provider";
import { cmsMetadata, readAdminLanguagePreferences } from "@/lib/admin-i18n/server";
import { WorkspaceWorkerRegistration } from "@/components/workspace-app/worker-registration";
import { preloadWorkspaceFont } from "@/lib/font-preload";
// The sign-in page stands outside src/app/admin/layout.tsx (a route group, the address stays /admin/login), so it
// loads this extract instead of the stylesheets of the whole CMS. scripts/build-login-css.mjs writes the extract;
// tests/admin-bundle-boundaries.test.ts keeps it current and keeps workspace code out of this page.
import "../../../../styles/admin-login.css";

export function generateMetadata() {
  return cmsMetadata("/admin/login");
}
export const dynamic = "force-dynamic";
export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  preloadWorkspaceFont();
  const { workspaceLanguage, preferredLanguage } = await readAdminLanguagePreferences();
  return (
    <AdminLanguageProvider initialWorkspaceLanguage={workspaceLanguage} initialPreferredLanguage={preferredLanguage}>
      <WorkspaceWorkerRegistration scope="cms" />
      {children}
    </AdminLanguageProvider>
  );
}
