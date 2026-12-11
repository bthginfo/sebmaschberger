import { cmsAppearanceSchema } from "./cms-appearance-schema";
import { siteStyleSchema } from "./site-style-schema";
import { CLUB_FIXTURE_MODES, isClubTimeZone } from "./club/fixtures";
import { catalogRuleIssues, DELIVERY_COUNTRIES } from "./commerce/pricing";
import { z } from "zod";
import "./zod-config";
import { restaurantMenuPlacementSchema, restaurantMenuSchema } from "./restaurant-menu/schema";
import { reservationPlacementSchema, reservationsSchema } from "./reservations/schema";
import { consentConfigSchema } from "./consent/validation";
import { CREATOR_HERO_PRESETS, CREATOR_PLATFORMS } from "./creator/types";
import { CREATOR_REMIX_MODULES, CREATOR_TOOLS, SECTION_TYPES } from "./types";
import { languageForSlug } from "./site-languages";
import { isReservedPageSlug } from "./slug";
import { safeLink } from "./safe-links";
import { motionStoryModelUrl, motionStoryVideoUrl } from "./motion-story";
import { ROUTE_TEMPLATE_KEYS, TEMPLATE_CONTENT_ID, TEMPLATE_INTRO_ID } from "./route-template-keys";

const short = z.string().max(500);
const text = z.string().max(30000);
const link = z.string().max(2000).refine(safeLink, "Bitte einen sicheren Link angeben.");
const color = z.string().regex(/^#(?:[\da-fA-F]{3}|[\da-fA-F]{6}|[\da-fA-F]{8})$/, "Bitte eine Hex-Farbe angeben.");
const image = z.object({
  srcSet: z
    .string()
    .max(8000)
    .refine(
      value =>
        value.split(",").length <= 8 &&
        value.split(",").every(entry => {
          const parts = entry.trim().split(/\s+/);
          return parts.length === 2 && safeLink(parts[0]) && /^\d{2,5}w$/.test(parts[1]);
        }),
      "Bitte sichere Bildvarianten mit Breitenangaben verwenden.",
    )
    .optional(),
  sizes: z.string().max(1000).optional(),
  width: z.number().int().min(1).max(20000).optional(),
  height: z.number().int().min(1).max(20000).optional(),
  original: z.boolean().optional(),
  src: link,
  alt: short,
  position: z.enum(["0% 0%", "50% 0%", "100% 0%", "0% 50%", "50% 50%", "100% 50%", "0% 100%", "50% 100%", "100% 100%"]),
  caption: short.optional(),
});
const item = z.object({
  appearance: cmsAppearanceSchema.optional(),
  scroll3d: z
    .object({
      start: z.number().int().min(1).max(99).optional(),
      layout: z.enum(["art-left", "art-right", "focus"]).optional(),
      background: color.optional(),
      textColor: color.optional(),
    })
    .strict()
    .optional(),
  creatorTool: z.enum(CREATOR_TOOLS).optional(),
  lens: z
    .object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), radius: z.number().min(8).max(100) })
    .optional(),
  remixModule: z.enum(CREATOR_REMIX_MODULES).optional(),
  remixSelection: z
    .array(z.enum(CREATOR_REMIX_MODULES))
    .max(4)
    .refine(values => new Set(values).size === values.length, "Jedes Modul nur einmal auswählen.")
    .optional(),
  platform: z.enum(CREATOR_PLATFORMS).optional(),
  mediaUrl: link.optional(),
  poster: image.optional(),
  format: z.enum(["photo", "carousel", "reel", "video", "live", "audio", "community"]).optional(),
  placeholder: z.boolean().optional(),
  productId: short.optional(),
  id: short,
  title: short,
  text,
  image: image.optional(),
  icon: short.optional(),
  href: link.optional(),
  label: short.optional(),
  meta: short.optional(),
  email: short.optional(),
  phone: short.optional(),
  tags: z.array(short).max(30).optional(),
  details: z.array(text).max(60).optional(),
});
const navItem = z.object({ label: short, href: link });
const footer = z.object({
  brandText: short,
  ctaLabel: short,
  ctaHref: link,
  addressHeading: short,
  contactHeading: short,
  navigationHeading: short,
  copyright: short,
  showAddress: z.boolean(),
  showContact: z.boolean(),
  showHours: z.boolean(),
  showCookieSettings: z.boolean(),
  showBackToTop: z.boolean(),
  columns: z.array(z.object({ id: short, title: short, links: z.array(navItem).max(30) })).max(8),
  legalLinks: z.array(navItem).max(20),
});
const localizedSiteCopy = z.object({
  tagline: short,
  navigation: z.array(navItem).max(20),
  footerText: text,
  openingHours: z.array(z.object({ day: short, hours: short })).max(14),
  footer: footer.optional(),
  consent: z.object({ title: short, text }).optional(),
});
const blog = z.object({
  enabled: z.boolean(),
  title: short,
  description: z.string().max(2000),
  slug: z.string().regex(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/),
  layout: z.enum(["cards", "editorial", "list"]),
  showInNavigation: z.boolean(),
  navLabel: short,
});
const palette = z.object({
  primary: color,
  accent: color,
  background: color,
  text: color,
  surface: color,
  border: color,
});
/** Own texts for shared links (1.52). Present = own texts; an empty field falls back to the search text. */
export const shareTextSchema = z
  .object({
    title: z.string().trim().max(140, "Der Titel beim Teilen darf höchstens 140 Zeichen enthalten.").optional(),
    description: z
      .string()
      .trim()
      .max(400, "Die Beschreibung beim Teilen darf höchstens 400 Zeichen enthalten.")
      .optional(),
  })
  .strict();
