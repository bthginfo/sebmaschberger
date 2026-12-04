/* Auto-fit: long texts shrink in steps until the slide content stays inside the canvas. */
const FIT_STEPS = [1, 0.93, 0.86, 0.8, 0.74, 0.68];
const FIT_SELECTOR = 'h1, h2, h3, p, li, blockquote, pre, article, figure, .kn-chips, .kn-cta, .kn-stat';
let measureHost = null;

function overflows(slideEl) {
  const root = slideEl.firstElementChild;
  if (!root) return false;
  const box = root.getBoundingClientRect();
  return Array.from(root.querySelectorAll(FIT_SELECTOR)).some(node => {
    if (node.closest('.kn-footnote, [data-nofit], .L-title-visual, .L-fullbleed-bg')) return false;
    const rect = node.getBoundingClientRect();
    return rect.height > 0 && (rect.bottom > box.bottom + 2 || rect.right > box.right + 4);
  });
}

function measureBox() {
  if (!measureHost) {
    measureHost = document.createElement('div');
    measureHost.className = 'kn-measure kn-static';
    measureHost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(measureHost);
  }
  return measureHost;
}

function fitFor(slide, index, force = false) {
  if (slide._fit && !force) return slide._fit;
  measureBox();
  let chosen = FIT_STEPS[FIT_STEPS.length - 1];
  for (const fit of FIT_STEPS) {
    measureHost.innerHTML = '';
    const { el } = slideElementFor(slide, index, { static: true, fit });
    applyBuild(el, 999);
    measureHost.appendChild(el);
    if (!overflows(el)) {
      chosen = fit;
      break;
    }
  }
  measureHost.innerHTML = '';
  slide._fit = chosen;
  return chosen;
}

function enhance(root) {
  root.querySelectorAll('i[data-icon], span[data-icon]').forEach(node => {
    if (!node.firstElementChild) node.innerHTML = icon(node.dataset.icon);
  });
  root.querySelectorAll('svg.kn-conn').forEach(renderConnector);
  root.querySelectorAll('[data-fx="draw"]').forEach(group => {
    group.querySelectorAll('path, line, polyline, circle, ellipse, rect').forEach(shape => {
      if (!shape.hasAttribute('pathLength')) shape.setAttribute('pathLength', '1');
    });
  });
  root.querySelectorAll('.kn-orbit[data-orbit]').forEach(orbit => {
    const nodes = Array.from(orbit.querySelectorAll(':scope > .kn-orbit-node'));
    const n = Math.max(nodes.length, 1);
    orbit.style.setProperty('--n', String(n));
    nodes.forEach((node, i) => {
      const angle = ((i * 360) / n - 90) * (Math.PI / 180);
      node.style.left = `${(390 + Math.cos(angle) * 300).toFixed(1)}px`;
      node.style.top = `${(390 + Math.sin(angle) * 300).toFixed(1)}px`;
      node.style.setProperty('--i', String(i));
    });
    if (!orbit.querySelector(':scope > svg')) orbit.insertAdjacentHTML('afterbegin', orbitSvg(n, (RENDER_SEQ += 1)));
    if (!orbit.hasAttribute('data-at') && !orbit.closest('[data-at]')) orbit.classList.add('is-in');
  });
  root.querySelectorAll('.kn-gauge').forEach(gauge => {
    if (gauge.querySelector('svg')) return;
    gauge.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 240 240" aria-hidden="true"><circle class="kn-gauge-track" cx="120" cy="120" r="106"/><circle class="kn-gauge-fill" cx="120" cy="120" r="106" pathLength="1"/></svg>');
  });
}

function applyBuild(root, build) {
  root.dataset.build = String(build);
  root.querySelectorAll('[data-at]').forEach(el => {
    const at = Number(el.dataset.at);
    const until = el.dataset.until !== undefined ? Number(el.dataset.until) : Infinity;
    el.classList.toggle('is-in', build >= at);
    el.classList.toggle('is-now', build === at);
    el.classList.toggle('is-past', build > at);
    el.classList.toggle('is-gone', build >= until);
  });
}

