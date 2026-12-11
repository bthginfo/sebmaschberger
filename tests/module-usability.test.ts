import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adminCoreEnglish } from "../src/lib/admin-i18n/core.en";
import { adminModuleEnglish } from "../src/lib/admin-i18n/modules.en";
import { appointmentWallTime } from "../src/lib/consultations/format";
import { campaignInput, defaultDesign } from "../src/lib/newsletter/model";
import {
  emptyReservationSettings,
  reservationSettingsProblems,
  type ReservationSettings,
} from "../src/lib/reservations/model";
import { reservationsSchema } from "../src/lib/reservations/schema";
import { resolveWallTime } from "../src/lib/social/publishing/time";

const source = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const english = (message: string) => adminCoreEnglish[message] ?? adminModuleEnglish[message];
/** The rules of the last block that starts with `opening`, e.g. the touch media query at the end of a stylesheet. */
const lastBlock = (css: string, opening: string) => css.slice(css.lastIndexOf(opening));

const settings: ReservationSettings = {
  ...emptyReservationSettings,
  tables: [{ id: "window", name: "Fenster 1", capacity: 2, active: true }],
  windows: [{ id: "fri", day: "fri", start: "17:30", end: "22:00", duration: 90 }],
  closures: [{ id: "holiday", from: "2027-08-02", to: "2027-08-15", name: "Sommerpause" }],
};

test("the public reservation form reads the published tables and windows, not the public snapshot without them", () => {
  // The public snapshot keeps only { enabled } of the reservation module (tests/hospitality.test.ts), so a route that
  // reads it finds no table and offers no time.
  const route = source("app/api/reservations/route.ts");
  assert.doesNotMatch(route, /publishedContent|modules\?\.reservations/);
  assert.match(route, /source === "cache" \? \(\(await cachedReservationSettings\(\)\) \?\? undefined\)/);
  const server = source("lib/server/reservations.ts");
  const cached = server.slice(server.indexOf("export const cachedReservationSettings"));
  assert.match(
    server,
    /publishedReservationSettings\(\)[\s\S]*?await getPublishedConfig\(\)\)\.modules\?\.reservations/,
  );
  assert.match(cached, /^export const cachedReservationSettings = unstable_cache\(/);
  // Publishing expires the tag, so guests see new tables and windows without a database read per visit.
  assert.match(cached.slice(0, cached.indexOf(");")), /tags: \["ws-published"\]/);
});

test("reservation settings name each problem by entry and field, and agree with the schema that saves them", () => {
  assert.deepEqual(reservationSettingsProblems(emptyReservationSettings), []);
  assert.deepEqual(reservationSettingsProblems(settings), []);
  const broken: [string, ReservationSettings, string, string | undefined, string][] = [
    ["a cleared number", { ...settings, interval: Number.NaN }, "rules", undefined, "interval"],
    ["a notice above the limit", { ...settings, minNotice: 1441 }, "rules", undefined, "minNotice"],
    [
      "a table without a name",
      { ...settings, tables: [{ ...settings.tables[0], name: " " }] },
      "tables",
      "window",
      "name",
    ],
    [
      "a table without seats",
      { ...settings, tables: [{ ...settings.tables[0], capacity: 0 }] },
      "tables",
      "window",
      "capacity",
    ],
    [
      "a window without an end",
      { ...settings, windows: [{ ...settings.windows[0], end: "" }] },
      "windows",
      "fri",
      "end",
    ],
    [
      "a visit longer than its window",
      { ...settings, windows: [{ ...settings.windows[0], end: "18:00" }] },
      "windows",
      "fri",
      "end",
    ],
    [
      "two windows at the same time",
      {
        ...settings,
        windows: [settings.windows[0], { ...settings.windows[0], id: "again", start: "21:00", end: "23:30" }],
      },
      "windows",
      "again",
      "start",
    ],
    [
      "a closure that ends before it starts",
      { ...settings, closures: [{ ...settings.closures[0], to: "2027-08-01" }] },
      "closures",
      "holiday",
      "to",
    ],
    ["an unknown time zone", { ...settings, timeZone: "Berlin" }, "rules", undefined, "timeZone"],
  ];
  for (const [name, value, section, id, field] of broken) {
    const problems = reservationSettingsProblems(value);
    assert(
      problems.some(problem => problem.section === section && problem.id === id && problem.field === field),
      `${name}: ${JSON.stringify(problems)}`,
    );
    assert.equal(reservationsSchema.safeParse({ enabled: true, settings: value }).success, false, name);
    for (const problem of problems) assert(english(problem.message), `English text for "${problem.message}"`);
  }
  assert.equal(reservationsSchema.safeParse({ enabled: true, settings }).success, true);
});

