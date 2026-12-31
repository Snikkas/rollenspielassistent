# Scherbensturm – Projektregeln für KI-Agenten

## 1. Git-, Live- & Beta-Schutz (STRIKT)
- Es gibt zwei langlebige Haupt-Branches:
  - `main` = **Live-Version** (`https://rollenspielassistent.de`)
  - `beta` = **Beta-Version** (`https://beta.rollenspielassistent.de`, eigene Netlify-Site mit getrennten Blobs)
- Arbeite NIEMALS direkt auf `main` oder `beta` und pushe/merge niemals direkt auf `main` oder `beta` (kein Force-Push!).
- **PFLICHTFRAGE VOR JEDER ÄNDERUNG (IMMER!):**
  - Bevor du Code änderst, einen Branch erstellst oder einen PR anlegst, **frage den Nutzer IMMER ausdrücklich**, für welche Umgebung gebaut werden soll – außer der Nutzer hat das Ziel im selben Auftrag bereits eindeutig genannt:
    - **Beta (`beta`)** – Standard für neue Features, Umbauten & Tests
    - **Live (`main`)** – nur für dringende Hotfixes auf der laufenden Spielversion
    - **Beide (`main` + Backport nach `beta`)** – Live-Hotfix, der sofort auch in Beta nachgezogen wird
  - Prüfe vor jeder Änderung mit `git fetch origin main beta` und `git branch`, dass dein neuer Branch exakt vom bestätigten aktuellen Ziel-Branch (`origin/beta` bzw. `origin/main`) abzweigt.
- **Commit- & PR-Regeln:**
  1. Erstelle einen neuen Feature-/Fix-Branch auf Basis des bestätigten Ziel-Branches (`feature/...`, `fix/...`, `refactor/...`).
  2. Mache pro logischem Teilschritt einen sauberen, verständlichen Commit auf Deutsch, damit jeder Schritt einzeln rückgängig gemacht werden kann.
  3. Pushe am Ende nur den Feature-/Fix-Branch und erstelle/verlinke einen Pull Request gegen den bestätigten Ziel-Branch (`beta` oder `main`) – niemals automatisch mergen.
