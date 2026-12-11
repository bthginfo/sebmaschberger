/**
 * Host shown in the CMS search and share previews: the website address from Settings → Allgemein, so the preview reads
 * like the live result. Without a valid address the CMS shows the host it runs on.
 */
export function previewHost(siteUrl?: string): string {
  if (siteUrl) {
    try {
      const url = new URL(siteUrl);
      if (url.protocol === "https:" || url.protocol === "http:") return url.host;
    } catch {
      /* not an address */
    }
  }
  return typeof window === "undefined" ? "" : window.location.host;
}
