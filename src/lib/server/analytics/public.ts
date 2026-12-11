import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { databaseCacheNamespace } from "@/lib/db";
import { newsletter } from "@/lib/server/newsletter/store";
import { analytics } from "./store";

// Public pages and the consent banner need the statistics switch and the privacy-page disclosures. Neon only sleeps
// after five quiet minutes, so reading them from Postgres on every visit (and every crawler request) kept the database
// awake. They live in the shared Data Cache instead; settings changes expire the tag.
export const publicSettingsTag = "ws-public-settings";
export const cachedAnalyticsConfig = unstable_cache(
  () => analytics.publicConfig(),
  ["ws-analytics-public-v1", databaseCacheNamespace],
  { tags: [publicSettingsTag], revalidate: false },
);
export const cachedNewsletterDisclosure = unstable_cache(
  (language: "de" | "en" = "de") => newsletter.disclosure(language),
  ["ws-newsletter-disclosure-v2", databaseCacheNamespace],
  { tags: [publicSettingsTag], revalidate: false },
);
export function revalidatePublicSettings() {
  revalidateTag(publicSettingsTag, { expire: 0 });
}
// The signup form asks whether the newsletter (or a group) is open on every page that shows it; reading the newsletter
// state means reading every subscriber. Newsletter commands expire the tag; mail readiness is re-read every 5 minutes.
export const cachedNewsletterInfo = unstable_cache(
  (group: string) => newsletter.publicInfo(group || undefined),
  ["ws-newsletter-info-v1", databaseCacheNamespace],
  { tags: [publicSettingsTag], revalidate: 300 },
);