- **Schutz vor Branch-Divergenz (Live-Hotfixes & Releases `beta` → `main`):**
  - **Wenn auf `main` (Live) gepatcht wird:** Weise den Nutzer **vorab** darauf hin, dass `main` dadurch von `beta` abweicht, und biete direkt nach dem Live-Fix einen **Backport-PR nach `beta`** (z. B. per `git cherry-pick`) an, damit der Fix beim späteren Beta-Release nicht verloren geht.
  - **Vor JEDEM Release `beta` → `main` (PFLICHT-CHECK!):**
    1. Führe `git fetch origin main beta` und `git log --oneline origin/beta..origin/main` aus.
    2. **STOPP & HINWEIS**, sobald dort Commits erscheinen, die nur auf `main` (Live) liegen, aber nicht auf `beta` (z. B. vergessene Live-Hotfixes oder Rollback-Commits). Liste dem Nutzer diese Commits vor jeder Aktion klar auf und erkläre die Auswirkungen.
    3. **Fehlende Live-Hotfixes:** Übernimm fehlende Live-Fixes zuerst sauber auf einen Integrations-/Release-Branch (z. B. per `git cherry-pick` oder gezieltem Abgleich) und teste alles mit `npm run test:all`, damit durch das Beta-Release **kein einziger Live-Patch verloren geht**.
    4. **Einmaliger Sonderfall für das erste große Release nach PR #83 (Rollback-Commit `a768711` auf `main`):**
       - `main` wurde per PR #83 (`a768711`) ohne History-Verlust auf PR #71 (`9c6cadd`, vor Studio-Overhaul & 2FA) zurückgestellt, während `beta` auf dem neueren Stand (`21aacdd` + Folge-PRs) weiterläuft.
       - **WARNUNG:** Ein direkter GitHub-Merge `beta` → `main` würde wegen der Git-Merge-Base den Rollback `a768711` behalten und Studio-Overhaul/2FA auf `main` wieder verwerfen!
       - **Pflicht-Vorgehen beim allerersten Release `beta` → `main`:** Neuen Release-Branch ab `origin/main` anlegen → zuerst `git revert a768711` (stellt PR #72–#81 sauber wieder her) → danach `git merge origin/beta` (holt alle Beta-Änderungen rein) → alle ggf. dazwischen auf `main` gemergten Live-Hotfixes per `git log origin/beta..origin/main` gegenprüfen → `npm run test:all` ausführen → erst dann den sauberen Release-PR gegen `main` öffnen. Alle folgenden `beta` → `main`-Releases laufen danach ganz normal.

## 2. Architektur & Hosting
- Hosting läuft über **zwei getrennte Netlify-Sites** am selben GitHub-Repository (`netlify.toml`: `publish = "."`, `functions = "netlify/functions"`):
  - Live-Site (`main`) → `https://rollenspielassistent.de`
  - Beta-Site (`beta`) → `https://beta.rollenspielassistent.de` (isolierte `@netlify/blobs`-Stores & eigene Umgebungsvariablen)
- Keine Build-Tools (kein Vite/Webpack/React) einführen, sofern nicht ausdrücklich gewünscht – alles muss direkt als statisches HTML/CSS/natives ES-Modul im Browser laufen.
- Backends liegen in `netlify/functions/` (`auth.mjs`, `sheets.mjs`, `maps.mjs`) mit `@netlify/blobs`, gemeinsame Helper in `netlify/lib/`, statische Kräfte-Bibliothek in `data/powers-library.json`.

## 3. Qualität & Kompatibilität
- Antworte immer auf Deutsch.
- Bestehende gespeicherte Charakterbögen, Cloud-Daten (`scherbensturm-chars`) und `localStorage`-Keys müssen zu 100 % abwärtskompatibel bleiben. Keine Datenfelder stillschweigend umbenennen oder löschen.
- Keine bestehenden Funktionen entfernen oder einschränken.
- Berücksichtige immer Desktop, Tablet sowie Smartphone (Hoch- und Querformat, iOS-Zoom-Schutz `font-size: 16px`, Safe-Area-Insets, keine doppelten Scrollbars).
- **Scroll-Position in scrollbaren Menüs & Sidebars (STRIKT):** Beim Anklicken von Menüpunkten, Kategorie-Toggles, Filtern oder Tabs innerhalb eines scrollbaren Menüs, einer Seitenleiste oder Auswahlliste (z. B. `.st-wiki-sidebar`, `.sb-scroll`, `.st-pwlib-list`, `.cn-sidebar-list`, `.st-drawer-body`) darf die Scrollbar dieses Menüs NIEMALS nach oben springen. Vor jedem DOM-/innerHTML-Update muss `scrollTop` (per stabilem `data-scroll-key` + `captureScrollState`/`restoreScrollState` inkl. `requestAnimationFrame` oder per in-place-Update) gesichert und exakt wiederhergestellt werden; Fokus-Wiederherstellungen nutzen `{ preventScroll: true }`.
- Prüfe jede geänderte JS-Datei (bzw. extrahierte `<script>`-Blöcke) vor jedem Commit zwingend mit `node --check` (bzw. `npm run check` / `npm run test:all`).

## 4. Lokale Auftragsdatei
- `feedback.txt`, `Feedback.txt` und `Feeedback.txt` im Projektordner sind lokale Aufträge an den Agenten. Niemals committen.
- Die Webanwendung darf diese Datei nicht lesen oder voraussetzen. Fehlt sie oder liegt sie woanders, bricht nichts: nach dem Pfad fragen und nur den genannten Auftrag umsetzen.

## 5. Regelwerk (Wiki) & Token-Schutz (STRIKT)
- **Außerhalb von Wiki- oder Regelwerk-Aufgaben:** Den Ordner `data/wiki/` **komplett ignorieren** (weder auflisten noch lesen noch per `grep`/`rg` durchsuchen).
- **`data/wiki/search-bundle.json` NIEMALS lesen:** Das ist eine rein automatisch erzeugte Browser-Laufzeitdatei für die Volltextsuche (spart Tokens!).
- **Graph-First-Pflicht bei Wiki-/Regel-Aufgaben:**
  1. Suche **immer zuerst ausschließlich** in `data/wiki/graph.json` (z. B. per gezieltem `rg`), da dort pro Zeile genau ein Artikel-Knoten mit `title`, `tags`, `aliases`, `summary`, `linksOut`, `linksIn` und `glossaryRefs` steht (OHNE Volltext!).
  2. Lies und bearbeite danach **ausschließlich die 1–3 konkret betroffenen Dateien** in `data/wiki/articles/` (bzw. gezielt `data/wiki/glossary.json`).
  3. Führe nach jeder Änderung an Artikeln oder Glossar **`npm run build:wiki`** aus, damit `graph.json` und `search-bundle.json` aktuell sind und `0` defekte `[[Wikilinks]]` vorliegen (ohne `search-bundle.json` selbst einzulesen).
- **Hybrid-Betrieb (Git + Live-Cloud):** Live-Änderungen von Admins werden im Netlify-Blob `_wiki_rules_` als Overlay über der Git-Basis gespeichert (inkl. serverseitigem Audit-Log). Über den Admin-Export können Live-Änderungen jederzeit als Markdown/JSON zurück ins Repo übernommen werden.

