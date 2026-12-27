# Scherbensturm – Sicherheits-, DSGVO- & 2FA-Umsetzungsplan

Verbindliches Architektur- und Arbeitsdokument für die schrittweise Absicherung von **Scherbensturm / Rollenspielassistent** (`https://rollenspielassistent.de`).

**Basis-Stand:** `origin/main` nach Merge von **PR #72** und **PR #73** (`0ab47c3`).
- Baseline-Tests auf `0ab47c3`: `npm run check` (`OK 39 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`), `node scripts/test-sheet-room.mjs` (`sheet-room ok`).
- Domain & Infrastruktur bereits live und abgesichert: `https://rollenspielassistent.de` & `https://www.rollenspielassistent.de` (INWX DNS mit DNSSEC automatisch, CAA `letsencrypt.org`, SPF `v=spf1 -all`, DMARC `p=reject`), Hosting auf Netlify mit aktivem Let's-Encrypt-Zertifikat & erzwungenem HTTPS, 2FA aktiv auf INWX, Netlify, GitHub und privatem E-Mail-Postfach.

---

## 1. Nicht verhandelbare Sicherheits- & Betriebs-Leitplanken

1. **Git- & Live-Schutz:**
   - Niemals direkt auf `main` arbeiten, committen, pushen oder mergen.
   - **Jede Etappe** erhält einen eigenen Feature-Branch direkt ab dem aktuellen `origin/main` und einen eigenen Pull Request zum Testen auf der **Netlify Deploy Preview**.
   - Saubere deutsche Commits pro logischem Teilschritt; vor jedem Commit `npm run check` ausführen.
2. **100 % Abwärtskompatibilität & Zero-Lockout:**
   - Bestehende Cloud-Stores (`scherbensturm-chars`, `scherbensturm-maps`, `scherbensturm-sheet-room`) und `localStorage`-Keys bleiben zu 100 % kompatibel.
   - Keine Datenfelder stillschweigend löschen oder umbenennen.
   - Bestehende Passwörter und Accounts werden beim ersten erfolgreichen Login **nahtlos und automatisch** auf serverseitiges `scrypt`-Hashing migriert — niemand wird ausgesperrt.
3. **Keine Build-Tools zur Laufzeit:**
   - Hosting bleibt statisches HTML/CSS + native ES-Module auf Netlify (`publish = "."`, `functions = "netlify/functions"`).
   - Kein Vite/Webpack/React einführen. Einmalig vorab erzeugte statische Assets (z. B. `css/tailwind.css`, `assets/fonts/*.woff2`) werden direkt im Repo committed.
