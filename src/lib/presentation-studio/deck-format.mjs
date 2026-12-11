/* Deck script: the text format of a presentation (shared by the engine, the build and the server).
   No DOM and no Node APIs: the build bundles this file into the engine with the export keywords removed,
   and server code (validation, MCP tools) imports it as a module. */

/* Deck script: a forgiving, Markdown/YAML-like text format that AI assistants write and people can read. */
export const SLIDE_KEYS = new Set([
  'layout',
  'chapter',
  'eyebrow',
  'title',
  'subtitle',
  'lead',
  'text',
  'accent',
  'source',
  'chips',
  'cta',
  'visual',
  'image',
  'core',
  'coreicon',
  'items',
  'left',
  'right',
  'leftitems',
  'rightitems',
  'number',
  'side',
  'frame',
  'caption',
  'name',
  'role',
  'quote',
  'file',
  'code',
  'html',
  'css',
  'notes',
  'build',
  'builds',
  'highlight',
  'current',
  'loop',
  'record',
  'unit',
  'max',
  'chrome',
  'icon',
  'contacts',
  'fit',
  'url',
  'author',
  'date',
  'lang',
  'id',
  'footer',
  'js',
  'bleed',
  'tweaks',
  'archetype',
  'labels',
  'target',
  'targetlabel',
  'center',
  'centerlabel',
  'xaxis',
  'yaxis',
  'dots',
  'today',
  'todaylabel',
  'body',
  'kpis',
  'recommendation',
  'strengths',
  'weaknesses',
  'opportunities',
  'threats',
  'badge',
  'columns',
  'languages',
  'langswitch',
  'layer',
  'anim',
  'geo',
  'duration',
  'headline',
  'dropcap',
  'aside',
  'asidetitle',
  'numbered',
  'rows',
  'align',
  'terms',
  'greeting',
  'signoff',
  'band',
  'bandtitle',
  'result',
  'resulttext',
  'resulticon',
  'decision',
  'screen',
  'status',
  'next',
  'nexttitle',
  'float',
  'hidden',
  'sound',
  'controls',
  'mode',
]);
export const ITEM_KEYS = new Set([
  'title',
  'text',
  'icon',
  'value',
  'label',
  'tag',
  'date',
  'image',
  'name',
  'role',
  'caption',
  'unit',
  'state',
  'tone',
  'values',
  'stage',
  'score',
  'lane',
  'from',
  'to',
  'delta',
  'trend',
  'note',
  'features',
  'x',
  'y',
  'visual',
  'device',
]);
export const LIST_KEYS = new Set([
  'items',
  'leftitems',
  'rightitems',
  'contacts',
  'dots',
  'kpis',
  'strengths',
  'weaknesses',
  'opportunities',
  'threats',
  'band',
]);
export const BLOCK_KEYS = new Set(['html', 'css', 'js', 'code', 'notes', 'tweaks', 'layer', 'anim', 'geo']);
const KEY_ORDER = [
  'layout',
  'archetype',
  'hidden',
  'mode',
  'chapter',
  'eyebrow',
  'title',
  'subtitle',
  'lead',
  'text',
  'accent',
  'quote',
  'name',
  'role',
  'source',
];
const TAIL_KEYS = [
  'greeting',
  'body',
  'signoff',
  'asidetitle',
  'aside',
  'items',
  'bandtitle',
  'band',
  'left',
  'leftitems',
  'right',
  'rightitems',
  'contacts',
  'dots',
  'kpis',
  'strengths',
  'weaknesses',
  'opportunities',
  'threats',
  'code',
  'html',
  'layer',
  'css',
  'js',
  'tweaks',
  'anim',
  'geo',
  'notes',
];
export const LAYOUT_ALIASES = {
  hero: 'title',
  cover: 'title',
  section: 'chapter',
  divider: 'chapter',
  list: 'bullets',
  points: 'bullets',
  grid: 'cards',
  features: 'cards',
  steps: 'process',
  flow: 'process',
  numbers: 'stats',
  versus: 'compare',
  beforeafter: 'compare',
  image: 'media',
  split: 'media',
  photo: 'fullbleed',
  background: 'fullbleed',
  testimonial: 'quote',
  bars: 'chart',
  diagram: 'orbit',
  prompt: 'code',
  team: 'people',
  thanks: 'closing',
  end: 'closing',
  contact: 'closing',
  free: 'custom',
  html: 'custom',
  barchart: 'columns',
  columnchart: 'columns',
  linechart: 'line',
  pie: 'donut',
  piechart: 'donut',
  quadrant: 'matrix',
  '2x2': 'matrix',
  gantt: 'roadmap',
  comparison: 'table',
  article: 'text',
  executivesummary: 'summary',
  execsummary: 'summary',
  dashboard: 'kpi',
  kpis: 'kpi',
  pricing: 'options',
  choices: 'options',
  // Names weaker assistants (and people) use – German and plain English.
  titleslide: 'title',
  titlepage: 'title',
  titel: 'title',
  titelfolie: 'title',
  titelseite: 'title',
  deckblatt: 'title',
  opening: 'title',
  intro: 'title',
  kapitel: 'chapter',
  abschnitt: 'chapter',
  trenner: 'chapter',
  zwischentitel: 'chapter',
  sectionheader: 'chapter',
  aussage: 'statement',
  kernaussage: 'statement',
  these: 'statement',
  keymessage: 'statement',
  aufzaehlung: 'bullets',
  aufzählung: 'bullets',
  punkte: 'bullets',
  stichpunkte: 'bullets',
  bulletpoints: 'bullets',
  bulletlist: 'bullets',
  karten: 'cards',
  kacheln: 'cards',
  prozess: 'process',
  schritte: 'process',
  vorgehen: 'process',
  zeitstrahl: 'timeline',
  zeitleiste: 'timeline',
  meilensteine: 'timeline',
  milestones: 'timeline',
  zahlen: 'stats',
  kennzahlen: 'stats',
  statistik: 'stats',
  statistics: 'stats',
  stat: 'stats',
  bignumbers: 'stats',
  vergleich: 'compare',
  vorhernachher: 'compare',
  gegenueberstellung: 'compare',
  gegenüberstellung: 'compare',
  bild: 'media',
  bildtext: 'media',
  bildundtext: 'media',
  imagetext: 'media',
  vollbild: 'fullbleed',
  zitat: 'quote',
  balken: 'chart',
  balkendiagramm: 'chart',
  diagramm: 'chart',
  saeulen: 'columns',
  säulen: 'columns',
  saeulendiagramm: 'columns',
  säulendiagramm: 'columns',
  kreisdiagramm: 'donut',
  torte: 'donut',
  tortendiagramm: 'donut',
  liniendiagramm: 'line',
  verlauf: 'line',
  trichter: 'funnel',
  tabelle: 'table',
  vergleichstabelle: 'table',
  zusammenfassung: 'summary',
  managementsummary: 'summary',
  abschluss: 'closing',
  danke: 'closing',
  kontakt: 'closing',
  faq: 'qa',
  fragen: 'qa',
  fragenundantworten: 'qa',
  glossar: 'qa',
  zweispaltig: 'textcols',
  twocolumn: 'textcols',
  twocolumns: 'textcols',
  spalten: 'textcols',
  fliesstext: 'prose',
  fließtext: 'prose',
  personen: 'people',
  checkliste: 'checklist',
  aufgaben: 'checklist',
  todo: 'checklist',
  kreislauf: 'cycle',
  zyklus: 'cycle',
  pyramide: 'pyramid',
  treppe: 'stairs',
  reifegrad: 'stairs',
  phasen: 'phases',
  optionen: 'options',
  varianten: 'options',
  fahrplan: 'roadmap',
  swotanalyse: 'swot',
  organigramm: 'tree',
  raster: 'icongrid',
  logos: 'icongrid',
  wasserfall: 'waterfall',
  fortschritt: 'progress',
  ampel: 'progress',
  ringe: 'rings',
  inhalt: 'agenda',
  inhaltsverzeichnis: 'agenda',
  tagesordnung: 'agenda',
  ueberblick: 'agenda',
  überblick: 'agenda',
  overview: 'agenda',
};

