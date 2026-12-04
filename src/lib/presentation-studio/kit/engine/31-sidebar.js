/* Slide sidebar: every slide as a thumbnail – click to open, drag to reorder, eye to hide while presenting, add or insert
   new slides (dashed tile at the end, "Insert here" between two slides). Gone while presenting. */
const SIDEBAR = { open: true, sig: '', version: -1, observer: null, timer: 0 };
try {
  SIDEBAR.open = STORE.getItem('kn-sidebar') !== 'closed';
} catch {
  /* storage blocked: open by default */
}

/** Presenting = fullscreen (button, F11 or kiosk), presenter view open or auto-play running. */
function sidebarAllowed() {
  const fullscreen = Boolean(document.fullscreenElement) || matchMedia('(display-mode: fullscreen)').matches || (innerWidth >= screen.width - 1 && innerHeight >= screen.height - 1);
  return !fullscreen && !(P.win && !P.win.closed) && !AUTO.on && !UI.root.classList.contains('is-capture') && innerWidth >= 760;
}

/** Sets the layout classes; true when the list is visible. */
function sidebarLayout() {
  const allowed = sidebarAllowed();
  const before = UI.root.className;
  UI.root.classList.toggle('is-presenting', !allowed);
  UI.root.classList.toggle('has-sidebar', allowed && SIDEBAR.open);
  UI.root.classList.toggle('sb-collapsed', allowed && !SIDEBAR.open);
  if (UI.root.className !== before) fitCanvas();
  return allowed && SIDEBAR.open;
}

function buildSidebar() {
  removeSidebar();
  document.body.insertAdjacentHTML(
    'beforeend',
    `<aside class="kn-sidebar" data-ui aria-label="${esc(L('sb.title'))}"><header><strong>${esc(L('sb.title'))}</strong><span class="kn-sb-count"></span><div class="kn-sb-modes" role="group" aria-label="${esc(L('mode.title'))}"><button type="button" data-sb="deck-dark" title="${esc(`${L('mode.deck')}: ${L('mode.dark')} (D)`)}" aria-label="${esc(`${L('mode.deck')}: ${L('mode.dark')}`)}">${icon('darkMode')}</button><button type="button" data-sb="deck-light" title="${esc(`${L('mode.deck')}: ${L('mode.light')} (D)`)}" aria-label="${esc(`${L('mode.deck')}: ${L('mode.light')}`)}">${icon('lightMode')}</button></div><button type="button" class="kn-icon-btn" data-sb="toggle" title="${esc(L('sb.close'))}" aria-label="${esc(L('sb.close'))}">${icon('panelClose')}</button></header>${collabOn() ? '<div class="kn-collab-bar" aria-live="polite"></div>' : ''}<ol class="kn-sb-list kn-scroll"></ol></aside>
<button type="button" class="kn-sb-open" data-ui data-sb="toggle" title="${esc(L('sb.open'))}" aria-label="${esc(L('sb.open'))}">${icon('panelOpen')}</button>
<button type="button" class="kn-hidden-badge" data-ui data-sb="unhide" hidden>${icon('eyeOff')}<span>${esc(L('hide.badge'))}</span></button>`,
  );
  const list = $('.kn-sb-list');
  document.addEventListener('click', onSidebarClick);
  setupSidebarDrag(list);
  setupSidebarInsert(list);
  SIDEBAR.observer = new IntersectionObserver(
    entries => entries.forEach(entry => entry.isIntersecting && fillSidebarThumb(entry.target)),
    { root: list, rootMargin: '300px 0px' },
  );
  SIDEBAR.sig = '';
  document.addEventListener('fullscreenchange', sidebarSync);
  window.addEventListener('resize', sidebarSync);
  setSidebarOpen(SIDEBAR.open, false);
}

function removeSidebar() {
  SIDEBAR.observer?.disconnect();
  SIDEBAR.observer = null;
  clearTimeout(SIDEBAR.timer);
  document.removeEventListener('click', onSidebarClick);
  document.removeEventListener('fullscreenchange', sidebarSync);
  window.removeEventListener('resize', sidebarSync);
  $$('.kn-sidebar, .kn-sb-open, .kn-hidden-badge').forEach(node => node.remove());
  UI.root?.classList.remove('has-sidebar', 'sb-collapsed');
}

