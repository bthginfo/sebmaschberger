/* Hidden slides (`hidden: yes`) stay in the deck and in edit mode; presenting steps over them. */
const isHiddenSlide = index => isTruthy(DECK.slides[index]?.hidden);
const shownSlides = () => DECK.slides.map((_, i) => i).filter(i => !isHiddenSlide(i));

/** Next slide in a direction that is shown right now (-1 if there is none). */
function stepIndex(from, dir) {
  for (let i = from + dir; i >= 0 && i < DECK.slides.length; i += dir) if (S.edit || !isHiddenSlide(i)) return i;
  return -1;
}

const atDeckEnd = () => stepIndex(S.index, 1) < 0 && (S.edit || S.build >= S.builds - 1);

function next() {
  if (!S.edit && S.build < S.builds - 1) setBuild(S.build + 1);
  else if (stepIndex(S.index, 1) >= 0) show(stepIndex(S.index, 1), 0);
  else if (AUTO.loop && !S.edit) show(Math.max(stepIndex(-1, 1), 0), 0);
  presenterTimerAutoStart();
}

function prev() {
  if (!S.edit && S.build > 0) setBuild(S.build - 1);
  else if (stepIndex(S.index, -1) >= 0) show(stepIndex(S.index, -1), Infinity);
}

function afterMove() {
  updateChrome();
  const hash = `#${S.index + 1}${S.build > 0 && !S.edit ? `.${S.build + 1}` : ''}`;
  if (window.location.hash !== hash) replaceUrl(hash);
  presenterSync();
  studioSync();
  scheduleAuto();
  if (collabOn()) collabMoved();
  else if (HOST.on) hostMoved();
}

/** Address bar update; viewers that embed the file (Teams, srcdoc/sandboxed frames) forbid it, then the URL just stays. */
function replaceUrl(url) {
  try {
    history.replaceState(null, '', url);
  } catch {
    /* not allowed in this frame */
  }
}

/* Auto-play: steps advance on their own, timed by what there is to read; loop starts over at the end. */
const AUTO = { on: false, loop: false, timer: 0 };

const AUTO_PACES = { slow: 1.4, normal: 1, fast: 0.7 };
const PACE_WORDS = { langsam: 'slow', ruhig: 'slow', schnell: 'fast', zuegig: 'fast', 'zügig': 'fast' };

/** Deck-wide pace (`autopace:` slow | normal | fast) for slides without their own duration. */
function autoPaceName() {
  const value = String(DECK.meta.autopace || '').trim().toLowerCase();
  const name = PACE_WORDS[value] || value;
  return AUTO_PACES[name] ? name : 'normal';
}

/** Reading time per step (ms): the text a step reveals, more for charts and pictures. */
function stepTimes(el, builds, pace) {
  const steps = Array.from({ length: Math.max(builds, 1) }, () => ({ words: 0, visual: false }));
  const stepOf = node => {
    const host = node.parentElement?.closest('[data-at]');
    return host && el.contains(host) ? clamp(Number(host.dataset.at) || 0, 0, steps.length - 1) : 0;
  };
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('[data-ui], svg, style, script')) continue;
    steps[stepOf(node)].words += node.nodeValue.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length;
  }
  // Relative to the slide, so the scaled stage and the measuring box agree.
  const minWidth = el.getBoundingClientRect().width / 16;
  el.querySelectorAll('svg:not(.kn-i), img, canvas').forEach(node => {
    if (node.getBoundingClientRect().width > minWidth) steps[stepOf(node)].visual = true;
  });
  return steps.map(({ words, visual }, i) => clamp((i ? 1500 : 2400) + words * 250 + (visual ? 1800 : 0), i ? 2500 : 4000, 16000) * pace);
}

