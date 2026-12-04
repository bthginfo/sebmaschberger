/* Help centre: floating "?" button, one help page per area with a small map of the screen, and "Show me" tours that spotlight the real controls. */
const HELP = { tour: null, step: 0, onKey: null, section: 'start' };

function buildHelpFab() {
  $('.kn-helpfab')?.remove();
  const label = T('Shortcuts & Hilfe', 'Shortcuts & help');
  document.body.insertAdjacentHTML('beforeend', `<button type="button" class="kn-helpfab" data-ui title="${esc(label)} (?)" aria-label="${esc(label)}">${icon('help')}<span>${esc(T('Hilfe', 'Help'))}</span></button>`);
  $('.kn-helpfab').addEventListener('click', () => openHelp());
}

const kbd = (...keys) => keys.map(key => `<kbd>${esc(key)}</kbd>`).join('+');

/** Content per area; built on opening so language and online/offline fit. Texts are authored HTML (only kbd/b markup). */
function helpSections() {
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : T('Strg', 'Ctrl');
  const online = serverMode();
  const firstVisible = selector => () => $$(selector).find(helpVisible);
  return [
    {
      id: 'start',
      icon: 'help',
      title: T('Erste Schritte', 'Getting started'),
      lead: T('Präsentation und Editor in einem: ansehen, bearbeiten und speichern – alles in diesem Fenster.', 'Presentation and editor in one: view, edit and save – all in this window.'),
      scene: ['view', 'ctrl fab'],
      steps: [
        T(`<b>Ansehen:</b> ${kbd('→')} oder ${kbd('Leertaste')} blättert weiter, ${kbd('←')} zurück.`, `<b>View:</b> ${kbd('→')} or ${kbd('Space')} moves on, ${kbd('←')} goes back.`),
        T(`<b>Bearbeiten:</b> ${kbd('E')} oder der Stift unten rechts. „Fertig“ führt zurück.`, `<b>Edit:</b> ${kbd('E')} or the pencil bottom right. “Done” takes you back.`),
        online
          ? T('<b>Speichern:</b> passiert online automatisch.', '<b>Save:</b> happens automatically online.')
          : T(`<b>Speichern:</b> ${kbd(MOD, 'S')} speichert alles in dieselbe HTML-Datei, ${kbd(MOD, 'Shift', 'S')} legt eine Kopie an.`, `<b>Save:</b> ${kbd(MOD, 'S')} saves everything into the same HTML file, ${kbd(MOD, 'Shift', 'S')} makes a copy.`),
        T(`<b>Hilfe:</b> das ? unten rechts oder die Taste ${kbd('?')}.`, `<b>Help:</b> the ? bottom right or the ${kbd('?')} key.`),
      ],
      tour: [
        { mode: 'view', sel: '[data-act="edit"]', text: T(`Hier – oder mit ${kbd('E')} – geht es ins Bearbeiten.`, `Here – or with ${kbd('E')} – you start editing.`) },
        { mode: 'view', sel: '[data-act="overview"]', text: T(`Alle Folien auf einen Blick (${kbd('O')}).`, `All slides at a glance (${kbd('O')}).`) },
        { mode: 'view', sel: '[data-act="menu"]', text: T('Menü: PDF, PowerPoint, Download, PowerPoint-Import und mehr.', 'Menu: PDF, PowerPoint, download, PowerPoint import and more.') },
        { mode: 'view', sel: '.kn-helpfab', text: T('Diese Hilfe ist hier jederzeit erreichbar.', 'You find this help here any time.') },
      ],
    },
    {
      id: 'present',
      icon: 'play',
      title: T('Präsentieren', 'Presenting'),
      lead: T('Alles, was vor Publikum gebraucht wird – mit Tastatur oder Presenter-Fernbedienung.', 'Everything you need in front of an audience – keyboard or presenter remote.'),
      scene: ['view', 'ctrl'],
      steps: [
        T(`${kbd('→')} ${kbd('Leertaste')} ${kbd('Bild↓')} weiter, ${kbd('←')} zurück – Fernbedienungen funktionieren genauso.`, `${kbd('→')} ${kbd('Space')} ${kbd('PgDn')} next, ${kbd('←')} back – remotes work the same way.`),
        T(`${kbd('F')} Vollbild: Seitenleiste und Knöpfe verschwinden. ${kbd('Esc')} beendet es.`, `${kbd('F')} full screen: sidebar and buttons disappear. ${kbd('Esc')} ends it.`),
        T(`${kbd('N')} Referentenansicht im zweiten Fenster: Notizen, nächste Folie, Timer. Das Fenster auf den Laptop ziehen, die Folien laufen auf dem Beamer.`, `${kbd('N')} presenter view in a second window: notes, next slide, timer. Drag it to the laptop, the slides run on the projector.`),
        T(`${kbd('A')} spielt von selbst ab (Tempo nach Textmenge), ${kbd('R')} wiederholt endlos – gut für Messe-Bildschirme.`, `${kbd('A')} plays by itself (pace by amount of text), ${kbd('R')} loops – good for booth screens.`),
        T(`${kbd('O')} Übersicht, ${kbd('B')} / ${kbd('W')} schwarzer bzw. weißer Bildschirm, ${kbd('L')} Sprache wechseln.`, `${kbd('O')} overview, ${kbd('B')} / ${kbd('W')} black or white screen, ${kbd('L')} switch language.`),
        T(`${kbd(MOD, 'P')} macht ein PDF – jede Folie eine Seite. Menü → „Als PowerPoint exportieren“ erzeugt eine bearbeitbare .pptx mit Animationen und Notizen.`, `${kbd(MOD, 'P')} makes a PDF – one page per slide. Menu → “Export as PowerPoint” creates an editable .pptx with animations and notes.`),
      ],
      tour: [
        { mode: 'view', sel: '[data-act="auto"]', text: T(`Automatisch abspielen (${kbd('A')}).`, `Play automatically (${kbd('A')}).`) },
        { mode: 'view', sel: '[data-act="fullscreen"]', text: T(`Vollbild (${kbd('F')}) – zum Präsentieren.`, `Full screen (${kbd('F')}) – for presenting.`) },
        { mode: 'view', sel: '[data-act="presenter"]', text: T(`Referentenansicht mit Notizen und Timer (${kbd('N')}).`, `Presenter view with notes and timer (${kbd('N')}).`) },
        { mode: 'view', sel: '[data-act="overview"]', text: T(`Übersicht aller Folien (${kbd('O')}).`, `Overview of all slides (${kbd('O')}).`) },
        { mode: 'view', sel: '[data-act="menu"]', text: T('Menü: PDF, PowerPoint, Download und Hilfe.', 'Menu: PDF, PowerPoint, download and help.') },
      ],
    },
    {
      id: 'edit',
      icon: 'edit',
      title: T('Bearbeiten', 'Editing'),
      lead: T('Die Werkzeugleiste oben – von links nach rechts.', 'The toolbar at the top – from left to right.'),
      scene: ['edit', 'mode add'],
      steps: [
        T('<b>Einfach</b>: Texte anklicken und tippen. <b>Erweitert</b>: Elemente verschieben, skalieren, färben und animieren.', '<b>Simple</b>: click text and type. <b>Advanced</b>: move, scale, colour and animate elements.'),
        T('<b>+ Folie</b> öffnet die Bibliothek mit fertigen Folien, <b>+ Element</b> setzt Formen, Diagramme und Icons auf die Folie.', '<b>+ Slide</b> opens the library of ready slides, <b>+ Element</b> puts shapes, charts and icons on the slide.'),
        T('Der Layout-Knopf ordnet die Folie neu an – der Inhalt bleibt.', 'The layout button rearranges the slide – the content stays.'),
        T(`Text, Rechteck, Kreis, Linie, Pfeil: Werkzeug wählen und auf der Folie aufziehen (${kbd('Shift')} = gerade bzw. quadratisch).`, `Text, rectangle, circle, line, arrow: pick a tool and drag on the slide (${kbd('Shift')} = straight or square).`),
        T('„Schrittweise / Alles auf einmal“ bestimmt, wie die Folie aufbaut; die Uhr stellt den Auto-Modus ein.', '“Step by step / All at once” sets how the slide builds; the clock sets up auto-play.'),
        T(`„Layout prüfen“ findet Text, der übersteht oder sich überlagert. ${kbd(MOD, 'Z')} macht rückgängig.`, `“Check layout” finds text that overflows or overlaps. ${kbd(MOD, 'Z')} undoes.`),
      ],
      tour: [
        { mode: 'edit', sel: '.kn-tool-mode', text: T('Einfach oder Erweitert – zwei Arten zu bearbeiten.', 'Simple or Advanced – two ways to edit.') },
        { mode: 'edit', sel: '[data-t="add"]', text: T('Neue Folie aus der Bibliothek.', 'New slide from the library.') },
        { mode: 'edit', sel: '[data-t="elements"]', text: T('Formen, Diagramme und Icons auf die Folie setzen.', 'Put shapes, charts and icons on the slide.') },
        { mode: 'edit', sel: '[data-t="layout"]', text: T('Layout der Folie wechseln – der Inhalt bleibt.', 'Change the slide layout – the content stays.') },
        { mode: 'edit', sel: () => $('.kn-toolbar [data-draw]')?.closest('.kn-tool-group'), text: T('Text und Formen direkt auf der Folie aufziehen.', 'Drag text and shapes right onto the slide.') },
        { mode: 'edit', sel: '[data-t="build"]', text: T('Wie die Folie aufbaut: Schritt für Schritt oder alles auf einmal.', 'How the slide builds: step by step or all at once.') },
        { mode: 'edit', sel: '[data-t="check"]', text: T('Layout prüfen: findet Überstände und Überlagerungen.', 'Check layout: finds overflow and overlaps.') },
        { mode: 'edit', sel: '[data-t="done"]', text: T('Fertig – zurück zum Ansehen.', 'Done – back to viewing.') },
      ],
    },
    {
      id: 'text',
      icon: 'text',
      title: T('Texte', 'Text'),
      lead: T('Texte ändern Sie direkt auf der Folie – wie in PowerPoint.', 'You change text right on the slide – like in PowerPoint.'),
      scene: ['edit', 'text'],
      steps: [
        T('Text anklicken und lostippen – der Cursor sitzt dort, wo Sie klicken.', 'Click text and type – the cursor sits where you click.'),
        T('Darüber erscheint die Formatleiste: fett, kursiv, Akzentfarbe, Marker, Aufzählung, Nummerierung.', 'The format bar appears above: bold, italic, accent colour, highlight, bullets, numbering.'),
        T(`${kbd('Enter')} macht in Absätzen eine neue Zeile und beendet Titel. ${kbd('Shift', 'Enter')} bricht überall um.`, `${kbd('Enter')} adds a line in paragraphs and finishes titles. ${kbd('Shift', 'Enter')} breaks the line anywhere.`),
        T(`${kbd('Esc')} oder ein Klick daneben = fertig, der Text bleibt. ${kbd(MOD, 'Z')} holt den alten zurück.`, `${kbd('Esc')} or a click elsewhere = done, the text stays. ${kbd(MOD, 'Z')} brings back the old one.`),
        T('Sprechernotizen stehen unter der Folie – sie erscheinen in der Referentenansicht.', 'Write speaker notes below the slide – they show in the presenter view.'),
        T(`Zweisprachig: mit ${kbd('L')} umschalten und die Übersetzung direkt auf der Folie tippen.`, `Bilingual: switch with ${kbd('L')} and type the translation right on the slide.`),
      ],
      keys: [
        [kbd(MOD, 'B'), T('Fett', 'Bold')],
        [kbd(MOD, 'I'), T('Kursiv', 'Italic')],
        [kbd(MOD, 'Shift', '8'), T('Aufzählung', 'Bullets')],
        [kbd(MOD, 'Shift', '7'), T('Nummerierung', 'Numbering')],
      ],
      tour: [
        { mode: 'edit', sel: firstVisible('.kn-slide.is-current [data-f]:not([data-empty]), .kn-slide.is-current [data-k]:not(img, video)'), text: T('Text anklicken und tippen.', 'Click text and type.') },
        { mode: 'edit', sel: '.kn-notes-drawer', text: T('Sprechernotizen für die Referentenansicht.', 'Speaker notes for the presenter view.') },
      ],
    },
    {
      id: 'media',
      icon: 'image',
      title: T('Bilder & Video', 'Images & video'),
      lead: T('Bilder und Videos einfach auf die Folie ziehen.', 'Simply drag images and videos onto the slide.'),
      scene: ['edit', 'img'],
      steps: [
        T('Bild oder Video (MP4, WebM, MOV) aus dem Explorer auf den Bildplatz ziehen – oder den Bildplatz anklicken und die Datei wählen.', 'Drag an image or video (MP4, WebM, MOV) from Explorer onto the image slot – or click the slot and pick the file.'),
        T('Über einem Bild erscheinen „Bild/Video ersetzen“ und der Papierkorb.', 'Hover an image to see “Replace image/video” and the bin.'),
        T('Videos laufen beim Präsentieren stumm in Schleife. Mit Ton: <b>sound: yes</b>, mit Steuerleiste: <b>controls: yes</b> im Skript der Folie.', 'Videos play muted in a loop while presenting. With sound: <b>sound: yes</b>, with controls: <b>controls: yes</b> in the slide script.'),
        T('Kein Bildplatz auf der Folie? <b>+ Folie</b> → z. B. „Bild + Text“, „Vollbild-Foto“ oder ein Geräte-Mockup.', 'No image slot on the slide? <b>+ Slide</b> → e.g. “Image + text”, “Full-bleed photo” or a device mockup.'),
        online
          ? T('Online passen Videos bis etwa 3,5 MB; größere als HTML-Datei herunterladen.', 'Online, videos up to about 3.5 MB fit; download bigger ones as an HTML file.')
          : T('Bilder und Videos stecken danach in der Datei – große Videos machen sie entsprechend groß.', 'Images and videos are stored in the file – big videos make it just as big.'),
      ],
      tour: [
        {
          mode: 'edit',
          sel: () => firstVisible('.kn-slide.is-current [data-img], .kn-slide.is-current img[data-k], .kn-slide.is-current video[data-k]')() || $('[data-t="add"]'),
          text: () => ($$('.kn-slide.is-current [data-img], .kn-slide.is-current img[data-k], .kn-slide.is-current video[data-k]').some(helpVisible) ? T('Bild oder Video hierher ziehen – oder anklicken.', 'Drag an image or video here – or click.') : T('Diese Folie hat keinen Bildplatz: über <b>+ Folie</b> z. B. „Bild + Text“ einfügen.', 'This slide has no image slot: add e.g. “Image + text” via <b>+ Slide</b>.')),
        },
      ],
    },
    {
      id: 'slides',
      icon: 'layers',
      title: T('Folien & Seitenleiste', 'Slides & sidebar'),
      lead: T('Links stehen alle Folien – wie in PowerPoint.', 'All slides are on the left – like in PowerPoint.'),
      scene: ['edit', 'side'],
      steps: [
        T(`Klick öffnet eine Folie. Zum Umsortieren eine Folie mit der Maus an die neue Stelle ziehen – eine blaue Linie zeigt, wo sie landet; am Rand scrollt die Liste mit, ${kbd('Esc')} bricht ab.`, `Click opens a slide. To reorder, drag a slide to its new place – a blue line shows where it lands; the list scrolls at the edge, ${kbd('Esc')} cancels.`),
        T(`${kbd('Alt', '↑')} / ${kbd('Alt', '↓')} schiebt die aktuelle Folie eine Stelle nach vorne oder hinten.`, `${kbd('Alt', '↑')} / ${kbd('Alt', '↓')} moves the current slide one place up or down.`),
        T(`Dunkel oder hell: Sonne/Mond oben in der Seitenleiste stellt die ganze Präsentation um, der kleine Knopf an jeder Folie nur diese eine; der Knopf in der Werkzeugleiste zeigt beides zur Auswahl. ${kbd('D')} = Präsentation, ${kbd('Shift', 'D')} = aktuelle Folie.`, `Dark or light: sun/moon at the top of the sidebar switches the whole presentation, the small button on each slide only that one; the toolbar button offers both. ${kbd('D')} = presentation, ${kbd('Shift', 'D')} = current slide.`),
        T(`Das Auge blendet eine Folie beim Präsentieren aus – sie bleibt in der Datei (${kbd('H')} im Bearbeiten-Modus).`, `The eye hides a slide while presenting – it stays in the file (${kbd('H')} in edit mode).`),
        T('Der Knopf oben klappt die Leiste ein und aus; im Vollbild und in der Referentenansicht verschwindet sie.', 'The button at the top collapses the sidebar; in full screen and presenter view it disappears.'),
        T('In der Werkzeugleiste: duplizieren, nach vorne oder hinten schieben, löschen.', 'In the toolbar: duplicate, move forward or back, delete.'),
        T('Folien mit Klick-Schritten zeigen beim Bearbeiten oben „Klick-Schritt 2 von 3“ – frühere Schritte machen verdeckte Texte erreichbar.', 'Slides with click steps show “Click step 2 of 3” at the top while editing – earlier steps reach text that is covered later.'),
      ],
      tour: [
        { mode: 'edit', sel: '.kn-sidebar || .kn-sb-open', text: T('Alle Folien: Klick öffnet, Ziehen sortiert um.', 'All slides: click opens, drag reorders.') },
        { mode: 'edit', sel: firstVisible('.kn-sb-eye'), text: T('Das Auge blendet die Folie beim Präsentieren aus.', 'The eye hides the slide while presenting.') },
        { mode: 'edit', sel: '.kn-sb-modes || [data-t="mode"]', text: T('Dunkel oder hell für die ganze Präsentation – einzelne Folien über den kleinen Knopf an der Folie.', 'Dark or light for the whole presentation – single slides via the small button on the slide.') },
        { mode: 'edit', sel: '.kn-sidebar [data-sb="toggle"] || .kn-sb-open', text: T('Seitenleiste ein- und ausklappen.', 'Collapse or expand the sidebar.') },
        { mode: 'edit', sel: '[data-t="dup"]', text: T('Folie duplizieren; daneben verschieben und löschen.', 'Duplicate the slide; next to it move and delete.') },
      ],
    },
    {
      id: 'advanced',
      icon: 'tune',
      title: T('Modus „Erweitert“', 'Advanced mode'),
      lead: T('Freies Gestalten: alles verschieben, skalieren, drehen, färben und animieren.', 'Free design: move, scale, rotate, colour and animate everything.'),
      scene: ['edit', 'sel'],
      steps: [
        T('Oben links auf „Erweitert“ umschalten.', 'Switch to “Advanced” at the top left.'),
        T('Klick wählt ein Element, Ziehen verschiebt es, der Punkt unten rechts skaliert, der Griff oben dreht.', 'Click selects an element, drag moves it, the dot bottom right scales, the top handle rotates.'),
        T(`Doppelklick auf einen Text bearbeitet ihn – oder einfach lostippen, wenn er gewählt ist (${kbd('Enter')} / ${kbd('F2')}).`, `Double-click text to edit it – or just type when it is selected (${kbd('Enter')} / ${kbd('F2')}).`),
        T('Doppelklick neben den Text geht eine Ebene tiefer, z. B. zur Zeile einer Tabelle oder Karte einer Liste.', 'Double-click beside the text goes one level deeper, e.g. to a table row or a list card.'),
        T(`${kbd('Shift')}+Klick oder ein Rahmen mit ${kbd('Alt')} wählt mehrere; ${kbd(MOD, 'G')} gruppiert.`, `${kbd('Shift')}+click or a frame with ${kbd('Alt')} selects several; ${kbd(MOD, 'G')} groups.`),
        T('Rechts im Panel: Farbe, Größe, Rahmen und Animation des gewählten Elements.', 'The panel on the right: colour, size, border and animation of the selection.'),
      ],
      keys: [
        [`${kbd('←')} ${kbd('→')} ${kbd('↑')} ${kbd('↓')}`, T('Verschieben (mit Shift in großen Schritten)', 'Move (with Shift in big steps)')],
        [`${kbd('+')} / ${kbd('−')}`, T('Größer / kleiner', 'Bigger / smaller')],
        [kbd(MOD, 'D'), T('Duplizieren', 'Duplicate')],
        [kbd('Entf'), T('Element ausblenden / löschen', 'Hide / delete element')],
        [`${kbd(MOD, 'G')} / ${kbd(MOD, 'Shift', 'G')}`, T('Gruppieren / Gruppe lösen', 'Group / ungroup')],
        [kbd('Esc'), T('Auswahl aufheben', 'Clear selection')],
      ],
      tour: [{ mode: 'edit', sel: '[data-t="advanced"]', text: T('Hier auf „Erweitert“ umschalten.', 'Switch to “Advanced” here.') }],
    },
    {
      id: 'save',
      icon: 'save',
      title: T('Speichern & Teilen', 'Saving & sharing'),
      lead: online ? T('Online speichert das Studio von selbst.', 'Online the studio saves by itself.') : T('Die ganze Präsentation steckt in einer HTML-Datei.', 'The whole presentation lives in one HTML file.'),
      scene: ['edit', 'save'],
      steps: online
        ? [
            T('Jede Änderung wird automatisch gespeichert – oben steht „Gespeichert“.', 'Every change is saved automatically – it says “Saved” at the top.'),
            T('„Link“ kopiert den Bearbeiten-Link für Kolleg:innen; im Menü gibt es einen Link nur zum Ansehen.', '“Link” copies the edit link for colleagues; the menu has a view-only link.'),
            T('Der Download-Pfeil lädt die Präsentation als HTML-Datei – sie läuft offline per Doppelklick.', 'The download arrow saves the presentation as an HTML file – it runs offline with a double-click.'),
            T(`${kbd(MOD, 'P')} oder Menü → PDF. Menü → „Als PowerPoint exportieren“ erzeugt eine bearbeitbare .pptx mit dem Master der Marke. Menü → PowerPoint importieren übernimmt bestehende Folien.`, `${kbd(MOD, 'P')} or menu → PDF. Menu → “Export as PowerPoint” creates an editable .pptx on the master of the brand. Menu → Import PowerPoint takes over existing slides.`),
          ]
        : [
            T(`<b>Speichern</b> (${kbd(MOD, 'S')}) schreibt die ganze Präsentation in dieselbe HTML-Datei – auch nach einem Neustart des Browsers. Nur beim allerersten Mal fragt der Browser nach dem Ort (der Dateiname ist schon eingetragen) oder kurz, ob die Seite die Datei bearbeiten darf.`, `<b>Save</b> (${kbd(MOD, 'S')}) writes the whole presentation into the same HTML file – even after a browser restart. Only the very first time does the browser ask where (the file name is already filled in) or briefly whether the page may edit the file.`),
            T(`<b>Speichern unter</b> (${kbd(MOD, 'Shift', 'S')}) legt eine Kopie an einem neuen Ort oder unter neuem Namen an; danach wird in diese Kopie gespeichert. „Fertig“ beendet nur das Bearbeiten – gespeichert ist erst mit „Speichern“.`, `<b>Save as</b> (${kbd(MOD, 'Shift', 'S')}) creates a copy in a new place or under a new name; after that you save into the copy. “Done” only ends editing – nothing is saved until you click “Save”.`),
            T('Jede Datei öffnet sich per Doppelklick in Edge oder Chrome – auch offline.', 'Every file opens with a double-click in Edge or Chrome – offline too.'),
            T(`${kbd(MOD, 'P')} oder Menü → PDF.`, `${kbd(MOD, 'P')} or menu → PDF.`),
            T('Menü → „Als PowerPoint exportieren“: jede Folie wird aus echten PowerPoint-Objekten nachgebaut – Texte, Formen, Bilder, Animationen und Notizen bleiben bearbeitbar, auf dem Master der Marke (Farben, Schriften, Logo), mit eingebetteter Schrift. Ohne KI, ohne Internet.', 'Menu → “Export as PowerPoint”: every slide is rebuilt from real PowerPoint objects – texts, shapes, pictures, animations and notes stay editable, on the master of the brand (colours, fonts, logo), with the font embedded. No AI, no internet.'),
            T('Menü → PowerPoint importieren übernimmt bestehende Folien und schlägt je Folie ein Layout vor.', 'Menu → Import PowerPoint takes over existing slides and suggests a layout per slide.'),
          ],
      tour: online
        ? [
            { mode: 'edit', sel: '.kn-save-state', text: T('Hier steht, ob alles gespeichert ist.', 'Shows whether everything is saved.') },
            { mode: 'edit', sel: '[data-t="copylink"]', text: T('Bearbeiten-Link kopieren und teilen.', 'Copy and share the edit link.') },
            { mode: 'edit', sel: '[data-t="download"]', text: T('Als HTML-Datei herunterladen.', 'Download as an HTML file.') },
          ]
        : [
            { mode: 'edit', sel: '[data-t="save"]', text: T(`Speichern: Klick zeigt beide Wege – in dieselbe Datei (${kbd(MOD, 'S')}) oder Speichern unter (${kbd(MOD, 'Shift', 'S')}).`, `Save: click shows both ways – into the same file (${kbd(MOD, 'S')}) or save as (${kbd(MOD, 'Shift', 'S')}).`) },
          ],
    },
    {
      id: 'ai',
      icon: 'sparkle',
      title: T('Mit KI', 'With AI'),
      lead: T('Präsentationen von einer KI schreiben oder überarbeiten lassen – mit jeder KI, auch ohne Datei-Upload.', 'Let an AI write or revise presentations – with any AI, even without uploading a file.'),
      scene: ['view', 'ctrl'],
      steps: [
        // Same order as the dialog: a connected AI (CMS only), copy and paste, a file for AIs that read files.
        ...(HOST.on && HOST.ai
          ? [T('<b>Verbundene KI:</b> Ist eine KI (Claude, ChatGPT, Gemini …) mit dem CMS verbunden, im Chat einfach schreiben, was sich ändern soll – die Änderungen erscheinen hier.', '<b>Connected AI:</b> with an AI (Claude, ChatGPT, Gemini …) connected to the CMS, simply say in the chat what should change – the changes appear here.')]
          : []),
        T('<b>Kopieren und Einfügen:</b> Menü → „Mit KI erstellen oder überarbeiten“: beschreiben, worum es geht, die Anleitung (kompakt oder vollständig) kopieren und in die KI einfügen.', '<b>Copy and paste:</b> menu → “Create or revise with AI”: describe what it is about, copy the guide (compact or complete) and paste it into the AI.'),
        T(`<b>Antwort einfügen:</b> die Antwort der KI kopieren und im Studio ${kbd(MOD, 'V')} drücken → „Präsentation ersetzen“ oder „Folien anhängen“. Kleine Formfehler verzeiht das Studio.`, `<b>Paste the answer:</b> copy the AI’s answer and press ${kbd(MOD, 'V')} in the studio → “Replace presentation” or “Append slides”. The studio forgives small format slips.`),
        // The file route: this file offline, a download online and in the CMS; share pages offer no download.
        ...(HOST.on && !(HOST.ai && HOST.ai.download)
          ? []
          : [
              HOST.on || online
                ? T(`<b>Datei anhängen:</b> KIs mit Datei-Upload bekommen die Offline-Datei (${HOST.on ? 'Herunterladen → Offline-Datei' : 'Menü → Als HTML-Datei herunterladen'}) im Chat, dazu eine Beschreibung, was gebraucht wird. Die Datei erklärt der KI alles selbst.`, `<b>Attach the file:</b> AIs that take files get the offline file (${HOST.on ? 'Download → offline file' : 'menu → Download as HTML file'}) in the chat, with a description of what is needed. The file explains everything to the AI.`)
                : T('<b>Datei anhängen:</b> In KIs mit Datei-Upload diese HTML-Datei in den Chat legen und beschreiben, was gebraucht wird. Die Datei erklärt der KI alles selbst.', '<b>Attach the file:</b> in AIs that take files, put this HTML file into the chat and describe what you need. The file explains everything to the AI.'),
              T('<b>Alte PowerPoint überführen:</b> die .pptx zusammen mit der Datei anhängen und schreiben „Überführe diese PowerPoint ins Keynote-Studio-Design“. Die KI baut die Story neu, wählt passende Vorlagen und übernimmt Zahlen, Notizen und Bilder.', '<b>Convert an old PowerPoint:</b> attach the .pptx together with the file and write “Convert this PowerPoint into the Keynote Studio design”. The AI rebuilds the story, picks fitting templates and carries over figures, notes and images.'),
            ]),
        T('Danach selbst verfeinern: Bilder hineinziehen, Texte anklicken, „Layout prüfen“.', 'Then refine it yourself: drag in images, click texts, “Check layout”.'),
      ],
      tour: [{ mode: 'view', sel: '[data-act="menu"]', text: T('Im Menü: „Mit KI erstellen oder überarbeiten“.', 'In the menu: “Create or revise with AI”.') }],
    },
    {
      id: 'keys',
      icon: 'grid',
      title: T('Tastenkürzel', 'Keyboard shortcuts'),
      lead: T('Alle Kürzel auf einen Blick.', 'All shortcuts at a glance.'),
      groups: [
        [T('Präsentieren', 'Presenting'), L('help.keys').filter(([key]) => !/Strg|Ctrl|^H$|^E$/.test(key)).map(([key, text]) => [key.split(' / ').map(part => kbd(...part.split('+'))).join(' / '), esc(text)])],
        [
          T('Bearbeiten', 'Editing'),
          [
            [kbd('E'), T('Bearbeiten an / aus', 'Edit on / off')],
            [kbd('H'), T('Folie beim Präsentieren ausblenden', 'Hide slide while presenting')],
            [`${kbd('Alt', '↑')} / ${kbd('Alt', '↓')}`, T('Folie verschieben', 'Move slide')],
            [`${kbd('D')} / ${kbd('Shift', 'D')}`, T('Dunkel/hell: Präsentation / diese Folie', 'Dark/light: presentation / this slide')],
            [kbd(MOD, 'S'), online ? T('Sofort speichern', 'Save now') : T('Speichern – in dieselbe Datei', 'Save – into the same file')],
            ...(online ? [] : [[kbd(MOD, 'Shift', 'S'), T('Speichern unter', 'Save as')]]),
            [kbd(MOD, 'P'), T('PDF', 'PDF')],
            [`${kbd(MOD, 'Z')} / ${kbd(MOD, 'Y')}`, T('Rückgängig / Wiederholen', 'Undo / redo')],
          ],
        ],
        [
          T('Text', 'Text'),
          [
            [kbd('Enter'), T('Neue Zeile in Absätzen, Titel fertig', 'New line in paragraphs, finishes titles')],
            [kbd('Shift', 'Enter'), T('Zeilenumbruch', 'Line break')],
            [kbd('Esc'), T('Fertig – der Text bleibt', 'Done – the text stays')],
            [`${kbd(MOD, 'B')} / ${kbd(MOD, 'I')}`, T('Fett / kursiv', 'Bold / italic')],
            [`${kbd(MOD, 'Shift', '8')} / ${kbd(MOD, 'Shift', '7')}`, T('Aufzählung / Nummerierung', 'Bullets / numbering')],
          ],
        ],
        [T('Modus „Erweitert“', 'Advanced mode'), null],
      ],
    },
  ];
}

