/* Library panel: slide archetypes and elements, shown in the deck's language (switchable for multilingual decks). */
/* at: where a chosen slide goes (null = after the current one). */
const LIB_UI = { tab: 'all', lang: '', cat: '', query: '', at: null };

const libLang = () => (LIB_UI.lang && LANG.list.includes(LIB_UI.lang) ? LIB_UI.lang : LANG.active);
const librarySlide = item => parseDeck(item.script).slides[0];

/** Every new slide gets a stable id, so agents and editors can address it later. */
function ensureSlideId(slide) {
  if (!slide.id) slide.id = `s-${uid(5).toLowerCase()}`;
  return slide;
}

/** Start of the blank studio file (online or downloaded): title and language, then edit mode with the library. */
function openNewDeck() {
  const en = !/^de/i.test(navigator.language || '');
  const t = (de, english) => (en ? english : de);
  const modal = openModal(
    `<form class="kn-newdeck"><header class="kn-modal-head"><div><strong>${esc(t('Neue Präsentation', 'New presentation'))}</strong><span>${esc(t('Alles läuft in dieser Datei – auch offline. Speichern mit Strg+S.', 'Everything runs in this file – offline too. Save with Ctrl+S.'))}</span></div><button type="button" class="kn-btn kn-newdeck-help" data-help>${icon('help')}${esc(t('So funktioniert’s', 'How it works'))}</button></header>
  <label class="kn-newdeck-field"><span>${esc(t('Titel', 'Title'))}</span><input name="title" maxlength="120" required placeholder="${esc(t('z. B. Strategie 2027', 'e.g. Strategy 2027'))}"></label>
  <fieldset class="kn-newdeck-langs"><legend>${esc(t('Sprache', 'Language'))}</legend>${[['de', t('Deutsch', 'German')], ['en', t('Englisch', 'English')], ['both', t('Beides – DE + EN mit Umschalter', 'Both – DE + EN with a switch')]].map(([value, label]) => `<label><input type="radio" name="lang" value="${value}"${value === (en ? 'en' : 'de') ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('')}</fieldset>
  <fieldset class="kn-newdeck-langs kn-newdeck-modes"><legend>${esc(t('Erscheinungsbild – jederzeit umschaltbar, auch pro Folie', 'Appearance – switch any time, also per slide'))}</legend>${[['dark', 'darkMode', t('Dunkel', 'Dark')], ['light', 'lightMode', t('Hell', 'Light')]].map(([value, iconName, label]) => `<label><input type="radio" name="mode" value="${value}"${value === 'dark' ? ' checked' : ''}>${icon(iconName)}<span>${esc(label)}</span></label>`).join('')}</fieldset>
  <label class="kn-newdeck-field"><span>${esc(t('Inhalte aus PowerPoint übernehmen (optional)', 'Take content from PowerPoint (optional)'))}</span><input type="file" name="pptx" accept=".pptx"></label>
  <footer class="kn-modal-foot"><button type="button" class="kn-btn" data-ai>${icon('sparkle')}${esc(t('Mit KI erstellen', 'Create with AI'))}</button><button type="submit" class="kn-btn is-primary">${icon('arrowForward')}${esc(t('Los geht’s', 'Start'))}</button></footer></form>`,
  );
  const form = modal.querySelector('form');
  let withAi = false;
  setTimeout(() => form.elements.title.focus(), 50);
  form.querySelector('[data-help]').addEventListener('click', () => {
    closeModal();
    openHelp('start');
  });
  // Same start, then the AI dialog instead of the library (title and language go into the prompt).
  form.querySelector('[data-ai]').addEventListener('click', () => {
    withAi = true;
    form.requestSubmit();
    withAi = false;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = form.elements.title.value.replace(/\s+/g, ' ').trim() || t('Neue Präsentation', 'New presentation');
    const choice = form.elements.lang.value;
    const list = choice === 'both' ? (en ? ['en', 'de'] : ['de', 'en']) : [choice];
    const notes = { de: 'Begrüßung und worum es heute geht.', en: 'Welcome and what today is about.' };
    const meta = { title: name, lang: list[0], ...(list.length > 1 ? { languages: list.join(', ') } : {}), ...(form.elements.mode.value === 'light' ? { mode: 'light' } : {}) };
    const slide = { layout: 'title', title: name, notes: notes[list[0]] };
    for (const code of list.slice(1)) Object.assign(slide, { [`title@${code}`]: name, [`notes@${code}`]: notes[code] });
    const pptx = form.elements.pptx.files[0];
    closeModal();
    setDeck({ meta, slides: [slide] });
    setLanguage(list[0]);
    markDirty();
    setEdit(true);
    show(0, 0, false);
    if (pptx) openPptxImport(pptx);
    else if (withAi) openAiDialog();
    else openLibrary('all');
  });
}

function openLibrary(tab = 'all', at = null) {
  commitActiveEdit();
  LIB_UI.at = Number.isInteger(at) ? at : null;
  LIB_UI.tab = tab;
  LIB_UI.cat = '';
  LIB_UI.query = '';
  const modal = openModal(
    `<div class="kn-lib"><header class="kn-modal-head"><div><strong>${esc(L('lib.title'))}</strong><span class="kn-lib-hint"></span></div>
  <div class="kn-lib-tabs" role="tablist"><button type="button" data-tab="all">${icon('grid')}${esc(L('lib.all'))}</button><button type="button" data-tab="slides">${icon('slideshow')}${esc(L('lib.slides'))}</button><button type="button" data-tab="elements">${icon('layers')}${esc(L('lib.elements'))}</button></div>
  <div class="kn-lib-lang"></div>
  <button type="button" class="kn-btn" data-lib-pptx title="${esc(L('m.pptx'))}">${icon('upload')}<span>PowerPoint</span></button>
  <input type="search" class="kn-lib-search" placeholder="${esc(L('lib.search'))}">
  <button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-lib-body"><nav class="kn-lib-cats kn-scroll"></nav><div class="kn-lib-grid kn-scroll"></div></div></div>`,
    'is-wide is-lib',
  );
  modal.addEventListener('click', event => {
    const tabButton = event.target.closest('[data-tab]');
    const langButton = event.target.closest('[data-lib-lang]');
    const catButton = event.target.closest('[data-cat]');
    const slideTile = event.target.closest('[data-lib-slide]');
    const elementTile = event.target.closest('[data-lib-el]');
    if (event.target.closest('[data-lib-pptx]')) {
      closeModal();
      openPptxImport();
      return;
    }
    if (tabButton) {
      LIB_UI.tab = tabButton.dataset.tab;
      LIB_UI.cat = '';
    } else if (langButton) LIB_UI.lang = langButton.dataset.libLang;
    else if (catButton) LIB_UI.cat = catButton.dataset.cat;
    else if (slideTile) {
      insertLibrarySlide(slideTile.dataset.libSlide);
      return;
    } else if (elementTile) {
      closeModal();
      insertElement(elementTile.dataset.libEl);
      return;
    } else return;
    renderLibrary(modal);
  });
  modal.querySelector('.kn-lib-search').addEventListener('input', event => {
    LIB_UI.query = event.target.value.trim().toLowerCase();
    renderLibrary(modal);
  });
  renderLibrary(modal);
}

