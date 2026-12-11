/* Light / dark: deck mode in the head block (mode: light), a slide may differ (mode: light|dark on the slide). */
function setDeckMode(mode) {
  commitActiveEdit();
  pushUndo();
  if (mode === 'light') DECK.meta.mode = 'light';
  else delete DECK.meta.mode;
  // Slides that only repeated the deck mode lose their override.
  DECK.slides.forEach(slide => {
    if (String(slide.mode || '').toLowerCase() === (mode === 'light' ? 'light' : 'dark')) delete slide.mode;
  });
  afterModeChange(L(mode === 'light' ? 'mode.deck.light' : 'mode.deck.dark'));
}

function setSlideMode(index, mode) {
  const slide = DECK.slides[index];
  if (!slide) return;
  commitActiveEdit();
  pushUndo();
  const deck = DECK.meta.mode === 'light' ? 'light' : 'dark';
  if (!mode || mode === deck) delete slide.mode;
  else slide.mode = mode;
  afterModeChange(L(slideMode(slide) === 'light' ? 'mode.slide.light' : 'mode.slide.dark', { n: index + 1 }));
}

const toggleSlideMode = index => setSlideMode(index, slideMode(DECK.slides[index]) === 'light' ? 'dark' : 'light');

function afterModeChange(message) {
  markDirty();
  show(S.index, S.edit ? (S.editStep ?? S.builds - 1) : S.build, false);
  sidebarRender(true);
  if (UI.modal?.querySelector('.kn-modepick')) openModeDialog();
  toast(message, 2200);
}

function openModeDialog() {
  commitActiveEdit();
  const deck = DECK.meta.mode === 'light' ? 'light' : 'dark';
  const slide = DECK.slides[S.index];
  const own = ['light', 'dark'].includes(String(slide.mode || '').toLowerCase()) ? String(slide.mode).toLowerCase() : '';
  const seg = (group, value, current, iconName, label) => `<button type="button" class="kn-seg${value === current ? ' is-on' : ''}" data-${group}="${value}" aria-pressed="${value === current}">${iconName ? icon(iconName) : ''}<span>${esc(label)}</span></button>`;
  const others = DECK.slides.map((s, i) => (String(s.mode || '').toLowerCase() && ['light', 'dark'].includes(String(s.mode).toLowerCase()) ? i + 1 : 0)).filter(Boolean);
  openModal(
    `<div class="kn-modepick"><header class="kn-modal-head"><div><strong>${esc(L('mode.title'))}</strong><span>${esc(L('mode.lead'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
<div class="kn-modepick-body">
<section><h3>${esc(L('mode.deck'))} <span class="kn-modepick-keys"><kbd>D</kbd></span></h3><div class="kn-segs">${seg('deck', 'dark', deck, 'darkMode', L('mode.dark'))}${seg('deck', 'light', deck, 'lightMode', L('mode.light'))}</div></section>
<section><h3>${esc(L('mode.slide', { n: S.index + 1 }))} <span class="kn-modepick-keys"><kbd>Shift</kbd>+<kbd>D</kbd></span></h3><div class="kn-segs">${seg('slide', '', own, '', L('mode.inherit'))}${seg('slide', 'dark', own, 'darkMode', L('mode.dark'))}${seg('slide', 'light', own, 'lightMode', L('mode.light'))}</div></section>
<p class="kn-modepick-note">${esc(others.length ? L('mode.others', { list: others.join(', ') }) : L('mode.none'))}</p>
${others.length ? `<button type="button" class="kn-btn" data-reset>${icon('replay')}${esc(L('mode.reset'))}</button>` : ''}
</div></div>`,
    'is-mode',
  );
  UI.modal.addEventListener('click', event => {
    const button = event.target.closest('[data-deck], [data-slide], [data-reset]');
    if (!button) return;
    if (button.dataset.deck !== undefined) setDeckMode(button.dataset.deck);
    else if (button.dataset.slide !== undefined) setSlideMode(S.index, button.dataset.slide || null);
    else {
      commitActiveEdit();
      pushUndo();
      DECK.slides.forEach(s => delete s.mode);
      afterModeChange(L('mode.resetdone'));
    }
  });
}

function moveSlideTo(from, to) {
  if (from === to || to < 0 || to >= DECK.slides.length || !DECK.slides[from]) return;
  commitActiveEdit();
  pushUndo();
  const [slide] = DECK.slides.splice(from, 1);
  DECK.slides.splice(to, 0, slide);
  markDirty();
  show(to, 0, false);
}

/** Keeps toolbar, notes drawer and presenter notes in step with the deck. */
function studioSync(light = false) {
  const toolbar = $('.kn-toolbar');
  if (toolbar) {
    const slide = DECK.slides[S.index];
    const mode = slide.build === 'all' || slide.build === 'step' ? slide.build : LAYOUTS[slide.layout].mode;
    $('.kn-tool-count', toolbar).textContent = `${pad(S.index + 1)} / ${pad(DECK.slides.length)}`;
    $('.kn-tool-layout', toolbar).textContent = L(`layout.${slide.layout}`);
    $('.kn-tool-build', toolbar).textContent = L(mode === 'step' ? 't.step' : 't.all');
    const seconds = Number(slide.duration);
    $('.kn-tool-timing', toolbar).textContent = seconds > 0 ? `${seconds}s` : '';
    $('[data-t="undo"]', toolbar).disabled = !HISTORY.past.length;
    $('[data-t="redo"]', toolbar).disabled = !HISTORY.future.length;
    $('[data-t="up"]', toolbar).disabled = S.index === 0;
    $('[data-t="down"]', toolbar).disabled = S.index === DECK.slides.length - 1;
    $('[data-t="save"]', toolbar).classList.toggle('is-dirty', S.dirty);
    $('[data-t="data"]', toolbar).hidden = !GRID_SCHEMAS[slide.layout];
    const modeButton = $('[data-t="mode"]', toolbar);
    modeButton.innerHTML = icon(slideMode(slide) === 'light' ? 'lightMode' : 'darkMode');
    modeButton.title = `${L('t.mode')} · ${L(slideMode(slide) === 'light' ? 'mode.light' : 'mode.dark')} (D / Shift+D)`;
    $('[data-t="copylink"]', toolbar).hidden = !serverMode() || HOST.on;
    $('[data-t="save"]', toolbar).hidden = serverMode();
    $('[data-t="download"]', toolbar).hidden = !serverMode();
    const state = $('.kn-save-state', toolbar);
    state.hidden = !serverMode();
    state.dataset.state = SERVER.state || 'saved';
    state.textContent = L(`save.${SERVER.state || 'saved'}`);
    state.title = state.textContent;
    const advanced = ADV.mode === 'advanced';
    $('[data-t="simple"]', toolbar).setAttribute('aria-checked', String(!advanced));
    $('[data-t="advanced"]', toolbar).setAttribute('aria-checked', String(advanced));
    const sel = advanced && ADV.sel && ADV.sel.isConnected ? ADV.sel : null;
    $('.kn-tool-sel', toolbar).hidden = !sel;
    if (sel) {
      const many = multiActive();
      $('.kn-tool-sel-label', toolbar).textContent = many ? L('sel.count', { n: ADV.multi.length }) : selectionLabel(sel);
      $('[data-t="selParent"]', toolbar).disabled = many || !parentSelectable(sel);
      $('[data-t="selDup"]', toolbar).disabled = many || !(selectionKey(sel)?.startsWith('e:') || sel.dataset.item !== undefined);
      ['selSmaller', 'selBigger', 'selReset'].forEach(name => ($(`[data-t="${name}"]`, toolbar).disabled = many));
      $('[data-t="selGroup"]', toolbar).hidden = !canGroup();
      $('[data-t="selUngroup"]', toolbar).hidden = !canUngroup();
    }
    const hidden = advanced ? hiddenCount() : 0;
    $('.kn-tool-unhide', toolbar).hidden = !hidden;
    $('.kn-tool-unhide-label', toolbar).textContent = L('sel.unhide', { n: hidden });
    const notes = $('.kn-notes-drawer textarea');
    if (notes && document.activeElement !== notes) notes.value = notesOf(slide);
    const label = $('.kn-notes-slide');
    if (label) label.textContent = `${L('p.slide')} ${S.index + 1}${LANG.list.length > 1 ? ` · ${LANG.active.toUpperCase()}` : ''}`;
    const hint = $('.kn-notes-hint');
    if (hint) hint.textContent = L(advanced ? 't.hint.adv' : 't.hint');
    renderInspector();
  }
  sidebarSync();
  stepsSync();
  if (!light) return;
  if (P.win && !P.win.closed && P.win.document.activeElement !== P.win.document.querySelector('.kp-notes-text')) {
    const pn = P.win.document.querySelector('.kp-notes-text');
    if (pn) pn.value = notesOf(DECK.slides[S.index]);
  }
}

