/* Live projects of the online workspace: slide-level saves that the server merges, polling for the others' changes, who is on which slide. */
const COLLAB = { base: null, timer: 0, known: new Set(), presence: [], self: '', sentSlide: '', needAdopt: false, gone: false };
const collabOn = () => Boolean(SERVER.info && SERVER.info.project);
const serverMode = () => Boolean(HOST.on || (SERVER.info && (SERVER.key || SERVER.info.project)));

/** { meta, slides: [{ id, text }] } – same split as the server uses for merging. */
function splitBlocks(script) {
  const blocks = [[]];
  for (const line of String(script).split('\n')) {
    if (/^\s*-{3,}\s*$/.test(line)) blocks.push([]);
    else blocks[blocks.length - 1].push(line);
  }
  let meta = '';
  let metaSeen = false;
  const slides = [];
  for (const block of blocks) {
    const text = block.join('\n').trim();
    if (!text) continue;
    if (!/^layout\s*:/im.test(text) && !metaSeen && !slides.length) {
      meta = text;
      metaSeen = true;
      continue;
    }
    slides.push({ id: (text.match(/^id\s*:\s*(\S+)/im) || [])[1] || '', text });
  }
  return { meta, slides };
}

function collabInit(server) {
  COLLAB.known = new Set(server.assetIds || []);
  COLLAB.self = server.user?.id || '';
  DECK.slides.forEach(ensureSlideId);
  COLLAB.base = splitBlocks(serializeDeck(DECK));
  document.addEventListener('visibilitychange', () => !document.hidden && collabSchedule(200));
  window.addEventListener('focus', () => collabSchedule(200));
  collabSchedule(700);
  collabAssets();
}

/** What changed since the last version both sides agreed on. */
function collabPatch() {
  // Merging works per slide id: a pasted or copied slide that kept its id gets a new one.
  const seen = new Set();
  DECK.slides.forEach(slide => {
    if (slide.id && seen.has(slide.id)) delete slide.id;
    ensureSlideId(slide);
    seen.add(slide.id);
  });
  const now = splitBlocks(serializeDeck(DECK));
  const base = COLLAB.base || { meta: '', slides: [] };
  const before = new Map(base.slides.map(slide => [slide.id, slide.text]));
  const ids = now.slides.map(slide => slide.id);
  const common = ids.filter(id => before.has(id));
  return {
    now,
    changed: now.slides.filter(slide => before.get(slide.id) !== slide.text).map(slide => slide.id),
    deleted: base.slides.map(slide => slide.id).filter(id => !ids.includes(id)),
    order: common.join(',') !== base.slides.map(slide => slide.id).filter(id => ids.includes(id)).join(','),
    head: now.meta !== base.meta,
  };
}

async function collabSave(silent = false) {
  if (COLLAB.gone) return true;
  if (SERVER.busy) {
    SERVER.again = true;
    return true;
  }
  SERVER.busy = true;
  SERVER.state = 'saving';
  studioSync();
  const sent = SERVER.version || 0;
  try {
    const patch = collabPatch();
    if (!patch.changed.length && !patch.deleted.length && !patch.order && !patch.head) {
      SERVER.state = 'saved';
      if ((SERVER.version || 0) === sent) S.dirty = false;
      return true;
    }
    const assets = {};
    for (const [id, url] of Object.entries(usedAssets())) if (!COLLAB.known.has(id)) assets[id] = url;
    const response = await fetch(SERVER.info.api, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-KN': '1' },
      body: JSON.stringify({ base: SERVER.rev, script: serializeDeck(DECK), changed: patch.changed, deleted: patch.deleted, order: patch.order, head: patch.head, assets }),
    });
    if (response.status === 401 || response.status === 404) {
      collabGone(response.status);
      return true;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      SERVER.state = 'error';
      if (!silent || response.status === 422 || response.status === 413) toast(`${L('save.fail.short')}${data.error ? ` (${data.error})` : ''}`, 6000);
      return true;
    }
    Object.keys(assets).forEach(id => COLLAB.known.add(id));
    SERVER.rev = data.rev;
    SERVER.state = 'saved';
    DOC.saved = Date.now();
    const untouched = (SERVER.version || 0) === sent;
    COLLAB.base = patch.now;
    if (data.merged && data.script) {
      if (!untouched || !adoptRemote(data.script)) COLLAB.needAdopt = true;
    }
    if (untouched) {
      S.dirty = false;
      clearDraft();
    }
    if (!silent) toast(L('saved.server'), 2000);
    return true;
  } catch {
    SERVER.state = 'error';
    if (!silent) toast(L('save.fail.short'), 5200);
    return true;
  } finally {
    SERVER.busy = false;
    studioSync();
    if (SERVER.again || (S.dirty && SERVER.state === 'saved')) {
      SERVER.again = false;
      scheduleAutosave();
    }
  }
}

