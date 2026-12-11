import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { databaseCacheNamespace } from "@/lib/db";
import { availability } from "@/lib/consultations/service";
import { publicCatalog } from "@/lib/commerce/service";

// Booking and shop widgets load their data on every page view that shows them. Reading it from Postgres each time
// kept the database awake (Neon suspends only after five quiet minutes). The public lists come from the shared Data
// Cache for at most a minute and are expired at once by the writes that change them; bookings and checkouts still
// validate against the database.
export const consultationsTag = "ws-consultations-public";
export const catalogTag = "ws-commerce-catalog";
export const cachedAvailability = unstable_cache(
  () => availability(),
  ["ws-consultations-public-v1", databaseCacheNamespace],
  { tags: [consultationsTag], revalidate: 60 },
);
export const cachedCatalog = unstable_cache(() => publicCatalog(), ["ws-commerce-catalog-v1", databaseCacheNamespace], {
  tags: [catalogTag],
  revalidate: 60,
});
export function revalidateConsultations() {
  revalidateTag(consultationsTag, { expire: 0 });
}
export function revalidateCatalog() {
  revalidateTag(catalogTag, { expire: 0 });
}
