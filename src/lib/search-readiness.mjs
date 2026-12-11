const german = (message, values) => message.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
const clean = value =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');

/**
 * What Google shows of a result (since 1.53): a title on one line of about 600 px on desktop (Arial, 20 px) and about
 * 155–160 characters of a description on desktop, about 120 on phones. Titles are measured by width, because letters
 * differ ("Immobilienrecht" is narrower than "WEG-Verwaltung"): up to 580 px they appear in full, usually 55–65
 * characters. Descriptions are ideal at 120–155 characters. The editor, the page overview, the publication review, the
 * visual review and the tests use these limits.
 */
export const SEARCH_SNIPPET_LIMITS = Object.freeze({
  title: Object.freeze({ min: 15, maxWidth: 580 }),
  description: Object.freeze({ min: 70, ideal: 120, max: 155 }),
});

// Advance widths of Arial in 1/1000 em (the metrics of Helvetica that Arial shares). Unknown characters count as 556.
const ARIAL = {
  191: "'",
  222: 'ijl‘’‚',
  260: '|¦',
  278: ' !,./:;I[\\]ft·',
  333: '()-`r“”„¹²³´',
  334: '{}',
  350: '•',
  355: '"',
  389: '*',
  469: '^',
  500: 'Jckvxyzs',
  584: '+<=>~±×÷¬',
  611: 'FTZß',
  667: '&ABEKPSVXYÄÉ',
  722: 'CDHNRUwÜ',
  737: '©®',
  778: 'GOQÖ',
  833: 'Mm',
  889: '%',
  944: 'W',
  1000: '—…‰',
  1015: '@',
};
const widths = new Map(
  Object.entries(ARIAL).flatMap(([width, characters]) => [...characters].map(character => [character, Number(width)])),
);
/**
 * Width of a text in px for Arial at `size` px, as Google renders result titles (20 px). Soft hyphens take no space,
 * accented letters are as wide as their base letter.
 * @param {string} text
 * @param {number} [size]
 */
export function textWidth(text, size = 20) {
  let units = 0;
  for (const character of String(text ?? '').normalize('NFC')) {
    if (/[\u00ad\u200b-\u200d\u2060\ufeff]/.test(character)) continue;
    units += widths.get(character) ?? widths.get(character.normalize('NFD').charAt(0)) ?? 556;
  }
  return Math.round((units * size) / 1000);
}
/** Does this title appear in full in the results? @param {string} title */
export function titleFits(title) {
  return textWidth(clean(title)) <= SEARCH_SNIPPET_LIMITS.title.maxWidth;
}
/**
 * The <title> of a page: its own SEO title as written, otherwise the page name with " | " and the website's name while
 * that still appears in full, else the page name alone (Google names the website above every result anyway).
 * @param {string} ownTitle @param {string} pageName @param {string} siteName
 */
export function searchTitle(ownTitle, pageName, siteName) {
  const own = clean(ownTitle);
  if (own) return own;
  const name = clean(pageName),
    site = clean(siteName);
  if (!site || name.includes(site)) return name;
  const branded = `${name} | ${site}`;
  return titleFits(branded) ? branded : name;
}
/** A title as Google cuts it: in full when it fits, otherwise at the last word that fits, with "…". @param {string} title */
export function titleSnippet(title) {
  const value = clean(title);
  if (titleFits(value)) return value;
  let shown = '';
  for (const word of value.split(' ')) {
    const next = shown ? `${shown} ${word}` : word;
    if (textWidth(`${next} …`) > SEARCH_SNIPPET_LIMITS.title.maxWidth) break;
    shown = next;
  }
  return `${(shown || value.slice(0, 20)).replace(/[\s,.;:|–-]+$/, '')} …`;
}

/**
 * Advice for the editor fields: what the result shows and whether it fits.
 * Title: "empty" (the page name is used), "short" (< 15 characters), "good", "long" (wider than 580 px).
 * Description: "empty", "short" (< 70), "ok" (70–119), "ideal" (120–155), "long" (> 155).
 * @param {string} title @returns {"empty"|"short"|"good"|"long"}
 */
