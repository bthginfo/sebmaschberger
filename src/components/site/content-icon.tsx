"use client";

import dynamic from "next/dynamic";
import { createContext, useContext } from "react";
import { Icon, Plus } from "lucide-react";
import { useAdminLanguage } from "@/components/admin/admin-language";
import { sectionPart } from "./section-parts";

/** Drawings of the icons a published page uses, by the name stored in the content (src/lib/page-icons.ts). */
export type PageIcons = Record<string, { className: string; node: [string, Record<string, string>][] }>;
export const PageIconsContext = createContext<PageIcons | undefined>(undefined);
// The whole icon set stays out of the public page: it is used in the CMS (registered by ./editing.tsx) and for a name
// the page did not send.
const FullContentIcon = sectionPart(
  "FullContentIcon",
  dynamic(() => import("./content-icon-full").then(module => module.FullContentIcon)),
);

function Glyph({ name, size, className }: { name?: string; size: number; className?: string }) {
  const drawing = useContext(PageIconsContext)?.[name ?? ""];
  if (!drawing) return <FullContentIcon name={name} size={size} className={className} />;
  // The same element lucide-react renders for the named icon.
  return (
    <Icon
      iconNode={drawing.node as never}
      size={size}
      strokeWidth={1.65}
      aria-hidden="true"
      className={className ? `${drawing.className} ${className}` : drawing.className}
    />
  );
}

export function ContentIcon({
  name,
  size = 23,
  editable,
  itemId,
  sectionId,
  className = "",
}: {
  name?: string;
  size?: number;
  editable?: boolean;
  itemId?: string;
  sectionId?: string;
  className?: string;
}) {
  const { t: adminText } = useAdminLanguage();
  const key = (name ?? "").toLowerCase().replace(/[-_ ]/g, "");
  if (key === "none")
    return editable && itemId && sectionId ? (
      <button
        type="button"
        className={`ws-icon-edit-trigger ws-icon-edit-empty ${className}`}
        aria-label={adminText("Symbol hinzufügen")}
        data-icon-item-id={itemId}
        data-icon-section-id={sectionId}
      >
        <Plus size={Math.min(size, 22)} strokeWidth={1.5} aria-hidden="true" />
      </button>
    ) : null;
  if (editable && itemId && sectionId)
    return (
      <button
        type="button"
        className={`ws-icon-edit-trigger ${className}`}
        aria-label={adminText("Symbol bearbeiten")}
        data-icon-item-id={itemId}
        data-icon-section-id={sectionId}
      >
        <Glyph name={name} size={size} />
      </button>
    );
  return <Glyph name={name} size={size} className={className} />;
}