function countUp(root) {
  if (S.edit || UI.root.classList.contains('is-capture')) return;
  root.querySelectorAll('.kn-count').forEach(el => {
    const host = el.closest('[data-at]');
    if ((host && !host.classList.contains('is-in')) || el.dataset.counted) return;
    el.dataset.counted = '1';
    const final = el.textContent;
    const num = parseNum(final, UI_LANG);
    if (!num || num.value === 0) return;
    const prefix = final.slice(0, num.start);
    const suffix = final.slice(num.end);
    const delay = (Number.parseFloat(getComputedStyle(host || el).getPropertyValue('--d')) || 0) + 180;
    let start = 0;
    el.textContent = prefix + formatNum(0, num.decimals, UI_LANG) + suffix;
    const tick = now => {
      if (!start) start = now;
      const p = clamp((now - start - delay) / 1500, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = p >= 1 ? final : prefix + formatNum(num.value * eased, num.decimals, UI_LANG) + suffix;
      if (p < 1 && el.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function chromeHTML(index, visible = false) {
  let number = index + 1;
  let total = DECK.slides.length;
  if (visible && !isHiddenSlide(index)) {
    const shown = shownSlides();
    number = shown.indexOf(index) + 1;
    total = shown.length;
  }
  return `<header class="kn-top"><div class="kn-brand">${brandLogos()}<div><strong>${fmt(localized(DECK.meta).title || '')}</strong><span>${esc(chapterAt(index))}</span></div></div><p class="kn-counter"><b>${pad(number)}</b> / ${pad(total)}</p><i class="kn-progress" style="transform:scaleX(${(number / total).toFixed(4)})"></i></header>`;
}

/* Shell ---------------------------------------------------------------------------------------- */
function buildShell() {
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<div class="kn" id="kn" data-dir="forward">
  <div class="kn-backdrop" aria-hidden="true"><i></i><i></i></div>
  <div class="kn-stage"><div class="kn-canvas"><div class="kn-chrome"></div><main class="kn-viewport" tabindex="-1" aria-roledescription="carousel"></main></div></div>
  <nav class="kn-chapters" aria-label="Chapters"><ol></ol></nav>
  <div class="kn-controls">
    ${DOC.home ? `<a class="kn-icon-btn" href="${esc(DOC.home)}" title="${esc(L('home.title'))}" aria-label="${esc(L('home.title'))}">${icon('home')}</a><span class="kn-sep"></span>` : ''}
    <button type="button" class="kn-lang" data-act="lang" hidden></button>
    <button type="button" class="kn-icon-btn" data-act="overview" title="${esc(L('overview'))}" aria-label="${esc(L('overview'))}">${icon('grid')}</button>
    <button type="button" class="kn-icon-btn" data-act="edit" title="${esc(L('edit'))}" aria-label="${esc(L('edit'))}" aria-pressed="false">${icon('edit')}</button>
    <button type="button" class="kn-icon-btn" data-act="presenter" title="${esc(L('presenter'))}" aria-label="${esc(L('presenter'))}">${icon('notes')}</button>
    <button type="button" class="kn-icon-btn" data-act="menu" title="${esc(L('menu'))}" aria-label="${esc(L('menu'))}" aria-expanded="false">${icon('more')}</button>
    <button type="button" class="kn-icon-btn" data-act="fullscreen" title="${esc(L('fullscreen'))}" aria-label="${esc(L('fullscreen'))}" aria-pressed="false">${icon('fullscreen')}</button>
    <button type="button" class="kn-icon-btn kn-play" data-act="auto" title="${esc(L('auto'))}" aria-label="${esc(L('auto'))}" aria-pressed="false">${icon('play')}</button>
    <button type="button" class="kn-icon-btn kn-play" data-act="loop" title="${esc(L('loop'))}" aria-label="${esc(L('loop'))}" aria-pressed="false">${icon('loop')}</button>
    <span class="kn-sep"></span>
    <button type="button" class="kn-icon-btn" data-act="prev" aria-label="${esc(L('prev'))}">${icon('chevronLeft')}</button>
    <button type="button" class="kn-icon-btn is-primary" data-act="next" aria-label="${esc(L('next'))}">${icon('chevronRight')}</button>
  </div>
</div>`,
  );
  UI.root = $('#kn');
  UI.stage = $('.kn-stage', UI.root);
  UI.canvas = $('.kn-canvas', UI.root);
  UI.chrome = $('.kn-chrome', UI.root);
  UI.viewport = $('.kn-viewport', UI.root);
  UI.rail = $('.kn-chapters ol', UI.root);
  UI.controls = $('.kn-controls', UI.root);

  new ResizeObserver(fitCanvas).observe(UI.stage);
  UI.controls.addEventListener('click', event => {
    const button = event.target.closest('[data-act]');
    if (button) ACTIONS[button.dataset.act]?.(button);
  });
  UI.rail.addEventListener('click', event => {
    const button = event.target.closest('[data-index]');
    if (!button) return;
    const index = Number(button.dataset.index);
    const shown = !S.edit && isHiddenSlide(index) ? stepIndex(index, 1) : index;
    show(shown >= 0 ? shown : index, 0);
  });
  UI.viewport.addEventListener('click', event => {
    if (!S.edit && event.target.closest('[data-next]')) next();
  });
  window.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', () => {
    const pos = positionFromHash();
    if (pos.index !== S.index || pos.build !== S.build) show(pos.index, pos.build, pos.index !== S.index);
  });
  document.addEventListener('fullscreenchange', () => {
    const button = $('[data-act="fullscreen"]', UI.controls);
    button.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
    button.innerHTML = icon(document.fullscreenElement ? 'fullscreenExit' : 'fullscreen');
  });
  setupPointer();
}

function fitCanvas() {
  const rect = UI.stage.getBoundingClientRect();
  const scale = Math.min(rect.width / 1920, rect.height / 1080);
  UI.canvas.style.transform = `translate(-50%, -50%) scale(${scale})`;
  UI.scale = scale;
}

function updateChrome() {
  const html = chromeHTML(S.index, !S.edit);
  const top = UI.chrome.querySelector('.kn-top');
  if (!top) UI.chrome.innerHTML = html;
  else {
    // Patched in place: the progress line glides and a new chapter name fades in instead of jumping.
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const fresh = tpl.content.querySelector('.kn-top');
    const sync = selector => {
      const now = top.querySelector(selector);
      const want = fresh.querySelector(selector);
      if (now.innerHTML === want.innerHTML) return false;
      now.innerHTML = want.innerHTML;
      return true;
    };
    sync('.kn-brand strong');
    sync('.kn-counter');
    if (sync('.kn-brand span')) {
      const chapter = top.querySelector('.kn-brand span');
      chapter.classList.remove('is-new');
      void chapter.offsetWidth;
      chapter.classList.add('is-new');
    }
    top.querySelector('.kn-progress').style.transform = fresh.querySelector('.kn-progress').style.transform;
  }
  const chapters = chapterList();
  const current = chapters.filter(chapter => chapter.index <= S.index).pop();
  UI.rail.innerHTML = chapters
    .map(chapter => `<li><button type="button" data-index="${chapter.index}"${current && chapter.index === current.index ? ' aria-current="step"' : ''}><span>${esc(chapter.label)}</span><i></i></button></li>`)
    .join('');
  const last = atDeckEnd();
  $('[data-act="prev"]', UI.controls).disabled = stepIndex(S.index, -1) < 0 && (S.edit || S.build === 0);
  $('[data-act="next"]', UI.controls).disabled = last && !(AUTO.loop && !S.edit);
  const langButton = $('[data-act="lang"]', UI.controls);
  langButton.hidden = !LANG.switch;
  langButton.innerHTML = langSwitchHTML();
  langButton.title = `${L('lang')} (L)`;
  UI.canvas.dataset.chrome = DECK.slides[S.index].chrome === 'off' ? 'off' : 'on';
}

function currentEl() {
  return UI.viewport.querySelector('.kn-slide.is-current');
}

/* Navigation ----------------------------------------------------------------------------------- */
// The new slide waits this long while the old one leaves (matches .kn-slide.is-leaving in stage.css).
const SWAP_DELAY = 200;

function show(index, build = 0, transition = true) {
  const previous = S.index;
  S.index = clamp(index, 0, DECK.slides.length - 1);
  const old = currentEl();
  fitFor(DECK.slides[S.index], S.index, true);
  const { el, builds } = slideElement(S.index, { edit: S.edit, static: S.edit });
  S.builds = builds;
  S.build = clamp(build, 0, builds - 1);
  UI.viewport.querySelectorAll('.kn-slide.is-leaving').forEach(node => node.remove());
  const animate = transition && !S.edit;
  // A slide that has not finished arriving (fast clicking) just goes – fading it out would flash it.
  const leaving = Boolean(old) && animate && performance.now() - (old._shownAt || 0) > SWAP_DELAY + 120;
  if (old) {
    syncVideos(old, null, false);
    if (leaving) {
      old.classList.replace('is-current', 'is-leaving');
      old.setAttribute('aria-hidden', 'true');
      setTimeout(() => old.remove(), 520);
    } else old.remove();
  }
  UI.root.dataset.dir = S.index < previous ? 'back' : 'forward';
  UI.root.classList.toggle('is-light', el.classList.contains('kn-mode-light'));
  el.classList.add('is-current');
  el._shownAt = performance.now();
  const delay = leaving ? SWAP_DELAY : 0;
  if (!animate) el.style.animation = 'none';
  else el.style.setProperty('--swap', `${delay}ms`);
  UI.viewport.appendChild(el);
  if (S.ctrl) S.ctrl.leave();
  const slide = DECK.slides[S.index];
  if (S.edit) {
    if (S.index !== previous) S.editStep = null;
    const step = S.editStep === null ? builds - 1 : clamp(S.editStep, 0, builds - 1);
    applyBuild(el, step);
    S.ctrl = attachScript(el, slide, { static: true, build: step, builds });
    decorateForEdit(el);
    restoreSelection();
  } else if (animate) {
    applyBuild(el, -1);
    S.ctrl = attachScript(el, slide, { static: false, build: -1, builds });
    const ctrl = S.ctrl;
    // Builds start when the slide becomes visible, so their staggered entrance is not lost behind the swap.
    const enter = () => {
      if (!el.isConnected || el._entered) return;
      el._entered = true;
      applyBuild(el, S.build);
      if (ctrl) ctrl.build(S.build);
      countUp(el);
    };
    const nextFrame = () => requestAnimationFrame(() => requestAnimationFrame(enter));
    if (delay) setTimeout(nextFrame, delay - 30);
    else nextFrame();
  } else {
    applyBuild(el, S.build);
    S.ctrl = attachScript(el, slide, { static: false, build: S.build, builds });
    countUp(el);
  }
  if (!S.edit) syncVideos(el, slide, true);
  afterMove();
}

/** Videos run only on the slide that is showing; with sound only when the slide asks for it (sound: yes). */
function syncVideos(el, slide, playing) {
  el.querySelectorAll('video').forEach(video => {
    if (!playing) return video.pause();
    video.muted = !isTruthy(slide?.sound);
    video.play()?.catch(() => {
      // Browsers may refuse sound before the first click: play muted instead.
      video.muted = true;
      video.play()?.catch(() => {});
    });
  });
}

function setBuild(build) {
  S.build = clamp(build, 0, S.builds - 1);
  const el = currentEl();
  el._entered = true;
  applyBuild(el, S.build);
  if (S.ctrl) S.ctrl.build(S.build);
  countUp(el);
  afterMove();
}

