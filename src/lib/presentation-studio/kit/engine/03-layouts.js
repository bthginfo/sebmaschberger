/* Layouts: each turns one slide's fields into markup made of the shared components. */
const LAYOUTS = {};
let RENDER_SEQ = 0;

function defineLayout(name, def) {
  LAYOUTS[name] = { name, mode: 'all', ...def };
}

const isTruthy = value => /^(1|true|yes|ja|on)$/i.test(String(value ?? '').trim());

/** Only embedded images: web addresses and files next to the HTML would open outside connections. */
function resolveImage(ref, assets) {
  const value = String(ref ?? '').trim();
  if (!value) return null;
  if (value.startsWith('asset:')) return assets[value.slice(6)] || null;
  return SAFE_IMAGE.test(value) ? value : null;
}

/** Image or embedded video for a media slot: { url, video } or null. */
function resolveMedia(ref, assets) {
  const value = String(ref ?? '').trim();
  const data = value.startsWith('asset:') ? assets[value.slice(6)] : value;
  if (!data) return null;
  if (SAFE_VIDEO.test(data)) return { url: videoUrl(value.startsWith('asset:') ? value : data, data), video: true };
  return SAFE_IMAGE.test(data) ? { url: data, video: false } : null;
}

/** [key, value] of the first field that exists, so "label" or "title" both work. */
function fieldOf(item, keys) {
  for (const key of keys) if (item[key] !== undefined && item[key] !== '') return [key, item[key]];
  return [keys[0], ''];
}

/** Render helpers bound to one slide. */
// Running-text fields: line breaks, bullet and numbered lists allowed.
const MULTI_FIELD = /(^|\.)(text|lead|body|quote|note|recommendation|aside|answer|greeting|signoff|decision|next|resulttext)$/;
function makeRenderer(slide, opt) {
  const edit = Boolean(opt.edit);
  const seq = (RENDER_SEQ += 1);
  const attrs = (o = {}) => {
    let out = '';
    if (o.at !== undefined && o.at !== null) out += ` data-at="${o.at}"`;
    if (o.fx) out += ` data-fx="${o.fx}"`;
    const style = [o.d ? `--d:${Math.round(o.d)}ms` : '', o.style || ''].filter(Boolean).join(';');
    if (style) out += ` style="${style}"`;
    return out;
  };
  const has = value => value !== undefined && value !== null && String(value).trim() !== '';
  const t = (tag, cls, path, value, o = {}) => {
    const filled = has(value);
    if (!filled && !(edit && o.ph)) return '';
    const multi = o.multi || (!o.raw && MULTI_FIELD.test(path));
    const flags = `${filled ? '' : ' data-empty'}${o.raw ? ' data-raw' : ''}${multi ? ' data-multi' : ''}`;
    return `<${tag}${cls ? ` class="${cls}"` : ''} data-f="${path}"${flags}${attrs(o)}>${filled ? (multi ? fmtBlock(value) : fmt(value)) : esc(o.ph)}</${tag}>`;
  };
  const media = (path, ref, o = {}) => {
    const found = resolveMedia(ref, opt.assets);
    const url = found?.url || null;
    const idea = !url && has(ref) ? String(ref) : '';
    const cls = ['kn-media', o.cls, url ? '' : 'is-empty', found?.video ? 'is-video' : '', o.contain || slide.fit === 'contain' ? 'is-contain' : ''].filter(Boolean).join(' ');
    const inner = found?.video
      ? `<video src="${esc(url)}#t=0.1" muted loop playsinline preload="metadata"${isTruthy(slide.controls) ? ' controls' : ''} aria-label="${esc(o.alt || 'Video')}"></video>`
      : url
        ? `<img src="${esc(url)}" alt="${esc(o.alt || '')}" draggable="false">`
        : `<div class="kn-ph"><span class="kn-ph-label" data-ui>${icon('image')}<span>${esc(idea ? `${L('ph.imageIdea')}: ${idea}` : L('ph.image'))}</span></span></div>`;
    return `<div class="${cls}" data-img="${path}"${attrs(o)}>${inner}</div>`;
  };
  const heading = (o = {}) => {
    const at = o.at ?? 0;
    const level = o.level || 2;
    const tag = level === 1 ? 'h1' : 'h2';
    const titleCls = o.titleCls || (level === 1 ? 'kn-hero-title' : 'kn-title');
    const title = t('span', '', 'title', o.title ?? slide.title, { at, d: 90, ph: L('ph.title') });
    const sub = t('span', 'kn-muted', 'subtitle', slide.subtitle, { at, d: 190, ph: L('ph.subtitle') });
    const eyebrow = t('p', 'kn-eyebrow', 'eyebrow', o.eyebrow ?? slide.eyebrow, { at, ph: L('ph.eyebrow') });
    const lead = o.lead === false ? '' : t('p', 'kn-lead', 'lead', slide.lead, { at, d: o.leadDelay || 300, ph: L('ph.lead'), multi: true });
    return `<header class="kn-heading" data-el="heading">${eyebrow}${title || sub ? `<${tag} class="${titleCls}">${title}${sub}</${tag}>` : ''}${lead}</header>`;
  };
  return { edit, static: Boolean(opt.static), seq, attrs, t, media, heading, has, slide, assets: opt.assets, geo: key => parseGeo(slide.geo).get(key) || null };
}

