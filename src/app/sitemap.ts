import type { MetadataRoute } from "next";
import { canonicalUrl, publishedContent, pageUrl } from "@/lib/content";
import { hasBilingualHomepage, languageUrls } from "@/lib/site-languages";
import { publicPages } from "@/lib/blog";
// Prerendered like robots.txt and llms.txt; publishing and canonical URL changes revalidate /sitemap.xml
// (revalidatePublishedSite in src/lib/publishing-cache.ts).
export const revalidate = false;
/**
 * Only indexable addresses: published public pages without noindex, with their language versions; blog posts carry
 * their last change as lastmod. Pages without a reliable date get none (a wrong lastmod is worse than none). During
 * the design review every page is noindex and robots.txt closes the site, so the sitemap stays empty (since 1.53).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (process.env.NEXT_PUBLIC_DESIGN_REVIEW !== "false") return [];
  const [content, base] = await Promise.all([publishedContent(), canonicalUrl()]);
  const bilingual = hasBilingualHomepage(content.pages);
  const posts = new Map((content.posts ?? []).map(post => ["post-" + post.id, post]));
  return publicPages(content)
    .filter(page => !page.seo.noindex)
    .map(page => ({
      url: pageUrl(base, page.slug, bilingual),
      alternates: { languages: languageUrls(page, content.pages, base, content.config.defaultWebsiteLanguage) },
      ...(posts.get(page.id)?.updatedAt ? { lastModified: posts.get(page.id)!.updatedAt } : {}),
      changeFrequency: "monthly",
      priority: page.slug && page.slug !== "en" ? 0.7 : 1,
    }));
}
