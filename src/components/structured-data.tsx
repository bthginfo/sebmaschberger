import { languageForSlug, localizedSite, publishedPagePath } from "@/lib/site-languages";
import { projectAuthor } from "@/lib/project-brand";
import type { BlogPost, PageContent, SiteConfig } from "@/lib/types";

const days: Record<string, string> = {
  montag: "Monday",
  dienstag: "Tuesday",
  mittwoch: "Wednesday",
  donnerstag: "Thursday",
  freitag: "Friday",
  samstag: "Saturday",
  sonntag: "Sunday",
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const time = (value: string) => value.replace(".", ":").padStart(5, "0");

/**
 * Opening hours as edited in the CMS ("Montag", "Mo – Fr" is not read; "Montag – Freitag", "09:00–12:00 und 14:00–18:00
 * Uhr", also English day names) as schema.org specifications. Rows without a readable day or time are left out.
 */
export function openingHoursSpecification(rows: readonly { day: string; hours: string }[] = []) {
  return rows.flatMap(row => {
    const names = (
      row.day
        .toLocaleLowerCase("de")
        .match(
          /montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday/g,
        ) ?? []
    ).map(name => days[name]);
    if (!names.length) return [];
    const range =
      names.length === 2 && /[–-]|bis|to/.test(row.day)
        ? week.slice(week.indexOf(names[0]), week.indexOf(names[1]) + 1)
        : names;
    const dayOfWeek = range.map(name => `https://schema.org/${name}`);
    return [...row.hours.matchAll(/(\d{1,2}[:.]\d{2})\s*(?:–|-|bis|to)\s*(\d{1,2}[:.]\d{2})/g)].map(
      ([, opens, closes]) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: dayOfWeek.length === 1 ? dayOfWeek[0] : dayOfWeek,
        opens: time(opens),
        closes: time(closes),
      }),
    );
  });
}

const contactSections = new Set(["contact", "contact-dock", "contact-poster", "noir-contact", "navy-contact"]);
/**
 * The kind of web page (schema.org subtypes of WebPage): the blog overview as CollectionPage, a page whose content is a
 * contact section or whose address is /kontakt or /contact as ContactPage, /ueber-uns and /about as AboutPage.
 */
export function webPageType(page: Pick<PageContent, "id" | "slug" | "sections">): string {
  const last = page.slug.split("/").pop() ?? "";
  if (page.id === "blog-index") return "CollectionPage";
  if (
    ["kontakt", "contact"].includes(last) ||
    page.sections.some(
      section =>
        section.visible &&
        contactSections.has(section.type) &&
        page.sections.filter(entry => entry.visible).length <= 3,
    )
  )
    return "ContactPage";
  if (["ueber-uns", "about", "about-us"].includes(last)) return "AboutPage";
  return "WebPage";
}

/** Visible questions: FAQ sections and accordion entries phrased as questions. */
function questions(page: PageContent) {
  return page.sections
    .filter(section => section.visible && (section.type === "faq" || section.type === "accordion"))
    .flatMap(section =>
      (section.content.items ?? []).filter(item => section.type === "faq" || item.title.trim().endsWith("?")),
    )
    .filter(item => item.title.trim() && item.text?.trim());
}

/**
 * Structured data of a page (schema.org JSON-LD) from its published, visible content: the organisation (LocalBusiness
 * with address and opening hours when both are known, otherwise Organization), the website, the page as WebPage or a
 * fitting subtype, breadcrumbs along the page's address, FAQ from visible questions and blog posts. Extend the
 * organisation type per project (Restaurant, LegalService, …) only where it is true; see
 * skills/website-starter/references/search-and-copy.md.
 * Project: pages with a translation key are authored by Sebastian Maschberger (Person, linked to the about page `about`);
 * the guide pages additionally become an Article.
 */
