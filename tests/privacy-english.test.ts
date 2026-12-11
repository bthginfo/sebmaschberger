import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyticsPrivacy } from "../src/lib/analytics/model";
import { newsletterDisclosure } from "../src/lib/newsletter/model";
import { request } from "../src/lib/workspace/panel";

// The consent banner on English pages links /en/privacy: that page needs the statistics and newsletter disclosures too,
// in English, and saving the settings refreshes it like /datenschutz.
const settings = { enabled: true, everEnabled: true, generation: 1, retentionDays: 90 as const, goals: [] };
test("statistics and newsletter disclosures exist in English", () => {
  const en = analyticsPrivacy(settings, "en")!,
    de = analyticsPrivacy(settings)!;
  assert.equal(en.title, "Voluntary website statistics");
  assert.equal(de.title, "Freiwillige Webstatistik");
  assert.equal(en.paragraphs.length, de.paragraphs.length);
  assert.match(en.paragraphs[2], /deleted after 90 days/);
  assert.equal(analyticsPrivacy({ ...settings, everEnabled: false }, "en"), null);
  const mail = newsletterDisclosure("Example Mail", "en");
  assert.match(mail.paragraphs[1], /We use Example Mail for delivery/);
  assert.equal(newsletterDisclosure("Example Mail").paragraphs.length, mail.paragraphs.length);
});
test("the English privacy page shows the disclosures and is refreshed on save", () => {
  const page = readFileSync("src/components/site/published-page.tsx", "utf8");
  assert.match(page, /page\.slug === "datenschutz" \|\| page\.slug === "en\/privacy"/);
  assert.match(
    page,
    /analyticsPrivacy\(statistics!, privacyLanguage\),\s+cachedNewsletterDisclosure\(privacyLanguage\)/,
  );
  // Statistics changes revalidate every prerendered page (the banner carries the settings), /en/privacy included.
  assert.equal(
    (readFileSync("src/app/api/admin/analytics/route.ts", "utf8").match(/revalidatePath\("\/", "layout"\)/g) ?? [])
      .length,
    2,
  );
  assert.match(readFileSync("src/app/api/admin/newsletter/route.ts", "utf8"), /revalidatePath\("\/en\/privacy"\)/);
});
test("admin panels show a readable message when the server answers with an HTML error page", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response("<html>Bad gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } });
    await assert.rejects(request("/api/admin/analytics"), /Der Server antwortet gerade nicht/);
    globalThis.fetch = async () => new Response("<html>ok?</html>", { status: 200 });
    await assert.rejects(request("/api/admin/analytics"), /Antwort konnte nicht gelesen werden/);
    globalThis.fetch = async () => Response.json({ error: "Konkreter Fehler" }, { status: 409 });
    await assert.rejects(request("/api/admin/analytics"), /Konkreter Fehler/);
    globalThis.fetch = async () => Response.json({ ok: true });
    assert.deepEqual(await request("/api/admin/analytics"), { ok: true });
  } finally {
    globalThis.fetch = original;
  }
});
