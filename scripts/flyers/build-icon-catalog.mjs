// Builds src/lib/flyers/icon-catalog.json from lucide-react (the icon set of the CMS): a curated set of icons with German and English search words,
// each converted to plain SVG path data in a 24 × 24 box (stroke 2, round caps). Editor and PDF use the same paths.
// Usage: node scripts/flyers/build-icon-catalog.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// [lucide name, German label, German search words, English label, English search words]
const icons = [
  ['phone', 'Telefon', 'anruf', 'Phone', 'call'],
  ['phone-call', 'Anruf', 'telefon rückruf', 'Call', 'phone callback'],
  ['smartphone', 'Handy', 'mobil telefon', 'Mobile phone', 'smartphone cell'],
  ['printer', 'Drucker', 'fax', 'Printer', 'fax print'],
  ['mail', 'E-Mail', 'brief post', 'Email', 'mail letter'],
  ['at-sign', 'At-Zeichen', 'email', 'At sign', 'email'],
  ['send', 'Senden', 'nachricht', 'Send', 'message'],
  ['message-square', 'Nachricht', 'sprechblase chat', 'Message', 'chat speech'],
  ['message-circle', 'Gespräch', 'sprechblase', 'Conversation', 'chat speech'],
  ['map-pin', 'Ort', 'adresse standort', 'Location', 'address map pin'],
  ['map', 'Karte', 'stadtplan', 'Map', 'city plan'],
  ['navigation', 'Navigation', 'weg', 'Navigation', 'direction'],
  ['route', 'Route', 'weg anfahrt', 'Route', 'directions way'],
  ['signpost', 'Wegweiser', 'richtung', 'Signpost', 'direction'],
  ['clock', 'Uhr', 'öffnungszeiten zeit', 'Clock', 'opening hours time'],
  ['timer', 'Stoppuhr', 'zeit dauer', 'Timer', 'time duration'],
  ['hourglass', 'Sanduhr', 'frist zeit', 'Hourglass', 'deadline time'],
  ['calendar', 'Kalender', 'datum termin', 'Calendar', 'date appointment'],
  ['calendar-days', 'Termine', 'kalender datum', 'Dates', 'calendar schedule'],
  ['calendar-check', 'Termin bestätigt', 'kalender', 'Booked', 'calendar confirmed'],
  ['calendar-clock', 'Terminzeit', 'kalender uhr', 'Appointment time', 'calendar clock'],
  ['globe', 'Website', 'internet welt', 'Website', 'internet world'],
  ['link', 'Link', 'verknüpfung', 'Link', 'url'],
  ['qr-code', 'QR-Code', 'scan', 'QR code', 'scan'],
  ['building-2', 'Gebäude', 'büro firma', 'Building', 'office company'],
  ['building', 'Haus', 'büro wohnung', 'House', 'office apartment'],
  ['house', 'Wohnhaus', 'zuhause immobilie', 'Home', 'house property'],
  ['key-round', 'Schlüssel', 'wohnung zugang', 'Key', 'access'],
  ['door-open', 'Tür', 'eingang geöffnet', 'Door', 'entrance open'],
  ['store', 'Geschäft', 'laden firma', 'Shop', 'store business'],
  ['factory', 'Betrieb', 'unternehmen firma', 'Factory', 'company'],
  ['warehouse', 'Lager', 'firma', 'Warehouse', 'storage'],
  ['briefcase-business', 'Aktentasche', 'arbeit beruf job', 'Briefcase', 'work job'],
  ['file-text', 'Dokument', 'unterlagen vertrag', 'Document', 'file contract'],
  ['files', 'Unterlagen', 'dokumente', 'Files', 'documents'],
  ['file-pen-line', 'Vertrag', 'unterschrift dokument', 'Contract', 'signature document'],
  ['file-check', 'Geprüftes Dokument', 'unterlagen', 'Checked document', 'file'],
  ['folder-open', 'Ordner', 'ablage', 'Folder', 'files'],
  ['clipboard-list', 'Liste', 'checkliste', 'List', 'checklist'],
  ['clipboard-check', 'Abgehakt', 'checkliste erledigt', 'Done', 'checklist complete'],
  ['list-checks', 'Checkliste', 'liste aufgaben', 'Checklist', 'list tasks'],
  ['check', 'Haken', 'ok erledigt', 'Check', 'ok done'],
  ['circle-check', 'Haken im Kreis', 'ok erledigt', 'Check in circle', 'ok done'],
  ['circle-x', 'Kreuz im Kreis', 'nein', 'Cross in circle', 'no'],
  ['x', 'Kreuz', 'schließen nein', 'Cross', 'close no'],
  ['plus', 'Plus', 'hinzu', 'Plus', 'add'],
  ['minus', 'Minus', 'weniger', 'Minus', 'less'],
  ['info', 'Information', 'hinweis', 'Information', 'note'],
  ['circle-alert', 'Achtung', 'hinweis warnung', 'Attention', 'note warning'],
  ['triangle-alert', 'Warnung', 'achtung gefahr', 'Warning', 'caution danger'],
  ['circle-question-mark', 'Frage', 'hilfe', 'Question', 'help'],
  ['lightbulb', 'Tipp', 'idee hinweis', 'Tip', 'idea'],
  ['shield-check', 'Schutz', 'sicherheit datenschutz', 'Protection', 'security privacy'],
  ['lock', 'Schloss', 'vertraulich datenschutz', 'Lock', 'private secure'],
  ['eye', 'Auge', 'sehen', 'Eye', 'see view'],
  ['user', 'Person', 'kunde', 'Person', 'customer user'],
  ['user-round', 'Person rund', 'kunde', 'Person round', 'customer'],
  ['users', 'Personen', 'team gruppe', 'People', 'team group'],
  ['users-round', 'Gruppe', 'team', 'Group', 'team'],
  ['contact', 'Kontakt', 'visitenkarte', 'Contact', 'business card'],
  ['id-card', 'Ausweis', 'karte mitglied', 'ID card', 'member card'],
  ['heart', 'Herz', 'liebe familie', 'Heart', 'love family'],
  ['heart-handshake', 'Unterstützung', 'hilfe', 'Support', 'help care'],
  ['handshake', 'Handschlag', 'einigung partner', 'Handshake', 'agreement partner'],
  ['baby', 'Kind', 'familie', 'Baby', 'child family'],
  ['car', 'Auto', 'verkehr', 'Car', 'traffic'],
  ['car-front', 'Auto vorne', 'verkehr', 'Car front', 'traffic'],
  ['bike', 'Fahrrad', 'verkehr', 'Bicycle', 'bike'],
  ['bus', 'Bus', 'anfahrt öpnv', 'Bus', 'public transport'],
  ['train-front', 'Zug', 'bahn anfahrt', 'Train', 'rail'],
  ['square-parking', 'Parkplatz', 'parken anfahrt', 'Parking', 'car park'],
  ['accessibility', 'Barrierefrei', 'rollstuhl', 'Accessible', 'wheelchair'],
  ['truck', 'Lieferung', 'versand transport', 'Delivery', 'shipping transport'],
  ['plane', 'Flugzeug', 'reise', 'Plane', 'travel'],
  ['camera', 'Kamera', 'foto', 'Camera', 'photo'],
  ['image', 'Bild', 'foto', 'Image', 'photo picture'],
  ['euro', 'Euro', 'preis geld', 'Euro', 'price money'],
  ['banknote', 'Geldschein', 'preis bezahlen', 'Banknote', 'price pay'],
  ['receipt', 'Rechnung', 'beleg kosten', 'Receipt', 'invoice cost'],
  ['calculator', 'Rechner', 'kosten', 'Calculator', 'cost'],
  ['credit-card', 'Karte', 'bezahlen kartenzahlung', 'Card', 'pay payment'],
  ['wallet', 'Geldbörse', 'geld', 'Wallet', 'money'],
  ['percent', 'Prozent', 'rabatt angebot', 'Percent', 'discount offer'],
  ['tag', 'Preisschild', 'preis angebot', 'Price tag', 'price offer'],
  ['gift', 'Geschenk', 'gutschein', 'Gift', 'voucher present'],
  ['ticket', 'Ticket', 'eintritt gutschein', 'Ticket', 'admission voucher'],
  ['shopping-bag', 'Einkaufstasche', 'shop kaufen', 'Shopping bag', 'shop buy'],
  ['shopping-cart', 'Warenkorb', 'shop', 'Shopping cart', 'shop'],
  ['hammer', 'Hammer', 'handwerk bau', 'Hammer', 'craft build'],
  ['wrench', 'Schraubenschlüssel', 'werkstatt service', 'Wrench', 'repair service'],
  ['hard-hat', 'Bauhelm', 'bau baustelle', 'Hard hat', 'construction'],
  ['ruler', 'Lineal', 'maß planung', 'Ruler', 'measure plan'],
  ['paintbrush', 'Pinsel', 'malen gestaltung', 'Paintbrush', 'paint design'],
  ['palette', 'Farbpalette', 'kunst gestaltung', 'Palette', 'art design'],
  ['scissors', 'Schere', 'friseur schneiden', 'Scissors', 'hair cut'],
  ['sparkles', 'Funkeln', 'neu glanz', 'Sparkles', 'new shine'],
  ['graduation-cap', 'Ausbildung', 'studium lernen', 'Training', 'education study'],
  ['book-open', 'Buch', 'lesen wissen', 'Book', 'read knowledge'],
  ['newspaper', 'Zeitung', 'aktuelles news', 'Newspaper', 'news'],
  ['presentation', 'Vortrag', 'veranstaltung', 'Presentation', 'talk event'],
  ['mic', 'Mikrofon', 'vortrag rede', 'Microphone', 'talk speech'],
  ['megaphone', 'Ankündigung', 'aushang werbung', 'Announcement', 'notice promotion'],
  ['music', 'Musik', 'konzert', 'Music', 'concert'],
  ['party-popper', 'Feier', 'fest jubiläum', 'Celebration', 'party anniversary'],
  ['coffee', 'Kaffee', 'pause café', 'Coffee', 'break cafe'],
  ['utensils', 'Besteck', 'essen restaurant', 'Cutlery', 'food restaurant'],
  ['wine', 'Wein', 'getränk', 'Wine', 'drink'],
  ['cake', 'Kuchen', 'geburtstag', 'Cake', 'birthday'],
  ['dumbbell', 'Hantel', 'sport training', 'Dumbbell', 'sport fitness'],
  ['heart-pulse', 'Gesundheit', 'puls medizin', 'Health', 'pulse medical'],
  ['stethoscope', 'Stethoskop', 'arzt praxis', 'Stethoscope', 'doctor practice'],
  ['flower-2', 'Blume', 'natur garten', 'Flower', 'nature garden'],
  ['leaf', 'Blatt', 'natur nachhaltig', 'Leaf', 'nature sustainable'],
  ['tree-pine', 'Tanne', 'weihnachten natur', 'Pine tree', 'christmas nature'],
  ['sun', 'Sonne', 'sommer urlaub', 'Sun', 'summer holiday'],
  ['snowflake', 'Schneeflocke', 'winter', 'Snowflake', 'winter'],
  ['star', 'Stern', 'hervorheben bewertung', 'Star', 'highlight rating'],
  ['award', 'Auszeichnung', 'preis qualität', 'Award', 'prize quality'],
  ['badge-check', 'Geprüft', 'zertifiziert', 'Verified', 'certified'],
  ['thumbs-up', 'Daumen hoch', 'gut empfehlung', 'Thumbs up', 'good recommend'],
  ['flag', 'Fahne', 'ziel', 'Flag', 'goal'],
  ['target', 'Ziel', 'zielscheibe fokus', 'Target', 'goal focus'],
  ['rocket', 'Rakete', 'start wachstum', 'Rocket', 'launch growth'],
  ['trending-up', 'Wachstum', 'steigend erfolg', 'Growth', 'rising'],
  ['laptop', 'Laptop', 'online computer', 'Laptop', 'online computer'],
  ['monitor', 'Bildschirm', 'online', 'Monitor', 'screen online'],
  ['video', 'Video', 'online film', 'Video', 'online film'],
  ['wifi', 'WLAN', 'internet', 'Wi-Fi', 'internet'],
  ['arrow-right', 'Pfeil rechts', 'weiter', 'Arrow right', 'next'],
  ['arrow-down', 'Pfeil unten', 'weiter', 'Arrow down', 'next'],
  ['arrow-up-right', 'Pfeil schräg', 'link', 'Arrow up right', 'link'],
  ['chevron-right', 'Winkel rechts', 'weiter', 'Chevron right', 'next'],
  ['circle', 'Kreis', 'form', 'Circle', 'shape'],
  ['square', 'Quadrat', 'form', 'Square', 'shape'],
  ['quote', 'Zitat', 'anführungszeichen', 'Quote', 'quotation marks'],
  ['instagram', 'Instagram', 'social', 'Instagram', 'social'],
];

