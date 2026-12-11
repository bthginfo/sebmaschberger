"use client";
// Public creator stylesheets belong to this entry, which public-site-client.tsx loads only for
// sites with the creator module. Server rendering lists them in the head before first paint.
import "./creator-critical-styles";
import type { ComponentType } from "react";
import type { SiteViewProps } from "@/components/site/site-view";
import { CreatorSite, CreatorSectionRenderer } from "./creator-site";

/** Static creator sections make their CSS discoverable during SSR, before first paint.
 * The actual CMS remains behind the separate client-only editor boundary. */
const creatorComponents = { site: CreatorSite, section: CreatorSectionRenderer };
// The renderer comes from the caller (public-site-client.tsx) and is not imported here: stylesheets that a website
// imports in or below site-view.tsx would otherwise also belong to this entry, right behind the creator styles, and
// the bundler merges neighbours into one file. Every page of a website without the creator module then downloaded
// shop, social and commerce styles (tests/public-bundle-boundaries.test.ts).
export function CreatorPublicSiteView({ View, ...props }: SiteViewProps & { View: ComponentType<SiteViewProps> }) {
  return <View {...props} creatorComponents={creatorComponents} />;
}