4. **Studio-Designsystem & Responsiveness (Stand PR #73):**
   - Alle neuen UI-Komponenten (Login, 2FA-Einrichtung, Admin-Verwaltung, Sicherheits-Hinweise) nutzen konsequent `--st-*`-Tokens aus `css/styles.css` und Line-SVG-Icons aus `js/icons.js` (keine Emojis in neuer UI-Chrome).
   - Dark & Light Mode, Desktop (`1280×800`), Tablet sowie Smartphone Hoch- (`390×844`) & Querformat (`844×390`), iOS-Zoom-Schutz (`font-size: 16px` auf Eingabefeldern), Safe-Area-Insets und keine doppelten Scrollbars.
5. **Keine E-Mail-Adressen & kein Mailserver (DSGVO-Datenminimierung):**
   - Die App speichert bewusst **keine E-Mail-Adressen**.
   - Wiederherstellung erfolgt über **8 Einmal-Backup-Codes**, Admin-Reset (**zufälliges 12-stelliges Einmal-Passwort** statt `1234` + `mustChangePassword`) und für `Snikkas` zusätzlich über den temporären **Netlify-Notfall-Reset** (`ADMIN_RECOVERY_CODE`).
6. **Admin-Sicherheitsmodell (verbindliche Anforderung):**
   - **Keine globale, öffentlich ratbare „Admin-Master-PIN“ mehr.**
   - Der Account **`Snikkas`** (gesteuert über `SUPER_ADMIN_USER`, case-insensitive, Default `"snikkas"`) ist **IMMER Super-Admin (Owner)**.
   - **Nur `Snikkas`** darf weitere Accounts zu **Co-Admins** ernennen oder wieder entfernen (`coAdmins`-Liste im privaten, von außen nicht erreichbaren Blob-Store `scherbensturm-auth`).
   - Co-Admins erhalten operative Admin-Rechte (z. B. Papierkorb, Kampagnen, Spieler-Reset), können aber **weder** weitere Admins ernennen/entfernen **noch** `Snikkas` herabstufen, umbenennen, löschen oder dessen Passwort/2FA zurücksetzen.
7. **Zulässige Origins (Hosting):**
   - `https://rollenspielassistent.de`
   - `https://www.rollenspielassistent.de`
   - `https://rollenspielassistent.netlify.app`
   - Netlify Deploy Previews (`https://deploy-preview-<N>--rollenspielassistent.netlify.app`) und Branch-Deploys (`https://<branch>--rollenspielassistent.netlify.app`)
   - Lokales Entwickeln/Testen (`http://localhost:*`, `http://127.0.0.1:*`)

---

## 2. Aktuelle Code-Anker (Ist-Stand nach PR #73)

**Bereits durch PR #73 umgesetzt (bewahren und darauf aufbauen):**
- `netlify/functions/sheets.mjs`: `OPTIONS`-Preflight nutzt bereits `corsHeaders(SHEET_METHODS)` (Z. 1213–1215), ebenso `netlify/functions/maps.mjs` mit `corsHeaders(MAP_METHODS)` (Z. 2899) — abgedeckt durch Test #22.
- `netlify/functions/sheets.mjs`: Erste Autorisierungs-Helfer (`extractReqAuth`, `resolveAuthContext`, `canViewerReadEnemy`, `filterPrivateNotesForViewer`, `sanitizeRegistryForNonAdmin`, `mergeFeedbackForNonAdmin`) — abgedeckt durch Test #20.

**Weiterhin offene Sicherheits- & Datenschutz-Lücken:**
- **DSGVO / Externe Anfragen beim Seitenstart:** `index.html:8–9` lädt Google Fonts (`fonts.googleapis.com`) und Tailwind Play CDN (`cdn.tailwindcss.com`).
- **CORS & Security-Header:** `netlify/lib/shared.mjs:5` setzt `Access-Control-Allow-Origin: "*"`; `netlify.toml` enthält noch keine HTTP-Security-Header / CSP.
- **Rohe Fehler-Leaks:** `sheets.mjs:1398` und `maps.mjs:2922` geben `err.message` im Klartext bei HTTP 500 zurück.
- **Spoofbare Client-Auth & Hash-Leak:**
  - `extractReqAuth` (`sheets.mjs:91–104`), `authFor` (`maps.mjs:49–66`) und `actorMayWrite` (`netlify/lib/sheet-room.mjs:43`) vertrauen noch client-gesendeten `X-Actor-User`, `X-Admin-Hash`, `body.actorUser`, `body.adminHash` (und `body.isAdmin`, solange kein `reg.adminHash` gesetzt ist).
  - `GET ?id=_lobby_meta_registry_` liefert weiterhin `adminHash` und `users[*].passHash` ungeschützt aus.
  - `GET ?id=<charId>` ohne `hasExplicitAuth` überspringt `canViewerReadEnemy` und `filterPrivateNotesForViewer` (`sheets.mjs:1226–1245`).
  - `GET` (Lobby-Übersicht) ist komplett ohne Login abrufbar (`sheets.mjs:1255–1258`).
- **Schwaches Client-Hashing & Reset:**
  - `simpleHash` (32-Bit FNV-1a) in `js/utils.js:63`.
  - Login/Registrierung im Browser (`js/app.js:9899–9978`), globale Admin-PIN im Browser (`js/modals.js:4652–4698`).
  - Admin-Passwort-Reset setzt auf `1234` (`js/app.js:6020–6028`, `js/modals.js:1839, 2231`).
- **Drittanbieter & Upload-Flächen:**
  - Vorhersehbares `ntfy.sh`-Live-Würfel-Topic (`js/cloud.js:517, 1280, 1361`).
  - YouTube Watch-Party ohne 2-Klick-Schutz (`js/map-watch.js:223–306`, `netlify/functions/maps.mjs:2255–2503`).
  - Google STUN-Server in WebRTC (`js/map-rtc.js:6–7`).
  - `image/svg+xml` in Upload-Inputs (`index.html:35`: `fileAdminIcon`, `fileTokenMarker`).

---

## 3. Etappen-Checkliste

- [x] **Etappe 1** – DSGVO-Sofortbereinigung, Security-Header, CSP & CORS-Whitelist (`security/etappe-1-headers-cors-dsgvo`)
- [x] **Etappe 2** – Serverseitige Auth, `scrypt`, `Snikkas` Super-Admin & Co-Admin-Verwaltung (`security/etappe-2-server-auth-snikkas`)
- [x] **Etappe 3** – TOTP-2FA (RFC 6238), Backup-Codes & lokaler QR-Code (`security/etappe-3-totp-2fa-ui`)
- [x] **Etappe 4** – Zero-Trust-ACLs & Login-Pflicht auf allen Backends + Admin-Backup (`security/etappe-4-zero-trust-acl`)
- [x] **Etappe 5** – Datenschutz-Feinschliff (`ntfy.sh`, YouTube, WebRTC), XSS/SVG-Audit & Endabnahme (`security/etappe-5-privacy-xss-audit`)

---

## 4. Detaillierte Etappenbeschreibung

### Etappe 1 – DSGVO-Sofortbereinigung, Security-Header, CSP & CORS-Whitelist
**Branch:** `security/etappe-1-headers-cors-dsgvo` (ab `origin/main`)
**Risiko für Daten:** Keins (reine Frontend-Asset-, Header- und CORS-Härtung).

**Aufgaben:**
1. **Google Fonts lokal einbinden:**
   - Schriftart `Inter` (Weights 400, 600, 700, 800, 900 + kursiv 400/600, Subset `latin` & `latin-ext` für Umlaute/ß) als `.woff2` unter `assets/fonts/` ablegen.
   - `@font-face`-Deklarationen mit `font-display: swap` in `css/styles.css` ergänzen und `<link href="https://fonts.googleapis.com/...">` aus `index.html` entfernen.
   - **Ziel:** 0 Requests an `fonts.googleapis.com` / `fonts.gstatic.com`.
2. **Tailwind Play CDN lokal ersetzen:**
   - Alle verwendeten Tailwind-Klassen (inkl. dynamisch in `js/**/*.js` zusammengesetzter Klassen und `darkMode: 'class'`) erfassen und eine statische, fertig kompilierte `css/tailwind.css` erzeugen und committen (inkl. kleinem Wartungs-Script `scripts/build-tailwind.mjs`, falls später neue Klassen dazukommen — **ohne** Runtime-Build-Step).
   - `<script src="https://cdn.tailwindcss.com"></script>` und das Inline-`tailwind.config`-Skript aus `index.html` entfernen und durch `<link rel="stylesheet" href="./css/tailwind.css" />` vor `./css/styles.css` ersetzen.
   - Visuell sorgfältig gegen Dark & Light Mode prüfen, damit keine Klasse fehlt (insbesondere Lobby, Charakterbogen, Studio-Dock, Modals, Karte).
3. **HTTP-Security-Header & CSP in `netlify.toml`:**
   - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: DENY`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
   - `X-Robots-Tag: noindex, nofollow`
   - `Content-Security-Policy` abgestimmt auf alle tatsächlich genutzten Quellen (lokale Skripte/Styles/Fonts, `data:`/`blob:` für Avatare/Kartenbilder, `https://ntfy.sh`, `https://www.youtube-nocookie.com` / `https://www.youtube.com` / `https://i.ytimg.com` für Watch-Party — solange Etappe 5 noch nicht umgebaut hat). Inline-Styles (`'unsafe-inline'` bei `style-src`) vorerst zulassen, da die App dynamische Theme-Vars/Inline-Styles nutzt; `script-src` möglichst eng halten (`'self'`, ohne `cdn.tailwindcss.com`).
4. **CORS-Origin-Whitelist in `netlify/lib/shared.mjs`:**
   - `corsHeaders(methods, req)` und `json(data, status, methods, req)` so erweitern, dass `Origin` gegen die Whitelist (Abschnitt 1.7) geprüft wird statt `"*"`.
   - Bei erlaubter Origin: genau diese Origin spiegeln + `Vary: Origin` + `Access-Control-Allow-Credentials: true`.
   - Bei fehlendem Origin-Header (Same-Origin-GET/Tests/Server-zu-Server): kein Wildcard-Header nötig (Tests entsprechend kompatibel halten).
   - `OPTIONS`-Preflight-Fixes aus PR #73 (`sheets.mjs`, `maps.mjs`) prüfen, beibehalten und `req` an `corsHeaders` / `json` durchreichen (auch in `sheet-room.mjs`).
5. **Keine rohen Fehler-Leaks:**
   - In `sheets.mjs:1398` und `maps.mjs:2922` technische Details serverseitig per `console.error(...)` loggen und an den Client nur eine sichere generische Meldung (`"Interner Serverfehler."`) zurückgeben.
6. **Tests anpassen/ergänzen:**
   - Test #22 in `scripts/test-themes-forms-campaigns.mjs` an die Origin-Whitelist anpassen und Negativtest für fremde Origins (`https://evil.example`) ergänzen.

---

### Etappe 2 – Serverseitige Auth, `scrypt`, `Snikkas` Super-Admin & Co-Admin-Verwaltung
**Branch:** `security/etappe-2-server-auth-snikkas` (ab `origin/main` nach Merge von Etappe 1)
**Vorab-Check für den Nutzer (in Netlify UI, 1 Minute):**
- Vor dem Merge/Test der Preview im Netlify-Dashboard (*Project configuration → Environment variables*) setzen:
  - `AUTH_SECRET` = 64 zufällige Hex-Zeichen (Agent liefert einen Einzeiler zum Erzeugen; niemals im Repo/Chat speichern!).
  - Optional `SUPER_ADMIN_USER` = `snikkas` (Default ist ohnehin `snikkas`).
- Vorab einmal das bisherige Cloud-Backup / JSON-Export sichern.

**Aufgaben:**
1. **Privater Auth-Store `scherbensturm-auth`** (getrennt von `scherbensturm-chars`, über `sheets.mjs` unerreichbar):
   - Speichert pro User (`username.toLowerCase()`): `passwordHash` (`scrypt` + 16-Byte zufälligem Salt + Cost-Parametern), `role` (`"user"`), `mustChangePassword`, `sessionVersion`, `totp` (für Etappe 3 vorbereitet), `backupCodes` (für Etappe 3 vorbereitet), `failedLogins`, `lockedUntil`, `migratedFromLegacyAt`.
   - Globale Auth-Konfiguration (`_config_`): `coAdmins: []`, `inviteCodeHash`, `liveDiceTopic` (für Etappe 5 vorbereitet), `legacyAdminMigrated`.
2. **Neues Krypto-Modul `netlify/lib/auth-crypto.mjs`** (ausschließlich `node:crypto`, 0 neue npm-Pakete):
   - `hashPassword` / `verifyPassword` via `crypto.scrypt` + `timingSafeEqual`.
   - `deriveKey` via HKDF aus `AUTH_SECRET` + `encryptJson` / `decryptJson` via **AES-256-GCM** (für TOTP-Secrets in Etappe 3).
   - `signSessionToken` / `verifySessionToken` (HMAC-SHA256, `exp`, `user`, `sv` = Session-Version, `mfaPassed`).
   - Cookie-Helfer: `__Host-st_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`) auf HTTPS, `st_session` (`HttpOnly; SameSite=Lax; Path=/`) nur auf `http://localhost` / `http://127.0.0.1`.
   - RFC-6238 TOTP-Helfer + Replay-Schutz (`lastTotpStep`) + 8 Einmal-Backup-Codes (SHA-256 gehasht mit `AUTH_SECRET`) — getestet in dieser oder Etappe 3.
   - Brute-Force-Limiter (pro Account & gesalzenem IP-Hash, kein Klartext-IP-Speicher!).
   - Sicheres Einmal-Passwort (`crypto.randomBytes`, 12 Zeichen, gut lesbar).