function itemBuild(r, i, base = 200, stagger = 120) {
  return r.step ? { at: i, d: 80 } : { at: 0, d: base + i * stagger };
}

/* Visuals shared by several layouts ----------------------------------------------------------- */
function orbitSvg(n, seq, withSpokes = true) {
  const c = 390;
  const R = 300;
  const angle = i => ((i * 360) / n - 90) * (Math.PI / 180);
  const spokes = withSpokes
    ? Array.from({ length: n }, (_, i) => `<line class="kn-orbit-spoke" x1="${c}" y1="${c}" x2="${(c + Math.cos(angle(i)) * (R - 50)).toFixed(1)}" y2="${(c + Math.sin(angle(i)) * (R - 50)).toFixed(1)}" style="--i:${i}"/>`).join('')
    : '';
  const grad = `kn-og-${seq}`;
  return `<svg viewBox="0 0 780 780" aria-hidden="true"><defs><radialGradient id="${grad}"><stop offset="0%" style="stop-color:rgba(var(--kn-accent-rgb),0.55)"/><stop offset="100%" style="stop-color:rgba(var(--kn-accent-rgb),0)"/></radialGradient></defs>
<circle class="kn-orbit-halo" cx="${c}" cy="${c}" r="170" fill="url(#${grad})"/><circle class="kn-orbit-ring" cx="${c}" cy="${c}" r="${R}" pathLength="1"/><circle class="kn-orbit-ring is-outer" cx="${c}" cy="${c}" r="${R + 46}"/>${spokes}
<g class="kn-orbit-spin"><circle class="kn-orbit-glow" cx="${c}" cy="${c - R}" r="22"/><circle class="kn-orbit-particle" cx="${c}" cy="${c - R}" r="9"/></g></svg>`;
}

function orbitVisual(s, r, o = {}) {
  const items = (s.items || []).slice(0, 8);
  const n = Math.max(items.length, 1);
  const angle = i => ((i * 360) / n - 90) * (Math.PI / 180);
  const nodes = items
    .map((item, i) => {
      const x = (390 + Math.cos(angle(i)) * 300).toFixed(1);
      const y = (390 + Math.sin(angle(i)) * 300).toFixed(1);
      return `<div class="kn-orbit-node" data-item="items.${i}" style="left:${x}px;top:${y}px;--i:${i}"><span class="kn-node">${iconAt(item.icon, `items.${i}.icon`, 'dot')}</span>${r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}</div>`;
    })
    .join('');
  return `<div class="kn-orbit" style="--n:${n}"${r.attrs({ at: o.at ?? 0, fx: 'none' })} data-list="items">${orbitSvg(n, r.seq)}<div class="kn-orbit-core">${iconAt(s.coreicon, 'coreicon', 'hub')}${r.t('b', '', 'core', s.core, { ph: L('ph.core') })}</div>${nodes}</div>`;
}

function ringsVisual(r, o = {}) {
  return `<div class="kn-rings"${r.attrs({ at: o.at ?? 0, d: o.d ?? 300, fx: 'fade' })} aria-hidden="true"><i style="--r:0"></i><i style="--r:60"></i><i style="--r:130"></i><i style="--r:200"></i><b></b><span class="kn-rings-orbit"><em></em></span></div>`;
}