const normKey = key =>
  key
    .trim()
    .toLowerCase()
    .replace(/[-_\s]/g, '');
// "title@en" is the English version of "title"; structure keys never carry a language.
const baseOf = key => String(key || '').split('@')[0];
const isSlideKey = key => Boolean(key) && SLIDE_KEYS.has(baseOf(key));
const indentOf = line => line.match(/^\s*/)[0].replace(/\t/g, '  ').length;
const TOP_RE = /^([A-Za-z][\w-]*(?:@[A-Za-z]{2})?)\s*:(.*)$/;
const PAIR_RE = /^([A-Za-z][\w-]*(?:@[A-Za-z]{2})?)\s*:\s*(.*)$/;

function topKey(line) {
  if (!line || /^\s/.test(line)) return null;
  const match = line.match(TOP_RE);
  return match ? normKey(match[1]) : null;
}

function dedent(lines) {
  const body = lines.filter(line => line.trim());
  const min = body.length ? Math.min(...body.map(indentOf)) : 0;
  return lines
    .map(line => line.replace(/\t/g, '  ').slice(min))
    .join('\n')
    .replace(/^\n+|\s+$/g, '');
}

/* Weaker assistants get the format almost right: several code blocks, no "---" between slides, Markdown around keys,
 * German field names, numbered lists, notes without indentation, prose around the script. tidyScript() repairs that
 * before parsing; a well-formed script passes through unchanged. */
