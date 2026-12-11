"use client";

// The link targets of the draft (pages, sections, posts, contact details) for every link field of the CMS. The
// workspace frame provides them; the picker dialogs (link-picker.tsx) load with the editors that use them.
import { createContext, useMemo, type ReactNode } from "react";
import { useAdminLanguage } from "./admin-language";
import type { ImageValue, Section, WebsiteContent } from "@/lib/types";
import { defaultBlog } from "@/lib/site-config";

export type LinkPage = {
  id: string;
  title: string;
  href: string;
  sections: Section[];
  image?: ImageValue;
  warning?: string;
  blog?: boolean;
};
export type LinkSources = { pages: LinkPage[]; email: string; phone: string };
export const SourcesContext = createContext<LinkSources>({ pages: [], email: "", phone: "" });
export const CurrentPageContext = createContext<string | undefined>(undefined);
export const pageHref = (slug: string) => `/${slug.replace(/^\/+|\/+$/g, "")}`;

/** Every editor uses the same already-loaded draft; choosing a link never fetches. */
export function AdminLinkProvider({ content, children }: { content: WebsiteContent; children: ReactNode }) {
  const { t: adminText } = useAdminLanguage();
  const sources = useMemo<LinkSources>(() => {
    const pages: LinkPage[] = content.pages.map(page => ({
      id: page.id,
      title: page.title,
      href: pageHref(page.slug),
      sections: page.sections,
      image: page.sections.find(section => section.content.image)?.content.image,
    }));
    const blog = content.config.blog || defaultBlog;
    const blogWarning = blog.enabled
      ? undefined
      : adminText("Der Blog ist zurzeit ausgeblendet. Dieser Link wird erreichbar, sobald Sie den Blog freigeben.");
    if (blog.slug)
      pages.push({
        id: "blog-index",
        title: blog.title || adminText("Beitragsübersicht"),
        href: pageHref(blog.slug),
        sections: [],
        blog: true,
        warning: blogWarning,
      });
    for (const post of content.posts || []) {
      if (!post.slug.trim()) continue;
      pages.push({
        id: `post-${post.id}`,
        title: post.title || adminText("Beitrag ohne Titel"),
        href: pageHref(`${blog.slug}/${post.slug}`),
        sections: post.sections,
        image: post.cover,
        blog: true,
        warning:
          post.status !== "published"
            ? adminText(
                "Dieser Beitrag ist ein Entwurf. Veröffentlichen Sie ihn, bevor Sie den Link auf der Website verwenden.",
              )
            : blogWarning,
      });
    }
    return { pages, email: content.config.email, phone: content.config.phone };
  }, [content, adminText]);
  return <SourcesContext.Provider value={sources}>{children}</SourcesContext.Provider>;
}

export function CurrentLinkPageProvider({ pageId, children }: { pageId?: string; children: ReactNode }) {
  return <CurrentPageContext.Provider value={pageId}>{children}</CurrentPageContext.Provider>;
}
