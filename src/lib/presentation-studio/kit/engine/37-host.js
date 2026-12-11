/* Host bridge: the studio embedded in another application (the CMS) as a sandboxed iframe without same-origin access.
   It never fetches anything itself: saving goes to the host by postMessage, the host answers. The deck data block names
   the host's origin ("host": { "origin": "https://…", "rev": 12, "readonly": false, "media": true, "ai": {…}, "key": "…" });
   messages from any other window or origin are ignored. `key` (optional, set by the host per frame) goes with every
   message to the host: a document the frame navigates to cannot speak for the studio, and kn:bye tells the host to stop
   posting until the next kn:ready. `ai` (CMS only, not on share pages) tells the dialog "Mit KI erstellen" what the host
   offers: { connected (an AI connected to the CMS may write presentations), manage (this person may connect one),
   site (the website's name for the example sentences), download (the host exports the offline file) }.

   Studio → host:  kn:ready { version, protocol, brand, title, slides, assets } · kn:dirty { dirty } (also while a text is being typed) · kn:bye (page hidden)
                   kn:reload                                                (conflict banner: take the stored version, answered with kn:remote resolved)
                   kn:navigate { to: 'agents', anchor? }                    ("KI verbinden": the host opens its AI connections; the frame never navigates)
                   kn:download { format: 'html' }                           (the host runs its own export: offline file for AIs that read files)
                   kn:save { id, script, names, fresh, title, rev, force }   (fresh: { name: data URL } the host has not seen yet)
                   kn:slide { slide, index, edit }                          (after a move or a switch between editing and presenting)
                   kn:pick-image { id }                                     (image from the media library; answer { data, alt })
   Host → studio:  kn:load { id?, script, assets?, rev? } · kn:get { id } · kn:export { id, format: 'pptx' | 'html' } · kn:print { id }
                   kn:edit { id, on } · kn:analyze { id } · kn:goto { id, index }
                   kn:remote { script, assets?, rev, by?, resolved? }       (newer stored version: adopted when nobody types)
                   kn:assets { assets }                                     (images that follow the first slide)
                   kn:presence { people: [{ id, name, slide, editing }] }   (who else works on which slide)
                   kn:capture { id, index, width?, type? }                  (one slide as image: { blob })
                   kn:import { id, blob }                                   (PowerPoint file to import)
                   kn:flush { id }                                          (save now, e.g. before the page is left)
                   kn:ai { id }                                             (the studio's dialog "Mit KI erstellen / überarbeiten")
                   kn:reply { id, ok, rev?, merged?, by?, conflict?, handled?, error? } (answer to kn:save and kn:pick-image)
   Studio answers host requests with kn:reply { id, ok, value? , error? }. */
const HOST = { on: false, origin: '', key: '', seq: 0, pending: new Map(), busy: false, again: false, dirty: null, readonly: false, media: false, ai: null, known: new Set(), remote: null, retry: 0, sent: '' };
const HOST_PROTOCOL = 2;

function hostInit(config) {
  const origin = String(config && config.origin ? config.origin : '');
  if (!/^https?:\/\/[^/\s]+$/i.test(origin) || window.parent === window) return;
  HOST.on = true;
  HOST.origin = origin;
  HOST.key = /^[A-Za-z0-9_-]{16,64}$/.test(String(config.key || '')) ? String(config.key) : '';
  HOST.readonly = Boolean(config.readonly);
  HOST.media = Boolean(config.media);
  const ai = config.ai && typeof config.ai === 'object' ? config.ai : null;
  HOST.ai = ai ? { connected: ai.connected === true, manage: ai.manage === true, site: String(ai.site || '').slice(0, 120), download: ai.download === true } : null;
  SERVER.rev = config.rev ?? null;
  SERVER.state = 'saved';
  window.addEventListener('message', hostMessage);
  // Reload or navigation: the host stops posting to this frame until a studio announces itself again.
  window.addEventListener('pagehide', () => hostPost({ type: 'kn:bye' }));
}

function hostPost(message) {
  if (!HOST.on) return;
  window.parent.postMessage({ ...message, source: 'presentation-studio', ...(HOST.key ? { key: HOST.key } : {}) }, HOST.origin);
}

