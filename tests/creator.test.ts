import test from "node:test";
import assert from "node:assert/strict";
import seed from "../src/data/content.json";
import fixture from "../src/data/creator-demo.json";
import { sectionSchema, websiteSchema } from "../src/lib/validation";
import { availableSectionLibrary, createSection } from "../src/lib/section-library";
import { newDemoState, publishDemo, readDemoState, saveDemoDraft } from "../src/lib/creator/demo-state";
import { mockSocialSource, officialSocialSource } from "../src/lib/creator/social-sources";
import { projectPublicContent } from "../src/lib/public-projection";
import type { WebsiteContent } from "../src/lib/types";
import { sectionCapabilities } from "../src/components/admin/section-capabilities";
test("creator editorial and product sections expose their media and copy in the real inspector", () => {
  for (const type of ["creator-media-kit", "creator-shop"] as const) {
    const capabilities = sectionCapabilities(type);
    for (const field of ["image", "gallery", "quote", "items"] as const) assert.equal(capabilities[field], true);
  }
  assert.equal(sectionCapabilities("cards").image, false);
  assert.equal(sectionCapabilities("cards").gallery, false);
});
test("the optional assistant is available in the neutral library; creator sections remain opt in", () => {
  const standard = availableSectionLibrary();
  assert(standard.some(section => section.type === "assistant-showcase"));
  assert(standard.every(section => !section.type.startsWith("creator-")));
  assert.equal(sectionSchema.safeParse(createSection("assistant-showcase")).success, true);
  assert(availableSectionLibrary((fixture as WebsiteContent).config).some(s => s.type === "creator-hero"));
  const content = structuredClone(seed) as WebsiteContent;
  delete content.config.modules;
  content.pages[0].sections.push(createSection("creator-social"));
  assert.equal(websiteSchema.safeParse(content).success, false);
});
test("creator fields survive validation and the published public projection", () => {
  const content = websiteSchema.parse(fixture);
  assert(content.pages.every(p => p.seo.noindex === true));
  const platforms = new Set(
    content.pages
      .flatMap(p => p.sections)
      .flatMap(s => s.content.items ?? [])
      .map(i => i.platform)
      .filter(Boolean),
  );
  for (const platform of ["instagram", "tiktok", "youtube", "twitch", "spotify", "discord"])
    assert(platforms.has(platform as never));
  assert.equal(content.config.modules?.creator?.enabled, true);
  assert.equal(projectPublicContent(content, "").config.modules?.creator?.enabled, true);
  const social = content.pages.flatMap(p => p.sections).find(s => s.type === "creator-social");
  assert(social?.content.items?.some(i => i.platform === "youtube" && i.placeholder));
});
test("demo saves, publishes and revisions only change independent session snapshots", () => {
  const initial = fixture as WebsiteContent;
  const a = newDemoState(initial),
    b = newDemoState(initial);
  const draft = structuredClone(a.state.draft);
  draft.pages[0].sections[0].content.heading = "My private session";
  const saved = saveDemoDraft(a, draft);
  assert.notEqual(saved.state.published.pages[0].sections[0].content.heading, "My private session");
  const published = publishDemo(saved);
  assert.equal(published.state.published.pages[0].sections[0].content.heading, "My private session");
  assert.notEqual(b.state.draft.pages[0].sections[0].content.heading, "My private session");
  assert.equal(published.state.revisions.length, 1);
  assert.equal(readDemoState({ getItem: () => "{broken" }, "demo", initial).state.revision, 1);
});
test("mock sources discard external media, while missing official adapters are honest", async () => {
  const mock = await mockSocialSource("youtube", [
    {
      id: "a",
      title: "Placeholder",
      text: "",
      platform: "youtube",
      href: "https://youtube.com/real",
      mediaUrl: "https://youtube.com/embed/real",
      image: { src: "https://external.invalid/a.jpg", alt: "", position: "50% 50%" },
    },
  ]).load();
  assert.equal(mock.items[0].mediaUrl, undefined);
  assert.equal(mock.items[0].image, undefined);
  assert.equal(mock.items[0].placeholder, true);
  const official = await officialSocialSource("instagram").load();
  assert.equal(official.status, "unconfigured");
  assert.equal(official.items.length, 0);
});