/** Edit mode shows the last click step; earlier steps reveal text that later steps cover. */
function stepsSync() {
  let pill = $('.kn-steps');
  if (!S.edit || S.builds < 2) return pill?.remove();
  if (!pill) {
    document.body.insertAdjacentHTML('beforeend', `<div class="kn-steps" data-ui role="group"><button type="button" class="kn-icon-btn" data-step="-1" aria-label="${esc(L('steps.prev'))}">${icon('chevronLeft')}</button><span></span><button type="button" class="kn-icon-btn" data-step="1" aria-label="${esc(L('steps.next'))}">${icon('chevronRight')}</button></div>`);
    pill = $('.kn-steps');
    pill.addEventListener('click', event => {
      const button = event.target.closest('[data-step]');
      if (!button) return;
      commitActiveEdit();
      const current = S.editStep === null ? S.builds - 1 : S.editStep;
      S.editStep = clamp(current + Number(button.dataset.step), 0, S.builds - 1);
      show(S.index, 0, false);
    });
  }
  const step = S.editStep === null ? S.builds - 1 : Math.min(S.editStep, S.builds - 1);
  pill.title = L('steps.hint');
  pill.querySelector('span').textContent = L('steps.label', { n: step + 1, of: S.builds });
  pill.querySelector('[data-step="-1"]').disabled = step === 0;
  pill.querySelector('[data-step="1"]').disabled = step === S.builds - 1;
}

/** Edit affordances on the rendered slide: remove/add buttons for list items, image overlays. */
function decorateForEdit(el) {
  const ensurePositioned = node => {
    if (getComputedStyle(node).position === 'static') node.style.position = 'relative';
  };
  const advanced = ADV.mode === 'advanced';
  if (LANG.active !== LANG.base) {
    const slide = DECK.slides[S.index];
    el.querySelectorAll('[data-f]').forEach(node => {
      const path = node.dataset.f;
      const target = langPath(path).split('|')[0];
      if (target !== path.split('|')[0] && getPath(slide, target) === undefined && getPath(slide, path) !== undefined) node.classList.add('kn-untranslated');
    });
  }
  if (!advanced) {
    el.querySelectorAll('[data-item]').forEach(item => {
      ensurePositioned(item);
      item.insertAdjacentHTML('beforeend', `<button type="button" class="kn-ed-del" data-ui data-del="${item.dataset.item}" title="${esc(L('item.remove'))}" aria-label="${esc(L('item.remove'))}">${icon('close')}</button>`);
    });
  }
  el.querySelectorAll('[data-list]').forEach(list => {
    ensurePositioned(list);
    list.insertAdjacentHTML('beforeend', `<button type="button" class="kn-ed-add" data-ui data-add="${list.dataset.list}">${icon('add')}<span>${esc(L('item.add'))}</span></button>`);
  });
  placeAddButtons(el);
  el.querySelectorAll(MEDIA_SLOTS).forEach(slot => {
    if (advanced) return;
    const target = slot.matches('img, video') ? slot.parentElement : slot;
    if (!target || target.querySelector(':scope > .kn-ed-img')) return;
    ensurePositioned(target);
    const filled = slot.matches('img, video') || slot.querySelector('img, video');
    const path = slot.dataset.img !== undefined ? ` data-path="${slot.dataset.img}"` : '';
    const k = slot.dataset.k !== undefined ? ` data-k-ref="${slot.dataset.k}"` : '';
    target.insertAdjacentHTML('beforeend', `<span class="kn-ed-img" data-ui${path}${k}>${icon('image')}${esc(L('img.replace'))}${filled ? `<button type="button" class="kn-ed-imgdel" data-img-remove title="${esc(L('img.remove'))}">${icon('delete')}</button>` : ''}</span>`);
  });
  decorateTables(el);
  const slide = DECK.slides[S.index];
  const dataHost = GRID_SCHEMAS[slide.layout] && el.querySelector('.kn-table, [data-el="chart"], [data-list="items"]');
  if (dataHost) {
    ensurePositioned(dataHost);
    dataHost.insertAdjacentHTML('beforeend', `<button type="button" class="kn-ed-data" data-ui data-grid-open>${icon('grid')}<span>${esc(L('t.data'))}</span></button>`);
  }
}

const ADD_SPOTS = [
  '',
  'top:-54px;bottom:auto;right:0;left:auto;transform:none',
  'top:auto;bottom:-54px;right:auto;left:0;transform:none',
  'top:-54px;bottom:auto;right:auto;left:0;transform:none',
  'top:0;bottom:auto;right:0;left:auto;transform:none',
  'top:auto;bottom:0;right:-150px;left:auto;transform:none',
];

/** "Add" buttons must never sit on a text: try the corners around the list until one is free and on the slide. */
function placeAddButtons(el) {
  const buttons = [...el.querySelectorAll('.kn-ed-add')];
  if (!buttons.length) return;
  const frame = el.getBoundingClientRect();
  // Text lines, not whole boxes: a wide paragraph with a short text leaves room beside it.
  const linesOf = node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter(rect => rect.width && rect.height);
    return lines.length && !node.matches(MEDIA_SLOTS) ? lines : [node.getBoundingClientRect()];
  };
  const fields = [...el.querySelectorAll(`${TEXT_FIELDS}, ${MEDIA_SLOTS}`)].flatMap(linesOf).filter(rect => rect.width && rect.height);
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const fits = rect => rect.left >= frame.left && rect.right <= frame.right && rect.top >= frame.top && rect.bottom <= frame.bottom && !fields.some(field => overlaps(rect, field));
  const placed = [];
  for (const button of buttons) {
    const spot = ADD_SPOTS.find(css => {
      button.style.cssText = css;
      const rect = button.getBoundingClientRect();
      return fits(rect) && !placed.some(other => overlaps(rect, other));
    });
    if (spot === undefined) button.style.cssText = '';
    placed.push(button.getBoundingClientRect());
  }
}