/** Sends a request to the host and resolves with its kn:reply (or rejects after the timeout). */
function hostRequest(type, payload, timeout = 30000) {
  const id = `s${(HOST.seq += 1)}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      HOST.pending.delete(id);
      reject(new Error('timeout'));
    }, timeout);
    HOST.pending.set(id, reply => {
      clearTimeout(timer);
      resolve(reply);
    });
    hostPost({ type, id, ...payload });
  });
}

function hostReady() {
  if (!HOST.on) return;
  Object.keys(DECK.assets).forEach(name => HOST.known.add(name));
  if (HOST.readonly) UI.root.classList.add('is-readonly');
  hostPost({ type: 'kn:ready', protocol: HOST_PROTOCOL, version: BRAND.studioVersion || '', brand: BRAND.id || '', title: DECK.meta.title || '', slides: DECK.slides.length, assets: Object.keys(DECK.assets) });
  hostMoved(true);
}

/** Tells the host whether there are unsaved changes (only when the state changes). */
function hostDirty() {
  if (!HOST.on || HOST.dirty === S.dirty) return;
  HOST.dirty = S.dirty;
  hostPost({ type: 'kn:dirty', dirty: S.dirty });
}

/** Typing in a text counts as unsaved at once, so the host warns before the page is left and saves before it closes the studio. */
function hostTyping() {
  if (!HOST.on || HOST.readonly || HOST.dirty === true) return;
  HOST.dirty = true;
  hostPost({ type: 'kn:dirty', dirty: true });
}

/** Where this person is: the host turns it into presence for the others (it decides how often that reaches the server). */
function hostMoved(force = false) {
  if (!HOST.on) return;
  const slide = DECK.slides[S.index]?.id || '';
  const key = `${slide}|${S.index}|${S.edit ? 1 : 0}`;
  if (!force && key === HOST.sent) return;
  HOST.sent = key;
  hostPost({ type: 'kn:slide', slide, index: S.index, edit: S.edit });
  collabHere();
}

/** Stable, unique slide ids before every save: the server merges slide by slide. */
function hostSlideIds() {
  const seen = new Set();
  DECK.slides.forEach(slide => {
    if (slide.id && seen.has(slide.id)) delete slide.id;
    ensureSlideId(slide);
    seen.add(slide.id);
  });
}

/** Save through the host: same states as the online studio (saving, saved, conflict, error). */
async function hostSave(silent = false, force = false) {
  if (HOST.readonly) return true;
  if (HOST.busy) {
    HOST.again = true;
    return true;
  }
  HOST.busy = true;
  SERVER.state = 'saving';
  studioSync();
  const sent = SERVER.version || 0;
  const base = SERVER.rev ?? null;
  try {
    hostSlideIds();
    const used = usedAssets();
    const fresh = {};
    for (const [name, url] of Object.entries(used)) if (!HOST.known.has(name)) fresh[name] = url;
    const reply = await hostRequest('kn:save', { script: serializeDeck(DECK), names: Object.keys(used), fresh, title: DECK.meta.title || '', rev: base, force: Boolean(force) }, 120000);
    if (reply.conflict) {
      SERVER.state = 'conflict';
      // The host shows its own dialog and answers with kn:remote; otherwise the studio offers reload or overwrite.
      if (!reply.handled) showConflict();
      return true;
    }
    if (!reply.ok) {
      SERVER.state = 'error';
      if (!silent) toast(`${L('save.fail')}${reply.error ? ` (${String(reply.error).slice(0, 160)})` : ''}`, 5200);
      else if (reply.error) toast(String(reply.error).slice(0, 200), 6000);
      return false;
    }
    Object.keys(fresh).forEach(name => HOST.known.add(name));
    const untouched = (SERVER.version || 0) === sent;
    if (typeof reply.merged === 'string') {
      // Someone else saved in between; the host merged slide by slide. Without adopting it, the next save starts from the
      // same base again, so nothing of theirs is overwritten.
      if (!(untouched && hostAdopt(reply.merged, reply.rev, reply.by))) hostLater({ script: reply.merged, rev: reply.rev, by: reply.by });
    } else SERVER.rev = reply.rev ?? SERVER.rev;
    DOC.saved = Date.now();
    SERVER.state = 'saved';
    if (untouched) {
      S.dirty = false;
      clearDraft();
    }
    if (!silent) toast(L('saved.server'), 2400);
    return true;
  } catch {
    SERVER.state = 'error';
    if (!silent) toast(L('save.fail'), 5200);
    return false;
  } finally {
    HOST.busy = false;
    studioSync();
    hostDirty();
    if (HOST.again || (S.dirty && SERVER.state === 'saved')) {
      HOST.again = false;
      scheduleAutosave();
    }
  }
}

/** Takes over a stored version (others' changes, a merge or a resolved conflict); waits while someone types or drags. */
function hostAdopt(script, rev, by, force = false) {
  if (!force && (EDIT.el || (typeof ADV !== 'undefined' && ADV.drag) || UI.modal)) return false;
  if (force) commitActiveEdit(true);
  const currentId = DECK.slides[S.index]?.id;
  setDeck(parseDeck(String(script || '')));
  HISTORY.past.length = 0;
  HISTORY.future.length = 0;
  if (rev !== undefined && rev !== null) SERVER.rev = rev;
  HOST.remote = null;
  let index = DECK.slides.findIndex(slide => slide.id === currentId);
  if (index < 0) index = Math.min(S.index, DECK.slides.length - 1);
  if (UI.started) {
    show(index, S.edit ? 0 : S.build, false);
    sidebarRender(true);
    studioSync();
  }
  if (by) toast(L('collab.updated', { name: by }), 2400);
  return true;
}

/** Keeps a stored version until nobody types any more (local retries only; nothing goes over the network). */
function hostLater(remote) {
  HOST.remote = remote;
  clearTimeout(HOST.retry);
  const again = () => {
    if (!HOST.remote) return;
    if (S.dirty) {
      // Own changes are newer: the next save merges both.
      HOST.remote = null;
      scheduleAutosave();
      return;
    }
    if (!hostAdopt(HOST.remote.script, HOST.remote.rev, HOST.remote.by)) HOST.retry = setTimeout(again, 1500);
  };
  HOST.retry = setTimeout(again, 1500);
}

function hostAssets(assets) {
  const clean = cleanAssets(assets);
  if (!Object.keys(clean).length) return 0;
  Object.assign(DECK.assets, clean);
  Object.keys(clean).forEach(name => HOST.known.add(name));
  if (UI.started && !EDIT.el && !UI.modal) show(S.index, S.edit ? 0 : S.build, false);
  if (UI.started) sidebarRender(true);
  return Object.keys(clean).length;
}

function hostPresence(people) {
  COLLAB.presence = (Array.isArray(people) ? people : [])
    .filter(person => person && typeof person.id === 'string')
    .map(person => ({ id: person.id, name: String(person.name || '?').slice(0, 60), slide: String(person.slide || ''), editing: Boolean(person.editing) }));
  collabMarkers();
  collabHere();
}

/** Image source in the CMS: the person's device or the website's media library (through the host). */
function hostPickImage(target, fromDevice) {
  const modal = openModal(
    `<div class="kn-hostpick"><header class="kn-modal-head"><div><strong>${esc(L('host.pick.title'))}</strong><span>${esc(L('host.pick.lead'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-hostpick-body"><button type="button" class="kn-btn is-primary" data-pick="media">${icon('image')}<span>${esc(L('host.pick.media'))}</span></button><button type="button" class="kn-btn" data-pick="device">${icon('upload')}<span>${esc(L('host.pick.device'))}</span></button></div></div>`,
    'is-hostpick',
  );
  modal.addEventListener('click', async event => {
    const choice = event.target.closest('[data-pick]')?.dataset.pick;
    if (!choice) return;
    closeModal();
    if (choice === 'device') return fromDevice();
    try {
      const reply = await hostRequest('kn:pick-image', {}, 15 * 60000);
      const data = reply && reply.ok && reply.value ? String(reply.value.data || '') : '';
      if (!data) return;
      const clean = cleanAssets({ picked: data });
      if (!clean.picked) throw new Error('unsupported');
      const id = uid(6);
      DECK.assets[id] = clean.picked;
      setImage(target, `asset:${id}`);
    } catch {
      toast(L('img.failed'), 5000);
    }
  });
}

/** One slide as an image (thumbnail in the CMS, PNG download): the same pictures the PowerPoint export draws. */
async function captureSlide(index, width = 480, type = 'image/webp', quality = 0.82) {
  const at = Math.max(0, Math.min(DECK.slides.length - 1, Number(index) || 0));
  const w = Math.max(160, Math.min(3840, Math.round(Number(width) || 480)));
  await pxLoadFaces();
  const host = pxHost();
  try {
    const css = pxDocumentCss(host);
    const slide = DECK.slides[at];
    host.classList.toggle('is-light', slideMode(slide) === 'light');
    host.querySelector('.kn-chrome').innerHTML = chromeHTML(at, true);
    const viewport = host.querySelector('.kn-viewport');
    const { el, builds } = slideElement(at, { static: true });
    applyBuild(el, builds - 1);
    viewport.appendChild(el);
    attachScript(el, slide, { static: true, build: builds - 1, builds });
    await Promise.all(Array.from(host.querySelectorAll('img')).map(img => (img.complete ? null : img.decode().catch(() => null))));
    await pxFrame();
    pxInlineImages(host);
    const frame = await pxRender(pxSvgDocument(host, css), w, Math.round((w * 9) / 16));
    return await pxBlob(frame, /^image\/(png|jpeg|webp)$/.test(type) ? type : 'image/png', quality);
  } finally {
    host.remove();
  }
}

/** Replaces the whole presentation (no undo entry, nothing marked as changed). */
function loadDeck(script, assets, rev) {
  commitActiveEdit();
  if (assets && typeof assets === 'object') DECK.assets = cleanAssets(assets);
  loadScript(String(script || ''));
  HISTORY.past.length = 0;
  HISTORY.future.length = 0;
  S.dirty = false;
  if (rev !== undefined) SERVER.rev = rev;
  if (UI.started) {
    buildSidebar();
    show(Math.min(S.index, DECK.slides.length - 1), 0, true);
    studioSync();
  }
}

async function exportBlob(format) {
  commitActiveEdit();
  if (format === 'html') return { blob: new Blob([buildHtml()], { type: 'text/html' }), name: `${slug(DECK.meta.title || 'praesentation')}.html` };
  if (format === 'pptx') return { blob: await buildPptx(), name: `${slug(localized(DECK.meta).title || DECK.meta.title || 'praesentation')}.pptx` };
  throw new Error(`unknown format ${format}`);
}

async function hostMessage(event) {
  if (event.source !== window.parent || event.origin !== HOST.origin) return;
  const msg = event.data;
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
  if (msg.type === 'kn:reply') {
    const done = HOST.pending.get(msg.id);
    if (done) {
      HOST.pending.delete(msg.id);
      done(msg);
    }
    return;
  }
  const reply = (ok, value) => hostPost({ type: 'kn:reply', id: msg.id ?? null, ok, ...(ok ? { value } : { error: String(value && value.message ? value.message : value) }) });
  try {
    if (msg.type === 'kn:load') {
      loadDeck(msg.script, msg.assets, msg.rev);
      reply(true, { slides: DECK.slides.length });
    } else if (msg.type === 'kn:get') {
      hostSlideIds();
      reply(true, { script: serializeDeck(DECK), assets: usedAssets(), title: DECK.meta.title || '', dirty: S.dirty, rev: SERVER.rev ?? null });
    } else if (msg.type === 'kn:export') reply(true, await exportBlob(msg.format));
    else if (msg.type === 'kn:print') {
      exportPdf();
      reply(true, null);
    } else if (msg.type === 'kn:edit') {
      setEdit(Boolean(msg.on) && !HOST.readonly);
      reply(true, { edit: S.edit });
    } else if (msg.type === 'kn:analyze') reply(true, analyzeDeck());
    else if (msg.type === 'kn:goto') {
      const index = typeof msg.slide === 'string' ? DECK.slides.findIndex(slide => slide.id === msg.slide) : Number(msg.index);
      if (index >= 0 && index < DECK.slides.length) show(index, 0, false);
      reply(true, { index: S.index });
    } else if (msg.type === 'kn:remote') {
      if (msg.assets) hostAssets(msg.assets);
      if (msg.resolved) {
        hostAdopt(msg.script, msg.rev, msg.by, true);
        S.dirty = false;
        SERVER.state = 'saved';
        clearDraft();
        studioSync();
        hostDirty();
        reply(true, { adopted: true });
      } else if (S.dirty) {
        // Own unsaved changes: saving merges them with the stored version.
        saveToServer(true);
        reply(true, { adopted: false, saving: true });
      } else if (hostAdopt(msg.script, msg.rev, msg.by)) reply(true, { adopted: true });
      else {
        hostLater({ script: msg.script, rev: msg.rev, by: msg.by });
        reply(true, { adopted: false });
      }
    } else if (msg.type === 'kn:assets') reply(true, { added: hostAssets(msg.assets) });
    else if (msg.type === 'kn:presence') {
      hostPresence(msg.people);
      reply(true, null);
    } else if (msg.type === 'kn:capture') reply(true, { blob: await captureSlide(msg.index, msg.width, msg.format) });
    else if (msg.type === 'kn:import') {
      if (HOST.readonly) throw new Error('read only');
      setEdit(true);
      openPptxImport(msg.blob);
      reply(true, null);
    } else if (msg.type === 'kn:ai') {
      if (!HOST.readonly) setEdit(true);
      openAiDialog();
      reply(true, null);
    } else if (msg.type === 'kn:flush') {
      commitActiveEdit();
      reply(true, { saved: S.dirty ? await saveToServer(true) : true, dirty: S.dirty });
    }
  } catch (error) {
    reply(false, error);
  }
}
