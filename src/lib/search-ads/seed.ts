import { additionalKeywords } from "./keywords";
import { campaignSchema, launchPlan } from "./model";
import type { Campaign, CampaignGroup, CampaignRecord } from "./model";
// Ads link to Sebastian's own domain. Drafts saved with the earlier Vercel address move to it when they load.
const origin = "https://sebmaschberger.com";
const previousOrigin = "https://sebmaschberger-coaching.vercel.app";
// Every promise in these ads is on the landing pages: 1:1 online coaching for men from 30, short check-ins, training at home,
// outdoors or in the gym, nutrition without counting calories, German and English, a free first call and the verified IFBB title.
const shared = [
  "Kostenloses Erstgespräch",
  "IFBB Elite Pro als Coach",
  "Für Männer ab 30",
  "Zu Hause, draußen, im Studio",
  "Online auf Deutsch & Englisch",
  "Fit für deinen Alltag",
];
function group(
  id: string,
  name: string,
  intent: string,
  route: string,
  path1: string,
  path2: string,
  terms: string,
  headlines: string[],
  descriptions: string[],
): CampaignGroup {
  return {
    id,
    name,
    intent,
    landing: origin + route,
    path1,
    path2,
    keywords: terms.split("|").map((term, index) => ({ term, match: index < 8 ? "Exact" : "Phrase" })),
    headlines: [...headlines, ...shared],
    descriptions,
  };
}
const groups: CampaignGroup[] = [
  group(
    "online-coaching",
    "01 | Online Fitness-Coaching",
    "Hohe Kaufabsicht für persönliche Online-Begleitung. Die ersten acht Keywords sind die meistgesuchten Formulierungen. Zielseite Coaching, danach das kostenlose Erstgespräch.",
    "/coaching",
    "online",
    "coaching",
    "online fitness coach|online fitness coaching|fitness coach online|fitness coaching online|online fitness coach männer|fitness coach für männer|1 zu 1 fitness coaching|online coach fitness und ernährung|online fitness coach buchen|fitness coaching online buchen|persönliches fitness coaching online|individuelles online fitness coaching|online coaching training und ernährung|online coaching für männer|fitness coach männer ab 30|online fitnesscoach|online fitness trainer|fitness betreuung online|online coach sport und ernährung|fitness coaching mit trainingsplan online|fitness coach mit check ins|online fitness coach für anfänger|online fitness coaching beratung|fitness coach erstgespräch|online fitness coach deutschland",
    [
      "Online Fitness-Coaching",
      "Dein Fitnesscoach online",
      "1:1 Coaching für Männer 30+",
      "Training und Ernährung 1:1",
      "Persönlich begleitet",
      "Mit kurzen Check-ins",
      "Ein Plan für deine Woche",
      "Für Einstieg und Neustart",
      "Erstgespräch jetzt anfragen",
    ],
    [
      "Ich begleite dich online mit Training, Ernährung und Erholung, die in deine Woche passen.",
      "Im kostenlosen Erstgespräch klären wir dein Ziel, deine Zeit und deinen Einstieg.",
      "Kurze Check-ins und regelmäßiges Feedback helfen dir, Woche für Woche dranzubleiben.",
      "Nach dem Erstgespräch bekommst du ein individuelles Angebot. Auf Deutsch oder Englisch.",
    ],
  ),
  group(
    "maenner-ab-30",
    "02 | Krafttraining ab 30",
    "Männer ab 30, die mit Begleitung kräftiger werden wollen. Nur Suchbegriffe mit Coach, Trainer oder Coaching, weil reine Ratgeber-Suchen selten anfragen.",
    "/coaching",
    "krafttraining",
    "ab-30",
    "krafttraining coach männer|fitness coaching männer ab 30|personal training männer ab 30|fitness coach ab 30|krafttraining coaching online|krafttraining trainer online|fitness coach männer ab 40|krafttraining männer ab 30 coach|krafttraining für männer online coach|krafttraining männer anfänger coaching|online krafttraining männer über 30|trainingsplan männer ab 30 coach|krafttraining 30 plus coaching|krafttraining 40 männer coach|fitness für männer über 40 coach|ab 30 muskeln aufbauen coaching|krafttraining beratung männer|fitness coaching über 30|krafttraining einsteiger 35 coach|wieder stärker werden männer coach|ganzkörpertraining männer online coach|krafttraining im alltag coach|kraft und beweglichkeit coaching|trainingsberatung ab 30|krafttraining zuhause coach männer",
    [
      "Krafttraining für Männer 30+",
      "Fitness-Coaching ab 30",
      "Wieder kräftiger im Alltag",
      "Übungen, die zu dir passen",
      "Kraft und Beweglichkeit",
      "Training in deinem Tempo",
      "Stärker werden ab 30",
      "Mit Plan und Feedback",
      "Starte da, wo du stehst",
    ],
    [
      "Ich helfe Männern ab 30, mit Krafttraining zu starten und eine feste Routine aufzubauen.",
      "Wir wählen Übungen für zu Hause, draußen oder das Studio, passend zu Zeit und Erfahrung.",
      "Kraft und Beweglichkeit für deinen Alltag. Plane deinen Einstieg im kostenlosen Gespräch.",
      "Du lernst die Übungen in deinem Tempo und bekommst regelmäßig Feedback zum Fortschritt.",
    ],
  ),
  group(
    "ernaehrung",
    "03 | Ernährung für Männer",
    "Ernährungscoaching ohne Kalorienzählen, mit Mahlzeiten für Arbeit, Schicht und Reisen. Zielseite Ernährung.",
    "/ernaehrung",
    "ernaehrung",
    "ohne-zaehlen",
    "ernährungscoaching online|ernährungsberatung online|ernährungscoach online|ernährungsberatung männer|ernährungscoach männer|ernährungscoaching männer|ernährungscoaching ohne kalorienzählen|online ernährungsberatung männer|ernährungsberatung männer ab 30|ernährungscoach buchen|ernährungsberatung für berufstätige|ernährungscoaching ohne tracking|ernährung ohne kalorien zählen coaching|ernährung umstellen mit coach|ernährungsberatung schichtarbeit|ernährung im alltag coach|persönliches ernährungscoaching online|ernährungscoach fitness männer|ernährungsberatung mit trainingsplan|ernährung und training coaching online|ernährungsberatung ohne verbote|essgewohnheiten ändern coach|meal prep coaching|ernährungsberatung unkompliziert online|ernährungscoaching kennenlernen",
    [
      "Ernährungscoaching online",
      "Ernährung ohne Kalorienzählen",
      "Ernährung ohne Dogmen",
      "Essen für volle Arbeitstage",
      "Mahlzeiten, die dir schmecken",
      "Auch bei Schichtarbeit",
      "Ernährungsberatung für Männer",
      "Einfach planen und einkaufen",
      "Flexibel bei Reisen",
    ],
    [
      "Wir finden Mahlzeiten, die dich satt machen, dir schmecken und an vollen Tagen klappen.",
      "Ohne starre Regeln: Wir planen Essen für Arbeit, Schichtdienst, Reisen und Restaurant.",
      "Du musst nicht kochen können. Erzähl mir im kostenlosen Erstgespräch von deiner Woche.",
      "Ich begleite dich mit einfachen Bausteinen für Einkauf und Mahlzeiten. Persönlich, online.",
    ],
  ),
  group(
    "wiedereinstieg",
    "04 | Wiedereinstieg ins Training",
    "Männer, die nach einer Sportpause wieder anfangen wollen. Sanfter Start mit wenigen Einheiten, die in die echte Woche passen.",
    "/coaching",
    "wiedereinstieg",
    "training",
    "wiedereinstieg krafttraining coach|wiedereinstieg fitness coaching|wieder mit sport anfangen coach|wiedereinstieg training coach|nach sportpause wieder trainieren coach|wieder ins training kommen coach|sport wieder anfangen coaching|wieder fit werden coach männer|fitness wiedereinstieg männer coach|fitness anfänger männer online coach|krafttraining einstieg coach männer|training wieder anfangen nach pause coach|trainingsplan für wiedereinstieg mit coach|wieder trainieren lernen männer ab 30|betreuter einstieg fitness training|krafttraining nach langer pause coaching|personal trainer für wiedereinstieg|fitness trainer für sportanfänger online|neu anfangen fitness coaching|einsteiger krafttraining beratung online|training von vorne anfangen coach|anfänger training betreuung zuhause|wiedereinstieg gym online trainer|schritt für schritt fitness anfangen coach|wieder in bewegung kommen coaching",
    [
      "Wieder in Bewegung kommen",
      "Wiedereinstieg ins Training",
      "Neustart nach der Sportpause",
      "Start mit deiner echten Woche",
      "Schritt für Schritt zurück",
      "Kurze Einheiten zum Start",
      "Zurück zu deiner Routine",
      "Training nach langer Pause",
      "Ohne Druck wieder anfangen",
    ],
    [
      "Nach einer Pause wieder trainieren? Wir starten mit kleinen Einheiten für deine Woche.",
      "Ein Spaziergang und ein paar vertraute Übungen können der Anfang sein. Ich begleite dich.",
      "Wir passen den Plan an, wenn ein Termin ausfällt oder der Einstieg zu viel ist.",
      "Erzähl mir im kostenlosen Erstgespräch, wo du anfangen möchtest und wie viel Zeit du hast.",
    ],
  ),
  group(
    "job-familie",
    "05 | Fit trotz Job und Familie",
    "Männer mit wenig Zeit. Die Anzeigen zeigen, dass der Plan sich nach Terminen, Familie und Trainingsort richtet.",
    "/coaching",
    "fit-im-alltag",
    "wenig-zeit",
    "fitness coaching wenig zeit|fitness coach berufstätige|training wenig zeit coach|fitness für berufstätige coach|fitness coach für väter|fit im alltag coaching|krafttraining berufstätige männer|fitness trotz job und familie|training job familie coaching|fit im alltag online coaching|training trotz wenig zeit coach|trainingsplanung wenig zeit mit coach|krafttraining mit familie und job coach|fitness coaching stressiger alltag|30 minuten krafttraining coaching|online coaching für volle wochen|fit bleiben im beruf coaching|training zuhause wenig zeit coach|fitness beratung beruf und familie|trainingsroutine schichtarbeit coach|fit werden trotz bürojob coaching|kurze workouts mit coach männer|fitnessplanung für vielbeschäftigte|online betreuung training flexibel job|bewegung im arbeitsalltag coach",
    [
      "Fit trotz Job und Familie",
      "Training mit wenig Zeit",
      "Fitness für Berufstätige",
      "Kurze Einheiten mit Plan",
      "Machbare Trainingswochen",
      "Bewegung in der Mittagspause",
      "Mehr Energie im Arbeitsalltag",
      "Dein Plan passt sich an",
      "Coaching für volle Wochen",
    ],
    [
      "Job, Familie und Termine gehören dazu. Ich helfe dir, Bewegung in deine Woche einzubauen.",
      "Wir finden Zeitfenster, die du wiederholen kannst: zu Hause, mittags oder im Studio.",
      "Fällt ein Termin aus, planen wir eine Alternative. Kurze Check-ins halten dich dran.",
      "Lerne mich im kostenlosen Erstgespräch kennen und erzähl mir, wie deine Woche aussieht.",
    ],
  ),
  group(
    "personal-training",
    "06 | Personal Training online",
    "Suchende nach einem Personal Trainer, die eine persönliche Begleitung ohne Anfahrt wollen. Die Anzeigen sagen klar, dass das Training online begleitet wird.",
    "/coaching",
    "personal",
    "training",
    "online personal trainer|personal trainer online|online personal training|personal training online|personal trainer online buchen|online personal trainer männer|personal trainer krafttraining online|personal trainer online deutschland|personal trainer für männer online|online personal training buchen|personal coach training online|personal trainer ernährung online|personal training mit trainingsplan online|personal trainer remote|personal trainer online männer ab 30|deutscher personal trainer online|personal training mit feedback|trainingscoach für männer 1 zu 1|individuelle trainingsbetreuung online|personal trainer online erstberatung|individuelles personal training online|personal trainer mit online betreuung|personal trainer online für anfänger|personal training für zuhause und studio online|online trainer krafttraining",
    [
      "Personal Training online",
      "Online Personal Trainer",
      "Dein Trainer, online 1:1",
      "Persönlicher Trainingsplan",
      "Feedback zu deinem Training",
      "Training ohne Anfahrt",
      "Übungen passend für dich",
      "Feste Ansprechperson",
      "Trainer mit Profi-Erfahrung",
    ],
    [
      "Ich begleite dich online beim Training zu Hause, draußen oder im Studio, mit Feedback.",
      "Wir sprechen über dein Ziel, deine Zeit und Erfahrung. Das Erstgespräch ist kostenlos.",
      "Du bekommst eine feste Ansprechperson für Training, Ernährung und Erholung.",
      "IFBB Elite Pro seit 2018. Heute begleite ich Einsteiger und Wiedereinsteiger ab 30.",
    ],
  ),
];
const previousDomainNote = "Wird eine eigene Domain verbunden, alle Zielseiten und Sitelinks auf sie umstellen.";
const domainNote =
  "Zielseiten und Sitelinks verweisen auf sebmaschberger.com. Aktiviere die Anzeigen erst, wenn dort diese Website erscheint.";
