import type { Metadata } from "next";
import type { PageContent, WebsiteContent } from "./types";
import { hasBilingualHomepage, languageForSlug, languageUrls } from "./site-languages";
import { pageUrl } from "./content";
import { projectAuthor } from "./project-brand";
import { shareImage, shareText } from "./share";
import { searchTitle } from "./search-readiness.mjs";

export function pageMetadata(
  page: PageContent,
  content: WebsiteContent,
  base: string,
  pages: readonly PageContent[] = content.pages,
): Metadata {
  const url = pageUrl(base, page.slug, hasBilingualHomepage(pages));
  const post = page.id.startsWith("post-") ? content.posts?.find(post => page.id === `post-${post.id}`) : undefined;
  const guide = projectAuthor.guideKeys.has(page.translationKey ?? "");
  // The own SEO title as written; otherwise the page name, with the website's name while the result still appears in
  // full in search results (about 580 px, src/lib/search-readiness.mjs), else without it (since 1.53).
  const title = searchTitle(page.seo.title, page.title, content.config.name);
  const description = page.seo.description;
  // Open Graph and Twitter use the search texts unless the page has its own share texts (1.52); <title>, the meta
  // description, structured data and the sitemap always use the search texts. The picture has no width or height:
  // a freely chosen file has its own size, and wrong dimensions are worse than none.
  const share = shareText(page, title, description);
  const image = shareImage(page, content);
  const locale = languageForSlug(page.slug) === "en" ? "en_GB" : "de_DE";
  const languages = languageUrls(page, pages, base, content.config.defaultWebsiteLanguage);
  const review = process.env.NEXT_PUBLIC_DESIGN_REVIEW !== "false";
  return {
    title,
    description,
    metadataBase: new URL(base),
    alternates: { canonical: url, languages },
    openGraph: {
      title: share.title,
      description: share.description,
      url,
      siteName: content.config.name,
      locale,
      alternateLocale: languages ? [locale === "en_GB" ? "de_DE" : "en_GB"] : undefined,
      images: [{ url: image, alt: page.title }],
      ...(post
        ? { type: "article" as const, publishedTime: post.date, modifiedTime: post.updatedAt, authors: [post.author] }
        : guide
          ? { type: "article" as const, authors: [projectAuthor.name] }
          : { type: "website" as const }),
    },
    twitter: { card: "summary_large_image", title: share.title, description: share.description, images: [image] },
    robots: page.seo.noindex || review ? { index: false, follow: !review } : undefined,
  };
}
