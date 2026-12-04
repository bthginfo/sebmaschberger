/**
 * Public pages are prerendered once for every visitor, so the server no longer sees who is signed in to the CMS.
 * The session cookie stays HttpOnly; login sets this readable companion with the same lifetime and logout removes
 * it. It carries no credential: the consent runtime only reads it to keep page-context scripts out of signed-in
 * CMS sessions (src/lib/consent/runtime.ts), as published-page.tsx did on the server before.
 */
export const CMS_SESSION_HINT_COOKIE = "ws_admin_signed_in";

export function hasCmsSessionHint(cookie: string): boolean {
  return cookie.split(";").some(part => part.trim().startsWith(CMS_SESSION_HINT_COOKIE + "="));
}