function renderLibrary(modal) {
  const lang = libLang();
  const de = lang === 'de';
  const q = LIB_UI.query;
  modal.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === LIB_UI.tab)));
  modal.querySelector('.kn-lib-lang').innerHTML = LANG.list.length > 1 ? LANG.list.map(code => `<button type="button" data-lib-lang="${code}"${code === lang ? ' class="is-on"' : ''}>${code.toUpperCase()}</button>`).join('') : '';
  modal.querySelector('.kn-lib-hint').textContent = LIB_UI.tab === 'elements' ? L('lib.hint.elements') : LIB_UI.at === null ? L('lib.hint.slides') : L('lib.hint.at', { n: LIB_UI.at + 1 });
  const slides = LIB_UI.tab === 'elements' ? [] : LIBRARY.slides.filter(item => !q || [item.id, item.title, item.titleEn, item.usage, item.usageEn, item.layout, item.category, item.categoryEn].join(' ').toLowerCase().includes(q));
  const elements = LIB_UI.tab === 'slides' ? [] : ELEMENTS.filter(def => !q || [def.id, def.de, def.en, ...THEMES.filter(theme => theme[0] === def.cat).flat()].join(' ').toLowerCase().includes(q));
  const count = id => slides.filter(item => item.theme === id).length + elements.filter(def => def.cat === id).length;
  modal.querySelector('.kn-lib-cats').innerHTML = `<button type="button" data-cat=""${LIB_UI.cat ? '' : ' class="is-on"'}>${esc(L('lib.allthemes'))}<span>${slides.length + elements.length}</span></button>${THEMES.filter(([id]) => count(id))
    .map(([id, nameDe, nameEn]) => `<button type="button" data-cat="${id}"${LIB_UI.cat === id ? ' class="is-on"' : ''}>${esc(de ? nameDe : nameEn)}<span>${count(id)}</span></button>`)
    .join('')}`;
  const slideTile = item => `<button type="button" class="kn-lib-tile" data-lib-slide="${esc(item.id)}">${thumbHTML()}<span class="kn-lib-meta"><b>${esc(de ? item.title : item.titleEn || item.title)}</b><span>${esc((de ? item.usage : item.usageEn || item.usage).split('\n')[0].replace(/^(WANN|WHEN):\s*/, ''))}</span></span></button>`;
  const elementTile = def => `<button type="button" class="kn-lib-tile is-el" data-lib-el="${def.id}"><span class="kn-el-prev"><span class="kn-el-stage">${def.html((textDe, textEn) => esc(de ? textDe : textEn))}</span></span><span class="kn-lib-meta"><b>${esc(de ? def.de : def.en)}</b><span>${esc(L('lib.element'))}</span></span></button>`;
  const sections = THEMES.filter(([id]) => (!LIB_UI.cat || LIB_UI.cat === id) && count(id)).map(([id, nameDe, nameEn]) => {
    const tiles = [...slides.filter(item => item.theme === id).map(slideTile), ...elements.filter(def => def.cat === id).map(elementTile)].join('');
    return `<section class="kn-lib-section"><h3>${esc(de ? nameDe : nameEn)}<span>${count(id)}</span></h3><div class="kn-lib-tiles">${tiles}</div></section>`;
  });
  const grid = modal.querySelector('.kn-lib-grid');
  grid.innerHTML = sections.join('') || `<p class="kn-lib-empty">${esc(L('lib.empty'))}</p>`;
  lazyThumbs(grid, lang);
  fitElementPreviews(grid);
}