const KEY_ALIASES = {
  titel: 'title',
  ueberschrift: 'title',
  überschrift: 'title',
  heading: 'title',
  untertitel: 'subtitle',
  unterzeile: 'subtitle',
  subheading: 'subtitle',
  subhead: 'subtitle',
  dachzeile: 'eyebrow',
  ueberzeile: 'eyebrow',
  überzeile: 'eyebrow',
  kicker: 'eyebrow',
  einleitung: 'lead',
  intro: 'lead',
  unterschrift: 'caption',
  bildunterschrift: 'caption',
  notizen: 'notes',
  notiz: 'notes',
  note: 'notes',
  sprechernotizen: 'notes',
  sprechertext: 'notes',
  speakernotes: 'notes',
  speakernote: 'notes',
  redetext: 'notes',
  punkte: 'items',
  eintraege: 'items',
  einträge: 'items',
  aufzaehlung: 'items',
  aufzählung: 'items',
  liste: 'items',
  bullets: 'items',
  points: 'items',
  bulletpoints: 'items',
  bild: 'image',
  zitat: 'quote',
  quelle: 'source',
  kapitel: 'chapter',
  sprache: 'lang',
  language: 'lang',
  sprachen: 'languages',
  vorlage: 'layout',
  folientyp: 'layout',
  typ: 'layout',
};
const ITEM_ALIASES = {
  titel: 'title',
  ueberschrift: 'title',
  überschrift: 'title',
  beschreibung: 'text',
  description: 'text',
  desc: 'text',
  wert: 'value',
  zahl: 'value',
  bezeichnung: 'label',
  datum: 'date',
  symbol: 'icon',
  rolle: 'role',
  bild: 'image',
  zustand: 'state',
};
const FENCE_RE = /^[ \t]*(```|~~~)[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm;
const SEPARATOR_RE = /^\s*-{3,}\s*$/;
const RULE_RE = /^(?:\*{3,}|_{3,}|(?:[*_-][ \t]+){2,}[*_-]|[–—]+[–—-]*)[ \t]*$/;
const LABEL_RE = /^(?:#{1,6}[ \t]*)?\**[ \t]*(?:folie|slide)[ \t]+\d+\b/i;
const HEADING_RE = /^#{1,6}(?:[ \t]|$)/;
const BOLD_KEY_RE =
  /^(\s*(?:[-*•–]\s+)?)(\*\*|__|\*|_|`)([A-Za-zÄÖÜäöüß][\wÄÖÜäöüß-]*(?:@[A-Za-z]{2})?)\s*(:?)\s*\2[ \t]*(:?)/;