/** Milliseconds per step of a slide. An own `duration:` (seconds) is spread evenly over the steps. */
function autoPlan(index, { own = true, pace = AUTO_PACES[autoPaceName()] } = {}) {
  const slide = DECK.slides[index];
  const live = !S.edit && index === S.index ? currentEl() : null;
  let el = live;
  let builds = live ? S.builds : 1;
  if (!live) {
    ({ el, builds } = slideElement(index, { static: true }));
    applyBuild(el, 999);
    measureBox().appendChild(el);
  }
  const seconds = own ? Number(slide?.duration) : 0;
  const times = seconds > 0 ? Array(Math.max(builds, 1)).fill(clamp(seconds * 1000, 1000, 600000) / Math.max(builds, 1)) : stepTimes(el, builds, pace);
  if (!live) el.remove();
  return times;
}

function autoDelay() {
  return autoPlan(S.index)[S.build] || 6000;
}

function scheduleAuto() {
  clearTimeout(AUTO.timer);
  $('.kn-autobar', UI.root)?.remove();
  if (!AUTO.on || S.edit) return;
  const ms = Math.round(autoDelay());
  UI.root.insertAdjacentHTML('beforeend', `<i class="kn-autobar" style="--t:${ms}ms" aria-hidden="true"></i>`);
  AUTO.timer = setTimeout(autoStep, ms);
}

function autoStep() {
  if (!AUTO.on || S.edit) return;
  // Paused while a dialog, the overview or a blank screen is up, or the tab is in the background.
  if (UI.modal || S.blank || document.hidden) {
    AUTO.timer = setTimeout(autoStep, 1000);
    return;
  }
  const atEnd = atDeckEnd();
  if (atEnd && !AUTO.loop) setAuto(false, L('auto.end'));
  else next();
}

function setAuto(on, message) {
  AUTO.on = on && !S.edit;
  const button = $('[data-act="auto"]', UI.controls);
  button?.setAttribute('aria-pressed', String(AUTO.on));
  if (button) button.innerHTML = icon(AUTO.on ? 'pause' : 'play');
  UI.root.classList.toggle('is-auto', AUTO.on);
  sidebarSync();
  if (message !== false) toast(message || L(AUTO.on ? 'auto.on' : 'auto.off'), 2600);
  if (AUTO.on && !AUTO.loop && atDeckEnd()) show(Math.max(stepIndex(-1, 1), 0), 0);
  else scheduleAuto();
}

function setLoop(on, quiet = false) {
  AUTO.loop = on;
  $('[data-act="loop"]', UI.controls)?.setAttribute('aria-pressed', String(on));
  if (!quiet) toast(L(on ? 'loop.on' : 'loop.off'), 2600);
  updateChrome();
}

function positionFromHash() {
  const match = window.location.hash.match(/^#(\d+)(?:\.(\d+))?/);
  if (!match) return { index: 0, build: 0 };
  return { index: clamp(Number(match[1]) - 1, 0, DECK.slides.length - 1), build: Math.max(0, Number(match[2] || 1) - 1) };
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => undefined);
}

function setBlank(value) {
  S.blank = S.blank === value ? null : value;
  $('.kn-blank', UI.root)?.remove();
  if (S.blank) {
    UI.root.insertAdjacentHTML('beforeend', `<div class="kn-blank is-${S.blank}" aria-hidden="true"></div>`);
    $('.kn-blank', UI.root).addEventListener('click', () => setBlank(S.blank));
  }
}

const ACTIONS = {
  overview: () => openOverview(),
  edit: () => setEdit(!S.edit),
  presenter: () => openPresenter(),
  menu: button => toggleMenu(button),
  fullscreen: () => toggleFullscreen(),
  auto: () => setAuto(!AUTO.on),
  loop: () => setLoop(!AUTO.loop),
  prev: () => prev(),
  next: () => next(),
  lang: () => cycleLanguage(),
};

/** Control labels follow the active language after a switch. */
function relabelShell() {
  if (!UI.controls) return;
  UI.controls.querySelectorAll('.kn-icon-btn[data-act]').forEach(button => {
    const label = L(button.dataset.act);
    button.setAttribute('aria-label', label);
    if (button.hasAttribute('title')) button.title = label;
  });
  if (S.edit) {
    $('.kn-toolbar')?.remove();
    $('.kn-notes-drawer')?.remove();
    buildEditUi();
  }
}