const previousStart =
  "25 € pro Tag als editierbarer Vorschlag. Zuerst die Gruppen mit der stärksten Buchungsabsicht beobachten. Kampagne in Google Ads pausiert importieren.";
const start =
  "10 € pro Tag zum Start. Die Startauswahl enthält Online Fitness-Coaching und Personal Training online mit je acht genau passenden Keywords. Lade Keywords und Anzeigen der Startauswahl als CSV, importiere sie pausiert und aktiviere sie nach deiner Prüfung.";
export const urlSuffix = "utm_source=google&utm_medium=cpc&utm_campaign=suche-erstgespraech";
const draft: Campaign = {
  name: "Sebastian | Suche DE | Erstgespräch",
  locations: "Deutschland · Präsenz: Personen, die sich dort aufhalten",
  language: "Deutsch",
  dailyBudget: 10,
  objective: "Anfragen und gebuchte Termine für das kostenlose Erstgespräch auf /kontakt",
  bid: "Klicks maximieren mit Höchst-CPC-Limit aus dem Keyword-Planer. Auf Conversions maximieren erst umstellen, wenn Google Ads Anfragen zählt, etwa 15 in 30 Tagen.",
  setup: [
    "Kampagnentyp Suche. Nur Google-Suche: Displaynetzwerk und Suchnetzwerk-Partner ausschalten. Standort Deutschland mit der Option „Präsenz“. Sprache Deutsch.",
    start,
    "Unter Termine echte freie Zeitfenster für das Erstgespräch eintragen und abgelaufene Beispieltermine löschen. Ohne freie Termine sehen Besucher auf /kontakt nur das Nachrichtenformular.",
    "Finales URL-Suffix auf Kampagnenebene: " +
      urlSuffix +
      ". Damit zeigt die Statistik im CMS Besuche und Anfragen aus der Kampagne, wenn Besucher der Statistik zustimmen.",
    "Die Website sendet keine Conversions an Google Ads. Bewerte die Kampagne deshalb zuerst über Anfragen und Termine im CMS. Für Gebote auf Conversions braucht es ein Google-Ads-Conversion-Tag mit eigener Einwilligung im Cookie-Banner.",
    "Zielseiten öffnen und jede Anzeige auf dem Smartphone gegenlesen. Budget, Standort und Sprache in Google Ads bestätigen. " +
      domainNote,
    "Nach dem Start einmal pro Woche den Bericht „Suchbegriffe“ prüfen und unpassende Begriffe als Ausschlüsse ergänzen. Weitere Gruppen aus dem Pool erst aktivieren, wenn die Anfragen passen. Suchvolumen und Gebote vorher im Keyword-Planer prüfen.",
  ].join("\n\n"),
  groups,
  negative:
    "jobs|stellenangebot|ausbildung|studium|fernstudium|lizenz|lizenzerwerb|trainerschein|zertifikat|gehalt|praktikum|vollzeit stelle|coach werden|trainer werden|krankenkasse|frauen|schwangerschaft|rückbildung|in der nähe|in meiner nähe|app|apps|kostenlos|gratis|download|pdf|youtube|kostenloser trainingsplan|gym mitgliedschaft|geräte kaufen|hanteln kaufen|gebraucht kaufen|supplemente bestellen|proteinpulver kaufen|anabolika|steroide|wettkampf vorbereiten|wettkampfvorbereitung|bodybuilding wettkampf|ems training|physiotherapie|krankengymnastik|rehabilitation|kalorienrechner"
      .split("|")
      .map(term => ({ term, match: "Phrase" })),
  sitelinks: [
    {
      title: "Erstgespräch anfragen",
      line1: "Das erste Gespräch ist kostenlos",
      line2: "Erzähl mir von deiner Woche",
      landing: origin + "/kontakt",
    },
    {
      title: "So läuft das Coaching",
      line1: "Kennenlernen, Plan, Dranbleiben",
      line2: "Mit kurzen Check-ins",
      landing: origin + "/coaching",
    },
    {
      title: "Ernährung ohne Zählen",
      line1: "Mahlzeiten für volle Tage",
      line2: "Auch bei Schicht und Reisen",
      landing: origin + "/ernaehrung",
    },
    {
      title: "Über Sebastian",
      line1: "IFBB Elite Pro seit 2018",
      line2: "Heute Coach für Männer ab 30",
      landing: origin + "/ueber-sebastian",
    },
    {
      title: "Wochenplan ausprobieren",
      line1: "Beispielwochen mit wenig Zeit",
      line2: "Direkt im Browser planen",
      landing: origin + "/wochenplan",
    },
    {
      title: "Tipps im Journal",
      line1: "Training, Essen und Alltag",
      line2: "Zum Nachlesen vor dem Gespräch",
      landing: origin + "/journal",
    },
  ],
  callouts: [
    "1:1 Begleitung",
    "Für Männer ab 30",
    "Erstgespräch kostenlos",
    "IFBB Elite Pro seit 2018",
    "Kurze Check-ins",
    "Ohne Kalorienzählen",
    "Zu Hause oder im Studio",
    "Auf Deutsch und Englisch",
  ],
};