const KEY_LINE_RE = /^([A-Za-zÄÖÜäöüß][\wÄÖÜäöüß-]*)(@[A-Za-z]{2})?\s*:(.*)$/;
const LIST_MARK_RE = /^(\s*)(?:[-*•–—]|\d{1,2}[.)])\s+(.*)$/;
const LAYOUT_HINT = /^[\s*_`>-]*layout[*_`\s]*:/im;
const PIPE_RE = /^\s*(\|-?|>)\s*$/;

const knownKey = key => SLIDE_KEYS.has(key) || ITEM_KEYS.has(key) || Boolean(KEY_ALIASES[key] || ITEM_ALIASES[key]);
/** "**title:** …", "- **Titel**: …" → plain keys; Markdown around other words (accents) stays. */
const unbold = line =>
  line.replace(BOLD_KEY_RE, (match, pre, mark, key, before, after) =>
    (before || after) && knownKey(normKey(baseOf(key))) ? `${pre}${key}:` : match,
  );
const keyOf = line => normKey((line.match(KEY_LINE_RE) || [])[1] || '');
/** "Titel: …" → "title: …" when the key is not already a known one. */
function aliasKey(line, aliases, known) {
  const indent = line.match(/^\s*/)[0];
  const pair = line.slice(indent.length).match(KEY_LINE_RE);
  if (!pair) return line;
  const key = normKey(pair[1]);
  const alias = !known.has(key) && aliases[key];
  return alias ? `${indent}${alias}${pair[2] || ''}:${pair[3]}` : line;
}
// Entry fields an assistant may write at column 0 below "- title: …" instead of indenting them.
const FLAT_ITEM_KEYS = new Set([
  'title',
  'text',
  'icon',
  'value',
  'label',
  'date',
  'role',
  'tag',
  'state',
  'tone',
  'values',
  'lane',
  'from',
  'to',
  'delta',
  'trend',
  'stage',
  'score',
  'features',
]);

