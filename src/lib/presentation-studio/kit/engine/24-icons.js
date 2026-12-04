/* Icon library: click an icon while editing (or use the inspector), search, pick a replacement. */
const ICON_WORDS = {
  check: 'haken häkchen ok fertig', checkCircle: 'haken erledigt fertig', close: 'schließen kreuz x', add: 'plus hinzufügen neu', remove: 'minus entfernen',
  edit: 'bearbeiten stift', delete: 'löschen müll', search: 'suche lupe finden', settings: 'einstellungen zahnrad', tools: 'werkzeug', build: 'bauen werkzeug montage',
  team: 'team gruppe personen menschen', person: 'person nutzer mensch', userCheck: 'person geprüft freigabe', handshake: 'handschlag partner vertrag',
  shield: 'schutz sicherheit', lock: 'schloss sicher datenschutz', key: 'schlüssel zugang', fingerprint: 'fingerabdruck identität',
  idea: 'idee glühbirne einfall', rocket: 'rakete start launch', target: 'ziel zielscheibe', flag: 'flagge ziel meilenstein', trophy: 'pokal sieg erfolg', award: 'auszeichnung preis',
  trend: 'trend wachstum steigen', trendDown: 'fallen sinken rückgang', chart: 'diagramm balken statistik', pie: 'kuchen torte anteil', insights: 'erkenntnis analyse', speed: 'tempo geschwindigkeit tacho',
  clock: 'uhr zeit dauer', calendar: 'kalender termin datum', timeline: 'zeitachse zeitstrahl', history: 'verlauf historie',
  money: 'geld finanzen', euro: 'euro geld kosten budget', cart: 'warenkorb einkauf handel', box: 'paket kiste lieferung', warehouse: 'lager logistik', truck: 'lkw transport logistik',
  globe: 'welt global international', map: 'karte', pin: 'ort standort', route: 'route weg pfad', compass: 'kompass richtung orientierung',
  leaf: 'blatt nachhaltig umwelt', energy: 'energie strom', solar: 'solar sonne photovoltaik', water: 'wasser', recycle: 'recycling kreislauf',
  factory: 'fabrik werk produktion industrie', construction: 'baustelle bau', building: 'gebäude büro firma', home: 'haus zuhause',
  car: 'auto fahrzeug mobilität', train: 'zug bahn', plane: 'flugzeug luftfahrt', ship: 'schiff', robot: 'roboter ki automatisierung', robotArm: 'roboterarm automatisierung', brain: 'gehirn ki denken',
  chip: 'chip prozessor hardware', sensor: 'sensor messung', science: 'wissenschaft forschung', lab: 'labor test', health: 'gesundheit', medical: 'medizin arzt',
  mail: 'mail brief e-mail', call: 'telefon anruf', chat: 'chat nachricht gespräch', feedback: 'feedback rückmeldung', mic: 'mikrofon sprechen', quote: 'zitat',
  doc: 'dokument datei bericht', folder: 'ordner ablage', checklist: 'checkliste liste aufgaben', certificate: 'zertifikat urkunde', audit: 'audit prüfung', inspect: 'inspektion prüfen', policy: 'richtlinie regel', law: 'recht gesetz',
  cloud: 'wolke cloud', database: 'datenbank daten', api: 'schnittstelle integration', code: 'code programmieren', terminal: 'konsole', devices: 'geräte endgeräte', phone: 'handy smartphone',
  apps: 'apps anwendungen', hub: 'knoten zentrum netzwerk', loop: 'kreislauf schleife wiederholen', layers: 'ebenen schichten', puzzle: 'puzzle baustein', tree: 'baum struktur',
  camera: 'kamera foto', video: 'video film', image: 'bild foto', eye: 'auge sehen sichtbar', star: 'stern favorit', heart: 'herz liebe', thumb: 'daumen gut gefällt',
  warning: 'warnung achtung risiko', error: 'fehler problem', info: 'info hinweis', question: 'frage hilfe', help: 'hilfe frage', bug: 'fehler käfer bug',
  bolt: 'blitz schnell energie', sparkle: 'funkeln neu besonders', school: 'schule lernen ausbildung', language: 'sprache übersetzen', verified: 'geprüft bestätigt', filter: 'filter',
  arrow: 'pfeil weiter', arrowForward: 'pfeil weiter rechts', arrowBack: 'pfeil zurück links', arrowUp: 'pfeil hoch', arrowDown: 'pfeil runter', northEast: 'pfeil schräg extern',
  play: 'abspielen start', download: 'herunterladen', upload: 'hochladen', link: 'link verknüpfung', motion: 'bewegung animation', palette: 'farbe palette design', text: 'text schrift',
};

function iconSearchText(name) {
  const aliases = Object.entries(ICON_ALIASES).filter(([, target]) => target === name).map(([alias]) => alias);
  return [name, ...aliases, ICON_WORDS[name] || ''].join(' ').toLowerCase();
}

function openIconPicker(current, onPick) {
  commitActiveEdit();
  const names = Object.keys(ICON_PATHS).filter(name => name !== 'dot').sort((a, b) => a.localeCompare(b));
  const modal = openModal(
    `<div class="kn-iconpick"><header class="kn-modal-head"><div><strong>${esc(T('Icon wählen', 'Choose an icon'))}</strong><span>${names.length} Icons</span></div><input type="search" class="kn-lib-search" placeholder="${esc(T('Suchen, z. B. Ziel, Team, Sicherheit …', 'Search, e.g. target, team, security …'))}"><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header><div class="kn-iconpick-grid kn-scroll"></div></div>`,
    'is-wide is-icons',
  );
  const grid = modal.querySelector('.kn-iconpick-grid');
  const draw = query => {
    const q = query.trim().toLowerCase();
    const list = names.filter(name => !q || iconSearchText(name).includes(q));
    grid.innerHTML = list.length
      ? list.map(name => `<button type="button" data-pick="${name}" class="${name === current ? 'is-on' : ''}" title="${esc(name)}">${icon(name)}<span>${esc(name)}</span></button>`).join('')
      : `<p class="kn-lib-empty">${esc(L('lib.empty'))}</p>`;
  };
  draw('');
  const search = modal.querySelector('input');
  search.addEventListener('input', () => draw(search.value));
  setTimeout(() => search.focus(), 50);
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-pick]');
    if (!button) return;
    closeModal();
    onPick(button.dataset.pick);
  });
}

/** Swaps the icon behind a rendered node: a deck field (data-icon-path) or an icon in scene/layer HTML. */
function pickIcon(node) {
  const slide = DECK.slides[S.index];
  const path = node.dataset.iconPath;
  const key = node.closest('[data-e]')?.dataset.e;
  const current = path ? String(getPath(slide, path) || '') : node.closest('[data-icon]')?.dataset.icon;
  if (!path && !key) return;
  openIconPicker(current, name => {
    pushUndo();
    if (path) setPath(slide, path, name);
    else patchCustom(slide, key, el => el.setAttribute('data-icon', name), 'data-e');
    markDirty();
    show(S.index, 0, false);
  });
}

const iconTargetOf = node => node.closest('[data-icon-path]') || node.closest('[data-icon][data-e]');

