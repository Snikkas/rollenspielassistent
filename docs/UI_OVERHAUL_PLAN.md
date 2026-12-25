# Scherbensturm – UI-Overhaul-Plan („Scherbensturm Studio“)

## Branch & Basis
- **Arbeits-Branch:** `feature/ui-overhaul-studio`
- **Basis-Branch:** `feature/runden-aktionen-bibliothek-redesign` (PR #72, Commit `5952561`)
- **Niemals direkt auf `main` arbeiten, pushen oder mergen.**
- Alle Neuerungen aus PR #72 bleiben zwingend erhalten und werden im neuen Studio-Look veredelt:
  - Runden-System statt Phasen (ohne Ebbe-/Flut-Phasen)
  - Exakt 6 Hauptaktionsarten (`Vollaktion`, `Hauptaktion`, `Schnellaktion`, `Freiaktion`, `Ruheaktion`, `Einsatz`) & 3 Unterarten (`Reaktion`, `Sofortaktion`, `Fokusaktion`)
  - Proportionaler 6:4-Aktionsbudget-Tracker (`1.0` / `0.6` / `0.4`) in der Initiative inkl. Soft-Lock & `Beschleunigt`
  - Bereinigte Kräfte-Bibliothek inkl. Generischer Augmente & strikter Admin-Berechtigung (`CLOUD.isAdmin`)
  - 3-Tab-Kraftkonfiguration (`Allgemein & Text`, `Würfel-Aktion`, `Automatik & Effekte`) & modulare FX-Karten
  - Überarbeiteter Crashcourse im Regel-Wiki & paarweise sortierbare kompakte Statuseffekte

## Harte Qualitäts- & Kompatibilitätsregeln (`GEMINI.md`)
- **Keine Build-Tools** (statisches HTML/CSS/natives ES-Modul, Netlify `publish = "."`, `functions = "netlify/functions"`).
- **100 % Abwärtskompatibilität:**
  - Cloud-Daten (`scherbensturm-chars`, Registry `_lobby_meta_registry_`) und sämtliche `localStorage`-Keys bleiben unverändert.
  - Datenfelder wie `sheetType: 'enemy'`, `enemyMeta`, `invSections`, `charLobby`, `charStats`, `charOrder` nicht umbenennen oder löschen.
  - Yjs-Live-Kollaboration (`js/sheet-room.js`): `[data-bind]`, `[data-bind-rtf]`, `[data-bio]`, `[data-qnote]`, `[data-cn-content]`, `[data-pwf]`, `[data-wg-id]`, `[data-action="switch-tab"][data-tab]`, `#sheetPresenceMount`, `#sheetLocusMount` bleiben erhalten.
  - Bestehende Tests (`scripts/test-themes-forms-campaigns.mjs`, 11/11): `PALETTES`, `LEGACY_PALETTES`, `resolvePaletteColors()` unverändert lassen; `renderHomeHtml()` behält `data-action="home-char-del-ask"`, `data-action="cloud-del-yes"`, `data-action="home-char-del-cancel"`.
- **Performance & flüssiger Live-Sync:** Gezielte partielle DOM-Updates, Signatur-Caching (`dataset.sig`), `content-visibility: auto` bei langen Listen, keine trägen Voll-Rerenders.
- **Maximale Skalierbarkeit der Kampagnenkarte:** Freie Vollbild-Fläche, beide Seitenleisten einklappbar, sauberes Zoomen/Navigieren.
- **Responsive & Mobile-Schutz:** Desktop, Tablet & Smartphone (Hoch- & Querformat, Breakpoint `(max-width:767px), ((max-height:540px) and (pointer:coarse))`, iOS-Zoomschutz `font-size: 16px`, Safe-Area-Insets, keine doppelten Scrollbars).
- **Verifikation pro Etappe:** `npm run check`, `npm test`, Live-Browser-Prüfung (Desktop `1280×800` & Mobil `390×844` Hoch-/Querformat, Dark & Light Mode, 0 JS-Fehler, 0 horizontaler Überlauf), sauberer deutscher Commit & Push auf `feature/ui-overhaul-studio`.

## Design-System („Scherbensturm Studio“)
- **Ästhetik:** Studio-Minimalismus (Linear / Raycast / Notion): feine `1px`-Hairlines, ruhige Flächenhierarchie (Canvas → Surface → Surface 2 → Elevated), klare Typografie (`Inter` + `tabular-nums`), Farbe gezielt als Bedeutungsträger.
- **Dark-First + sauberer Light Mode:** Graphit/Obsidian-Basis im Dark Mode, warmes Offwhite im Light Mode – keine hartcodierten Dark-Klassen (`bg-black/25`, `border-white/10`, `text-*-200`) in neuen/überarbeiteten Templates; stattdessen semantische `--st-*`-Tokens.
- **16 Sanzo-Wada-Paletten & Kampagnen-Farben:** Steuern dosiert Akzent-Tokens (`--acc`, `--acc2`, `--accT`, `--accS`, `--accB`, 2px-Indikatoren, aktive Zustände), während Flächen neutral und hochwertig bleiben. Eigene Custom-Paletten behalten ihre gewählte Hintergrundfarbe unverändert.
- **Minimalistische SVG-Icons (`js/icons.js`):** Einheitliche schlanke Line-SVGs (`1.75px` Stroke, `currentColor`) statt bunter Standard-Emojis in der UI-Chrome.
- **Neutrale NSC-Farblogik:** Schiefer/Indigo-Basis (`--st-npc`) als Standard für NSCs, optional semantische Haltungs-/Kategorie-Cues (Verbündet = `--st-ok` Smaragd, Neutral/Händler = `--st-warn` Amber, Gegner/Gefahr = gedämpftes `--st-danger` Rot) – Bereinigung aller verbliebenen `👹 Gegner`-Texte.

## Die 6 Umsetzungs-Etappen
- [x] **Etappe 1 – Fundament, Tokens, SVG-Icons & linke App-Shell:** Semantische Studio-Design-Tokens (Dark/Light + Wada-Akzente) in `js/state.js` & `css/styles.css`, SVG-Icon-System (`js/icons.js`), einklappbare linke Workspace-Seitenleiste (`js/shell.js`) + mobiler Slide-in-Drawer, verschlankte Topbar für Startseite/Lobby & Integration im Bogen-Header.
- [ ] **Etappe 2 – Startseite, Kampagnen-Workspace & NSCs:** Ruhiges Startseiten-Dashboard (eigene Charaktere + Kampagnen-Direktsprung + Spielzeit), Kampagnen-Workspace mit Sub-Tabs (`Charaktere | NSCs | Notizen | Live-Würfel`), Kampagnen-Verwaltungs-Drawer (SL/Spieler/Farben/Archiv), halbhohe kompakte Charakter-/NSC-Karten + 1-Klick-Tabellenansicht-Toggle, neutrale NSC-Haltungs-/Kategorie-Cues & Bereinigung aller verbliebenen `👹 Gegner`-Texte (`dice.js`, `initiative.js`, `map-face.js`, `fx.js`, `combat.js`, `cloud.js`, `modals.js`).
- [ ] **Etappe 3 – Rechtes Studio-Dock & Werkzeuge:** Gemeinsames einklappbares rechtes Studio-Dock (`Würfelassistent | Live-Log | Initiative | Notizen`) mit Icon-Tabs, ziehbarer Breite & Abdock-Option als schwebende Studio-Fenster (inkl. Studio-Styling für PR #72 Aktionsbudget-Tracker).
- [ ] **Etappe 4 – Charakterbogen-Header, Inventar-Explorer & Ausrüstung (Tab 4):** Verschlankter 2-Zeilen-Charakterbogen-Header, expliziter *Spielen vs. Layout bearbeiten*-Modus fürs 24-Spalten-Widget-Grid, mobiler Bottom-Tabbar (Safe-Area-geschützt), neuer kompakter Inventar-Explorer (Beutel-Tabs & Filter + Suche + ruhige 1-Zeilen-Liste mit `− Menge +`-Stepper & Schnellaktionen + On-Click-Detail-Inspektor) sowie verschlankte Waffen-, Munitions- & Rüstungskarten (*Spiel-Ansicht vs. Bearbeiten*).
- [ ] **Etappe 5 – Charakterbogen Tabs 1, 2, 3 & 5 + Modals:** Ruhige Studio-Überarbeitung von Attributen/Ressourcen/Status (Tab 1), Fertigkeiten (Tab 2), Kräften inkl. PR #72 3-Tab-Kraftkonfiguration & Bibliothek (Tab 3), Chronik (Tab 5) sowie einheitlicher Modals & Kontextmenüs.
- [ ] **Etappe 6 – Kampagnenkarte & Karten-Editor:**
  - **LINKS:** Neue Roll20-inspirierte dunkle Vertikal-Tool-Rail (~52px, kreisrunder `«`-Einklapp-Button; oben Menü `≡`, Auswählen-Pfeil, Verschieben-Hand; `TOOLS`: **Zeichnen** [Flyout: Freihand, Linie/Polygon, Rechteck, Ellipse, Radieren/Löschen + schwebende Top-Kontextpille für Linien-/Füllfarbe mit Farbraster+Hex & Strichstärke-Dropdown Thin/Small/Regular/Large/XLarge], **Text** [schwebende Top-Kontextpille für Text-/Hintergrundfarbe, Schriftart, Größe, `B`, `I`], **Messen** [dunkles Popover mit Form-Dropdown Linie/Quadrat/Kreis/Kegel/Strahl, Raster-Einrasten Zentrum/Ecke/Kein, Ausblenden Sofort/Bleibt, Toggles Token-Bewegung messen & Für andere anzeigen, Fußzeile `1 Feld = X m`], **Bild**, **Würfelassistent** [D20-Icon], **Initiative** [Turn-Order-Icon], **Fog of War** [Hide/Reveal-Mask-Popover mit SL-Deckkraft-Regler + `%`, Aufdecken/Verdecken-Segment, Rechteck/Polygon, Ganze Karte verdecken/aufdecken]; unten gestapelte **`LAYERS`** [`Tokens`, `GM`, `Map`, `Wände`]; explizit OHNE untere lila Makro-Buttons, OHNE Place Pin, OHNE Fackel/Licht/Türen und OHNE FX).
  - **RECHTS:** Bestehendes Seitenpanel (`Chat | Charaktere | Stream | Galerie | Optionen`) bleibt an genau dieser Position im selben dunklen Studio-Look veredelt & einklappbar.
  - Maximale Karten-Skalierbarkeit & Abschluss-Verifikation über alle Geräte.

### Hinterlegte Roll20-Referenz-Screenshots (Etappe 6)
Alle relevanten Screenshots liegen dauerhaft im Branch unter `docs/ui-overhaul-refs/` (künftige Chats müssen diese selbst per `view_file` öffnen; kein erneutes Hochladen nötig):

| Datei | Inhalt & Zuordnung |
| :--- | :--- |
| `docs/ui-overhaul-refs/01_rail_overview_draw_flyout.png` | Gesamtansicht linke Tool-Rail + `TOOLS`/`LAYERS` + Zeichen-Flyout (*Freehand, Polyline, Rectangle, Ellipse, Clear All*) + Top-Kontextpille. **Ignorieren:** untere violette Makro-Buttons (`Roll-100`, `GM-Roll`, `Fate-Check`), `Place Pin`, Fackel/Licht-Icon, `FX`-Bereich sowie die Layer `FORE`/`LIGHT`. |
| `docs/ui-overhaul-refs/02_draw_stroke_width.png` | Strichstärken-Dropdown in der Zeichen-Kontextpille (*Thin, Small, Regular, Large, XLarge*). |
| `docs/ui-overhaul-refs/03_draw_color_picker.png` | Farbwähler-Popover (Farbraster, Transparent-Feld + Hex-Eingabe). |
| `docs/ui-overhaul-refs/04_text_toolbar.png` | Schwebende Text-Kontextpille (Text-/Hintergrundfarbe, Schriftart, Schriftgröße, Fett `B`, Kursiv `I`). |
| `docs/ui-overhaul-refs/05_measure_popover.png` | Messen-Popover (*Shape, Grid Snapping, Fade Delay: Instant/Linger*, Toggles für Token-Bewegung & Teilen, Fußzeile `1 Feld = X m`). |
| `docs/ui-overhaul-refs/06_measure_shapes.png` | Dropdown der Mess-Formen (*Line, Square, Circle, Cone, Beam*). |
| `docs/ui-overhaul-refs/07_measure_snapping.png` | Dropdown für Raster-Einrasten (*Snap to Center, Snap to Corner, No Snapping*). |
| `docs/ui-overhaul-refs/08_icon_dice.png` | `Dice`-Icon → soll den **Würfelassistenten** öffnen. |
| `docs/ui-overhaul-refs/09_icon_turnorder.png` | `Turn Order`-Icon → soll die **Initiative** öffnen. |
| `docs/ui-overhaul-refs/10_fow_mask_popover.png` | `Hide/Reveal Mask`-Popover → **Fog of War (FoW)** (SL-Deckkraft-Slider + `%`, Aufdecken/Verdecken-Segment, Rechteck/Polygon, Ganze Karte verdecken/aufdecken). |

> **Aufräum-Hinweis vor dem finalen Merge auf `main`:** Nach Abschluss von Etappe 6 dem Nutzer anbieten, `docs/ui-overhaul-refs/` und `docs/UI_OVERHAUL_PLAN.md` (sowie den temporären Skill `scherbensturm-ui-overhaul`) per eigenem Commit sauber zu entfernen, damit keine Planungs-/Referenzdateien auf `main` oder im Netlify-Hosting landen.

## Fortschritt & Umsetzungs-Log

### Etappe 1 (abgeschlossen)
- **Neue Module:** `js/icons.js` (einheitliche 1.75px Line-SVGs inkl. Map-Rail-Icons), `js/shell.js` (`renderSidebar`, `toggleSidebarCollapsed`, `openMobileNav`, `closeMobileNav` mit Signatur-Caching via `dataset.sig`, Collapse-Persistenz in `scherbensturm_sidebar_collapsed`, Hover-Tooltips nur im eingeklappten Zustand).
- **Theme & Tokens (`js/state.js`, `css/styles.css`):** Ruhige Studio-Flächen für alle 16 Sanzo-Wada-Paletten (Dark Obsidian / Light Offwhite; eigene Custom-Paletten bleiben unverändert), `data-theme="dark|light"`, semantische Tokens (`--st-elev`, `--st-bdr-strong`, `--st-hover`, `--st-subtle`, `--st-ok`, `--st-warn`, `--st-danger`, `--st-info`, `--st-npc`, `--st-shadow`), Light-Mode-Lesbarkeitsschutz für vererbte Dark-Utility-Klassen, veredelte `.card`/`.subcard`/`.btn`/`.btn-pri`/`.btn-ghost`/`.btn-ok`/`.btn-err`/`.pill`/`.tag`/`.accent-bar`.
- **App-Shell & Header (`index.html`, `js/modals.js`, `js/app.js`, `css/map.css`):** `#appShell` mit linker Desktop-Seitenleiste (`248px` / `60px`) & mobilem Slide-in-Drawer (`< 1024px`), schlanke Studio-Topbar (`.st-topbar`) für Startseite/Lobby, Mobile-Menü-Button im Bogen-Header (doppelte `homeLobbyNavHtml`-Leisten entfernt), neue Actions (`toggle-sidebar`, `toggle-mobile-nav`, `close-mobile-nav`, `sidebar-open-campaign`, `sidebar-new-campaign`, `sidebar-open-npc-lib`), `Escape`-Support für Drawer, `body.map-mode` blendet `#appShell`/`#sidebarMount` vollständig aus.
- **Verifikation:** `npm run check` (`OK 38 Dateien`), `npm test` (`11/11` bestanden), Live-Browser-Prüfung auf Desktop `1280×800` (Dark & Light, Startseite/Lobby/`?sheet=1`/`?editor=1`, Collapse/Expand), Mobil Hochformat `390×844` & Querformat `844×390` — 0 App-JS-Fehler, 0 horizontaler Überlauf, Vollbild-Isolierung im Karten-Editor bestätigt.
