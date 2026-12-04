/* UX & product layouts: hub, phases, pipeline, insight, sequence, kit, areas, device, persona. */

/** Status pill on light product surfaces; the colour follows the wording. */
function pillTone(value) {
  const text = String(value ?? '').toLowerCase();
  if (/(fertig|erledigt|done|live|genehmigt|approved|aktiv|active|bestanden|passed|freigegeben|released)/.test(text)) return ' is-green';
  if (/(risiko|risk|blockiert|blocked|verzug|overdue|fehler|error|abgelehnt|rejected|kritisch|critical)/.test(text)) return ' is-red';
  if (/(wartet|waiting|pending|ausstehend|entwurf|draft|geplant|planned)/.test(text)) return ' is-amber';
  return '';
}
const pillOf = (r, path, value, ph = L('ph.state')) => (r.has(value) || r.edit ? `<span class="kn-pill${pillTone(value)}"><i></i>${r.t('span', '', path, value, { ph })}</span>` : '');
const staticPill = value => `<span class="kn-pill${pillTone(value)}"><i></i><span>${fmt(value)}</span></span>`;

/* hub: copy beside a core with 2–4 satellite cards ---------------------------------------------- */
const HUB_POS = {
  2: [[450, 98], [450, 612]],
  3: [[450, 98], [190, 612], [710, 612]],
  4: [[200, 120], [700, 120], [200, 590], [700, 590]],
};
defineLayout('hub', {
  render(s, r) {
    const items = (s.items || []).slice(0, 4);
    const pos = HUB_POS[clamp(items.length, 2, 4)];
    const spokes = items
      .map((_, i) => {
        const [x, y] = pos[i];
        const len = Math.hypot(x - 450, y - 355);
        const [jx, jy] = [450 + ((x - 450) / len) * 216, 355 + ((y - 355) / len) * 216];
        return `<line x1="450" y1="355" x2="${x}" y2="${y}"/><circle class="kn-hub-joint" cx="${jx.toFixed(1)}" cy="${jy.toFixed(1)}" r="6"/>`;
      })
      .join('');
    const cards = items
      .map((item, i) => {
        const [x, y] = pos[i];
        return `<div class="kn-hub-slot" data-item="items.${i}" style="left:${x}px;top:${y}px"><div class="kn-hub-card"${r.attrs({ at: 0, d: 420 + i * 160, fx: 'up' })}><span class="kn-hub-icon">${iconAt(item.icon, `items.${i}.icon`, 'dot')}</span><div>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></div></div>`;
      })
      .join('');
    const visual = `<div class="kn-hub" data-list="items"><svg class="kn-hub-lines" viewBox="0 0 900 710" aria-hidden="true"${r.attrs({ at: 0, d: 250, fx: 'fade' })}><circle class="kn-hub-ring" cx="450" cy="355" r="216"/><circle class="kn-hub-ring is-outer" cx="450" cy="355" r="290"/>${spokes}</svg><div class="kn-hub-core"${r.attrs({ at: 0, d: 200, fx: 'pop' })}>${iconAt(s.coreicon, 'coreicon', 'person')}${r.t('b', '', 'core', s.core, { ph: L('ph.core') })}</div>${cards}</div>`;
    const short = String(s.title || '').length <= 22;
    const side = String(s.side).toLowerCase() === 'left' ? ' is-left' : '';
    return `<div class="L-hub${side}"><div class="L-hub-text">${r.heading({ level: short ? 1 : 2 })}</div>${visual}</div>`;
  },
  sample: () => ({ eyebrow: 'Worum es geht', title: 'Was ist UX?', lead: 'Wir sorgen dafür, dass digitale Angebote für die Menschen funktionieren, die sie nutzen.', core: 'Nutzer', coreicon: 'person', items: [{ icon: 'search', title: 'Research', text: 'Verstehen, was gebraucht wird' }, { icon: 'devices', title: 'UX/UI Design', text: 'Gestalten, wie es funktioniert' }, { icon: 'apps', title: 'Design System', text: 'Mit gemeinsamen Teilen bauen' }] }),
});