/** Small map of the screen with the area in question lit up and a pointer on it. */
function helpScene([mode, focus]) {
  const keys = focus.split(' ');
  const on = name => (keys.includes(name) ? ' is-on' : '');
  const cur = name => (keys[0] === name ? '<i class="hs-cursor"></i>' : '');
  const edit = mode === 'edit';
  const bar = edit ? `<i class="hs-bar"><b class="hs-mode${on('mode')}">${cur('mode')}</b><b></b><b class="hs-add${on('add')}">${cur('add')}</b><b class="hs-add${on('add')}"></b><b></b><b></b><b></b><b class="hs-save${on('save')}">${cur('save')}</b><b class="hs-done"></b></i>` : '';
  const below = edit ? `<i class="hs-notes${on('notes')}"></i>` : `<i class="hs-ctrl${on('ctrl')}"><b></b><b></b><b></b><b></b><b class="hs-play"></b>${cur('ctrl')}</i>`;
  return `<div class="kn-hs${edit ? ' is-edit' : ''}" aria-hidden="true">${bar}<i class="hs-side${on('side')}"><b class="is-cur"></b><b></b><b class="is-off"></b><b></b>${cur('side')}</i><i class="hs-slide"><b class="hs-eye"></b><b class="hs-title${on('text')}">${keys.includes('text') ? '<i class="hs-fmt"></i><i class="hs-caret"></i>' : ''}${cur('text')}</b><b class="hs-line"></b><b class="hs-line is-short"></b><b class="hs-img${on('img')}">${cur('img')}</b>${keys.includes('sel') ? `<b class="hs-sel">${cur('sel')}</b>` : ''}</i>${below}<i class="hs-fab${on('fab')}">?${cur('fab')}</i></div>`;
}

