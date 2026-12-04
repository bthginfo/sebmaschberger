/* Public entry points: headless rendering and checks, and the stable API for hosts that run the studio in the same
   window (tests, previews). Hosts in another window use the postMessage bridge in 37-host.js with the same operations. */
window.KeynoteStudio = Object.freeze({
  /** Replaces the presentation: deck script plus embedded assets ({ name: data URL }). */
  load: (script, assets) => loadDeck(script, assets),
  /** Deck script and the assets it uses (the two parts a host stores). */
  data: () => ({ script: serializeDeck(DECK), assets: usedAssets(), title: DECK.meta.title || '', dirty: S.dirty }),
  /** Exports as Blob: format 'pptx' (editable PowerPoint on the brand master) or 'html' (the offline file). */
  export: async format => (await exportBlob(format)).blob,
  /** Print dialog with one page per slide (vector PDF via "Save as PDF"). */
  print: () => exportPdf(),
  edit: on => setEdit(Boolean(on)),
  /** Parses a deck script without touching the open presentation: { meta, slides }. */
  parse: text => parseDeck(String(text || '')),
  /** The template library (parsed from the catalogue of the AI guide). */
  templates: () => LIBRARY.slides.map(item => ({ ...item })),
  brand: () => ({ id: BRAND.id || '', name: BRAND_NAME }),
  analyze: () => {
    if (AUTO.on) setAuto(false, false);
    return analyzeDeck();
  },
  script: () => serializeDeck(DECK),
  slides: () => DECK.slides.map((slide, index) => ({ index, id: slide.id || null, layout: slide.layout, builds: slideElement(index, { static: true }).builds })),
  capture(index, build) {
    if (AUTO.on) setAuto(false, false);
    UI.root.classList.add('is-capture');
    UI.canvas.classList.add('kn-static');
    show(index, build, false);
    applyBuild(currentEl(), S.build);
    return { index: S.index, build: S.build, builds: S.builds };
  },
  language: code => setLanguage(code),
  languages: () => [...LANG.list],
});

/* Security: deck JavaScript only runs after consent (built-in library code excepted); images must be embedded. */
const SAFE_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i;
const SAFE_VIDEO = /^data:video\/(mp4|webm|ogg|quicktime)[;,]/i;
const SAFE_RESOURCE = /^\s*(data:image\/|data:video\/|asset:|blob:|#)/i;

const VIDEO_URLS = new Map();
/** Videos play from a blob URL: decoded once instead of a huge data URL in every render. */
function videoUrl(key, dataUrl) {
  let url = VIDEO_URLS.get(key);
  if (!url) {
    const comma = dataUrl.indexOf(',');
    const type = dataUrl.slice(5, comma).split(';')[0];
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    url = URL.createObjectURL(new Blob([bytes], { type }));
    VIDEO_URLS.set(key, url);
  }
  return url;
}
const SCRIPTS = { builtin: null, session: new Set(), asked: false };
const TRUST_KEY = 'kn-trusted-js';

const normCode = code => String(code ?? '').replace(/\r\n?/g, '\n').trim();

function storedTrust() {
  try {
    const list = JSON.parse(STORE.getItem(TRUST_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** True when this code may run: shipped with the library, approved in this session or earlier on this device. */
function codeAllowed(code) {
  const text = normCode(code);
  if (!text) return false;
  if (!SCRIPTS.builtin) SCRIPTS.builtin = new Set(LIBRARY.slides.map(item => normCode(librarySlide(item).js)).filter(Boolean));
  if (SCRIPTS.builtin.has(text) || SCRIPTS.session.has(text) || storedTrust().includes(text)) return true;
  askForScripts();
  return false;
}

const deckCode = (deck = DECK) => [deck.meta.js, ...deck.slides.map(slide => slide.js)].map(normCode).filter(Boolean);

function trustCode(list) {
  const fresh = list.map(normCode).filter(Boolean);
  fresh.forEach(text => SCRIPTS.session.add(text));
  try {
    const merged = [...new Set([...fresh, ...storedTrust()])];
    while (merged.length > 1 && JSON.stringify(merged).length > 400_000) merged.pop();
    STORE.setItem(TRUST_KEY, JSON.stringify(merged.slice(0, 60)));
  } catch {
    /* storage blocked: approval lasts for this session */
  }
}

function askForScripts() {
  if (SCRIPTS.asked) return;
  SCRIPTS.asked = true;
  setTimeout(() => {
    document.body.insertAdjacentHTML('beforeend', `<div class="kn-banner is-scripts" role="alert" data-ui>${icon('shield')}<span>${esc(L('js.blocked'))}</span><button type="button" class="kn-btn" data-js="allow">${esc(L('js.allow'))}</button><button type="button" class="kn-icon-btn" data-js="close" aria-label="${esc(L('close'))}">${icon('close')}</button></div>`);
    const banner = $('.kn-banner.is-scripts');
    banner.addEventListener('click', event => {
      const action = event.target.closest('[data-js]')?.dataset.js;
      if (!action) return;
      banner.remove();
      if (action !== 'allow') return;
      trustCode(deckCode());
      deckSource.js = null;
      applyDeck();
      show(S.index, S.build, false);
    });
  }, 0);
}

/** Embedded images only: no web addresses, no files next to the HTML. */
function cleanAssets(assets) {
  const out = {};
  for (const [id, url] of Object.entries(assets || {})) if (/^[A-Za-z0-9_-]{1,40}$/.test(id) && typeof url === 'string' && (SAFE_IMAGE.test(url) || SAFE_VIDEO.test(url))) out[id] = url;
  return out;
}

/** CSS url() may only point to embedded data or SVG fragments. */
const cleanCssUrls = css => String(css || '').replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (match, quote, url) => (/^\s*(data:image\/|data:font\/|#)/i.test(url) ? match : 'none'));

