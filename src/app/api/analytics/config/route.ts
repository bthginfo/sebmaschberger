import { cachedAnalyticsConfig } from "@/lib/server/analytics/public";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(await cachedAnalyticsConfig(), {
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
