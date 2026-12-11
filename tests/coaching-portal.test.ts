import test from "node:test";
import assert from "node:assert/strict";
import { appleRows } from "../src/lib/coaching-portal/apple";
import { addDays, daysBetween, emptyPlan, visiblePlan } from "../src/lib/coaching-portal/model";
import { seedCampaign, updateEarlierDraft } from "../src/lib/search-ads/seed";
import { adsRows, blockingNegative, campaignSchema, keywordRows, launchSubset } from "../src/lib/search-ads/model";
import content from "../src/data/content.json";

test("Apple Health import selects a daily step source and merges overlapping asleep intervals", () => {
  const rows = appleRows(
    [
      "<HealthData>",
      '<Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch" unit="count" value="5000" startDate="2026-10-24 10:00:00 +0200" endDate="2026-10-24 11:00:00 +0200"/>',
      '<Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" value="4300" startDate="2026-10-24 10:00:00 +0200" endDate="2026-10-24 11:00:00 +0200"/>',
      '<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="A" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-10-24 09:00:00 +0200" endDate="2026-10-24 10:00:00 +0200"/>',
      '<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="B" value="HKCategoryValueSleepAnalysisAsleep" startDate="2026-10-24 09:30:00 +0200" endDate="2026-10-24 10:30:00 +0200"/>',
      "</HealthData>",
    ].join(""),
    "2026-10-25",
  );
  assert.deepEqual(rows, [{ date: "2026-10-24", steps: 5000, sleep: 90 }]);
  assert.equal(addDays("2026-10-24", 2), "2026-10-26");
  assert.equal(daysBetween("2026-10-24", "2026-10-26"), 2);
});

test("the client projection removes disabled plan content", () => {
  const item = {
    id: "d22a072b-2549-4358-9743-ce45ac820cfd",
    day: 1,
    kind: "resource" as const,
    title: "Private",
    text: "test",
    at: "",
    minutes: 0,
    media: "",
    exercises: [],
    recipe: null,
    questions: [],
  };
  const plan = emptyPlan("2026-10-25");
  plan.features.resource = false;
  plan.items = [item];
  assert.equal(visiblePlan(plan).items.length, 0);
  assert.equal(plan.items.length, 1);
});

test("the Search campaign has 100 distinct keywords per group, a 10 euro budget and complete responsive ads", () => {
  const campaign = seedCampaign();
  assert.equal(campaign.groups.length, 6);
  assert.ok(campaign.groups.every(group => group.keywords.length === 100));
  assert.equal(campaign.dailyBudget, 10);
  assert.ok(campaign.groups.every(group => group.headlines.length === 15 && group.descriptions.length === 4));
  assert.equal(keywordRows(campaign).length, 601 + campaign.negative.length);
  assert.equal(adsRows(campaign).length, 7);
  const launch = launchSubset(campaign);
  assert.deepEqual(
    launch.groups.map(group => group.id),
    ["online-coaching", "personal-training"],
  );
  assert.ok(
    launch.groups.every(
      group => group.keywords.length === 8 && group.keywords.every(keyword => keyword.match === "Exact"),
    ),
  );
  assert.equal(keywordRows(launch).length, 17 + campaign.negative.length);
  assert.equal(adsRows(launch).length, 3);
  const edited = structuredClone(campaign);
  edited.groups[0].headlines[0] = "a".repeat(31);
  assert.equal(campaignSchema.safeParse(edited).success, false);
});

test("the revised Search draft expands unchanged groups and preserves custom edits", () => {
  const { launch: _, ...campaign } = seedCampaign();
  campaign.dailyBudget = 25;
  campaign.groups = campaign.groups.map(group => ({ ...group, keywords: group.keywords.slice(0, 25) }));
  campaign.groups[0].keywords[0].term = "persönliches coaching vor der arbeit";
  const next = updateEarlierDraft({ campaign, revision: 2, status: "approved", approvedAt: "2026-11-20T10:00:00Z" });
  assert.equal(next.revision, 3);
  assert.equal(next.status, "draft");
  assert.equal(next.campaign.dailyBudget, 10);
  assert.equal(next.campaign.groups[0].keywords.length, 25);
  assert.equal(next.campaign.groups[0].keywords[0].term, "persönliches coaching vor der arbeit");
  assert.ok(next.campaign.groups.slice(1).every(group => group.keywords.length === 100));
  assert.equal(updateEarlierDraft(next), next);
});