3. **Neues Session-Modul `netlify/lib/session.mjs`:**
   - `getSuperAdminKey()` aus `process.env.SUPER_ADMIN_USER || "snikkas"`.
   - `isSuperAdmin(username)`, `isEffectiveAdmin(username, authConfig)` (`isSuperAdmin || coAdmins.includes(low)`).
   - `resolveSession(req, authStore)`: prüft Signatur, Ablauf, `sessionVersion` und gibt `{ authenticated, user, userKey, isSuperAdmin, isAdmin, mfaPassed, mustChangePassword }` zurück — oder `null`.
4. **Neue Netlify Function `netlify/functions/auth.mjs`:**
   - `action: "me"` – aktueller Sitzungsstatus (inkl. `isSuperAdmin`, `isAdmin`, `has2fa`, `inviteRequired`, `mustChangePassword`).
   - `action: "login"` – Passwortprüfung gegen `scherbensturm-auth`; **Zero-Lockout-Auto-Migration**: existiert der Account nur in `_lobby_meta_registry_.users` mit altem `simpleHash(pw)`, wird er nach Prüfung einmalig in `scherbensturm-auth` mit `scrypt` übernommen. (Sonderfall: `Snikkas` kann beim allerersten Login auch die alte `adminHash`-PIN nutzen, falls `Snikkas` noch kein eigenes Passwort hatte.) Falls 2FA aktiv → `needs2fa: true` + kurzlebiges `mfa_pending`-Cookie (Etappe 3).
   - `action: "register"` – prüft **Gruppen-Einladungscode** (falls gesetzt; Default: erforderlich, Ausnahme Bootstrap wenn 0 Accounts existieren) + Passwort-Mindestlänge ≥ 8 + Reservierung von `Snikkas` (kein Fremder kann sich als `Snikkas` registrieren, falls bereits existent oder reserviert).
   - `action: "logout"` & `action: "logoutAll"` (erhöht `sessionVersion`).
   - `action: "changePassword"` (aktuelles Passwort nötig außer bei `mustChangePassword`).
   - `action: "adminResetPassword"` (nur `isAdmin`; Co-Admins dürfen **`Snikkas` nicht** zurücksetzen!) → erzeugt 12-stelliges zufälliges Einmal-Passwort + setzt `mustChangePassword: true` + invalidiert alte Sessions des Ziel-Users.
   - `action: "setCoAdmin"` (**exklusiv `isSuperAdmin` = `Snikkas`**): Co-Admin hinzufügen/entfernen (`Snikkas` selbst nicht entfernbar).
   - `action: "setInviteCode"` (nur `isAdmin`, idealerweise `Snikkas`): Gruppen-Einladungscode setzen/rotieren/anzeigen (Hash speichern).
   - `action: "emergencyRecovery"`: funktioniert **ausschließlich**, wenn in Netlify temporär `ADMIN_RECOVERY_CODE` gesetzt ist (mind. 20 Zeichen, `timingSafeEqual`). Setzt Passwort von `Snikkas` neu (und auf Wunsch 2FA zurück) und warnt deutlich, die Env-Var sofort wieder zu entfernen.
5. **Hash-Leak in `sheets.mjs` sofort stoppen:**
   - Beim Ausliefern von `_lobby_meta_registry_` (`GET ?id=_lobby_meta_registry_`) serverseitig `adminHash` und alle `users[*].passHash` **entfernen**.
   - Beim Schreiben von `_lobby_meta_registry_` (`POST`) noch nicht migrierte Legacy-Hashes serverseitig aus `prevBlob` bewahren, bis alle Accounts migriert sind.
6. **Frontend-Integration (`js/cloud.js`, `js/app.js`, `js/modals.js`, `js/account.js`):**
   - Login/Register/Passwortänderung/Passwort-Reset auf `/.netlify/functions/auth` umstellen (`credentials: 'include'`).
   - Alte globale „Admin-Master-PIN“-Eingabemaske entfernen; Admin-Status kommt direkt aus der Server-Session von `Snikkas` / Co-Admins.
   - Im Admin-Panel (Studio-UI, `--st-*`, `js/icons.js`):
     - Sektion **„Administratoren“** (sichtbar/steuerbar **nur für `Snikkas`**): zeigt `Snikkas` (fester Inhaber, nicht entfernbar) + Liste aller Co-Admins mit Hinzufügen/Entfernen.
     - Sektion **„Einladungscode“** für neue Registrierungen.
     - Sicherer Passwort-Reset (**Einmal-Passwort kopierbar im Modal** statt `PW→1234`!).
   - Erzwungener Passwortwechsel-Dialog bei `mustChangePassword: true`.
