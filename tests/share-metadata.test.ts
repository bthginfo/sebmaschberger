import test, { before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Metadata } from "next";
// Starter features are tested against the frozen neutral starter content, so the cases also hold in a website with its own.
import seedContent from "./fixtures/starter-content.json";
import { defaultBlog } from "../src/lib/site-config";
import { createSection } from "../src/lib/section-library";
import { publicPages, resolvePage } from "../src/lib/blog";
import { applyRouteTemplate } from "../src/lib/route-templates";
import { hasBilingualHomepage, languageForSlug, languageUrls } from "../src/lib/site-languages";
import { websiteSchema } from "../src/lib/validation";
import { publicationChanges } from "../src/lib/publication-changes";
import { mediaUsage } from "../src/lib/media-usage";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import type { BlogPost, PageContent, WebsiteContent } from "../src/lib/types";

// Own share texts and the default share picture (1.52). The public metadata comes from src/lib/metadata.ts, which
// reads src/lib/content.ts ("server-only", next/cache); both are replaced by stand-ins and the data folder points at an
// empty temporary directory, so the test never reads .data.
const root = mkdtempSync(path.join(tmpdir(), "ws-share-metadata-"));
process.on("exit", () => rmSync(root, { recursive: true, force: true }));
process.env.WS_LOCAL_DATA_DIR = root;
const nextCache = path.join(root, "next-cache.cjs");
writeFileSync(nextCache, "exports.unstable_cache=fn=>fn;exports.revalidateTag=()=>{};exports.revalidatePath=()=>{};");
const serverOnly = pathToFileURL(path.resolve("node_modules/server-only/empty.js")).href;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "server-only"
      ? { url: serverOnly, shortCircuit: true }
      : specifier === "next/cache"
        ? { url: pathToFileURL(nextCache).href, shortCircuit: true }
        : next(specifier, context),
});

let pageMetadata: typeof import("../src/lib/metadata").pageMetadata;
let pageUrl: typeof import("../src/lib/content").pageUrl;
before(async () => {
  ({ pageMetadata } = await import("../src/lib/metadata"));
  ({ pageUrl } = await import("../src/lib/content"));
});

const base = "https://www.example.com";
const media = (file: string) => "/api/media/local/" + file;
const image = (src: string) => ({ src, alt: "Bild", position: "50% 50%" as const });

