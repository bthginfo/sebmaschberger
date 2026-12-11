import { createStarterVisualContent, starterArtwork } from '../../src/lib/starter-visuals.mjs';
import { closingCopy, examplePosts, exampleTeam, homeSections } from './starter-home.mjs';

const profileDesigns = {
  services: {
    theme: { primary: '#203329', accent: '#e5efa4', background: '#f4f2e9', radius: 24 },
    headingTypeface: 'archivo',
    image: 'workshop',
    layout: 'split',
    heroDesign: { theme: 'soft' },
    intro:
      'Wir klären zuerst, was Sie brauchen. Dann planen wir die Arbeit mit Ihnen und bleiben bis zur Übergabe erreichbar.',
    feature: 'project-stage',
    featureDesign: { theme: 'light', imageSide: 'right' },
    proof: [
      ['UserRound', 'Feste Ansprechperson'],
      ['FileText', 'Schriftliches Angebot'],
      ['MapPin', 'Vor Ort oder per Video'],
    ],
    liveStatus: true,
  },
  portfolio: {
    theme: { primary: '#17252f', accent: '#f2c591', background: '#f3f1ea', radius: 18 },
    headingTypeface: 'space-grotesk',
    image: 'architecture',
    layout: 'panorama',
    intro: 'Ich zeige ausgewählte Arbeiten und die Entscheidungen hinter Material, Form und Bild.',
    proof: [
      ['Building2', 'Raum'],
      ['Camera', 'Bild'],
      ['BookOpen', 'Publikation'],
    ],
    feature: 'project-stage',
    featureDesign: { theme: 'light', imageSide: 'left' },
  },
  consulting: {
    theme: { primary: '#25294b', accent: '#d6d9ff', background: '#f0f1f8', radius: 24 },
    headingTypeface: 'fraunces',
    image: 'planning',
    layout: 'split',
    heroDesign: { theme: 'soft', imageSide: 'left' },
    intro:
      'Wir sortieren mit Ihnen die Ausgangslage, machen Optionen vergleichbar und halten fest, womit Sie beginnen können.',
    proof: [
      ['CalendarCheck2', 'Erstgespräch mit Terminvorschlag'],
      ['Scale', 'Festpreis oder Tagessatz'],
      ['FileCheck2', 'Schriftliche Zusammenfassung'],
    ],
    liveStatus: true,
    feature: 'scene-sequence',
    featureDesign: { theme: 'dark', width: 'full' },
  },
  editorial: {
    theme: { primary: '#322a36', accent: '#f0cf85', background: '#f8f4eb', radius: 10 },
    headingTypeface: 'cormorant-garamond',
    image: 'editorial',
    layout: 'portrait',
    intro: 'Wir schreiben über Räume, Material und die Menschen, die daraus etwas machen.',
    feature: 'project-stage',
    featureDesign: { theme: 'dark', imageSide: 'right' },
  },
  creator: {
    image: 'creator',
    intro: 'Hier findest du meine neuesten Inhalte und siehst, wie du mit mir zusammenarbeiten kannst.',
  },
};

// Each inner page opens with its own picture, and every profile with its own set, so that the four start designs do
// not look alike. A detail never opens a page whose sections show the motif it was cut from.
// Each of the 16 photographs belongs to one profile (services: house, keyboard, tool wall, sparks; consulting:
// conversation, team workshop, loft, glass corridor; portfolio: lounge, poppies, facade, ceramics; editorial: pottery,
// potting, window desk, forest path); the four original motifs and their details are shared.
const innerPageMotifs = {
  services: { leistungen: 'materials', 'ueber-uns': 'toolWall', projekte: 'house' },
  consulting: { leistungen: 'glassCorridor', 'ueber-uns': 'loft', projekte: 'teamWorkshop' },
  portfolio: { leistungen: 'sketch', 'ueber-uns': 'materials', projekte: 'facade' },
  editorial: { leistungen: 'pottery', 'ueber-uns': 'windowDesk', projekte: 'forestPath' },
};

const innerPageIntros = {
  leistungen: [
    'Was wir für Sie übernehmen.',
    'Vom ersten Gespräch bis zur Übergabe stimmen wir mit Ihnen ab, welche Leistungen zu Ihrem Vorhaben passen.',
  ],
  'ueber-uns': [
    'So arbeiten wir.',
    'Uns interessiert, wie sich eine Idee im Alltag bewährt. Deshalb sprechen wir früh über die Details, die später den Unterschied machen.',
  ],
  team: [
    'Wer an Ihrem Vorhaben arbeitet.',
    'Wir klären zu Beginn, wer Ihr Ansprechpartner ist und wer welche Aufgabe übernimmt.',
  ],
  projekte: [
    'Arbeiten im Detail.',
    'Schauen Sie sich an, wie aus einer Ausgangslage ein Entwurf und daraus eine konkrete Lösung wird.',
  ],
  ablauf: [
    'Vom Gespräch zur Übergabe.',
    'Sie wissen bei jedem Schritt, was entschieden ist und welche Fragen wir als Nächstes gemeinsam klären.',
  ],
  kontakt: [
    'Erzählen Sie uns, was Sie vorhaben.',
    'Schreiben Sie uns, worum es geht und wann Sie starten möchten. Wir besprechen mit Ihnen, was als Erstes sinnvoll ist.',
  ],
};