const MEDIA_SLOTS = '[data-img], img[data-k], video[data-k]';
const TEXT_FIELDS = '[data-f], [data-k]:not(img, video)';

function imageTargetOf(node) {
  const overlay = node.closest('.kn-ed-img');
  if (overlay) return { path: overlay.dataset.path, k: overlay.dataset.kRef };
  const slot = node.closest(MEDIA_SLOTS);
  if (!slot) return null;
  return { path: slot.dataset.img, k: slot.dataset.img === undefined ? slot.dataset.k : undefined };
}

function onEditMouseDown(event) {
  if (!S.edit || event.button !== 0) return;
  if (DRAW.tool) {
    startDraw(event);
    return;
  }
  if (event.target.closest('[data-grid-open]')) {
    event.preventDefault();
    commitActiveEdit();
    openDataEditor();
    return;
  }
  const tableTool = event.target.closest('[data-tbl]');
  if (tableTool) {
    event.preventDefault();
    commitActiveEdit();
    onTableTool(tableTool);
    return;
  }
  if (isAdvanced()) {
    advMouseDown(event);
    return;
  }
  const target = event.target;
  if (EDIT.el && EDIT.el.contains(target)) return;
  const del = target.closest('[data-del]');
  const add = target.closest('[data-add]');
  const imgRemove = target.closest('[data-img-remove]');
  if (del || add || imgRemove) {
    event.preventDefault();
    const image = imgRemove ? imageTargetOf(imgRemove) : null;
    commitActiveEdit();
    if (del) removeItem(del.dataset.del);
    if (add) addItem(add.dataset.add);
    if (image) setImage(image, '');
    return;
  }
  const iconNode = iconTargetOf(target);
  if (iconNode && !target.closest('.kn-ed-img, [data-ui]')) {
    event.preventDefault();
    commitActiveEdit();
    pickIcon(iconNode);
    return;
  }
  const field = target.closest(TEXT_FIELDS);
  if (field && !target.closest('.kn-ed-img')) {
    event.preventDefault();
    const { clientX: x, clientY: y } = event;
    const hadEdit = Boolean(EDIT.el);
    const key = fieldSelector(field);
    commitActiveEdit();
    // Committing re-renders the slide and longer text can move the clicked field: find it again by key.
    const fresh = hadEdit ? currentEl()?.querySelector(key) || document.elementFromPoint(x, y)?.closest(TEXT_FIELDS) : field;
    if (fresh) startEdit(fresh, x, y);
    return;
  }
  const image = imageTargetOf(target);
  if (image) {
    event.preventDefault();
    commitActiveEdit();
    pickImage(image);
    return;
  }
  if (EDIT.el) commitActiveEdit();
}

const fieldSelector = el => (el.dataset.f !== undefined ? `[data-f="${CSS.escape(el.dataset.f)}"]` : `[data-k="${CSS.escape(el.dataset.k)}"]`);

function startEdit(el, x, y, caret = 'point') {
  const slide = DECK.slides[S.index];
  EDIT.el = el;
  EDIT.path = el.dataset.f;
  EDIT.k = el.dataset.k;
  EDIT.raw = el.hasAttribute('data-raw');
  if (el.hasAttribute('data-empty')) {
    el.textContent = '';
    el.removeAttribute('data-empty');
  }
  if (EDIT.raw) el.textContent = getText(slide, EDIT.path) || '';
  el.contentEditable = 'true';
  el.classList.add('is-editing');
  richStart(el);
  el.focus({ preventScroll: true });
  const selection = window.getSelection();
  const range = caret === 'point' && document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  selection.removeAllRanges();
  if (range && el.contains(range.startContainer) && el.textContent) selection.addRange(range);
  else {
    const all = document.createRange();
    all.selectNodeContents(el);
    if (caret !== 'all') all.collapse(false);
    if (el.textContent || caret !== 'all') selection.addRange(all);
  }
  el.addEventListener('keydown', onEditKey);
  el.addEventListener('blur', onEditBlur);
  el.addEventListener('paste', onEditPaste);
  // The deck only changes when the edit is committed: the host has to know about typed text before that.
  el.addEventListener('input', hostTyping);
}

function onEditKey(event) {
  // Ctrl+S must reach the global handler, or the browser's own "save page" opens.
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') return;
  event.stopPropagation();
  if (event.isComposing) return;
  if (event.key === 'Escape') {
    // Like PowerPoint: Escape finishes editing and keeps the text (Ctrl+Z brings the old one back).
    event.preventDefault();
    commitActiveEdit();
    return;
  }
  if (!EDIT.raw && richKey(event)) return;
  if (event.key !== 'Enter') return;
  const mod = event.ctrlKey || event.metaKey;
  const multi = EDIT.el.hasAttribute('data-multi') || EDIT.k !== undefined;
  if (!mod && (EDIT.raw || multi || event.shiftKey)) {
    event.preventDefault();
    document.execCommand('insertLineBreak');
    return;
  }
  event.preventDefault();
  commitActiveEdit();
}

function onEditBlur() {
  setTimeout(() => {
    if (EDIT.el && document.activeElement !== EDIT.el) commitActiveEdit();
  }, 0);
}

function onEditPaste(event) {
  event.preventDefault();
  // Windows line ends and tabs from Word/PowerPoint would end up as stray characters in the script.
  let text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
  if (!EDIT.raw) text = text.replace(/\t/g, ' ');
  document.execCommand('insertText', false, text);
}

function commitActiveEdit(cancel = false) {
  const el = EDIT.el;
  if (!el) return;
  EDIT.el = null;
  richEnd();
  el.removeEventListener('keydown', onEditKey);
  el.removeEventListener('blur', onEditBlur);
  el.removeEventListener('paste', onEditPaste);
  el.removeEventListener('input', hostTyping);
  el.contentEditable = 'false';
  el.classList.remove('is-editing');
  const slide = DECK.slides[S.index];
  if (!cancel) {
    if (EDIT.k !== undefined) {
      const holder = document.createElement('template');
      holder.innerHTML = el.innerHTML;
      holder.content.querySelectorAll('[data-ui]').forEach(node => node.remove());
      sanitizeTree(holder.content);
      const html = holder.innerHTML;
      pushUndo();
      if (patchCustom(slide, EDIT.k, node => (node.innerHTML = html), 'data-k', [customTextField(slide, EDIT.k)])) markDirty();
      else HISTORY.past.pop();
    } else if (EDIT.path) {
      const value = EDIT.raw ? el.innerText.replace(/\n+$/, '') : unfmt(el).replace(/^\s+|\s+$/g, '').replace(/\n{3,}/g, '\n\n');
      const before = getText(slide, EDIT.path) ?? '';
      if (value !== String(before)) {
        pushUndo();
        setText(slide, EDIT.path, value);
        markDirty();
      }
    }
  }
  // Typed and left as it was (or cancelled): the host hears that nothing is unsaved after all.
  hostDirty();
  show(S.index, 0, false);
}