const keyRows = rows => `<table class="kn-help-keys">${rows.map(([key, text]) => `<tr><td>${key}</td><td>${text}</td></tr>`).join('')}</table>`;

function openHelp(id = HELP.section) {
  commitActiveEdit();
  const sections = helpSections();
  const advanced = sections.find(item => item.id === 'advanced');
  const modal = openModal(
    `<div class="kn-help"><header class="kn-modal-head"><div><strong>${esc(T('Shortcuts & Hilfe', 'Shortcuts & help'))}</strong><span>${esc(T('Was wo zu finden ist – und wie es funktioniert.', 'What is where – and how it works.'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-help-main"><nav class="kn-help-nav">${sections.map(item => `<button type="button" data-help="${item.id}">${icon(item.icon)}<span>${esc(item.title)}</span></button>`).join('')}</nav><article class="kn-help-page kn-scroll"></article></div></div>`,
    'is-help',
  );
  const page = $('.kn-help-page', modal);
  let section = null;
  const render = target => {
    section = sections.find(item => item.id === target) || sections[0];
    HELP.section = section.id;
    modal.querySelectorAll('[data-help]').forEach(button => button.toggleAttribute('aria-current', button.dataset.help === section.id));
    modal.querySelector('[aria-current]')?.setAttribute('aria-current', 'page');
    const body = section.groups
      ? `<div class="kn-help-groups">${section.groups.map(([title, rows]) => `<section><h3>${esc(title)}</h3>${keyRows(rows || advanced.keys)}</section>`).join('')}</div>`
      : `<div class="kn-help-cols"><ol class="kn-help-steps">${section.steps.map(step => `<li>${step}</li>`).join('')}</ol><figure>${helpScene(section.scene)}<figcaption>${esc(T('So sieht es aus – der helle Bereich ist gemeint.', 'This is where – the lit area is meant.'))}</figcaption></figure></div>${section.keys ? keyRows(section.keys) : ''}`;
    const show = section.tour ? `<button type="button" class="kn-btn is-primary" data-help-tour>${icon('eye')}${esc(T('Zeig’s mir', 'Show me'))}</button>` : '';
    page.innerHTML = `<header><h2>${esc(section.title)}</h2><p>${esc(section.lead)}</p>${show}</header>${body}`;
    page.scrollTop = 0;
  };
  modal.addEventListener('click', event => {
    const go = event.target.closest('[data-help]');
    if (go) render(go.dataset.help);
    else if (event.target.closest('[data-help-tour]')) helpTour(section.tour);
  });
  render(id);
  modal.querySelector('[aria-current="page"]')?.focus();
}

