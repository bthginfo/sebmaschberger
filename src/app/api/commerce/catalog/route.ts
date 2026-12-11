import { json } from "@/lib/http";
import { cachedCatalog } from "@/lib/server/public-widgets";
import { commerceHandler as handler } from "@/lib/commerce/http";
export const dynamic = "force-dynamic";
export const GET = handler(async () => json(await cachedCatalog()));
