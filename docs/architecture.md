# Architektur

Ein modular aufgebautes Next.js-Projekt hält Website, CMS und geschützte Serverfunktionen in einem Repository. Der Inhalt bleibt unabhängig von den fünf mitgelieferten Darstellungen.

| Bereich | Ort | Verantwortung |
| --- | --- | --- |
| Verträge | `src/lib/types.ts`, `validation.ts` | Typen und serverseitige Validierung |
| Abschnitte | `section-library.ts`, `components/admin/section-capabilities.ts` | Bibliothek, Vorgaben und Bearbeitungsfunktionen |
| Öffentlicher Renderer | `src/components/site/` | Darstellung und direkte CMS-Bearbeitung |
| CMS | `src/components/admin/` | Lokaler Arbeitsstand, Speichern, Vorschau, Veröffentlichung |
| API | `src/app/api/` | Authentifizierung, Herkunftsschutz, Befehle und Uploads |
| Speicherung | `src/lib/db.ts` | Postgres oder lokale Entwicklungsdatei |
| Öffentlicher Cache | `content.ts`, `public-projection.ts` | Kleine veröffentlichte Snapshots, getrennt vom Admin |
| Versand | `mail.ts`, `settings-cache.ts` | Optionale SMTP-Verbindung mit serverseitigen Geheimnissen |

## Inhalt und Veröffentlichung

`WebsiteContent` enthält globale Konfiguration, Seiten und optionale Blogbeiträge. Abschnitte besitzen stabile IDs sowie getrennte Inhalts- und Gestaltungsfelder. Schema, Bibliothek, Renderer und Inspektor müssen dieselben Typen unterstützen.

Eine Sitzung bearbeitet zunächst ihren lokalen Stand. Speichern schreibt ausschließlich den Entwurf. Veröffentlichung übernimmt diesen Entwurf atomar, legt eine Revision an und invalidiert `ws-published` sowie die Routen. Eine frühere Fassung wird als neuer Entwurf wiederhergestellt. Blogbeiträge können unabhängig von fremden Seitenentwürfen veröffentlicht werden.

### Gleichzeitiges Speichern

Der Entwurf ist ein Dokument mit einem Revisionszähler. Damit mehrere Konten und KI-Agenten gleichzeitig arbeiten können, wird beim Speichern Teil für Teil verglichen (`src/lib/draft-merge.ts`, gemeinsam für Browser und Server):

- **Teile:** jedes Feld der Website-Einstellungen (`config`, die Module einzeln), jede Seite und jeder Beitrag nach ID, die Reihenfolge beider Listen, jede Seitenvorlage.
- **Ausgangsstand:** Das CMS merkt sich den Serverstand, von dem seine Inhalte stammen, und sendet mit `PUT /api/admin/content` je Teil einen Fingerabdruck davon (`base`: SHA-256 über eine Serialisierung mit fester Schlüsselreihenfolge, weil JSONB Schlüssel umsortiert). Der Server speichert keinen Ausgangsstand.
- **Zusammenführen:** `saveMergedDraft` (`src/lib/server/draft-save.ts`) liest den gespeicherten Entwurf. Hat nur das CMS einen Teil geändert, gilt seine Fassung; hat nur die andere Seite ihn geändert, bleibt deren Fassung; gleiche Ergebnisse sind kein Konflikt. Neue Seiten und Beiträge beider Seiten bleiben erhalten, eine neue Reihenfolge gilt weiter und fremde Neuzugänge stehen hinter ihrem Vorgänger. Das Ergebnis durchläuft `websiteSchema` und bei Redaktionskonten `editorialDraft` gegen den gespeicherten Stand, dann schreibt `saveDraft` es per Vergleichen-und-Tauschen auf die gelesene Revision. Kommt ein anderes Speichern dazwischen, beginnt ein neuer Durchlauf (höchstens vier, danach 503 ohne Schreiben).
- **Konflikt:** Haben beide denselben Teil unterschiedlich geändert, einer ihn gelöscht und der andere geändert, oder passen die Teile zusammen nicht durch die Prüfung (z. B. zweimal dieselbe Seitenadresse), antwortet der Server mit 409, schreibt nichts und nennt die Teile (`conflicts` mit `part`, `kind`, `id`, `title`, `reason`). Das CMS zeigt sie mit Namen; die Person wählt für genau diese Teile „Andere Fassung übernehmen“ oder „Meine Fassung speichern“ oder sichert den Browser-Entwurf als Datei. Alle anderen ungespeicherten Änderungen bleiben in jedem Fall erhalten.
- **Antwort:** Nach einem zusammengeführten Speichern enthält die Antwort den gespeicherten Stand und `merged` (die übernommenen Teile). Das CMS übernimmt ihn, zieht die Rückgängig-Schritte auf den neuen Stand um (`reconcileDraft`; Rückgängig nimmt fremde Änderungen nie zurück) und meldet, was übernommen wurde.

