import { contentIcon } from "@/components/site/content-icon-set";
import type { PageIcons } from "@/components/site/content-icon";

// Names the renderer asks for when an item names no icon.
const ALWAYS = ["", "check", "Check", "FileText", "ArrowUpRight"];

type Rendered = { props: { className?: string; iconNode: PageIcons[string]["node"] } };

/** className and drawing of one icon, read from the element lucide-react builds for it. */
export function iconDrawing(name?: string): PageIcons[string] {
  const element = (contentIcon(name) as unknown as { render: (props: object, ref: null) => Rendered }).render({}, null);
  return { className: element.props.className ?? "", node: element.props.iconNode };
}

/**
 * The drawings of every icon the given sections name, for the public page: it draws these few itself instead of
 * downloading the whole icon set (about 90 drawings). A name that is missing here still works; the page then loads the set.
 */
export function pageIcons(sections: unknown): PageIcons {
  const names = new Set<string>(ALWAYS);
  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      for (const entry of node) visit(entry);
      return;
    }
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      if (key === "icon" && typeof value === "string") names.add(value);
      else visit(value);
    }
  };
  visit(sections);
  const icons: PageIcons = {};
  for (const name of names) if (name.toLowerCase().replace(/[-_ ]/g, "") !== "none") icons[name] = iconDrawing(name);
  return icons;
}