function chipsRow(s, r, o = {}) {
  const chips = s.chips || [];
  if (!chips.length && !r.edit) return '';
  const items = chips.map((chip, i) => `<span class="kn-chip" data-item="chips.${i}">${r.t('span', '', `chips.${i}`, chip, { ph: L('ph.item') })}</span>`).join('');
  return `<div class="kn-chips"${r.attrs({ at: o.at ?? 0, d: o.d ?? 460 })} data-list="chips">${items}</div>`;
}

const TONES = ['green', 'amber', 'red', 'muted', 'solid'];
const toneClass = tone => (TONES.includes(String(tone || '').toLowerCase()) ? ` is-${String(tone).toLowerCase()}` : '');

/* Layouts ------------------------------------------------------------------------------------- */
defineLayout('title', {
  render(s, r) {
    const visual = s.visual ? normKey(s.visual) : s.image ? 'image' : (s.items || []).length ? 'orbit' : 'rings';
    let art = '';
    if (visual === 'image') art = r.media('image', s.image, { cls: 'is-framed', at: 0, d: 250, fx: 'zoom' });
    else if (visual === 'orbit') art = orbitVisual(s, r);
    else if (visual === 'rings') art = ringsVisual(r);
    const cta = s.cta ? `<div class="L-title-cta" data-el="cta"${r.attrs({ at: 0, d: 600 })}><span class="kn-cta" data-next>${r.t('span', '', 'cta', s.cta)}${icon('arrow')}</span></div>` : '';
    return `<div class="L-title is-${visual}"><div class="L-title-text">${r.heading({ level: 1, leadDelay: 320 })}${chipsRow(s, r)}${cta}</div>${visual !== 'none' ? `<div class="L-title-visual" data-el="visual">${art}</div>` : ''}</div>`;
  },
  sample: () => ({ eyebrow: 'Anlass · Datum', title: 'Der Titel der Präsentation.', subtitle: 'Und was sie besonders macht.', lead: 'Ein Satz, der neugierig macht.', chips: ['Punkt eins', 'Punkt zwei', 'Punkt drei'] }),
});

defineLayout('chapter', {
  render(s, r, ctx) {
    const num = s.number || pad(ctx.chapterNo || 1);
    // data-variant (0–3, by chapter number) lets a brand package vary chapter art, e.g. one motif per chapter.
    return `<div class="L-chapter" data-variant="${((Number(ctx.chapterNo) || 1) - 1) % 4}"><div class="L-chapter-num" data-el="number"${r.attrs({ at: 0, d: 120, fx: 'fade' })} aria-hidden="true">${esc(num)}</div><div class="L-chapter-line" data-el="line"${r.attrs({ at: 0, d: 200, fx: 'grow' })}></div><div class="L-chapter-text">${r.heading({ titleCls: 'kn-title kn-xl', eyebrow: s.eyebrow || `${L('chapter')} ${num}` })}</div></div>`;
  },
  sample: () => ({ title: 'Neues Kapitel.', lead: 'Worum es in diesem Teil geht.' }),
});

