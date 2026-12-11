/** @import {ImageValue, SectionContent} from './types' */

/**
 * @param {string} name
 * @param {string} alt
 * @param {number} width
 * @param {number} height
 * @param {number} compactWidth
 * @returns {ImageValue}
 */
function exampleImage(name, alt, width, height, compactWidth) {
  const path = '/placeholders/visual-starter/' + name;
  return {
    src: path + '.webp',
    srcSet: `${path}-compact.webp ${compactWidth}w, ${path}.webp ${width}w`,
    width,
    height,
    alt,
    position: '50% 50%',
  };
}

export const starterArtwork = {
  workshop: exampleImage(
    'workshop',
    'Holzwerkbank mit Materialproben im Licht eines hohen Atelierfensters',
    1056,
    1320,
    608,
  ),
  architecture: exampleImage(
    'architecture',
    'Heller Treppenaufgang aus Naturstein neben einer Wand aus Holzlamellen',
    1536,
    1024,
    720,
  ),
  planning: exampleImage('planning', 'Zwei Personen betrachten Entwurfsskizzen an einem Tisch', 1536, 1024, 720),
  editorial: exampleImage(
    'editorial',
    'Offenes Fotobuch mit blauem Glasobjekt auf einer Terrazzo-Platte',
    1056,
    1320,
    608,
  ),
  creator: {
    ...exampleImage(
      'creator',
      'Person in grüner Jacke und Kopfhörern in einem blau beleuchteten Studio',
      1056,
      1320,
      608,
    ),
    position: /** @type {const} */ ('50% 0%'),
  },
  // Details with their own subject, so that a start page never needs the same picture twice.
  readingRoom: exampleImage(
    'reading-room',
    'Lesesaal mit Holztischen, Leselampen und hohen Fenstern zum Garten',
    1020,
    680,
    720,
  ),
  sketch: exampleImage('sketch', 'Ein Finger zeigt auf eine Grundrissskizze neben Stift und Notizbuch', 976, 680, 720),
  glass: exampleImage(
    'glass',
    'Blaues Glasobjekt und Bleistift auf einer Terrazzo-Platte neben einem offenen Buch',
    726,
    760,
    608,
  ),
  materials: exampleImage('materials', 'Regal mit Natursteinproben und Holzmodellen in einer Werkstatt', 726, 760, 608),
  // Neutral photographs from Unsplash (1.55), each with its own subject. Origin: project/design/visual-starter-assets.json.
  toolWall: exampleImage(
    'werkzeugwand',
    'Werkzeugwand einer Werkstatt mit Hobeln, Sägen, Zangen und Schraubendrehern in Holzhalterungen',
    1600,
    1066,
    720,
  ),
  pottery: exampleImage(
    'toepferscheibe',
    'Zwei Hände formen ein Tongefäß auf einer drehenden Töpferscheibe',
    1600,
    958,
    720,
  ),
  conversation: exampleImage(
    'gespraech',
    'Gespräch am Besprechungstisch: Eine Person erklärt mit beiden Händen, daneben ein aufgeklappter Laptop',
    1600,
    1066,
    720,
  ),
  teamWorkshop: exampleImage(
    'teamworkshop',
    'Team bei einem Workshop: Eine Frau ordnet Haftnotizen an der Wand, vier Personen arbeiten am Tisch mit',
    1600,
    1066,
    720,
  ),
  loft: exampleImage(
    'bueroloft',
    'Heller Besprechungsraum in einem Loft mit langem Holztisch, rosa Stühlen und großen Fenstern',
    1600,
    1068,
    720,
  ),
  windowDesk: exampleImage(
    'fensterplatz',
    'Arbeitsplatz an einer Fensterfront mit Laptop, hohen Hockern und einer großen Zimmerpflanze',
    1600,
    1066,
    720,
  ),
  lounge: exampleImage(
    'lounge',
    'Empfangsbereich mit hellen Sesseln, Sofa und Stehleuchte vor einer Fensterwand aus Holz',
    1600,
    1066,
    720,
  ),
  glassCorridor: exampleImage(
    'glasflur',
    'Flur mit gläsernen Trennwänden und schwarzen Rahmen in einem hellen Bürogebäude',
    1600,
    1068,
    720,
  ),
  facade: exampleImage('fassade', 'Gewellte Fassade aus hellen Metallbändern vor blauem Himmel', 1600, 1066, 720),
  house: exampleImage(
    'wohnhaus',
    'Modernes Wohnhaus mit großen Glasflächen und Holzverkleidung am Abend, davor ein alter Baum',
    1600,
    1066,
    720,
  ),
  forestPath: exampleImage('waldweg', 'Waldweg zwischen hohen Kiefern im warmen Morgenlicht', 1600, 1066, 720),
  poppies: {
    ...exampleImage('mohnfeld', 'Roter Mohn in einem Getreidefeld vor hellem Himmel', 1600, 1060, 720),
    position: /** @type {const} */ ('50% 100%'),
  },
  ceramics: {
    ...exampleImage(
      'keramik',
      'Drei helle Keramikvasen mit getrockneten Mohnkapseln vor dunkler Wand',
      1600,
      1066,
      720,
    ),
    position: /** @type {const} */ ('50% 100%'),
  },
  potting: exampleImage(
    'pflanzerde',
    'Pflanzschaufel mit Erde, eine Gartenschere und ein Topf auf einem Arbeitstisch',
    1600,
    1066,
    720,
  ),
  keyboard: exampleImage('tastatur', 'Hände tippen auf der Tastatur eines aufgeklappten Laptops', 1600, 1065, 720),
  sparks: exampleImage('funkenflug', 'Funkenflug beim Schleifen von Metall in einer Werkstatt', 1600, 1066, 720),
};