/** Takes over the server version; waits while someone is typing, dragging or has a dialog open. */
function adoptRemote(script) {
  if (EDIT.el || ADV.drag || UI.modal) return false;
  const currentId = DECK.slides[S.index]?.id;
  setDeck(parseDeck(script));
  // Undo would bring back the others' old versions, so it starts fresh.
  HISTORY.past.length = 0;
  HISTORY.future.length = 0;
  COLLAB.base = splitBlocks(serializeDeck(DECK));
  COLLAB.needAdopt = false;
  let index = DECK.slides.findIndex(slide => slide.id === currentId);
  if (index < 0) index = Math.min(S.index, DECK.slides.length - 1);
  show(index, S.edit ? 0 : S.build, false);
  sidebarRender(true);
  studioSync();
  collabAssets();
  return true;
}

/** Images other people added (or too many for the first page load): fetched in batches, then part of this page. */
async function collabAssets() {
  let changed = false;
  try {
    for (let round = 0; round < 12; round += 1) {
      const missing = [...new Set([...serializeDeck(DECK).matchAll(/asset:([A-Za-z0-9_-]+)/g)].map(match => match[1]))].filter(id => !DECK.assets[id]);
      if (!missing.length) break;
      const response = await fetch(`${SERVER.info.api}&assets=${encodeURIComponent(missing.slice(0, 60).join(','))}`, { headers: { 'X-KN': '1' }, cache: 'no-store' });
      if (!response.ok) break;
      const assets = cleanAssets((await response.json()).assets);
      if (!Object.keys(assets).length) break;
      Object.assign(DECK.assets, assets);
      Object.keys(assets).forEach(id => COLLAB.known.add(id));
      changed = true;
    }
  } catch {
    /* next adoption tries again */
  }
  if (!changed) return;
  if (!EDIT.el && !UI.modal) show(S.index, S.edit ? 0 : S.build, false);
  sidebarRender(true);
}

function collabSchedule(ms) {
  if (!collabOn() || COLLAB.gone) return;
  clearTimeout(COLLAB.timer);
  COLLAB.timer = setTimeout(collabPoll, ms ?? (document.hidden ? 15000 : 2500));
}

async function collabPoll() {
  try {
    const idle = !S.dirty && !SERVER.busy;
    const since = COLLAB.needAdopt && idle ? 0 : SERVER.rev || 0;
    const slide = DECK.slides[S.index]?.id || '';
    COLLAB.sentSlide = slide;
    const editing = EDIT.el || ADV.drag ? 1 : 0;
    const response = await fetch(`${SERVER.info.api}&since=${since}&slide=${encodeURIComponent(slide)}&editing=${editing}`, { headers: { 'X-KN': '1' }, cache: 'no-store' });
    if (response.status === 401 || response.status === 404) return collabGone(response.status);
    if (!response.ok) return;
    const data = await response.json();
    collabPresence(data.presence || [], data.self);
    if (!data.script) return;
    if (!idle) saveToServer(true);
    else if (adoptRemote(data.script)) {
      if (data.rev !== SERVER.rev && data.by) toast(L('collab.updated', { name: data.by }), 2200);
      SERVER.rev = data.rev;
    } else COLLAB.needAdopt = true;
  } catch {
    /* offline for a moment: the next poll tries again */
  } finally {
    collabSchedule();
  }
}

const personHue = id => [...String(id)].reduce((hash, ch) => (hash * 31 + ch.charCodeAt(0)) % 360, 17);
const initialsOf = name => String(name || '?').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('') || '?';
const avatarHTML = (person, label) => `<i class="kn-peer${person.editing ? ' is-typing' : ''}" style="--hue:${personHue(person.id)}" title="${esc(label)}">${esc(initialsOf(person.name))}</i>`;

/** After every slide change: bubble on the stage, and tell the others soon where we are. */
function collabMoved() {
  collabHere();
  if ((DECK.slides[S.index]?.id || '') !== COLLAB.sentSlide) collabSchedule(400);
}

/** Bubble at the top right of the slide: who else is on it right now (edit mode only). */
function collabHere() {
  const canvas = $('.kn-canvas');
  if (!canvas) return;
  const id = DECK.slides[S.index]?.id;
  const here = S.edit && id ? COLLAB.presence.filter(person => person.slide === id) : [];
  let bubble = $('.kn-collab-here', canvas);
  if (!here.length) return bubble?.remove();
  if (!bubble) {
    canvas.insertAdjacentHTML('beforeend', '<div class="kn-collab-here" data-ui role="status"></div>');
    bubble = $('.kn-collab-here', canvas);
  }
  const typing = here.filter(person => person.editing);
  const names = list => list.map(person => person.name).join(', ');
  const text = typing.length ? L('collab.typing', { names: names(typing) }) : L('collab.here', { names: names(here) });
  bubble.innerHTML = `<span class="kn-collab-here-people">${here.map(person => avatarHTML(person, person.name)).join('')}</span><span>${esc(text)}</span>`;
}

