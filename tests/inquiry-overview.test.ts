import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inquiryOverviewLimit, inquiryPreview, inquiryPreviewLength } from "../src/lib/inquiry-view";
import type { Inquiry } from "../src/lib/types";

const inquiry = (message: string): Inquiry => ({
  id: "a",
  name: "Name",
  email: "name@example.org",
  phone: "",
  subject: "",
  message,
  createdAt: "2026-12-01T10:00:00.000Z",
  status: "new",
  note: "",
  emailStatus: "not-configured",
});

test("the CMS start carries the beginning of long inquiries and names their full length", () => {
  const short = inquiry("Kurze Nachricht");
  assert.equal(inquiryPreview(short), short, "short messages stay as they are");
  const long = inquiryPreview(inquiry("x".repeat(inquiryPreviewLength + 500)));
  assert.equal(long.message.length, inquiryPreviewLength);
  assert.equal(long.messageLength, inquiryPreviewLength + 500);
  assert.equal(inquiryOverviewLimit, 1000);
});

test("the overview stays small and an opened inquiry loads its full text", () => {
  const db = readFileSync("src/lib/db.ts", "utf8");
  assert.match(db, /inquiries: inquiries\.slice\(0, inquiryOverviewLimit\)\.map\(inquiryPreview\)/, "local snapshot");
  assert.match(db, /left\(q\.data->>'message',\$\{inquiryPreviewLength\}\)/, "database snapshot");
  assert.match(db, /LIMIT \$\{inquiryOverviewLimit\}\) q\)/);
  const route = readFileSync("src/app/api/admin/[...action]/route.ts", "utf8");
  assert.match(route, /searchParams\.get\("id"\)/);
  assert.match(
    route,
    /return json\(\{ inquiries: \(await listInquiries\(\)\)\.slice\(0, inquiryOverviewLimit\)\.map\(inquiryPreview\) \}\);/,
  );
  const inbox = readFileSync("src/components/admin/inquiry-inbox.tsx", "utf8");
  assert.match(inbox, /\/api\/admin\/inquiries\?id=\$\{encodeURIComponent\(shortened\)\}/);
  // The CSV export keeps the full messages.
  assert.match(
    route,
    /if \(action === "inquiries\/export" && method === "GET"\) \{\s*const inquiries = await listInquiries\(\);/,
  );
});