const pageSeo = z.object({
  title: short,
  description: z.string().max(2000),
  image: link.optional(),
  noindex: z.boolean().optional(),
  share: shareTextSchema.optional(),
});
/** Site-wide search and sharing defaults (1.52): the default picture of shared links. */
export const siteSeoSchema = z.object({ shareImage: link.optional() }).strict();
export const commerceProductSchema = z.object({
  id: z.string().min(1).max(150),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/),
  title: short.min(1),
  description: text,
  titleEn: short.optional(),
  descriptionEn: text.optional(),
  sample: z.boolean().optional(),
  kind: z.enum(["physical", "digital", "service"]),
  groupId: z.string().min(1).max(100).optional(),
  taxRuleId: z.string().min(1).max(100).optional(),
  priceCents: z
    .number()
    .int()
    .min(50, "Der Produktpreis muss mindestens 0,50 € betragen.")
    .max(99999999, "Der Produktpreis darf höchstens 999.999,99 € betragen."),
  image: image.optional(),
  variants: z
    .array(z.string().min(1).max(100, "Eine Variante darf höchstens 100 Zeichen enthalten."))
    .max(50)
    .optional(),
  stock: z.number().int().min(0).max(1000000).optional(),
  active: z.boolean(),
});
export const modulesSchema = z.object({
  consultations: z.object({ enabled: z.boolean() }).strict().optional(),
  restaurantMenu: restaurantMenuSchema.optional(),
  reservations: reservationsSchema.optional(),
  creator: z
    .object({
      enabled: z.boolean(),
      surface: z.enum(["marketing", "profile"]),
      demoBasePath: z
        .string()
        .max(200)
        .regex(/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/),
    })
    .optional(),
  commerce: z
    .object({
      enabled: z.boolean(),
      consumerSales: z.boolean().optional(),
      currency: z.literal("EUR"),
      shippingCents: z.number().int().min(0).max(100000),
      freeShippingAboveCents: z.number().int().min(0).max(10000000).optional(),
      products: z.array(commerceProductSchema).max(300),
      productGroups: z
        .array(
          z
            .object({
              id: z.string().min(1).max(100),
              name: z.string().trim().min(1).max(120),
              description: z.string().max(500).optional(),
            })
            .strict(),
        )
        .max(50)
        .optional(),
      taxRules: z
        .array(
          z
            .object({
              id: z.string().min(1).max(100),
              name: z.string().trim().min(1).max(100),
              rate: z
                .number()
                .min(0)
                .max(100)
                .refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 0.000001),
              note: z.string().max(400).optional(),
            })
            .strict(),
        )
        .max(30)
        .optional(),
      shippingZones: z
        .array(
          z
            .object({
              id: z.string().min(1).max(100),
              name: z.string().trim().min(1).max(100),
              countries: z
                .array(z.string().refine(c => Boolean(DELIVERY_COUNTRIES[c])))
                .min(1)
                .max(50),
              shippingCents: z.number().int().min(0).max(100000),
              freeAboveCents: z.number().int().min(0).max(10000000).optional(),
              taxRuleId: z.string().min(1).max(100).optional(),
              active: z.boolean(),
            })
            .strict(),
        )
        .max(20)
        .optional(),
    })
    .optional(),
  socialStudio: z.object({ enabled: z.boolean() }).strict().optional(),
  flyerStudio: z.object({ enabled: z.boolean() }).strict().optional(),
  presentationStudio: z.object({ enabled: z.boolean() }).strict().optional(),
  coachStudio: z.object({ enabled: z.boolean() }).strict().optional(),
  clubManagement: z
    .object({
      enabled: z.boolean(),
      timeZone: z.string().trim().max(100).refine(isClubTimeZone, "Ungültige IANA-Zeitzone.").optional(),
    })
    .strict()
    .optional(),
  aiAssistant: z.object({ enabled: z.boolean() }).strict().optional(),
  socialPublishing: z.object({ enabled: z.boolean() }).strict().optional(),
  scroll3d: z.object({ enabled: z.boolean() }).strict().optional(),
  proposals: z.object({ enabled: z.boolean() }).strict().optional(),
});
export const sectionSchema = z
  .object({
    id: short.min(1),
    type: z.enum(SECTION_TYPES),
    name: short,
    visible: z.boolean(),
    anchor: z
      .string()
      .max(100)
      .regex(/^[a-zA-Z0-9_-]*$/)
      .optional(),
    content: z
      .object({
        restaurantMenu: restaurantMenuPlacementSchema.optional(),
        reservation: reservationPlacementSchema.optional(),
        clubFixtures: z
          .object({ mode: z.enum(CLUB_FIXTURE_MODES), limit: z.number().int().min(1).max(12) })
          .strict()
          .optional(),
        newsletterGroupId: z.union([z.literal(""), z.uuid()]).optional(),
        creatorPartnership: z.boolean().optional(),
        liveStatus: z.boolean().optional(),
        blogFeed: z
          .object({ limit: z.number().int().min(1).max(30).optional(), archiveLink: z.boolean().optional() })
          .strict()
          .optional(),
        form: z
          .object({
            nameLabel: short.optional(),
            subjectLabel: short.optional(),
            messageLabel: short.optional(),
            messagePlaceholder: short.optional(),
            submitLabel: short.optional(),
            successHeading: short.optional(),
            successText: text.optional(),
            helpText: text.optional(),
          })
          .optional(),
        contactCopy: z
          .object({
            hoursHeading: short.optional(),
            routeLabel: short.optional(),
            faxLabel: short.optional(),
            alternativeText: short.optional(),
          })
          .strict()
          .optional(),
        detailsLabel: short.optional(),
        search: z
          .object({
            label: short.optional(),
            placeholder: short.optional(),
            allLabel: short.optional(),
            resultsLabel: short.optional(),
            emptyHeading: short.optional(),
            emptyText: text.optional(),
            resetLabel: short.optional(),
            contactLabel: short.optional(),
            enquiryLabel: short.optional(),
          })
          .strict()
          .optional(),
        heading: short,
        subheading: text.optional(),
        text,
        image: image.optional(),
        images: z.array(image).max(60).optional(),
        items: z.array(item).max(150).optional(),
        primaryLabel: short.optional(),
        primaryHref: link.optional(),
        secondaryLabel: short.optional(),
        secondaryHref: link.optional(),
        quote: text.optional(),
        attribution: short.optional(),
        videoUrl: link.optional(),
        motionModel: z
          .string()
          .max(160)
          .refine(
            value => !value || !!motionStoryModelUrl(value),
            "Bitte eine GLB-Datei aus dem lokalen Modellordner verwenden.",
          )
          .optional(),
        mapAddress: short.optional(),
        caption: short.optional(),
      })
      .partial({ text: true }),
    design: z.object({
      ...cmsAppearanceSchema.shape,
      scroll3dPlayback: z.enum(["scroll", "loop"]).optional(),
      scroll3dLength: z.number().min(0.5).max(1.8).optional(),
      motionText: z.boolean().optional(),
      motionTrigger: z.enum(["loop", "scroll"]).optional(),
      motionEffect: z.enum(["glaze", "assembly", "studio"]).optional(),
      creatorHero: z.enum(CREATOR_HERO_PRESETS).optional(),
      heroLayout: z.enum(["auto", "panorama", "split", "portrait", "compact", "bento"]).optional(),
      theme: z.enum(["light", "dark", "accent", "soft"]),
      background: color.optional(),
      textColor: color.optional(),
      accentColor: color.optional(),
      headingFont: z.enum(["display", "sans"]),
      fontScale: z.number().min(0.6).max(1.6),
      radius: z.number().min(0).max(60),
      border: z.number().min(0).max(6),
      spacing: z.enum(["compact", "normal", "airy"]),
      width: z.enum(["normal", "wide", "full"]),
      imageSide: z.enum(["left", "right"]),
      columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      animation: z.enum(["none", "reveal", "parallax"]),
      align: z.enum(["left", "center"]),
    }),
  })
  .superRefine((section, context) => {
    if (section.type === "motion-story" && section.content.videoUrl && !motionStoryVideoUrl(section.content.videoUrl)) {
      context.addIssue({
        code: "custom",
        path: ["content", "videoUrl"],
        message: "Bitte eine MP4- oder WebM-Datei aus /assets oder /media dieser Website angeben.",
      });
    }
  });