/** Details cut from a full motif. A page may show both, but never in the same section. */
export const artworkSources = {
  'reading-room': 'architecture',
  sketch: 'planning',
  glass: 'editorial',
  materials: 'workshop',
};

/**
 * @param {'showcase-hero' | 'scroll-story' | 'scene-sequence' | 'workflow-demo' | 'project-stage' | 'project-index' | 'editorial-index'} type
 * @returns {SectionContent}
 */
export function createStarterVisualContent(type) {
  if (type === 'showcase-hero')
    return {
      heading: 'Raum für Ihre Ideen.',
      text: 'Entdecken Sie unser Angebot und finden Sie den passenden Einstieg für Ihr Vorhaben.',
      image: { ...starterArtwork.workshop },
      caption: 'Beispielmotiv',
      primaryLabel: 'Leistungen ansehen',
      primaryHref: '/leistungen',
    };
  if (type === 'scene-sequence')
    return {
      heading: 'Von der Frage zum Entwurf.',
      text: 'Drei Stationen eines beispielhaften Projekts.',
      items: [
        {
          id: 'ausgangslage',
          title: 'Zuerst verstehen.',
          text: 'Wir sortieren die Ausgangslage und finden heraus, was sich im Alltag ändern soll.',
          image: { ...starterArtwork.planning },
        },
        {
          id: 'entwurf',
          title: 'Ideen greifbar machen.',
          text: 'Ein Entwurf zeigt, wie sich die Idee in der Praxis anfühlen kann.',
          image: { ...starterArtwork.editorial },
        },
        {
          id: 'entscheidung',
          title: 'Gemeinsam entscheiden.',
          text: 'Wir wählen eine Richtung und halten die nächsten Schritte fest.',
          image: { ...starterArtwork.architecture },
        },
      ],
    };
  if (type === 'workflow-demo')
    return {
      heading: 'Wie aus einer Anfrage ein Angebot wird.',
      text: 'In diesem fiktiven Beispiel bereitet das System einen Entwurf vor. Eine Person prüft und gibt ihn frei.',
      items: [
        {
          id: 'anfrage',
          title: 'Anfrage erhalten',
          meta: 'Eingang',
          text: 'Eine Kundin fragt nach einem Angebot. Der Vorgang sammelt ihren Terminwunsch und die Unterlagen an einem Ort.',
          image: { ...starterArtwork.planning },
        },
        {
          id: 'entwurf',
          title: 'Entwurf vorbereiten',
          meta: 'Automatisierung',
          text: 'Aus den Angaben entsteht ein Angebotsentwurf mit Leistungen und offenen Fragen.',
          image: { ...starterArtwork.workshop },
        },
        {
          id: 'freigabe',
          title: 'Angebot prüfen',
          meta: 'Persönliche Freigabe',
          text: 'Das Team prüft Umfang, Preis und Termin. Bei Bedarf ergänzt es fehlende Angaben.',
          image: { ...starterArtwork.editorial },
        },
        {
          id: 'versand',
          title: 'Angebot bereitstellen',
          meta: 'Ergebnis',
          text: 'Die Kundin erhält im Beispiel das freigegebene Angebot und einen Überblick über die nächsten Schritte.',
          image: { ...starterArtwork.architecture },
        },
      ],
    };
  if (type === 'scroll-story')
    return {
      heading: 'So arbeiten wir zusammen.',
      text: 'Ein Beispielablauf vom ersten Gespräch bis zur Umsetzung.',
      items: [
        {
          id: 'gespraech',
          title: 'Das Vorhaben verstehen',
          text: 'Im ersten Gespräch geht es um die Ausgangslage, die Ziele und die Fragen, die zuerst geklärt werden müssen.',
          image: { ...starterArtwork.planning },
        },
        {
          id: 'entwurf',
          title: 'Eine Richtung finden',
          text: 'Erste Entwürfe machen die Möglichkeiten greifbar. Gemeinsam lässt sich entscheiden, welche Richtung zum Vorhaben passt.',
          image: { ...starterArtwork.editorial },
        },
        {
          id: 'umsetzung',
          title: 'Die Details ausarbeiten',
          text: 'Aus dem abgestimmten Entwurf wird ein konkretes Ergebnis. Die Übergabe hält fest, wie es weitergeht.',
          image: { ...starterArtwork.architecture },
        },
      ],
    };
  if (type === 'editorial-index')
    return {
      heading: 'Angebote im Überblick.',
      text: 'Drei Beispiele, wie sich Leistungen und ihr Nutzen vorstellen lassen.',
      items: [
        {
          id: 'beratung',
          title: 'Beratung',
          text: 'Im Gespräch lässt sich klären, was bereits funktioniert und wo sich eine Veränderung lohnt.',
          image: { ...starterArtwork.planning },
        },
        {
          id: 'konzeption',
          title: 'Konzeption',
          text: 'Skizzen und Varianten machen unterschiedliche Möglichkeiten sichtbar, bevor eine Entscheidung fällt.',
          image: { ...starterArtwork.editorial },
        },
        {
          id: 'begleitung',
          title: 'Begleitung',
          text: 'Bei der Umsetzung hilft ein fester Ansprechpartner dabei, Entscheidungen und nächste Schritte im Blick zu behalten.',
          image: { ...starterArtwork.architecture },
        },
      ],
    };
  return {
    heading: type === 'project-index' ? 'Ausgewählte Arbeiten.' : 'Arbeiten im Detail.',
    text:
      type === 'project-index'
        ? 'Raumstudien, Materialproben und Publikationen aus Architektur, Handwerk und Gestaltung.'
        : 'Vom Zusammenspiel von Stein und Holz bis zur fertigen Bildstrecke.',
    items: [
      {
        id: 'raumstudie',
        title: 'Raumstudie',
        meta: 'Architektur',
        text: 'Licht, klare Linien und ein ruhiger Übergang zwischen Stein und Holz.',
        image: { ...starterArtwork.architecture },
      },
      {
        id: 'materialproben',
        title: 'Materialproben',
        meta: 'Handwerk',
        text: 'Holz, Papier und erste Muster machen eine Idee greifbar.',
        image: { ...starterArtwork.workshop },
      },
      {
        id: 'publikation',
        title: 'Publikation',
        meta: 'Editorial',
        text: 'Eine Bildstrecke, die Materialien und Details aus einer anderen Nähe zeigt.',
        image: { ...starterArtwork.editorial },
      },
    ],
  };
}