function addItem(listPath) {
  const slide = DECK.slides[S.index];
  pushUndo();
  if (listPath === 'chips') {
    for (const key of Object.keys(slide).filter(name => baseOf(name) === 'chips').concat(slide.chips ? [] : ['chips'])) slide[key] = [...(slide[key] || []), L('new.point')];
  } else {
    const list = Array.isArray(slide[listPath]) ? slide[listPath] : (slide[listPath] = []);
    const last = list[list.length - 1];
    const item = {};
    if (last && typeof last === 'object') {
      for (const key of Object.keys(last)) {
        if (key === 'icon' || key === 'tone') item[key] = last[key];
        else if (['title', 'name', 'label'].includes(key)) item[key] = L('new.point');
        else if (key === 'value') item[key] = '0';
      }
    }
    if (!Object.keys(item).some(key => ['title', 'name', 'label'].includes(key))) item.title = L('new.point');
    list.push(item);
  }
  markDirty();
  show(S.index, 0, false);
}

function removeItem(path) {
  const slide = DECK.slides[S.index];
  const [list, index] = path.split('.');
  if (!Array.isArray(slide[list])) return;
  pushUndo();
  slide[list].splice(Number(index), 1);
  for (const key of Object.keys(slide)) if (key !== list && baseOf(key) === list && Array.isArray(slide[key])) slide[key].splice(Number(index), 1);
  shiftTweaks(slide, list, Number(index), -1);
  if (!slide[list].length) delete slide[list];
  markDirty();
  show(S.index, 0, false);
}

/* Images --------------------------------------------------------------------------------------- */
function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function imageToDataUrl(file, crop = null) {
  const type = imageTypeOf(file);
  if (type === 'image/svg+xml' || type === 'image/gif') return readAsDataUrl(typedBlob(file, type));
  const image = await decodeImage(file);
  try {
    const c = crop || { l: 0, t: 0, r: 0, b: 0 };
    const sw = image.width * (1 - c.l - c.r);
    const sh = image.height * (1 - c.t - c.b);
    const scale = Math.min(1, 2400 / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image.source, image.width * c.l, image.height * c.t, sw, sh, 0, 0, w, h);
    let alpha = type === 'image/png' || type === 'image/webp';
    if (alpha) {
      try {
        const data = ctx.getImageData(0, 0, w, h).data;
        alpha = false;
        for (let i = 3; i < data.length; i += 4 * 61) {
          if (data[i] < 250) {
            alpha = true;
            break;
          }
        }
      } catch {
        /* pixel access blocked (privacy settings): keep PNG */
      }
    }
    return canvas.toDataURL(alpha ? 'image/png' : 'image/jpeg', 0.86);
  } catch (error) {
    // Canvas blocked or out of memory: the original file still works if browsers can show it.
    if (!crop && /^image\/(png|jpeg|webp|avif)$/.test(type) && file.size < 12e6) return readAsDataUrl(typedBlob(file, type));
    throw error;
  } finally {
    image.done();
  }
}

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg' };
/** MIME type, also for files that arrive without one (drag & drop from some apps). */
const imageTypeOf = file => file.type || IMAGE_TYPES[String(file.name || '').toLowerCase().match(/\.(\w+)$/)?.[1]] || '';
const typedBlob = (file, type) => (file.type || !type ? file : new Blob([file], { type }));

/** createImageBitmap first; older Safari and some files only decode through an <img>. */
async function decodeImage(file) {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  }
}

function pickImage(target) {
  if (HOST.on && HOST.media) return hostPickImage(target, () => pickFromDevice(target));
  pickFromDevice(target);
}

function pickFromDevice(target) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*,video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov';
  input.addEventListener('change', () => {
    if (input.files && input.files[0]) setImageFromFile(target, input.files[0]);
  });
  input.click();
}

/** Videos are embedded as they are: the file must stay small enough to open quickly and to save online. */
async function videoToDataUrl(file) {
  const mb = file.size / 1e6;
  if (mb > 200) throw Object.assign(new Error('too big'), { toast: L('vid.tooBig', { mb: Math.round(mb) }) });
  if (serverMode() && mb > 3.5) toast(L('vid.online', { mb: mb.toFixed(1) }), 9000);
  else if (mb > 40) toast(L('vid.large', { mb: Math.round(mb) }), 7000);
  const type = imageTypeOf(file).replace('video/x-m4v', 'video/mp4');
  return readAsDataUrl(typedBlob(file, type));
}

async function setImageFromFile(target, file) {
  let url;
  try {
    url = imageTypeOf(file).startsWith('video/') ? await videoToDataUrl(file) : await imageToDataUrl(file);
  } catch (error) {
    console.error('Keynote Studio: image not readable', { name: file.name, type: file.type, size: file.size }, error);
    toast(error.toast || L('img.unreadable', { name: file.name || 'Bild' }), 7000);
    return;
  }
  const id = uid(6);
  DECK.assets[id] = url;
  try {
    setImage(target, `asset:${id}`);
  } catch (error) {
    console.error('Keynote Studio: image could not be placed', error);
    toast(L('img.failed'), 5000);
  }
}

function setImage(target, ref) {
  const slide = DECK.slides[S.index];
  pushUndo();
  if (target.path !== undefined && target.path !== null) setPath(slide, target.path, ref);
  else if (target.k !== undefined) {
    const tag = isVideoRef(ref) ? 'video' : 'img';
    const fresh = node => {
      const media = node.ownerDocument.createElement(tag);
      for (const { name, value } of node.attributes || []) if (!/^(src|srcset|alt|loading|decoding|muted|loop|playsinline|controls|poster|preload)$/.test(name)) media.setAttribute(name, value);
      if (tag === 'video') ['muted', 'loop', 'playsinline'].forEach(name => media.setAttribute(name, ''));
      else media.setAttribute('alt', node.getAttribute?.('alt') || '');
      media.setAttribute('src', ref);
      return media;
    };
    patchCustom(slide, target.k, node => {
      if (node.matches('img, video')) {
        if (!ref) node.removeAttribute('src');
        else if (node.tagName.toLowerCase() === tag) node.setAttribute('src', ref);
        else node.replaceWith(fresh(node));
      } else node.replaceChildren(...(ref ? [fresh({ ownerDocument: node.ownerDocument })] : []));
    });
  }
  markDirty();
  show(S.index, 0, false);
}

const isVideoRef = ref => SAFE_VIDEO.test(String(ref || '').startsWith('asset:') ? DECK.assets[String(ref).slice(6)] || '' : String(ref || ''));

function imageSlotAt(x, y) {
  const hit = document.elementFromPoint(x, y);
  return hit ? imageTargetOf(hit) : null;
}

function firstImageSlot() {
  const slots = $$(MEDIA_SLOTS, currentEl() || document);
  if (!slots.length) return null;
  const empty = slots.find(slot => slot.classList.contains('is-empty')) || slots[0];
  return { path: empty.dataset.img, k: empty.dataset.img === undefined ? empty.dataset.k : undefined };
}