defineLayout('statement', {
  mode: 'step',
  render(s, r) {
    const path = s.text !== undefined || s.title === undefined ? 'text' : 'title';
    const accentAt = r.step ? 1 : 0;
    const iconTile = s.icon ? `<span class="kn-icon-tile is-lg L-statement-icon"${r.attrs({ at: 0, fx: 'pop' })}>${iconAt(s.icon, 'icon')}</span>` : '';
    return `<div class="L-statement"><div class="kn-glow L-statement-glow" data-el="glow"${r.attrs({ at: 0, d: 200, fx: 'fade' })}></div>${iconTile}${r.t('p', 'kn-eyebrow', 'eyebrow', s.eyebrow, { at: 0, ph: L('ph.eyebrow') })}<blockquote class="kn-statement">${r.t('span', '', path, s[path], { at: 0, d: 80, ph: L('ph.title'), multi: true })}${r.t('span', 'kn-accent', 'accent', s.accent, { at: accentAt, d: r.step ? 0 : 500, ph: L('ph.subtitle') })}</blockquote>${r.t('p', 'L-statement-source', 'source', s.source, { at: accentAt, d: 300, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ text: 'Eine Aussage, die hängen bleibt.', accent: 'Und die Pointe auf den nächsten Klick.' }),
});

defineLayout('bullets', {
  mode: 'step',
  render(s, r) {
    const items = s.items || [];
    const list = `<ol class="kn-list" data-list="items">${items
      .map((item, i) => {
        const num = item.icon ? iconAt(item.icon, `items.${i}.icon`) : pad(i + 1);
        return `<li data-item="items.${i}"${r.attrs(itemBuild(r, i, 260, 110))}><span class="kn-list-num">${num}</span><div>${r.t('strong', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></li>`;
      })
      .join('')}</ol>`;
    const focus = r.step && !r.static && items.length > 1 ? ' is-focus' : '';
    if (s.image) {
      return `<div class="L-bullets has-image${focus}"><div class="L-bullets-main">${r.heading()}${list}</div><div class="L-bullets-figure">${r.media('image', s.image, { cls: 'is-framed', at: 0, d: 250, fx: 'right' })}</div></div>`;
    }
    return `<div class="L-bullets${focus}"><div class="L-bullets-head">${r.heading()}</div>${list}</div>`;
  },
  sample: () => ({ eyebrow: 'Kontext', title: 'Drei Dinge, die zählen.', items: [{ title: 'Erster Punkt', text: 'Ein Satz dazu.' }, { title: 'Zweiter Punkt', text: 'Ein Satz dazu.' }, { title: 'Dritter Punkt', text: 'Ein Satz dazu.' }] }),
});

defineLayout('cards', {
  render(s, r) {
    const items = (s.items || []).slice(0, 8);
    const n = items.length;
    const cols = Number(s.columns) || (n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : 4);
    const highlight = Number(s.highlight) - 1;
    const cards = items
      .map((item, i) => {
        const accent = i === highlight || String(item.tone).toLowerCase() === 'accent' ? ' is-accent' : '';
        const tile = item.icon ? `<span class="kn-icon-tile">${iconAt(item.icon, `items.${i}.icon`)}</span>` : '';
        const tag = item.tag || r.edit ? `<div class="kn-card-foot">${r.t('span', `kn-badge${toneClass(item.tone)}`, `items.${i}.tag`, item.tag, { ph: L('ph.tag') })}</div>` : '';
        return `<article class="kn-card${accent}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 260, 120))}><span class="kn-card-num">${pad(i + 1)}</span>${tile}${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}${tag}</article>`;
      })
      .join('');
    return `<div class="L-cards${n > 4 ? ' is-dense' : ''}">${r.heading()}<div class="kn-cards" style="--cols:${cols}" data-list="items">${cards}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Überblick', title: 'Drei Bausteine.', subtitle: 'Ein Ziel.', items: [{ icon: 'layers', title: 'Baustein eins', text: 'Was er leistet.' }, { icon: 'shield', title: 'Baustein zwei', text: 'Was er leistet.' }, { icon: 'insights', title: 'Baustein drei', text: 'Was er leistet.' }] }),
});

defineLayout('process', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 6);
    const n = Math.max(items.length, 1);
    const loop = isTruthy(s.loop);
    const record = s.record;
    const finale = r.step ? n : 0;
    const width = 1630;
    const gap = 26;
    const w = (width - gap * (n - 1)) / n;
    const cx = i => i * (w + gap) + w / 2;
    let loopSvg = '';
    if (loop && n > 1) {
      const g = connPoints(r.geo('loop') || `${f1(cx(n - 1))} 132 ${f1(cx(0))} 132 ${f1(width / 2)} -104`);
      loopSvg = `<svg class="L-process-loop" data-el="loop" data-geo="loop" data-pts="${connText(g)}" data-head="end" viewBox="0 0 ${width} 140" preserveAspectRatio="none"${r.attrs({ at: finale, d: 200, fx: 'draw' })} aria-hidden="true">${connectorSvg(g, 'end', 4)}</svg>`;
    }
    const steps = items
      .map((item, i) => {
        const b = itemBuild(r, i, 200, 140);
        return `<li data-item="items.${i}"${r.attrs({ ...b, style: `--i:${i}` })}><span class="kn-flow-num">${pad(i + 1)}</span>${item.icon ? `<span class="kn-icon-tile">${iconAt(item.icon, `items.${i}.icon`)}</span>` : ''}${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}${record ? '<i class="kn-flow-drop"></i>' : ''}</li>`;
      })
      .join('');
    const thread = record ? `<div class="kn-thread" data-el="record"${r.attrs({ at: finale, d: 500 })}><i></i><span>${icon(s.icon || 'doc')}${r.t('b', '', 'record', record)}</span></div>` : '';
    return `<div class="L-process n-${n}${loop ? ' has-loop' : ''}">${r.heading()}<div class="L-process-scene">${loopSvg}<ol class="kn-flow" style="--n:${n}"${r.attrs({ at: finale, fx: 'none' })} data-list="items">${steps}</ol>${thread}</div></div>`;
  },
  sample: () => ({ eyebrow: 'So arbeiten wir', title: 'Ein Ablauf.', subtitle: 'Vier klare Schritte.', loop: 'yes', items: [{ icon: 'search', title: 'Verstehen', text: 'Was ist das Problem?' }, { icon: 'idea', title: 'Gestalten', text: 'Wie lösen wir es?' }, { icon: 'build', title: 'Bauen', text: 'Klein und prüfbar.' }, { icon: 'verified', title: 'Prüfen', text: 'Mit echten Nutzern.' }] }),
});

defineLayout('timeline', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 7);
    const n = Math.max(items.length, 1);
    const current = Number(s.current) - 1;
    const rows = items
      .map((item, i) => {
        const state = i === current ? ' is-current' : current >= 0 && i > current ? ' is-future' : '';
        return `<div class="kn-tl-item${state}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 220, 160))}>${r.t('span', 'kn-tl-date', `items.${i}.date`, item.date, { ph: L('ph.date') })}<i class="kn-tl-dot"></i><i class="kn-tl-seg"></i>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>`;
      })
      .join('');
    return `<div class="L-timeline">${r.heading()}<div class="kn-timeline" style="--n:${n}" data-list="items">${rows}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Roadmap', title: 'Der Weg bis hierher.', subtitle: 'Und was als Nächstes kommt.', current: 3, items: [{ date: 'Q1', title: 'Start', text: 'Die erste Idee.' }, { date: 'Q2', title: 'Pilot', text: 'Erste Kunden.' }, { date: 'Q3', title: 'Heute', text: 'Wo wir stehen.' }, { date: 'Q4', title: 'Skalieren', text: 'Was wir planen.' }] }),
});

defineLayout('stats', {
  render(s, r) {
    const items = (s.items || []).slice(0, 4);
    const n = Math.max(items.length, 1);
    const stats = items
      .map((item, i) => {
        const [labelKey, label] = fieldOf(item, ['label', 'title']);
        return `<div class="kn-stat" data-item="items.${i}"${r.attrs(itemBuild(r, i, 260, 150))}>${r.t('b', 'kn-stat-value kn-count', `items.${i}.value`, item.value, { ph: L('ph.value') })}${r.t('span', 'kn-stat-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>`;
      })
      .join('');
    return `<div class="L-stats n-${n}">${r.heading()}<div class="kn-stats" style="--n:${n}" data-list="items">${stats}</div>${r.t('p', 'kn-footnote', 'source', s.source, { at: 0, d: 700, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ eyebrow: 'In Zahlen', title: 'Was sich verändert hat.', items: [{ value: '42 %', label: 'schneller', text: 'Durchlaufzeit pro Auftrag.' }, { value: '1.200', label: 'Anfragen', text: 'pro Jahr automatisiert.' }, { value: '3x', label: 'mehr Kunden', text: 'im Pilotmarkt.' }], source: 'Quelle: interne Auswertung 2026' }),
});

defineLayout('compare', {
  mode: 'step',
  render(s, r) {
    const side = (key, label, list, at, mark, cls) => {
      const rows = (list || [])
        .map((item, i) => `<li data-item="${key}items.${i}">${iconAt(item.icon, `${key}items.${i}.icon`, mark)}<div>${r.t(item.text ? 'strong' : 'span', '', `${key}items.${i}.title`, item.title, { ph: L('ph.item') })}${item.text ? `<span>${fmt(item.text)}</span>` : ''}</div></li>`)
        .join('');
      return `<section class="kn-panel ${cls}"${r.attrs({ at, d: 150 })}>${r.t('h3', 'L-compare-label', key, label, { ph: key === 'left' ? L('before') : L('after') })}<ul class="kn-checklist" data-list="${key}items">${rows}</ul></section>`;
    };
    const second = r.step ? 1 : 0;
    return `<div class="L-compare">${r.heading()}<div class="L-compare-grid">${side('left', s.left, s.leftitems, 0, 'close', 'is-before')}<div class="L-compare-arrow" data-el="arrow"${r.attrs({ at: second, d: r.step ? 0 : 450, fx: 'pop' })}>${icon('arrow')}</div>${side('right', s.right, s.rightitems, second, 'check', 'is-after')}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Der Unterschied', title: 'Von hier nach dort.', left: 'Heute', leftitems: [{ title: 'Manuell und langsam' }, { title: 'Wissen in Köpfen' }], right: 'Morgen', rightitems: [{ title: 'Automatisiert und prüfbar' }, { title: 'Wissen im System' }] }),
});