export function StructuredData({
  page,
  site: stored,
  base,
  post,
  bilingual = false,
  pages = [],
  about,
}: {
  page: PageContent;
  site: SiteConfig;
  base: string;
  post?: BlogPost;
  bilingual?: boolean;
  pages?: readonly Pick<PageContent, "slug" | "title">[];
  about?: PageContent;
}) {
  const english = languageForSlug(page.slug) === "en";
  const site = localizedSite(stored, english ? "en" : "de");
  const url = base + publishedPagePath(page.slug, bilingual);
  const home = base + publishedPagePath(english ? "en" : "", bilingual);
  const organization = base + "/#organization";
  const author = base + "/#sebastian-maschberger";
  const authoredPage = Boolean(page.translationKey);
  const guide = projectAuthor.guideKeys.has(page.translationKey ?? "");
  const authorUrl = about ? base + publishedPagePath(about.slug, bilingual) : base;
  const address = site.address
    ? { "@type": "PostalAddress", streetAddress: site.address, postalCode: site.postalCode, addressLocality: site.city }
    : undefined;
  const hours = address ? openingHoursSpecification(site.openingHours) : [];
  const logo = site.theme.logo?.url ? new URL(site.theme.logo.url, base).href : undefined;
  const graph: unknown[] = [
    {
      "@type": hours.length ? "LocalBusiness" : "Organization",
      "@id": organization,
      name: site.legalName || site.name,
      ...(site.legalName && site.legalName !== site.name ? { alternateName: site.name } : {}),
      url: base,
      logo,
      image: logo,
      description: site.tagline || undefined,
      telephone: site.phone?.trim() || undefined,
      faxNumber: site.fax?.trim() || undefined,
      email: site.email || undefined,
      address,
      ...(hours.length ? { openingHoursSpecification: hours } : {}),
      ...(site.phone?.trim() || site.email
        ? {
            contactPoint: {
              "@type": "ContactPoint",
              contactType: english ? "customer service" : "Kundenservice",
              telephone: site.phone?.trim() || undefined,
              email: site.email || undefined,
            },
          }
        : {}),
    },
    {
      "@type": "WebSite",
      "@id": base + "/#website",
      url: base,
      name: site.name,
      inLanguage: page.locale,
      publisher: { "@id": organization },
    },
    {
      "@type": webPageType(page),
      "@id": url + "#webpage",
      url,
      name: page.seo.title || page.title,
      description: page.seo.description || undefined,
      inLanguage: page.locale,
      isPartOf: { "@id": base + "/#website" },
      about: { "@id": authoredPage ? author : organization },
      ...(authoredPage ? { author: { "@id": author } } : {}),
      ...(page.translationKey === "about" ? { mainEntity: { "@id": author } } : {}),
      ...(page.slug && page.slug !== "en" ? { breadcrumb: { "@id": url + "#breadcrumb" } } : {}),
      ...(post ? { datePublished: post.date, dateModified: post.updatedAt } : {}),
    },
  ];
  if (authoredPage)
    graph.push({
      "@type": "Person",
      "@id": author,
      name: projectAuthor.name,
      url: authorUrl,
      jobTitle: projectAuthor.jobTitle[english ? "en" : "de"],
      sameAs: [projectAuthor.profile],
    });
  if (guide && !post)
    graph.push({
      "@type": "Article",
      "@id": url + "#article",
      mainEntityOfPage: { "@id": url + "#webpage" },
      headline: page.title,
      description: page.seo.description,
      author: { "@id": author },
      publisher: { "@id": organization },
      image: page.seo.image ? new URL(page.seo.image, base).href : undefined,
      inLanguage: page.locale,
    });
  if (page.slug && page.slug !== "en") {
    // Every existing page along the address ("leistungen" for "leistungen/beratung"), then the page itself.
    const parts = page.slug.split("/");
    const ancestors = parts
      .slice(0, -1)
      .map((_, index) => parts.slice(0, index + 1).join("/"))
      .filter(slug => slug !== "en")
      .map(slug => pages.find(entry => entry.slug === slug))
      .filter((entry): entry is Pick<PageContent, "slug" | "title"> => Boolean(entry));
    const items = [
      { name: english ? "Home" : "Startseite", item: home },
      ...ancestors.map(entry => ({ name: entry.title, item: base + publishedPagePath(entry.slug, bilingual) })),
      { name: page.title, item: url },
    ];
    graph.push({
      "@type": "BreadcrumbList",
      "@id": url + "#breadcrumb",
      itemListElement: items.map((entry, index) => ({ "@type": "ListItem", position: index + 1, ...entry })),
    });
  }
  const faq = questions(page);
  if (faq.length)
    graph.push({
      "@type": "FAQPage",
      "@id": url + "#faq",
      isPartOf: { "@id": url + "#webpage" },
      mainEntity: faq.map(item => ({
        "@type": "Question",
        name: item.title,
        acceptedAnswer: { "@type": "Answer", text: item.text },
      })),
    });
  if (post)
    graph.push({
      "@type": "BlogPosting",
      "@id": url + "#article",
      mainEntityOfPage: { "@id": url + "#webpage" },
      headline: post.title.slice(0, 110),
      description: post.excerpt,
      datePublished: post.date,
      dateModified: post.updatedAt,
      author:
        post.author === site.name || post.author === site.legalName || !post.author
          ? {
              "@id": organization,
              "@type": hours.length ? "LocalBusiness" : "Organization",
              name: site.legalName || site.name,
            }
          : { "@type": "Person", name: post.author },
      publisher: { "@id": organization },
      image: post.cover ? new URL(post.cover.src, base).href : undefined,
      inLanguage: page.locale,
    });
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c"),
      }}
    />
  );
}