function additionalFor(id: string): CampaignGroup["keywords"] {
  const terms = additionalKeywords[id as keyof typeof additionalKeywords];
  return terms
    ? terms
        .trim()
        .split("\n")
        .map((term, index) => ({ term, match: index < 35 ? "Exact" : "Phrase" }))
    : [];
}
export function seedCampaign() {
  return campaignSchema.parse({
    ...draft,
    launch: launchPlan(draft),
    groups: draft.groups.map(group => ({
      ...group,
      keywords: [...group.keywords, ...additionalFor(group.id)],
    })),
  });
}

function onOwnDomain(record: CampaignRecord): CampaignRecord {
  const move = (url: string) =>
    url === previousOrigin || url.startsWith(previousOrigin + "/") ? origin + url.slice(previousOrigin.length) : url;
  const { campaign } = record;
  const moved =
    campaign.groups.some(group => move(group.landing) !== group.landing) ||
    campaign.sitelinks.some(link => move(link.landing) !== link.landing) ||
    campaign.setup.includes(previousDomainNote);
  if (!moved) return record;
  return {
    ...record,
    campaign: {
      ...campaign,
      groups: campaign.groups.map(group => ({ ...group, landing: move(group.landing) })),
      sitelinks: campaign.sitelinks.map(link => ({ ...link, landing: move(link.landing) })),
      setup: campaign.setup.replace(previousDomainNote, domainNote),
    },
  };
}

export function updateEarlierDraft(saved: CampaignRecord): CampaignRecord {
  const record = onOwnDomain(saved);
  const { campaign } = record;
  if (campaign.launch) return record;
  const key = (term: string) => term.trim().toLowerCase().replace(/\s+/gu, " ");
  const used = new Set(campaign.groups.flatMap(group => group.keywords.map(keyword => key(keyword.term))));
  const expanded = campaign.groups.map(group => {
    const original = groups.find(row => row.id === group.id)?.keywords;
    if (
      !original ||
      original.length !== group.keywords.length ||
      original.some(
        (entry, index) => entry.term !== group.keywords[index].term || entry.match !== group.keywords[index].match,
      )
    )
      return group;
    const additions = additionalFor(group.id).filter(entry => {
      const name = key(entry.term);
      if (used.has(name)) return false;
      used.add(name);
      return true;
    });
    return { ...group, keywords: [...group.keywords, ...additions] };
  });
  return {
    revision: record.revision + 1,
    status: "draft",
    approvedAt: null,
    campaign: {
      ...campaign,
      groups: expanded,
      launch: launchPlan(campaign),
      dailyBudget: draft.dailyBudget,
      setup: campaign.setup.replace(previousStart, start),
    },
  };
}