test("no exclusion blocks a keyword of the campaign, and the planner rejects one that would", () => {
  const campaign = seedCampaign();
  for (const group of campaign.groups)
    for (const keyword of group.keywords)
      assert.equal(blockingNegative(campaign.negative, keyword.term), undefined, keyword.term);
  assert.equal(
    blockingNegative([{ term: "coach werden", match: "Phrase" }], "online fitness coach werden")?.term,
    "coach werden",
  );
  assert.equal(blockingNegative([{ term: "coach werden", match: "Phrase" }], "wieder fit werden coach"), undefined);
  assert.equal(blockingNegative([{ term: "fitness coach", match: "Exact" }], "fitness coach online"), undefined);
  const edited = structuredClone(campaign);
  edited.negative.push({ term: "online fitness", match: "Phrase" });
  const result = campaignSchema.safeParse(edited);
  assert.equal(result.success, false);
  assert.match(result.error?.issues[0].message ?? "", /Ausschluss „online fitness“ blockiert/u);
});

test("ads and keywords only promise what the landing pages offer and link to published pages", () => {
  const campaign = seedCampaign();
  const pages = new Set(content.pages.map(page => "/" + page.slug));
  const landings = [...campaign.groups.map(group => group.landing), ...campaign.sitelinks.map(link => link.landing)];
  for (const landing of landings) assert.ok(pages.has(new URL(landing).pathname), landing);
  const copy = campaign.groups.flatMap(group => [
    ...group.keywords.map(keyword => keyword.term),
    ...group.headlines,
    ...group.descriptions,
  ]);
  assert.deepEqual(
    copy.filter(text => /video|chat|\bapps?\b|telefon|rezept|garantie/iu.test(text)),
    [],
  );
  assert.ok(
    campaign.groups.every(
      group =>
        group.headlines.includes("Kostenloses Erstgespräch") && group.headlines.includes("IFBB Elite Pro als Coach"),
    ),
  );
  assert.ok(campaign.setup.includes("Displaynetzwerk und Suchnetzwerk-Partner ausschalten"));
  assert.ok(campaign.setup.includes("utm_source=google&utm_medium=cpc"));
});

test("every ad and sitelink points to sebmaschberger.com, and drafts saved with the Vercel address move there", () => {
  const campaign = seedCampaign();
  const landings = [...campaign.groups.map(group => group.landing), ...campaign.sitelinks.map(link => link.landing)];
  assert.ok(
    landings.every(landing => new URL(landing).origin === "https://sebmaschberger.com"),
    landings.join(" "),
  );
  assert.doesNotMatch(JSON.stringify(campaign), /vercel\.app/u);
  const old = structuredClone(campaign);
  old.groups[0].landing = "https://sebmaschberger-coaching.vercel.app/coaching";
  old.sitelinks[0].landing = "https://sebmaschberger-coaching.vercel.app/kontakt";
  old.setup = old.setup.replace(
    /Zielseiten und Sitelinks verweisen auf sebmaschberger\.com\. Aktiviere die Anzeigen erst, wenn dort diese Website erscheint\./u,
    "Wird eine eigene Domain verbunden, alle Zielseiten und Sitelinks auf sie umstellen.",
  );
  const saved = { campaign: old, revision: 4, status: "approved" as const, approvedAt: "2026-12-04T10:00:00Z" };
  const loaded = updateEarlierDraft(saved);
  assert.equal(loaded.campaign.groups[0].landing, "https://sebmaschberger.com/coaching");
  assert.equal(loaded.campaign.sitelinks[0].landing, "https://sebmaschberger.com/kontakt");
  assert.match(loaded.campaign.setup, /Aktiviere die Anzeigen erst, wenn dort diese Website erscheint/u);
  assert.equal(loaded.revision, 4);
  assert.equal(updateEarlierDraft(loaded), loaded);
  assert.equal(campaignSchema.safeParse(loaded.campaign).success, true);
});