/** pageMetadata as released in 1.51.0, kept verbatim as the reference for unchanged output. */
function metadata151(
  page: PageContent,
  content: WebsiteContent,
  base: string,
  pages: readonly PageContent[] = content.pages,
): Metadata {
  const url = pageUrl(base, page.slug, hasBilingualHomepage(pages));
  const post = page.id.startsWith("post-") ? content.posts?.find(post => page.id === `post-${post.id}`) : undefined;
  const title = page.seo.title || `${page.title} | ${content.config.name}`;
  const description = page.seo.description;
  const image =
    page.seo.image ||
    page.sections.find(section => section.content.image)?.content.image?.src ||
    "/media/placeholder-landscape.svg";
  const locale = languageForSlug(page.slug) === "en" ? "en_GB" : "de_DE";
  const languages = languageUrls(page, pages, base, content.config.defaultWebsiteLanguage);
  const review = process.env.NEXT_PUBLIC_DESIGN_REVIEW !== "false";
  return {
    title,
    description,
    metadataBase: new URL(base),
    alternates: { canonical: url, languages },
    openGraph: {
      title,
      description,
      url,
      siteName: content.config.name,
      locale,
      alternateLocale: languages ? [locale === "en_GB" ? "de_DE" : "en_GB"] : undefined,
      images: [{ url: image, alt: page.title }],
      ...(post
        ? { type: "article" as const, publishedTime: post.date, modifiedTime: post.updatedAt, authors: [post.author] }
        : { type: "website" as const }),
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    robots: page.seo.noindex || review ? { index: false, follow: !review } : undefined,
  };
}

function post(id: string, extra: Partial<BlogPost> = {}): BlogPost {
  const paragraph = createSection("richtext");
  return {
    id,
    slug: id,
    title: "Beitrag " + id,
    excerpt: "Kurzbeschreibung " + id,
    author: "Studio",
    date: "2026-11-20",
    updatedAt: "2026-11-20T10:00:00.000Z",
    status: "published",
    sections: [{ ...paragraph, id: "text-" + id }],
    seo: { title: "", description: "" },
    ...extra,
  };
}

/** Bilingual pages, a page without own picture, posts with and without cover, a shop and a post template. */
function fixture(): WebsiteContent {
  const site = websiteSchema.parse(structuredClone(seedContent)) as WebsiteContent;
  const home = site.pages.find(page => page.slug === "")!;
  const services = site.pages.find(page => page.slug === "leistungen")!;
  home.translationKey = "home";
  services.translationKey = "leistungen";
  site.pages.push({
    ...structuredClone(home),
    id: "en-home",
    slug: "en",
    locale: "en",
    title: "Home",
    seo: { title: "Studio for clear spaces", description: "English home page." },
  });
  site.pages.push({
    ...structuredClone(services),
    id: "en-services",
    slug: "en/services",
    locale: "en",
    title: "Services",
    seo: { title: "", description: "What we do.", image: media("services.webp") },
  });
  delete site.pages.find(page => page.slug === "ablauf")!.seo.image;
  site.config.defaultWebsiteLanguage = "de";
  site.config.blog = { ...defaultBlog, enabled: true };
  const withPicture = createSection("split");
  withPicture.content.image = image(media("inline.webp"));
  site.posts = [
    post("cover", { cover: image(media("cover.webp")) }),
    post("plain", {
      sections: [{ ...withPicture, id: "inline" }],
      seo: { title: "Eigener Titel", description: "Eigene Beschreibung" },
    }),
    post("own", { cover: image(media("cover.webp")), seo: { title: "", description: "", image: media("own.webp") } }),
  ];
  site.config.modules = {
    ...site.config.modules,
    commerce: {
      enabled: true,
      currency: "EUR",
      shippingCents: 490,
      productGroups: [{ id: "drucke", name: "Drucke" }],
      products: [
        {
          id: "a",
          slug: "plan-a",
          title: "Plan A",
          description: "Gedruckt.",
          kind: "physical",
          groupId: "drucke",
          priceCents: 1900,
          active: true,
          image: image(media("product.webp")),
        },
        {
          id: "b",
          slug: "plan-b",
          title: "Plan B",
          description: "Ohne Bild.",
          kind: "physical",
          groupId: "drucke",
          priceCents: 2900,
          active: true,
        },
      ],
    },
  };
  return websiteSchema.parse(site) as WebsiteContent;
}

function allPages(content: WebsiteContent): PageContent[] {
  return [
    ...publicPages(content),
    resolvePage(content, "shop/suche", "plan")!,
    resolvePage(content, "en/shop/search")!,
  ];
}
const metadataOf = (page: PageContent, content: WebsiteContent) => pageMetadata(page, content, base, allPages(content));
const json = (value: unknown) => JSON.stringify(value);

test("without share texts or a default share picture every public page keeps the metadata of 1.51", () => {
  for (const review of ["true", "false"]) {
    process.env.NEXT_PUBLIC_DESIGN_REVIEW = review;
    const content = fixture();
    const pages = allPages(content);
    assert(pages.length >= 20, `${pages.length} pages`);
    assert(
      pages.some(page => page.id.startsWith("post-")) &&
        pages.some(page => page.slug.startsWith("shop/produkt/")) &&
        pages.some(page => page.slug === "en/services"),
    );
    for (const page of pages)
      assert.equal(
        json(pageMetadata(page, content, base, pages)),
        json(metadata151(page, content, base, pages)),
        page.slug,
      );
  }
  delete process.env.NEXT_PUBLIC_DESIGN_REVIEW;
});

test("own share texts change only og:/twitter: title and description; an empty field keeps the search text", () => {
  const content = fixture();
  const page = content.pages.find(entry => entry.slug === "leistungen")!;
  const before = metadataOf(page, content);
  page.seo.share = { title: "Leistungen zum Teilen", description: "Nur für geteilte Links." };
  const after = metadataOf(page, content);
  assert.equal(after.openGraph?.title, "Leistungen zum Teilen");
  assert.equal(after.openGraph?.description, "Nur für geteilte Links.");
  assert.equal(after.twitter?.title, "Leistungen zum Teilen");
  assert.equal(after.twitter?.description, "Nur für geteilte Links.");
  assert.equal(after.title, before.title);
  assert.equal(after.description, before.description);
  const rest = (value: Metadata) =>
    json({
      ...value,
      openGraph: { ...value.openGraph, title: 0, description: 0 },
      twitter: { ...value.twitter, title: 0, description: 0 },
    });
  assert.equal(rest(after), rest(before));

  page.seo.share = { title: "   ", description: "Nur die Beschreibung ist eigen." };
  const partial = metadataOf(page, content);
  assert.equal(partial.openGraph?.title, before.title);
  assert.equal(partial.twitter?.description, "Nur die Beschreibung ist eigen.");
  page.seo.share = {};
  assert.equal(json(metadataOf(page, content)), json(before), "own mode with empty fields shows the search texts");

  // Posts keep their share texts through the blog route (seo is copied from the post).
  const shared = content.posts!.find(entry => entry.id === "cover")!;
  shared.seo.share = { title: "Beitrag zum Teilen" };
  const postPage = resolvePage(content, "blog/cover")!;
  const metadata = metadataOf(postPage, content);
  assert.equal(metadata.openGraph?.title, "Beitrag zum Teilen");
  assert.equal(metadata.title, "Beitrag cover | " + content.config.name);
  assert.equal(metadata.openGraph?.description, "Kurzbeschreibung cover");
});

test("the default share picture follows the own picture and a post cover and comes before the automatic one", () => {
  const content = fixture();
  content.config.seo = { shareImage: media("default.webp") };
  const pictureOf = (slug: string) => {
    const metadata = metadataOf(resolvePage(content, slug)!, content);
    const images = metadata.openGraph?.images as { url: string; alt: string }[];
    assert.deepEqual(Object.keys(images[0]).sort(), ["alt", "url"], "no width or height");
    assert.deepEqual(metadata.twitter?.images, [images[0].url]);
    return images[0].url;
  };
  assert.equal(pictureOf("leistungen"), "/media/placeholder-landscape.svg", "own picture of the page");
  assert.equal(pictureOf("en/services"), media("services.webp"));
  assert.equal(pictureOf("ablauf"), media("default.webp"), "default instead of the first section picture");
  assert.equal(pictureOf("en"), media("default.webp"));
  assert.equal(pictureOf("blog/own"), media("own.webp"), "own picture of the post");
  assert.equal(pictureOf("blog/cover"), media("cover.webp"), "cover before the default");
  assert.equal(pictureOf("blog/plain"), media("default.webp"), "post without cover");
  assert.equal(pictureOf("blog"), media("default.webp"));
  assert.equal(pictureOf("shop/produkt/plan-a"), media("product.webp"), "product picture");
  assert.equal(pictureOf("shop/produkt/plan-b"), media("default.webp"));
  assert.equal(pictureOf("shop/kategorie/drucke"), media("default.webp"));

  delete content.config.seo;
  assert.equal(
    pictureOf("ablauf"),
    resolvePage(content, "ablauf")!.sections.find(section => section.content.image)?.content.image?.src ??
      "/media/placeholder-landscape.svg",
    "automatic again",
  );
  assert.equal(pictureOf("blog/plain"), media("inline.webp"));
});

test("templates fill share texts with the page tokens; an empty template field keeps the page text", () => {
  const page: PageContent = {
    id: "p",
    slug: "p",
    title: "Plan A",
    locale: "de",
    sections: [],
    seo: {
      title: "Plan A | Studio",
      description: "Gedruckt.",
      share: { title: "", description: "Eigene Beschreibung" },
    },
  };
  const shared = applyRouteTemplate(
    page,
    { seo: { title: "", description: "", share: { title: "{{titel}} jetzt ansehen", description: "" } }, sections: [] },
    slot => [slot],
  );
  assert.deepEqual(shared.seo.share, { title: "Plan A jetzt ansehen", description: "Eigene Beschreibung" });
  const plain = applyRouteTemplate(
    { ...page, seo: { title: "T", description: "D" } },
    { seo: { title: "", description: "" }, sections: [] },
    slot => [slot],
  );
  assert.equal("share" in plain.seo, false, "no share texts without own texts");
});

test("validation trims share texts and rejects long values, unknown keys and unsafe default pictures", () => {
  const site = () => structuredClone(fixture());
  const valid = site();
  valid.pages[0].seo.share = { title: "  Titel  ", description: " Beschreibung " };
  valid.posts![0].seo.share = { title: "x".repeat(140), description: "y".repeat(400) };
  valid.templates = {
    "blog-post": {
      seo: { title: "", description: "", share: { title: "{{titel}}" } },
      sections: [createSection("hero"), { ...createSection("richtext"), id: "template-content" }],
    },
  };
  valid.templates["blog-post"]!.sections[0].id = "template-intro";
  valid.config.seo = { shareImage: media("default.webp") };
  const parsed = websiteSchema.parse(valid);
  assert.deepEqual(parsed.pages[0].seo.share, { title: "Titel", description: "Beschreibung" });
  assert.equal(parsed.config.seo?.shareImage, media("default.webp"));
  assert.equal(parsed.templates?.["blog-post"]?.seo.share?.title, "{{titel}}");

  const failures: [string, (content: WebsiteContent) => void][] = [
    [
      "title over 140",
      content => {
        content.pages[0].seo.share = { title: "x".repeat(141) };
      },
    ],
    [
      "description over 400",
      content => {
        content.posts![0].seo.share = { description: "y".repeat(401) };
      },
    ],
    [
      "unknown share key",
      content => {
        content.pages[0].seo.share = { title: "a", image: "/x.png" } as never;
      },
    ],
    [
      "unknown site seo key",
      content => {
        content.config.seo = { shareImage: "/x.png", title: "a" } as never;
      },
    ],
    [
      "unsafe default picture",
      content => {
        content.config.seo = { shareImage: "javascript:alert(1)" };
      },
    ],
  ];
  for (const [name, change] of failures) {
    const content = site();
    change(content);
    assert.equal(websiteSchema.safeParse(content).success, false, name);
  }
});

test("the publication review names share texts and the default share picture; media usage knows the picture", () => {
  const published = fixture();
  const draft = structuredClone(published);
  draft.pages.find(page => page.slug === "leistungen")!.seo.share = { title: "Neu" };
  draft.posts![0].seo.share = { description: "Neu" };
  draft.config.seo = { shareImage: media("default.webp") };
  const changes = publicationChanges(published, draft);
  const fields = (id: string) => changes.find(change => change.id === id)?.fields.map(field => field.name) ?? [];
  assert(fields(draft.pages.find(page => page.slug === "leistungen")!.id).includes("Texte beim Teilen geändert"));
  assert(fields("post:cover").includes("Texte beim Teilen geändert"));
  assert.deepEqual(fields("config"), ["Standard-Vorschaubild geändert"]);
  assert.deepEqual(mediaUsage(media("default.webp"), draft, published), [
    "Website-Einstellungen · Standard-Vorschaubild",
  ]);
  const removed = structuredClone(draft);
  delete removed.config.seo;
  delete removed.pages.find(page => page.slug === "leistungen")!.seo.share;
  assert.deepEqual(
    publicationChanges(published, { ...removed, posts: published.posts }),
    [],
    "switching off restores the published state",
  );
});

test("every text of the sharing block has an English translation", () => {
  const texts = [
    "src/components/admin/share-fields.tsx",
    "src/components/admin/section-inspector.tsx",
    "src/components/admin/blog-manager.tsx",
  ].flatMap(file =>
    [...readFileSync(file, "utf8").matchAll(/(?<![\w.])(?:t|adminText)\(\s*"((?:[^"\\]|\\.)*)"/g)].map(
      match => JSON.parse(`"${match[1]}"`) as string,
    ),
  );
  const english = (key: string) => Object.hasOwn(adminCoreEnglish, key) || Object.hasOwn(adminModuleEnglish, key);
  for (const required of [
    "Eigene Texte fürs Teilen",
    "Titel beim Teilen",
    "Beschreibung beim Teilen",
    "So erscheint ein geteilter Link",
    "Standard-Vorschaubild",
    "Titelbild des Beitrags",
    "Eigenes Bild",
    "Bild ändern",
    "Standard verwenden",
    "Automatisch",
  ])
    assert(texts.includes(required), required);
  assert.deepEqual(
    texts.filter(text => /[a-zäöü]/i.test(text) && !english(text)),
    [],
  );
  for (const text of [
    "Texte beim Teilen geändert",
    "Standard-Vorschaubild geändert",
    "Der Titel beim Teilen darf höchstens 140 Zeichen enthalten.",
    "Die Beschreibung beim Teilen darf höchstens 400 Zeichen enthalten.",
  ])
    assert(english(text), text);
});
