import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import content from "./fixtures/starter-content.json";
import { settingsSchema, websiteSchema } from "../src/lib/validation";
import { publishIssues } from "../src/lib/publish-check";
import { createSection } from "../src/lib/section-library";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import type { BlogPost, WebsiteContent } from "../src/lib/types";

test("limits of the settings are explained in plain German", () => {
  const settings = {
    smtp: {
      enabled: false,
      host: "",
      port: 465,
      secure: true,
      user: "",
      from: "a@example.org",
      to: "a@example.org",
      password: "",
    },
    retentionDays: 2,
    onboardingComplete: false,
    siteUrl: "https://example.org",
    storageRegion: "fra1",
    databaseRegion: "fra1",
  };
  const message = (value: unknown) =>
    settingsSchema.safeParse(value).error?.issues.find(issue => issue.path.includes("retentionDays"))?.message;
  assert.equal(message(settings), "Bitte mindestens 7 angeben.");
  assert.equal(message({ ...settings, retentionDays: 5000 }), "Bitte höchstens 3650 angeben.");
  const source = readFileSync("src/components/admin/site-settings.tsx", "utf8");
  assert.match(
    source,
    /local\.retentionDays < 7 \|\| local\.retentionDays > 3650\)\s+throw new Error\("Bitte wählen Sie für die Aufbewahrung der Anfragen 7 bis 3650 Tage\."\)/,
  );
  assert.match(
    source,
    /data-help="password-form"\s+noValidate/,
    "the password form shows its own messages instead of the browser's bubble",
  );
  for (const text of [
    "Bitte wählen Sie für die Aufbewahrung der Anfragen 7 bis 3650 Tage.",
    "Bitte geben Sie Ihr aktuelles Passwort ein.",
    "„{page}“, Abschnitt „{section}“: Bitte ergänzen Sie Text oder blenden Sie den Abschnitt aus.",
  ])
    assert.ok(Object.hasOwn(adminCoreEnglish, text), text);
});

test("a new post that starts with a paragraph without heading can be published, an empty one cannot", () => {
  const site = websiteSchema.parse(content) as WebsiteContent;
  site.config.blog = { ...site.config.blog!, enabled: true };
  const paragraph = createSection("richtext");
  paragraph.name = "Textabsatz";
  paragraph.content = { heading: "", text: "Ein erster Absatz." };
  const post: BlogPost = {
    id: "neu",
    slug: "neu",
    title: "Neu",
    excerpt: "",
    author: "",
    date: "2026-12-01",
    updatedAt: "2026-12-01T10:00:00.000Z",
    status: "published",
    sections: [paragraph],
    seo: { title: "", description: "" },
  };
  assert.deepEqual(
    publishIssues({ ...site, posts: [post] }).filter(issue => issue.includes("Neu")),
    [],
  );
  paragraph.content.text = "";
  assert.deepEqual(
    publishIssues({ ...site, posts: [post] }).filter(issue => issue.includes("Neu")),
    ["„Neu“, Abschnitt „Textabsatz“: Bitte ergänzen Sie Text oder blenden Sie den Abschnitt aus."],
  );
});