defineLayout('media', {
  render(s, r) {
    const side = String(s.side).toLowerCase() === 'left' ? 'left' : 'right';
    const frame = ['browser', 'phone'].includes(String(s.frame).toLowerCase()) ? String(s.frame).toLowerCase() : 'plain';
    let figure = r.media('image', s.image, { cls: frame === 'plain' ? 'is-framed' : '' });
    if (frame === 'browser') figure = `<div class="kn-browser"><div class="kn-browser-bar"><i></i><i></i><i></i><span>${icon('lock')}${r.t('span', '', 'url', s.url, { ph: `app.${BRAND_DOMAIN}` })}</span></div>${figure}</div>`;
    if (frame === 'phone') figure = `<div class="kn-phone">${figure}</div>`;
    const items = s.items || [];
    const list = items.length || r.edit
      ? `<ul class="kn-checklist" data-list="items">${items.map((item, i) => `<li data-item="items.${i}"${r.attrs(itemBuild(r, i, 420, 110))}>${iconAt(item.icon, `items.${i}.icon`, 'check')}<div>${r.t(item.text ? 'strong' : 'span', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${item.text ? `<span>${fmt(item.text)}</span>` : ''}</div></li>`).join('')}</ul>`
      : '';
    return `<div class="L-media side-${side} frame-${frame}"><div class="L-media-text">${r.heading()}${list}</div><figure class="L-media-figure" data-el="figure"${r.attrs({ at: 0, d: 200, fx: side === 'left' ? 'left' : 'right' })}>${figure}${r.t('figcaption', '', 'caption', s.caption, { ph: L('ph.caption') })}</figure></div>`;
  },
  sample: () => ({ eyebrow: 'Einblick', title: 'Ein Bild sagt mehr.', lead: 'Kurz einordnen, was man sieht.', image: 'Foto passend zum Thema', items: [{ title: 'Was auffällt' }, { title: 'Warum es wichtig ist' }] }),
});

defineLayout('fullbleed', {
  render(s, r) {
    return `<div class="L-fullbleed"><div class="L-fullbleed-bg">${r.media('image', s.image)}</div><div class="L-fullbleed-scrim"></div><div class="L-fullbleed-text">${r.heading({ level: 1 })}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Moment', title: 'Ein starkes Bild.', subtitle: 'Wenige Worte.', image: 'Stimmungsvolles Foto, kühles Blau' }),
});

defineLayout('quote', {
  render(s, r) {
    const path = s.quote !== undefined || s.text === undefined ? 'quote' : 'text';
    const url = resolveImage(s.image, r.assets);
    const avatar = `<div class="kn-avatar" data-img="image">${url ? `<img src="${esc(url)}" alt="">` : esc(initials(s.name))}</div>`;
    return `<div class="L-quote"><div class="L-quote-mark" data-el="mark"${r.attrs({ at: 0, fx: 'pop' })} aria-hidden="true">“</div>${r.t('blockquote', 'kn-quote', path, s[path], { at: 0, d: 120, ph: L('ph.title'), multi: true })}<div class="L-quote-who" data-el="person"${r.attrs({ at: 0, d: 420 })}>${avatar}<div>${r.t('b', '', 'name', s.name, { ph: L('ph.name') })}${r.t('span', '', 'role', s.role, { ph: L('ph.role') })}</div></div></div>`;
  },
  sample: () => ({ quote: 'Ein Satz von jemandem, dem das Publikum glaubt.', name: 'Vorname Nachname', role: 'Rolle, Organisation' }),
});

defineLayout('chart', {
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 8);
    const values = items.map(item => parseNum(item.value, ctx.lang)?.value ?? 0);
    const max = Number(s.max) || Math.max(...values, 1);
    const highlight = Number(s.highlight) - 1;
    const bars = items
      .map((item, i) => {
        const [labelKey, label] = fieldOf(item, ['label', 'title']);
        const v = clamp(values[i] / max, 0, 1).toFixed(3);
        return `<li class="${i === highlight ? 'is-hi' : ''}" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 250, 120), style: `--v:${v}` })}>${r.t('span', 'kn-bars-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}${r.t('b', 'kn-bars-value kn-count', `items.${i}.value`, item.value, { ph: '42' })}<div class="kn-bar"><i></i></div></li>`;
      })
      .join('');
    return `<div class="L-chart"><div class="L-chart-text">${r.heading()}${r.t('p', 'L-chart-source', 'source', s.source, { at: 0, d: 500, ph: L('ph.source') })}</div><ul class="kn-bars" data-list="items">${bars}</ul></div>`;
  },
  sample: () => ({ eyebrow: 'Vergleich', title: 'Wo wir stehen.', items: [{ label: 'Bereich A', value: '82 %' }, { label: 'Bereich B', value: '64 %' }, { label: 'Bereich C', value: '41 %' }], highlight: 1 }),
});

