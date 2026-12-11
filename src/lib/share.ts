import type { PageContent, WebsiteContent } from "./types";

/** Placeholder picture of a shared link when a page has neither its own nor any other picture. */
export const AUTOMATIC_SHARE_PLACEHOLDER = "/media/placeholder-landscape.svg";

/**
 * Picture of a shared link (og:image, twitter:image): the page's own picture, for posts the cover, then the site's
 * default share picture (Settings → General, since 1.52), then the automatic one (first picture of the page, else the
 * placeholder). Without a default share picture the order is the one of 1.51. Used by the public metadata and the
 * share card in the CMS, so both show the same picture.
 */
export function shareImage(
  page: Pick<PageContent, "id" | "seo" | "sections">,
  content: Pick<WebsiteContent, "config" | "posts">,
): string {
  if (page.seo.image) return page.seo.image;
  const siteImage = content.config.seo?.shareImage;
  if (siteImage) {
    const post = page.id.startsWith("post-") ? content.posts?.find(entry => page.id === `post-${entry.id}`) : undefined;
    return post?.cover?.src || siteImage;
  }
  return page.sections.find(section => section.content.image)?.content.image?.src || AUTOMATIC_SHARE_PLACEHOLDER;
}

/**
 * Title and description of a shared link (og:/twitter:title and description). Without `seo.share` these are the search
 * texts; with own share texts (since 1.52) a filled field replaces its search text and an empty one keeps it.
 */
export function shareText(
  page: Pick<PageContent, "seo">,
  title: string,
  description: string,
): { title: string; description: string } {
  const share = page.seo.share;
  return { title: share?.title?.trim() || title, description: share?.description?.trim() || description };
}