function lazyThumbs(grid, lang) {
  const observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const item = LIBRARY.slides.find(candidate => candidate.id === entry.target.dataset.libSlide);
        const canvas = entry.target.querySelector('.kn-thumb-canvas');
        if (!item || !canvas) continue;
        const active = LANG.active;
        LANG.active = lang;
        try {
          const view = withUid(localized(librarySlide(item), lang, 'de'));
          const { el, builds } = slideElementFor(view, S.index, { static: true, fit: fitFor(view, S.index) });
          applyBuild(el, builds - 1);
          canvas.appendChild(el);
        } catch (error) {
          console.warn('Bibliothek:', item.id, error);
        } finally {
          LANG.active = active;
        }
      }
    },
    { root: grid, rootMargin: '200px' },
  );
  grid.querySelectorAll('[data-lib-slide]').forEach(tile => observer.observe(tile));
}

function fitElementPreviews(grid) {
  requestAnimationFrame(() => {
    grid.querySelectorAll('.kn-el-stage').forEach(stage => {
      const el = stage.firstElementChild;
      if (!el) return;
      const def = ELEMENTS.find(item => item.id === stage.closest('[data-lib-el]').dataset.libEl);
      if (def.w) el.style.width = `${def.w}px`;
      if (def.h) el.style.height = `${def.h}px`;
      enhance(stage);
      if (el.matches('svg.kn-conn')) {
        const g = connPoints(el.getAttribute('data-pts'));
        const xs = [g.p0[0], g.p2[0], bezMid(g)[0]];
        const ys = [g.p0[1], g.p2[1], bezMid(g)[1]];
        const [x0, y0] = [Math.min(...xs) - 30, Math.min(...ys) - 40];
        el.setAttribute('viewBox', `${x0} ${y0} ${Math.max(...xs) - x0 + 30} ${Math.max(...ys) - y0 + 40}`);
        el.style.height = `${Math.round(((Math.max(...ys) - y0 + 40) / (Math.max(...xs) - x0 + 30)) * (def.w || 400))}px`;
      }
      el.classList.add('is-in');
      const box = stage.parentElement.getBoundingClientRect();
      const w = el.offsetWidth || 1;
      const h = el.offsetHeight || 1;
      const scale = Math.min((box.width - 24) / w, (box.height - 20) / h, 0.6);
      stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    });
  });
}

function insertLibrarySlide(id) {
  const item = LIBRARY.slides.find(entry => entry.id === id);
  if (!item) return;
  closeModal();
  pushUndo();
  const slide = ensureSlideId(withUid(adaptToDeck(librarySlide(item), 'de')));
  delete slide.archetype;
  const at = LIB_UI.at === null ? S.index + 1 : Math.max(0, Math.min(LIB_UI.at, DECK.slides.length));
  LIB_UI.at = null;
  DECK.slides.splice(at, 0, slide);
  markDirty();
  show(at, 0, false);
}