Streng bleibt, was einen geprüften oder vollständigen Stand voraussetzt: Veröffentlichen (genau die geprüfte Revision), eine Version wiederherstellen, Beiträge veröffentlichen, zurückziehen und löschen, Blog-Einstellungen übernehmen, der Shop-Schalter, die Aktionen des Assistenten und die Schreibzugriffe der KI-Agenten (`baseRevision`). Sie ändern den gespeicherten Entwurf an der gelesenen Revision und überschreiben deshalb nichts; ein offenes CMS führt ihre Änderungen beim nächsten Speichern zusammen. Ein Aufruf ohne `base` wird wie bisher allein an der Revision geprüft. Ohne Web Crypto (Aufruf über HTTP außerhalb von `localhost`) sendet das CMS keine Fingerabdrücke.

## Stylesheets und Ladeumfang

`src/app/globals.css` enthält nur, was jede öffentliche Seite braucht (Grundgestaltung „Panorama“, Abschnitte, Blog, Galerie, Stilvorgaben). Die Designs 2–5 importieren ihr Stylesheet im eigenen Modul (`components/site/variants/*.tsx`); `site-view.tsx` lädt diese Module mit `next/dynamic`. Die Serverdarstellung führt die Stylesheets des gewählten Designs und der verwendeten Designabschnitte im Kopf auf, ein Designwechsel im CMS oder in der Entwurfsauswahl lädt sie nach. Regeln, die nur über die Seiten- oder Fallback-Hülle eines Designs (`.ws-design-N`, `.ed-website`, `.ed-fallback`, `.iv-fallback`, `.nr-website`, `.nr-fallback`) gemeinsame Abschnitte und Komponenten umgestalten, stehen in `src/styles/design-shells.css` und bleiben global an der bisherigen Stelle der Kaskade; so überschreiben Komponenten-Stylesheets sie weiterhin. Liquid Glass, Präsentationsprofile und Fotoatlas laden gemeinsam über `aesthetic-styles.ts`, Creator-Stile nur mit aktiviertem Creator-Modul. Öffentliche Module importieren kein `zod`: Schemas liegen getrennt von Anzeigehilfen (`site-style-schema.ts`, `analytics/paths.ts`, `consultations/format.ts`, `newsletter/consent.ts`, `business/design-defaults.ts`). `tests/public-bundle-boundaries.test.ts` sichert diese Grenzen. Dateien aus `public/` mit Versionskennung im Namen (`-v2`) oder `?v=` gelten ein Jahr als unveränderlich, alle anderen einen Tag mit Hintergrundaktualisierung (`next.config.ts`).

### Ladeumfang des CMS

Das CMS lädt, was der aktuelle Bildschirm braucht. `tests/admin-bundle-boundaries.test.ts` sichert die Grenzen.

