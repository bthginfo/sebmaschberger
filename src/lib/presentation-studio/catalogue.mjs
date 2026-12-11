/* Template catalogue: the library of slide templates as one Markdown section of the AI guide.
   The build writes it from kit/library/*.json; the engine, the AI helper in the guide and the server read it back,
   so every template exists once in the offline file (readable for people and assistants, parsed on first use).
   No DOM, no Node APIs: the build strips the export keywords when it bundles this file into the engine. */

export const CATALOGUE_START = '<!-- kn:catalogue -->';
export const CATALOGUE_END = '<!-- /kn:catalogue -->';

const FENCE = '```';
const usageLines = text =>
  String(text || '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

/** Markdown of all categories: `## Name · English {#theme}`, then per template heading, usage, English and script. */
export function renderCatalogue(categories) {
  const out = [CATALOGUE_START, ''];
  for (const category of categories) {
    out.push(`## ${category.category} · ${category.categoryEn} {#${category.theme}}`, '');
    for (const item of category.templates) {
      if (/`/.test(item.id) || /\n/.test(item.title) || /\n/.test(item.titleEn))
        throw new Error(`Template ${item.id}: id or title not on one line`);
      if (new RegExp(`^${FENCE}`, 'm').test(item.script))
        throw new Error(`Template ${item.id}: script contains a code fence`);
      out.push(`### \`${item.id}\` · ${item.title}`, '');
      out.push(`Layout \`${item.layout}\`.`, ...usageLines(item.usage), '');
      out.push(`*English:* ${item.titleEn}`, ...usageLines(item.usageEn), '');
      out.push(`${FENCE}text`, item.script.replace(/\s+$/, ''), FENCE, '');
    }
  }
  out.push(CATALOGUE_END);
  return out.join('\n');
}

/** Options that give a template its look (columns, drop cap, highlight …): named in the overview line, so an assistant
    without the script can still build the same slide from the layout fields. */
const LOOK_KEYS = [
  'visual',
  'columns',
  'headline',
  'dropcap',
  'numbered',
  'rows',
  'terms',
  'align',
  'frame',
  'side',
  'loop',
  'record',
  'highlight',
  'badge',
  'target',
  'today',
  'current',
  'core',
  'center',
  'aside',
  'band',
  'result',
  'kpis',
  'dots',
  'image',
  'icon',
  'bleed',
  'float',
  'mode',
];
const SHOWN_VALUE = /^(yes|no|side|none|left|center|browser|orbit|image|rings|light|\d)$/;
function lookOf(script) {
  const found = new Map();
  for (const line of String(script || '').split(/\r?\n/)) {
    const match = line.match(/^([a-z]+):\s*(.*)$/);
    if (match && LOOK_KEYS.includes(match[1]) && !found.has(match[1])) found.set(match[1], match[2].trim());
  }
  return LOOK_KEYS.filter(key => found.has(key)).map(key =>
    SHOWN_VALUE.test(found.get(key)) ? `${key}: ${found.get(key)}` : key,
  );
}

/** Short overview (one line per template: id, layout with its look, when to use it) for the guides. */
export function renderOverview(categories, lang = 'de') {
  const en = lang === 'en';
  const out = [];
  for (const category of categories) {
    out.push(`### ${en ? category.categoryEn : category.category}`);
    for (const item of category.templates) {
      const when = usageLines(en ? item.usageEn || item.usage : item.usage)[0] || '';
      out.push(
        `- \`${item.id}\` (${[item.layout, ...lookOf(item.script)].join(' · ')}) – ${when.replace(/^(WANN|WHEN):\s*/, '')}`,
      );
    }
    out.push('');
  }
  return out.join('\n').trim();
}

/** All templates as a section for the short guide that every assistant reads (studio prompt „Mit KI“). */
export function renderTemplateDirectory(categories, lang = 'de') {
  const count = categories.reduce((sum, category) => sum + category.templates.length, 0);
  const intro =
    lang === 'en'
      ? [
          `## Templates – all ${count}`,
          '',
          'One line each: id, layout with the options that give the template its look, and when to use it. For every content slide pick the matching template first, use its layout with these options and write your own content – templates only hold sample data. Across the deck, use different templates.',
        ]
      : [
          `## Vorlagen – alle ${count}`,
          '',
          'Je Zeile: Kennung, Layout mit den Optionen, die den Look der Vorlage ausmachen, und wofür. Wähle für jede Inhaltsfolie zuerst die passende Vorlage, nimm ihr Layout mit diesen Optionen und schreibe eigene Inhalte – Vorlagen enthalten nur Beispieldaten. Über die Präsentation hinweg verschiedene Vorlagen wählen.',
        ];
  return [...intro, '', renderOverview(categories, lang)].join('\n');
}

/** Reads the catalogue back: [{ id, layout, theme, category, categoryEn, title, titleEn, usage, usageEn, script }]. */
export function parseCatalogue(markdown) {
  const text = String(markdown || '').replace(/\r\n?/g, '\n');
  // The catalogue is the last section of the guide; earlier mentions of the markers (e.g. in code samples) do not count.
  const start = text.lastIndexOf(CATALOGUE_START);
  const end = text.lastIndexOf(CATALOGUE_END);
  if (start < 0 || end < start) return [];
  const lines = text.slice(start + CATALOGUE_START.length, end).split('\n');
  const slides = [];
  let category = null;
  let i = 0;
  const blankRun = () => {
    while (i < lines.length && !lines[i].trim()) i += 1;
  };
  const block = () => {
    const taken = [];
    while (i < lines.length && lines[i].trim()) taken.push(lines[i++].trim());
    return taken;
  };
  while (i < lines.length) {
    const line = lines[i];
    const head = line.match(/^## (.+?) · (.+?) \{#([a-z0-9-]+)\}\s*$/);
    if (head) {
      category = { category: head[1], categoryEn: head[2], theme: head[3] };
      i += 1;
      continue;
    }
    const entry = line.match(/^### `([^`]+)` · (.*)$/);
    if (!entry || !category) {
      i += 1;
      continue;
    }
    i += 1;
    blankRun();
    const de = block();
    const layout = (de.shift() || '').match(/^Layout `([^`]+)`\.$/);
    blankRun();
    const en = block();
    const titleEn = (en.shift() || '').replace(/^\*English:\*\s*/, '');
    blankRun();
    if (!layout || !lines[i] || lines[i].trim() !== `${FENCE}text`) continue;
    i += 1;
    const script = [];
    while (i < lines.length && lines[i] !== FENCE) script.push(lines[i++]);
    i += 1;
    slides.push({
      id: entry[1],
      layout: layout[1],
      theme: category.theme,
      category: category.category,
      categoryEn: category.categoryEn,
      title: entry[2],
      titleEn,
      usage: de.join('\n'),
      usageEn: en.join('\n'),
      script: script.join('\n'),
    });
  }
  return slides;
}