defineLayout('orbit', {
  render(s, r) {
    return `<div class="L-orbit"><div class="L-orbit-text">${r.heading()}${(s.chips || []).length ? `<div style="margin-top:40px">${chipsRow(s, r)}</div>` : ''}</div><div class="L-orbit-visual">${orbitVisual(s, r)}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Das System', title: 'Alles hängt zusammen.', lead: 'Ein Kern, sechs Stationen.', core: 'Kern', coreicon: 'hub', items: [{ icon: 'layers', title: 'Station 1' }, { icon: 'doc', title: 'Station 2' }, { icon: 'code', title: 'Station 3' }, { icon: 'shield', title: 'Station 4' }, { icon: 'feedback', title: 'Station 5' }, { icon: 'insights', title: 'Station 6' }] }),
});

const CODE_TONES = { '++': 'is-add', '--': 'is-del', '!!': 'is-mark', '>>': 'is-key', '~~': 'is-muted' };
defineLayout('code', {
  render(s, r) {
    const lines = String(s.code || (r.edit ? '# prompt.md\n++ Neue Zeile' : '')).split('\n');
    const pre = lines
      .map((line, i) => {
        const marker = line.slice(0, 2);
        let cls = CODE_TONES[marker] && line[2] === ' ' ? CODE_TONES[marker] : '';
        const text = cls ? line.slice(3) : line;
        if (!cls && /^#/.test(line)) cls = 'is-head';
        return `<span class="${cls}"${r.attrs({ at: 0, d: 320 + Math.min(i, 16) * 45, fx: 'fade' })}>${esc(text) || ' '}</span>`;
      })
      .join('');
    return `<div class="L-code"><div class="L-code-text">${r.heading()}</div><figure class="kn-code"${r.attrs({ at: 0, d: 150, fx: 'right' })}><figcaption><i></i><i></i><i></i><span>${icon('doc')}${r.t('span', '', 'file', s.file, { ph: 'prompt.md' })}</span></figcaption><pre data-f="code" data-raw data-multi>${pre}</pre></figure></div>`;
  },
  sample: () => ({ eyebrow: 'Beispiel', title: 'So sieht es aus.', file: 'prompt.md', code: '# Ziel\nWas soll entstehen?\n\n# Kontext\n>> Für wen, mit welchen Regeln?\n++ Neu: klare Abnahmekriterien' }),
});

defineLayout('people', {
  render(s, r) {
    const items = (s.items || []).slice(0, 8);
    const n = items.length;
    const cols = Number(s.columns) || (n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : 4);
    const cards = items
      .map((item, i) => {
        const [nameKey, name] = fieldOf(item, ['name', 'title']);
        const url = resolveImage(item.image, r.assets);
        return `<article class="kn-card" data-item="items.${i}"${r.attrs(itemBuild(r, i, 240, 120))}><div class="kn-avatar" data-img="items.${i}.image">${url ? `<img src="${esc(url)}" alt="">` : esc(initials(name))}</div>${r.t('h3', '', `items.${i}.${nameKey}`, name, { ph: L('ph.name') })}${r.t('span', 'L-people-role', `items.${i}.role`, item.role, { ph: L('ph.role') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</article>`;
      })
      .join('');
    return `<div class="L-people">${r.heading()}<div class="kn-people" style="--cols:${cols}" data-list="items">${cards}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Das Team', title: 'Wer dahinter steht.', items: [{ name: 'Vorname Nachname', role: 'Rolle', text: 'Wofür sie steht.' }, { name: 'Vorname Nachname', role: 'Rolle', text: 'Wofür er steht.' }, { name: 'Vorname Nachname', role: 'Rolle', text: 'Wofür sie steht.' }] }),
});

defineLayout('agenda', {
  render(s, r, ctx) {
    const auto = !(s.items || []).length;
    const items = auto ? ctx.chapters.filter(chapter => chapter.index > ctx.index).map(chapter => ({ title: chapter.label })) : s.items;
    const current = Number(s.current) - 1;
    const rows = items
      .map((item, i) => {
        const title = auto ? `<b>${esc(item.title)}</b>` : r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') });
        const text = auto ? '' : r.t('p', '', `items.${i}.text`, item.text);
        const tag = auto ? '' : r.t('span', 'kn-agenda-tag', `items.${i}.tag`, item.tag);
        return `<li class="${i === current ? 'is-current' : ''}"${auto ? '' : ` data-item="items.${i}"`}${r.attrs(itemBuild(r, i, 220, 90))}><span class="kn-agenda-num">${pad(i + 1)}</span><div>${title}${text}</div>${tag}</li>`;
      })
      .join('');
    return `<div class="L-agenda"><div>${r.heading({ title: s.title ?? L('agenda') })}</div><ol class="kn-agenda${items.length > 5 ? ' is-dense' : ''}"${auto ? '' : ' data-list="items"'}>${rows}</ol></div>`;
  },
  sample: () => ({ eyebrow: 'Heute', title: 'Agenda', items: [{ title: 'Warum wir hier sind', tag: '5 min' }, { title: 'Was wir gelernt haben', tag: '15 min' }, { title: 'Wie es weitergeht', tag: '10 min' }] }),
});

function contactIcon(text) {
  const value = String(text || '');
  if (value.includes('@')) return 'mail';
  if (/^\+?[\d\s()/-]{6,}$/.test(value)) return 'call';
  if (/^(https?:|www\.)|\.\w{2,}\//.test(value)) return 'link';
  return 'person';
}

defineLayout('closing', {
  render(s, r) {
    const contacts = s.contacts || [];
    const list = contacts.length || r.edit
      ? `<ul class="L-closing-contacts" data-list="contacts">${contacts.map((item, i) => `<li data-item="contacts.${i}"${r.attrs({ at: 0, d: 420 + i * 90 })}>${iconAt(item.icon, `contacts.${i}.icon`, contactIcon(item.title))}${r.t('span', '', `contacts.${i}.title`, item.title, { ph: `name@${BRAND_DOMAIN}` })}</li>`).join('')}</ul>`
      : '';
    const visual = s.image
      ? `<div class="L-closing-card" data-el="card"${r.attrs({ at: 0, d: 300, fx: 'pop' })}>${r.media('image', s.image, { contain: true })}${r.t('span', '', 'caption', s.caption, { ph: L('ph.caption') })}</div>`
      : ringsVisual(r);
    return `<div class="L-closing"><div class="L-closing-text">${r.heading({ level: 1, title: s.title ?? L('thanks') })}${list}${chipsRow(s, r, { d: 600 })}</div><div class="L-closing-visual">${visual}</div></div>`;
  },
  sample: () => ({ title: 'Danke.', subtitle: 'Fragen? Gerne jetzt.', contacts: [{ title: `vorname.nachname@${BRAND_DOMAIN}` }] }),
});

defineLayout('custom', {
  render(s, r) {
    const head = s.title || s.eyebrow || s.subtitle ? r.heading() : '';
    const bleed = isTruthy(s.bleed);
    return `<div class="L-custom${head ? ' has-head' : ''}${bleed ? ' is-bleed' : ''}">${head}<div class="L-custom-stage">${customHTML(s, r)}</div></div>`;
  },
  sample: () => ({
    eyebrow: 'Freie Folie',
    title: 'Alles ist möglich.',
    subtitle: 'Mit denselben Bausteinen.',
    html: '<div style="display:flex;gap:26px;height:100%;align-items:center">\n  <div class="kn-card is-accent" data-at="0" data-fx="pop" style="flex:1">\n    <span class="kn-icon-tile"><i data-icon="sparkle"></i></span>\n    <h3>Eigene Anordnung</h3>\n    <p>HTML mit den Kit-Komponenten.</p>\n  </div>\n  <div class="kn-card" data-at="1" style="flex:1">\n    <h3>Eigene Animation</h3>\n    <p>data-at steuert die Klicks.</p>\n  </div>\n</div>',
  }),
});