function setSidebarOpen(open, remember = true) {
  SIDEBAR.open = open;
  if (remember) {
    try {
      STORE.setItem('kn-sidebar', open ? 'open' : 'closed');
    } catch {
      /* storage blocked */
    }
  }
  if (sidebarLayout()) sidebarRender(true);
}

function onSidebarClick(event) {
  if (SIDEBAR.dragged) return;
  const action = event.target.closest('[data-sb]')?.dataset.sb;
  if (action === 'toggle') return setSidebarOpen(!SIDEBAR.open);
  if (action === 'unhide') return toggleHidden(S.index);
  if (action === 'hide') return toggleHidden(Number(event.target.closest('[data-index]').dataset.index));
  if (action === 'mode') return toggleSlideMode(Number(event.target.closest('[data-index]').dataset.index));
  if (action === 'deck-dark' || action === 'deck-light') return setDeckMode(action === 'deck-light' ? 'light' : 'dark');
  if (action === 'add') return addSlideAt(DECK.slides.length);
  if (action === 'insert') return addSlideAt(Number(event.target.closest('.kn-sb-insert').dataset.slot));
  const thumb = event.target.closest('.kn-sb-list .kn-thumb[data-index]');
  if (thumb) {
    commitActiveEdit();
    show(Number(thumb.dataset.index), 0, false);
  }
}

