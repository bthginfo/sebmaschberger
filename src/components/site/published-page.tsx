import "server-only";
import { notFound, redirect } from "next/navigation";
import { consentLegalLinks, consentScriptDefinitionKey, publicConsentScriptPage } from "@/lib/consent/model";
import { digest } from "@/lib/security";
import { analyticsPrivacy } from "@/lib/analytics/model";
import { resolvePage } from "@/lib/blog";
import { alternateShopPage } from "@/lib/commerce/route-pages";
import { hideInactiveCommerceLinks } from "@/lib/commerce/pages";
import { hasBilingualHomepage, languageForSlug, languageSwitchSlugs } from "@/lib/site-languages";
import { publishedContent, publicPageSnapshot } from "@/lib/content";
import { faceRowPeople, faceRowSources } from "@/lib/people-and-topics";
import { clubTimelineItems } from "@/lib/club/fixtures";
import { fixtureHour, publicClubFixtures } from "@/lib/club/public-fixtures";
import { pageMetadata } from "@/lib/metadata";
import { createSection } from "@/lib/section-library";
import { cachedAnalyticsConfig, cachedNewsletterDisclosure } from "@/lib/server/analytics/public";
import { StructuredData } from "@/components/structured-data";
import { PublicSiteView } from "./public-site-view";
import { withResponsiveImages } from "@/lib/responsive-image";
import { preloadSiteFonts } from "@/lib/font-preload";
import { pageIcons } from "@/lib/page-icons";
import { DocumentLanguage } from "./document-language";

async function publishedRoute(path: string, query?: string) {
  const index = await publishedContent();
  const germanHomeAlias = path === "de" && !index.pages.some(page => page.slug === "de");
  const slug = germanHomeAlias ? "" : path;
  // Unknown addresses (scanners, /wp-login.php …) are answered from the shared published index, so they never
  // query the database or add an entry to the page cache.
  if (!resolvePage(index, slug, query)) return null;
  return { ...(await publicPageSnapshot(slug)), index, slug, germanHomeAlias };
}

export async function publishedPageMetadata(path: string) {
  const route = await publishedRoute(path);
  if (!route) return {};
  const { content, siteUrl, index, slug } = route;
  const page = resolvePage(content, slug);
  if (!page) return {};
  const alternate = alternateShopPage(page, index);
  return pageMetadata(page, content, siteUrl, alternate ? [...index.pages, page, alternate] : index.pages);
}

/**
 * Browser chrome on phones (address bar, status bar) takes the colour of the page's own header instead of one fixed
 * colour for every website. Only the default design is known to open on the paper colour; the other designs keep the
 * root layout's value.
 */
export async function publishedViewport(): Promise<{ themeColor?: string }> {
  const { config } = await publishedContent();
  const paper = config.theme.background;
  const standard = (config.designVariant ?? 1) === 1 && (config.theme.aesthetic ?? "standard") === "standard";
  return standard && /^#[0-9a-f]{6}$/i.test(paper) ? { themeColor: paper } : {};
}