- **Anmeldung:** `/admin/login` liegt als Routengruppe unter `src/app/(cms-login)/admin/login/` und damit außerhalb von `src/app/admin/layout.tsx` (die Adresse bleibt gleich). Die Seite lädt das Formular, den Sprachanbieter, die App-Registrierung und `src/styles/admin-login.css`. Diese Datei ist ein erzeugter Auszug der CMS-Stylesheets in unveränderter Reihenfolge: `scripts/build-login-css.mjs` (`npm run styles:login`) behält die Regeln, die mit den Klassen der Anmeldeseite greifen können. Nach Änderungen an einem CMS-Stylesheet oder an der Anmeldeseite neu erzeugen; der Test vergleicht Datei und Klassenliste. Das Stylesheet der Website aus dem Root-Layout (`globals.css`) lädt weiterhin auf jeder Seite, auch hier.
- **Bereiche:** `admin-app.tsx` ist der Rahmen (Navigation, Suche, Entwurf, Speichern). Jeder Bereich ist eine eigene Datei und kommt über `workspace-areas.tsx` mit `next/dynamic` (`ssr: false`), sobald er geöffnet wird: Übersicht, Hilfe, Design, Seitenübersicht, Seiteneditor, Seitenvorlagen, Beiträge, Medien, Anfragen, Vorlagen, Einstellungen, Sicherheit, Team, Mein Zugang, Shop, Speisen & Getränke, Reservierungen, Termine sowie Veröffentlichungsprüfung und geführte Tour. Flyer Studio, Präsentationen, Social-Studio und Post-Planer behalten ihre eigenen Loader. Bereiche ausgeschalteter Module stehen nicht in der Navigation und werden nie angefordert. Neue Bereiche in `workspace-areas.tsx` eintragen, nicht in `admin-app.tsx` importieren.
- **Vorab laden:** Der Bereich aus der Adresse (`/admin?view=…`) wird parallel zu den CMS-Daten geholt. Übersicht und Seitenübersicht holen im Leerlauf des Browsers Seitenübersicht, Seiteneditor und Veröffentlichungsprüfung; Zeiger oder Tastaturfokus auf einem Navigationseintrag holt dessen Bereich; die Tour holt den Bereich des nächsten Schritts. Mit Datensparmodus oder 2G-Verbindung entfällt das Vorabladen.
- **Ladezustand und Fehler:** `workspace-area.tsx` zeigt einen Platzhalter in voller Höhe (`role="status"`), Text und Symbol erst nach 300 ms. Lässt sich die Datei eines Bereichs nicht laden (offline), erscheint an seiner Stelle eine Meldung mit „Erneut versuchen“; der Rahmen mit ungespeicherten Änderungen bleibt erhalten, ein erneutes Öffnen des Bereichs versucht es von selbst.
- **Englisch:** Deutsch ist die Sprache der Quelltexte. Die englischen Wörterbücher (`src/lib/admin-i18n/*.en.ts`, rund 120 kB komprimiert) werden ausschließlich per `import()` erreicht (`catalogue.ts`): `AdminLanguageProvider` (CMS, Anmeldung, Mitgliederbereich) lädt `workspace.en.ts`, Flyer Studio und Präsentationen laden ihr eigenes Wörterbuch. Der Server kennt die Sprache aus Cookie und Einstellung und liefert eine englische Seite fertig auf Englisch aus; ihr HTML nennt die Wörterbuchdatei als Preload. Ein Wechsel im Betrieb ist eine Transition: Der deutsche Bildschirm bleibt stehen, bis das Wörterbuch da ist. Schlägt das Laden fehl, bleibt das CMS deutsch, der Sprachschalter meldet es und ein weiterer Klick auf EN versucht es erneut.

Transfergröße von JavaScript und CSS (gzip, Production-Build, Chromium, leerer Cache), vor und nach dieser Aufteilung: Anmeldeseite 362 kB → 197 kB (englisch 316 kB), Anmeldung plus Startansicht 759 kB → 410 kB ohne Vorabladen (601 kB mit Seitenübersicht, Editor und Veröffentlichungsprüfung im Leerlauf), `/admin?view=settings` angemeldet 750 kB → 423 kB.

## Daten und Kosten

Öffentliche Seiten lesen ausschließlich veröffentlichte Snapshots. Der öffentliche Index enthält Routen und SEO, keine vollständigen Seitenkörper. Seiten laden nur ihren jeweiligen Inhalt. Next Data Cache und React Request Cache vermeiden wiederholte Datenbankzugriffe; private Einstellungen und Sitzungen sind davon getrennt. Große Textsnapshots werden für den persistenten Cache komprimiert.

Das CMS lädt einen gemeinsamen Bootstrap aus Inhalt, Medien, Einstellungen und Anfragen. Tippen, Vorschau, Tour, Bildfokus und Undo/Redo benötigen keine weiteren Datenbankzugriffe. Es gibt kein Autosave pro Tastendruck und kein regelmäßiges Polling.

Postgres hält `ws_site`, `ws_records`, `ws_revisions` und `ws_limits`. SQL ist parametrisiert. Schema und Erstimport laufen nur mit `npm run db:setup` und überschreiben keinen vorhandenen Inhalt. Jede neue Website erhält ein eigenes Vercel-Projekt, ein eigenes Neon-Projekt im Free-Tarif mit eigener Datenbank sowie einen eigenen Blob-Store. Tabellen, Datenbanken oder Blob-Pfadpräfixe innerhalb von Ressourcen anderer Websites ersetzen diese Trennung nicht. Preview und Produktion sind getrennte Umgebungen; ein Preview-Branch kann zum eigenen Neon-Projekt derselben Website gehören. `.data/cms.json` ist nur für lokale Entwicklung in einem Prozess vorgesehen.

