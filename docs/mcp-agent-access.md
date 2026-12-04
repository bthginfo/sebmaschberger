# KI verbinden (MCP-Zugang des CMS)

Über MCP arbeitet eine externe KI mit den CMS-Werkzeugen: Claude, ChatGPT, Gemini, Microsoft Copilot oder ein eigenes Programm. Sie nutzt ihr eigenes Modell und Abonnement; das CMS braucht dafür keinen KI-API-Schlüssel und schaltet keinen Chat im CMS ein. Der vorhandene API-Assistent im CMS ist ein getrennter, optionaler Weg mit eigener OpenAI- oder Anthropic-Konfiguration.

Jede Verbindung arbeitet nur mit den freigegebenen Rechten, schreibt ausschließlich Entwürfe und veröffentlicht nie selbst.

## Im CMS: „KI & Agenten“

Adresse: `/admin/agents` (Ansicht `agents`). Nur Inhaberinnen und Inhaber.

1. Schalter **KI-Verbindungen erlauben** einschalten. Aus bedeutet: kein Zugriff von außen, Metadaten und Endpunkte antworten mit 404, bestehende Verbindungen sind pausiert.
2. Unter **Mit welcher KI arbeiten Sie?** den Anbieter wählen. Jede Kachel zeigt die Schritte im jeweiligen Produkt mit kopierbarer Serveradresse `https://<domain>/api/mcp`.
3. Bei OAuth-Anbietern öffnet sich beim Verbinden die **Freigabeseite des CMS** (`/admin/agents/authorize`): anmelden, Adresse prüfen, Rechte ankreuzen (nur „Seiten lesen“ ist vorgewählt), Gültigkeit wählen, bei selbst registrierten Clients und Clients mit Metadaten-Dokument „Ich kenne diese Anwendung“ bestätigen, „Zugriff erlauben“. Die Verbindung erscheint danach unter **Verbundene KIs** mit Weg (Claude-Connector, ChatGPT, OAuth-App, API-Schlüssel), Rechten in Klartext, „verbunden seit“, „zuletzt genutzt“ und **Trennen**.
4. **Für Entwickler (Claude Code, API, eigene Agenten):** API-Schlüssel als Bearer-Token, Serveradresse, Befehle für Claude Code und Gemini CLI, OpenAI-Responses-Werkzeug, JSON-Vorlage, OAuth-Apps und die Adressen für die manuelle Einrichtung.

Deep-Links für andere Bereiche (z. B. „KI verbinden“ und die Karte „Mit KI arbeiten“ im Präsentations-Studio): `/admin/agents#claude`, `#chatgpt`, `#gemini`, `#copilot`, `#entwickler` öffnen die jeweilige Anleitung; `#verbunden` springt zur Liste. Die Seite scrollt dorthin, sobald ihre Daten geladen sind; auch beim Wechsel aus einem anderen Bereich des CMS bleibt die Adresse `/admin/agents`. Die Seite lädt ihre Daten neu, wenn das Fenster wieder sichtbar wird (z. B. nach der Freigabe in einem anderen Tab); kein Polling.

Rechte (wie im Schlüsseldialog und auf der Freigabeseite): „Seiten lesen“ (`cms:read`, immer dabei), „Texte und Seiten als Entwurf ändern“ (`cms:draft`), „Social-Entwürfe anlegen“ (`social:draft`), „Webanalyse lesen“ (`analytics:read`), „Präsentationen lesen“ / „Präsentationen erstellen und ändern“ (`presentations:read`/`presentations:write`, nur mit aktivem Präsentations-Studio). Gültigkeit 1, 7, 30, 90, 180 oder 365 Tage oder **Endless** (bis zum Widerruf; nur API-Schlüssel – OAuth-Verbindungen enden nach höchstens 365 Tagen).

## Je Anbieter