function onKey(event) {
  if (event.defaultPrevented) return;
  const key = event.key;
  const mod = event.ctrlKey || event.metaKey;
  if (mod && key.toLowerCase() === 's') {
    event.preventDefault();
    saveFile(event.shiftKey ? 'as' : 'save');
    return;
  }
  if (mod && key.toLowerCase() === 'p') {
    event.preventDefault();
    exportPdf();
    return;
  }
  if (UI.modal && key === 'Escape') {
    event.preventDefault();
    closeModal();
    return;
  }
  if (isTyping(event.target)) return;
  if (UI.modal) return;
  if (advKey(event)) return;
  if (mod && S.edit && key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && S.edit && key.toLowerCase() === 'y') {
    event.preventDefault();
    redo();
    return;
  }
  if (event.altKey && !mod && (key === 'ArrowUp' || key === 'ArrowDown')) {
    event.preventDefault();
    moveSlide(key === 'ArrowUp' ? -1 : 1);
    return;
  }
  if (mod || event.altKey) return;
  if (UI.modal) {
    if (key === 'Escape') closeModal();
    return;
  }
  if (S.blank && !['b', 'B', '.', 'w', 'W', ','].includes(key)) {
    if (key !== 'Shift') setBlank(S.blank);
    event.preventDefault();
    return;
  }
  const target = event.target;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
      next();
      break;
    case ' ':
    case 'Enter':
      if (target && target.closest && target.closest('button, a')) return;
      next();
      break;
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
    case 'Backspace':
      prev();
      break;
    case 'Home':
      show(Math.max(stepIndex(-1, 1), 0), 0);
      break;
    case 'End':
      show(stepIndex(DECK.slides.length, -1) >= 0 ? stepIndex(DECK.slides.length, -1) : DECK.slides.length - 1, 0);
      break;
    case 'f':
    case 'F':
    case 'F5':
      toggleFullscreen();
      break;
    case 'a':
    case 'A':
      if (S.edit) return;
      setAuto(!AUTO.on);
      break;
    case 'r':
    case 'R':
      if (S.edit) return;
      setLoop(!AUTO.loop);
      break;
    case 'b':
    case 'B':
    case '.':
      setBlank('black');
      break;
    case 'w':
    case 'W':
    case ',':
      setBlank('white');
      break;
    case 'n':
    case 'N':
      openPresenter();
      break;
    case 'l':
    case 'L':
      cycleLanguage();
      break;
    case 'e':
    case 'E':
      setEdit(!S.edit);
      break;
    case 'h':
    case 'H':
      if (S.edit) toggleHidden(S.index);
      break;
    case 'd':
    case 'D':
      if (!S.edit) return;
      if (event.shiftKey) toggleSlideMode(S.index);
      else setDeckMode(DECK.meta.mode === 'light' ? 'dark' : 'light');
      break;
    case 'o':
    case 'O':
    case 'g':
    case 'G':
      openOverview();
      break;
    case '?':
      openHelp();
      break;
    case 'Escape':
      if (closeMenu()) break;
      if (S.edit) setEdit(false);
      return;
    default:
      return;
  }
  event.preventDefault();
}

function setupPointer() {
  let idleTimer = 0;
  const wake = () => {
    UI.root.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!S.edit && !UI.modal && !UI.menu) UI.root.classList.add('is-idle');
    }, 2600);
  };
  window.addEventListener('pointermove', wake);
  window.addEventListener('pointerdown', wake);
  wake();

  const wheel = { locked: false, timer: 0, last: 0 };
  UI.stage.addEventListener(
    'wheel',
    event => {
      if (S.edit || UI.modal || (event.target.closest && event.target.closest('.kn-scroll'))) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (Math.abs(delta) < 14) return;
      clearTimeout(wheel.timer);
      wheel.timer = setTimeout(() => (wheel.locked = false), 260);
      if (wheel.locked || Date.now() - wheel.last < 650) return;
      wheel.locked = true;
      wheel.last = Date.now();
      if (delta > 0) next();
      else prev();
    },
    { passive: true },
  );
  let swipe = null;
  UI.stage.addEventListener('pointerdown', event => {
    swipe = event.pointerType === 'touch' && !S.edit ? { x: event.clientX, y: event.clientY } : null;
  });
  UI.stage.addEventListener('pointerup', event => {
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 60) return;
    if ((Math.abs(dx) > Math.abs(dy) ? dx : dy) < 0) next();
    else prev();
  });
}

