import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/content";
export const revalidate = false;
/**
 * Search engines and AI crawlers (search, answers and training) may read the public pages; the CMS and the API stay
 * closed. The explicit group names the AI crawlers so the decision is visible. A project that wants to keep its texts
 * out of model training removes the training crawlers (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot …)
 * from this list and adds a group with `disallow:'/'` for them; search and answer crawlers (OAI-SearchBot, ChatGPT-User,
 * Claude-SearchBot, Claude-User, PerplexityBot) keep the site visible in AI search. During the design review
 * (NEXT_PUBLIC_DESIGN_REVIEW not "false") nothing is crawled.
 */
export const aiCrawlers = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Amazonbot",
  "meta-externalagent",
  "MistralAI-User",
  "DuckAssistBot",
];
const closed = ["/admin", "/api/"];
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await canonicalUrl();
  if (process.env.NEXT_PUBLIC_DESIGN_REVIEW !== "false")
    return { rules: [{ userAgent: "*", disallow: "/" }], sitemap: base + "/sitemap.xml", host: base };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: closed },
      { userAgent: aiCrawlers, allow: "/", disallow: closed },
    ],
    sitemap: base + "/sitemap.xml",
    host: base,
  };
}