export function tidyScript(source) {
  const out = [];
  let mode = ''; // 'block' = "key: |", 'loose' = such a block written without indentation, 'raw' = text lines after "key:" up to the next field
  let col = 0; // column of the key that opened the block
  let seen = false; // the block already has a content line
  let blockKey = '';
  let list = false; // inside "items:" (or another list field)
  let flat = null; // keys of the current entry when it was written at column 0 ("- title: …")
  let slide = false; // the current part already has a layout line
  let head = false; // the first part names lang/languages, so it is the head block
  let parts = 0; // finished parts with content
  let content = false; // the current part has content
  let started = false; // the script has begun (prose before it is dropped)
  let notesEnd = -1; // where the last notes block ended – prose after it is dropped at the very end
  const cut = (line = '---') => {
    out.push(line);
    if (content) parts += 1;
    [content, slide, list, flat, mode, notesEnd] = [false, false, false, null, '', -1];
  };
  const ends = line => {
    if (SEPARATOR_RE.test(line)) return true;
    if (indentOf(line) > 0) return false;
    const trimmed = line.trim();
    const key = keyOf(unbold(trimmed));
    return (
      RULE_RE.test(trimmed) ||
      LABEL_RE.test(trimmed) ||
      SLIDE_KEYS.has(key) ||
      (blockKey !== 'notes' && Boolean(KEY_ALIASES[key]))
    );
  };
  const openBlock = (value, at, key) => {
    if (PIPE_RE.test(value)) [mode, col, seen, blockKey] = ['block', at, false, key];
  };
  for (const original of source.split('\n')) {
    if (mode && original.trim()) {
      if (mode === 'block') {
        if (indentOf(original) > col) {
          seen = true;
          out.push(original);
          continue;
        }
        if (!seen && col === 0 && !ends(original)) mode = 'loose';
      }
      if ((mode === 'loose' || mode === 'raw') && !ends(original)) {
        out.push(mode === 'loose' ? `  ${original}` : original);
        continue;
      }
      if (col === 0 && blockKey === 'notes') notesEnd = out.length;
      mode = '';
    } else if (mode) {
      out.push(original);
      continue;
    }
    const line = original.replace(/^[\u00a0\u2007\u202f]+/, spaces => ' '.repeat(spaces.length));
    const trimmed = line.trim();
    const indent = indentOf(line);
    if (!trimmed) {
      if (started) out.push(original);
      continue;
    }
    if (SEPARATOR_RE.test(line) || (indent === 0 && RULE_RE.test(trimmed))) {
      started = true;
      cut(SEPARATOR_RE.test(line) ? original : '---');
      continue;
    }
    if (indent === 0 && (LABEL_RE.test(trimmed) || HEADING_RE.test(trimmed))) {
      // "## Folie 3" or "**Slide 3: …**" stands where the separator belongs.
      if (slide) cut();
      continue;
    }
    let text = unbold(line);
    if (indent === 0) {
      // "- layout: cards", "- title: …" – fields written as bullets; inside a list only fields an entry cannot have.
      const bullet = text.match(/^[-*•–]\s+(.*)$/);
      const inner = bullet ? keyOf(bullet[1]) : '';
      if (
        bullet &&
        (SLIDE_KEYS.has(inner) || KEY_ALIASES[inner]) &&
        (!list || (!ITEM_KEYS.has(inner) && !ITEM_ALIASES[inner]))
      )
        text = bullet[1];
    }
    const key = indent === 0 ? keyOf(text) : '';
    const top = Boolean(key) && (SLIDE_KEYS.has(key) || Boolean(KEY_ALIASES[key]));
    if (!started && !top) continue;
    started = true;
    content = true;
    if (list) {
      const mark = text.match(LIST_MARK_RE);
      const entry = indent === 0 && !mark ? aliasKey(text, ITEM_ALIASES, ITEM_KEYS) : text;
      const entryKey = indent === 0 && !mark ? keyOf(entry) : '';
      let handled = true;
      if (mark) {
        const inner = aliasKey(mark[2], ITEM_ALIASES, ITEM_KEYS);
        text = mark[2] === inner && /^\s*-\s\S/.test(text) ? text : `${mark[1]}- ${inner}`;
        const pair = inner.match(KEY_LINE_RE);
        flat = indent === 0 && pair && ITEM_KEYS.has(normKey(pair[1])) ? new Set([normKey(pair[1])]) : null;
        if (pair) openBlock(pair[3], mark[1].length + 2, normKey(pair[1]));
      } else if (flat && FLAT_ITEM_KEYS.has(entryKey) && !flat.has(entryKey)) {
        flat.add(entryKey);
        text = `    ${entry}`;
        openBlock(entry.match(KEY_LINE_RE)[3], 4, entryKey);
      } else if (!top) {
        if (indent > 0) {
          text = aliasKey(text, ITEM_ALIASES, ITEM_KEYS);
          const pair = text.trim().match(KEY_LINE_RE);
          if (pair) openBlock(pair[3], indent, normKey(pair[1]));
        }
      } else handled = false;
      if (handled) {
        out.push(text);
        notesEnd = -1;
        continue;
      }
    }
    if (top) {
      text = aliasKey(text, KEY_ALIASES, SLIDE_KEYS);
      const pair = text.match(KEY_LINE_RE);
      const base = normKey(pair[1]);
      const value = pair[3];
      if (base === 'layout') {
        if (slide || (!parts && head)) cut();
        slide = true;
        content = true;
      }
      if ((base === 'lang' || base === 'languages') && !slide && !parts) head = true;
      list = LIST_KEYS.has(base) && !value.trim();
      flat = null;
      blockKey = base;
      if (PIPE_RE.test(value)) [mode, col, seen] = ['block', 0, false];
      else if (!list && (!value.trim() || BLOCK_KEYS.has(base))) [mode, col] = ['raw', 0];
      out.push(text);
      notesEnd = -1;
      continue;
    }
    out.push(text);
  }
  if (mode && col === 0 && blockKey === 'notes' && notesEnd < 0) notesEnd = out.length;
  if (
    notesEnd >= 0 &&
    out.slice(notesEnd).every(line => !line.trim() || (indentOf(line) === 0 && !SEPARATOR_RE.test(line)))
  )
    out.length = notesEnd;
  return out.join('\n');
}