7. **Automatisierte Test-Suite `scripts/test-security-auth.mjs`:**
   - `scrypt`-Roundtrip, Cookie-Signatur/Manipulation/Ablauf, `sessionVersion`-Revocation, Auto-Migration eines Legacy-`simpleHash`-Users, Einladungscode-Pflicht, `Snikkas`-Garantie, Co-Admin-Grenzen (Co-Admin kann keinen Co-Admin ernennen, kann `Snikkas` nicht zurücksetzen/entfernen), `emergencyRecovery` nur mit Env-Var, Hash-Stripping in `sheets.mjs`.

---

### Etappe 3 – TOTP-2FA (RFC 6238), Backup-Codes & lokaler QR-Code
**Branch:** `security/etappe-3-totp-2fa-ui` (ab `origin/main` nach Merge von Etappe 2)

**Aufgaben:**
1. **Backend-2FA-Endpunkte in `netlify/functions/auth.mjs`:**
   - `totpSetupStart`: generiert 160-Bit-Base32-Secret, speichert es AES-256-GCM-verschlüsselt als `pending`, liefert `otpauth://totp/Scherbensturm:<user>?secret=...&issuer=Scherbensturm` + Secret für manuelle Eingabe.
   - `totpSetupConfirm`: aktiviert 2FA **erst nach einem gültigen 6-stelligen TOTP-Code** (Aussperr-Schutz!), erzeugt 8 Einmal-Backup-Codes (speichert nur deren Hashes), erhöht `sessionVersion` und gibt die Backup-Codes **genau einmal** zurück.
   - `verify2fa`: zweiter Login-Schritt mit `mfa_pending`-Cookie (max. 5 Min. gültig, eigenes Rate-Limit); akzeptiert TOTP (Zeitfenster ±1 Step, Replay-Schutz über `lastTotpStep`) **oder** ungenutzten Backup-Code (wird sofort verbraucht!).
   - `totpDisable`: erfordert Passwort + gültigen TOTP- oder Backup-Code.
   - `regenerateBackupCodes`: erfordert Passwort + gültigen TOTP-Code.
   - `adminReset2fa`: nur `isAdmin`; **`Snikkas` darf niemals von Co-Admins zurückgesetzt werden!**
2. **Lokaler QR-Code-Generator (0 externe QR-Dienste!):**
   - Schlankes, auditierbares ES-Modul `js/vendor/qrcode-mini.js` (erzeugt SVG lokal im Browser aus dem `otpauth://`-String — das 2FA-Secret verlässt niemals dein Gerät!).
3. **Studio-UI (`js/modals.js`, `js/account.js`, `js/lobby.js`, `css/styles.css`):**
   - Im eigenen **Benutzerprofil**: Karte „Zwei-Faktor-Authentifizierung (2FA)“ mit Status-Badge, Einrichtungsschritt (QR-Code + manueller Key + Code-Eingabe `inputmode="numeric" autocomplete="one-time-code"` + `font-size: 16px`), einmalige Anzeige + TXT-Download der 8 Backup-Codes mit Bestätigungs-Checkbox.
   - Im **Login**: Zweiter Schritt „6-stelliger Code oder Backup-Code“ mit sauberem Zurück-Button.
   - Im **Admin-Panel**: Dezenter Sicherheits-Hinweis für `Snikkas`, solange 2FA noch nicht aktiv ist; Button „2FA zurücksetzen“ bei Spielern (nicht bei `Snikkas` für Co-Admins).
4. **Tests in `scripts/test-security-auth.mjs`:**
   - RFC-6238-Testvektoren, Replay-Blockade, Backup-Code-Einmaligkeit, `pending`-Secret schützt vor Aussperren, `verify2fa` ohne/mit abgelaufenem `mfa_pending`, Co-Admin darf `Snikkas`-2FA nicht zurücksetzen, Live-Browser-Test Desktop + Mobil + Dark/Light Mode.

---

### Etappe 4 – Zero-Trust-ACLs & Login-Pflicht auf allen Backends + Admin-Backup
**Branch:** `security/etappe-4-zero-trust-acl` (ab `origin/main` nach Merge von Etappe 3)
**Hinweis:** Vor dem Merge **noch einmal** ein vollständiges Cloud-Backup ziehen!

**Aufgaben:**
1. **Striktes `resolveSession` auf allen Server-Endpunkten:**
   - `sheets.mjs`, `maps.mjs` und `sheet-room.mjs` akzeptieren **keinerlei** `actorUser`, `adminHash`, `isAdmin`, `X-Actor-User` oder `X-Admin-Hash` mehr aus Browser-Requests!
   - Alle Identitäts- und Rollenentscheidungen stammen **ausschließlich** aus dem signierten `HttpOnly`-Cookie + `scherbensturm-auth`.
2. **Vollständige Login-Pflicht (HTTP `401` ohne gültige Session):**
   - `GET` (Lobby-Liste), `GET ?id=...`, `GET ?trashed=1`, `POST`, `PATCH`, `DELETE` auf `sheets.mjs` → `401`, sofern nicht eingeloggt.
   - Alle Aktionen auf `maps.mjs` und `sheet-room.mjs` → `401`, sofern nicht eingeloggt.
   - Die Web-App zeigt ungemeldeten Besuchern ausschließlich den sauberen **Login-/Registrierungs-Screen** (0 Charakter-, Spieler- oder Kampagnendaten geladen).
3. **Verschärfte ACLs:**
   - **Papierkorb** (`listTrash`, `restoreSheet`, `permanentDeleteSheet`, `emptyTrash`) & System-Stores (`_power_library_`, `_patchnotes_`): nur `isAdmin`.
   - `_custom_icons_`, `_token_markers_`: nur `isAdmin` oder `isAnyGm`.
   - `_feedback_store_`: Nicht-Admins können nur eigene Einträge anhängen (`mergeFeedbackForNonAdmin`), niemals fremde lesen/löschen/überschreiben.
   - `_lobby_meta_registry_`: Nicht-Admins können weder `gmUsers`, `adminHash`, `coAdmins`, fremde `users`, fremde `campaigns` noch fremde `claims` ändern (bzw. Schutz für `Snikkas`: kein Co-Admin darf den Account `Snikkas` in der Registry löschen/umbenennen!).
   - **`DELETE` (Soft-Delete):** Nur `isAdmin`, Besitzer oder zuständiger Kampagnen-Spielleiter.
   - **`GET ?id=<charId>`:** `canViewerReadEnemy` und `filterPrivateNotesForViewer` laufen **immer** (nicht nur bei `hasExplicitAuth`).
   - Client-Code (`js/cloud.js`, `js/sheet-room.js`, `js/map.js`, `js/map-chat.js`) sendet alle Requests mit `credentials: 'include'` und entfernt die veralteten `X-Actor-User`/`X-Admin-Hash`-Header.
4. **1-Klick-Admin-JSON-Backup:**
   - Server-Aktion (nur `isAdmin`), die alle Charakterbögen + Registry (ohne Auth-Secrets/Hashes!) als herunterladbares JSON liefert — bequem vor künftigen größeren Änderungen.