/* phases: icon nodes with arrows, optional "we are here" and a band that runs through all ------ */
defineLayout('phases', {
  render(s, r) {
    const items = (s.items || []).slice(0, 6);
    const n = Math.max(items.length, 1);
    const current = clamp(Number(s.current) || 0, 0, n);
    const state = i => (!current ? '' : i < current - 1 ? ' is-done' : i === current - 1 ? ' is-current' : ' is-todo');
    const phases = items
      .map((item, i) => {
        const done = current && i < current - 1 ? `<i class="kn-phase-check">${icon('check')}</i>` : '';
        const here = current && i === current - 1 ? `<span class="kn-phase-here">${esc(L('here'))}</span>` : '';
        return `<li class="kn-phase${state(i)}" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 220, 150), fx: 'up' })}><span class="kn-phase-node">${iconAt(item.icon, `items.${i}.icon`, 'dot')}${done}</span>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}${here}</li>`;
      })
      .join('');
    const band = s.band || [];
    const bandHtml =
      band.length || r.has(s.bandtitle)
        ? `<div class="kn-band"${r.attrs({ at: 0, d: 380 + n * 150, fx: 'up' })}>${r.t('strong', '', 'bandtitle', s.bandtitle, { ph: L('ph.label') })}<ol data-list="band">${band.map((entry, i) => `<li data-item="band.${i}">${i ? icon('arrow') : ''}${r.t('span', '', `band.${i}.title`, entry.title, { ph: L('ph.item') })}</li>`).join('')}</ol></div>`
        : '';
    const texts = items.some(item => r.has(item.text)) ? ' has-text' : '';
    return `<div class="L-phases n-${n}${bandHtml ? ' has-band' : ''}${current ? ' has-current' : ''}${texts}">${r.heading()}<ol class="kn-phases" style="--n:${n}" data-list="items">${phases}</ol>${bandHtml}${r.t('p', 'kn-phases-caption', 'caption', s.caption, { at: 0, d: 500 + n * 150, ph: L('ph.caption') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Unser Vorgehen', title: 'So entstehen bessere Lösungen.', items: [{ icon: 'search', title: 'Verstehen' }, { icon: 'compass', title: 'Erkunden' }, { icon: 'edit', title: 'Gestalten' }, { icon: 'checklist', title: 'Testen' }, { icon: 'loop', title: 'Verbessern' }], bandtitle: 'Research', band: [{ title: 'Studien planen' }, { title: 'Forschen' }, { title: 'Erkenntnisse teilen' }] }),
});

/* pipeline: lists that lead from left to right into one highlighted result -------------------- */
defineLayout('pipeline', {
  render(s, r) {
    const items = (s.items || []).slice(0, 3);
    const n = items.length;
    const hasResult = r.has(s.result) || r.has(s.resulttext) || r.edit;
    const arrow = d => `<span class="kn-pipe-arrow"${r.attrs({ at: 0, d, fx: 'fade' })} aria-hidden="true">${icon('arrow')}</span>`;
    const cols = items
      .map((item, i) => `${i ? arrow(300 + i * 220) : ''}<section class="kn-pipe-col" data-item="items.${i}"${r.attrs({ at: 0, d: 240 + i * 220, fx: 'up' })}><div class="kn-pipe-head">${item.icon ? iconAt(item.icon, `items.${i}.icon`) : ''}${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.label') })}</div>${r.t('div', 'kn-pipe-list', `items.${i}.text`, item.text, { ph: L('ph.text'), multi: true })}</section>`)
      .join('');
    const result = hasResult ? `${n ? arrow(300 + n * 220) : ''}<section class="kn-pipe-result"${r.attrs({ at: 0, d: 360 + n * 220, fx: 'pop' })}>${iconAt(s.resulticon, 'resulticon', 'target')}${r.t('strong', '', 'result', s.result, { ph: L('ph.item') })}${r.t('p', '', 'resulttext', s.resulttext, { ph: L('ph.text') })}</section>` : '';
    const template = [...items.map(() => 'minmax(0, 1fr)'), ...(hasResult ? ['minmax(0, 1.1fr)'] : [])].join(' 96px ');
    return `<div class="L-pipeline n-${n}">${r.heading()}<div class="kn-pipe" style="grid-template-columns:${template}" data-list="items">${cols}${result}</div>${r.t('p', 'kn-phases-caption', 'caption', s.caption, { at: 0, d: 600 + n * 220, ph: L('ph.caption') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Research', title: 'Verstehen, bevor wir bauen.', items: [{ title: 'Wie wir lernen', text: '- Interviews\n- Beobachtung\n- Tests' }, { title: 'Was wir lernen', text: '- Bedürfnisse\n- Hürden\n- Erkenntnisse' }], resulticon: 'compass', result: 'Entscheidungen', resulttext: 'Wählen, was sich ändert' }),
});

/* insight: a user's voice, the decision it led to, and the screen that shows it ---------------- */
defineLayout('insight', {
  render(s, r) {
    const withQuote = r.has(s.quote) || (r.edit && !r.has(s.lead));
    const quote = withQuote ? `<blockquote class="kn-insight-quote"${r.attrs({ at: 0, d: 250, fx: 'up' })}>${r.t('p', 'kn-small-label', 'source', s.source, { ph: L('ph.source') })}${r.t('p', 'kn-insight-q', 'quote', s.quote, { ph: L('ph.quote') })}</blockquote>` : '';
    const decision = r.has(s.decision) || r.edit ? `<div class="kn-insight-decision"${r.attrs({ at: 0, d: 650, fx: 'up' })}>${icon('arrow')}<div>${r.t('p', 'kn-small-label', 'caption', s.caption, { ph: L('ph.label') })}${r.t('p', 'kn-insight-d', 'decision', s.decision, { ph: L('ph.text') })}</div></div>` : '';
    const items = (s.items || []).slice(0, 4);
    const steps = items
      .map((item, i) => {
        const state = checkState(item.state);
        const cls = state === 'done' ? ' is-done' : state === 'next' ? ' is-current' : '';
        return `<li class="kn-mock-step${cls}" data-item="items.${i}"><span>${state === 'done' ? icon('check') : ''}</span>${r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}</li>`;
      })
      .join('');
    const next = r.has(s.next) || r.has(s.nexttitle) || r.edit ? `<div class="kn-mock-next">${r.t('strong', '', 'nexttitle', s.nexttitle, { ph: L('ph.label') })}${r.t('p', '', 'next', s.next, { ph: L('ph.text') })}</div>` : '';
    const mock = `<div class="kn-mock"${r.attrs({ at: 0, d: 420, fx: 'right' })}><div class="kn-mock-bar">${iconAt(s.icon, 'icon', 'apps')}${r.t('span', '', 'screen', s.screen, { ph: L('ph.screen') })}</div><div class="kn-mock-main"><div class="kn-mock-status">${r.t('strong', '', 'name', s.name, { ph: L('ph.name') })}${pillOf(r, 'status', s.status)}</div>${items.length || r.edit ? `<ol class="kn-mock-steps" style="--n:${Math.max(items.length, 1)}" data-list="items">${steps}</ol>` : ''}${next}</div></div>`;
    const head = r.heading({ lead: withQuote ? false : undefined });
    return withQuote
      ? `<div class="L-insight has-quote">${head}<div class="L-insight-body"><div class="L-insight-story">${quote}${decision}</div>${mock}</div></div>`
      : `<div class="L-insight"><div class="L-insight-body"><div class="L-insight-story">${head}${decision}</div>${mock}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Von der Erkenntnis zur Lösung', title: 'Erkenntnisse leiten Entscheidungen.', source: 'Aus dem Nutzertest', quote: 'Ich habe den Antrag abgeschickt. Und jetzt?', caption: 'Design-Entscheidung', decision: 'Status und nächsten Schritt immer zeigen.', icon: 'apps', screen: 'Zugangsantrag', name: 'Ihr Antrag', status: 'In Prüfung', items: [{ title: 'Eingereicht', state: 'done' }, { title: 'In Prüfung', state: 'next' }, { title: 'Fertig' }], nexttitle: 'Nächster Schritt', next: 'Sie bekommen eine E-Mail, sobald alles bereit ist.' }),
});

/* sequence: picture tiles with arrows, from a need to a finished experience -------------------- */
const SEQ_VISUALS = ['person', 'wire', 'screen', 'parts', 'phone', 'icon', 'image', 'number'];
function seqVisual(item, i, r) {
  const given = String(item.visual || '').trim().toLowerCase();
  const kind = SEQ_VISUALS.includes(given) ? given : r.has(item.image) ? 'image' : r.has(item.value) ? 'number' : 'icon';
  const p = `items.${i}`;
  const text = (cls, ph) => r.t('p', cls, `${p}.text`, item.text, { ph });
  const lines = '<i class="kn-mock-line"></i><i class="kn-mock-line is-short"></i>';
  switch (kind) {
    case 'person':
      return `<div class="kn-seq-pic is-person"><span class="kn-seq-avatar">${iconAt(item.icon, `${p}.icon`, 'person')}</span>${text('kn-seq-say', L('ph.quote'))}</div>`;
    case 'wire':
      return '<div class="kn-seq-pic is-wire" aria-hidden="true"><div class="kn-wire"><div class="kn-wire-top"><i></i><i></i><i></i></div><i class="kn-wire-line"></i><i class="kn-wire-pill"></i><div class="kn-wire-area"><i></i><i></i></div><i class="kn-wire-line is-short"></i></div></div>';
    case 'screen':
      return `<div class="kn-seq-pic is-screen"><div class="kn-mini"><div class="kn-mini-bar">${iconAt(item.icon, `${p}.icon`, 'apps')}<i></i></div><div class="kn-mini-main">${r.t('strong', '', `${p}.text`, item.text, { ph: L('ph.screen') })}${pillOf(r, `${p}.value`, item.value)}${lines}</div></div></div>`;
    case 'parts':
      return `<div class="kn-seq-pic is-parts"><div class="kn-part-box">${pillOf(r, `${p}.value`, item.value)}</div><div class="kn-part-box">${r.t('span', 'kn-ui-btn', `${p}.text`, item.text, { ph: L('ph.button') })}</div></div>`;
    case 'phone':
      return `<div class="kn-seq-pic is-phone"><div class="kn-mini-phone"><i class="kn-phone-notch"></i>${r.t('strong', '', `${p}.text`, item.text, { ph: L('ph.screen') })}${pillOf(r, `${p}.value`, item.value)}${lines}<i class="kn-mock-btn"></i></div></div>`;
    case 'image':
      return `<div class="kn-seq-pic is-image">${r.media(`${p}.image`, item.image, { cls: 'kn-seq-img', alt: item.title || '' })}</div>`;
    case 'number':
      return `<div class="kn-seq-pic is-number">${r.t('b', 'kn-seq-value', `${p}.value`, item.value, { ph: L('ph.value') })}${text('kn-seq-note', L('ph.text'))}</div>`;
    default:
      return `<div class="kn-seq-pic is-icon"><span class="kn-seq-avatar">${iconAt(item.icon, `${p}.icon`, 'dot')}</span>${text('kn-seq-note', L('ph.text'))}</div>`;
  }
}
defineLayout('sequence', {
  render(s, r) {
    const items = (s.items || []).slice(0, 5);
    const n = Math.max(items.length, 1);
    const tiles = items.map((item, i) => `<li class="kn-seq-item" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 240, 170), fx: 'up' })}>${seqVisual(item, i, r)}${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}</li>`).join('');
    return `<div class="L-sequence n-${n}">${r.heading()}<ol class="kn-seq" style="--n:${n}" data-list="items">${tiles}</ol>${r.t('p', 'kn-phases-caption', 'caption', s.caption, { at: 0, d: 400 + n * 170, ph: L('ph.caption') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Design', title: 'Aus Erkenntnissen werden Erlebnisse.', items: [{ visual: 'person', title: 'Bedarf', text: 'Wo ist mein Antrag?' }, { visual: 'wire', title: 'Konzept' }, { visual: 'screen', title: 'UI', text: 'Zugangsantrag', value: 'In Prüfung' }, { visual: 'parts', title: 'Bausteine', text: 'Details', value: 'In Prüfung' }, { visual: 'phone', title: 'Erlebnis', text: 'Antragsstatus', value: 'In Prüfung' }] }),
});

/* kit: shared building blocks on the left, the products that reuse them on the right ---------- */
const KIT_VISUALS = ['pill', 'button', 'input', 'chip', 'toggle', 'check'];
const kitKind = (item, i) => {
  const given = String(item.visual || '').trim().toLowerCase();
  return KIT_VISUALS.includes(given) ? given : ['pill', 'button', 'input'][i % 3];
};
function kitSample(kind, path, value, r) {
  const t = (cls, ph) => r.t('span', cls, path, value, { ph });
  if (kind === 'pill') return pillOf(r, path, value);
  if (kind === 'button') return t('kn-ui-btn', L('ph.button'));
  if (kind === 'input') return `<span class="kn-ui-input">${icon('search')}${t('', L('ph.item'))}</span>`;
  if (kind === 'toggle') return `<span class="kn-ui-toggle"><i></i>${t('', L('ph.item'))}</span>`;
  if (kind === 'check') return `<span class="kn-ui-check">${icon('check')}${t('', L('ph.item'))}</span>`;
  return `<span class="kn-ui-chip">${t('', L('ph.item'))}</span>`;
}
defineLayout('kit', {
  render(s, r) {
    const parts = (s.items || []).slice(0, 4);
    const screens = (s.rightitems || []).slice(0, 3);
    const sample = kind => {
      const i = parts.findIndex((item, k) => kitKind(item, k) === kind && r.has(item.text));
      return i < 0 ? '' : kind === 'input' ? `<span class="kn-ui-input is-small">${icon('search')}<span>${fmt(parts[i].text)}</span></span>` : kind === 'button' ? `<span class="kn-ui-btn">${fmt(parts[i].text)}</span>` : staticPill(parts[i].text);
    };
    const rows = parts
      .map((item, i) => `<div class="kn-kit-part" data-item="items.${i}"${r.attrs(itemBuild(r, i, 260, 120))}>${r.t('span', 'kn-kit-type', `items.${i}.title`, item.title, { ph: L('ph.label') })}${kitSample(kitKind(item, i), `items.${i}.text`, item.text, r)}</div>`)
      .join('');
    const shots = screens
      .map((item, i) => `<div class="kn-kit-screen" data-item="rightitems.${i}"${r.attrs({ at: 0, d: 820 + i * 160, fx: 'right' })}><div class="kn-kit-bar">${iconAt(item.icon, `rightitems.${i}.icon`, 'apps')}${r.t('span', '', `rightitems.${i}.title`, item.title, { ph: L('ph.screen') })}${sample('input')}</div><div class="kn-kit-row">${r.t('strong', '', `rightitems.${i}.text`, item.text, { ph: L('ph.item') })}${sample('pill')}${sample('button')}</div></div>`)
      .join('');
    const m = Math.max(screens.length, 1);
    const links = `<div class="kn-kit-links" style="--m:${m}"${r.attrs({ at: 0, d: 700, fx: 'fade' })} aria-hidden="true">${'<i></i>'.repeat(m)}</div>`;
    return `<div class="L-kit">${r.heading()}<div class="kn-kit"><div class="kn-kit-col">${r.t('h3', 'kn-small-label', 'left', s.left, { at: 0, d: 200, ph: L('ph.label') })}<div class="kn-kit-parts" data-list="items">${rows}</div></div>${links}<div class="kn-kit-col">${r.t('h3', 'kn-small-label', 'right', s.right, { at: 0, d: 700, ph: L('ph.label') })}<div class="kn-kit-screens" data-list="rightitems">${shots}</div></div></div>${r.t('p', 'kn-phases-caption', 'caption', s.caption, { at: 0, d: 1200, ph: L('ph.caption') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Design System', title: 'Ein System. Vertraute Erlebnisse.', left: 'Gemeinsame Bausteine', right: 'In allen Produkten', items: [{ title: 'Status', text: 'In Prüfung', visual: 'pill' }, { title: 'Aktion', text: 'Details', visual: 'button' }, { title: 'Eingabe', text: 'Suchen', visual: 'input' }], rightitems: [{ icon: 'key', title: 'Zugangsanträge', text: 'Kontozugang' }, { icon: 'checklist', title: 'Dokumentfreigabe', text: 'Freigabe-Checkliste' }], caption: 'Wer ein Muster einmal kennt, erkennt es überall wieder.' }),
});

/* areas: numbered fields with a top line, a big name and one sentence ------------------------- */
defineLayout('areas', {
  render(s, r) {
    const items = (s.items || []).slice(0, 9);
    const n = items.length;
    const cols = clamp(Number(s.columns) || (n <= 3 ? Math.max(n, 1) : n === 4 ? 2 : 3), 1, 4);
    const rows = Math.ceil(Math.max(n, 1) / cols);
    const tiles = items
      .map((item, i) => `<li class="kn-area" data-item="items.${i}"${r.attrs(itemBuild(r, i, 220, 90))}><span class="kn-area-num" aria-hidden="true">${pad(i + 1)}</span>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.has(item.text) || r.edit ? `<p class="kn-area-line">${iconAt(item.icon, `items.${i}.icon`, 'sparkle')}${r.t('span', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</p>` : ''}</li>`)
      .join('');
    return `<div class="L-areas rows-${rows} cols-${cols}">${r.heading()}<ol class="kn-areas" style="--cols:${cols}" data-list="items">${tiles}</ol></div>`;
  },
  sample: () => ({ eyebrow: 'KI im Alltag', title: 'Wo KI uns hilft.', items: [{ title: 'Research', text: 'Interviews transkribieren' }, { title: 'Synthese', text: 'Beobachtungen clustern' }, { title: 'Ideen', text: 'Alternativen entwickeln' }, { title: 'Prototypen', text: 'Interaktionen entwerfen' }, { title: 'Tests', text: 'Testaufgaben vorbereiten' }, { title: 'Doku', text: 'Berichtsentwürfe erstellen' }] }),
});

/* device: copy beside a phone or browser with a screen built from text ------------------------- */
defineLayout('device', {
  render(s, r) {
    const browser = String(s.frame || '').toLowerCase() === 'browser';
    const side = String(s.side).toLowerCase() === 'left' ? ' is-left' : '';
    const items = (s.items || []).slice(0, 5);
    const list = items.length || r.edit ? `<ul class="kn-checklist" data-list="items">${items.map((item, i) => `<li data-item="items.${i}"${r.attrs(itemBuild(r, i, 420, 110))}>${iconAt(item.icon, `items.${i}.icon`, 'check')}<div>${r.t(item.text ? 'strong' : 'span', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('span', '', `items.${i}.text`, item.text)}</div></li>`).join('')}</ul>` : '';
    const rows = (s.rightitems || []).slice(0, browser ? 5 : 4);
    const rowHtml = rows
      .map((row, i) => `<div class="kn-dev-row" data-item="rightitems.${i}">${row.icon ? `<span class="kn-dev-ico">${iconAt(row.icon, `rightitems.${i}.icon`)}</span>` : ''}<div class="kn-dev-row-text">${r.t('strong', '', `rightitems.${i}.title`, row.title, { ph: L('ph.item') })}${r.t('span', '', `rightitems.${i}.text`, row.text, { ph: L('ph.text') })}</div>${pillOf(r, `rightitems.${i}.value`, row.value)}${browser ? `<span class="kn-dev-go">${icon('chevronRight')}</span>` : ''}</div>`)
      .join('');
    const screen = `<div class="kn-dev-screen"><div class="kn-dev-head">${iconAt(s.icon, 'icon', 'apps')}${r.t('strong', '', 'screen', s.screen, { ph: L('ph.screen') })}${pillOf(r, 'status', s.status)}</div><div class="kn-dev-rows" data-list="rightitems">${rowHtml}</div>${r.has(s.cta) || r.edit ? `<div class="kn-dev-foot">${r.t('span', 'kn-ui-btn', 'cta', s.cta, { ph: L('ph.button') })}</div>` : ''}</div>`;
    const device = browser
      ? `<div class="kn-dev-browser"><div class="kn-browser-bar"><i></i><i></i><i></i><span>${icon('lock')}${r.t('span', '', 'url', s.url, { ph: `app.${BRAND_DOMAIN}` })}</span></div>${screen}</div>`
      : `<div class="kn-dev-phone"><i class="kn-phone-notch"></i>${screen}</div>`;
    return `<div class="L-device ${browser ? 'is-browser' : 'is-phone'}${side}"><div class="L-device-text">${r.heading()}${list}</div><figure class="L-device-figure"${r.attrs({ at: 0, d: 250, fx: side ? 'left' : 'right' })}>${device}</figure></div>`;
  },
  sample: () => ({ eyebrow: 'Neu in der App', title: 'Jeder Antrag. Ein Blick.', lead: 'Der Status ist immer sichtbar – auch unterwegs.', items: [{ icon: 'eye', title: 'Status auf einen Blick' }, { icon: 'mail', title: 'Benachrichtigung bei Änderungen' }, { icon: 'bolt', title: 'Nächster Schritt direkt antippen' }], frame: 'phone', icon: 'apps', screen: 'Meine Anträge', rightitems: [{ title: 'Kontozugang', text: 'seit 2 Tagen', value: 'In Prüfung' }, { title: 'Laptop', text: 'gestern', value: 'Genehmigt' }, { title: 'Parkplatz', text: 'heute', value: 'Wartet' }], cta: 'Neuer Antrag' }),
});

/* persona: who we design for – card with photo or avatar, needs in columns -------------------- */
defineLayout('persona', {
  render(s, r) {
    const cols = (s.items || []).slice(0, 3);
    const avatar = r.has(s.image) || r.edit ? r.media('image', s.image, { cls: 'kn-persona-photo', at: 0, d: 150, fx: 'pop', alt: s.name || '' }) : `<span class="kn-persona-avatar"${r.attrs({ at: 0, d: 150, fx: 'pop' })}>${iconAt(s.icon, 'icon', 'person')}</span>`;
    const card = `<aside class="kn-persona-card"${r.attrs({ at: 0, d: 100, fx: 'left' })}>${avatar}${r.t('h2', 'kn-persona-name', 'name', s.name, { ph: L('ph.name') })}${r.t('p', 'kn-persona-role', 'role', s.role, { ph: L('ph.role') })}${chipsRow(s, r, { d: 350 })}${r.t('blockquote', 'kn-persona-quote', 'quote', s.quote, { at: 0, d: 500, ph: L('ph.quote') })}</aside>`;
    const columns = cols
      .map((col, i) => `<section class="kn-persona-col" data-item="items.${i}"${r.attrs(itemBuild(r, i, 380, 140))}><header>${iconAt(col.icon, `items.${i}.icon`, 'dot')}${r.t('h3', '', `items.${i}.title`, col.title, { ph: L('ph.label') })}</header>${r.t('div', 'kn-persona-list', `items.${i}.text`, col.text, { ph: L('ph.text'), multi: true })}</section>`)
      .join('');
    return `<div class="L-persona">${card}<div class="L-persona-main">${hasHeading(s, r) ? r.heading() : ''}<div class="kn-persona-cols" style="--n:${Math.max(cols.length, 1)}" data-list="items">${columns}</div></div></div>`;
  },
  sample: () => ({ eyebrow: 'Persona', title: 'Für wen wir gestalten.', name: 'Sandra, 41', role: 'Servicetechnikerin, viel unterwegs', chips: ['Tablet', 'Oft offline', '12 Termine/Woche'], quote: 'Ich will vor Ort fertig werden – nicht abends im Hotel.', items: [{ icon: 'target', title: 'Ziele', text: '- Bericht direkt beim Kunden abschließen\n- Keine doppelte Erfassung' }, { icon: 'warning', title: 'Hürden', text: '- Schlechte Verbindung\n- Formulare mit 80 Feldern' }, { icon: 'idea', title: 'Was hilft', text: '- Offline-Modus\n- Vorausgefüllte Felder' }] }),
});