/* Tours: dim the screen, ring the real control, explain it in a bubble. */
function helpVisible(el) {
  if (!el || !el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2 || rect.bottom < 0 || rect.right < 0 || rect.top > innerHeight || rect.left > innerWidth) return false;
  const style = getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

function helpTour(steps) {
  closeModal();
  endTour();
  HELP.tour = steps;
  HELP.step = 0;
  UI.root.classList.add('is-touring');
  HELP.onKey = event => {
    const moves = { Escape: 0, Enter: 1, ArrowRight: 1, ' ': 1, ArrowLeft: -1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') endTour();
    else tourMove(moves[event.key]);
  };
  window.addEventListener('keydown', HELP.onKey, true);
  tourShow();
}

function tourMove(delta) {
  const next = HELP.step + delta;
  if (next < 0) return;
  if (next >= HELP.tour.length) {
    endTour();
    return;
  }
  HELP.step = next;
  tourShow();
}

function endTour() {
  $('.kn-tour')?.remove();
  if (HELP.onKey) window.removeEventListener('keydown', HELP.onKey, true);
  HELP.onKey = null;
  HELP.tour = null;
  UI.root?.classList.remove('is-touring');
}

function tourShow() {
  $('.kn-tour')?.remove();
  const step = HELP.tour[HELP.step];
  if (step.mode === 'edit' && !S.edit) setEdit(true);
  if (step.mode === 'view' && S.edit) setEdit(false);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!HELP.tour) return;
      const target = typeof step.sel === 'function' ? step.sel() : step.sel.split('||').map(sel => $(sel.trim())).find(helpVisible);
      const box = helpVisible(target) ? target.getBoundingClientRect() : null;
      const last = HELP.step === HELP.tour.length - 1;
      const text = typeof step.text === 'function' ? step.text() : step.text;
      const pad = 6;
      const ring = box ? `<div class="kn-tour-ring" style="left:${box.left - pad}px;top:${box.top - pad}px;width:${box.width + pad * 2}px;height:${box.height + pad * 2}px"></div>` : '<div class="kn-tour-dim"></div>';
      document.body.insertAdjacentHTML(
        'beforeend',
        `<div class="kn-tour" data-ui>${ring}<div class="kn-tour-tip" role="dialog" aria-live="polite"><p>${text}</p><footer><span>${HELP.step + 1} / ${HELP.tour.length}</span><button type="button" class="kn-btn" data-tour="end">${esc(T('Schließen', 'Close'))}</button>${HELP.step ? `<button type="button" class="kn-btn" data-tour="back">${esc(T('Zurück', 'Back'))}</button>` : ''}<button type="button" class="kn-btn is-primary" data-tour="next">${esc(last ? T('Fertig', 'Done') : T('Weiter', 'Next'))}</button></footer></div></div>`,
      );
      const tour = $('.kn-tour');
      const tip = $('.kn-tour-tip', tour);
      const size = tip.getBoundingClientRect();
      let top = innerHeight / 2 - size.height / 2;
      let left = innerWidth / 2 - size.width / 2;
      if (box) {
        top = box.bottom + 18 + size.height < innerHeight ? box.bottom + 18 : box.top - 18 - size.height;
        if (top < 8) top = clamp(box.top + box.height / 2 - size.height / 2, 8, innerHeight - size.height - 8);
        left = box.left + box.width / 2 - size.width / 2;
      }
      tip.style.top = `${clamp(top, 8, innerHeight - size.height - 8)}px`;
      tip.style.left = `${clamp(left, 8, innerWidth - size.width - 8)}px`;
      tour.addEventListener('click', event => {
        const action = event.target.closest('[data-tour]')?.dataset.tour;
        if (action === 'next') tourMove(1);
        else if (action === 'back') tourMove(-1);
        else if (action === 'end' || !event.target.closest('.kn-tour-tip')) endTour();
      });
      $('[data-tour="next"]', tip).focus({ preventScroll: true });
    }),
  );
}

