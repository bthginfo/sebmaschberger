import { config } from "zod";

// Validate without zod's `new Function` fast path (and its capability probe), so browser code never evaluates strings:
// a Content-Security-Policy without 'unsafe-eval' (also a report-only one) reports nothing. Imported first by the
// client entry points that load zod (tests/public-bundle-boundaries.test.ts lists them).
config({ jitless: true });