/** Pulls the script out of a pasted answer: every fenced block with slides (or all of the text), tidied up. */
export function extractScript(text) {
  const source = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/^\uFEFF/, '');
  const fences = [...source.matchAll(FENCE_RE)].map(match => match[2]);
  const first = fences.findIndex(body => LAYOUT_HINT.test(body));
  if (first < 0) return tidyScript(source);
  // A head block in its own code block right before the slides belongs to them.
  const start = first > 0 && /^\s*(lang|languages)\s*:/im.test(fences[first - 1]) ? first - 1 : first;
  let script = '';
  for (const body of fences.slice(start).filter((part, index) => index === 0 || LAYOUT_HINT.test(part))) {
    const separated = SEPARATOR_RE.test(body.split('\n').find(line => line.trim()) || '');
    script = script ? `${script.replace(/\s+$/, '')}\n${separated ? '' : '\n---\n'}\n${body}` : body;
  }
  return tidyScript(script);
}

/** True when the text holds at least one slide ("layout: …"), also in the forms tidyScript repairs. */
export const looksLikeDeck = text => /^layout\s*:/im.test(extractScript(text));

function toItem(entry) {
  if (entry && typeof entry === 'object') return entry;
  const text = String(entry ?? '').trim();
  const parts = text.split(/\s+(?:\||::)\s+/);
  return parts.length > 1 ? { title: parts[0], text: parts.slice(1).join(' – ') } : { title: text };
}

export function parseList(lines) {
  const items = [];
  let current = null;
  let lastKey = null;
  // "text: |" inside an item: the following lines indented deeper than the key are its value.
  let block = null;
  const startBlock = (line, keyCol, value) => {
    block = /^\|-?$/.test(value.trim()) ? { key: lastKey, col: keyCol, lines: [] } : null;
    if (block) current[lastKey] = '';
  };
  for (const line of lines) {
    if (block) {
      if (!line.trim() || indentOf(line) > block.col) {
        block.lines.push(line);
        continue;
      }
      current[block.key] = dedent(block.lines);
      block = null;
    }
    if (!line.trim()) continue;
    const dash = line.match(/^\s*[-*•]\s+(.*)$/);
    if (dash) {
      const pair = dash[1].match(PAIR_RE);
      if (pair && ITEM_KEYS.has(baseOf(normKey(pair[1])))) {
        current = {};
        lastKey = normKey(pair[1]);
        current[lastKey] = pair[2].trim();
        startBlock(line, line.length - dash[1].length, pair[2]);
      } else {
        current = dash[1].trim();
        lastKey = null;
      }
      items.push(current);
      continue;
    }
    const text = line.trim();
    const pair = text.match(PAIR_RE);
    if (current && typeof current === 'object' && pair && ITEM_KEYS.has(baseOf(normKey(pair[1])))) {
      lastKey = normKey(pair[1]);
      current[lastKey] = pair[2].trim();
      startBlock(line, indentOf(line), pair[2]);
    } else if (current && typeof current === 'object' && lastKey) {
      current[lastKey] += ' ' + text;
    } else if (typeof current === 'string') {
      current = `${current} ${text}`;
      items[items.length - 1] = current;
    }
  }
  if (block) current[block.key] = dedent(block.lines);
  return items.map(toItem);
}

