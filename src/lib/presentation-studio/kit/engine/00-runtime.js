/* Runtime data. The brand package, the symbols and the template catalogue live in data blocks of the document, so
   the engine script is the same for every brand: one CSP hash, and the CMS can hand any brand to the same engine. */
const readBlock = id => document.getElementById(id)?.textContent || '';
function readJson(id, fallback) {
  try {
    return JSON.parse(readBlock(id)) || fallback;
  } catch {
    return fallback;
  }
}

/** Brand package as the build normalised it (name, logos, fonts, colours, PowerPoint master, texts). */
const BRAND = readJson('kn-brand', {});
const BRAND_NAME = String(BRAND.name || 'Presentation Studio');
const LOGO = (BRAND.logo && (BRAND.logo.mark || BRAND.logo.dark)) || '';
const LOGO_LIGHT = (BRAND.logo && (BRAND.logo.markLight || BRAND.logo.light || BRAND.logo.mark)) || LOGO;
/** Header logo for the stage: the light variant shows on light slides (see .kn-logo-light in the CSS). */
const brandLogos = (alt = BRAND_NAME) => (LOGO ? `<img class="kn-logo-dark" src="${LOGO}" alt="${esc(alt)}">${LOGO_LIGHT !== LOGO ? `<img class="kn-logo-light" src="${LOGO_LIGHT}" alt="">` : ''}` : '');
/** Example addresses in templates and elements: the brand's own domain, otherwise example.com. */
const BRAND_DOMAIN = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(String(BRAND.domain || '')) ? String(BRAND.domain).toLowerCase() : 'example.com';

const KIT_DATA = readJson('kn-kit', { icons: { paths: {}, aliases: {} }, aiShort: { de: '', en: '' } });
const ICON_PATHS = KIT_DATA.icons.paths;
const ICON_ALIASES = KIT_DATA.icons.aliases;
const AI_SHORT = KIT_DATA.aiShort;

/** Template library: parsed from the catalogue section of the AI guide the first time the library is needed. */
let LIBRARY_CACHE = null;
const LIBRARY = {
  get slides() {
    if (!LIBRARY_CACHE) LIBRARY_CACHE = parseCatalogue(readBlock('ki-anleitung'));
    return LIBRARY_CACHE;
  },
};

/** Storage can be missing: sandboxed frames without same-origin access throw on every touch of it. */
const STORE = (() => {
  try {
    const store = window.localStorage;
    const probe = '__kn_probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    const memory = new Map();
    return {
      getItem: key => (memory.has(key) ? memory.get(key) : null),
      setItem: (key, value) => memory.set(key, String(value)),
      removeItem: key => memory.delete(key),
      key: index => [...memory.keys()][index] ?? null,
      get length() {
        return memory.size;
      },
    };
  }
})();
const hasIndexedDb = () => {
  try {
    return Boolean(window.indexedDB);
  } catch {
    return false;
  }
};