function toast(message, ms = 2600) {
  $('.kn-toast')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="kn-toast" role="status">${esc(message)}</div>`);
  const el = $('.kn-toast');
  setTimeout(() => el && el.remove(), ms);
}

/* Presenter view: a second window driven from here ------------------------------------------- */
const P = { win: null, start: 0, offset: 0, running: false, tick: 0, font: 26, shownIndex: -1 };

function openPresenter() {
  if (P.win && !P.win.closed) {
    P.win.focus();
    return;
  }
  const win = window.open('', `kn-presenter-${DOC.id}`, 'popup,width=1440,height=900');
  if (!win) {
    toast(L('popup.blocked'), 4000);
    return;
  }
  P.win = win;
  P.shownIndex = -1;
  sidebarSync();
  const d = win.document;
  d.open();
  d.write(`<!DOCTYPE html><html lang="${UI_LANG}"><head><meta charset="utf-8"><title>${esc(L('presenter'))}</title></head><body class="kp-body"></body></html>`);
  d.close();
  document.querySelectorAll('style').forEach(style => d.head.appendChild(d.importNode(style, true)));
  d.body.innerHTML = `<div class="kp">
  <header class="kp-head">${LOGO ? `<img src="${LOGO}" alt="">` : ''}<div class="kp-title"><strong>${fmt(localized(DECK.meta).title || '')}</strong><span>${esc(L('presenter').replace(/\s*\(.*\)$/, ''))}</span></div>
    <div class="kp-lang"></div>
    <div class="kp-clock"></div>
    <div class="kp-timer"><span>${esc(L('p.timer'))}</span><b>00:00</b><button type="button" data-p="toggle">${icon('play')}</button><button type="button" data-p="reset" title="${esc(L('p.reset'))}">${icon('replay')}</button></div></header>
  <main class="kp-main">
    <section class="kp-now"><div class="kp-label">${esc(L('p.now'))} · <b class="kp-count"></b><span class="kp-steps"></span></div><div class="kp-frame" data-frame="now"></div></section>
    <aside class="kp-side">
      <section class="kp-next"><div class="kp-label">${esc(L('p.next'))}</div><div class="kp-frame" data-frame="next"></div></section>
      <section class="kp-notes"><div class="kp-label">${esc(L('p.notes'))}<span class="kp-font"><button type="button" data-p="smaller">A−</button><button type="button" data-p="bigger">A+</button></span></div><textarea class="kp-notes-text" spellcheck="false"></textarea></section>
    </aside>
  </main>
  <footer class="kp-foot"><button type="button" data-p="prev">${icon('chevronLeft')} ${esc(L('prev'))}</button><button type="button" data-p="next" class="is-primary">${esc(L('next'))} ${icon('chevronRight')}</button></footer>
</div>`;
  d.addEventListener('click', event => {
    const button = event.target.closest && event.target.closest('[data-p]');
    if (!button) return;
    const act = button.dataset.p;
    if (act === 'next') next();
    if (act === 'prev') prev();
    if (act === 'lang') setLanguage(button.dataset.code);
    if (act === 'toggle') presenterTimer(!P.running);
    if (act === 'reset') {
      P.offset = 0;
      P.start = Date.now();
      presenterClock();
    }
    if (act === 'smaller' || act === 'bigger') {
      P.font = clamp(P.font + (act === 'bigger' ? 3 : -3), 14, 56);
      d.querySelector('.kp-notes-text').style.fontSize = `${P.font}px`;
    }
  });
  d.addEventListener('keydown', onKey);
  const notes = d.querySelector('.kp-notes-text');
  notes.style.fontSize = `${P.font}px`;
  notes.placeholder = L('notes.ph');
  notes.addEventListener('input', () => {
    setNotes(DECK.slides[S.index], notes.value);
    markDirty();
    studioSync(true);
  });
  win.addEventListener('resize', presenterFit);
  win.addEventListener('beforeunload', () => {
    P.win = null;
    sidebarSync();
  });
  // The tick lives in the popup: browsers throttle timers of the hidden or occluded main window to once a minute.
  P.tick = win.setInterval(presenterClock, 250);
  presenterSync();
}

function presenterTimer(on) {
  if (on && !P.running) P.start = Date.now();
  if (!on && P.running) P.offset += Date.now() - P.start;
  P.running = on;
  const button = P.win && P.win.document.querySelector('[data-p="toggle"]');
  if (button) button.innerHTML = icon(on ? 'pause' : 'play');
  presenterClock();
}

function presenterTimerAutoStart() {
  if (P.win && !P.win.closed && !P.running && P.offset === 0) presenterTimer(true);
}

function presenterClock() {
  if (!P.win || P.win.closed) return;
  const d = P.win.document;
  const ms = P.offset + (P.running ? Date.now() - P.start : 0);
  const sec = Math.floor(ms / 1000);
  d.querySelector('.kp-timer b').textContent = `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
  d.querySelector('.kp-clock').textContent = new Date().toLocaleTimeString(UI_LANG === 'en' ? 'en-GB' : 'de-DE', { hour: '2-digit', minute: '2-digit' });
}

