// The small diagram of a section type (library, page overview, publication review, Help). It is CSS only and has no
// dependencies, so the areas that show it do not load the section library or the page editor for it.
const previewGroups: Record<string, string> = {
  "restaurant-menu": "list",
  reservation: "contact",
  "showcase-hero": "hero",
  "scroll-story": "split",
  "project-stage": "gallery",
  "project-index": "cards",
  "editorial-index": "list",
  "scene-sequence": "gallery",
  "workflow-demo": "steps",
  "topic-search": "faq",
  "face-row": "team",
  "editorial-hero": "hero",
  "cinematic-hero": "hero",
  "noir-hero": "hero",
  "portrait-mosaic": "team",
  "portrait-rail": "team",
  "people-index": "team",
  "service-explorer": "services",
  "focus-finder": "services",
  "case-deck": "services",
  "editorial-statement": "statement",
  "kinetic-statement": "statement",
  "noir-manifesto": "statement",
  "contact-poster": "cta",
  "contact-dock": "cta",
  "noir-contact": "cta",
  "editorial-gallery": "gallery",
  announcement: "notice",
  "image-curtain": "split",
  "stacked-panels": "steps",
  "motion-story": "split",
  "scroll-3d": "split",
  "blog-cards": "cards",
  "blog-editorial": "split",
  "blog-list": "list",
};

export function SectionPreview({ type, mini = false }: { type: string; mini?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={
        "cms-section-diagram cms-section-diagram--" +
        (previewGroups[type] || type) +
        (mini ? " cms-section-diagram--mini" : "")
      }
    >
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