/** Drag to reorder: pointer based, so the list scrolls along and a line shows where the slide lands. */
function setupSidebarDrag(list) {
  let drag = null;
  const items = () => [...list.querySelectorAll('.kn-sb-item')];
  const slotAt = y => {
    const all = items();
    const at = all.findIndex(item => {
      const rect = item.getBoundingClientRect();
      return y < rect.top + rect.height / 2;
    });
    return at < 0 ? all.length : at;
  };
  const update = () => {
    drag.to = slotAt(drag.cy);
    const all = items();
    const box = list.getBoundingClientRect();
    const ref = all[Math.min(drag.to, all.length - 1)].getBoundingClientRect();
    const y = (drag.to < all.length ? ref.top - 6 : ref.bottom + 6) - box.top + list.scrollTop;
    drag.line.style.top = `${y}px`;
    const noMove = drag.to === drag.from || drag.to === drag.from + 1;
    drag.line.classList.toggle('is-idle', noMove);
  };
  const scroll = () => {
    if (!drag || !drag.on) return;
    const box = list.getBoundingClientRect();
    const edge = 48;
    const speed = drag.cy < box.top + edge ? -Math.ceil((box.top + edge - drag.cy) / 4) : drag.cy > box.bottom - edge ? Math.ceil((drag.cy - box.bottom + edge) / 4) : 0;
    if (speed) {
      list.scrollTop += speed;
      update();
    }
    drag.raf = requestAnimationFrame(scroll);
  };
  const start = () => {
    drag.on = true;
    list.setPointerCapture(drag.id);
    list.classList.add('is-sorting');
    list.querySelector('.kn-sb-insert')?.classList.remove('is-on');
    drag.item = drag.thumb.closest('.kn-sb-item');
    drag.item.classList.add('is-dragging');
    const frame = drag.thumb.querySelector('.kn-thumb-frame');
    drag.ghost = frame.cloneNode(true);
    drag.ghost.classList.add('kn-sb-ghost');
    document.body.appendChild(drag.ghost);
    drag.line = document.createElement('li');
    drag.line.className = 'kn-sb-line';
    drag.line.setAttribute('aria-hidden', 'true');
    list.appendChild(drag.line);
    document.addEventListener('keydown', onEscape, true);
    drag.raf = requestAnimationFrame(scroll);
  };
  const stop = () => {
    const done = drag;
    drag = null;
    if (!done || !done.on) return done;
    cancelAnimationFrame(done.raf);
    document.removeEventListener('keydown', onEscape, true);
    done.ghost.remove();
    done.line.remove();
    done.item.classList.remove('is-dragging');
    list.classList.remove('is-sorting');
    // The click that follows a drag must not open the slide.
    SIDEBAR.dragged = true;
    setTimeout(() => (SIDEBAR.dragged = false), 0);
    return done;
  };
  function onEscape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    stop();
  }
  list.addEventListener('pointerdown', event => {
    const thumb = event.target.closest('.kn-sb-thumb');
    if (!thumb || event.button !== 0 || drag) return;
    drag = { from: Number(thumb.dataset.index), x: event.clientX, y: event.clientY, cy: event.clientY, id: event.pointerId, thumb, on: false, to: -1 };
  });
  list.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.cy = event.clientY;
    if (!drag.on) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      start();
    }
    event.preventDefault();
    drag.ghost.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 10}px) scale(0.7)`;
    update();
  });
  list.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const done = stop();
    if (!done.on || done.to < 0) return;
    moveSlideTo(done.from, done.to > done.from ? done.to - 1 : done.to);
  });
  list.addEventListener('pointercancel', () => drag && stop());
  list.addEventListener('dragstart', event => event.preventDefault());
}

/** Opens the library to add a slide at a position (0 = before the first); switches to edit mode first. */
function addSlideAt(at) {
  if (HOST.readonly) return;
  commitActiveEdit();
  if (!S.edit) setEdit(true);
  openLibrary('slides', Math.max(0, Math.min(at, DECK.slides.length)));
}

/** Hovering the gap between two slides (or above the first) shows a line with "Insert here". One floating bar, no
    button per gap: it follows the mouse, so the list keeps one tab stop per slide plus the add tile at the end. */
function setupSidebarInsert(list) {
  const hide = () => list.querySelector('.kn-sb-insert')?.classList.remove('is-on');
  const bar = () => {
    let node = list.querySelector('.kn-sb-insert');
    if (!node) {
      list.insertAdjacentHTML('beforeend', `<li class="kn-sb-insert" role="none"><button type="button" data-sb="insert" tabindex="-1">${icon('add')}<span>${esc(L('sb.insert'))}</span></button></li>`);
      node = list.querySelector('.kn-sb-insert');
    }
    return node;
  };
  list.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || event.buttons || HOST.readonly || list.classList.contains('is-sorting')) return hide();
    if (event.target.closest('.kn-sb-insert')) return;
    const all = [...list.querySelectorAll('.kn-sb-item')];
    let at = -1;
    let y = 0;
    for (let i = 0; i < all.length && at < 0; i++) {
      const top = all[i].getBoundingClientRect().top;
      const gap = i === 0 ? top - 7 : (all[i - 1].getBoundingClientRect().bottom + top) / 2;
      if (Math.abs(event.clientY - gap) <= 10) [at, y] = [i, gap];
    }
    if (at < 0) return hide();
    const node = bar();
    const label = L('sb.insertAt', { n: at + 1 });
    node.style.top = `${y - list.getBoundingClientRect().top + list.scrollTop}px`;
    node.dataset.slot = String(at);
    node.classList.toggle('is-first', at === 0);
    node.firstElementChild.title = label;
    node.firstElementChild.setAttribute('aria-label', label);
    node.classList.add('is-on');
  });
  list.addEventListener('pointerleave', hide);
  list.addEventListener('scroll', hide, { passive: true });
}

/** Hide or show a slide for presenting; it always stays in the deck. */
function toggleHidden(index) {
  const slide = DECK.slides[index];
  if (!slide) return;
  commitActiveEdit();
  pushUndo();
  if (isTruthy(slide.hidden)) delete slide.hidden;
  else slide.hidden = 'yes';
  markDirty();
  toast(L(slide.hidden ? 'hide.on' : 'hide.off', { n: index + 1 }), 2600);
  updateChrome();
  studioSync();
}

function fillSidebarThumb(thumb) {
  if (thumb.dataset.filled === '1' || !thumb.isConnected) return;
  thumb.dataset.filled = '1';
  thumb.querySelector('.kn-thumb-canvas').innerHTML = '<div class="kp-bg"></div>';
  fillThumb(thumb, Number(thumb.dataset.index));
}

/** Rebuilds the list when slides were added, removed, moved, hidden or translated; otherwise only marks the current one. */
function sidebarRender(force = false) {
  const list = $('.kn-sb-list');
  if (!list || !UI.root.classList.contains('has-sidebar')) return;
  const sig = `${LANG.active}|${HOST.readonly ? 'ro' : ''}|${DECK.meta.mode || ''}|${DECK.slides.map((slide, i) => `${slide._uid}${isHiddenSlide(i) ? '-' : ''}${slide.mode ? `:${slide.mode}` : ''}`).join(',')}`;
  if (force || sig !== SIDEBAR.sig) {
    SIDEBAR.sig = sig;
    SIDEBAR.observer?.disconnect();
    list.innerHTML = DECK.slides
      .map((slide, i) => {
        const hidden = isHiddenSlide(i);
        const eye = L(hidden ? 'hide.show' : 'hide.hide');
        const light = slideMode(slide) === 'light';
        const modeLabel = L(light ? 'mode.toDark' : 'mode.toLight');
        return `<li class="kn-sb-item${hidden ? ' is-hidden' : ''}${slide.mode ? ' has-mode' : ''}" data-index="${i}"><b class="kn-sb-num">${i + 1}</b><button type="button" class="kn-thumb kn-sb-thumb" data-index="${i}" title="${esc(L('sb.drag'))}" aria-label="${esc(`${L('p.slide')} ${i + 1}${hidden ? ` · ${L('hidden.short')}` : ''}`)}">${thumbHTML()}</button><button type="button" class="kn-sb-eye" data-sb="hide" title="${esc(eye)}" aria-label="${esc(eye)}">${icon(hidden ? 'eyeOff' : 'eye')}</button><button type="button" class="kn-sb-eye kn-sb-mode" data-sb="mode" title="${esc(`${modeLabel} (Shift+D)`)}" aria-label="${esc(modeLabel)}">${icon(light ? 'lightMode' : 'darkMode')}</button>${collabOn() || HOST.on ? `<span class="kn-sb-people" data-sid="${esc(slide.id || '')}"></span>` : ''}</li>`;
      })
      .join('') + (HOST.readonly ? '' : `<li class="kn-sb-add"><b class="kn-sb-num" aria-hidden="true">${DECK.slides.length + 1}</b><button type="button" data-sb="add" title="${esc(L('sb.addHint'))}"><span class="kn-sb-add-plus">${icon('add')}</span><span>${esc(L('sb.add'))}</span></button></li>`);
    list.querySelectorAll('.kn-thumb').forEach(thumb => SIDEBAR.observer?.observe(thumb));
    if (collabOn() || HOST.on) collabMarkers();
  }
  list.querySelectorAll('.kn-sb-item.is-current').forEach(item => item.classList.remove('is-current'));
  const current = list.querySelector(`.kn-sb-item[data-index="${S.index}"]`);
  if (current) {
    current.classList.add('is-current');
    const box = list.getBoundingClientRect();
    const rect = current.getBoundingClientRect();
    if (rect.top < box.top || rect.bottom > box.bottom) current.scrollIntoView({ block: 'nearest' });
  }
  $('.kn-sb-count').textContent = shownSlides().length === DECK.slides.length ? String(DECK.slides.length) : L('hide.count', { n: DECK.slides.length, h: DECK.slides.length - shownSlides().length });
  $('.kn-sidebar > header strong').textContent = L('sb.title');
  const deckLight = DECK.meta.mode === 'light';
  $('.kn-sb-modes [data-sb="deck-dark"]')?.setAttribute('aria-pressed', String(!deckLight));
  $('.kn-sb-modes [data-sb="deck-light"]')?.setAttribute('aria-pressed', String(deckLight));
}

/** Called with every move and studio update: visibility, list, current marker, hidden badge, a fresh thumbnail after edits. */
function sidebarSync() {
  if (!$('.kn-sidebar')) return;
  const shown = sidebarLayout();
  const badge = $('.kn-hidden-badge');
  if (badge) badge.hidden = !isHiddenSlide(S.index);
  if (!shown) return;
  sidebarRender();
  if (SIDEBAR.version === SERVER.version) return;
  SIDEBAR.version = SERVER.version;
  clearTimeout(SIDEBAR.timer);
  SIDEBAR.timer = setTimeout(() => {
    const thumb = $(`.kn-sb-list .kn-thumb[data-index="${S.index}"]`);
    if (!thumb) return;
    thumb.dataset.filled = '';
    fillSidebarThumb(thumb);
  }, 450);
}

