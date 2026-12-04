/* Element library: shapes, text, lines and building blocks placed freely on any slide (field "layer"). */
const SHAPE_SVG = {
  triangle: '<polygon points="50,0 100,100 0,100"/>',
  diamond: '<polygon points="50,0 100,50 50,100 0,50"/>',
  hexagon: '<polygon points="25,0 75,0 100,50 75,100 25,100 0,50"/>',
  star: '<polygon points="50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35"/>',
  arrow: '<polygon points="0,28 64,28 64,0 100,50 64,100 64,72 0,72"/>',
  chevron: '<polygon points="0,0 72,0 100,50 72,100 0,100 28,50"/>',
  parallelogram: '<polygon points="22,0 100,0 78,100 0,100"/>',
  bubble: '<path d="M0,0 H100 V76 H42 L22,100 L26,76 H0 Z"/>',
};

const shapeHTML = (shape, text = '') =>
  `<div class="kn-shape" data-shape="${shape}">${SHAPE_SVG[shape] ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${SHAPE_SVG[shape]}</svg>` : ''}${text ? `<div class="kn-shape-text">${text}</div>` : ''}</div>`;

/* Theme blocks shared by the slide and element library (slides take theirs from the library chapter id). */
const THEMES = [
  ['opening', 'Einstieg & Struktur', 'Opening & structure'],
  ['text', 'Text & Argumente', 'Text & arguments'],
  ['numbers', 'Zahlen & Diagramme', 'Numbers & charts'],
  ['compare', 'Tabellen & Vergleiche', 'Tables & comparisons'],
  ['flows', 'Abläufe & Prozesse', 'Flows & processes'],
  ['journeys', 'Journeys & Roadmaps', 'Journeys & roadmaps'],
  ['product', 'Produkt & Technik', 'Product & technology'],
  ['team', 'Team & Abschluss', 'Team & closing'],
  ['shapes', 'Formen & Dekor', 'Shapes & decor'],
];

/* t(de, en) returns the text in the deck's language(s); w/h place the element (h: null = auto height). */
const ELEMENTS = [
  { id: 'heading', cat: 'opening', de: 'Überschrift', en: 'Headline', w: 900, html: t => `<div class="kn-tbox" style="--fs:64px;--fw:700">${t('Neue Überschrift.', 'New headline.')}</div>` },
  { id: 'plaintext', cat: 'text', de: 'Text', en: 'Text', w: 640, html: t => `<div class="kn-tbox" style="--fs:34px;--fw:500">${t('Text', 'Text')}</div>` },
  { id: 'subheading', cat: 'opening', de: 'Zweite Zeile', en: 'Second line', w: 900, html: t => `<div class="kn-tbox" style="--fs:48px;--fw:700;--tc:var(--kn-muted)">${t('Und was sie bedeutet.', 'And what it means.')}</div>` },
  { id: 'text', cat: 'text', de: 'Fließtext', en: 'Body text', w: 640, html: t => `<div class="kn-tbox" style="--fs:26px;--fw:400;--tc:var(--kn-soft)">${t('Ein erklärender Satz, kurz und konkret.', 'One explanatory sentence, short and concrete.')}</div>` },
  { id: 'label', cat: 'opening', de: 'Eyebrow', en: 'Eyebrow', w: 520, html: t => `<div class="kn-tbox is-label">${t('Kontext · Kapitel', 'Context · Chapter')}</div>` },
  { id: 'statement', cat: 'opening', de: 'Statement', en: 'Statement', w: 1100, html: t => `<div class="kn-tbox" style="--fs:76px;--fw:700">${t('Eine Aussage,', 'One statement,')} <span class="kn-accent">${t('die bleibt.', 'that sticks.')}</span></div>` },
  { id: 'quote', cat: 'opening', de: 'Zitat', en: 'Quote', w: 900, html: t => `<div class="kn-tbox is-quote" style="--fs:46px">${t('„Ein Satz, der hängen bleibt.“', '“A sentence that sticks.”')}</div>` },
  { id: 'checklist', cat: 'text', de: 'Checkliste', en: 'Checklist', w: 620, html: t => `<ul class="kn-checklist"><li><i data-icon="check"></i><span>${t('Erster Punkt', 'First point')}</span></li><li><i data-icon="check"></i><span>${t('Zweiter Punkt', 'Second point')}</span></li><li><i data-icon="check"></i><span>${t('Dritter Punkt', 'Third point')}</span></li></ul>` },
  { id: 'numlist', cat: 'text', de: 'Nummerierte Liste', en: 'Numbered list', w: 720, html: t => `<ol class="kn-list"><li><span class="kn-list-num">01</span><div><strong>${t('Erster Schritt', 'First step')}</strong><p>${t('Kurz erklärt.', 'Briefly explained.')}</p></div></li><li><span class="kn-list-num">02</span><div><strong>${t('Zweiter Schritt', 'Second step')}</strong><p>${t('Kurz erklärt.', 'Briefly explained.')}</p></div></li></ol>` },

  { id: 'rect', cat: 'shapes', de: 'Rechteck', en: 'Rectangle', w: 360, h: 220, html: () => shapeHTML('rect') },
  { id: 'rounded', cat: 'shapes', de: 'Abgerundetes Rechteck', en: 'Rounded rectangle', w: 360, h: 220, html: () => shapeHTML('rounded') },
  { id: 'textbox', cat: 'shapes', de: 'Box mit Text', en: 'Box with text', w: 420, h: 200, html: t => shapeHTML('rounded', t('Text in der Form', 'Text in the shape')) },
  { id: 'circle', cat: 'shapes', de: 'Kreis', en: 'Circle', w: 240, h: 240, html: () => shapeHTML('circle') },
  { id: 'pill', cat: 'journeys', de: 'Pille', en: 'Pill', w: 360, h: 110, html: t => shapeHTML('pill', t('Schlagwort', 'Keyword')) },
  { id: 'triangle', cat: 'shapes', de: 'Dreieck', en: 'Triangle', w: 260, h: 230, html: () => shapeHTML('triangle') },
  { id: 'diamond', cat: 'shapes', de: 'Raute', en: 'Diamond', w: 260, h: 260, html: () => shapeHTML('diamond') },
  { id: 'hexagon', cat: 'shapes', de: 'Sechseck', en: 'Hexagon', w: 280, h: 244, html: () => shapeHTML('hexagon') },
  { id: 'star', cat: 'shapes', de: 'Stern', en: 'Star', w: 240, h: 230, html: () => shapeHTML('star') },
  { id: 'blockarrow', cat: 'flows', de: 'Blockpfeil', en: 'Block arrow', w: 340, h: 160, html: () => shapeHTML('arrow') },
  { id: 'chevron', cat: 'flows', de: 'Chevron', en: 'Chevron', w: 300, h: 150, html: t => shapeHTML('chevron', t('Schritt', 'Step')) },
  { id: 'parallelogram', cat: 'shapes', de: 'Parallelogramm', en: 'Parallelogram', w: 340, h: 170, html: () => shapeHTML('parallelogram') },
  { id: 'bubble', cat: 'journeys', de: 'Sprechblase', en: 'Speech bubble', w: 380, h: 240, html: t => shapeHTML('bubble', t('Gesagt ist gesagt.', 'Said is said.')) },

  { id: 'line', cat: 'flows', de: 'Linie', en: 'Line', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 540 1160 540" data-head="none"></svg>' },
  { id: 'dashed', cat: 'flows', de: 'Gestrichelte Linie', en: 'Dashed line', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 540 1160 540" data-head="none" data-line="dashed"></svg>' },
  { id: 'dotted', cat: 'flows', de: 'Gepunktete Linie', en: 'Dotted line', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 540 1160 540" data-head="none" data-line="dotted"></svg>' },
  { id: 'arrowline', cat: 'flows', de: 'Pfeil', en: 'Arrow', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 540 1160 540" data-head="end"></svg>' },
  { id: 'curvearrow', cat: 'flows', de: 'Kurvenpfeil', en: 'Curved arrow', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 600 1160 600 960 380" data-head="end"></svg>' },
  { id: 'double', cat: 'flows', de: 'Doppelpfeil', en: 'Double arrow', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 540 1160 540" data-head="both"></svg>' },
  { id: 'dasharrow', cat: 'flows', de: 'Gestrichelter Pfeil', en: 'Dashed arrow', w: 400, h: 0, html: () => '<svg class="kn-conn" data-pts="760 540 1160 540" data-head="end" data-line="dashed"></svg>' },
  { id: 'divider', cat: 'opening', de: 'Trennlinie', en: 'Divider', w: 800, h: 0, html: () => '<svg class="kn-conn" data-pts="560 540 1360 540" data-head="none" style="--fill:var(--kn-line-strong);--sw:2px"></svg>' },

  { id: 'card', cat: 'text', de: 'Karte', en: 'Card', w: 400, html: t => `<div class="kn-card"><h3>${t('Kartentitel', 'Card title')}</h3><p>${t('Ein Satz Erklärung.', 'One sentence of explanation.')}</p></div>` },
  { id: 'iconcard', cat: 'text', de: 'Karte mit Icon', en: 'Card with icon', w: 400, html: t => `<div class="kn-card"><span class="kn-icon-tile"><i data-icon="idea"></i></span><h3>${t('Kartentitel', 'Card title')}</h3><p>${t('Ein Satz Erklärung.', 'One sentence of explanation.')}</p></div>` },
  { id: 'accentcard', cat: 'compare', de: 'Akzent-Karte', en: 'Accent card', w: 400, html: t => `<div class="kn-card is-accent"><span class="kn-badge is-solid">${t('Empfohlen', 'Recommended')}</span><h3>${t('Die beste Option', 'The best option')}</h3><p>${t('Warum sie überzeugt.', 'Why it convinces.')}</p></div>` },
  { id: 'callout', cat: 'text', de: 'Merksatz', en: 'Callout', html: t => `<p class="kn-callout"><i data-icon="idea"></i>${t('Ein Merksatz für das Publikum.', 'One takeaway for the audience.')}</p>` },
  { id: 'badge', cat: 'compare', de: 'Badge', en: 'Badge', html: t => `<span class="kn-badge is-green">${t('Bestanden', 'Passed')}</span>` },
  { id: 'chip', cat: 'compare', de: 'Chip', en: 'Chip', html: t => `<span class="kn-chip"><i data-icon="shield"></i>${t('Sicher', 'Safe')}</span>` },
  { id: 'button', cat: 'team', de: 'Button', en: 'Button', html: t => `<span class="kn-cta">${t('Los geht’s', 'Let’s go')}</span>` },
  { id: 'icontile', cat: 'product', de: 'Icon-Kachel', en: 'Icon tile', html: () => '<span class="kn-icon-tile is-lg is-solid"><i data-icon="bolt"></i></span>' },
  { id: 'node', cat: 'flows', de: 'Knoten', en: 'Node', html: () => '<span class="kn-node is-on"><i data-icon="hub"></i></span>' },
  { id: 'labelnode', cat: 'flows', de: 'Knoten mit Text', en: 'Node with label', w: 260, html: t => `<div class="kn-node-label"><span class="kn-node"><i data-icon="target"></i></span><b>${t('Station', 'Station')}</b><span>${t('Kurze Erklärung', 'Short explanation')}</span></div>` },
  { id: 'person', cat: 'team', de: 'Person', en: 'Person', w: 420, html: t => `<div class="kn-person-row"><span class="kn-avatar">AB</span><div><b>${t('Vorname Nachname', 'First Last')}</b><span>${t('Rolle', 'Role')}</span></div></div>` },
  { id: 'code', cat: 'product', de: 'Code-Fenster', en: 'Code window', w: 640, html: () => '<figure class="kn-code"><figcaption><i></i><i></i><i></i><span>prompt.md</span></figcaption><pre><span class="is-key">Fasse den Bericht zusammen.</span>\nNenne drei Mängel.</pre></figure>' },
  { id: 'flow', cat: 'flows', de: 'Ablauf (3 Schritte)', en: 'Flow (3 steps)', w: 1100, html: t => `<ol class="kn-flow" style="--n:3"><li><span class="kn-flow-num">01</span><h3>${t('Erfassen', 'Capture')}</h3><p>${t('Daten aufnehmen', 'Record data')}</p></li><li><span class="kn-flow-num">02</span><h3>${t('Prüfen', 'Check')}</h3><p>${t('Automatisch', 'Automatically')}</p></li><li><span class="kn-flow-num">03</span><h3>${t('Berichten', 'Report')}</h3><p>${t('Auf Knopfdruck', 'At one click')}</p></li></ol>` },

  { id: 'stat', cat: 'numbers', de: 'Große Zahl', en: 'Big number', html: t => `<div class="kn-stat"><b class="kn-stat-value kn-count">42 %</b><span class="kn-stat-label">${t('schneller', 'faster')}</span></div>` },
  { id: 'gauge', cat: 'numbers', de: 'Fortschrittsring', en: 'Progress ring', html: () => '<div class="kn-gauge" style="--v:.72"><b class="kn-count">72 %</b></div>' },
  { id: 'progress', cat: 'numbers', de: 'Fortschrittsbalken', en: 'Progress bar', w: 600, html: t => `<div class="kn-pbar-row"><span>${t('Fortschritt', 'Progress')}</span><b>64 %</b><div class="kn-pbar" style="--v:.64"><i></i></div></div>` },
  { id: 'bars', cat: 'numbers', de: 'Balken', en: 'Bars', w: 640, html: t => `<ul class="kn-bars"><li style="--v:.8"><span class="kn-bars-label">${t('Industrie', 'Industry')}</span><b class="kn-bars-value">80</b><div class="kn-bar"><i></i></div></li><li style="--v:.55"><span class="kn-bars-label">${t('Mobilität', 'Mobility')}</span><b class="kn-bars-value">55</b><div class="kn-bar"><i></i></div></li><li style="--v:.3"><span class="kn-bars-label">${t('Energie', 'Energy')}</span><b class="kn-bars-value">30</b><div class="kn-bar"><i></i></div></li></ul>` },
  { id: 'table', cat: 'compare', de: 'Tabelle', en: 'Table', w: 720, html: t => `<table class="kn-mtable"><thead><tr><th>${t('Thema', 'Topic')}</th><th>${t('Status', 'Status')}</th><th>${t('Termin', 'Due')}</th></tr></thead><tbody><tr><td>${t('Pilot', 'Pilot')}</td><td>${t('abgeschlossen', 'done')}</td><td>Q1</td></tr><tr><td>${t('Rollout', 'Rollout')}</td><td>${t('läuft', 'running')}</td><td>Q3</td></tr></tbody></table>` },
  { id: 'spark', cat: 'numbers', de: 'Mini-Kurve', en: 'Sparkline', w: 420, h: 120, html: () => '<svg class="kn-spark-el" viewBox="0 0 300 80" preserveAspectRatio="none" data-fx="draw"><path d="M0,70 C40,64 60,52 90,50 S150,30 180,34 S240,12 300,8"/></svg>' },
  { id: 'ring', cat: 'numbers', de: 'Ziel-Ring', en: 'Target ring', w: 300, h: 300, html: () => '<div class="kn-ring" style="--f:.72"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="kn-ring-track" cx="100" cy="100" r="84"/><circle class="kn-ring-arc" cx="100" cy="100" r="84" pathLength="1"/></svg><b class="kn-ring-value kn-count">72 %</b></div>' },
  { id: 'statusrow', cat: 'numbers', de: 'Status-Balken', en: 'Status bar', w: 900, html: t => `<div class="kn-prow is-g" style="--v:.7;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) 100px"><div class="kn-prow-text"><h3>${t('Arbeitspaket', 'Workstream')}</h3><p>${t('im Plan', 'on track')}</p></div><div class="kn-prow-bar"><i></i></div><b class="kn-prow-value">70 %</b></div>` },
  { id: 'bignumber', cat: 'numbers', de: 'Zahlen-Karte', en: 'Number card', w: 520, html: t => `<article class="kn-vs-side is-hi" style="min-height:0"><span class="kn-vs-label">${t('Heute', 'Today')}</span><b class="kn-vs-value kn-count">${t('9 Tage', '9 days')}</b><p>${t('vom Termin bis zum Bericht', 'from visit to report')}</p></article>` },
  { id: 'delta', cat: 'numbers', de: 'Veränderung', en: 'Change badge', html: () => '<span class="kn-delta is-up"><i data-icon="trend"></i>+12 %</span>' },
  { id: 'vs', cat: 'compare', de: 'VS-Kreis', en: 'VS circle', html: () => '<div class="kn-vs" style="margin:0">vs</div>' },
  { id: 'rating', cat: 'compare', de: 'Bewertung', en: 'Rating', html: () => '<span class="kn-rating" style="--r:4"><i></i><i></i><i></i><i></i><i></i></span>' },
  { id: 'venn', cat: 'compare', de: 'Schnittmenge', en: 'Overlap', w: 560, h: 360, html: t => `<div class="kn-venn" data-overlap><div class="kn-venn-c" style="left:30%;top:50%;--s:320px"></div><div class="kn-venn-c is-2" style="left:70%;top:50%;--s:320px"></div><div class="kn-venn-core" style="top:50%"><b>${t('Schnittmenge', 'Overlap')}</b></div></div>` },
  { id: 'check', cat: 'text', de: 'Aufgabe mit Status', en: 'Task with status', w: 600, html: t => `<div class="kn-check is-done"><span class="kn-check-box"><i data-icon="checkCircle"></i></span><div><strong>${t('Erledigt', 'Done')}</strong><p>${t('Kurze Notiz', 'Short note')}</p></div></div>` },
  { id: 'numcircle', cat: 'text', de: 'Nummer', en: 'Number', html: () => '<span class="kn-numcircle">01</span>' },
  { id: 'quotecard', cat: 'text', de: 'Zitat-Karte', en: 'Quote card', w: 560, html: t => `<figure class="kn-quotecard"><blockquote>${t('„Ein Satz, der überzeugt.“', '“A sentence that convinces.”')}</blockquote><figcaption>${t('Name, Rolle', 'Name, role')}</figcaption></figure>` },
  { id: 'stairs', cat: 'flows', de: 'Stufen', en: 'Steps', w: 640, h: 300, html: t => `<div class="kn-stairs" style="--n:3;height:300px;margin:0"><div class="kn-stair is-done" style="--h:45%"><div class="kn-stair-block"><span class="kn-stair-num">01</span><h3>${t('Start', 'Start')}</h3></div></div><div class="kn-stair is-current" style="--h:72%"><div class="kn-stair-block"><span class="kn-stair-num">02</span><h3>${t('Heute', 'Today')}</h3></div></div><div class="kn-stair" style="--h:100%"><div class="kn-stair-block"><span class="kn-stair-num">03</span><h3>${t('Ziel', 'Goal')}</h3></div></div></div>` },
  { id: 'milestone', cat: 'journeys', de: 'Meilenstein', en: 'Milestone', w: 260, html: t => `<div class="kn-milestone"><i></i><b>Q3 2026</b><span>${t('Go-live', 'Go-live')}</span></div>` },
  { id: 'orgbox', cat: 'team', de: 'Rollen-Box', en: 'Role box', w: 400, html: t => `<div class="kn-tree-node"><span class="kn-icon-tile"><i data-icon="person"></i></span><div><h3>${t('Rolle', 'Role')}</h3><p>${t('Vorname Nachname', 'First Last')}</p></div></div>` },
  { id: 'contact', cat: 'team', de: 'Kontakt', en: 'Contact', w: 520, html: t => `<div class="kn-person-row"><span class="kn-avatar">VN</span><div><b>${t('Vorname Nachname', 'First Last')}</b><span>${t('vorname.nachname', 'first.last')}@${BRAND_DOMAIN}</span></div></div>` },
  { id: 'avatars', cat: 'team', de: 'Personengruppe', en: 'People stack', html: () => '<div class="kn-avatars"><span class="kn-avatar">AB</span><span class="kn-avatar">CD</span><span class="kn-avatar">EF</span><span class="kn-avatar is-more">+4</span></div>' },
  { id: 'featuretile', cat: 'product', de: 'Funktions-Kachel', en: 'Feature tile', w: 440, html: t => `<div class="kn-igrid-tile"><span class="kn-icon-tile"><i data-icon="shield"></i></span><div><h3>${t('Sicher', 'Secure')}</h3><p>${t('Daten in der EU', 'Data in the EU')}</p></div></div>` },
  { id: 'wordmark', cat: 'product', de: 'Logo-Kachel', en: 'Logo tile', w: 300, html: t => `<div class="kn-igrid-tile is-word"><div><h3>${t('Partner', 'Partner')}</h3></div></div>` },
  { id: 'pricecard', cat: 'product', de: 'Preis-Karte', en: 'Price card', w: 420, html: t => `<article class="kn-card kn-option"><h3>${t('Basis', 'Basic')}</h3><b class="kn-option-value">${t('49 € / Monat', '€49 / month')}</b><ul class="kn-checklist"><li><i data-icon="check"></i><span>${t('Ein Standort', 'One site')}</span></li><li><i data-icon="check"></i><span>${t('E-Mail-Support', 'Email support')}</span></li></ul></article>` },

  { id: 'image', cat: 'product', de: 'Bild- oder Videoplatz', en: 'Image or video slot', w: 560, h: 360, html: () => '<div class="kn-media is-framed" data-img></div>' },
  { id: 'browser', cat: 'product', de: 'Browser-Fenster', en: 'Browser window', w: 760, html: () => '<div class="kn-browser"><div class="kn-browser-bar"><i></i><i></i><i></i><span>app.example.com</span></div><div class="kn-media" data-img style="height:420px"></div></div>' },
  { id: 'phone', cat: 'product', de: 'Smartphone', en: 'Phone', w: 300, h: 600, html: () => '<div class="kn-phone"><div class="kn-media" data-img></div></div>' },

  { id: 'glow', cat: 'shapes', de: 'Lichtfleck', en: 'Glow', w: 600, h: 600, html: () => '<div class="kn-glow-el"></div>' },
  { id: 'rings', cat: 'shapes', de: 'Lichtringe', en: 'Light rings', html: () => '<div class="kn-rings"><i style="--r:0"></i><i style="--r:60"></i><i style="--r:130"></i><i style="--r:200"></i><b></b><span class="kn-rings-orbit"><em></em></span></div>' },
  { id: 'orbit', cat: 'shapes', de: 'Orbit', en: 'Orbit', html: t => `<div class="kn-orbit" data-orbit><div class="kn-orbit-core"><i data-icon="hub"></i><b>${t('Kern', 'Core')}</b></div><div class="kn-orbit-node"><span class="kn-node"><i data-icon="doc"></i></span><b>A</b></div><div class="kn-orbit-node"><span class="kn-node"><i data-icon="audit"></i></span><b>B</b></div><div class="kn-orbit-node"><span class="kn-node"><i data-icon="team"></i></span><b>C</b></div><div class="kn-orbit-node"><span class="kn-node"><i data-icon="chart"></i></span><b>D</b></div></div>` },
  { id: 'dots', cat: 'shapes', de: 'Punktraster', en: 'Dot grid', w: 520, h: 320, html: () => '<div class="kn-dotgrid"></div>' },
];

/** Text helper for element templates: one language, or data-lang spans when the deck has several. */
const LINE_ELEMENTS = new Set(['line', 'arrowline', 'curvearrow', 'double', 'divider']);
function elementText(lang) {
  const multi = LANG.list.length > 1;
  return (de, en) => {
    if (!multi) return esc((lang || LANG.active) === 'de' ? de : en);
    return LANG.list.map(code => `<span data-lang="${code}">${esc(code === 'de' ? de : en)}</span>`).join('');
  };
}

/** Element markup ready for the layer: position, size, entry animation and a readable name. `size` = drawn box or line points. */
function elementMarkup(def, x, y, size = null) {
  const tpl = document.createElement('template');
  tpl.innerHTML = def.html(elementText()).trim();
  const el = tpl.content.firstElementChild;
  if (el.matches('svg.kn-conn') && size?.pts) el.setAttribute('data-pts', size.pts);
  else if (el.matches('svg.kn-conn')) {
    const g = connPoints(el.getAttribute('data-pts'));
    const dx = x + (def.w || 400) / 2 - 960;
    const dy = y + (def.h || 0) / 2 - 540;
    [g.p0, g.p2, g.c] = [g.p0, g.p2, g.c].map(p => [p[0] + dx, p[1] + dy]);
    el.setAttribute('data-pts', connText(g));
  } else {
    const w = size && size.w !== undefined ? size.w : def.w;
    const h = size && size.h !== undefined ? size.h : def.h;
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    if (w) el.style.width = `${Math.round(w)}px`;
    if (h) el.style.height = `${Math.round(h)}px`;
  }
  el.setAttribute('data-at', el.getAttribute('data-at') || '0');
  if (!el.hasAttribute('data-fx')) el.setAttribute('data-fx', LINE_ELEMENTS.has(def.id) ? 'draw' : 'fade');
  el.setAttribute('data-name', UI_LANG === 'en' ? def.en : def.de);
  return tpl.innerHTML;
}

/** Adds an element to the slide's free layer: at a drawn box/line (`place`) or staggered around the centre. */
function insertElement(id, place = null) {
  const def = ELEMENTS.find(item => item.id === id);
  if (!def) return null;
  commitActiveEdit();
  const slide = DECK.slides[S.index];
  pushUndo();
  const count = (String(slide.layer || '').match(/data-name=/g) || []).length;
  const w = def.w || 360;
  const h = def.h || 160;
  const x = place && !place.pts ? place.x : clamp(960 - w / 2 + (count % 6) * 36, 40, 1880 - w);
  const y = place && !place.pts ? place.y : clamp(540 - h / 2 + (count % 6) * 36, 60, 1040 - h);
  const markup = elementMarkup(def, x, y, place);
  const fields = ['layer', ...Object.keys(slide).filter(key => key.startsWith('layer@'))];
  for (const field of fields) slide[field] = `${String(slide[field] || '').trim()}\n${markup}`.trim();
  markDirty();
  if (ADV.mode !== 'advanced') setEditMode('advanced');
  const index = (String(slide.layer).match(/data-name=/g) || []).length - 1;
  show(S.index, 0, false);
  const node = currentEl()?.querySelectorAll('.kn-layer > [data-name]')[index];
  if (node) selectNode(node);
  return node || null;
}