function visualSection(id, type, name, design) {
  return { id, type, name, visible: true, design, content: createStarterVisualContent(type) };
}

export function applyStarterLayout(content, profile, aesthetic = 'standard') {
  const selected = profileDesigns[profile];
  const home = content.pages.find(page => page.slug === '');
  const hero = home.sections.find(section => section.id === 'home-hero');
  const contact = home.sections.find(section => section.id === 'home-cta');

  Object.assign(content.config.theme, selected.theme);
  if (profile !== 'creator') {
    content.config.theme.presentation = profile;
    content.config.theme.font = 'manrope';
    content.config.designVariant = 1;
  }
  const photoAtlas = aesthetic === 'photo-atlas';
  if (photoAtlas) {
    Object.assign(content.config.theme, {
      aesthetic,
      primary: '#242925',
      accent: '#d3dfbe',
      background: '#f8f7f2',
      radius: 4,
      font: 'dm-sans',
    });
  }
  const headingTypeface = photoAtlas ? 'dm-sans' : selected.headingTypeface;
  const type = headingTypeface && aesthetic !== 'liquid-glass' ? { headingTypeface } : {};
  const design = {
    ...hero.design,
    ...type,
    radius: content.config.theme.radius,
    spacing: 'compact',
    animation: 'reveal',
  };
  const look = (overrides = {}) => ({ ...design, ...overrides });
  const cta = {
    ...contact,
    design: { ...design, theme: 'accent' },
    content: { ...contact.content, ...closingCopy(profile), primaryHref: '/kontakt' },
  };
  const cover = {
    ...hero,
    type: profile === 'creator' ? 'creator-hero' : 'showcase-hero',
    name: profile === 'creator' ? 'Creator · Auftakt' : 'Bildbühne',
    design: {
      ...design,
      heroLayout: selected.layout,
      ...selected.heroDesign,
      ...(photoAtlas ? { heroLayout: 'split', imageSide: 'left', theme: 'light' } : {}),
      ...(profile === 'portfolio' && aesthetic === 'standard' ? { radius: 0 } : {}),
    },
    content: {
      ...hero.content,
      text: selected.intro,
      image: { ...starterArtwork[selected.image] },
      ...(photoAtlas ? {} : { caption: 'Beispielmotiv' }),
      // Short proof points below the main action and, where availability matters, the opening status on the picture.
      ...(selected.proof
        ? {
            items: selected.proof.map(([icon, title], index) => ({
              id: `hero-proof-${index + 1}`,
              icon,
              title,
              text: '',
            })),
          }
        : {}),
      ...(selected.liveStatus ? { liveStatus: true } : {}),
    },
  };

  if (profile === 'creator') {
    Object.assign(cover.content, {
      primaryLabel: 'Inhalte entdecken',
      primaryHref: '#inhalte',
      secondaryLabel: 'Media Kit',
      secondaryHref: '/media-kit',
    });
    home.sections = [cover, cta];
    return;
  }

  const story = selected.feature !== 'project-stage';
  const featureName =
    selected.feature === 'scene-sequence' ? 'Szenenwechsel beim Scrollen' : story ? 'Fotogeschichte' : 'Projektgalerie';
  const feature = visualSection(story ? 'home-story' : 'home-project-stage', selected.feature, featureName, {
    ...design,
    spacing: 'normal',
    ...selected.featureDesign,
  });
  if (profile === 'services') {
    Object.assign(cover.content, { secondaryLabel: 'So arbeiten wir', secondaryHref: '#home-process' });
  }
  if (profile === 'portfolio') {
    Object.assign(cover.content, { primaryLabel: 'Arbeiten ansehen', primaryHref: '#home-project-stage' });
    // The panorama above shows the staircase; the selected works each bring a subject of their own.
    feature.content.items = [
      {
        id: 'fassadenstudie',
        meta: 'Beispiel · Raum',
        title: 'Fassadenstudie',
        image: { ...starterArtwork.facade },
        text: 'Licht, Linie und Wiederholung: Wie eine gewellte Hülle ein Gebäude ruhig wirken lässt.',
      },
      {
        id: 'keramikserie',
        meta: 'Beispiel · Objekt',
        title: 'Keramikserie',
        image: { ...starterArtwork.ceramics },
        text: 'Drei Gefäße, eine Glasur: Muster machen Form und Oberfläche greifbar, bevor die Serie entsteht.',
      },
      {
        id: 'materialbibliothek',
        meta: 'Beispiel · Material',
        title: 'Materialbibliothek',
        image: { ...starterArtwork.materials },
        text: 'Steine, Hölzer und Modelle im Regal: eine Sammlung, aus der Entwürfe ihre Oberflächen wählen.',
      },
    ];
    feature.content.heading = 'Ausgewählte Arbeiten.';
    feature.content.text = 'Drei Beispielprojekte aus Raum, Objekt und Material.';
  }
  if (profile === 'consulting') {
    Object.assign(cover.content, { primaryLabel: 'Ablauf kennenlernen', primaryHref: '#home-story' });
    Object.assign(feature.content, { primaryLabel: 'Ablauf ansehen', primaryHref: '/ablauf' });
    // The entrance shows the planning table; the scenes follow the conversation, the workshop and the decision.
    const scenes = [starterArtwork.conversation, starterArtwork.teamWorkshop, starterArtwork.loft];
    feature.content.items = feature.content.items.map((item, index) => ({ ...item, image: { ...scenes[index] } }));
  }
  if (profile === 'editorial') {
    Object.assign(cover.content, { primaryLabel: 'Zum Magazin', primaryHref: '/' + content.config.blog.slug });
    feature.content.heading = 'Drei Themen für den Anfang.';
    feature.content.text = 'Beispielbilder für Geschichten über Handwerk, Garten und Räume.';
    // The magazine above shows the staircase, the workbench and the sketches; the topics bring their own subjects.
    feature.content.items = [
      {
        id: 'handwerk',
        meta: 'Thema · Handwerk',
        title: 'An der Drehscheibe',
        image: { ...starterArtwork.pottery },
        text: 'Hände, Ton und Tempo: wie aus einem Klumpen ein Gefäß wird.',
      },
      {
        id: 'garten',
        meta: 'Thema · Garten',
        title: 'Erde und Werkzeug',
        image: { ...starterArtwork.potting },
        text: 'Was Pflanzen brauchen und welches Werkzeug sich über Jahre bewährt.',
      },
      {
        id: 'arbeitsraum',
        meta: 'Thema · Räume',
        title: 'Ein Platz am Fenster',
        image: { ...starterArtwork.windowDesk },
        text: 'Wie Licht, Pflanzen und wenige Möbel einen Arbeitsplatz ruhig machen.',
      },
    ];
    content.posts = [...(content.posts ?? []), ...examplePosts()];
  }

  home.sections = homeSections(profile, {
    config: content.config,
    cover,
    cta,
    feature,
    look,
    blogSlug: content.config.blog.slug,
  });

  for (const page of content.pages) {
    if (page === home) continue;
    const lead = page.sections[0];
    if (lead?.type !== 'hero') continue;
    const motif = innerPageMotifs[profile]?.[page.slug];
    lead.type = 'showcase-hero';
    lead.design = {
      ...lead.design,
      ...type,
      radius: design.radius,
      animation: 'reveal',
      spacing: 'compact',
      heroLayout: page.slug === 'projekte' ? 'panorama' : 'split',
      imageSide: page.slug === 'ueber-uns' ? 'left' : 'right',
    };
    lead.content.image = motif ? { ...starterArtwork[motif] } : undefined;
    lead.content.caption = motif ? 'Beispielmotiv' : undefined;
    if (Object.hasOwn(innerPageIntros, page.slug)) {
      const [heading, text] = innerPageIntros[page.slug];
      Object.assign(lead.content, { heading, text });
    }

    if (page.slug === 'projekte') {
      const gallery = visualSection(
        'projects-gallery',
        profile === 'portfolio' ? 'project-index' : 'project-stage',
        profile === 'portfolio' ? 'Filterbare Projektübersicht' : 'Projektgalerie',
        { ...design, spacing: 'normal', theme: 'dark', imageSide: 'left', columns: 2 },
      );
      page.sections.splice(1, 1, gallery);
    }
    if (page.slug === 'leistungen' && (profile === 'services' || profile === 'consulting')) {
      const directory = visualSection('services-cards', 'editorial-index', 'Themenverzeichnis', {
        ...design,
        spacing: 'normal',
        theme: 'soft',
      });
      if (profile === 'services') {
        directory.type = 'services';
        directory.name = 'Leistungen';
        const icons = ['MessagesSquare', 'Layers', 'Compass'];
        directory.content.items = directory.content.items.map((item, index) => ({ ...item, icon: icons[index] }));
      }
      page.sections.splice(1, 1, directory);
    }
    if (page.slug === 'team' && profile === 'consulting') {
      // The face row on the start page shows the people of this page.
      const people = page.sections.find(section => section.type === 'team');
      if (people) people.content.items = exampleTeam();
    }
    if (page.slug === 'ablauf') {
      const workflow = profile === 'consulting';
      const timeline = visualSection(
        'process-steps',
        workflow ? 'workflow-demo' : 'scroll-story',
        workflow ? 'Animierter Ablauf' : 'Fotogeschichte',
        { ...design, spacing: 'normal', theme: workflow ? 'soft' : 'dark', imageSide: 'left' },
      );
      // The consulting start page opens with the planning table, so the process page starts in the workshop.
      if (workflow) {
        const [first, second] = timeline.content.items;
        [first.image, second.image] = [second.image, first.image];
      }
      page.sections.splice(1, 1, timeline);
    }
  }

  // Headings share the profile's typeface on every page, also in the sections a profile leaves as they were.
  if (type.headingTypeface)
    for (const page of content.pages)
      for (const section of page.sections)
        if (section.design && !section.design.headingTypeface) section.design = { ...section.design, ...type };
}
