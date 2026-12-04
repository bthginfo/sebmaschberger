/* Multilingual decks: "feld@en:" holds the translation of "feld:"; the head block's "lang" is the base language. */
const LANG = { base: 'de', list: ['de'], active: 'de', switch: false };
const LANG_KEY_RE = /^(.+)@([a-z]{2})$/;
const UNTRANSLATED = new Set(['image', 'icon', 'coreicon', 'tone', 'from', 'to', 'score', 'x', 'y', 'layout', 'archetype', 'highlight', 'current']);
const langCode = value => String(value || '').trim().toLowerCase().slice(0, 2);

/** The object as seen in one language: translations replace their base field, other languages drop out. */
function localized(obj, lang = LANG.active, base = LANG.base) {
  if (Array.isArray(obj)) return obj.map(item => localized(item, lang, base));
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [key, value] of Object.entries(obj)) if (!LANG_KEY_RE.test(key)) out[key] = Array.isArray(value) ? localized(value, lang, base) : value;
  if (lang !== base) {
    for (const [key, value] of Object.entries(obj)) {
      const match = key.match(LANG_KEY_RE);
      if (match && match[2] === lang && value !== undefined && value !== null && value !== '') out[match[1]] = value;
    }
  }
  for (const hidden of ['_uid', '_fit']) if (hidden in obj) Object.defineProperty(out, hidden, { value: obj[hidden], enumerable: false, writable: true });
  return out;
}

/** Path of the field that edits write to in the active language ("items.1.title" → "items.1.title@en"). */
function langPath(path) {
  if (LANG.active === LANG.base) return path;
  const [base, cell] = path.split('|');
  const keys = base.split('.');
  // Plain string lists (chips) are translated as a whole list: chips@en.2.
  const at = keys.length > 1 && /^\d+$/.test(keys[keys.length - 1]) ? keys.length - 2 : keys.length - 1;
  if (UNTRANSLATED.has(keys[at]) || LANG_KEY_RE.test(keys[at])) return path;
  keys[at] = `${keys[at]}@${LANG.active}`;
  return keys.join('.') + (cell === undefined ? '' : `|${cell}`);
}

const notesKey = () => (LANG.active === LANG.base ? 'notes' : `notes@${LANG.active}`);
const notesOf = slide => slide[notesKey()] ?? slide.notes ?? '';

function setNotes(slide, value) {
  if (String(value).trim()) slide[notesKey()] = value;
  else delete slide[notesKey()];
}

/** Scenes and the element layer: an html@xx/layer@xx variant wins; elements with data-lang show only in their language (base as fallback). */
function customTextField(slide, k = '') {
  const family = sceneFamily(k);
  if (LANG.active === LANG.base) return family;
  const key = `${family}@${LANG.active}`;
  return slide[key] !== undefined || !/data-lang=/.test(String(slide[family] || '')) ? key : family;
}

function filterLangNodes(root) {
  root.querySelectorAll('[data-lang]').forEach(node => {
    const lang = langCode(node.getAttribute('data-lang'));
    if (lang === LANG.active) return;
    const siblings = node.parentNode ? Array.from(node.parentNode.children) : [];
    const hasActive = siblings.some(other => other.hasAttribute('data-lang') && langCode(other.getAttribute('data-lang')) === LANG.active);
    if (lang !== LANG.base || hasActive) node.remove();
  });
}

/** Library content (base German) adapted to this deck: base fields in the deck's base language, translations as feld@xx. */
function adaptToDeck(slide, from = 'de') {
  const views = Object.fromEntries(LANG.list.map(code => [code, localized(slide, code, from)]));
  const out = JSON.parse(JSON.stringify(views[LANG.base]));
  const addVariants = (target, view, base, code) => {
    for (const [key, value] of Object.entries(view)) {
      if (Array.isArray(value) && Array.isArray(base[key])) value.forEach((item, i) => item && typeof item === 'object' && target[key][i] && addVariants(target[key][i], item, base[key][i], code));
      else if (typeof value === 'string' && value !== base[key] && !UNTRANSLATED.has(key)) target[`${key}@${code}`] = value;
    }
  };
  for (const code of LANG.list) if (code !== LANG.base) addVariants(out, views[code], views[LANG.base], code);
  for (const key of Object.keys(out)) if (/^(html|layer)(@|$)/.test(key)) out[key] = pruneLangHtml(out[key]);
  return out;
}

/** Drops data-lang elements for languages this deck does not use; with one language left the wrappers go too. */
function pruneLangHtml(html) {
  if (!/data-lang=/.test(String(html))) return html;
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  tpl.content.querySelectorAll('[data-lang]').forEach(node => {
    const lang = langCode(node.getAttribute('data-lang'));
    if (!LANG.list.includes(lang)) node.remove();
    else if (LANG.list.length === 1 && node.tagName === 'SPAN' && !node.attributes[1]) node.replaceWith(...node.childNodes);
  });
  return tpl.innerHTML;
}

function initLanguage() {
  const base = langCode(DECK.meta.lang) || 'de';
  const declared = String(DECK.meta.languages || '').toLowerCase().split(/[\s,|/;]+/).filter(code => /^[a-z]{2}$/.test(code));
  const found = new Set();
  const scan = obj => {
    for (const [key, value] of Object.entries(obj || {})) {
      const match = key.match(LANG_KEY_RE);
      if (match) found.add(match[2]);
      if (Array.isArray(value)) value.forEach(item => item && typeof item === 'object' && scan(item));
    }
  };
  scan(DECK.meta);
  DECK.slides.forEach(slide => {
    scan(slide);
    for (const match of (String(slide.html || '') + String(slide.layer || '')).matchAll(/data-lang="([a-zA-Z]{2})/g)) found.add(match[1].toLowerCase());
  });
  LANG.base = base;
  LANG.list = [...new Set([base, ...declared, ...found])];
  LANG.switch = LANG.list.length > 1 && !/^(no|off|false|0|nein|aus)$/i.test(String(DECK.meta.langswitch ?? '').trim());
  if (!LANG.list.includes(LANG.active) || !LANG.initialized) {
    let stored = '';
    try {
      stored = STORE.getItem(`kn-lang-${DOC.id}`) || '';
    } catch {
      stored = '';
    }
    const wanted = langCode(new URLSearchParams(location.search).get('lang')) || (LANG.initialized ? '' : stored);
    LANG.active = LANG.list.includes(wanted) ? wanted : base;
    LANG.initialized = true;
  }
  applyLanguage();
}

function applyLanguage() {
  UI_LANG = LANG.active === 'de' ? 'de' : 'en';
  document.documentElement.lang = LANG.active;
  document.title = localized(DECK.meta).title || 'Keynote';
}

function setLanguage(code) {
  if (!LANG.list.includes(code) || code === LANG.active) return;
  commitActiveEdit();
  LANG.active = code;
  applyLanguage();
  try {
    STORE.setItem(`kn-lang-${DOC.id}`, code);
  } catch {
    /* storage blocked: the switch still works for this session */
  }
  DECK.slides.forEach(slide => (slide._fit = 0));
  relabelShell();
  show(S.index, S.build, false);
  toast(code.toUpperCase(), 1200);
}

function cycleLanguage() {
  if (LANG.list.length < 2) return;
  setLanguage(LANG.list[(LANG.list.indexOf(LANG.active) + 1) % LANG.list.length]);
}

function langSwitchHTML() {
  return LANG.list.map(code => `<span${code === LANG.active ? ' class="is-on"' : ''}>${code.toUpperCase()}</span>`).join('');
}

