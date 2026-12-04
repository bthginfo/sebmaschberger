/* More layouts: rings, progress, cycle, venn, tree, icon grid, waterfall, versus, stairs, checklist. */
const firstOf = (item, keys) => fieldOf(item || {}, keys);

/* rings -------------------------------------------------------------------------------------- */
defineLayout('rings', {
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 4);
    const n = Math.max(items.length, 1);
    const max = numOf(s.max, ctx.lang) || 100;
    const cards = items
      .map((item, i) => {
        const [labelKey, label] = firstOf(item, ['label', 'title']);
        const f = clamp(numOf(item.value, ctx.lang) / max, 0, 1).toFixed(3);
        return `<div class="kn-ringcard" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 260, 150), fx: 'fade', style: `--f:${f}` })}><div class="kn-ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="kn-ring-track" cx="100" cy="100" r="84"/><circle class="kn-ring-arc" cx="100" cy="100" r="84" pathLength="1"/></svg>${r.t('b', 'kn-ring-value kn-count', `items.${i}.value`, item.value, { ph: L('ph.value') })}</div>${r.t('h3', '', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>`;
      })
      .join('');
    return `<div class="L-rings">${r.heading()}<div class="kn-ringcards" style="--n:${n}" data-list="items">${cards}</div>${r.t('p', 'kn-footnote', 'source', s.source, { at: 0, d: 800, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Zielerreichung', title: 'Drei von vier Zielen erreicht.', items: [{ value: '92 %', label: 'Termintreue', text: 'Ziel: 90 %' }, { value: '78 %', label: 'Digitale Berichte', text: 'Ziel: 75 %' }, { value: '64 %', label: 'Erstlösungsquote', text: 'Ziel: 70 %' }], source: 'Beispieldaten' }),
});

/* progress ----------------------------------------------------------------------------------- */
defineLayout('progress', {
  mode: 'step',
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 7);
    const rows = items
      .map((item, i) => {
        const mark = cellMark(item.state);
        const v = clamp(numOf(item.value, ctx.lang) / 100, 0, 1).toFixed(3);
        const state = r.has(item.state) || r.edit ? `<span class="kn-prow-state">${mark ? mark.html : ''}${r.t('span', '', `items.${i}.state`, item.state, { ph: L('ph.state') })}</span>` : '<span></span>';
        return `<div class="kn-prow${mark ? ` ${mark.cls}` : ''}" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 220, 110), style: `--v:${v}` })}><div class="kn-prow-text">${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div><div class="kn-prow-bar"><i></i></div>${r.t('b', 'kn-prow-value kn-count', `items.${i}.value`, item.value, { ph: '50 %' })}${state}</div>`;
      })
      .join('');
    return `<div class="L-progress">${r.heading()}<div class="kn-prows" data-list="items">${rows}</div>${r.t('p', 'kn-footnote', 'source', s.source, { at: 0, d: 600, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Projektstatus', title: 'Vier Arbeitspakete, ein Engpass.', items: [{ title: 'Plattform', text: 'Release 2 live', value: '85 %', state: 'grün' }, { title: 'Datenmigration', text: '3 von 5 Systemen', value: '60 %', state: 'gelb' }, { title: 'Schulungen', text: 'Termine geplant', value: '40 %', state: 'grün' }, { title: 'Schnittstellen', text: 'Partner liefert spät', value: '25 %', state: 'rot' }] }),
});

/* cycle -------------------------------------------------------------------------------------- */
defineLayout('cycle', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 6);
    const n = Math.max(items.length, 2);
    const C = 410;
    const R = 280;
    const rad = deg => (deg * Math.PI) / 180;
    const at = i => -90 + (i * 360) / n;
    const point = deg => [C + Math.cos(rad(deg)) * R, C + Math.sin(rad(deg)) * R];
    const gap = n <= 3 ? 30 : n === 4 ? 24 : 20;
    const arcs = items
      .map((_, i) => {
        const a0 = at(i) + gap;
        const a1 = at(i + 1) - gap;
        const [x0, y0] = point(a0);
        const [x1, y1] = point(a1);
        const tip = rad(a1);
        const tx = -Math.sin(tip);
        const ty = Math.cos(tip);
        const head = [
          [x1 + tx * 18, y1 + ty * 18],
          [x1 - tx * 4 + Math.cos(tip) * 12, y1 - ty * 4 + Math.sin(tip) * 12],
          [x1 - tx * 4 - Math.cos(tip) * 12, y1 - ty * 4 - Math.sin(tip) * 12],
        ];
        const b = r.step ? { at: i, d: 260 } : { at: 0, d: 420 + i * 160 };
        return `<g class="kn-cyc-arc"${r.attrs({ ...b, fx: 'draw' })}><path d="M${f1(x0)},${f1(y0)} A${R},${R} 0 0 1 ${f1(x1)},${f1(y1)}" pathLength="1"/></g><polygon class="kn-cyc-head" points="${head.map(p => p.map(f1).join(',')).join(' ')}"${r.attrs({ ...b, d: b.d + 500, fx: 'fade' })}/>`;
      })
      .join('');
    const nodes = items
      .map((item, i) => {
        const [x, y] = point(at(i));
        return `<div class="kn-cyc-node" data-item="items.${i}" style="left:${f1(x)}px;top:${f1(y)}px"${r.attrs({ ...itemBuild(r, i, 220, 160), fx: 'pop' })}><span class="kn-node is-on">${iconAt(item.icon, `items.${i}.icon`, 'dot')}</span>${r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('span', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>`;
      })
      .join('');
    const core = r.has(s.core) || r.edit ? `<div class="kn-cyc-core"${r.attrs({ at: 0, d: 150, fx: 'fade' })}>${iconAt(s.coreicon, 'coreicon', 'loop')}${r.t('b', '', 'core', s.core, { ph: L('ph.core') })}</div>` : '';
    return `<div class="L-cycle"><div class="L-cycle-text">${r.heading()}</div><div class="kn-cycle" data-list="items"><svg viewBox="0 0 ${C * 2} ${C * 2}" aria-hidden="true"><circle class="kn-cyc-ring" cx="${C}" cy="${C}" r="${R}"/>${arcs}</svg>${core}${nodes}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Verbesserung', title: 'Ein Kreislauf, der nie aufhört.', core: 'PDCA', coreicon: 'loop', items: [{ icon: 'target', title: 'Planen', text: 'Ziel und Maßnahme festlegen' }, { icon: 'build', title: 'Umsetzen', text: 'Im Kleinen ausprobieren' }, { icon: 'search', title: 'Prüfen', text: 'Wirkung messen' }, { icon: 'verified', title: 'Handeln', text: 'Standard setzen' }] }),
});

/* venn --------------------------------------------------------------------------------------- */
defineLayout('venn', {
  render(s, r) {
    const items = (s.items || []).slice(0, 3);
    const three = items.length >= 3;
    const circles = three
      ? [{ x: 450, y: 245, tx: 450, ty: 130 }, { x: 325, y: 455, tx: 225, ty: 520 }, { x: 575, y: 455, tx: 675, ty: 520 }]
      : [{ x: 305, y: 330, tx: 185, ty: 330 }, { x: 595, y: 330, tx: 715, ty: 330 }];
    const size = three ? 420 : 520;
    const shapes = items
      .map((item, i) => {
        const c = circles[i] || circles[0];
        return `<div class="kn-venn-c is-${i + 1}" style="left:${c.x}px;top:${c.y}px;--s:${size}px"${r.attrs({ at: r.step ? i : 0, d: r.step ? 0 : 200 + i * 180, fx: 'pop' })}></div><div class="kn-venn-label" data-item="items.${i}" style="left:${c.tx}px;top:${c.ty}px"${r.attrs({ at: r.step ? i : 0, d: r.step ? 150 : 500 + i * 180 })}>${r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('span', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>`;
      })
      .join('');
    const coreAt = r.step ? Math.max(items.length, 1) : 0;
    const core = `<div class="kn-venn-core" style="top:${three ? 382 : 330}px"${r.attrs({ at: coreAt, d: r.step ? 0 : 1100, fx: 'pop' })}>${iconAt(s.coreicon, 'coreicon', 'sparkle')}${r.t('b', '', 'core', s.core, { ph: L('ph.core') })}</div>`;
    return `<div class="L-venn"><div class="L-venn-text">${r.heading()}</div><div class="kn-venn${three ? ' is-three' : ''}" data-list="items" data-overlap>${shapes}${core}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Unser Platz', title: 'Wo drei Stärken sich treffen.', core: 'Unser Angebot', coreicon: 'sparkle', items: [{ title: 'Fachwissen', text: 'Jahrzehnte Erfahrung' }, { title: 'Digitalisierung', text: 'Daten und Software' }, { title: 'Kundennähe', text: 'Vor Ort in der Region' }] }),
});

/* tree --------------------------------------------------------------------------------------- */
defineLayout('tree', {
  render(s, r) {
    const items = (s.items || []).slice(0, 5);
    const n = Math.max(items.length, 1);
    const half = (100 / n / 2).toFixed(2);
    const kids = items
      .map((item, i) => {
        const features = pipes(item.features);
        const list = features.length ? `<ul class="kn-tree-sub">${features.map((feature, j) => `<li><span data-f="items.${i}.features|${j}">${fmt(feature)}</span></li>`).join('')}</ul>` : '';
        return `<div class="kn-tree-kid" data-item="items.${i}"${r.attrs(itemBuild(r, i, 520, 130))}><div class="kn-tree-node">${item.icon ? `<span class="kn-icon-tile">${iconAt(item.icon, `items.${i}.icon`)}</span>` : ''}<div>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></div>${list}</div>`;
      })
      .join('');
    return `<div class="L-tree">${r.heading()}<div class="kn-tree" style="--n:${n};--half:${half}%"><div class="kn-tree-root"${r.attrs({ at: 0, d: 200, fx: 'pop' })}>${iconAt(s.coreicon, 'coreicon', 'hub')}<div>${r.t('b', '', 'core', s.core, { ph: L('ph.core') })}${r.t('span', '', 'centerlabel', s.centerlabel, { ph: L('ph.text') })}</div></div><div class="kn-tree-lines"${r.attrs({ at: 0, d: 380, fx: 'fade' })}></div><div class="kn-tree-kids" data-list="items">${kids}</div></div></div>`;
  },
  sample: () => ({ eyebrow: 'Aufbau', title: 'Eine Plattform, vier Module.', core: 'Serviceplattform', coreicon: 'hub', centerlabel: 'Ein Login, eine Datenbasis', items: [{ icon: 'calendar', title: 'Planung', features: 'Termine | Ressourcen' }, { icon: 'devices', title: 'Erfassung', features: 'Checklisten | Fotos | Offline' }, { icon: 'doc', title: 'Bericht', features: 'Vorlagen | Freigabe' }, { icon: 'chart', title: 'Analyse', features: 'Dashboards | Export' }] }),
});

/* icon grid ---------------------------------------------------------------------------------- */
defineLayout('icongrid', {
  render(s, r) {
    const items = (s.items || []).slice(0, 12);
    const n = items.length;
    const cols = Number(s.columns) || (n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : n === 9 ? 3 : 4);
    const tiles = items
      .map((item, i) => {
        const word = !item.icon;
        return `<div class="kn-igrid-tile${word ? ' is-word' : ''}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 240, 70))}>${word ? '' : `<span class="kn-icon-tile">${iconAt(item.icon, `items.${i}.icon`)}</span>`}<div>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></div>`;
      })
      .join('');
    return `<div class="L-icongrid${n > 8 ? ' is-dense' : ''}">${r.heading()}<div class="kn-igrid" style="--cols:${cols}" data-list="items">${tiles}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Funktionen', title: 'Alles drin, was der Alltag braucht.', items: [{ icon: 'calendar', title: 'Planung', text: 'Termine in Sekunden' }, { icon: 'devices', title: 'Mobil', text: 'Auch offline' }, { icon: 'camera', title: 'Fotos', text: 'Direkt im Bericht' }, { icon: 'shield', title: 'Sicher', text: 'Daten in der EU' }, { icon: 'api', title: 'Schnittstellen', text: 'Offene API' }, { icon: 'chart', title: 'Auswertung', text: 'Live-Dashboards' }] }),
});

/* waterfall ---------------------------------------------------------------------------------- */
defineLayout('waterfall', {
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 9);
    let running = 0;
    const bars = items.map((item, i) => {
      const v = numOf(item.value, ctx.lang);
      const total = i === 0 || /^(total|summe|sum|gesamt)$/i.test(String(item.tone || '').trim());
      if (total) {
        if (i === 0) running = v;
        return { item, from: 0, to: running, total: true, up: true };
      }
      const from = running;
      running += v;
      return { item, from, to: running, total: false, up: v >= 0 };
    });
    const ends = bars.flatMap(bar => [bar.from, bar.to]);
    const { top, bottom } = niceScale(Math.max(...ends, 1), Math.min(...ends, 0));
    const y = v => ((v - bottom) / (top - bottom || 1)) * 100;
    const n = Math.max(bars.length, 1);
    const cols = bars
      .map((bar, i) => {
        const [labelKey, label] = firstOf(bar.item, ['label', 'title']);
        const lo = Math.min(bar.from, bar.to);
        const hi = Math.max(bar.from, bar.to);
        const cls = bar.total ? 'is-total' : bar.up ? 'is-up' : 'is-down';
        const link = i < bars.length - 1 ? `<i class="kn-wf-link" style="bottom:${f1(y(bar.to))}%"></i>` : '';
        const zero = bottom < 0 ? `<i class="kn-wf-zero" style="bottom:${f1(y(0))}%"></i>` : '';
        return `<div class="kn-wf-col ${cls}" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 260, 130), fx: 'fade' })}><div class="kn-wf-track">${zero}<div class="kn-wf-bar" style="bottom:${f1(y(lo))}%;height:${f1(Math.max(y(hi) - y(lo), 0.6))}%">${r.t('b', 'kn-wf-value', `items.${i}.value`, bar.item.value, { ph: '0' })}</div>${link}</div>${r.t('span', 'kn-wf-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}</div>`;
      })
      .join('');
    return `<div class="L-waterfall"><div class="L-chart-text">${r.heading()}${r.t('p', 'kn-unit', 'unit', s.unit, { at: 0, d: 400, ph: L('ph.unit') })}${r.t('p', 'L-chart-source', 'source', s.source, { at: 0, d: 500, ph: L('ph.source') })}</div><div class="kn-wf" style="--n:${n}" data-list="items" data-el="chart">${cols}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Ergebnisbrücke', title: 'Wie wir auf 14,2 kamen.', unit: 'EBIT in Mio. €', items: [{ label: '2024', value: '11,5', tone: 'total' }, { label: 'Preise', value: '+2,1' }, { label: 'Volumen', value: '+1,8' }, { label: 'Personal', value: '−0,9' }, { label: 'Energie', value: '−0,3' }, { label: '2025', value: '14,2', tone: 'total' }], source: 'Beispieldaten' }),
});

/* versus ------------------------------------------------------------------------------------- */
defineLayout('versus', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 3);
    const highlight = Number(s.highlight) - 1;
    const sides = items
      .map((item, i) => {
        const [labelKey, label] = firstOf(item, ['label', 'title']);
        const vs = i > 0 ? `<div class="kn-vs"${r.attrs({ at: r.step ? i : 0, d: r.step ? 0 : 400 + i * 200, fx: 'pop' })}>${esc(s.badge || 'vs')}</div>` : '';
        return `${vs}<article class="kn-vs-side${i === highlight ? ' is-hi' : ''}${toneClass(item.tone)}" data-item="items.${i}"${r.attrs({ at: r.step ? i : 0, d: r.step ? 120 : 220 + i * 200 })}>${r.t('span', 'kn-vs-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}${r.t('b', 'kn-vs-value kn-count', `items.${i}.value`, item.value, { ph: L('ph.value') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text'), multi: true })}</article>`;
      })
      .join('');
    return `<div class="L-versus">${r.heading()}<div class="kn-versus" style="--n:${Math.max(items.length, 1)}" data-list="items">${sides}</div>${r.t('p', 'kn-footnote', 'source', s.source, { at: 0, d: 700, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Der Unterschied', title: 'Von drei Wochen auf neun Tage.', highlight: 2, items: [{ label: 'Heute', value: '21 Tage', text: 'vom Termin bis zum Bericht' }, { label: 'Mit der Plattform', value: '9 Tage', text: 'Bericht direkt nach dem Termin' }], source: 'Beispieldaten aus dem Pilot' }),
});

/* stairs ------------------------------------------------------------------------------------- */
defineLayout('stairs', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 6);
    const n = Math.max(items.length, 1);
    const current = Number(s.current) - 1;
    const steps = items
      .map((item, i) => {
        const h = n > 1 ? 34 + (i * 66) / (n - 1) : 100;
        const state = i === current ? ' is-current' : current >= 0 && i < current ? ' is-done' : '';
        const marker = i === current ? `<span class="kn-stair-here">${icon('pin')}${r.t('span', '', 'todaylabel', s.todaylabel || L('here'), { ph: L('here') })}</span>` : '';
        return `<div class="kn-stair${state}" data-item="items.${i}" style="--h:${f1(h)}%"${r.attrs({ ...itemBuild(r, i, 220, 140), fx: 'up' })}>${marker}<div class="kn-stair-block"><span class="kn-stair-num">${pad(i + 1)}</span>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></div>`;
      })
      .join('');
    return `<div class="L-stairs">${r.heading()}<div class="kn-stairs" style="--n:${n}" data-list="items">${steps}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Reifegrad', title: 'Wir stehen auf Stufe zwei.', current: 2, items: [{ title: 'Papier', text: 'Formulare und Ordner' }, { title: 'Digitalisiert', text: 'PDF und E-Mail' }, { title: 'Vernetzt', text: 'Eine Plattform für alle' }, { title: 'Automatisiert', text: 'Regeln prüfen mit' }, { title: 'Vorausschauend', text: 'Daten warnen früh' }] }),
});

/* checklist ---------------------------------------------------------------------------------- */
const CHECK_STATES = { done: ['checkCircle', 'is-done'], next: ['arrowForward', 'is-next'], risk: ['warning', 'is-risk'], open: ['', 'is-open'] };
function checkState(value) {
  const text = String(value ?? '').trim().toLowerCase();
  if (/^(done|erledigt|fertig|ja|yes|ok|✓|x)$/.test(text)) return 'done';
  if (/^(next|als nächstes|nächster schritt|jetzt|now|läuft|in progress)$/.test(text)) return 'next';
  if (/^(risk|risiko|achtung|blocked|blockiert)$/.test(text)) return 'risk';
  return 'open';
}

defineLayout('checklist', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 10);
    const states = items.map(item => checkState(item.state));
    const done = states.filter(state => state === 'done').length;
    const rows = items
      .map((item, i) => {
        const [iconName, cls] = CHECK_STATES[states[i]];
        return `<li class="kn-check ${cls}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 240, 100))}><span class="kn-check-box">${iconName ? icon(iconName) : ''}</span><div>${r.t('strong', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>${r.t('span', 'kn-check-tag', `items.${i}.tag`, item.tag)}</li>`;
      })
      .join('');
    const summary = done ? `<p class="kn-check-sum"${r.attrs({ at: 0, d: 500 })}><b>${done}</b> / ${items.length} ${esc(L('done'))}<i style="--v:${(done / items.length).toFixed(3)}"></i></p>` : '';
    return `<div class="L-checklist${items.length > 5 ? ' is-two' : ''}"><div class="L-checklist-head">${r.heading()}${summary}</div><ul class="kn-checks" data-list="items">${rows}</ul></div>`;
  },
  sample: () => ({ eyebrow: 'Nächste Schritte', title: 'Was bis Ende Juni passiert.', items: [{ title: 'Pilot auswerten', text: 'Bericht an die Geschäftsführung', state: 'done' }, { title: 'Budget freigeben', text: 'Entscheidung im Mai', state: 'next', tag: 'Mai' }, { title: 'Partner auswählen', text: 'Drei Angebote liegen vor', state: 'open', tag: 'Juni' }, { title: 'Datenschutz klären', text: 'Gutachten ausstehend', state: 'risk' }] }),
});