const n = value => String(Math.round(Number(value) * 1000) / 1000);
function toPath([tag, attributes]) {
  const a = attributes;
  switch (tag) {
    case 'path':
      return a.d;
    case 'line':
      return `M${n(a.x1)} ${n(a.y1)}L${n(a.x2)} ${n(a.y2)}`;
    case 'polyline':
    case 'polygon': {
      const points = a.points
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      let d = '';
      for (let i = 0; i < points.length; i += 2) d += `${i ? 'L' : 'M'}${n(points[i])} ${n(points[i + 1])}`;
      return tag === 'polygon' ? d + 'Z' : d;
    }
    case 'circle':
    case 'ellipse': {
      const cx = Number(a.cx),
        cy = Number(a.cy),
        rx = Number(a.r ?? a.rx),
        ry = Number(a.r ?? a.ry);
      return `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
    }
    case 'rect': {
      const x = Number(a.x ?? 0),
        y = Number(a.y ?? 0),
        w = Number(a.width),
        h = Number(a.height);
      const r = Math.min(Number(a.rx ?? a.ry ?? 0), w / 2, h / 2);
      if (!r) return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`;
      return `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`;
    }
    default:
      throw new Error(`Unsupported element ${tag}`);
  }
}

const directory = path.resolve('node_modules/lucide-react/dist/esm/icons');
const catalog = [];
for (const [name, label, keywords, labelEn, keywordsEn] of icons) {
  let source;
  try {
    source = await readFile(path.join(directory, `${name}.js`), 'utf8');
  } catch {
    console.warn(`missing icon ${name}`);
    continue;
  }
  const match = /const __iconNode = (\[[\s\S]*?\]);\n/.exec(source);
  if (!match) {
    console.warn(`no node for ${name}`);
    continue;
  }
  const node = Function(`return ${match[1]}`)();
  catalog.push({ name, label, keywords, labelEn, keywordsEn, paths: node.map(toPath) });
}
const version = JSON.parse(await readFile('node_modules/lucide-react/package.json', 'utf8')).version;
await writeFile(
  'src/lib/flyers/icon-catalog.json',
  JSON.stringify({ source: `lucide-react ${version} (ISC licence)`, icons: catalog }) + '\n',
);
console.log(`${catalog.length} icons written`);