export const blogPostSchema = z.object({
  id: short.min(1),
  slug: z
    .string()
    .max(200)
    .regex(/^[a-z0-9-]*$/),
  title: short,
  excerpt: z.string().max(3000),
  author: short,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  updatedAt: short,
  status: z.enum(["draft", "published"]),
  cover: image.optional(),
  sections: z.array(sectionSchema).max(100),
  seo: pageSeo,
});
const templateSeo = pageSeo;
const routeTemplates = z.partialRecord(
  z.enum(ROUTE_TEMPLATE_KEYS),
  z.object({ seo: templateSeo, sections: z.array(sectionSchema).min(1).max(100) }).strict(),
);
export const liquidGlassSchema = z
  .object({
    enabled: z.boolean(),
    background: z.enum(["aurora", "space", "none"]),
    intensity: z.number().min(0).max(100),
    speed: z.number().min(0).max(100),
    depth: z.number().min(0).max(100),
    reveal: z.boolean(),
    feedback: z.boolean(),
    revealDuration: z.number().int().min(350).max(1400),
  })
  .strict();
export const websiteSchema = z
  .object({
    version: z.literal(1),
    config: z.object({
      modules: modulesSchema.optional(),
      locales: z.object({ en: localizedSiteCopy.optional() }).optional(),
      defaultAdminLanguage: z.enum(["de", "en"]).optional(),
      defaultWebsiteLanguage: z.enum(["de", "en"]).optional(),
      name: short.min(1),
      legalName: short,
      tagline: short,
      phone: short,
      email: z.email().or(z.literal("")),
      fax: short,
      address: short,
      city: short,
      postalCode: short,
      navigation: z.array(z.object({ label: short, href: link })).max(20),
      footerText: text,
      openingHours: z.array(z.object({ day: short, hours: short })).max(14),
      theme: z.object({
        aesthetic: z.enum(["standard", "liquid-glass", "photo-atlas"]).optional(),
        glass: liquidGlassSchema.optional(),
        primary: color,
        accent: color,
        background: color,
        radius: z.number().min(0).max(60),
        font: z.enum(["manrope", "dm-sans"]),
        presentation: z.enum(["services", "portfolio", "consulting", "editorial"]).optional(),
        palettes: z
          .object({
            "1": palette.optional(),
            "2": palette.optional(),
            "3": palette.optional(),
            "4": palette.optional(),
            "5": palette.optional(),
          })
          .optional(),
        ...siteStyleSchema.shape,
      }),
      designVariant: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
      consent: consentConfigSchema,
      analytics: z.object({
        googleId: z
          .string()
          .max(40)
          .refine(s => !s || /^G-[A-Z0-9]+$/.test(s), "Bitte eine GA4-ID im Format G-… angeben."),
        matomoUrl: z
          .string()
          .max(500)
          .refine(s => !s || (/^https:\/\//.test(s) && safeLink(s)), "Matomo benötigt eine HTTPS-Adresse."),
        matomoSiteId: z.string().max(20).regex(/^\d*$/),
      }),
      footer: footer.optional(),
      blog: blog.optional(),
      seo: siteSeoSchema.optional(),
    }),
    pages: z
      .array(
        z.object({
          id: short.min(1),
          slug: z
            .string()
            .max(250)
            .regex(/^(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/),
          title: short.min(1),
          locale: z.string().max(10),
          translationKey: z
            .string()
            .max(80)
            .regex(/^[a-z0-9-]+$/)
            .optional(),
          seo: pageSeo,
          sections: z.array(sectionSchema).max(100),
        }),
      )
      .min(1)
      .max(100),
    posts: z.array(blogPostSchema).max(200).optional(),
    templates: routeTemplates.optional(),
  })
  .superRefine((site, ctx) => {
    const slugs = new Set<string>();
    const translationKeys = new Set<string>();
    for (const [key, template] of Object.entries(site.templates || {})) {
      const ids = new Set(template.sections.map(section => section.id));
      const body = template.sections.find(section => section.id === TEMPLATE_CONTENT_ID);
      const intro = template.sections.find(section => section.id === TEMPLATE_INTRO_ID);
      const bodyType =
        key === "blog-index"
          ? ["blog-cards", "blog-editorial", "blog-list"]
          : key === "blog-post"
            ? ["richtext"]
            : ["creator-shop"];
      if (
        ids.size !== template.sections.length ||
        !body?.visible ||
        !bodyType.includes(body.type) ||
        (key === "blog-post" && (!intro?.visible || intro.type !== "hero"))
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Der dynamische Inhalt der Vorlage muss sichtbar und eindeutig bleiben.",
          path: ["templates", key, "sections"],
        });
      }
      for (const section of template.sections) {
        if (
          section.type.startsWith("creator-") &&
          !site.config.modules?.creator?.enabled &&
          !(
            section.type === "creator-shop" &&
            (site.config.modules?.commerce || (key.startsWith("shop-") && section.id === TEMPLATE_CONTENT_ID))
          )
        ) {
          ctx.addIssue({
            code: "custom",
            message: "Dieser Abschnitt benötigt das passende aktivierte Modul.",
            path: ["templates", key, "sections"],
          });
        }
      }
    }
    if (site.config.modules?.socialPublishing?.enabled && !site.config.modules?.socialStudio?.enabled)
      ctx.addIssue({
        code: "custom",
        message: "Der Post-Planer benoetigt das aktivierte Social-Studio.",
        path: ["config", "modules", "socialPublishing", "enabled"],
      });
    const commerce = site.config.modules?.commerce;
    if (commerce) {
      for (const field of ["productGroups", "taxRules", "shippingZones"] as const) {
        const values = commerce[field] || [];
        if (new Set(values.map(v => v.id)).size !== values.length)
          ctx.addIssue({
            code: "custom",
            message: "Kennungen in Gruppen, Steuerregeln und Liefergebieten müssen eindeutig sein.",
            path: ["config", "modules", "commerce", field],
          });
      }
      for (const message of catalogRuleIssues(commerce))
        ctx.addIssue({ code: "custom", message, path: ["config", "modules", "commerce"] });
    }
    const products = site.config.modules?.commerce?.products ?? [];
    if (
      new Set(products.map(p => p.id)).size !== products.length ||
      new Set(products.map(p => p.slug)).size !== products.length
    )
      ctx.addIssue({
        code: "custom",
        message: "Produkte benötigen eindeutige IDs und Adressen.",
        path: ["config", "modules", "commerce", "products"],
      });
    const creator = site.config.modules?.creator;
    for (const [pi, p] of [...site.pages, ...(site.posts ?? [])].entries())
      for (const [si, section] of p.sections.entries()) {
        if (
          section.type.startsWith("creator-") &&
          !creator?.enabled &&
          !(section.type === "creator-shop" && site.config.modules?.commerce)
        )
          ctx.addIssue({
            code: "custom",
            message: "Creator-Abschnitte benötigen das ausdrücklich aktivierte Creator-Modul.",
            path: ["pages", pi, "sections", si, "type"],
          });
        if (creator?.surface === "profile")
          for (const [ii, i] of (section.content.items ?? []).entries())
            if (i.placeholder) {
              for (const field of ["mediaUrl", "href"] as const)
                if (i[field] && !i[field]!.startsWith("/") && !i[field]!.startsWith("#"))
                  ctx.addIssue({
                    code: "custom",
                    message: "Öffentliche Demo-Platzhalter verwenden ausschließlich eigene Medien und lokale Links.",
                    path: ["pages", pi, "sections", si, "content", "items", ii, field],
                  });
            }
      }
    if (!site.pages.some(p => p.slug === ""))
      ctx.addIssue({ code: "custom", message: "Die Startseite muss erhalten bleiben.", path: ["pages"] });
    site.pages.forEach((page, index) => {
      if (slugs.has(page.slug))
        ctx.addIssue({
          code: "custom",
          message: "Seitenadressen dürfen nicht doppelt vorkommen.",
          path: ["pages", index, "slug"],
        });
      slugs.add(page.slug);
      if (isReservedPageSlug(page.slug))
        ctx.addIssue({
          code: "custom",
          message: "Diese Seitenadresse ist reserviert.",
          path: ["pages", index, "slug"],
        });
      const language = languageForSlug(page.slug);
      if (page.translationKey && (language === "en") !== /^en(?:-|$)/i.test(page.locale))
        ctx.addIssue({
          code: "custom",
          message: "Englische Seiten verwenden eine Adresse unter /en.",
          path: ["pages", index, "locale"],
        });
      if (page.translationKey) {
        const translation = language + ":" + page.translationKey;
        if (translationKeys.has(translation))
          ctx.addIssue({
            code: "custom",
            message: "Eine Übersetzungskennung kann pro Sprache nur einmal verwendet werden.",
            path: ["pages", index, "translationKey"],
          });
        translationKeys.add(translation);
      }
      const ids = new Set<string>();
      page.sections.forEach((s, i) => {
        if (ids.has(s.id))
          ctx.addIssue({
            code: "custom",
            message: "Abschnitte benötigen eindeutige IDs.",
            path: ["pages", index, "sections", i, "id"],
          });
        ids.add(s.id);
      });
    });
    if (!site.config.consent.enabled && (site.config.analytics.googleId || site.config.analytics.matomoUrl))
      ctx.addIssue({
        code: "custom",
        message: "Für Statistikdienste muss der Cookie-Dialog aktiviert bleiben.",
        path: ["config", "consent"],
      });
    if (site.config.blog?.enabled && (slugs.has(site.config.blog.slug) || isReservedPageSlug(site.config.blog.slug)))
      ctx.addIssue({
        code: "custom",
        message: "Bitte wählen Sie für den Blog eine freie Seitenadresse.",
        path: ["config", "blog", "slug"],
      });
    const postSlugs = new Set<string>();
    const postIds = new Set<string>();
    for (const [index, post] of (site.posts ?? []).entries()) {
      if (postIds.has(post.id) || (post.slug && postSlugs.has(post.slug)))
        ctx.addIssue({
          code: "custom",
          message: "Blogbeiträge benötigen eindeutige Adressen und IDs.",
          path: ["posts", index, "slug"],
        });
      postIds.add(post.id);
      if (post.slug) postSlugs.add(post.slug);
    }
  });
const mailSubject = z
  .string()
  .max(200)
  .refine(value => !/[\r\n]/.test(value), "Bitte einen einzeiligen Betreff verwenden.");
export const settingsSchema = z
  .object({
    emailTemplates: z
      .object({
        orderSubject: mailSubject.optional(),
        orderBody: text.optional(),
        refundSubject: mailSubject.optional(),
        refundBody: text.optional(),
        contactSubject: mailSubject.optional(),
        contactBody: text.optional(),
        partialRefundSubject: mailSubject.optional(),
        partialRefundBody: text.optional(),
      })
      .optional(),
    smtp: z.object({
      host: z.string().max(250),
      port: z.number().int().min(1).max(65535),
      secure: z.boolean(),
      user: short,
      password: z.string().max(1000).optional(),
      passwordSet: z.boolean().optional(),
      from: z.string().max(320),
      to: z.string().max(320),
      enabled: z.boolean(),
    }),
    retentionDays: z.number().int().min(7).max(3650),
    onboardingComplete: z.boolean(),
    siteUrl: z
      .url()
      .refine(
        s => s.startsWith("https://") || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(s),
        "Bitte HTTPS verwenden.",
      ),
    storageRegion: short,
    databaseRegion: short,
  })
  .superRefine((settings, ctx) => {
    if (settings.smtp.enabled) {
      for (const key of ["from", "to"] as const)
        if (!z.email().safeParse(settings.smtp[key]).success)
          ctx.addIssue({ code: "custom", message: "Bitte eine gültige E-Mail-Adresse angeben.", path: ["smtp", key] });
      if (!/^[a-zA-Z\d.-]+$/.test(settings.smtp.host))
        ctx.addIssue({ code: "custom", message: "Bitte einen SMTP-Hostnamen angeben.", path: ["smtp", "host"] });
    }
  });
export const inquirySchema = z.object({
  kind: z.literal("partnership").optional(),
  name: z.string().trim().min(2, "Bitte geben Sie Ihren Namen an.").max(150),
  email: z.email("Bitte geben Sie eine gültige E-Mail-Adresse an.").max(254),
  phone: z
    .string()
    .trim()
    .max(80)
    .nullish()
    .transform(value => value ?? ""),
  subject: z.string().trim().min(1).max(200).default("Allgemeine Anfrage"),
  message: z.string().trim().min(15, "Bitte beschreiben Sie Ihr Anliegen in mindestens 15 Zeichen.").max(12000),
  consent: z.literal(true, { error: "Bitte bestätigen Sie den Datenschutzhinweis." }),
  website: z.string().max(500).optional(),
});