export function titleAdvice(title) {
  const text = clean(title);
  if (!text) return 'empty';
  if (text.length < SEARCH_SNIPPET_LIMITS.title.min) return 'short';
  return titleFits(text) ? 'good' : 'long';
}
/** @param {string} description @returns {"empty"|"short"|"ok"|"ideal"|"long"} */
export function descriptionAdvice(description) {
  const { min, ideal, max } = SEARCH_SNIPPET_LIMITS.description,
    length = clean(description).length;
  if (!length) return 'empty';
  if (length < min) return 'short';
  if (length < ideal) return 'ok';
  return length <= max ? 'ideal' : 'long';
}
/** A description as the results cut it (about 155 characters, at a word). @param {string} description */
export function descriptionSnippet(description) {
  const value = clean(description),
    max = SEARCH_SNIPPET_LIMITS.description.max;
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max * 0.6 ? cut.lastIndexOf(' ') : max).replace(/[\s,.;:–-]+$/, '')} …`;
}

/**
 * @typedef {{slug?:string,seo?:{title?:string,description?:string,noindex?:boolean}}} SnippetPage
 * @typedef {{field:"title"|"description",kind:"missing"|"short"|"long"|"duplicate",length?:number,width?:number,other?:string}} SnippetIssue
 */
/**
 * Notes on one page's own search-result title and description: missing, too short or too long, or the same
 * text on another indexable page. Pages excluded with noindex get no notes.
 * @param {SnippetPage} page
 * @param {readonly SnippetPage[]} [others]
 * @returns {{noindex:boolean,issues:SnippetIssue[]}}
 */
export function searchSnippetCheck(page, others = []) {
  if (page?.seo?.noindex) return { noindex: true, issues: [] };
  /** @type {SnippetIssue[]} */
  const issues = [];
  for (const field of ['title', 'description']) {
    const text = clean(page?.seo?.[field]);
    if (!text) {
      issues.push({ field, kind: 'missing' });
      continue;
    }
    if (text.length < SEARCH_SNIPPET_LIMITS[field].min) issues.push({ field, kind: 'short', length: text.length });
    else if (field === 'title' && !titleFits(text))
      issues.push({ field, kind: 'long', length: text.length, width: textWidth(text) });
    else if (field === 'description' && text.length > SEARCH_SNIPPET_LIMITS.description.max)
      issues.push({ field, kind: 'long', length: text.length });
    const key = text.toLocaleLowerCase();
    const other = others.find(
      candidate =>
        candidate !== page && !candidate?.seo?.noindex && clean(candidate?.seo?.[field]).toLocaleLowerCase() === key,
    );
    if (other)
      issues.push({ field, kind: 'duplicate', other: '/' + String(other.slug ?? '').replace(/^\/+|\/+$/g, '') });
  }
  const rank = { missing: 0, long: 1, short: 1, duplicate: 2 };
  issues.sort((a, b) => rank[a.kind] - rank[b.kind]);
  return { noindex: false, issues };
}

/** Editorial hints for published content. This does not make a claim about indexation. */
export function searchReadinessIssues(content, t = german) {
  if (!content) return [];
  const posts = content.config?.blog?.enabled ? (content.posts ?? []).filter(post => post.status === 'published') : [];
  const titleOwners = new Map(),
    descriptionOwners = new Map(),
    issues = [];
  for (const page of [...(content.pages ?? []), ...posts]) {
    if (page.seo?.noindex) continue;
    const routePart = value => String(value ?? '').replace(/^\/+|\/+$/g, '');
    const path = posts.includes(page)
      ? '/' + [content.config.blog.slug, page.slug].map(routePart).filter(Boolean).join('/')
      : '/' + routePart(page.slug);
    const title = clean(page.seo?.title),
      description = clean(page.seo?.description);
    const values = { page: clean(page.title) || path, path };
    if (!title) issues.push(t('„{page}“ ({path}): Einen eigenen Suchergebnis-Titel ergänzen.', values));
    if (!description) issues.push(t('„{page}“ ({path}): Eine eigene Meta-Beschreibung ergänzen.', values));
    for (const [text, seen, message] of [
      [title, titleOwners, '„{page}“ ({path}): Der Suchergebnis-Titel wird auch für {other} verwendet.'],
      [description, descriptionOwners, '„{page}“ ({path}): Die Meta-Beschreibung wird auch für {other} verwendet.'],
    ]) {
      if (!text) continue;
      const key = text.toLocaleLowerCase(),
        owner = seen.get(key);
      if (owner) issues.push(t(message, { ...values, other: owner }));
      else seen.set(key, path);
    }
  }
  return issues;
}