function setupDrop() {
  const hasFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');
  window.addEventListener('dragover', event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    UI.root.classList.add('is-dropping');
  });
  window.addEventListener('dragleave', event => {
    if (!event.relatedTarget) UI.root.classList.remove('is-dropping');
  });
  window.addEventListener('drop', async event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    UI.root.classList.remove('is-dropping');
    const file = event.dataTransfer.files[0];
    if (!file) return;
    if (/\.html?$/i.test(file.name) || file.type === 'text/html') {
      openStudioFile(await file.text());
      return;
    }
    if (/\.(md|markdown|txt)$/i.test(file.name) || file.type.startsWith('text/')) {
      openImport(await file.text());
      return;
    }
    if (!/^(image|video)\//.test(imageTypeOf(file))) return;
    const { clientX: x, clientY: y } = event;
    if (!S.edit) setEdit(true);
    const target = imageSlotAt(x, y) || firstImageSlot();
    if (target) setImageFromFile(target, file);
    else toast(UI_LANG === 'en' ? 'This slide has no image slot – try the layout “Image + text”.' : 'Diese Folie hat keinen Bild- oder Videoplatz – dafür passt das Layout „Bild + Text“.', 4000);
  });
  // An AI answer on the clipboard: Ctrl+V anywhere in the studio opens the import (not while typing in a field).
  window.addEventListener('paste', event => {
    const target = event.target;
    if ((isTyping(target) && target.type !== 'checkbox') || (UI.modal && !UI.modal.classList.contains('is-ai'))) return;
    const text = event.clipboardData?.getData('text/plain') || '';
    if (!text.trim() || !looksLikeDeck(text)) return;
    event.preventDefault();
    openImport(text);
  });
}

/* Modals, menu, pickers ------------------------------------------------------------------------ */
function openModal(html, cls = '') {
  closeModal();
  closeMenu();
  document.body.insertAdjacentHTML('beforeend', `<div class="kn-modal ${cls}" role="dialog" aria-modal="true"><div class="kn-modal-box">${html}</div></div>`);
  UI.modal = $('.kn-modal');
  UI.modal.addEventListener('mousedown', event => {
    if (event.target === UI.modal) closeModal();
  });
  UI.modal.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) closeModal();
  });
  return UI.modal;
}

function closeModal() {
  if (!UI.modal) return;
  UI.modal.remove();
  UI.modal = null;
  UI.viewport.focus({ preventScroll: true });
  setTimeout(maybeLinkHint, 300);
}

function toggleMenu(button) {
  if (closeMenu()) return;
  const items = [
    ...(DOC.home ? [['site', 'home', L('home.title')]] : []),
    ...(HOST.on ? [] : serverMode() ? [['home', 'home', L(collabOn() ? 'collab.workspace' : 'home.title')], ['copylink', collabOn() ? 'people' : 'link', L(collabOn() ? 'collab.invite.title' : 't.link')]] : [['save', 'save', L('m.save')], ...(window.showSaveFilePicker ? [['saveas', 'saveAs', L('m.saveas')]] : [])]),
    ['download', 'download', L('m.download')],
    ...(SERVER.info ? [['link', 'eye', L('m.link')]] : []),
    ['ai', 'sparkle', L('m.ai')],
    ['pptx', 'upload', L('m.pptx')],
    ['pdf', 'print', L('m.pdf')],
    ['pptxout', 'slideshow', L('m.pptxout')],
    ['help', 'help', L('m.help')],
  ];
  UI.root.insertAdjacentHTML('beforeend', `<div class="kn-menu" role="menu">${items.map(([id, iconName, label]) => `<button type="button" role="menuitem" data-m="${id}">${icon(iconName)}<span>${esc(label)}</span></button>`).join('')}</div>`);
  UI.menu = $('.kn-menu');
  button.setAttribute('aria-expanded', 'true');
  UI.menu.addEventListener('click', event => {
    const item = event.target.closest('[data-m]');
    if (!item) return;
    closeMenu();
    ({ site: () => location.assign(DOC.home), home: () => (collabOn() ? goWorkspace() : openHomeDialog()), copylink: () => (collabOn() ? openInvite() : copyEditLink()), save: () => saveFile(), saveas: () => saveFile('as'), download: () => saveFile('download'), link: copyViewLink, ai: () => openAiDialog(), pptx: () => openPptxImport(), pdf: exportPdf, pptxout: exportPptx, help: openHelp })[item.dataset.m]();
  });
  setTimeout(() => document.addEventListener('pointerdown', outsideMenu), 0);
}

function outsideMenu(event) {
  if (UI.menu && !UI.menu.contains(event.target) && !event.target.closest('[data-act="menu"]')) closeMenu();
}

function closeMenu() {
  if (!UI.menu) return false;
  UI.menu.remove();
  UI.menu = null;
  document.removeEventListener('pointerdown', outsideMenu);
  $('[data-act="menu"]', UI.controls)?.setAttribute('aria-expanded', 'false');
  return true;
}

function openLayoutPicker(mode) {
  commitActiveEdit();
  const names = Object.keys(LAYOUTS);
  const desc = LAYOUT_DESC[UI_LANG] || LAYOUT_DESC.de;
  const current = DECK.slides[S.index].layout;
  const tiles = names
    .map(name => `<button type="button" class="kn-pick${mode === 'change' && name === current ? ' is-current' : ''}" data-layout="${name}">${thumbHTML()}<span class="kn-pick-text"><b>${esc(L(`layout.${name}`))}</b><span>${esc(desc[name] || '')}</span></span></button>`)
    .join('');
  const modal = openModal(`<div class="kn-picker"><header class="kn-modal-head"><div><strong>${esc(L(mode === 'new' ? 'pick.new' : 'pick.change'))}</strong><span>${names.length} Layouts</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header><div class="kn-picker-grid kn-scroll">${tiles}</div></div>`, 'is-wide');
  modal.querySelectorAll('.kn-pick').forEach(tile => {
    const sample = withUid({ layout: tile.dataset.layout, ...LAYOUTS[tile.dataset.layout].sample() });
    const canvas = tile.querySelector('.kn-thumb-canvas');
    const { el, builds } = slideElementFor(sample, S.index, { static: true });
    applyBuild(el, builds - 1);
    canvas.appendChild(el);
  });
  modal.addEventListener('click', event => {
    const tile = event.target.closest('[data-layout]');
    if (!tile) return;
    const name = tile.dataset.layout;
    closeModal();
    pushUndo();
    if (mode === 'new') {
      DECK.slides.splice(S.index + 1, 0, withUid({ layout: name, ...LAYOUTS[name].sample() }));
      markDirty();
      show(S.index + 1, 0, false);
    } else {
      const slide = DECK.slides[S.index];
      slide.layout = name;
      for (const [key, value] of Object.entries(LAYOUTS[name].sample())) if (slide[key] === undefined) slide[key] = value;
      markDirty();
      show(S.index, 0, false);
    }
  });
}

function enableReorder(modal, done) {
  let from = null;
  modal.addEventListener('dragstart', event => {
    const tile = event.target.closest('.kn-thumb[data-index]');
    if (!tile) return;
    from = Number(tile.dataset.index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(from));
    tile.classList.add('is-dragging');
  });
  modal.addEventListener('dragover', event => {
    const tile = event.target.closest('.kn-thumb[data-index]');
    if (from === null || !tile) return;
    event.preventDefault();
    modal.querySelectorAll('.is-drop').forEach(node => node.classList.remove('is-drop'));
    tile.classList.add('is-drop');
  });
  modal.addEventListener('dragend', () => {
    from = null;
    modal.querySelectorAll('.is-drop, .is-dragging').forEach(node => node.classList.remove('is-drop', 'is-dragging'));
  });
  modal.addEventListener('drop', event => {
    const tile = event.target.closest('.kn-thumb[data-index]');
    if (from === null || !tile) return;
    event.preventDefault();
    event.stopPropagation();
    const to = Number(tile.dataset.index);
    if (to !== from) {
      pushUndo();
      const [slide] = DECK.slides.splice(from, 1);
      DECK.slides.splice(to, 0, slide);
      markDirty();
      S.index = to;
      show(to, 0, false);
      done?.();
    }
    from = null;
  });
}