function presenterFrame(frame, index, build) {
  frame.innerHTML = '';
  if (index === null) {
    frame.innerHTML = `<div class="kp-end">${esc(L('p.end'))}</div>`;
    return;
  }
  const canvas = document.createElement('div');
  canvas.className = 'kp-canvas kn-static';
  canvas.innerHTML = `<div class="kp-bg"></div>${chromeHTML(index)}`;
  const { el, builds } = slideElement(index, { static: true });
  const shown = Math.min(build, builds - 1);
  applyBuild(el, shown);
  canvas.classList.toggle('kn-chrome-light', el.classList.contains('kn-mode-light'));
  canvas.appendChild(el);
  frame.appendChild(frame.ownerDocument.adoptNode(canvas));
  attachScript(el, DECK.slides[index], { static: true, build: shown, builds });
}

function presenterFit() {
  if (!P.win || P.win.closed) return;
  P.win.document.querySelectorAll('.kp-frame').forEach(frame => {
    const canvas = frame.querySelector('.kp-canvas');
    if (canvas) canvas.style.transform = `scale(${frame.clientWidth / 1920})`;
  });
}

function presenterSync() {
  if (!P.win || P.win.closed) return;
  const d = P.win.document;
  const total = DECK.slides.length;
  let deckStyle = d.getElementById('kn-deck-style');
  if (!deckStyle) {
    deckStyle = d.createElement('style');
    deckStyle.id = 'kn-deck-style';
    d.head.appendChild(deckStyle);
  }
  const css = document.getElementById('kn-deck-style')?.textContent || '';
  if (deckStyle.textContent !== css) deckStyle.textContent = css;
  presenterFrame(d.querySelector('[data-frame="now"]'), S.index, S.edit ? S.builds - 1 : S.build);
  const hasMoreBuilds = !S.edit && S.build < S.builds - 1;
  if (hasMoreBuilds) presenterFrame(d.querySelector('[data-frame="next"]'), S.index, S.build + 1);
  else {
    const after = S.edit ? (S.index < total - 1 ? S.index + 1 : -1) : stepIndex(S.index, 1);
    presenterFrame(d.querySelector('[data-frame="next"]'), after >= 0 ? after : null, 0);
  }
  d.querySelector('.kp-count').textContent = `${L('p.slide')} ${S.index + 1} / ${total}${isHiddenSlide(S.index) ? ` · ${L('hidden.short')}` : ''}`;
  d.querySelector('.kp-steps').textContent = S.builds > 1 && !S.edit ? `  ·  ${S.build + 1}/${S.builds}` : '';
  const notes = d.querySelector('.kp-notes-text');
  if (P.shownIndex !== S.index || d.activeElement !== notes) notes.value = notesOf(DECK.slides[S.index]);
  P.shownIndex = S.index;
  const langs = d.querySelector('.kp-lang');
  langs.hidden = LANG.list.length < 2;
  langs.innerHTML = LANG.list.map(code => `<button type="button" data-p="lang" data-code="${code}"${code === LANG.active ? ' class="is-on"' : ''}>${code.toUpperCase()}</button>`).join('');
  presenterFit();
  presenterClock();
}