function collabPresence(list, self) {
  COLLAB.self = self || COLLAB.self;
  COLLAB.presence = list.filter(person => person.id !== COLLAB.self);
  const slideNo = id => DECK.slides.findIndex(slide => slide.id === id) + 1;
  const bar = $('.kn-collab-bar');
  if (bar) {
    const me = { id: COLLAB.self, name: SERVER.info.user?.name || L('collab.you') };
    const others = COLLAB.presence.map(person => avatarHTML(person, `${person.name}${slideNo(person.slide) ? ` · ${L('collab.on', { n: slideNo(person.slide) })}` : ''}`)).join('');
    bar.innerHTML = `<span class="kn-collab-live"><b></b>${esc(L('collab.live'))}</span>${avatarHTML(me, `${me.name} (${L('collab.you')})`)}${others}${COLLAB.presence.length ? '' : `<small>${esc(L('collab.alone'))}</small>`}`;
  }
  collabMarkers();
  collabHere();
}

/** Small avatars on the sidebar thumbnails: who is looking at which slide. */
function collabMarkers() {
  $$('.kn-sb-people').forEach(node => {
    const here = COLLAB.presence.filter(person => person.slide && person.slide === node.dataset.sid);
    node.innerHTML = here.map(person => avatarHTML(person, person.name)).join('');
  });
}

function collabGone(status) {
  COLLAB.gone = true;
  clearTimeout(COLLAB.timer);
  SERVER.state = 'error';
  studioSync();
  if ($('.kn-banner.is-collab')) return;
  const text = L(status === 404 ? 'collab.noaccess' : 'collab.gone');
  document.body.insertAdjacentHTML('beforeend', `<div class="kn-banner is-collab" role="alert">${icon('warning')}<span>${esc(text)}</span><button type="button" class="kn-btn is-primary" data-collab="signin">${esc(L(status === 404 ? 'collab.workspace' : 'collab.signin'))}</button></div>`);
  $('.kn-banner.is-collab [data-collab]').addEventListener('click', () => {
    location.href = `${SERVER.info.workspace || '/workspace'}?next=${encodeURIComponent(location.pathname)}`;
  });
}

async function goWorkspace() {
  commitActiveEdit();
  if (S.dirty || SERVER.busy) await flushSave();
  S.dirty = false;
  location.href = SERVER.info.workspace || '/workspace';
}

async function openInvite() {
  commitActiveEdit();
  const owner = SERVER.info.role === 'owner';
  const modal = openModal(
    `<div class="kn-invite"><header class="kn-modal-head"><div><strong>${esc(L('collab.invite.title'))}</strong><span>${esc(L('collab.invite.lead'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-invite-body"><div class="kn-linkhint-row"><input type="text" readonly value="…" aria-label="${esc(L('collab.invite.title'))}"><button type="button" class="kn-btn is-primary" data-inv="copy">${icon('copy')}<span>${esc(L('lh.copy'))}</span></button></div><p>${esc(L('collab.invite.note'))}</p>${owner ? `<button type="button" class="kn-btn" data-inv="renew">${icon('replay')}<span>${esc(L('collab.invite.renew'))}</span></button>` : ''}
  <div class="kn-invite-ai"><strong>${esc(L('collab.ai'))}</strong><div class="kn-linkhint-row"><input type="text" readonly value="${esc(`${location.origin}/mcp/p/${SERVER.info.id}`)}" aria-label="${esc(L('collab.ai'))}"><button type="button" class="kn-btn" data-inv="copy">${icon('copy')}<span>${esc(L('lh.copy'))}</span></button></div><p>${esc(L('collab.ai.note'))} <a href="${esc(SERVER.info.workspace || '/workspace')}#ai" target="_blank" rel="noopener">${esc(L('collab.workspace'))}</a></p></div></div></div>`,
    'is-invite',
  );
  const input = $('input', modal);
  const request = async action => {
    const response = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KN': '1' }, body: JSON.stringify({ action, id: SERVER.info.id }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || String(response.status));
    input.value = data.link;
  };
  request('invite').catch(error => toast(error.message, 5000));
  modal.addEventListener('click', async event => {
    const action = event.target.closest('[data-inv]')?.dataset.inv;
    if (action === 'copy') {
      const button = event.target.closest('[data-inv]');
      const field = button.closest('.kn-linkhint-row').querySelector('input');
      const ok = await navigator.clipboard.writeText(field.value).then(
        () => true,
        () => false,
      );
      if (ok) button.innerHTML = `${icon('check')}<span>${esc(L('lh.copied'))}</span>`;
      else field.select();
    }
    if (action === 'renew' && window.confirm(L('collab.invite.confirm'))) request('renew').catch(error => toast(error.message, 5000));
  });
  $$('input', modal).forEach(field => field.addEventListener('focus', () => field.select()));
}

