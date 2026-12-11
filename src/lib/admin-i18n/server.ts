import "server-only";

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { databaseCacheNamespace, getDraftConfig } from "@/lib/db";
import { ADMIN_LANGUAGE_COOKIE, DEFAULT_ADMIN_LANGUAGE, adminPageTitle, parseAdminLanguage } from "./locale";

// Bots probe /admin and /members all day. Without a session the workspace language comes from the shared Data Cache
// (refreshed at most hourly), so those requests never wake the database; signed-in people read the current draft.
const cachedWorkspaceLanguage = unstable_cache(
  async () => (await getDraftConfig().catch(() => undefined))?.defaultAdminLanguage ?? null,
  ["ws-admin-language-v1", databaseCacheNamespace],
  { revalidate: 3600 },
);
const sessionCookies = ["ws_admin_session", "ws_club_session"];

export const readAdminLanguagePreferences = cache(async () => {
  const cookieStore = await cookies();
  const signedIn = sessionCookies.some(name => cookieStore.has(name));
  const configured = signedIn
    ? (await getDraftConfig().catch(() => undefined))?.defaultAdminLanguage
    : await cachedWorkspaceLanguage().catch(() => null);
  const workspaceLanguage = parseAdminLanguage(configured) ?? DEFAULT_ADMIN_LANGUAGE;
  const preferredLanguage = parseAdminLanguage(cookieStore.get(ADMIN_LANGUAGE_COOKIE)?.value);
  return { workspaceLanguage, preferredLanguage, language: preferredLanguage ?? workspaceLanguage };
});

export async function readAdminLanguage() {
  return (await readAdminLanguagePreferences()).language;
}

export async function adminMetadata(pathname: string): Promise<Metadata> {
  return { title: adminPageTitle(pathname, await readAdminLanguage()), robots: { index: false, follow: false } };
}

/** Metadata of the CMS layouts (src/app/admin and the sign-in page): the title and the installable CMS app. */
export async function cmsMetadata(pathname: string): Promise<Metadata> {
  return {
    ...(await adminMetadata(pathname)),
    manifest: "/admin/manifest.webmanifest",
    appleWebApp: { capable: true, title: "CMS", statusBarStyle: "default" },
    icons: { icon: "/workspace-branding/favicon-32.png", apple: "/workspace-branding/cms-180.png" },
  };
}