Stand der Anbieterangaben: Dezember 2026. Menübezeichnungen ändern sich; maßgeblich ist die Dokumentation des Anbieters. **Live geprüft** ist nur, was unter [Prüfung](#prüfung) steht; alles andere ist nach Herstellerdoku beschrieben und **nicht live verifiziert**.

### Claude

- **claude.ai, Claude Desktop, Claude-App (OAuth, kein Schlüssel):** claude.ai → **Anpassen → Connectors** (`claude.ai/customize/connectors`) → **„+“/Hinzufügen → Benutzerdefinierten Connector hinzufügen** → Name und `https://<domain>/api/mcp` eintragen, Client-ID/Secret leer lassen → **Hinzufügen** → **Verbinden** → CMS-Freigabe → „Zugriff erlauben“. Im Chat über „+“ → Connectors einschalten. Team/Enterprise: Inhaber fügt den Connector unter **Organisationseinstellungen → Connectors** hinzu, danach verbindet sich jede Person selbst. Claude identifiziert sich mit seinem Client ID Metadata Document `https://claude.ai/oauth/mcp-oauth-client-metadata` (Rückleitung `https://claude.ai/api/mcp/auth_callback`); ohne CIMD-Unterstützung fiele Claude auf DCR zurück.
- **Claude Code (Schlüssel):** `claude mcp add --transport http website https://<domain>/api/mcp --header "Authorization: Bearer <API-Schlüssel>"`, danach `/mcp`. Claude Code kann alternativ OAuth (eigenes CIMD `https://claude.ai/oauth/claude-code-client-metadata`, Rückleitung `http://localhost:<port>/callback`; die Freigabeseite warnt bei Rückleitungen auf dieses Gerät).
- **Claude Desktop mit Schlüssel** (nur wenn kein Connector gewünscht ist): `mcp-remote` als Adapter, siehe [Präsentations-Studio → Mit KI nutzen](presentation-studio.md#mit-ki-nutzen).

### ChatGPT (nicht live verifiziert)

ChatGPT im Browser, je nach Tarif im Entwicklermodus (Planverfügbarkeit laut OpenAI prüfen). Nach OpenAI-Doku: chatgpt.com → falls nötig **Einstellungen → Apps → Erweiterte Einstellungen → Entwicklermodus** → eigene App bzw. eigenen MCP-Server anlegen („+“/„App erstellen“, neuere Oberflächen unter `chatgpt.com/plugins`) → Name, Server-URL `https://<domain>/api/mcp`, Authentifizierung **OAuth**, Client-ID/Secret leer → Risiko-Hinweis bestätigen, erstellen → **Verbinden** → CMS-Freigabe. Im Chat über „+“ oder „@“ auswählen. Schreibende Werkzeuge bestätigt ChatGPT vor der Ausführung (unsere Lese-Werkzeuge tragen `readOnlyHint`).

Technisch: ChatGPT bevorzugt CIMD mit `client_id` `https://chatgpt.com/oauth/client.json` (Rückleitung `https://chatgpt.com/connector_platform_oauth_redirect`, weil das CMS `iss` sendet). Das Dokument nennt `private_key_jwt` als Vorzug und `none` unter `token_endpoint_auth_methods_supported`; der Schnitt mit diesem Server ist `none` (öffentlicher Client mit PKCE). Fällt ChatGPT auf DCR zurück, registriert es sich je Verbindung, ggf. mit `https://chatgpt.com/connector/oauth/{callback_id}`; das CMS prüft exakt gegen die registrierte Adresse.

### Gemini (nicht live verifiziert)

- **Gemini Enterprise / Connected Apps:** Ein Administrator legt in der Google-Konsole die Verbindung mit `https://<domain>/api/mcp` an. Google entdeckt `/.well-known/oauth-authorization-server` und registriert sich per DCR (laut Google derzeit auch bei CIMD erforderlich). Verlangt die Konsole Client-ID/Secret: unter **Gemini** im CMS eine **OAuth-App** anlegen, dort die Redirect-URI aus der Google-Konsole eintragen (Google nennt Muster wie `https://oauth-redirect.googleusercontent.com/r/…`; eingetragen wird die exakte Adresse), Client-ID, Secret, Autorisierungs- und Token-URL in Google übernehmen. Google erwartet für dauerhafte Verknüpfungen einen gleichbleibenden Refresh-Token: Für vertrauliche Clients (mit Secret) rotiert das CMS ihn nicht. Beim Trennen ruft Google den Widerrufs-Endpunkt auf.
- **Gemini CLI:** `settings.json` → `{"mcpServers":{"website":{"httpUrl":"https://<domain>/api/mcp","headers":{"Authorization":"Bearer <API-Schlüssel>"}}}}`. Ohne `headers` versucht die CLI OAuth mit Discovery und DCR (`/mcp auth website`, Rückleitung auf localhost).
- **Gemini API / SDK:** Mit dem offiziellen MCP-SDK eine Sitzung zur Serveradresse mit `Authorization: Bearer <API-Schlüssel>` öffnen und deren Werkzeuge an das Modell übergeben.

### Microsoft Copilot Studio (nicht live verifiziert)

Agent öffnen → **Tools → Tool hinzufügen → Neues Tool → Model Context Protocol** → Name, Beschreibung, Server-URL → Authentifizierung **OAuth 2.0**: zuerst **Dynamische Ermittlung** (Discovery + DCR). Bei **Manuell**: im CMS unter **Microsoft Copilot** eine OAuth-App anlegen (Rückleitung zunächst leer), Client-ID, Client-Secret, Autorisierungs-URL, Token-URL (auch als Refresh-URL) und Scopes übernehmen, **Erstellen**, die angezeigte Rückruf-URL bei der OAuth-App unter „Rückleitungsadressen“ ergänzen. Einschränkung: Das CMS verlangt immer PKCE mit S256; Anbieterberichte nennen Copilot-Studio-Konfigurationen ohne PKCE – dann lehnt das CMS die Anmeldung ab.

### Programme und APIs ohne Chat-Oberfläche

- **OpenAI Responses API:** `tools: [{ "type": "mcp", "server_label": "website", "server_url": "https://<domain>/api/mcp", "authorization": "<API-Schlüssel>", "require_approval": "always" }]`. OpenAI dokumentiert für das Token das Feld `authorization` (kein `headers`); es muss in jeder Anfrage mitgesendet werden. Nicht live verifiziert.
- **Eigene Agenten:** offizielles MCP-SDK, Streamable HTTP, Header `Authorization: Bearer <API-Schlüssel>`; oder OAuth über Discovery (der `OAuthClientProvider` des SDK funktioniert ohne Anpassung, siehe Tests).
- Die JSON-Vorlage („Für Entwickler“) ist ein Beispiel für Clients mit `mcpServers`-Konfiguration; `CMS_MCP_API_KEY` im Secret-/Umgebungsvariablenbereich setzen.

Mit „Lies die Seitenübersicht“ beginnen. Danach eine kleine Textänderung als Entwurf verlangen und im CMS prüfen.

## Werkzeuge und Grenzen

| Werkzeug | Recht | Ergebnis |
|---|---|---|
| cms_workspace | cms:read | Gespeicherte Seitenübersicht, Revision und reale Abschnittsbibliothek |
| cms_read_page | cms:read | Bearbeitbare Textfelder einer Seite oder eines Abschnitts |
| cms_help | cms:read | Bedienhilfe und erlaubte Statuszusammenfassungen |
| cms_update_text | cms:draft | Genau ein zuvor gelesenes Textfeld als Entwurf |
| cms_create_page | cms:draft | Neue Entwurfsseite aus tatsächlich verfügbaren Abschnitten |
| cms_create_social_draft | social:draft | Neuer bearbeitbarer Studio-Entwurf, wenn dieses CMS das Social-Studio besitzt |
| cms_analytics | analytics:read | Aggregierte Webanalyse mit Zeitraum und Filtern |
| presentation_list | presentations:read | Präsentationen mit id, Titel, Folienzahl, Revision und letzter Änderung (nur mit aktivem Präsentations-Studio) |
| presentation_read | presentations:read | Folienskript, Revision, Gliederung mit Folien-ids, offene Kommentare und Prüfhinweise |
| presentation_validate | presentations:read | Prüft und bereinigt ein Folienskript wie das Studio, speichert nichts |
| presentation_catalog | presentations:read | Layouts, Vorlagen (mit Skript), Elemente und Symbole, kompakt und filterbar |
| presentation_guide | presentations:read | Markenbezogene KI-Anleitung in Teilen (Überblick, Format, Design, Story, Vorlagen, eigene Szenen) |
| presentation_link | presentations:read | CMS-Adressen zum Bearbeiten und Präsentieren (mit Anmeldung) |
| presentation_create | presentations:write | Neue Präsentation aus Folienskript oder Gliederung, im Markenlook der Website |
| presentation_update | presentations:write | Ganzes Skript oder einzelne Folien (replace, insert, remove, move) mit `baseRevision`; vorher entsteht eine Version |

`presentations:write` setzt `presentations:read` voraus; beide Rechte erscheinen nur, wenn das Präsentations-Studio aktiv ist. Ausgeschaltet bietet der Server die Präsentations-Werkzeuge nicht an. Teilen-Links, Löschen und Rechte je Präsentation bleiben Vorgänge im CMS. Werkzeuge außerhalb der Rechte einer Verbindung werden nicht angeboten (keine 403-Stufenfreigabe; mehr Rechte = neu verbinden).

Die KI formuliert selbst und ruft keinen KI-Anbieter des CMS auf. Veröffentlichung, Social-Versand, Zahlungen, Erstattungen und Zugangsdaten bleiben getrennte, bewusst ausgelöste Vorgänge. Shop- oder Anfragehilfe gibt keine vollständigen Nachrichten und Kontaktdaten weiter. Gelesene Inhalte können beim KI-Anbieter verarbeitet werden; deshalb nur benötigte Rechte erteilen.

Schreibvorgänge benötigen eine stabile eigene `operationId`; bei Wiederholung dieselbe Kennung und identische Argumente verwenden. Website-Schreibvorgänge benötigen die aktuelle Revision; Textänderungen zusätzlich den Originaltext. Gleichzeitige Änderungen werden abgewiesen. Neue Seiten werden nicht automatisch in die Navigation aufgenommen.

## OAuth (MCP-Autorisierung 2026-07-28)

Das CMS ist Autorisierungsserver für seinen eigenen MCP-Endpunkt. Aussteller (`issuer`) ist die Website-Adresse aus den Einstellungen, Ressource `<issuer>/api/mcp`. Alle Endpunkte antworten nur auf diesem kanonischen Host und nur bei erlaubten KI-Verbindungen (sonst 404).

| Endpunkt | Zweck |
|---|---|
| `POST /api/mcp` ohne gültiges Token | `401` mit `WWW-Authenticate: Bearer realm="CMS MCP", resource_metadata="<issuer>/.well-known/oauth-protected-resource/api/mcp", scope="cms:read cms:draft …"` (bei ungültigem Token zusätzlich `error="invalid_token"`) |
| `GET /.well-known/oauth-protected-resource/api/mcp` (und ohne Pfad) | RFC 9728: `resource`, `authorization_servers`, `scopes_supported`, `bearer_methods_supported` |
| `GET /.well-known/oauth-authorization-server` | RFC 8414: Endpunkte, `code_challenge_methods_supported: ["S256"]`, `token_endpoint_auth_methods_supported: ["none","client_secret_post","client_secret_basic"]`, `client_id_metadata_document_supported: true`, `authorization_response_iss_parameter_supported: true` |
| `GET /admin/agents/authorize` | Freigabeseite (Autorisierungsendpunkt), `noindex`, `no-store`, `frame-ancestors 'none'` |
| `POST /api/admin/agents/authorize` | Entscheidung der Freigabeseite (Sitzung, Origin, Nachweis) |
| `POST /api/mcp/oauth/token` | `authorization_code` und `refresh_token`, `application/x-www-form-urlencoded` |
| `POST /api/mcp/oauth/register` | Dynamic Client Registration (RFC 7591) |
| `POST /api/mcp/oauth/revoke` | Token-Widerruf (RFC 7009): beendet die Verbindung |
| `GET/POST /api/admin/agents/apps` | OAuth-Apps des Inhabers anlegen, Rückleitungen ändern, widerrufen |

**Ablauf:** 401 → Metadaten → Client-Kennung (CIMD, DCR oder OAuth-App) → Freigabeseite mit PKCE (`S256` Pflicht, `plain` abgewiesen) → Weiterleitung mit `code`, `state` und `iss` (RFC 9207, auch bei Fehlern und Ablehnung) → Token-Endpunkt → Zugriff mit `Authorization: Bearer cmsoat_…`.

**Client-Registrierung, drei Wege:**
- *Client ID Metadata Document:* `client_id` ist eine https-URL. Geladen wird nur bei angemeldetem Inhaber auf der Freigabeseite: https, Standardport, keine IP-Literale, keine lokalen Namen, alle DNS-Antworten öffentlich (kein privates, Loopback-, Link-Local-, CGNAT-, Dokumentations-, Multicast-, NAT64- oder gemapptes Netz), Verbindung genau zur geprüften Adresse (kein DNS-Rebinding), keine Weiterleitungen, höchstens 10 KB, 5 s, Cache 1–60 min nach `Cache-Control`, fehlgeschlagene Abrufe 30 s (kein wiederholtes Laden durch Neuladen der Seite). `client_id` im Dokument muss exakt übereinstimmen, `client_secret` ist verboten, Rückleitungen müssen https oder Loopback sein. Die Freigabeseite nennt den geprüften Host („Name laut claude.ai, Angaben von dort geladen“).
- *Dynamic Client Registration:* nur https- oder `http://localhost`/`127.0.0.1`/`[::1]`-Rückleitungen, 10 Registrierungen je Stunde und Netz, höchstens 200 Registrierungen. Eine neue Registrierung wird nie wegen Platzmangels abgelehnt: Die älteste unbenutzte weicht (danach die am längsten unbenutzte), Registrierungen hinter einer aktiven Verbindung bleiben. Nie benutzte werden nach 15 Minuten gelöscht (Cleanup), benutzte 30 Tage nach ihrer letzten Verbindung. Vertrauliche Clients müssen die registrierte Methode verwenden (`client_secret_basic` oder `client_secret_post`, nie beide in einer Anfrage). Ohne `token_endpoint_auth_method` gilt RFC 7591 (`client_secret_basic` mit Secret).
- *OAuth-App des Inhabers:* für Oberflächen, die Client-ID und Secret verlangen (Gemini Enterprise, Copilot Studio). Name, exakte Rückleitungen (auch nachträglich), Secret `cmsmcs_…` einmalig angezeigt und als Hash gespeichert (Basic oder im Formular, weil Konsolen sich unterscheiden), höchstens 20 aktive Apps, Widerruf beendet alle damit freigegebenen Verbindungen sofort.

Rückleitungen werden exakt verglichen (keine Host-Liste); nur Loopback-Adressen gelten portunabhängig (RFC 8252 §7.3, für Claude Code). Der Host der Rückleitung steht groß auf der Freigabeseite; bei Loopback und bei abweichendem Kennungs- und Rückleitungs-Host erscheint eine Warnung.

**Freigabeseite:** verlangt eine CMS-Sitzung, Zustimmen nur als Inhaber. Das Sitzungs-Cookie ist `SameSite=Strict`; öffnet claude.ai die Seite, sendet der Browser es nicht. Die Seite leitet deshalb einmal per Meta-Refresh auf sich selbst (gleiche Herkunft, Marke `ws_hop`), dann ist die Sitzung da; ohne Sitzung folgt die Anmeldung mit Rückkehr (`/admin/login?next=` nur für die Freigabeseite). Die Entscheidung trägt einen HMAC-Nachweis über Sitzung und alle Parameter (15 min, Schlüssel mit `AUTH_SECRET`) und wird mit Same-Origin-Prüfung gesendet; die Seite ist nicht einbettbar.

Weil der Sprung auch in einem Fenster wirkt, das eine fremde Seite öffnet (Doppelklick-Jacking), schützt sich die Seite selbst: Oben steht der geprüfte Host (Metadaten-Dokument, sonst Rückleitung), der Name eines selbst registrierten Clients ist als „nicht bestätigt“ markiert, und ein Name, der Claude, ChatGPT, Gemini oder Copilot (bzw. Anthropic, OpenAI, Google, Microsoft) nennt, ohne von deren Hosts zu kommen, löst eine Warnung aus (auch mit verwechselbaren Zeichen). Die Verbindung heißt standardmäßig nach dem Host. Nur „Seiten lesen“ ist vorgewählt; angefragte Rechte sind markiert, nicht angekreuzt. „Zugriff erlauben“ wird erst aktiv, wenn die Seite 1 s sichtbar und im Fokus war und auf ihr eine echte Bewegung (≥ 8 px), ein Klick oder Tipp außerhalb der Schaltfläche oder ein Tastendruck stattfand; Verlassen des Fensters setzt beides zurück (`src/lib/agents/consent-guard.ts`). Selbst registrierte Clients und Clients mit Metadaten-Dokument brauchen zusätzlich „Ich kenne diese Anwendung“ – auch serverseitig geprüft. Fehler solcher Clients leiten nie automatisch weiter: Die Seite zeigt den Fehler und einen Link „Zurück zu <Host>“. Nur OAuth-Apps des Inhabers erhalten Fehler nach RFC 6749 per Weiterleitung.

**Codes und Tokens:** Codes 256 Bit, 60 s, einmalig, gebunden an Client, exakte Rückleitung, PKCE-Challenge, Rechte und Ressource. Verbraucht wird ein Code nur durch eine Einlösung, die alle Bindungen erfüllt (atomar geprüft); wer den Code nur gesehen hat, kann ihn nicht „verbrennen“. Eine zweite passende Einlösung (mit Verifier) widerruft die daraus entstandene Verbindung – auch, wenn sie eintrifft, während die erste noch läuft. Eine nicht passende spätere Einlösung wird nur abgewiesen. Client-Authentifizierung geht vor: Wer das Secret nicht kennt, kann den Code einer vertraulichen App nicht verbrauchen. Zugriffstokens gelten eine Stunde und nur für `<issuer>/api/mcp` (Ressource beim Ausstellen gespeichert und bei jeder Anfrage verglichen). Refresh-Tokens öffentlicher Clients rotieren bei jeder Nutzung; die letzten 50 ersetzten bleiben als Hash bekannt, und wer einen davon vorlegt, beendet die Verbindung (Audit `REFRESH_REUSED`). Innerhalb von 60 s nach einer Rotation erhält der gerade ersetzte Token genau dieselbe Antwort noch einmal (verlorene Antwort, zwei parallele Erneuerungen; Audit `REFRESH_REPLAY`) – nie einen zweiten Zweig. So hält ein Angreifer mit einem gestohlenen Token höchstens dasselbe wie der Client, und sobald beide auseinanderlaufen, endet die Verbindung. Vertrauliche Clients behalten ihren Refresh-Token (gebunden an das Secret). Jede Verbindung endet mit der gewählten Gültigkeit (höchstens 365 Tage), durch „Trennen“, durch Widerruf der App oder durch `POST /api/mcp/oauth/revoke`; Widerruf wirkt bei der nächsten Anfrage.

**Gespeichert** (alles in `ws_records`, Geheimnisse nur als SHA-256): Verbindungen als normale Einträge in `mcp-control` (Feld `oauth` mit Client, Rückleitungs-Host, Weg), `mcp-oauth-clients` (Registrierungen und Apps), `mcp-oauth-codes`, `mcp-oauth-grants` (Hashes der Zugriffs-, Refresh- und ersetzten Refresh-Tokens; die Antwort der letzten Rotation 60 s lang mit AES-GCM versiegelt, Schlüssel aus dem ersetzten Token und `AUTH_SECRET`), Audit in `mcp-audit` (`oauth_token`, `oauth_revoke` mit Code wie `REFRESH_REUSED`, `REFRESH_REPLAY`, `CODE_REUSED`). Der tägliche Cleanup (`/api/internal/cleanup`) entfernt abgelaufene Codes, Token-Sätze beendeter Verbindungen, versiegelte Antworten nach ihrer Minute und ungenutzte Registrierungen. Metadaten und die 401-Antwort lesen Schalter, Rechte und Website-Namen aus einem getaggten Cache (`ws-mcp-discovery`), und zwar aus der **veröffentlichten** Konfiguration; Umschalten und Veröffentlichen erneuern ihn (`ws-published`), Abrufe von Bots wecken die Datenbank nicht.

## Betrieb und Sicherheit

Standard: aus, keine Schlüssel, keine Apps. Geheimnisse liegen nicht im Website-Dokument. Gespeichert werden SHA-256-Hashes zufälliger 256-Bit-Werte. Kanonische Host-/Origin-Prüfung, private Antworten, begrenzte Request-Größe (ein Folienskript bis 600 KB in UTF-8-Bytes plus JSON, zusammen höchstens rund 0,95 MB), Ratenbegrenzung (MCP 120/min je Netz, Token 60/min, Registrierung 10/h, Widerruf 30/min, Freigabe 20/min) und Prüfung pro Werkzeug gehören zum Transport. Die Werkzeugliste (sie liest die Moduleinstellungen aus der Datenbank) entsteht erst nach Herkunft, Token und Ratenbegrenzung. Widerruf und Einstellungen werden bei Schreibvorgängen atomar mitgeprüft. Eine Anfragefreigabe gilt höchstens 60 Sekunden. Sicherheitsprüfung des OAuth-Teils (Dezember 2026): Wiederverwendung jedes ersetzten Refresh-Tokens widerruft die Verbindung, die 60-s-Wiederholung ist idempotent; Codes werden erst bei passenden Bindungen verbraucht; die Freigabeseite ist gegen Doppelklick-Jacking und Namensfälschung geschützt (siehe [Freigabeseite](#oauth-mcp-autorisierung-2026-07-28)); Fehler fremder Clients leiten nicht automatisch weiter; volle DCR-Registrierungen verdrängen die älteste unbenutzte statt abzulehnen; öffentliche Metadaten lesen nur Veröffentlichtes; OAuth-Verbindungen höchstens 365 Tage; registrierte Client-Authentifizierung wird erzwungen. Jede Stelle hat Regressionstests in `tests/agent-oauth.test.ts`. Im Kantiq-Hauptsystem muss der ausstellende Admin weiterhin berechtigt sein. Veröffentlichte Projekte verwenden HTTPS (OAuth-Endpunkte müssen per HTTPS erreichbar sein; Loopback nur lokal).

Offizielle MCP-Server-/Client-Pakete: 2.4.0. Stateless HTTP, kein offener SSE-Abokanal. Das technische Audit enthält Schlüssel-ID, Werkzeugname, Zeitpunkt und Ergebnis, keine Argumente, Zugangsdaten oder Nachrichteninhalte. Kantiq Creators verwaltet Social-Entwürfe im zentralen Kantiq-CMS; sein eigener MCP bietet dafür kein separates Studio-Werkzeug.

## Prüfung

- `tests/agent-oauth.test.ts`: Metadaten (vom offiziellen SDK-Client validiert), 401-Header, voller PKCE-Ablauf mit dem `OAuthClientProvider` des SDK inklusive Refresh, CIMD (claude.ai, Claude Code mit Loopback, ChatGPT mit `private_key_jwt`-Vorzug), DCR, OAuth-Apps mit `client_secret_post`/`client_secret_basic`, falscher Verifier, wiederverwendeter Code, falsche Rückleitung, abgelaufener Code, `iss`, Widerruf (Verbindung, App, Token-Endpunkt), Rechte, Ausschalten → 404, SSRF-Schutz, Freigabe-Nachweis und Login-Rückkehr; dazu die Befunde der Sicherheitsprüfung (Refresh-Wiederverwendung und idempotente Wiederholung, parallele Erneuerung, Code-Bindungen und Einlöse-Wettlauf, Authentifizierungsmethode, keine Fehler-Weiterleitung an fremde Clients, Herstellernamen auf fremden Hosts, Freigabe-Schutz mit Zeit und echter Interaktion, Bestätigung, 365-Tage-Grenze, DCR-Verdrängung, veröffentlichte Konfiguration, Fehler-Cache der Metadaten-Dokumente).
- Ende-zu-Ende gegen `next start` (Sandbox-Daten): offizieller SDK-Client mit OAuth-Provider, Headless-Chrome klickt die Freigabeseite (auch vom fremden Host aus, ohne zweite Anmeldung; „Zugriff erlauben“ erst nach 1 s, Mausbewegung und Bestätigung), Anmeldung mit Rückkehr, Ablehnen, CIMD mit dem echten Dokument von claude.ai und ChatGPT (Rückleitung abgefangen), OAuth-App mit `client_secret_post`, Widerruf und Ausschalten.
- Nicht live verifiziert: der echte Handshake mit claude.ai, ChatGPT, Gemini Enterprise, Copilot Studio und der OpenAI Responses API sowie deren Menüpfade.

Quellen: [MCP-Spezifikation 2026-07-28, Autorisierung](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [Claude: Authentication for connectors](https://claude.com/docs/connectors/building/authentication), [Claude: Custom connectors](https://claude.com/docs/connectors/custom/add-unlisted), [OpenAI Apps SDK: Authentication](https://developers.openai.com/apps-sdk/build/auth), [OpenAI: Developer mode](https://developers.openai.com/api/docs/guides/developer-mode), [OpenAI: MCP-Werkzeug der Responses API](https://developers.openai.com/api/docs/guides/tools-connectors-mcp), [Google: Connected apps OAuth](https://developers.google.com/connected-apps/mcp/oauth), [Gemini CLI: MCP-Server](https://geminicli.com/docs/tools/mcp-server/), [Microsoft: MCP-Server in Copilot Studio](https://learn.microsoft.com/microsoft-copilot-studio/mcp-add-existing-server-to-agent), [offizielles TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/).