/* AI script round trip ------------------------------------------------------------------------- */
/** Pasted scripts may carry JavaScript; only new or changed code needs a confirmation. */
function confirmCode(parsed, onlyChanged) {
  const code = [parsed.meta.js, ...parsed.slides.map(slide => slide.js)].filter(value => value && String(value).trim());
  if (!code.length) return true;
  const known = new Set([DECK.meta.js, ...DECK.slides.map(slide => slide.js)].filter(Boolean).map(String));
  if (onlyChanged && code.every(value => known.has(String(value)))) return true;
  if (!window.confirm(L('confirm.js'))) return false;
  trustCode(code);
  return true;
}

/** A bilingual answer without "languages:" in the head block still gets its language switch. */
function withLanguages(parsed) {
  if (parsed.meta.languages) return parsed;
  const codes = new Set();
  const scan = object => Object.keys(object).forEach(key => {
    const match = key.match(/@([a-z]{2})$/i);
    if (match) codes.add(match[1].toLowerCase());
  });
  scan(parsed.meta);
  parsed.slides.forEach(slide => {
    scan(slide);
    Object.values(slide).forEach(value => Array.isArray(value) && value.forEach(item => item && typeof item === 'object' && scan(item)));
  });
  const base = String(parsed.meta.lang || 'de').toLowerCase().slice(0, 2);
  codes.delete(base);
  if (codes.size) parsed.meta.languages = [base, ...codes].join(', ');
  return parsed;
}

/** A studio file – also one saved by an older version: its deck script and embedded pictures and videos, so the
    current engine opens (and exports) it. Parsed without running anything; only embedded data URLs are taken. */