test("the reservation settings mark the field, say what is wrong below it and hold the save until it is corrected", () => {
  const form = source("components/admin/reservation-settings.tsx");
  assert.match(form, /reservationSettingsProblems\(/);
  assert.match(form, /"aria-invalid": true/);
  assert.match(form, /"aria-describedby":/);
  assert.match(form, /className="cms-hospitality-problem"[\s\S]{0,120}t\(/);
  assert.match(form, /inputMode="numeric"/);
  const manager = source("components/admin/reservations-manager.tsx");
  assert.match(
    manager,
    /settingsProblems[\s\S]*?setSaveBlocked\(true\)[\s\S]*?\[aria-invalid="true"\][\s\S]*?\.focus\(\)/,
  );
  assert.match(manager, /<HospitalityDraftActions \{\.\.\.guardedActions\} \/>/);
  // A decision removes the pressed button: the entry takes the focus, "Zurück" returns it to the opening button.
  assert.match(manager, /finally \{\s*refocus\.current = \{ id: booking\.id \};/);
  assert.match(manager, /refocus\.current = \{ id: booking\.id, opener: true \};\s*setActionTarget\(undefined\)/);
  assert.match(manager, /data-reservation=\{booking\.id\}\s*tabIndex=\{-1\}/);
  assert.match(manager, /\(opener \?\? entry\)\?\.focus\(/);
  assert.match(source("styles/hospitality-admin.css"), /\.cms-hospitality-problem \{[^}]*color:/);
  assert.match(
    lastBlock(source("styles/hospitality-admin.css"), "@media (max-width: 820px), (pointer: coarse)"),
    /\.cms-reservation-entry-main \.cms-text-link \{\s*min-height: 44px/,
  );
  assert(english("Bitte korrigieren Sie die markierten Angaben. Danach lässt sich der Entwurf speichern."));
  // A category without a name still has a label in the "move to category" menu.
  assert.match(
    source("components/admin/restaurant-menu-manager.tsx"),
    /\{entry\.name \|\| t\("Unbenannte Kategorie"\)\}/,
  );
});

test("slot times are written and read as Berlin wall-clock time, also around the clock changes", () => {
  assert.equal(appointmentWallTime("2027-01-15T09:00:00Z"), "2027-01-15T10:00");
  assert.equal(appointmentWallTime("2027-07-01T10:30:00Z"), "2027-07-01T12:30");
  assert.equal(appointmentWallTime(Date.parse("2027-03-28T01:00:00Z")), "2027-03-28T03:00");
  // Putting a removed slot back sends its wall-clock time: the server resolves it to the same instant.
  for (const instant of ["2027-03-15T08:00:00.000Z", "2027-03-28T07:00:00.000Z", "2027-10-31T12:15:00.000Z"]) {
    const matches = resolveWallTime(appointmentWallTime(instant), "Europe/Berlin");
    assert.deepEqual(
      matches.map(match => new Date(match.instant).toISOString()),
      [instant],
    );
  }
});

test("the appointment manager reports next to the action, keeps the focus and lets a removed slot return", () => {
  const manager = source("components/admin/appointments-manager.tsx");
  assert.match(manager, /type="datetime-local"[\s\S]{0,120}min=\{appointmentWallTime\(/);
  assert.match(manager, /aria-errormessage=\{problem\?\.place === "form" \? problemId : undefined\}/);
  assert.match(manager, /role="alert"[\s\S]{0,80}translate\(problem\.text\)/);
  assert.match(manager, /problem\?\.place === "slots" && <Notice tone="error">\{translate\(problem\.text\)\}/);
  assert.match(manager, /problem\?\.place === "bookings" && <Notice tone="error">\{translate\(problem\.text\)\}/);
  assert.match(manager, /setRemoved\(slot\)/);
  assert.match(manager, /ref=\{undoButton\}[\s\S]{0,400}t\("Rückgängig", "Undo"\)/);
  assert.match(manager, /timeInput\.current\?\.focus\(/);
  for (const message of [
    "Wählen Sie eine eindeutige Uhrzeit in der Zukunft.",
    "Es können bis zu 180 kommende Termine freigegeben werden.",
    "Dieses Zeitfenster überschneidet sich mit einem anderen Termin.",
    "Dieser Termin ist bereits gebucht.",
    "Aktivieren Sie zuerst die Terminbuchung.",
  ]) {
    assert.match(
      source("lib/consultations/service.ts") + source("app/api/admin/consultations/route.ts"),
      new RegExp(message.replace(/[.?]/g, "\\$&")),
    );
    assert(english(message), `English text for "${message}"`);
  }
});

test("guests keep their appointment unless they confirm, and the consent link looks like a link", () => {
  const widget = source("components/site/appointment-booking.tsx");
  assert.match(widget, /response\.json\(\)\.catch\(\(\) => \(\{\}\)\)/);
  const keep = widget.indexOf("Termin behalten"),
    confirm = widget.indexOf("Absage bestätigen");
  assert(keep > 0 && keep < confirm, "the harmless choice takes the place of the button that was just pressed");
  const css = source("components/site/appointment-booking.module.css");
  assert.match(css, /\.form \.agreement a \{[^}]*text-decoration: underline/);
  assert.match(css, /@media \(pointer: coarse\) \{\s*\.form \.agreement \{[^}]*min-height: 44px/);
});

test("newsletter links say which addresses work, in both workspace languages", () => {
  const draft = {
    id: "0d7c7a0e-51a5-4c0e-9d5c-2f5f0c0e6a01",
    revision: 0,
    subject: "Neues aus dem Haus",
    preview: "",
    design: defaultDesign,
    blocks: [
      {
        id: "0d7c7a0e-51a5-4c0e-9d5c-2f5f0c0e6a02",
        type: "button" as const,
        label: "Mehr lesen",
        href: "www.example.test",
      },
    ],
    groupIds: [],
    tagLinks: false,
  };
  const result = campaignInput.safeParse(draft);
  assert.equal(result.success, false);
  const message = result.error!.issues[0].message;
  assert.match(message, /https:\/\/.*Schrägstrich/);
  assert(english(message));
  for (const href of ["https://example.test/angebot", "/kontakt", ""])
    assert.equal(campaignInput.safeParse({ ...draft, blocks: [{ ...draft.blocks[0], href }] }).success, true, href);
});

test("the newsletter panel keeps messages in view, the focus in place and a removed block within reach", () => {
  const panel = source("lib/workspace/newsletter-panel.ts");
  // Every change redraws the panel; the focus returns to the same control, or to where the action points.
  assert.match(panel, /const held = inDialog \? dialogOpener : focusKey\(active\);/);
  assert.match(panel, /root\.replaceChildren\(heading,[^;]*;\s*if \(held \|\| focusAfter\) restoreFocus\(held\);/);
  assert.match(panel, /opened\.el\.addEventListener\("close",[\s\S]{0,220}restoreFocus\(dialogOpener\)/);
  assert.doesNotMatch(panel, /const \{ el, body \} = dialog\(root,/);
  assert.match(panel, /removedBlock = \{ block: draft!\.blocks\[index\], index \};/);
  assert.match(panel, /t\("Entfernten Block wiederherstellen"\)[\s\S]{0,200}splice\(position, 0, removed\)/);
  assert.match(panel, /badge\(t\(subscriberLabels\[person\.status\]\)\)/);
  assert.match(panel, /button\(t\("Erneut versuchen"\), start, true\)/);
  assert.match(panel, /function changed\(\) \{[\s\S]{0,260}\.cm-notice\.cm-error"\)\?\.remove\(\)/);
  const css = source("lib/workspace/newsletter.css");
  assert.match(css, /\.nl-workspace > \.cm-notice \{[^}]*position: sticky;[^}]*top: 72px/);
  const touch = lastBlock(css, "@media (max-width: 780px), (pointer: coarse)");
  assert.match(touch, /\.nl-workspace \.cm-button,[^}]*min-height: 44px/);
  assert.match(touch, /\.nl-workspace textarea \{\s*font-size: 16px/);
  assert.match(touch, /> summary \{\s*min-height: 44px/);
  assert.match(
    lastBlock(source("lib/workspace/newsletter-showcase.css"), "@media (max-width: 620px)"),
    /\.nl-showcase-options select \{[^}]*font-size: 16px/,
  );
});

test("the English workspace has a text for what the modules report", () => {
  for (const message of [
    "Eintrag ausblenden",
    "Neuer Eintrag",
    "E-Mail senden",
    "Entfernten Block wiederherstellen",
    "Das Reservierungsmodul ist nicht eingerichtet.",
    "Die IDs müssen eindeutig sein.",
    "Kategorien, Einträge und Preise benötigen eindeutige IDs.",
    "Die Karte kann bis zu 500 Einträge enthalten.",
    "Die Antwort konnte nicht gelesen werden. Bitte laden Sie die Seite neu.",
    "Jeder Inhaltsblock braucht eine eigene Kennung.",
  ])
    assert(english(message), `English text for "${message}"`);
  // What the reservation list and the newsletter report after an action. Texts for guests and subscribers are shown
  // on the public site in its own language and are not part of the workspace dictionaries.
  const reported = (path: string, from: string, to?: string) => {
    const text = source(path);
    const part = text.slice(text.indexOf(from), to ? text.indexOf(to) : undefined);
    return [...part.matchAll(/(?:AppError|NewsletterError|fail|conflict)\(\s*"([^"]+)"/g)].map(match => match[1]);
  };
  const decisions = reported("lib/server/reservations.ts", "export async function decideBooking");
  assert(decisions.length >= 5, "the decisions of the reservation list report their problems");
  for (const message of decisions) assert(english(message), `English text for "${message}"`);
});

test("club workspace, member area and mailbox give touch controls the height of a finger", () => {
  const admin = lastBlock(
    source("components/club/admin/club-admin.module.css"),
    "@media (max-width: 570px), (pointer: coarse)",
  );
  assert.match(admin, /\.button,[^}]*min-height: 44px/);
  assert.match(admin, /\.iconButton,[^}]*width: 44px;\s*min-height: 44px/);
  assert.match(admin, /\.mobileSection select \{\s*font-size: 16px/);
  assert.match(admin, /\.search > input,/);
  // The touch area of the language buttons grows without changing the header height the sticky menu relies on.
  assert.match(admin, /\.languageSwitch > button::after \{[^}]*position: absolute;\s*inset: -5px 0/);
  const appearance = source("components/club/admin/club-appearance-panel.module.css");
  const appearanceTouch = appearance.slice(appearance.indexOf("@media (max-width: 570px), (pointer: coarse)"));
  assert.match(appearanceTouch, /\.move button,\s*\.switch \{\s*width: 44px;\s*min-height: 44px/);
  assert.match(appearanceTouch, /\.copyFields :is\(input, textarea\) \{\s*min-height: 44px;\s*font-size: 16px/);
  const member = lastBlock(source("components/club/member/member.css"), "@media (max-width: 640px), (pointer: coarse)");
  assert.match(member, /\.club-member-text-button,\s*\.club-member-auth-foot a \{\s*min-height: 44px/);
  assert.match(member, /\.club-member-icon-button,[^}]*width: 44px;\s*min-height: 44px/);
  const mailbox = lastBlock(
    source("components/club/messages/club-messages.module.css"),
    "@media (max-width: 600px), (pointer: coarse)",
  );
  assert.match(mailbox, /\.folders button,[^}]*min-height: 44px/);
});