/* Overview ------------------------------------------------------------------------------------- */
function thumbHTML() {
  return '<div class="kn-thumb-frame"><div class="kn-thumb-canvas kn-static"><div class="kp-bg"></div></div></div>';
}

function fillThumb(container, index) {
  const canvas = container.querySelector('.kn-thumb-canvas');
  canvas.insertAdjacentHTML('beforeend', chromeHTML(index));
  const { el, builds } = slideElement(index, { static: true });
  applyBuild(el, builds - 1);
  canvas.classList.toggle('kn-chrome-light', el.classList.contains('kn-mode-light'));
  canvas.appendChild(el);
  attachScript(el, DECK.slides[index], { static: true, build: builds - 1, builds });
}

function openOverview() {
  if (UI.modal) closeModal();
  const tiles = DECK.slides
    .map((slide, index) => `<button type="button" class="kn-thumb${index === S.index ? ' is-current' : ''}${isHiddenSlide(index) ? ' is-hidden' : ''}" data-index="${index}" draggable="${S.edit}">${thumbHTML()}<span class="kn-thumb-meta"><b>${pad(index + 1)}</b>${esc(L(`layout.${slide.layout}`))}${notesOf(slide) ? ` ${icon('notes')}` : ''}${isHiddenSlide(index) ? ` ${icon('eyeOff')}` : ''}</span></button>`)
    .join('');
  const addTile = S.edit ? `<button type="button" class="kn-thumb is-add" data-add>${icon('add')}<span>${esc(L('t.add'))}</span></button>` : '';
  const modal = openModal(`<div class="kn-overview"><header class="kn-modal-head"><div><strong>${esc(L('overview').replace(/\s*\(.*\)/, ''))}</strong><span>${DECK.slides.length} · ${esc(DECK.meta.title || '')}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header><div class="kn-overview-grid kn-scroll">${tiles}${addTile}</div></div>`, 'is-wide');
  modal.querySelectorAll('.kn-thumb[data-index]').forEach(tile => fillThumb(tile, Number(tile.dataset.index)));
  modal.querySelector('.is-current')?.scrollIntoView({ block: 'center' });
  modal.addEventListener('click', event => {
    const tile = event.target.closest('.kn-thumb[data-index]');
    if (tile) {
      closeModal();
      show(Number(tile.dataset.index), 0);
    }
    if (event.target.closest('[data-add]')) {
      closeModal();
      openLayoutPicker('new');
    }
  });
  if (S.edit) enableReorder(modal, openOverview);
}

/* Print / PDF ---------------------------------------------------------------------------------- */
function exportPdf() {
  document.querySelector('.kn-print')?.remove();
  const root = document.createElement('div');
  root.className = 'kn-print kn-static';
  const scripted = [];
  DECK.slides.forEach((slide, index) => {
    if (isHiddenSlide(index)) return;
    const page = document.createElement('div');
    page.className = 'kn-print-page';
    page.innerHTML = `<div class="kp-bg"></div>${chromeHTML(index, true)}`;
    const { el, builds } = slideElement(index, { static: true });
    applyBuild(el, builds - 1);
    page.classList.toggle('kn-chrome-light', el.classList.contains('kn-mode-light'));
    page.appendChild(el);
    root.appendChild(page);
    scripted.push([el, slide, builds]);
  });
  document.body.appendChild(root);
  scripted.forEach(([el, slide, builds]) => attachScript(el, slide, { static: true, build: builds - 1, builds }));
  document.body.classList.add('kn-printing');
  toast(L('pdf.hint'), 5000);
  const cleanup = () => {
    root.remove();
    document.body.classList.remove('kn-printing');
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(() => window.print(), 400);
}