function studioFileDeck(text) {
  if (!/id=["']?deck-script/.test(text)) return null;
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const script = (doc.getElementById('deck-script')?.textContent || '').replace(/<\\(\/script|!--)/gi, '<$1');
  if (!script.trim()) return null;
  let assets = {};
  try {
    const data = JSON.parse(doc.getElementById('deck-data')?.textContent || '{}');
    if (data && data.assets && typeof data.assets === 'object') assets = data.assets;
  } catch {
    /* without its data block the pictures stay placeholders */
  }
  const safe = Object.fromEntries(Object.entries(assets).filter(([id, url]) => /^[A-Za-z0-9_-]{1,60}$/.test(id) && typeof url === 'string' && (SAFE_IMAGE.test(url) || SAFE_VIDEO.test(url))));
  return { script, assets: safe };
}

function openStudioFile(text) {
  const found = studioFileDeck(text);
  if (!found) {
    toast(UI_LANG === 'en' ? 'This HTML file contains no presentation of the studio.' : 'Diese HTML-Datei enth\u00e4lt keine Pr\u00e4sentation des Studios.', 4000);
    return;
  }
  Object.assign(DECK.assets, found.assets);
  openImport(found.script);
}

function openImport(prefill = '') {
  commitActiveEdit();
  const modal = openModal(
    `<div class="kn-script"><header class="kn-modal-head"><div><strong>${esc(L('import.title'))}</strong><span>${esc(L('import.lead'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header><textarea class="kn-code-area kn-scroll" spellcheck="false" placeholder="---&#10;title: …&#10;---&#10;layout: title&#10;title: …"></textarea><p class="kn-script-issues" hidden></p><footer class="kn-modal-foot"><span class="kn-script-count"></span><button type="button" class="kn-btn" data-i="file">${icon('upload')}${esc(L('import.file'))}</button><button type="button" class="kn-btn" data-i="append" disabled>${icon('add')}${esc(L('import.append'))}</button><button type="button" class="kn-btn is-primary" data-i="replace" disabled>${icon('check')}${esc(L('import.replace'))}</button></footer></div>`,
    'is-wide',
  );
  const area = $('textarea', modal);
  area.value = prefill;
  const update = () => {
    const issues = [];
    const n = parseDeck(area.value, issues).slides.length;
    const ready = Boolean(area.value.trim()) && looksLikeDeck(area.value);
    $('.kn-script-count', modal).textContent = ready ? L('import.count', { n }) : L('import.none');
    const note = $('.kn-script-issues', modal);
    note.hidden = !ready || !issues.length;
    note.textContent = issues.length ? L('import.layouts', { list: issues.map(item => (UI_LANG === 'en' ? `slide ${item.slide} “${item.layout}”` : `Folie ${item.slide} „${item.layout}“`)).join(', ') }) : '';
    modal.querySelectorAll('[data-i="append"], [data-i="replace"]').forEach(button => (button.disabled = !ready));
  };
  area.addEventListener('input', update);
  update();
  setTimeout(() => area.focus(), 50);
  modal.addEventListener('click', event => {
    const button = event.target.closest('[data-i]');
    if (!button) return;
    if (button.dataset.i === 'file') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.md,.txt,.markdown,text/plain,.html,.htm';
      input.addEventListener('change', async () => {
        if (input.files && input.files[0]) {
          const text = await input.files[0].text();
          const found = /\.html?$/i.test(input.files[0].name) ? studioFileDeck(text) : null;
          if (found) Object.assign(DECK.assets, found.assets);
          area.value = found ? found.script : text;
          update();
        }
      });
      input.click();
      return;
    }
    const parsed = parseDeck(area.value);
    if (!parsed.slides.length || !confirmCode(parsed, false)) return;
    pushUndo();
    if (button.dataset.i === 'replace') {
      // An answer without head block keeps title, language and mode of the presentation.
      setDeck(withLanguages(Object.keys(parsed.meta).length ? parsed : { ...parsed, meta: { ...DECK.meta } }));
      SAVE.handle = null;
      closeModal();
      markDirty();
      show(0, 0, true);
    } else {
      const at = DECK.slides.length;
      DECK.slides.push(...parsed.slides.map(withUid));
      closeModal();
      markDirty();
      show(at, 0, true);
    }
  });
}

/* "Mit KI erstellen oder überarbeiten": three ways in a fixed order with the same names as the CMS dialog
   "Neue Präsentation → Mit KI" and the overview: "Verbundene KI", "Im Studio", "Offline-Datei".
   1. Verbundene KI (CMS only): an AI connected to the CMS changes the presentation itself; nothing to copy here.
   2. Im Studio: copy a guide for any AI, paste the answer back.
   3. Offline-Datei: for AIs that read files – this very file offline, otherwise a download (through the host in the CMS). */
/** The full guide embedded in the offline studio (absent in online views). */
const fullGuide = () => (document.getElementById('ki-anleitung')?.textContent || '').replace(/<\\(\/script|!--)/gi, '<$1').trim();

function aiPrompt(full, edit, brief = '') {
  const languages = String(DECK.meta.languages || '').split(/[\s,|/;]+/).filter(Boolean);
  const lang = languages.length > 1 ? L('ai.p.lang.both') : L(/^en/i.test(String(DECK.meta.lang || '')) ? 'ai.p.lang.en' : 'ai.p.lang.de');
  const title = DECK.meta.title && DECK.meta.title !== 'Keynote Studio' ? String(DECK.meta.title) : '';
  const text = String(brief || '').trim();
  const parts = [L(edit ? 'ai.p.intro.edit' : 'ai.p.intro'), L(edit ? 'ai.p.answer.edit' : 'ai.p.answer')];
  if (full) parts.push(L('ai.p.full'), fullGuide());
  else parts.push(AI_SHORT[UI_LANG === 'en' ? 'en' : 'de']);
  if (edit) parts.push(`${L('ai.p.deck')}\n\n\`\`\`text\n${serializeDeck(DECK)}\`\`\``, text ? L('ai.p.wish.own', { text }) : L('ai.p.wish'));
  else parts.push(text ? L('ai.p.brief.own', { text, lang }) : L('ai.p.brief', { title, lang }));
  return `${parts.join('\n\n')}\n`;
}

async function copyText(text, fallback) {
  const ok = await navigator.clipboard?.writeText(text).then(
    () => true,
    () => false,
  );
  if (ok) return true;
  fallback.hidden = false;
  fallback.value = text;
  fallback.focus();
  fallback.select();
  return false;
}

/** Way 1, only in the CMS: what to write to a connected AI, or how to connect one. */
function aiDirectHTML(ai) {
  const title = String(localized(DECK.meta).title || DECK.meta.title || '…');
  const examples = ['ai.direct.ex1', 'ai.direct.ex2', 'ai.direct.ex3'].map(key => L(key, { site: ai.site || 'Website', title }));
  const body = ai.connected
    ? `<p>${esc(L('ai.direct.on'))}</p><p class="kn-ai-label">${esc(L('ai.direct.examples'))}</p><ul class="kn-ai-examples">${examples
        .map((text, i) => `<li><q>${esc(text)}</q><button type="button" class="kn-btn is-small" data-ai="example" data-i="${i}">${icon('copy')}<span>${esc(L('script.copy'))}</span></button></li>`)
        .join('')}</ul>`
    : `<p>${esc(L('ai.direct.off'))}</p>${ai.manage ? `<div class="kn-ai-row"><button type="button" class="kn-btn is-primary" data-ai="connect">${icon('link')}<span>${esc(L('ai.connect'))}</span></button></div>` : `<p class="kn-ai-note">${esc(L('ai.connect.ask'))}</p>`}`;
  return { html: `<section class="kn-ai-way is-direct"><h3>${icon('chat')}${esc(L('ai.direct'))}</h3>${body}</section>`, examples };
}

/** Way 3: a file for AIs that read files – this file offline, otherwise a download (through the host in the CMS). */
function aiFileWay() {
  if (HOST.on) return HOST.ai && HOST.ai.download ? 'host' : '';
  if (SERVER.info) return 'server';
  return 'file';
}

function openAiDialog() {
  commitActiveEdit();
  const hasFull = fullGuide().length > 0;
  const ai = HOST.on ? HOST.ai : null;
  const direct = ai ? aiDirectHTML(ai) : null;
  const fileWay = aiFileWay();
  const k = n => (n > 9999 ? Math.round(n / 1000) * 1000 : Math.round(n / 100) * 100).toLocaleString(UI_LANG === 'en' ? 'en-US' : 'de-DE');
  const option = (id, title, text, checked) => `<label class="kn-ai-opt"><input type="radio" name="ai-size" value="${id}"${checked ? ' checked' : ''}><span><b>${esc(title)}</b><small data-ai-size="${id}">${esc(text)}</small></span></label>`;
  const steps = `<ol class="kn-ai-steps">
    <li><b>${esc(L('ai.s1'))}</b>
      <textarea class="kn-ai-brief" rows="3" aria-label="${esc(L('ai.s1'))}"></textarea>
      <label class="kn-ai-check"><input type="checkbox" data-ai="edit"${DECK.slides.length > 1 ? ' checked' : ''}><span>${esc(L('ai.deck'))}</span></label></li>
    <li><b>${esc(L('ai.s2'))}</b><p>${esc(L('ai.s2.text'))}</p>
      <div class="kn-ai-opts">${option('short', L('ai.short'), '', true)}${hasFull ? option('full', L('ai.full'), '', false) : ''}</div>
      <div class="kn-ai-row"><button type="button" class="kn-btn is-primary" data-ai="copy">${icon('copy')}<span>${esc(L('ai.copy'))}</span></button>${hasFull ? `<button type="button" class="kn-btn" data-ai="save" title="${esc(L('ai.save.text'))}">${icon('download')}<span>${esc(L('ai.save'))}</span></button>` : ''}</div>
      <p class="kn-ai-warn" hidden></p>
      <textarea class="kn-code-area kn-ai-fallback" readonly hidden aria-label="${esc(L('ai.s2'))}"></textarea></li>
    <li><b>${esc(L('ai.s3'))}</b><p>${esc(L('ai.s3.text'))}</p><div class="kn-ai-row"><button type="button" class="kn-btn" data-ai="paste">${icon('upload')}<span>${esc(L('ai.paste'))}</span></button></div></li>
  </ol>`;
  // Way 2 "Im Studio": folded away while a connected AI does the work, open otherwise.
  const copyHead = `<h3>${icon('copy')}${esc(L('ai.copyway'))}</h3><span>${esc(L('ai.copyway.text'))}</span>`;
  const copyWay = direct
    ? `<details class="kn-ai-way is-copy"${ai.connected ? '' : ' open'}><summary>${copyHead}</summary>${steps}</details>`
    : `<section class="kn-ai-way is-copy"><header>${copyHead}</header>${steps}</section>`;
  // Way 3 "Offline-Datei": this very file offline; a download in the CMS (through the host) and online; none on share pages.
  const fileWayHTML = fileWay
    ? `<section class="kn-ai-way is-file"><h3>${icon('download')}${esc(L('ai.fileway'))}</h3><p>${esc(L(fileWay === 'file' ? 'ai.tip' : 'ai.tip.download'))}</p>${fileWay === 'file' ? '' : `<div class="kn-ai-row"><button type="button" class="kn-btn is-small" data-ai="offline">${icon('download')}<span>${esc(L('ai.offline'))}</span></button></div>`}</section>`
    : '';
  const lead = direct ? 'ai.lead.host' : fileWay === 'file' ? 'ai.lead' : fileWay ? 'ai.lead.online' : 'ai.lead.copy';
  const modal = openModal(
    `<div class="kn-ai"><header class="kn-modal-head"><div><strong>${esc(L('ai.title'))}</strong><span>${esc(L(lead))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-ai-body kn-scroll">${direct ? direct.html : ''}${copyWay}${fileWayHTML}</div></div>`,
    'is-ai',
  );
  const edit = $('[data-ai="edit"]', modal);
  const brief = $('.kn-ai-brief', modal);
  const warn = $('.kn-ai-warn', modal);
  const fallback = $('.kn-ai-fallback', modal);
  const full = () => modal.querySelector('input[name="ai-size"]:checked')?.value === 'full';
  const refresh = () => {
    brief.placeholder = L(edit.checked ? 'ai.brief.edit' : 'ai.brief.new');
    $('[data-ai-size="short"]', modal).textContent = L('ai.short.text', { k: k(aiPrompt(false, edit.checked, brief.value).length) });
    if (hasFull) $('[data-ai-size="full"]', modal).textContent = L('ai.full.text', { k: k(aiPrompt(true, edit.checked, brief.value).length) });
    const length = aiPrompt(full(), edit.checked, brief.value).length;
    warn.hidden = !(edit.checked && !full() && length > 15000);
    warn.textContent = L('ai.long', { k: k(length) });
    fallback.hidden = true;
    $('[data-ai="copy"] span', modal).textContent = L('ai.copy');
  };
  modal.addEventListener('change', refresh);
  brief.addEventListener('input', debounce(refresh, 250));
  refresh();
  modal.addEventListener('click', async event => {
    const button = event.target.closest('[data-ai]');
    const action = button?.dataset.ai;
    if (action === 'copy') {
      const ok = await copyText(aiPrompt(full(), edit.checked, brief.value), fallback);
      $('span', button).textContent = L(ok ? 'ai.copied' : 'ai.copy');
      if (!ok) toast(L('ai.copy.manual'), 4000);
    } else if (action === 'example') {
      const text = direct.examples[Number(button.dataset.i)] || '';
      const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false);
      if (ok) $('span', button).textContent = L('ai.copied.short');
      else window.prompt(L('ai.copy.manual'), text);
    } else if (action === 'connect') {
      closeModal();
      hostPost({ type: 'kn:navigate', to: 'agents' });
    } else if (action === 'offline') {
      if (fileWay === 'host') hostPost({ type: 'kn:download', format: 'html' });
      else saveFile('download');
    } else if (action === 'save') {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([fullGuide()], { type: 'text/markdown;charset=utf-8' }));
      link.download = 'keynote-studio-ki-anleitung.md';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } else if (action === 'paste') openImport('');
  });
}

