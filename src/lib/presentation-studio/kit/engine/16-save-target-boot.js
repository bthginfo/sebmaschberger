/* Remembered save target: the file handle of this file lives in IndexedDB, so "Save" writes the
   same file again after a browser restart (the browser may ask once to allow editing). */
const openedName = () => {
  try {
    const name = decodeURIComponent(location.pathname.split('/').pop() || '');
    return /\.html?$/i.test(name) ? name : '';
  } catch {
    return '';
  }
};
const handleKey = () => `${location.protocol === 'file:' ? 'file:' : location.origin}${location.pathname}`;
const wellKnownFolder = () => {
  const path = decodeURIComponent(location.pathname).toLowerCase();
  if (/\/downloads\//.test(path)) return 'downloads';
  if (/\/desktop\//.test(path)) return 'desktop';
  if (/\/(documents|dokumente)\//.test(path)) return 'documents';
  return '';
};

function handleStore(mode, run) {
  return new Promise(resolve => {
    try {
      const open = indexedDB.open('keynote-studio-files', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('handles');
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const db = open.result;
        try {
          const tx = db.transaction('handles', mode);
          const request = run(tx.objectStore('handles'));
          tx.oncomplete = () => {
            db.close();
            resolve(request ? request.result : null);
          };
          tx.onerror = tx.onabort = () => {
            db.close();
            resolve(null);
          };
        } catch {
          db.close();
          resolve(null);
        }
      };
    } catch {
      resolve(null);
    }
  });
}

/** A copy is remembered by its new id until it is opened from its own place. */
function rememberHandle(handle, copy) {
  handleStore('readwrite', store => store.put(handle, copy ? `id:${DOC.id}` : handleKey()));
}

function forgetHandle() {
  handleStore('readwrite', store => store.delete(handleKey()));
}

async function loadSaveTarget() {
  if (!window.showSaveFilePicker || !hasIndexedDb() || serverMode()) return;
  let handle = await handleStore('readonly', store => store.get(handleKey()));
  if (!handle) {
    const copy = await handleStore('readonly', store => store.get(`id:${DOC.id}`));
    if (copy && copy.name === openedName()) {
      handle = copy;
      await handleStore('readwrite', store => (store.put(copy, handleKey()), store.delete(`id:${DOC.id}`)));
    }
  }
  if (handle && !SAVE.handle && !S.dirty) SAVE.handle = handle;
}

async function mayWrite(handle) {
  const options = { mode: 'readwrite' };
  try {
    if (!handle.queryPermission || (await handle.queryPermission(options)) === 'granted') return true;
    return (await handle.requestPermission(options)) === 'granted';
  } catch {
    return false;
  }
}

function afterSave(message, ms = 3200) {
  S.dirty = false;
  clearDraft();
  studioSync();
  toast(message, ms);
}

/** Saves script and images back to the studio; false means "fall back to a file". */
async function saveToServer(silent = false, force = false) {
  if (HOST.on) return hostSave(silent, force);
  if (collabOn()) return collabSave(silent);
  if (SERVER.busy) {
    SERVER.again = true;
    return true;
  }
  SERVER.busy = true;
  SERVER.state = 'saving';
  studioSync();
  const sent = SERVER.version || 0;
  try {
    const response = await fetch(SERVER.info.api, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Edit-Key': SERVER.key },
      body: JSON.stringify({ script: serializeDeck(DECK), assets: usedAssets(), title: DECK.meta.title || '', ...(force || !SERVER.rev ? {} : { rev: SERVER.rev }) }),
    });
    if (response.status === 409) {
      SERVER.state = 'conflict';
      showConflict();
      return true;
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      SERVER.state = 'error';
      toast(`${L('save.fail')}${data.error ? ` (${data.error})` : ''}`, 5200);
      return false;
    }
    const data = await response.json();
    DOC.saved = data.updated || Date.now();
    SERVER.rev = data.rev || SERVER.rev;
    SERVER.state = 'saved';
    if ((SERVER.version || 0) === sent) {
      S.dirty = false;
      clearDraft();
    }
    studioSync();
    if (!silent) toast(L('saved.server'), 2400);
    return true;
  } catch {
    SERVER.state = 'error';
    if (!silent) toast(L('save.fail'), 5200);
    return false;
  } finally {
    SERVER.busy = false;
    studioSync();
    if (SERVER.again || (S.dirty && SERVER.state === 'saved')) {
      SERVER.again = false;
      scheduleAutosave();
    }
  }
}

const autosave = debounce(() => saveToServer(true), 1400);
/* In the CMS, changes are saved in bundles: three seconds after the last change (and when the page is left). */
const hostAutosave = debounce(() => saveToServer(true), 3000);

function scheduleAutosave() {
  if (!serverMode() || SERVER.state === 'conflict' || COLLAB.gone || HOST.readonly) return;
  SERVER.state = 'pending';
  if (HOST.on) hostAutosave();
  else autosave();
}

function showConflict() {
  if ($('.kn-banner.is-conflict')) return;
  document.body.insertAdjacentHTML('beforeend', `<div class="kn-banner is-conflict" role="alert">${icon('warning')}<span>${esc(L('conflict.text'))}</span><button type="button" class="kn-btn" data-conflict="reload">${esc(L('conflict.reload'))}</button><button type="button" class="kn-btn is-primary" data-conflict="keep">${esc(L('conflict.keep'))}</button></div>`);
  const banner = $('.kn-banner.is-conflict');
  banner.addEventListener('click', event => {
    const choice = event.target.closest('[data-conflict]')?.dataset.conflict;
    if (!choice) return;
    banner.remove();
    if (choice === 'reload') {
      S.dirty = false;
      clearDraft();
      // Embedded: the host sends the stored version (a reload of the sandboxed frame would go without its cookies).
      if (typeof HOST !== 'undefined' && HOST.on) hostPost({ type: 'kn:reload' });
      else location.reload();
    } else {
      SERVER.state = 'pending';
      saveToServer(false, true);
    }
  });
}

const editLink = () => `${location.origin}${SERVER.info.view}?key=${encodeURIComponent(SERVER.key)}`;

async function copyEditLink() {
  const url = editLink();
  const ok = await navigator.clipboard.writeText(url).then(
    () => true,
    () => false,
  );
  showLinkHint(ok);
}

/** Small card under the studio-link button: the link, a copy button and what the link is for. */
function showLinkHint(copied = false) {
  if (!SERVER.info || !SERVER.key) return;
  $('.kn-linkhint')?.remove();
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="kn-linkhint" role="dialog" aria-label="${esc(L('lh.title'))}"><button type="button" class="kn-icon-btn" data-lh="close" aria-label="${esc(L('close'))}">${icon('close')}</button><strong>${icon('link')}${esc(L('lh.title'))}</strong><p>${esc(L('lh.text'))}</p><div class="kn-linkhint-row"><input type="text" readonly value="${esc(editLink())}" aria-label="${esc(L('t.link'))}"><button type="button" class="kn-btn is-primary" data-lh="copy">${icon(copied ? 'check' : 'copy')}<span>${esc(L(copied ? 'lh.copied' : 'lh.copy'))}</span></button></div><small>${esc(L('lh.note'))}</small></div>`,
  );
  const card = $('.kn-linkhint');
  const anchor = $('.kn-toolbar [data-t="copylink"]');
  const rect = anchor && anchor.offsetParent ? anchor.getBoundingClientRect() : null;
  if (rect) {
    card.style.top = `${rect.bottom + 12}px`;
    card.style.left = `${Math.max(12, Math.min(window.innerWidth - card.offsetWidth - 12, rect.left + rect.width / 2 - card.offsetWidth / 2))}px`;
    card.style.setProperty('--arrow', `${Math.max(24, Math.min(card.offsetWidth - 24, rect.left + rect.width / 2 - card.offsetLeft))}px`);
  } else card.classList.add('is-corner');
  const close = () => {
    card.remove();
    document.removeEventListener('mousedown', outside, true);
  };
  const outside = event => {
    if (!card.contains(event.target) && !event.target.closest('[data-t="copylink"], [data-m="copylink"]')) close();
  };
  document.addEventListener('mousedown', outside, true);
  card.addEventListener('click', async event => {
    const action = event.target.closest('[data-lh]')?.dataset.lh;
    if (action === 'close') close();
    if (action !== 'copy') return;
    const input = $('input', card);
    const ok = await navigator.clipboard.writeText(input.value).then(
      () => true,
      () => false,
    );
    if (!ok) {
      input.select();
      return;
    }
    const button = event.target.closest('[data-lh]');
    button.innerHTML = `${icon('check')}<span>${esc(L('lh.copied'))}</span>`;
  });
  if (!copied) $('input', card).addEventListener('focus', event => event.target.select());
}

/** Shows the link card once per deck and browser, as soon as nothing else is in the way. */
function maybeLinkHint() {
  if (!SERVER.info || !SERVER.key || UI.modal || $('.kn-linkhint')) return;
  const flag = `kn-linkhint-${SERVER.info.id}`;
  try {
    if (STORE.getItem(flag)) return;
    STORE.setItem(flag, '1');
  } catch {
    return;
  }
  showLinkHint();
}

/** Waits for a running save and saves what is left; true when everything is on the server. */
async function flushSave() {
  for (let i = 0; SERVER.busy && i < 60; i += 1) await new Promise(resolve => setTimeout(resolve, 150));
  if (S.dirty || SERVER.state === 'pending' || SERVER.state === 'error') return saveToServer(true);
  return SERVER.state !== 'conflict';
}

function openHomeDialog() {
  commitActiveEdit();
  $('.kn-linkhint')?.remove();
  const modal = openModal(
    `<div class="kn-home-dlg"><header class="kn-modal-head"><div><strong>${esc(L('home.title'))}</strong></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-home-body"><p>${esc(L('home.text'))}</p><div class="kn-linkhint-row"><input type="text" readonly value="${esc(editLink())}" aria-label="${esc(L('t.link'))}"><button type="button" class="kn-btn" data-home="copy">${icon('copy')}<span>${esc(L('lh.copy'))}</span></button></div><p class="kn-home-status" role="status"></p></div>
  <footer class="kn-modal-foot"><button type="button" class="kn-btn" data-close>${esc(L('cancel'))}</button><button type="button" class="kn-btn is-primary" data-home="go">${icon('home')}<span>${esc(L('home.go'))}</span></button></footer></div>`,
    'is-home',
  );
  const status = $('.kn-home-status', modal);
  let forced = false;
  modal.addEventListener('click', async event => {
    const button = event.target.closest('[data-home]');
    if (!button) return;
    if (button.dataset.home === 'copy') {
      const input = $('input', modal);
      const ok = await navigator.clipboard.writeText(input.value).then(
        () => true,
        () => false,
      );
      if (ok) button.innerHTML = `${icon('check')}<span>${esc(L('lh.copied'))}</span>`;
      else input.select();
      return;
    }
    button.disabled = true;
    status.classList.remove('is-error');
    status.textContent = L('home.saving');
    const saved = forced || (await flushSave());
    if (!saved) {
      forced = true;
      button.disabled = false;
      status.classList.add('is-error');
      status.textContent = L('home.failed');
      $('span', button).textContent = L('home.anyway');
      return;
    }
    S.dirty = false;
    location.href = '/';
  });
}

async function copyViewLink() {
  const url = new URL(SERVER.info.view, location.href).href;
  await navigator.clipboard.writeText(url).catch(() => window.prompt(L('m.link'), url));
  toast(L('link.copied'));
}

/* Boot ----------------------------------------------------------------------------------------- */
function boot() {
  TEMPLATE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  let data = {};
  try {
    data = JSON.parse(document.getElementById('deck-data')?.textContent || '{}');
  } catch {
    data = {};
  }
  DECK.assets = cleanAssets(data.assets);
  DOC.id = data.id || uid();
  DOC.saved = data.saved || 0;
  DOC.home = /^\/(?![/\\])/.test(String(data.home || '')) ? data.home : '';
  if (data.server && /^\/(?![/\\])/.test(String(data.server.api)) && /^\/(?![/\\])/.test(String(data.server.view))) {
    SERVER.info = data.server;
    SERVER.rev = data.server.rev || 0;
    SERVER.key = data.server.project ? '' : new URLSearchParams(location.search).get('key') || '';
  }
  // Embedded in a host application (CMS): saving and exports go through postMessage (37-host.js).
  if (!SERVER.info && data.host) hostInit(data.host);
  const source = (document.getElementById('deck-script')?.textContent || '').replace(/<\\(\/script|!--)/gi, '<$1');
  loadScript(source);
  if (collabOn()) collabInit(SERVER.info);
  buildShell();
  buildSidebar();
  buildHelpFab();
  UI.viewport.addEventListener('mousedown', onEditMouseDown);
  setupDrop();
  window.addEventListener('beforeunload', event => {
    if (!S.dirty || (serverMode() && SERVER.state === 'saved')) return;
    event.preventDefault();
    event.returnValue = '';
  });
  const pos = positionFromHash();
  fitCanvas();
  const start = () => {
    if (UI.started) return;
    UI.started = true;
    // Opening without a slide number never lands on a hidden slide.
    const startAt = !location.hash && isHiddenSlide(pos.index) && stepIndex(pos.index, 1) >= 0 ? stepIndex(pos.index, 1) : pos.index;
    show(startAt, pos.build, true);
    const hasDraft = checkDraft();
    loadSaveTarget();
    const params = new URLSearchParams(location.search);
    if (params.get('edit') === '1' || params.get('new') === '1' || params.get('import') === '1' || (collabOn() && params.get('view') !== '1')) setEdit(true);
    else {
      // Kiosk screens: ?auto=1&loop=1 (or autoplay/autoloop in the head block) start playing on their own.
      if (params.get('loop') === '1' || isTruthy(DECK.meta.autoloop)) setLoop(true, true);
      if (params.get('auto') === '1' || isTruthy(DECK.meta.autoplay)) setAuto(true, false);
    }
    if (params.get('import') === '1') takePendingPptx().then(blob => openPptxImport(blob || undefined));
    else if (params.get('new') === '1') openLibrary('all');
    else if (data.start === 'new' && !hasDraft) openNewDeck();
    if (params.has('edit') || params.has('new') || params.has('import')) {
      params.delete('edit');
      params.delete('new');
      params.delete('import');
      replaceUrl(`${location.pathname}${params.toString() ? `?${params}` : ''}${location.hash}`);
    }
    setTimeout(maybeLinkHint, 1200);
    hostReady();
  };
  Promise.race([Promise.all(Array.from(document.fonts, face => face.load().catch(() => null))), new Promise(resolve => setTimeout(resolve, 1500))]).then(start);
}

