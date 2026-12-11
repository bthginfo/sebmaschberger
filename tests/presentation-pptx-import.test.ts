import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadPptxImport, type PptModel, type PptSlide } from "./helpers/pptx-import-engine";
import { pptxTitleFromZip } from "../src/lib/presentations/pptx-title";

// PowerPoint import of the Presentation Studio on real-world decks: the default Office template (4:3, German), a
// 16:9 corporate master with footer, page numbers and logos (English), a deck saved by LibreOffice Impress and a deck
// built only from text boxes and shapes. The fixtures were made with python-pptx (and LibreOffice for lo-verein);
// <deck>.expect.json holds per slide the layouts that are right ("best") and those that are still fine ("ok").
// The dialog itself (previews, reasons, choosing another layout) is checked in the browser by npm run presentation:verify.

const FIXTURES = path.join(process.cwd(), "tests/fixtures/pptx-import");
const engine = loadPptxImport();
type Expect = { best: string[]; ok: string[]; why: string }[];
const decks = new Map<string, Promise<PptModel[]>>();
function deck(name: string) {
  if (!decks.has(name)) {
    const bytes = readFileSync(path.join(FIXTURES, `${name}.pptx`));
    decks.set(name, engine.parsePptx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
  }
  return decks.get(name)!;
}
const expectOf = (name: string): Expect => JSON.parse(readFileSync(path.join(FIXTURES, `${name}.expect.json`), "utf8"));
const best = (model: PptModel) => engine.convertPptSlide(model, model.rank[0].layout);
const NAMES = ["de-office", "en-corporate", "lo-verein", "de-holdout", "en-photos"];

test("every slide of the fixture decks gets a fitting layout as the first suggestion", async () => {
  for (const name of NAMES) {
    const models = await deck(name);
    const expect = expectOf(name);
    assert.equal(models.length, expect.length, `${name}: slide count`);
    for (const model of models) {
      const top = model.rank[0];
      assert.ok(
        expect[model.index].best.includes(top.layout),
        `${name} ${model.index + 1} (${expect[model.index].why}): ${top.layout} – ${top.why}; expected ${expect[model.index].best.join("/")}`,
      );
      assert.ok(top.why.trim(), `${name} ${model.index + 1}: a reason`);
      for (const layout of model.rank.slice(0, 4).map(item => item.layout))
        assert.ok(
          engine.PPT_TARGETS.includes(layout),
          `${name} ${model.index + 1}: ${layout} is offered in the dialog`,
        );
    }
  }
});

test("photos stay on the slide however PowerPoint stores them (picture, placeholder, shape fill, group, AlternateContent, background)", async () => {
  // en-photos: one portrait per slide, each stored differently; the suggested layout must carry it as an image.
  for (const model of await deck("en-photos")) {
    const { slide, assets } = best(model);
    assert.equal(Object.keys(assets).length, 1, `slide ${model.index + 1} (${slide.layout}): photo carried over`);
    assert.match(JSON.stringify(slide), /asset:ppt/, `slide ${model.index + 1}: the slide shows the photo`);
  }
});

test("nothing gets lost: every text of a slide is on the imported slide or in its notes", async () => {
  // (The label „Quelle:“ is dropped on purpose: the source has its own field.)
  const words = (text: string) =>
    new Set(
      text
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(word => word.length >= 3),
    );
  for (const name of NAMES) {
    for (const model of await deck(name)) {
      const { slide, more } = best(model);
      const strings = (value: unknown): string[] =>
        typeof value === "string"
          ? [value]
          : value && typeof value === "object"
            ? Object.values(value).flatMap(strings)
            : [];
      const kept = words(strings([slide, ...(more ?? [])]).join(" "));
      const source = [
        ...(model as unknown as { blocks: { text: string; chrome: boolean }[] }).blocks
          .filter(block => !block.chrome)
          .map(block => block.text.replace(/^(?:quellen?|sources?)\s*:/i, "")),
        ...(model.table ?? []).flat(),
      ].join(" ");
      // A SWOT slide brings its own four headings; on a checklist the status words („in progress“) are the state.
      const implied =
        slide.layout === "swot"
          ? /^(?:stärken|schwächen|chancen|risiken|strengths|weaknesses|opportunities|threats)$/
          : slide.layout === "checklist"
            ? /^(?:done|open|progress|risk|erledigt|offen|arbeit)$/
            : /^$/;
      const missing = [...words(source)].filter(word => !kept.has(word) && !implied.test(word));
      assert.deepEqual(missing, [], `${name} ${model.index + 1} (${slide.layout})`);
    }
  }
});

test("title, chapter and closing slides keep their parts in the right fields", async () => {
  const office = await deck("de-office");
  const corporate = await deck("en-corporate");
  // „Occasion · date“ is the eyebrow, not a second headline line as large as the title.
  assert.deepEqual(best(office[0]).slide, {
    layout: "title",
    eyebrow: "Vertrieb und Service · Bereichsleitung · 14. Oktober 2026",
    title: "Quartalsbericht Q3 2026",
    notes: "Begrüßung. Heute geht es um das dritte Quartal und den Ausblick auf 2027.",
  });
  // The text of a section header is the chapter's lead.
  assert.equal(best(office[2]).slide.lead, "Was im dritten Quartal passiert ist");
  assert.equal(best(corporate[2]).slide.lead, "Status after six months");
  // „Questions? Get in touch:“ leads into the contacts; a web address is a contact too.
  const closing = best(corporate[23]).slide;
  assert.equal(closing.lead, "Questions? Get in touch:");
  assert.deepEqual(closing.contacts, [
    { title: "jane.doe@northwind.example" },
    { title: "+44 20 7946 0000" },
    { title: "northwind.example/atlas" },
  ]);
  // „mail · phone“ in one line are two contacts.
  assert.deepEqual(best(office[24]).slide.contacts, [
    { title: "anna.berger@beispiel.de" },
    { title: "+49 89 1234 5678" },
  ]);
});

test("lists, comparisons and numbered rows keep their structure", async () => {
  const office = await deck("de-office");
  const corporate = await deck("en-corporate");
  // Bullets inherited from the master: three short bullets stay three items (not one wrapped line).
  const compare = best(office[5]).slide;
  assert.equal(compare.layout, "compare");
  assert.equal((compare.rightitems as unknown[]).length, 3);
  // Two variants with pros and cons: neutral text columns first (compare would cross out option A, options would tick
  // its drawbacks); as options there is no invented recommendation.
  assert.deepEqual(
    Array.from(corporate[4].rank.slice(0, 2), item => item.layout),
    ["textcols", "options"],
  );
  assert.equal(engine.convertPptSlide(corporate[4], "options").slide.highlight, undefined);
  // Priced packages are options with the price as value.
  assert.deepEqual(
    (best((await deck("de-holdout"))[11]).slide.items as { title: string; value: string }[]).map(item => [
      item.title,
      item.value,
    ]),
    [
      ["Basis", "29 € / Monat"],
      ["Plus", "59 € / Monat"],
      ["Premium", "99 € / Monat"],
    ],
  );
  // Numbered sentences are points, not an agenda.
  assert.equal(best(corporate[18]).slide.layout, "bullets");
  // Long text with sub-points keeps them as a list in the text page.
  assert.match(String(best(office[4]).slide.body), /\n- Besonders betroffen/);
  // Status words become the checklist state.
  assert.deepEqual(
    (best(corporate[17]).slide.items as { state: string; text?: string }[]).map(item => [item.state, item.text]),
    [
      ["done", undefined],
      ["next", undefined],
      ["open", undefined],
      ["risk", undefined],
    ],
  );
});

test("timelines, people, pictures, quotes and numbers come over in order and complete", async () => {
  const office = await deck("de-office");
  const corporate = await deck("en-corporate");
  // Labels above and below the axis: read left to right, each with its date.
  assert.deepEqual(
    (best(office[16]).slide.items as { date: string }[]).map(item => item.date),
    ["Q1 2027", "Q2 2027", "Q3 2027", "Q4 2027", "2028"],
  );
  // A photo that fills the slide: its caption is the title, not the name of the chapter before.
  assert.deepEqual(
    [best(office[12]).slide.title, best(office[12]).slide.lead],
    ["Ein Jahr, ein Team", "Kick-off im Werk Süd, März 2026"],
  );
  // Portraits left of name and role.
  const team = best(corporate[12]).slide.items as { name: string; role: string; image?: string }[];
  assert.equal(team.length, 6);
  assert.ok(team.every(person => person.image?.startsWith("asset:") && person.role));
  // A row of product photos stays a row of pictures.
  const gallery = best(corporate[20]).slide;
  assert.equal(gallery.layout, "sequence");
  assert.equal((gallery.items as { image?: string }[]).filter(item => item.image).length, 3);
  // Name in bold, role below.
  assert.deepEqual(
    [best(corporate[9]).slide.name, best(corporate[9]).slide.role],
    ["Sarah Collins", "Head of Planning, Site Rotterdam"],
  );
  // Four long values: tiles in two columns, with the source.
  const kpi = best(office[15]).slide;
  assert.equal(kpi.columns, 2);
  assert.equal(kpi.source, "Controlling, Stand 30.09.2026");
});

test("large tables continue on further slides, hidden slides stay hidden, notes stay notes", async () => {
  const office = await deck("de-office");
  const table = best(office[7]);
  assert.equal(table.more?.length, 1);
  const rows = [table.slide, ...(table.more ?? [])].flatMap(slide =>
    (slide.items as { title: string }[]).map(item => item.title),
  );
  assert.equal(rows.length, 11);
  assert.equal(rows.at(-1), "Summe");
  assert.match(String(table.more?.[0].title), /\(2\/2\)$/);
  assert.equal(office[23].hidden, true);
  assert.equal((await deck("en-corporate"))[22].hidden, true);
  assert.equal(office[18].notes, "Jede Phase endet mit einer Entscheidung im Lenkungskreis.");
  assert.match(String((best(office[18]).slide as PptSlide).notes), /Lenkungskreis/);
});

test("the CMS names a new presentation after the first slide of the PowerPoint", () => {
  const title = (name: string) => pptxTitleFromZip(new Uint8Array(readFileSync(path.join(FIXTURES, `${name}.pptx`))));
  assert.equal(title("de-office"), "Quartalsbericht Q3 2026");
  assert.equal(title("en-corporate"), "Project Atlas");
  assert.equal(title("lo-verein"), "Mitgliederversammlung 2026");
  // No title placeholder and only the program's default document title: the file name is used instead.
  assert.equal(title("de-holdout"), "");
});