/* Save: the whole presentation as one HTML file ------------------------------------------------ */
function buildHtml() {
  const script = serializeDeck(DECK).replace(/<(\/script|!--)/gi, '<\\$1');
  const data = JSON.stringify({ id: DOC.id, saved: DOC.saved, assets: usedAssets() }).replace(/</g, '\\u003c');
  const replaceBlock = (html, start, end, inner) => {
    const a = html.indexOf(start);
    const b = html.indexOf(end, a);
    return a < 0 || b < 0 ? html : html.slice(0, a + start.length) + inner + html.slice(b);
  };
  let html = replaceBlock(TEMPLATE, MARK.deckStart, MARK.deckEnd, `${LT}script type="text/x-deck" id="deck-script">\n${script}${LT}/script>`);
  html = replaceBlock(html, MARK.dataStart, MARK.dataEnd, `${LT}script type="application/json" id="deck-data">${data}${LT}/script>`);
  return html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(DECK.meta.title || 'Keynote')}</title>`);
}

/** The Save button offers both ways: into this file (Ctrl+S) or as a copy (Ctrl+Shift+S). */
function openSaveMenu() {
  const button = $('.kn-toolbar [data-t="save"]');
  if ($('.kn-savepop')) return closeSaveMenu();
  commitActiveEdit();
  const picker = Boolean(window.showSaveFilePicker);
  const target = SAVE.handle ? L('save.here.file', { name: SAVE.handle.name }) : picker ? L('save.here.first', { name: openedName() || `${slug(DECK.meta.title)}.html` }) : L('save.here.download');
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : UI_LANG === 'en' ? 'Ctrl' : 'Strg';
  const item = (id, iconName, title, text, keys) => `<button type="button" role="menuitem" data-save="${id}">${icon(iconName)}<span><b>${esc(title)}</b><small>${esc(text)}</small></span><kbd>${esc(keys)}</kbd></button>`;
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="kn-savepop" role="menu" data-ui>${item('save', 'save', L('m.save'), target, `${mod}+S`)}${picker ? item('as', 'saveAs', L('m.saveas'), L('save.as.text'), `${mod}+Shift+S`) : item('download', 'download', L('m.download'), L('save.download.text'), '')}</div>`,
  );
  const pop = $('.kn-savepop');
  const rect = button.getBoundingClientRect();
  pop.style.top = `${Math.round(rect.bottom + 8)}px`;
  pop.style.left = `${Math.round(Math.max(12, Math.min(rect.right - pop.offsetWidth, innerWidth - pop.offsetWidth - 12)))}px`;
  button.setAttribute('aria-expanded', 'true');
  pop.addEventListener('click', event => {
    const choice = event.target.closest('[data-save]')?.dataset.save;
    if (!choice) return;
    closeSaveMenu();
    saveFile(choice);
  });
  setTimeout(() => {
    document.addEventListener('pointerdown', outsideSaveMenu);
    document.addEventListener('keydown', escSaveMenu, true);
  }, 0);
  pop.querySelector('button').focus();
}

function outsideSaveMenu(event) {
  if (!event.target.closest('.kn-savepop, .kn-toolbar [data-t="save"]')) closeSaveMenu();
}

function escSaveMenu(event) {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  closeSaveMenu();
}

function closeSaveMenu() {
  $('.kn-savepop')?.remove();
  $('.kn-toolbar [data-t="save"]')?.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', outsideSaveMenu);
  document.removeEventListener('keydown', escSaveMenu, true);
}

async function saveFile(mode = 'save') {
  commitActiveEdit();
  if (mode === 'save' && serverMode() && (await saveToServer())) return;
  const picker = mode !== 'download' && window.showSaveFilePicker;
  const remembered = mode === 'save' ? SAVE.handle : null;
  let handle = picker ? remembered : null;
  if (handle && !(await mayWrite(handle))) handle = null;
  const fresh = !handle && picker;
  if (fresh) {
    try {
      handle = await window.showSaveFilePicker({
        id: 'keynote-studio',
        suggestedName: remembered?.name || openedName() || `${slug(DECK.meta.title)}.html`,
        types: [{ description: 'HTML', accept: { 'text/html': ['.html'] } }],
        // Opens right next to the file (or in its well-known folder), so the first save is Enter + Replace.
        ...(remembered ? { startIn: remembered } : wellKnownFolder() ? { startIn: wellKnownFolder() } : {}),
      });
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      handle = null;
    }
  }
  // A copy (save as, download, other name) gets its own id so its drafts never mix with the file it came from.
  const copy = mode !== 'save' || !handle || (fresh && handle.name !== openedName());
  if (copy) {
    clearDraft();
    DOC.id = uid();
  }
  DOC.saved = Date.now();
  const blob = new Blob([buildHtml()], { type: 'text/html' });
  if (handle) {
    try {
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      SAVE.handle = handle;
      rememberHandle(handle, copy);
      afterSave(fresh && mode === 'save' ? L('saved.first', { name: handle.name }) : `${L('saved')} · ${handle.name}`, fresh ? 6000 : 3200);
      return;
    } catch (error) {
      SAVE.handle = null;
      if (error && error.name === 'AbortError') return;
      // The remembered file was moved or deleted: ask once where to save instead.
      if (!fresh) {
        forgetHandle();
        return saveFile(mode);
      }
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${slug(DECK.meta.title)}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  afterSave(L('saveAs'));
}