Vercel Functions und neue Speicherressourcen sollen für dieses Setup in Frankfurt liegen. Öffentliche Medien dürfen global über das CDN ausgeliefert werden. Konkrete Tarife und Kontingente vor Einrichtung prüfen; der Starter garantiert keine kostenlose Nutzung.

## Zugang, Upload und Kontakt

Der Kern enthält einen gemeinsamen Administratorzugang mit Scrypt-Passwort, gehashten zufälligen Sitzungen, HttpOnly-/SameSite-Cookies, Ablaufzeit und Passwortwechsel mit Sitzungswiderruf. Mehrere individuelle Redaktionskonten und Rollen sind eine spätere Auth-Erweiterung.

Kontaktanfragen werden vor dem optionalen Versand gespeichert. Fehler oder fehlendes SMTP verlieren die Anfrage nicht. SMTP-Zugangsdaten werden mit einem je Website unabhängigen `AUTH_SECRET` verschlüsselt. Rate-Limits und Sitzungen bleiben dauerhaft gespeichert, abgelaufene Einträge werden bereinigt.

Uploads akzeptieren auf dem Server JPEG, PNG und WebP bis 4 MiB (Vercel Functions nehmen höchstens 4,5 MB je Anfrage an). Sharp dekodiert, entfernt Metadaten, korrigiert die Orientierung, begrenzt die Bildgröße auf 2560 px und speichert WebP. Damit Fotos direkt von Handy oder Kamera hochladen, bereitet der Browser jedes Bild vorher vor (`src/lib/media-upload-prepare.ts`, Entscheidungen ohne DOM in `src/lib/media-upload-rules.ts`): Er erkennt das Format an den ersten Bytes, öffnet das Bild mit EXIF-Ausrichtung, verkleinert es auf höchstens 2560 px und speichert es als WebP (ohne WebP-Encoder im Canvas als JPEG, mit Transparenz als PNG); ist das Ergebnis größer als 3,5 MiB, sinken erst die Qualität, dann die Pixelmaße. Dateien, die die Serverregeln bereits erfüllen und höchstens 2560 px messen, gehen unverändert durch. AVIF und HEIC/HEIF werden angenommen, wenn der Browser sie öffnen kann (HEIC in Safari); sonst erklärt eine Meldung den Export als JPG. Alle Uploads in die Medienbibliothek nutzen diesen Schritt: Medien und Bildauswahl (`media-manager.tsx`, `admin-app.tsx`), der Bilddialog der Vorschau (`site/editing-fields.tsx`) und das Flyer Studio (`flyers/image-picker.tsx`, weiterhin nur JPG, PNG und WebP). Der Server bleibt maßgeblich und prüft Typ, Größe und Inhalt unverändert; Besucher laden den Vorbereitungscode nicht. Der öffentliche Blob-Store ist ausschließlich für öffentliche Medien bestimmt. Private Kundendokumente brauchen einen getrennten privaten Speicher mit eigener Zugriffsprüfung.

## Erweiterungen

Neue redaktionelle Funktionen zuerst als eigene Inhaltsverträge und Servermodule ergänzen. Ereignisverarbeitung wird erst für tatsächlich asynchrone Geschäftsprozesse eingeführt; Kontaktformular und CMS benötigen keine allgemeine Queue-Plattform. Portal-/CRM- und Abrechnungserweiterungen haben eigene Berechtigungen und Transaktionen. Bauanleitungen: `docs/recipes/`.

Das Sprachfeld bereitet Inhalte vor; vollständige Mehrsprachigkeit erfordert eigene Routen, Übersetzungsbeziehungen und `hreflang`. `llms.txt` ergänzt lesbare Inhalte und strukturiertes Markup, garantiert aber keine Sichtbarkeit in KI-Antworten.

## Optionale Creator- und Shop-Module

Creator-Inhalte bleiben in config/pages/sections und durchlaufen die gemeinsame Validierung, Registry, Capability-Zuordnung und direkte Bearbeitung. Die Module sind standardmaessig aus. Privater Commerce-Zustand verwendet einen atomaren Compare-and-swap-Datensatz, getrennt von veroeffentlichten Snapshots. Die oeffentliche Editor-Demo verwendet denselben PageEditor mit ausschliesslich sitzungslokalen Medien- und Speicheradaptern. Details, Grenzen und Einrichtung: [Creator-Module](creator-modules.md).
