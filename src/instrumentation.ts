import type { Instrumentation } from "next";
import { formatErrorLog } from "./lib/error-log";

// Errors the Next.js server catches itself: page rendering, server actions and route handlers without their own
// error response. Errors answered by apiError (src/lib/http.ts) are logged there under their reference.
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const digest =
    typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;
  console.error(
    formatErrorLog(`ws-request${digest ? `:${digest}` : ""}`, error, {
      method: request.method,
      // Without the query string: it can carry tokens and personal data.
      path: request.path.split("?")[0],
      route: context.routePath,
      type: context.routeType,
      source: context.renderSource,
      revalidate: context.revalidateReason,
    }),
  );
};