5. **Umfassende Negativ-Tests in `scripts/test-security-auth.mjs`:**
   - Unauthentifizierte Zugriffe → `401`.
   - Gefälschte Header (`X-Actor-User: Snikkas`, `X-Admin-Hash: ...`, `body.isAdmin: true`) → ignoriert / `401` bzw. `403`.
   - Fremde Charaktere lesen/bearbeiten/löschen → Notizen gefiltert bzw. `403`.
   - Co-Admin versucht `Snikkas` zu löschen/umbenennen/zurückzusetzen → `403`.
   - Test #20 in `scripts/test-themes-forms-campaigns.mjs` sauber auf Session-Cookies migrieren.

---

### Etappe 5 – Datenschutz-Feinschliff, XSS/SVG-Audit & Endabnahme
**Branch:** `security/etappe-5-privacy-xss-audit` (ab `origin/main` nach Merge von Etappe 4)

**Aufgaben:**
1. **`ntfy.sh` Live-Würfel absichern (`js/cloud.js`, `netlify/functions/auth.mjs`):**
   - Vorhersehbares Topic (`scherbensturm_live_<simpleHash(origin)>`) ersetzen durch ein **256-Bit-Zufallstoken** aus `scherbensturm-auth`, das nur eingeloggte Nutzer nach Login erhalten.
   - Im Admin-Panel: **Topic rotieren** sowie Option **„Externes Live-Relay (ntfy.sh) deaktivieren“** (fällt sauber auf reines Netlify-Polling zurück → 100 % ohne Drittanbieter!).
2. **2-Klick-Schutz für YouTube Watch-Party (`js/map-watch.js`):**
   - YouTube-API / Thumbnails / `youtube-nocookie.com`-Embed werden erst nach aktivem Klick des Nutzers („YouTube-Inhalte für diese Sitzung laden“) geladen.
3. **WebRTC-Transparenz & Option (`js/map-rtc.js`):**
   - Kurzer Datenschutz-Hinweis, dass Peer-to-Peer-Verbindungen/STUN (`stun.l.google.com`) technisch IP-Adressen austauschen; optional deaktivierbar (Fallback über Server-Polling).
4. **Gezieltes XSS- & SVG-Upload-Audit:**
   - Alle `innerHTML`-Stellen mit Nutzereingaben prüfen (Namen, Notizen, Chat, Handouts, Feedback, Tooltips, `toRtfHtml`/`cleanInlineStyles`).
   - SVG-Uploads (`fileAdminIcon`, `fileTokenMarker` in `index.html:35` & Upload-Handlern) strikt gegen eingebettete `<script>`/`on*`-Handler/`javascript:`-URLs/`<foreignObject>` absichern (Sanitizer oder Konvertierung zu Raster-PNG / `sandbox`/als `<img src="data:image/svg+xml...">`).
   - Prüfen, ob CSP in `netlify.toml` weiter verschärft werden kann (z. B. `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`).
5. **Datenschutz- & Sicherheits-Hinweisseite im Info-Modal:**
   - Kurze, ehrliche Übersicht auf Deutsch über gespeicherte Daten (keine E-Mails, keine Tracker, nur technisch notwendiges Session-Cookie), optionale externe Dienste (`ntfy.sh`, YouTube, WebRTC/STUN) sowie Hinweis zu Impressum/DSGVO bei öffentlicher Nutzung.
6. **Endabnahme:**
   - Alle Tests grün (`npm run check`, `npm test`, `node scripts/test-sheet-room.mjs`, `node scripts/test-security-auth.mjs`).
   - Browser-Prüfung Desktop + Mobil Hoch/Quer, Dark/Light Mode, Netzwerk-Tab beim Erstaufruf: **0 Drittanbieter-Anfragen**, **0 JS-/CSP-Fehler**.
   - Checkliste für den Nutzer: Live-Header auf `securityheaders.com` prüfen (Ziel: A/A+), `ADMIN_RECOVERY_CODE` sicherstellen dass nicht gesetzt, optional altes `scherbensturm_live_*` vergessen.
   - Nach Abschluss von Etappe 5 dem Nutzer anbieten, temporäre Planungsdatei (`docs/SECURITY_2FA_PLAN.md`) und Skill (`scherbensturm-security-2fa`) sauber aufzuräumen (optional — die Doku darf auf Wunsch auch als Referenz bleiben).

---

## 5. Standard-Abnahmeprotokoll pro Etappe

Vor jedem Commit und PR:
1. `npm run check` (`node --check` auf alle JS/MJS-Dateien)
2. `npm test` (alle bestehenden + neuen Tests in `scripts/test-themes-forms-campaigns.mjs`)
3. `node scripts/test-sheet-room.mjs`
4. Ab Etappe 2: `node scripts/test-security-auth.mjs`
5. Live-Browser-Test auf temporärem lokalem HTTP-Server (`1280×800`, `390×844`, `844×390`, Dark & Light Mode, 0 JS-/CSP-Fehler, keine doppelten Scrollbars; Server danach sauber beenden).
6. Abschnitt `## Fortschritt & Umsetzungs-Log` unten aktualisieren und Checkbox oben auf `[x]` setzen.
7. Branch pushen & PR auf Deutsch erstellen (**niemals** automatisch mergen!).
8. Dem Nutzer eine kurze, verständliche **Test-Checkliste für die Netlify Deploy Preview** liefern.

---

## 6. Fortschritt & Umsetzungs-Log

- **2026-12-26 – Vorbereitung / Planung (`docs/security-2fa-plan`):**
  - Repository auf `origin/main` nach PR #72 & PR #73 (`0ab47c3`) synchronisiert.
  - Baseline erfolgreich verifiziert: `npm run check` (`OK 39 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`), `node scripts/test-sheet-room.mjs` (`sheet-room ok`).
  - Festgestellt, dass PR #73 den `OPTIONS`-Preflight-Bug (`corsHeaders(...)`) bereits behoben und erste Auth-Helfer eingeführt hat; alle verbleibenden Sicherheits-, DSGVO- und 2FA-Aufgaben inkl. `Snikkas` als permanentem Super-Admin & exklusivem Co-Admin-Verwalter sind sauber in 5 Etappen gegliedert.
  - Wiederverwendbarer Skill `scherbensturm-security-2fa` angelegt.