export function parseBlock(lines) {
  const out = {};
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const match = /^\s/.test(line) ? null : line.match(TOP_RE);
    if (!match) {
      out.lead = out.lead ? `${out.lead}\n${line.trim()}` : line.trim();
      i += 1;
      continue;
    }
    const key = normKey(match[1]);
    const value = match[2].trim();
    i += 1;
    if (value === '|' || value === '|-' || value === '>') {
      // Indented block: ends at the first non-blank line back at column 0.
      const block = [];
      while (i < lines.length && (!lines[i].trim() || /^\s/.test(lines[i]))) block.push(lines[i++]);
      out[key] = dedent(block);
      continue;
    }
    if (value === '' || BLOCK_KEYS.has(baseOf(key))) {
      const block = value ? [value] : [];
      while (i < lines.length && !isSlideKey(topKey(lines[i]))) block.push(lines[i++]);
      const firstLine = block.find(entry => entry.trim());
      if (!BLOCK_KEYS.has(baseOf(key)) && (LIST_KEYS.has(baseOf(key)) || (firstLine && /^\s*[-*•]\s/.test(firstLine))))
        out[key] = parseList(block);
      else out[key] = dedent(block);
      continue;
    }
    let text = value;
    while (i < lines.length && /^\s+\S/.test(lines[i]) && !/^\s*[-*•]\s/.test(lines[i]))
      text += ' ' + lines[i++].trim();
    out[key] = text;
  }
  for (const key of Object.keys(out).filter(name => baseOf(name) === 'chips')) {
    if (typeof out[key] === 'string') out[key] = out[key].split(/\s*[|·;]\s*/).filter(Boolean);
    else if (Array.isArray(out[key])) out[key] = out[key].map(item => item.title || item.text || '').filter(Boolean);
  }
  return out;
}

/** The 58 layouts of the engine (kept equal to its defineLayout() calls by tests/presentation-kit.test.ts). */
export const LAYOUT_NAMES = Object.freeze([
  'title',
  'chapter',
  'statement',
  'bullets',
  'cards',
  'process',
  'timeline',
  'stats',
  'compare',
  'media',
  'fullbleed',
  'quote',
  'chart',
  'orbit',
  'code',
  'people',
  'agenda',
  'closing',
  'custom',
  'columns',
  'line',
  'donut',
  'matrix',
  'funnel',
  'journey',
  'roadmap',
  'table',
  'text',
  'summary',
  'swot',
  'pyramid',
  'kpi',
  'options',
  'rings',
  'progress',
  'cycle',
  'venn',
  'tree',
  'icongrid',
  'waterfall',
  'versus',
  'stairs',
  'checklist',
  'prose',
  'textcols',
  'bigtext',
  'qa',
  'letter',
  'hub',
  'phases',
  'pipeline',
  'insight',
  'sequence',
  'kit',
  'areas',
  'device',
  'persona',
  'mockup',
]);
const LAYOUT_SET = new Set(LAYOUT_NAMES);

