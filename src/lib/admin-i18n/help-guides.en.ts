// English texts of the visual guides on the Help page (src/lib/help-guides.ts) and of their viewer.
// Labels in quotes are the English labels of the CMS, so the guides match what people see on screen. Texts that
// core.en.ts or modules.en.ts already translate (for example „Speichern“) are not repeated here.
export const adminHelpGuideEnglish: Readonly<Record<string, string>> = {
  // Viewer and cards
  "Schritt für Schritt": "Step by step",
  "Bildschirmfotos aus Ihrer Verwaltung zeigen, wo Sie klicken.": "Screenshots of your workspace show where to click.",
  "1 Anleitung": "1 guide",
  "{count} Anleitungen": "{count} guides",
  "ca. {count} Min.": "about {count} min",
  "{count} Schritte": "{count} steps",
  Anleitung: "Guide",
  "Anleitung schließen": "Close guide",
  "Schritt {step} von {total}": "Step {step} of {total}",
  "Schritt {step}: {title}": "Step {step}: {title}",
  Schritte: "Steps",
  blättern: "browse",
  schließen: "close",
  "Im CMS zeigen": "Show in the CMS",
  "Öffnet „{area}“ und zeigt dort die Schritte live.": "Opens “{area}” and shows the steps there live.",
  "Öffnet „{area}“.": "Opens “{area}”.",
  "Bebilderte Anleitungen Schritt für Schritt und kurze Erklärungen für die Arbeit mit Ihrer Website.":
    "Illustrated step-by-step guides and short explanations for working on your website.",
  "Weitere Anleitungen": "More guides",
  "Zu diesem Suchbegriff passen die bebilderten Anleitungen oben.": "The illustrated guides above match this search.",
  "Zum Beispiel Bild austauschen, Beitrag oder Passwort …": "For example replace image, post or password …",

  // Area guide that replaced the "Rechnung und Bestellmails" card
  "Rechnungen und Bestellmails gestalten.": "Design invoices and order emails.",
  "Unter Vorlagen pflegen Sie Logo, Farben und Absenderdaten für Belege und E-Mails. Die PDF-Vorschau zeigt Bestätigung und Erstattung so, wie Ihre Kundschaft sie erhält.":
    "In Templates you maintain the logo, colours and sender details for receipts and emails. The PDF preview shows confirmations and refunds as your customers receive them.",
  "Für den Versand richten Sie den E-Mail-Versand in den Einstellungen ein.":
    "To send them, set up email delivery in the settings.",

  // Erste Schritte
  "Erste Schritte in der Verwaltung": "First steps in the workspace",
  "Übersicht, Navigation, Schnell finden und Hilfe kennenlernen.":
    "Get to know the overview, navigation, quick search and help.",
  "Die Übersicht": "The overview",
  "Nach der Anmeldung sehen Sie hier, ob alles veröffentlicht ist und ob neue Anfragen da sind.":
    "After signing in you see here whether everything is published and whether new enquiries have arrived.",
  "Die Übersicht der Verwaltung mit den Karten „Website-Stand“ und „Neue Anfragen“.":
    "The workspace overview with the cards “Website status” and “New enquiries”.",
  "Was als Nächstes ansteht": "What comes next",
  "„Zu erledigen“ sammelt offene Punkte, etwa Hinweise vor dem Start. Ein Klick führt direkt an die richtige Stelle.":
    "“To do” collects open points, such as notes before launch. One click takes you straight to the right place.",
  "Die Karte „Zu erledigen“ mit Hinweisen und je einer Schaltfläche, die den passenden Bereich öffnet.":
    "The “To do” card with notes, each with a button that opens the matching area.",
  "Alle Bereiche auf einen Blick": "Every area at a glance",
  "Links finden Sie alle Bereiche, mit denen Sie arbeiten dürfen. Auf dem Handy erreichen Sie sie über die Leiste unten.":
    "On the left you find every area you may work in. On a phone, use the bar at the bottom.",
  "Die Navigationsleiste links mit den Gruppen Website und Tagesgeschäft.":
    "The navigation bar on the left with the groups Website and Daily business.",
  "Schnell finden mit Strg + K": "Quick search with Ctrl + K",
  "Drücken Sie Strg + K (am Mac ⌘ + K) und tippen Sie los. Seiten, Bereiche und Einstellungen erscheinen sofort.":
    "Press Ctrl + K (⌘ + K on a Mac) and start typing. Pages, areas and settings appear right away.",
  "Das Fenster „Wohin möchten Sie?“ mit einem Suchbegriff und den passenden Treffern.":
    "The “Where would you like to go?” window with a search term and matching results.",
  "Hilfe, wann immer Sie sie brauchen": "Help whenever you need it",
  "Das Fragezeichen oben öffnet diese Anleitungen. „Einführung wiederholen“ zeigt die wichtigsten Handgriffe direkt in der Verwaltung.":
    "The question mark at the top opens these guides. “Replay introduction” shows the key steps right in the workspace.",
  "Die Schaltfläche „Hilfe“ mit dem Fragezeichen oben rechts in der Verwaltung.":
    "The “Help” button with the question mark at the top right of the workspace.",

  // Text ändern
  "Text auf einer Seite ändern": "Change text on a page",
  "Seite wählen, Text anklicken, tippen und speichern.": "Choose a page, click the text, type and save.",
  "Seite wählen": "Choose a page",
  "Öffnen Sie „Seiten bearbeiten“ und klicken Sie auf die Karte der Seite. Die Suche darüber findet jede Seite nach Titel oder Adresse.":
    "Open “Edit pages” and click the card of the page. The search above finds any page by title or address.",
  "Die Seitenübersicht mit der großen Karte der Startseite und dem Suchfeld darüber.":
    "The page overview with the large homepage card and the search field above it.",
  "Text anklicken": "Click the text",
  "Die Seite erscheint so, wie Besucher sie sehen. Klicken Sie direkt in die Überschrift oder den Absatz, den Sie ändern möchten.":
    "The page looks just as visitors see it. Click right into the heading or paragraph you want to change.",
  "Der Seiteneditor mit der Startseite; der Mauszeiger zeigt auf einen Absatz.":
    "The page editor with the homepage; the pointer points at a paragraph.",
  "Einfach lostippen": "Just start typing",
  "Schreiben Sie wie in einem Textprogramm. Rechts sehen Sie den gewählten Abschnitt, „Fertig“ schließt diesen Bereich wieder.":
    "Type as in a word processor. The selected section appears on the right, and “Done” closes that panel again.",
  "Der Absatz ist zum Bearbeiten markiert und um einen Satz ergänzt.":
    "The paragraph is marked for editing and has a new sentence.",
  "„Speichern“ sichert Ihre Änderung als Entwurf, ebenso Strg + S. Besucher sehen sie erst nach dem Veröffentlichen.":
    "“Save” keeps your change as a draft, and so does Ctrl + S. Visitors only see it after publishing.",
  "Die Schaltfläche „Speichern“ oben rechts im Seiteneditor.": "The “Save” button at the top right of the page editor.",
  "Vertippt? Kein Problem": "Typo? No problem",
  "Der Pfeil „Rückgängig“ oder Strg + Z nimmt die letzte Änderung zurück. „Wiederholen“ stellt sie wieder her.":
    "The “Undo” arrow or Ctrl + Z takes back the last change. “Redo” brings it back.",
  "Die Pfeile „Rückgängig“ und „Wiederholen“ in der Werkzeugleiste des Seiteneditors.":
    "The “Undo” and “Redo” arrows in the page editor toolbar.",

  // Bild austauschen
  "Ein Bild austauschen": "Replace an image",
  "Foto auswählen oder hochladen, Ausschnitt und Beschreibung festlegen.":
    "Choose or upload a photo, set the crop and the description.",
  "„Bild bearbeiten“ anklicken": "Click “Edit image”",
  "Jedes Bild in der Vorschau hat die Schaltfläche „Bild bearbeiten“. Ein Klick öffnet die Bildauswahl.":
    "Every image in the preview has an “Edit image” button. One click opens the image picker.",
  "Ein Bild im Seiteneditor mit der Schaltfläche „Bild bearbeiten“.":
    "An image in the page editor with the “Edit image” button.",
  "Neues Foto aussuchen": "Pick a new photo",
  "Wählen Sie unter „Aus der Mediathek auswählen“ ein Foto. Die Vorschau zeigt es sofort an seiner neuen Stelle.":
    "Pick a photo under “Choose from media library”. The preview shows it in its new place right away.",
  "Das Fenster „Bild bearbeiten“ mit der Auswahl von Fotos aus der Mediathek.":
    "The “Edit image” window with photos from the media library to choose from.",
  "Oder ein eigenes Foto hochladen": "Or upload your own photo",
  "„Neues Bild hochladen“ nimmt auch große Fotos direkt vom Handy und verkleinert sie selbst. Das Foto landet zugleich in den Medien.":
    "“Upload new image” also takes large photos straight from your phone and reduces them itself. The photo is added to Media as well.",
  "Die Schaltfläche „Neues Bild hochladen“ im Fenster „Bild bearbeiten“.":
    "The “Upload new image” button in the “Edit image” window.",
  "Ausschnitt festlegen": "Set the crop",
  "Mit den neun Punkten bestimmen Sie, welcher Teil des Fotos sichtbar bleibt, bei Porträts zum Beispiel das Gesicht.":
    "The nine dots decide which part of the photo stays visible, for portraits the face, for example.",
  "Die Bildvorschau und das Raster aus neun Punkten unter „Bildausschnitt“.":
    "The image preview and the grid of nine dots under “Image crop”.",
  "Kurz beschreiben": "Describe it briefly",
  "Die Bildbeschreibung sagt in wenigen Worten, was zu sehen ist. Sie wird vorgelesen und hilft Suchmaschinen.":
    "The image description says in a few words what the picture shows. Screen readers read it out and it helps search engines.",
  "Das Feld „Bildbeschreibung“ im Fenster „Bild bearbeiten“.":
    "The “Image description” field in the “Edit image” window.",
  "Übernehmen und speichern": "Apply and save",
  "„Übernehmen“ schließt das Fenster. Prüfen Sie das neue Bild in der Vorschau und klicken Sie auf „Speichern“.":
    "“Apply” closes the window. Check the new image in the preview and click “Save”.",
  "Die Schaltfläche „Übernehmen“ unten im Fenster „Bild bearbeiten“.":
    "The “Apply” button at the bottom of the “Edit image” window.",

  // Abschnitte
  "Abschnitte hinzufügen, verschieben, ausblenden": "Add, move and hide sections",
  "Den Aufbau einer Seite mit Bausteinen aus der Bibliothek ändern.":
    "Change the structure of a page with blocks from the library.",
  "Der Seitenaufbau": "The page structure",
  "Links stehen alle Abschnitte der Seite in ihrer Reihenfolge. Ein Klick wählt einen Abschnitt aus und springt in der Vorschau dorthin.":
    "On the left you see every section of the page in order. One click selects a section and jumps to it in the preview.",
  "Die Liste „Seitenaufbau“ links im Seiteneditor mit den Abschnitten der Startseite.":
    "The “Page structure” list on the left of the page editor with the sections of the homepage.",
  "Die Leiste über dem gewählten Abschnitt fügt mit „Davor“ oder „Danach“ einen neuen Baustein ein. Links unten geht es auch mit „Abschnitt hinzufügen“.":
    "The bar above the selected section adds a new block with “Before” or “After”. “Add section” at the bottom left does the same.",
  "Die Leiste über dem gewählten Abschnitt mit „Davor“, „Danach“, den Pfeilen, „Duplizieren“ und dem Papierkorb.":
    "The bar above the selected section with “Before”, “After”, the arrows, “Duplicate” and the bin.",
  "Baustein aussuchen": "Pick a block",
  "Suchen Sie nach einem Zweck wie „Fragen“ oder „Kontakt“ oder wählen Sie eine Kategorie. Ein Klick auf den Baustein fügt ihn ein.":
    "Search for a purpose such as “FAQ” or “Contact” or choose a category. One click on a block adds it.",
  "Die Abschnittsbibliothek mit Suchfeld, Kategorien und Bausteinen mit Vorschau.":
    "The section library with a search field, categories and blocks with previews.",
  "Reihenfolge ändern": "Change the order",
  "Mit den Pfeilen im Seitenaufbau rückt ein Abschnitt nach oben oder unten.":
    "The arrows in the page structure move a section up or down.",
  "Die Pfeile „nach oben“ und „nach unten“ bei einem Abschnitt im Seitenaufbau.":
    "The “up” and “down” arrows of a section in the page structure.",
  "Vorübergehend ausblenden": "Hide for now",
  "Das Auge blendet einen Abschnitt aus, ohne seinen Inhalt zu löschen. Ein weiterer Klick zeigt ihn wieder.":
    "The eye hides a section without deleting its content. Another click shows it again.",
  "Ein ausgeblendeter Abschnitt im Seitenaufbau mit dem durchgestrichenen Auge.":
    "A hidden section in the page structure with the crossed-out eye.",
  "Entfernen, mit Rückweg": "Remove, with a way back",
  "Der Papierkorb in der Leiste entfernt den gewählten Abschnitt nach einer Rückfrage. „Rückgängig“ oder Strg + Z holt ihn zurück.":
    "The bin in the bar removes the selected section after asking. “Undo” or Ctrl + Z brings it back.",
  "Die Rückfrage „Abschnitt entfernen?“ mit den Schaltflächen „Behalten“ und „Abschnitt entfernen“.":
    "The question “Remove section?” with the buttons “Keep” and “Remove section”.",

  // Veröffentlichen
  "Änderungen prüfen und veröffentlichen": "Review and publish changes",
  "Sehen, was sich geändert hat, und den Entwurf online stellen.": "See what has changed and put the draft online.",
  "Was ist noch nicht online?": "What is not online yet?",
  "Die Seitenübersicht zeigt oben, wann der Entwurf gespeichert und zuletzt veröffentlicht wurde. Der Filter „Mit Änderungen“ listet die geänderten Seiten.":
    "The top of the page overview shows when the draft was saved and last published. The “With changes” filter lists the changed pages.",
  "Die Seitenübersicht mit dem Stand des Entwurfs und dem Filter „Mit Änderungen“.":
    "The page overview with the draft status and the “With changes” filter.",
  "Geänderte Seiten erkennen": "Spot changed pages",
  "Karten mit „Änderungen nicht veröffentlicht“ zeigen, wo gearbeitet wurde. Ein Klick öffnet die Seite im Editor.":
    "Cards marked “Changes not published” show where work was done. One click opens the page in the editor.",
  "Die Karte der Startseite mit dem Stand „Änderungen nicht veröffentlicht“.":
    "The homepage card with the status “Changes not published”.",
  "Auch auf dem Handy prüfen": "Check on a phone, too",
  "Oben wechseln Sie zwischen Smartphone, Tablet und Desktop. So sehen Sie, wie Ihre Änderung auf jedem Gerät wirkt.":
    "At the top you switch between phone, tablet and desktop. This shows how your change looks on every device.",
  "Der Seiteneditor in der Smartphone-Vorschau; der Umschalter für Smartphone, Tablet und Desktop ist hervorgehoben.":
    "The page editor in the phone preview; the switch for phone, tablet and desktop is highlighted.",
  "„Veröffentlichen“ sichert noch offene Änderungen und zeigt Ihnen, was online gehen wird.":
    "“Publish” saves any open changes and shows you what will go online.",
  "Die Schaltfläche „Veröffentlichen“ oben rechts im Seiteneditor.":
    "The “Publish” button at the top right of the page editor.",
  "Vergleichen und freigeben": "Compare and release",
  "Durchgestrichen steht der bisherige Text, darunter der neue. Passt alles, klicken Sie auf „Jetzt veröffentlichen“.":
    "The previous text is crossed out, the new one follows below. If everything is right, click “Publish now”.",
  "Das Fenster „Veröffentlichung prüfen“ mit dem alten und dem neuen Text des geänderten Abschnitts.":
    "The “Review changes” window with the old and the new text of the changed section.",
  "Frühere Fassung zurückholen": "Bring back an earlier version",
  "Die Uhr oben öffnet „Gespeicherte Versionen“. „Wiederherstellen“ lädt eine Fassung als neuen Entwurf.":
    "The clock at the top opens “Saved versions”. “Restore” loads a version as a new draft.",
  "Das Fenster „Gespeicherte Versionen“ mit früheren Fassungen.": "The “Saved versions” window with earlier versions.",

  // Beitrag
  "Einen Beitrag schreiben": "Write a post",
  "Beitrag anlegen, Text schreiben und einzeln veröffentlichen.":
    "Create a post, write the text and publish it on its own.",
  "Unter „Beiträge“ beginnen Sie mit „Beitrag anlegen“. Jeder Beitrag bleibt ein Entwurf, bis er freigegeben wird.":
    "In “Posts”, start with “New post”. Every post stays a draft until it is released.",
  "Der Bereich „Beiträge“ mit der Schaltfläche „Beitrag anlegen“ oben rechts.":
    "The “Posts” area with the “New post” button at the top right.",
  "Titel und Angaben": "Title and details",
  "Rechts tragen Sie Titel, Adresse, Kurzbeschreibung, Autorin oder Autor und das Datum ein.":
    "On the right, enter the title, address, short description, author and date.",
  "Die Beitragsangaben rechts mit den Feldern Beitragstitel, Beitragsadresse und Kurzbeschreibung.":
    "The post details on the right with the fields Post title, Post URL and Short description.",
  "Text direkt schreiben": "Write the text directly",
  "Klicken Sie in der Vorschau in Überschrift oder Absatz und schreiben Sie los. „Inhalt hinzufügen“ ergänzt Bilder, Listen und mehr.":
    "Click into a heading or paragraph in the preview and start writing. “Add content” adds images, lists and more.",
  "Die Vorschau des Beitrags mit einem Absatz, der gerade geschrieben wird.":
    "The post preview with a paragraph being written.",
  "Speichern oder veröffentlichen": "Save or publish",
  "„Entwurf speichern“ sichert Ihre Arbeit. „Beitrag veröffentlichen“ gibt nur diesen Beitrag frei, andere Änderungen bleiben unberührt.":
    "“Save draft” keeps your work. “Publish post” releases only this post and leaves other changes untouched.",
  "Die Schaltflächen „Entwurf speichern“ und „Beitrag veröffentlichen“ oben rechts.":
    "The “Save draft” and “Publish post” buttons at the top right.",
  "Den Blog einschalten": "Turn on the blog",
  "Solange der Blog ausgeblendet ist, sieht niemand die Beiträge. In den „Blog-Einstellungen“ wird er eingeschaltet und seine Darstellung gewählt.":
    "While the blog is hidden, nobody sees the posts. “Blog settings” turns it on and sets its layout.",
  "Die Beitragsliste mit dem Hinweis „Blog im Entwurf ausgeblendet“ und der Schaltfläche „Einstellungen öffnen“.":
    "The list of posts with the note “Blog hidden in draft” and the “Open settings” button.",

  // Medien
  "Bilder hochladen und beschreiben": "Upload and describe images",
  "Dateien hochladen, beschreiben und den Bildfokus setzen.": "Upload files, describe them and set the focal point.",
  "Dateien hochladen": "Upload files",
  "Ziehen Sie Fotos auf das Feld oder klicken Sie auf „Dateien auswählen“. Große Fotos von Handy oder Kamera werden vor dem Hochladen automatisch verkleinert.":
    "Drag photos onto the field or click “Choose files”. Large photos from a phone or camera are reduced automatically before the upload.",
  "Das Feld „Bilder hochladen“ mit der Schaltfläche „Dateien auswählen“ im Bereich „Medien“.":
    "The “Upload images” field with the “Choose files” button in the “Media” area.",
  "Dateien finden": "Find files",
  "Das Suchfeld findet Bilder nach Namen und Beschreibung. Ein Klick auf ein Bild öffnet seine Angaben.":
    "The search field finds images by name and description. One click on an image opens its details.",
  "Das Suchfeld „Dateien durchsuchen“ über den Bildern der Mediathek.":
    "The “Search files” field above the images of the media library.",
  "Bild beschreiben": "Describe an image",
  "Ergänzen Sie die Bildbeschreibung, zum Beispiel „Team beim Aufbau im Laden“. Sie hilft Menschen, die sich Seiten vorlesen lassen, und Suchmaschinen.":
    "Add the image description, for example “Team setting up the shop”. It helps people who have pages read aloud, and search engines.",
  "Das Fenster „Datei bearbeiten“ mit einem Bild und dem Feld „Bildbeschreibung“.":
    "The “Edit file” window with an image and the “Image description” field.",
  "Bildfokus setzen": "Set the focal point",
  "Der markierte Punkt bleibt sichtbar, wenn das Bild zugeschnitten wird. Er gilt für neue Verwendungen des Bildes.":
    "The marked point stays visible when the image is cropped. It applies wherever the image is used next.",
  "Das Raster „Standard-Bildfokus“ mit neun Punkten.": "The “Default image focal point” grid with nine dots.",
  "Wo wird die Datei verwendet?": "Where is the file used?",
  "Unter „Verwendung“ stehen die Seiten, auf denen das Bild vorkommt. „Speichern“ übernimmt Ihre Angaben.":
    "“Used on” lists the pages that show the image. “Save” keeps your details.",
  "Die Liste „Verwendung“ und die Schaltfläche „Speichern“ im Fenster „Datei bearbeiten“.":
    "The “Used on” list and the “Save” button in the “Edit file” window.",

  // Anfragen
  "Anfragen bearbeiten": "Handle enquiries",
  "Nachrichten aus dem Kontaktformular lesen, einordnen und notieren.":
    "Read, sort and annotate messages from the contact form.",
  "Nachrichten aus dem Kontaktformular landen hier, auch ohne eingerichteten E-Mail-Versand. Neue Anfragen sind markiert.":
    "Messages from the contact form arrive here, even without email delivery set up. New enquiries are marked.",
  "Das Postfach „Anfragen“ mit der Liste der eingegangenen Nachrichten.":
    "The “Enquiries” inbox with the list of received messages.",
  "Anfrage lesen": "Read an enquiry",
  "Ein Klick öffnet die Nachricht mit allen Angaben. E-Mail-Adresse und Telefonnummer öffnen direkt Ihr Mailprogramm oder Telefon.":
    "One click opens the message with all details. The email address and phone number open your mail app or phone directly.",
  "Eine geöffnete Anfrage mit Name, E-Mail-Adresse, Telefonnummer und Nachricht.":
    "An open enquiry with name, email address, phone number and message.",
  "Bearbeitungsstand festhalten": "Record the progress",
  "Setzen Sie den Status, etwa „In Bearbeitung“ oder „Erledigt“. So weiß jeder, was noch offen ist.":
    "Set the status, such as “In progress” or “Done”. Everyone then knows what is still open.",
  "Die Auswahl des Bearbeitungsstatus in der geöffneten Anfrage.": "The status choice in the open enquiry.",
  "Halten Sie Absprachen fest und klicken Sie auf „Notiz speichern“. Die Notiz bleibt in der Verwaltung.":
    "Write down what was agreed and click “Save note”. The note stays in the workspace.",
  "Das Feld für die interne Notiz mit der Schaltfläche „Notiz speichern“.":
    "The internal note field with the “Save note” button.",
  "Suchen und exportieren": "Search and export",
  "Suche und Statusfilter finden einzelne Anfragen. Der CSV-Export enthält alle gespeicherten Anfragen.":
    "Search and the status filter find single enquiries. The CSV export contains every saved enquiry.",
  "Das Suchfeld, der Statusfilter und der CSV-Export über der Liste der Anfragen.":
    "The search field, the status filter and the CSV export above the list of enquiries.",

  // Zugang
  "Passwort, Darstellung und Sprache": "Password, appearance and language",
  "Das eigene Passwort ändern, hell oder dunkel und Deutsch oder Englisch wählen.":
    "Change your password and choose light or dark and German or English.",
  "Die Einstellungen finden Sie links unter „Einstellungen & Hilfe“.":
    "You find the settings on the left under “Settings & help”.",
  "Der Eintrag „Einstellungen“ in der Navigationsleiste links.":
    "The “Settings” entry in the navigation bar on the left.",
  "Unter „Zugang“ geben Sie Ihr aktuelles und zweimal das neue Passwort ein, mindestens 12 Zeichen. „Passwort ändern“ übernimmt es.":
    "Under “Account”, enter your current password and the new one twice, at least 12 characters. “Change password” applies it.",
  "Die Karte „Passwort ändern“ mit den Feldern für das aktuelle und das neue Passwort.":
    "The “Change password” card with the fields for the current and the new password.",
  "Hell oder dunkel": "Light or dark",
  "Unter „App & Benachrichtigungen“ wählen Sie, ob die Verwaltung hell, dunkel oder wie Ihr Gerät erscheint. Das gilt nur in diesem Browser.":
    "Under “App & notifications” you choose whether the workspace is light, dark or follows your device. This applies to this browser only.",
  "Die Auswahl „Automatisch“, „Hell“ und „Dunkel“ unter „Darstellung der Verwaltung“.":
    "The choice of “Automatic”, “Light” and “Dark” under “Workspace appearance”.",
  "Deutsch oder Englisch": "German or English",
  "Oben rechts wechseln Sie die Sprache der Verwaltung. Ihre Wahl gilt für diesen Browser.":
    "At the top right you switch the language of the workspace. Your choice applies to this browser.",
  "Der Umschalter „DE“ und „EN“ oben rechts in der Verwaltung.":
    "The “DE” and “EN” switch at the top right of the workspace.",
  "„Mein Zugang“ öffnen": "Open “My account”",
  "Ihren Zugang finden Sie links unter „Mein Zugang“. Auf dem Handy erreichen Sie ihn über die Leiste unten.":
    "You find your account on the left under “My account”. On a phone, use the bar at the bottom.",
  "Der Eintrag „Mein Zugang“ in der Navigationsleiste links.":
    "The “My account” entry in the navigation bar on the left.",
  "Geben Sie Ihr aktuelles und Ihr neues Passwort ein, mindestens 12 Zeichen. „Passwort ändern“ übernimmt es.":
    "Enter your current and your new password, at least 12 characters. “Change password” applies it.",
  "Die Felder „Aktuelles Passwort“ und „Neues Passwort“ unter „Mein Zugang“.":
    "The “Current password” and “New password” fields under “My account”.",
  "Wählen Sie, ob die Verwaltung hell, dunkel oder wie Ihr Gerät erscheint. Das gilt nur in diesem Browser.":
    "Choose whether the workspace is light, dark or follows your device. This applies to this browser only.",

  // Termine
  "Termine freigeben": "Offer appointments",
  "Zeitfenster für Erstgespräche anbieten und Buchungen sehen.": "Offer time slots for intro calls and see bookings.",
  "Zeitfenster eintragen": "Add a time slot",
  "Wählen Sie Datum, Uhrzeit und Dauer. „Zeitfenster freigeben“ macht den Termin auf Ihrer Website buchbar.":
    "Choose the date, time and duration. “Open time slot” makes it bookable on your website.",
  "Das Formular „Zeitfenster“ mit Datum, Uhrzeit, Dauer und der Schaltfläche „Zeitfenster freigeben“.":
    "The “Availability” form with date, time, duration and the “Open time slot” button.",
  "Freie Zeitfenster": "Open time slots",
  "Freigegebene Zeitfenster stehen in der Liste darunter. Eine Zeit, die nicht mehr passt, entfernen Sie dort wieder.":
    "Open time slots are listed below. Remove a time there if it no longer suits.",
  "Die Liste der freigegebenen Zeitfenster mit Datum, Uhrzeit und Dauer.":
    "The list of open time slots with date, time and duration.",
  "Buchungen im Blick": "Keep track of bookings",
  "Unter „Buchungen“ sehen Sie neue Buchungen, Umbuchungen und Absagen. Gäste erhalten einen persönlichen Link für Änderungen.":
    "“Bookings” shows new bookings, changes and cancellations. Guests get a personal link for changes.",
  "Der Bereich „Buchungen“ der Terminverwaltung.": "The “Bookings” part of the appointment manager.",

  // Shop
  "Produkte im Shop pflegen": "Manage shop products",
  "Produkt anlegen, Preis und Bild festlegen und den Shop veröffentlichen.":
    "Create a product, set price and image and publish the shop.",
  "Unter „Produkte“ stehen alle Produkte. „Produkt hinzufügen“ legt ein neues an, das zunächst privat im Entwurf bleibt.":
    "“Products” lists every product. “Add product” creates a new one that stays private in the draft at first.",
  "Der Shop mit dem Reiter „Produkte“ und der Schaltfläche „Produkt hinzufügen“.":
    "The shop with the “Products” tab and the “Add product” button.",
  "Name, Preis und Bild": "Name, price and image",
  "Tragen Sie Name, Preis und eine kurze Beschreibung ein und wählen Sie ein Bild. Erst „Produkt im Shop anbieten“ macht es kaufbar.":
    "Enter the name, price and a short description and choose an image. Only “List product in shop” makes it available to buy.",
  "Die Angaben eines Produkts mit Name, Preis und Beschreibung.":
    "The details of a product with name, price and description.",
  "Unter „Bestellungen“ finden Sie eingegangene Bestellungen mit Status und Beleg.":
    "“Orders” lists the orders received with their status and receipt.",
  "Der Reiter „Bestellungen“ im Shop.": "The “Orders” tab of the shop.",
  "„Shop-Entwurf speichern“ sichert Ihre Arbeit. Erst „Vorschau & veröffentlichen“ ändert Produkte und Preise auf der Website.":
    "“Save shop draft” keeps your work. Only “Preview & publish” changes products and prices on the website.",
  "Die Schaltflächen „Shop-Entwurf speichern“ und „Vorschau & veröffentlichen“ oben im Shop.":
    "The “Save shop draft” and “Preview & publish” buttons at the top of the shop.",

  // Speisekarte
  "Speisen und Getränke pflegen": "Manage food and drinks",
  "Kategorien und Einträge mit Preisen anlegen und veröffentlichen.":
    "Create categories and items with prices and publish them.",
  "Kategorie anlegen": "Create a category",
  "Gliedern Sie Ihre Karte in Kategorien, etwa „Vorspeisen“ oder „Offene Weine“. „Kategorie hinzufügen“ legt die nächste an.":
    "Divide your menu into categories such as “Starters” or “Wines by the glass”. “Add category” creates the next one.",
  "Die Liste „Kategorien“ mit der Schaltfläche „Kategorie hinzufügen“.":
    "The “Categories” list with the “Add category” button.",
  "Speise oder Getränk eintragen": "Add a dish or drink",
  "Name, Beschreibung und Preis genügen. Mehrere Größen bekommen je einen eigenen Preis.":
    "A name, description and price are enough. Several sizes each get their own price.",
  "Ein Eintrag der Karte mit Name, Beschreibung und Preis.": "A menu item with name, description and price.",
  "„Entwurf speichern“ sichert die Karte, „Veröffentlichen“ zeigt sie auf der Website. Alle Kartenabschnitte übernehmen die Änderung.":
    "“Save draft” keeps the menu, “Publish” shows it on the website. Every menu section picks up the change.",
  "Die Schaltflächen „Entwurf speichern“ und „Veröffentlichen“ oben rechts.":
    "The “Save draft” and “Publish” buttons at the top right.",

  // Reservierungen
  "Tischreservierungen annehmen": "Take table reservations",
  "Tische und Zeiten festlegen, Anfragen annehmen oder ablehnen.": "Set tables and times, accept or decline requests.",
  "Tische und Buchungszeiten": "Tables and booking times",
  "Unter „Tische & Buchungszeiten“ legen Sie Ihre Tische, die buchbaren Zeiten je Wochentag und Schließtage fest.":
    "Under “Tables & booking times” you set your tables, the bookable times per weekday and closed days.",
  "Der Reiter „Tische & Buchungszeiten“ mit Tischen und Zeiten.":
    "The “Tables & booking times” tab with tables and times.",
  "Anfragen prüfen": "Check requests",
  "Neue Reservierungen erscheinen unter „Anfragen“. „Offen“, Datum und Status grenzen die Liste ein.":
    "New reservations appear under “Enquiries”. “Open”, date and status narrow down the list.",
  "Die Liste „Kommende Anfragen“ mit Datum, Status und einer offenen Reservierung.":
    "The “Upcoming requests” list with date, status and an open reservation.",
  "Annehmen oder ablehnen": "Accept or decline",
  "„Annehmen“ bestätigt den Tisch, „Ablehnen“ sagt nach einer Rückfrage ab. Mit eingerichtetem E-Mail-Versand erhält der Gast eine Nachricht.":
    "“Accept” confirms the table, “Decline” turns the request down after asking. With email delivery set up, the guest gets a message.",
  "Eine offene Reservierung mit den Schaltflächen „Annehmen“ und „Ablehnen“.":
    "An open reservation with the “Accept” and “Decline” buttons.",

  // Newsletter
  "Einen Newsletter schreiben": "Write a newsletter",
  "Ausgabe anlegen, Empfänger wählen und nach einem Test versenden.":
    "Create an issue, choose recipients and send it after a test.",
  "Unter „Ausgaben“ beginnen Sie mit „Neue Ausgabe“. Entwürfe und versendete Ausgaben bleiben hier gesammelt.":
    "In “Issues”, start with “New issue”. Drafts and sent issues stay collected here.",
  "Der Bereich „Newsletter“ mit der Schaltfläche „Neue Ausgabe“.": "The “Newsletter” area with the “New issue” button.",
  "Ausgabe gestalten": "Design the issue",
  "Betreff, Text und Bilder bearbeiten Sie direkt, die Vorschau zeigt die fertige E-Mail.":
    "You edit the subject, text and images directly, and the preview shows the finished email.",
  "Der Editor einer Newsletter-Ausgabe mit Betreff, Inhalt und Vorschau.":
    "The editor of a newsletter issue with subject, content and preview.",
  "Empfänger und Gruppen": "Recipients and groups",
  "Unter „Empfänger & Gruppen“ sehen Sie bestätigte Kontakte und ordnen sie Gruppen zu.":
    "“Recipients & groups” shows confirmed contacts and lets you sort them into groups.",
  "Der Reiter „Empfänger & Gruppen“ mit der Liste der Kontakte.":
    "The “Recipients & groups” tab with the list of contacts.",
  "Unter „Einrichtung“ schalten Sie den Newsletter ein. Versendet wird erst, wenn der E-Mail-Versand eingerichtet ist.":
    "“Setup” turns the newsletter on. Nothing is sent until email delivery is set up.",
  "Der Reiter „Einrichtung“ des Newsletters.": "The “Setup” tab of the newsletter.",

  // Presentation Studio (optional module)
  "Präsentation erstellen und teilen": "Create and share a presentation",
  "Im Markenlook anlegen, gemeinsam bearbeiten, teilen und herunterladen.":
    "Create it in your brand's look, edit it together, share and download it.",
  "Neue Präsentation": "New presentation",
  "Öffnen Sie „Präsentationen“ unter „Tagesgeschäft“ und klicken Sie auf „Neue Präsentation“. Vorhandene Präsentationen stehen mit Vorschau in der Liste.":
    "Open “Presentations” under “Daily work” and click “New presentation”. Existing presentations are listed with a preview.",
  "Die Übersicht „Präsentationen“ mit der Schaltfläche „Neue Präsentation“ oben rechts.":
    "The “Presentations” overview with the “New presentation” button at the top right.",
  "Ausgangspunkt wählen": "Choose a starting point",
  "Beginnen Sie mit der Startfolge, leer, mit einem Folienskript, einer PowerPoint-Datei oder „Mit KI“. Farben, Schriften und Logo kommen aus dem Design.":
    "Start with the starter deck, blank, with a deck script, a PowerPoint file or “With AI”. Colours, fonts and logo come from the design settings.",
  "Das Fenster „Neue Präsentation“ mit den fünf Ausgangspunkten, dem Titel und der Sprache.":
    "The “New presentation” window with the five starting points, the title and the language.",
  "Folien bearbeiten": "Edit slides",
  "Klicken Sie auf einen Text und tippen Sie. Mit + fügen Sie Folien aus der Bibliothek hinzu; gespeichert wird automatisch.":
    "Click a text and type. + adds slides from the library; saving happens automatically.",
  "Das Studio mit der Folienleiste links, der Titelfolie in der Mitte und den Sprechernotizen darunter.":
    "The studio with the slide list on the left, the title slide in the middle and the speaker notes below.",
  "Gemeinsam bearbeiten": "Edit together",
  "Wer gerade mitarbeitet, steht oben. Kommentare gelten je Folie; mit @ erwähnen Sie jemanden aus dem Team.":
    "Whoever is working on it right now is shown at the top. Comments belong to a slide; @ mentions someone from the team.",
  "Die Seitenleiste „Kommentare“ mit einem Kommentar zur aktuellen Folie und den Schaltflächen zum Erwähnen.":
    "The “Comments” sidebar with a comment on the current slide and the buttons to mention people.",
  "„Teilen“ erstellt ablaufende Links zum Ansehen oder Mitbearbeiten für Menschen ohne CMS-Zugang. Dort legen Sie auch fest, wer im Team mitarbeitet.":
    "“Share” creates expiring links to view or edit along for people without CMS access. It is also where you decide who on the team works on it.",
  "Die Seitenleiste „Teilen und Zugriff“ mit Teilen-Links, Rechten im Team und dem Markenlook.":
    "The “Sharing and access” sidebar with share links, team permissions and the brand look.",
  "„Herunterladen“ erzeugt PDF, PowerPoint, eine Offline-Datei zum Präsentieren ohne Internet oder das Folienskript für eine KI. „Offline-Studio herunterladen“ in der Übersicht liefert das Studio mit Startfolge, etwa für einen KI-Chat mit Datei-Upload.":
    "“Download” creates a PDF, PowerPoint, an offline file to present without internet or the deck script for an AI. “Download offline studio” in the overview gives you the studio with the starter deck, for example for an AI chat with file upload.",
  "Das geöffnete Menü „Herunterladen“ mit PDF, PowerPoint, Offline-Datei, Folie als Bild und Folienskript.":
    "The open “Download” menu with PDF, PowerPoint, offline file, slide as picture and deck script.",

  // Flyer Studio (optional module)
  "Flyer gestalten": "Design a flyer",
  "Vorlage wählen, Text, Grafik und Position anpassen und als PDF laden.":
    "Choose a template, adjust text, graphics and position and download a PDF.",
  "Neuer Flyer": "New flyer",
  "Öffnen Sie „Flyer Studio“ unter „Tagesgeschäft“ und klicken Sie auf „Neuer Flyer“. Gespeicherte Flyer stehen in der Liste darunter.":
    "Open “Flyer Studio” under “Daily work” and click “New flyer”. Saved flyers are listed below.",
  "Das Flyer Studio mit der Schaltfläche „Neuer Flyer“ oben rechts.":
    "The Flyer Studio with the “New flyer” button at the top right.",
  "Wählen Sie Format und Vorlage. Name, Kontaktdaten, Öffnungszeiten, Logo, Farben und Schriften kommen aus Ihrer Website.":
    "Choose a format and a template. Name, contact details, opening hours, logo, colours and fonts come from your website.",
  "Das Fenster „Neuer Flyer“ mit Formatfilter und Vorlagen; eine Vorlage ist ausgewählt.":
    "The “New flyer” window with the format filter and templates; one template is selected.",
  "Text ändern": "Change text",
  "Doppelklicken Sie auf einen Text und tippen Sie. Schrift, Größe und Farbe wählen Sie rechts unter „Eigenschaften“.":
    "Double-click a text and type. Choose font, size and colour on the right under “Properties”.",
  "Der Flyer-Editor mit einer markierten Überschrift und den Texteigenschaften rechts.":
    "The flyer editor with a selected headline and the text properties on the right.",
  "Grafik oder Form einfügen": "Insert a graphic or shape",
  "„Grafiken“ fügt Wellen, Muster, Rahmen und Akzente in den Farben Ihrer Website ein, „Form“ Flächen, Linien und Pfeile.":
    "“Graphics” inserts waves, patterns, frames and accents in your website’s colours, “Shape” adds areas, lines and arrows.",
  "Das Fenster „Grafik einfügen“ mit Suche, Kategorien, Farbsätzen und Vorschaubildern.":
    "The “Insert graphic” window with search, categories, colour sets and previews.",
  "Beim Ziehen zeigen Hilfslinien die Mitte und gleiche Abstände. „Position“ zentriert, richtet aus und verteilt die Auswahl.":
    "While you drag, guides show the centre and equal spacing. “Position” centres, aligns and distributes the selection.",
  "Das Fenster „Position“ mit den Schaltflächen zum Ausrichten und „Auf der Seite zentrieren“.":
    "The “Position” window with the alignment buttons and “Centre on the page”.",
  "Als PDF laden": "Download as PDF",
  "„PDF laden“ prüft Ränder, Bildschärfe und QR-Codes. Für eine Druckerei schalten Sie Schnittmarken und 3 mm Beschnitt ein.":
    "“Download PDF” checks margins, image sharpness and QR codes. For a print shop, switch on crop marks and 3 mm bleed.",
  "Das Fenster „PDF zum Drucken“ mit Vorschau, Prüfung und der Schaltfläche „PDF erstellen und laden“.":
    "The “PDF for printing” window with preview, check and the “Create and download PDF” button.",
};