export async function PublishedPage({ path, query }: { path: string; query?: string }) {
  const route = await publishedRoute(path, query);
  if (!route) notFound();
  const { content, siteUrl, cartHref, index, slug, germanHomeAlias } = route;
  const bilingual = hasBilingualHomepage(index.pages);
  if (germanHomeAlias && !bilingual) redirect("/");
  const page = resolvePage(content, slug, query);
  if (!page) notFound();
  const club = content.config.modules?.clubManagement;
  const hasFixtures =
    club?.enabled &&
    page.sections.some(section => section.type === "timeline" && section.visible && section.content.clubFixtures);
  const fixtures = hasFixtures ? (await Promise.all([publicClubFixtures(), fixtureHour()]))[0] : undefined;
  const language = languageForSlug(page.slug);
  const sections = page.sections.map(section =>
    fixtures && section.type === "timeline" && section.content.clubFixtures
      ? {
          ...section,
          content: {
            ...section.content,
            items: clubTimelineItems(fixtures, section.content.clubFixtures, language, Date.now(), club?.timeZone),
          },
        }
      : section,
  );
  // Face rows show the people of the page they link to (the team page). Those pages come from the same published
  // cache (tag ws-published), so the page stays static and is renewed with every publication.
  const sources = faceRowSources(page).filter(source => index.pages.some(candidate => candidate.slug === source));
  const people = page.sections.some(section => section.type === "face-row")
    ? faceRowPeople(
        page,
        (await Promise.all(sources.map(source => publicPageSnapshot(source)))).flatMap(
          snapshot => snapshot.content.pages,
        ),
      )
    : undefined;
  const post = content.posts?.find(post => page.id === "post-" + post.id);
  const { scripts = [], ...banner } = content.config.consent;
  const tracking = publicConsentScriptPage(page);
  // This module reads no request data (cookies, headers, search params), so pages are prerendered and served from
  // the CDN; publishing, settings and statistics/newsletter changes revalidate them (src/lib/publishing-cache.ts,
  // api/admin/analytics, api/admin/newsletter). The public statistics settings are rendered with the page instead
  // of being requested on every visit; they come from the Data Cache (tag ws-public-settings), so rendering does not
  // wake the database either. Measurement itself still starts only after consent.
  // German and English privacy pages (the consent banner links /en/privacy on English pages) get the disclosures.
  const privacyPage = page.slug === "datenschutz" || page.slug === "en/privacy",
    privacyLanguage = page.slug === "en/privacy" ? "en" : "de";
  const statistics = tracking || privacyPage ? await cachedAnalyticsConfig() : undefined;
  if (privacyPage) {
    const disclosures = await Promise.all([
      analyticsPrivacy(statistics!, privacyLanguage),
      cachedNewsletterDisclosure(privacyLanguage),
    ]);
    for (const [index, anchor] of ["webstatistik", "newsletter"].entries()) {
      const disclosure = disclosures[index];
      if (disclosure)
        sections.push({
          ...createSection("richtext"),
          id: anchor + "-privacy",
          anchor,
          content: { heading: disclosure.title, text: disclosure.paragraphs.join("\n\n") },
        });
    }
  }
  // Page-context scripts are rendered for everyone; the consent runtime keeps them out of signed-in CMS sessions in
  // the browser (pageContextScripts in src/lib/consent/runtime.ts), so the page needs no session cookie.
  const items = tracking && banner.enabled ? scripts.filter(script => script.enabled) : [];
  const consent = {
    tracking,
    analytics: tracking ? statistics : undefined,
    legalLinks: consentLegalLinks(content.config, language, index.pages),
    scripts: items.length ? { items, generation: digest(consentScriptDefinitionKey(items)) } : undefined,
  };
  const site = { ...hideInactiveCommerceLinks(content.config, index.pages), consent: banner };
  preloadSiteFonts(content.config);
  const alternate = alternateShopPage(page, index);
  const switchPages = alternate ? [...index.pages, page, alternate] : index.pages;
  const about = index.pages.find(entry => entry.translationKey === "about" && languageForSlug(entry.slug) === language);
  return (
    <>
      {language !== "de" && <DocumentLanguage lang={language} />}
      <StructuredData
        page={page}
        site={content.config}
        base={siteUrl}
        post={post}
        bilingual={bilingual}
        pages={index.pages}
        about={about}
      />
      {/* Pictures get widths for phones here, in the public rendering only (src/lib/responsive-image.ts). */}
      <PublicSiteView
        cartHref={cartHref}
        page={{ ...page, sections: withResponsiveImages(sections) }}
        site={site}
        consent={consent}
        translations={languageSwitchSlugs(page, switchPages)}
        people={people}
        icons={pageIcons(sections)}
      />
    </>
  );
}