/** Layout name as written ("title", "Titelfolie", "`stats`", "cards (3 Karten)") → a known layout, or '' if there is none. */
export function layoutOf(value) {
  const text = String(value || '')
    .trim()
    .replace(/^[`"'„“”‚‘’*_]+|[`"'“”‘’*_.,;:]+$/g, '');
  for (const candidate of [text, (text.match(/[A-Za-zÄÖÜäöüß][\wÄÖÜäöüß-]*/) || [''])[0]]) {
    const key = normKey(candidate);
    if (LAYOUT_SET.has(key)) return key;
    if (LAYOUT_SET.has(LAYOUT_ALIASES[key])) return LAYOUT_ALIASES[key];
  }
  return '';
}

/** Script text → { meta, slides }. Never throws: unknown things are kept or ignored. `issues` collects unknown layouts. */
export function parseDeck(text, issues) {
  const source = extractScript(text);
  const blocks = [[]];
  for (const line of source.split('\n')) {
    if (/^\s*-{3,}\s*$/.test(line)) blocks.push([]);
    else blocks[blocks.length - 1].push(line);
  }
  const meta = {};
  const slides = [];
  let metaSeen = false;
  for (const block of blocks) {
    if (!block.some(line => line.trim())) continue;
    const data = parseBlock(block);
    if (!data.layout && !metaSeen && !slides.length) {
      Object.assign(meta, data);
      metaSeen = true;
      continue;
    }
    const written = data.layout;
    data.layout = layoutOf(written) || (data.html ? 'custom' : 'bullets');
    if (issues && written && !layoutOf(written))
      issues.push({ slide: slides.length + 1, layout: String(written).trim(), used: data.layout });
    slides.push(data);
  }
  return { meta, slides };
}

function lineValue(value) {
  return String(value ?? '')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

function blockLines(key, value) {
  const text = String(value ?? '').replace(/\s+$/, '');
  if (!text.includes('\n')) return [`${key}: ${text}`];
  return [`${key}: |`, ...text.split('\n').map(line => (line ? `  ${line}` : ''))];
}

/** Keys in script order: known order first, translations right after their base key. */
function orderKeys(keys, head = [], tail = []) {
  const bases = [...new Set(keys.map(baseOf))];
  const orderedBases = [
    ...head.filter(key => bases.includes(key)),
    ...bases.filter(key => !head.includes(key) && !tail.includes(key)),
    ...tail.filter(key => bases.includes(key)),
  ];
  return orderedBases.flatMap(base =>
    keys.filter(key => baseOf(key) === base).sort((a, b) => (a === base ? -1 : b === base ? 1 : a.localeCompare(b))),
  );
}

function itemLines(item) {
  const entries = orderKeys(Object.keys(item))
    .map(key => [key, item[key]])
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '');
  if (!entries.length) return ['  - title: …'];
  if (
    entries.length === 1 &&
    entries[0][0] === 'title' &&
    !/^[A-Za-z][\w-]*\s*:/.test(entries[0][1]) &&
    !String(entries[0][1]).includes('\n')
  )
    return [`  - ${lineValue(entries[0][1])}`];
  return entries.flatMap(([key, value], index) => {
    const prefix = index ? '    ' : '  - ';
    const text = String(value).replace(/\s+$/, '');
    return text.includes('\n')
      ? [`${prefix}${key}: |`, ...text.split('\n').map(line => (line ? `      ${line}` : ''))]
      : [`${prefix}${key}: ${lineValue(value)}`];
  });
}

export function serializeSlide(slide) {
  const keys = Object.keys(slide).filter(
    key => !key.startsWith('_') && slide[key] !== undefined && slide[key] !== null && slide[key] !== '',
  );
  const ordered = orderKeys(keys, KEY_ORDER, TAIL_KEYS);
  const lines = [];
  for (const key of ordered) {
    const value = slide[key];
    if (Array.isArray(value)) {
      if (baseOf(key) === 'chips') lines.push(`${key}: ${value.map(lineValue).join(' | ')}`);
      else if (value.length) lines.push(`${key}:`, ...value.flatMap(item => itemLines(toItem(item))));
    } else if (BLOCK_KEYS.has(baseOf(key)) && baseOf(key) !== 'notes') {
      lines.push(
        `${key}: |`,
        ...String(value)
          .split('\n')
          .map(line => (line ? `  ${line}` : '')),
      );
    } else {
      lines.push(...blockLines(key, value));
    }
  }
  return lines.join('\n');
}

export function serializeDeck(deck) {
  const metaKeys = Object.keys(deck.meta).filter(key => deck.meta[key] !== undefined && deck.meta[key] !== '');
  const head = ['---', ...metaKeys.flatMap(key => blockLines(key, deck.meta[key])), '---'].join('\n');
  return `${head}\n${deck.slides.map(serializeSlide).join('\n\n---\n')}\n`;
}