/**
 * Example topics for the topic search (1.55): eight situations in three categories, each with search terms and
 * synonyms, linking to the contact form with the topic as subject. Visibly marked as examples.
 * @returns {SectionContent}
 */
export function createTopicSearchContent() {
  /** @type {[string, string, string, string, string[]][]} */
  const topics = [
    [
      'standort',
      'Planen',
      'Standort bestimmen',
      'Wenn vieles gleichzeitig ansteht, ordnen wir Themen, Abhängigkeiten und Prioritäten.',
      ['Bestandsaufnahme', 'Überblick', 'Prioritäten'],
    ],
    [
      'kosten',
      'Entscheiden',
      'Kosten vergleichen',
      'Wir stellen Varianten mit Aufwand, Folgekosten und Risiken nebeneinander.',
      ['Preis', 'Budget', 'Angebote', 'Wirtschaftlichkeit'],
    ],
    [
      'investition',
      'Planen',
      'Investition planen',
      'Von der Anschaffung bis zum Zeitplan: was wann bezahlt und entschieden werden muss.',
      ['Anschaffung', 'Finanzierung', 'Zeitplan'],
    ],
    [
      'foerderung',
      'Planen',
      'Förderung prüfen',
      'Wir prüfen mit Ihnen, ob ein Förderprogramm in Frage kommt und was ein Antrag verlangt.',
      ['Zuschuss', 'Förderprogramm', 'Antrag'],
    ],
    [
      'nachfolge',
      'Entscheiden',
      'Nachfolge regeln',
      'Wer übernimmt, wann und zu welchen Bedingungen? Wir ordnen die Fragen und den Zeitrahmen.',
      ['Übergabe', 'Generationswechsel', 'Ruhestand'],
    ],
    [
      'ablaeufe',
      'Umsetzen',
      'Abläufe ordnen',
      'Zuständigkeiten, Übergaben und Werkzeuge so festlegen, dass der Alltag ruhiger läuft.',
      ['Prozesse', 'Organisation', 'Zuständigkeiten'],
    ],
    [
      'team',
      'Umsetzen',
      'Team aufbauen',
      'Rollen klären, Stellen beschreiben und neue Kolleginnen und Kollegen gut einarbeiten.',
      ['Personal', 'Einstellung', 'Rollen'],
    ],
    [
      'begleitung',
      'Umsetzen',
      'Vorhaben begleiten',
      'Wenn die Richtung steht, begleiten wir die Umsetzung in klaren Etappen mit festen Terminen.',
      ['Projekt', 'Umsetzung', 'Termine'],
    ],
  ];
  const icons = { Planen: 'Compass', Entscheiden: 'Scale', Umsetzen: 'Route' };
  return {
    subheading: 'Beispielthemen',
    heading: 'Wobei können wir helfen?',
    text: 'Suchen Sie nach Ihrem Anliegen oder wählen Sie einen Bereich. Jedes Thema führt direkt zur Anfrage.',
    primaryLabel: 'Anliegen schildern',
    primaryHref: '/kontakt',
    items: topics.map(([id, category, title, text, tags]) => ({
      id: 'thema-' + id,
      meta: category,
      title,
      text,
      tags,
      icon: icons[/** @type {keyof typeof icons} */ (category)],
      href: '/kontakt?thema=' + encodeURIComponent(title),
      label: 'Anfrage zu diesem Thema',
    })),
  };
}