- **2026-12-26 – Etappe 1 (`security/etappe-1-headers-cors-dsgvo`):**
  - **Lokale Schriften (`assets/fonts/inter-*.woff2`, `css/styles.css`, `index.html`):** 4 variable Inter-v21-`.woff2`-Dateien (`latin` & `latin-ext`, normal 400–900 / kursiv 400–700) lokal eingebunden (`@font-face` mit `font-display: swap`); Google-Fonts-`<link>` entfernt.
  - **Statisches Tailwind CSS (`scripts/build-tailwind.mjs`, `css/tailwind.css`, `index.html`):** Tailwind Play CDN durch statisch vorkompilierte `css/tailwind.css` (Tailwind v3.4.17, 54,0 KB) ohne Runtime-Build-Step ersetzt. In `index.html` bewusst **nach** `css/styles.css` eingebunden, um die exakte Kaskadenreihenfolge des früheren `cdn.tailwindcss.com`-`<style>`-Tags zu erhalten.
  - **CSP & Inline-Handler (`netlify.toml`, `js/notes.js`, `js/lobby.js`, `js/account.js`, `js/map.js`, `js/app.js`):** Alle 12 verbliebenen HTML-Inline-Event-Attribute (`onmousedown`, `onsubmit`, `onclick`) entfernt bzw. durch Event-Delegation ersetzt (`rtf-cmd` in `mousedown`, `reload-page` in `click` & `READONLY_SHEET_ACTIONS`). HTTP-Security-Header (HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag`, enge CSP ohne `'unsafe-inline'`/`'unsafe-eval'` in `script-src`) sowie Immutable-Cache für `/assets/fonts/*` in `netlify.toml` gesetzt.
  - **CORS-Origin-Whitelist & Fehler-Schutz (`netlify/lib/shared.mjs`, `netlify/lib/sheet-room.mjs`, `netlify/functions/sheets.mjs`, `netlify/functions/maps.mjs`, `scripts/check-syntax.mjs`):** Wildcard `*` durch strikte Whitelist (`isAllowedOrigin`, `extractOrigin`, `preflightResponse`, `applyCors`, `Vary: Origin`, `Access-Control-Allow-Credentials: true`, `X-Content-Type-Options: nosniff`) ersetzt; `req` an `handleSheetRoom` durchgereicht; rohe `err.message`-Leaks auf HTTP 500 durch `console.error(...)` + `"Interner Serverfehler."` ersetzt; `netlify/lib` in `scripts/check-syntax.mjs` aufgenommen.
  - **Verifikation:** `npm run check` (`OK 41 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`, Test #22 um Whitelist-/Negativ-/Fehler-Leak-Tests erweitert), `node scripts/test-sheet-room.mjs` (`sheet-room ok` inkl. CORS-Prüfung). Live-Browser-Test unter echten CSP-Headern (`1280×800`, `390×844`, `844×390`, Dark & Light Mode, Info-/Einstellungs-Modals, Charakterbogen + Tabs + RTF-Toolbar): 0 CSP-Fehler, 0 JS-Fehler, 0 Drittanbieter-Requests beim Erstaufruf (`/`), keine doppelten Scrollbars, kein horizontales Überlaufen. (Hinweis: `ntfy.sh` bleibt wie geplant bis Etappe 5 in der CSP erlaubt.)
- **2026-12-26 – Etappe 2 (`security/etappe-2-server-auth-snikkas`):**
  - **Krypto- & Session-Basis (`netlify/lib/auth-crypto.mjs`, `netlify/lib/session.mjs`):** `node:crypto`-basiertes `scrypt`-Hashing (`N=16384, r=8, p=1`, zufälliges Salt), HKDF + AES-256-GCM, HMAC-SHA256-Session-Tokens (`__Host-st_session` auf HTTPS bzw. `st_session` lokal auf `http://localhost`), `sessionVersion`-Revocation, RFC-6238-TOTP & 8 Einmal-Backup-Codes (für Etappe 3 vorbereitet), zufällige 12-stellige Einmal-Passwörter, Einladungscode-Hashes, datenschutzfreundliches IP-HMAC-Rate-Limiting (keine Klartext-IPs), `Snikkas` Super-Admin (`SUPER_ADMIN_USER`) und `coAdmins` im privaten Store `scherbensturm-auth`.
  - **Auth-Backend (`netlify/functions/auth.mjs`):** 12 Aktionen (`me`, `login` inkl. Zero-Lockout-Auto-Migration bestehender `simpleHash`-User & einmaliger PIN-Migration exklusiv für `Snikkas`, `register` mit Einladungscode-Pflicht & Bootstrap-Ausnahme bei 0 Accounts, `logout`, `logoutAll`, `changePassword`, `adminResetPassword`, `setCoAdmin` exklusiv für `Snikkas`, `setInviteCode`, `emergencyRecovery` über temporäre `ADMIN_RECOVERY_CODE`-Env-Var ≥ 20 Zeichen, `renameUser`, `adminDeleteUser`). Fehlendes `AUTH_SECRET` antwortet sauber mit HTTP `503`.
  - **Hash-Leak geschlossen & Session-Erkennung (`netlify/functions/sheets.mjs`, `netlify/functions/maps.mjs`, `netlify/lib/sheet-room.mjs`):** `GET ?id=_lobby_meta_registry_` entfernt `adminHash` sowie sämtliche `users[*].passHash`; `POST _lobby_meta_registry_` bewahrt unmigrierte Legacy-Hashes und schützt `Snikkas` vor Co-Admins; alle drei Backends werten verifizierte `HttpOnly`-Session-Cookies via `resolveSession` aus.
  - **Studio-Frontend (`js/cloud.js`, `js/state.js`, `js/icons.js`, `js/account.js`, `js/lobby.js`, `js/shell.js`, `js/modals.js`, `js/app.js`, `js/map.js`, `js/map-chat.js`, `js/sheet-room.js`, `css/tailwind.css`):** Globale Admin-Master-PIN entfernt; Login-/Registrieren-Tabs mit Einladungscode & Notfall-Zugang; `credentials: 'include'` auf allen Backend-Aufrufen; Admin-Panel mit **„Administratoren“** (`Snikkas` fest, Co-Admins exklusiv durch `Snikkas`), **„Gruppen-Einladungscode“**, **„Einmal-PW“**-Ausgabe (Modal `adminTempPw`); erzwungener Passwortwechsel-Dialog (`forcePasswordChange`); `userProfile`-Passwortwechsel mit aktuellem Passwort + `Überall abmelden`; `CLOUD.isAdmin` nicht mehr aus `localStorage` geladen; Registry-Sync nach Login/Register/Reset/Recovery mit `{ force: true }`; statisches Tailwind neu kompiliert (`54,2 KB`).
  - **Verifikation:** `npm run check` (`OK 44 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`), `node scripts/test-sheet-room.mjs` (`sheet-room ok`), `node scripts/test-security-auth.mjs` (`Alle 6 Security-Tests erfolgreich bestanden!`). Live-Browser-Test auf lokalem Test-Server mit echten Functions & CSP-Headern (`1280×800`, `390×844`, `844×390`, Dark & Light Mode): Login/Register/Notfall-Modal, Legacy-Auto-Migration `Snikkas`, Co-Admin ernennen/entfernen (`Alice`), Einladungscode erzeugen (`STURM-...`), `Snikkas` geschützt, Einmal-PW (`Bob`) → erzwungener Passwortwechsel ohne Schließen-X → regulärer Login; 0 JS-Fehler, 0 CSP-Fehler, kein horizontales Überlaufen, keine doppelten Scrollbars.
- **2026-12-26 – Etappe 3 (`security/etappe-3-totp-2fa-ui`):**
  - **2FA-Backend (`netlify/lib/session.mjs`, `netlify/functions/auth.mjs`):** Additiver Index `usersWith2fa` in `scherbensturm-auth` (`normalizeUsersWith2fa`, `syncUser2faIndex`); `backupCodesRemaining` und `totpEnabledAtMs` in `resolveSession` und `buildSessionResponseData`; 6 neue Endpunkte (`totpSetupStart` mit AES-256-GCM-verschlüsseltem `pendingSecretEnc` / 15-Min.-TTL als Aussperrschutz, `totpSetupConfirm` mit 8 Einmal-Backup-Codes & `sessionVersion`-Erhöhung, `verify2fa` mit `mfa_pending`-Cookie, Replay-Schutz & Brute-Force-Sperre, `totpDisable`, `regenerateBackupCodes` nur mit TOTP, `adminReset2fa` mit striktem `Snikkas`- & Co-Admin-Schutz). Kritische `mfaPassed`-Fixes in `handleChangePassword`, `handleRenameUser` und `handleEmergencyRecovery` sowie `usersWith2fa`-Sync bei Rename/Delete/Recovery.
  - **Lokaler QR-Code-Generator (`js/vendor/qrcode-mini.js`):** Null-Dependency-ES-Modul (ISO/IEC 18004, Byte-Mode UTF-8, ECC-Level M, Version 1–20), rendert ein kompaktes Inline-`<svg>` mit weißem Hintergrund & 4er Quiet Zone — das 2FA-Secret verlässt niemals das Gerät.
  - **Studio-Frontend (`js/icons.js`, `js/state.js`, `js/cloud.js`, `js/account.js`, `js/lobby.js`, `js/modals.js`, `js/app.js`, `css/styles.css`, `css/tailwind.css`):** Neue Line-Icons (`smartphone`, `qrCode`, `shieldOff`); `.st-otp-inp` (`font-size: 16px`), `.st-qr-box` (immer `#ffffff` im Dark & Light Mode), `.st-backup-grid`/`.st-backup-code`; Login-Schritt 2 (`renderMfaLoginStepHtml`) in Startseite & Lobby inkl. Backup-Code-Toggle & Zurück-Button; Benutzerprofil-Karte „Zwei-Faktor-Authentifizierung (2FA)“ mit allen 6 Zuständen, TXT-Download, Kopieren & Schließ-Sperre bis zur Bestätigungs-Checkbox; Admin-Panel mit dezentem 2FA-Hinweis für `Snikkas` (bzw. „2FA aktiv“-Chip), `2FA`-Badges und 2-Schritt-Button „2FA zurücksetzen“ (für `Snikkas` und fremde Co-Admins gesperrt); alle 15 neuen Aktionen in `READONLY_SHEET_ACTIONS`; `css/tailwind.css` neu kompiliert (`54,6 KB`).
  - **Verifikation:** `npm run check` (`OK 45 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`), `node scripts/test-sheet-room.mjs` (`sheet-room ok`), `node scripts/test-security-auth.mjs` (`Alle 9 Security-Tests erfolgreich bestanden!`, inkl. unabhängigem ISO/IEC-18004 QR-Verifier/Decoder für V1/V8/V10/V12 mit BCH- & RS-Syndrom=0, komplettem TOTP-Lebenszyklus, Replay-Blockade, Backup-Einmaligkeit, `mfaPassed`-Erhalt, Brute-Force & `adminReset2fa`-Grenzen). Live-Browser-Test auf lokalem Test-Server mit echten Functions & CSP-Headern (`1280×800`, `390×844`, `844×390`, Dark & Light Mode): `Snikkas`-Hinweis → Setup mit lokalem `<svg>`-QR → TOTP-Confirm → 8 Backup-Codes mit Bestätigungs-Sperre → Login mit Backup-Code (`7 von 8`) → `Alice` (Co-Admin) setzt `Bob`-2FA in 2 Schritten zurück, `Snikkas` bleibt geschützt; 0 JS-Fehler, 0 CSP-Fehler, 0 externe Bild-URLs im QR-SVG, kein horizontales Überlaufen, keine doppelten Scrollbars. (Hinweis aus dem Browser-Test: Bei schnellem Account-Wechsel im selben Browser-Tab griff der 2,5s-Registry-Sync-Schutz bis zum Reload.)
- **2026-12-27 – Etappe 4 (`security/etappe-4-zero-trust-acl`):**
  - **Zero-Trust-Backends & ACLs (`netlify/lib/shared.mjs`, `netlify/lib/sheet-room.mjs`, `netlify/functions/sheets.mjs`, `netlify/functions/maps.mjs`, `netlify/functions/auth.mjs`):** Striktes `resolveSession`-Gate (`401` ohne gültige Session, `403` bei `mustChangePassword`) auf allen Endpunkten; `ALLOWED_HEADERS` auf `Content-Type, Accept` verengt; `actorUser`/`adminHash`/`isAdmin`/`X-Actor-User`/`X-Admin-Hash`/`_reqAuth`/`_AdminOverride`/`?actor=` vollständig ignoriert (inkl. `maps.mjs` Presence/Ephemeral/Watch — `handleWatch`-`actorUser`-Fund durch Security #11h behoben); verschärfte ACLs für Papierkorb, System-Stores (`_power_library_`, `_patchnotes_` Admin-only; `_custom_icons_`, `_token_markers_` Admin/GM), Feedback-Isolation (`GET` & `POST`, erzwungener Autor/`fb_inbox`/`isAdmin: false`), Registry-Sanitizer auch bei leerer DB inkl. serverseitiger Verifikation neuer Claims gegen echte Bögen & Besitzer (Fund durch Security #11a behoben), Co-Admin-`Snikkas`-Schutz (explizites `_deleted: true` → `403`), Soft-Delete-Berechtigungen (nur Admin/Besitzer/Kampagnen-GM), Papierkorb-Sperre auch in `deltaResource`/`applyStatus`/`sheet-room`, immer aktive Notiz- & NSC-Sichtbarkeitsfilter sowie Sperre interner `_`-Keys; serverseitige Registry-&-Feedback-Migration bei `renameUser`; neuer Admin-Endpunkt `POST { action: "exportBackup" }` (`scherbensturm-cloud-backup-v1`, garantiert ohne Auth-Secrets/Hashes).
  - **Frontend Login-Gate & Admin-Backup-UI (`css/styles.css`, `css/tailwind.css`, `js/state.js`, `js/cloud.js`, `js/sheet-room.js`, `js/map.js`, `js/map-chat.js`, `js/account.js`, `js/lobby.js`, `js/shell.js`, `js/modals.js`, `js/app.js`):** Ungemeldete Besucher sehen ausschließlich den zentrierten Login-/Registrieren-Screen ohne Sidebar/Dock/Tabbar und ohne Vorab-Datenabrufe (`0` `401`-Fehler); Offline-Karten-Editor (`?editor=1`) bleibt direkt nutzbar; zentrale Sitzungsbereinigung `clearClientCloudSession` bei Logout & `401`-Session-Ablauf; alle veralteten Auth-Header/-Felder entfernt und durchgängig `credentials: 'include'` (inkl. direkter `fetch()`-Calls in `js/map.js`); Studio-Karte **„Cloud-Backup (JSON)“** im Admin-Panel (`--st-*`, Line-SVG-Icons, keine Emojis); `renderHomeHtml`-Kompatibilität für Unit-Tests gewahrt (`!CLOUD.currentUser && !CLOUD.authChecked`); statisches Tailwind neu kompiliert (`54,7 KB`).
  - **Verifikation:** `npm run check` (`OK 45 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`, Tests #19–#22 auf signierte Session-Cookies & Zero-Trust-Header migriert), `node scripts/test-sheet-room.mjs` (`sheet-room ok`), `node scripts/test-security-auth.mjs` (`Alle 12 Security-Tests erfolgreich bestanden!`, inkl. neuer Zero-Trust-/Anti-Spoofing-/ACL-/Backup-Tests #10–#12). Live-Browser-Test auf lokalem Test-Server mit echten Functions & `netlify.toml`-CSP-Headern (`1280×800`, `390×844`, `844×390`, Dark & Light Mode): ungemeldete Aufrufe (`/`, `/?lobby=1`, `/?char=ch_1`) zeigen ausschließlich Login ohne Daten-Leaks & 0 `401`-Fehler; `Snikkas`-Login, 0 veraltete Auth-Header auf allen 17 Requests, Admin-Panel-Backup-Karte & JSON-Download (`scherbensturm-backup-*.json`, 5531 Bytes) sowie sauberer Logout ohne JS-/CSP-Fehler, ohne horizontales Überlaufen und ohne doppelte Scrollbars. (3 `404`-Antworten direkt nach Login betrafen die im minimalen Test-Seed bewusst nicht angelegten optionalen Stores `_patchnotes_`/`_custom_icons_`/`_token_markers_`.)
- **2026-12-27 – Etappe 5 (`security/etappe-5-privacy-xss-audit`):**
  - **`ntfy.sh` 256-Bit Live-Relay, Rotation & Abschaltung (`netlify/lib/session.mjs`, `netlify/functions/auth.mjs`, `js/state.js`, `js/cloud.js`, `js/modals.js`, `js/app.js`):** Vorhersehbares `scherbensturm_live_<simpleHash>` entfernt; serverseitig erzeugtes 256-Bit-Gruppen-Topic im 51-Zeichen-Base64url-Format (`st_live_<43 Zeichen>`, sicher unter dem 64-Zeichen-Limit von `ntfy.sh` — Fund aus dem Live-Browser-Test direkt behoben), das ausschließlich voll authentifizierte Nutzer erhalten; neuer Admin-Endpunkt `setLiveRelay` (`rotate`, `enabled`), Studio-Karte **„Echtzeit-Relay (ntfy.sh)“** im Admin-Panel mit „Topic rotieren“ & „Externes Live-Relay (ntfy.sh) deaktivieren“ (sauberer Rückfall auf reines Netlify-Polling ohne Drittanbieter); Attachment-Fetch in `cloud.js` strikt auf `https://ntfy.sh/` begrenzt.
  - **YouTube 2-Klick-Schutz & WebRTC-Datenschutz (`js/map-watch.js`, `css/map.css`, `js/map-rtc.js`, `js/map-chat.js`, `js/map.js`):** Harte Sitzungs-Freigabe (`W.ytConsent`) in Watch-Party: vor bewusstem Klick auf „YouTube-Inhalte für diese Sitzung laden“ werden 0 YouTube-Skripte, 0 Iframes und 0 `i.ytimg.com`-Thumbnails geladen (lokale SVG-Platzhalter `.wt-thumb-ph` + 2-Klick-Overlay + „YouTube entladen“-Button in Settings). WebRTC in `map-rtc.js` über `setMapRtcEnabled` komplett deaktivierbar (0 `RTCPeerConnection`/STUN-Aufrufe bei Opt-out); transparenter Abschnitt **„Datenschutz & Direktverbindung“** mit direkter Live-Status-Aktualisierung in den Karten-Optionen.
  - **XSS-, SVG-Upload- & CSP-Audit (`js/utils.js`, `js/modals.js`, `js/state.js`, `js/cloud.js`, `js/forms.js`, `js/initiative.js`, `js/tabs/equipment.js`, `netlify/functions/sheets.mjs`, `netlify.toml`):** Neuer SVG-Sanitizer (`sanitizeSvgMarkup`, `sanitizeSvgDataUrl`) sowie `safeImgUrl`/`safeCssUrl` (blockt `<script>`, `on*`, `<foreignObject>`, `<!ENTITY`, `javascript:`, externe `<image href=...>` und CSS-URL-Ausbrüche); `compressImg` rastert SVG-Uploads sicher zu PNG, `compressIconImg` bereinigt SVGs strikt und `im.onerror` liefert kein rohes `rawUrl` mehr; serverseitige Medien-URL-/SVG-Validierung (`400` bei unsicheren Payloads) in `sheets.mjs` für `_custom_icons_` & `_token_markers_`; sämtliche verbliebenen ungesicherten `<img src="${...}">`-Sinks und `backgroundImage` auf `esc(safeImgUrl(...))`/`safeCssUrl(...)` umgestellt (`0` ungesicherte Sinks); `RTF_DROP` um `textarea`/`title`/`xmp` und CSP in `netlify.toml` um `worker-src 'self'; manifest-src 'self'` verschärft.
  - **Datenschutz- & Sicherheits-Übersicht (`js/modals.js`, `js/account.js`, `js/app.js`, `css/tailwind.css`):** Neuer Studio-Tab **„Datenschutz“** im Info-Modal (auch direkt über „Datenschutz & Sicherheit“ im Login-Screen ohne Anmeldung erreichbar; Patchnotes-Fetch dabei sauber für ungemeldete Nutzer übersprungen); `css/tailwind.css` statisch neu kompiliert (`54,8 KB`).
  - **Verifikation:** `npm run check` (`OK 45 Dateien`), `npm test` (`Alle 22 Tests erfolgreich bestanden!`), `node scripts/test-sheet-room.mjs` (`sheet-room ok`), `node scripts/test-security-auth.mjs` (`Alle 15 Security-Tests erfolgreich bestanden!`, inkl. neuer Etappe-5-Tests #13–#15). Live-Browser-Endabnahme auf lokalem Test-Server mit echten Functions & `netlify.toml`-CSP-Headern (`1280×800`, `390×844`, `844×390`, Dark & Light Mode): ungemeldeter Erstaufruf mit `0` externen Ressourcen & `0` JS-/CSP-/HTTP-Fehlern; Datenschutz-Tab & Admin-Panel responsiv auf allen 3 Viewports ohne horizontales Überlaufen oder doppelte Scrollbars; Live-Relay deaktivierbar (dann `0` `ntfy.sh`-Requests); Kampagnenkarte zeigt vor YouTube-Freigabe `0` YouTube-Thumbnails/-Iframes und das 2-Klick-Overlay; WebRTC-Checkbox schaltet sofort sauber auf Server-Polling um.



