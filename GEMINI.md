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
    4. **Einmaliger Sonderfall für das nächste große Release `beta` → `main` nach dem Rollback von PR #87 (Rollback-Commit `d508b2f` auf `main`):**
       - `main` wurde nach PR #87 (`88bb35d`) per Rollback-Commit `d508b2f` ohne History-Verlust wieder auf das alte Design (Stand `f215957` / PR #71) zurückgestellt, während `beta` auf dem neuen Studio-Design & 2FA-Stand weiterläuft.
       - **Nach `d508b2f` auf `main` portierte Live-Hotfixes (bereits in `beta` enthalten):**
         - `e285511` / PR #90: Kampagnen-Wipe-Schutz → bereits in `beta` via PR #88
         - `da29db0` / PR #91: 1-Klick-Datenrettung → bereits in `beta` via PR #88
         - `fix/live-sheet-room-interactions` (Sheet-Room-/UI-Interaktions-Fix, Selbstheilung vergifteter Snapshots, Scroll-Reset & `UI.inHome`-Bereinigung) → bereits in `beta` via PR #86 (Hinweis: die verschärfte Teil-Snapshot-Prüfung auf `attributes`/`secondary` in `netlify/lib/sheet-room.mjs` auf `main` ist optional per Backport nach `beta` nachzuziehen)
         - `fix/live-powers-tab-tdz` (TDZ-Fix für `allHiddenByForm` in `js/tabs/powers.js` inkl. Regressions-Test) → bereits in `beta` via `618d4ec`
       - **WARNUNG (Git-Merge-Base):** Ein direkter GitHub-Merge `beta` → `main` würde wegen der Git-Merge-Base den Rollback `d508b2f` behalten und Studio-Overhaul/2FA auf `main` wieder verwerfen oder unnötige Konflikte an den portierten Live-Hotfixes auslösen!
       - **WARNUNG (Netlify `AUTH_SECRET`):** Bevor das neue Design inkl. 2FA (`netlify/functions/auth.mjs`) auf `main` (Live) gemergt wird, muss auf der **Live-Netlify-Site** zwingend die Umgebungsvariable `AUTH_SECRET` (mind. 32 Zeichen, eigener Wert getrennt von Beta, siehe `ANLEITUNG_NETLIFY.txt`) hinterlegt sein – sonst sperrt `auth.mjs` auf Live den Login.
       - **Konfliktfreies Pflicht-Vorgehen beim nächsten großen Release `beta` → `main`:**
         1. Prüfen, ob `AUTH_SECRET` auf der **Live-Netlify-Site** gesetzt ist.
         2. `git fetch origin main beta` und `git log --oneline origin/beta..origin/main` prüfen, ob über die oben genannten bekannten Beta-Ports hinaus weitere reine Live-Hotfixes dazugekommen sind.
         3. Release-Branch ab `origin/main` anlegen: `git checkout -b release/beta-to-main origin/main`.
         4. Konfliktfreie 2-Eltern-Übernahme des kompletten `origin/beta`-Baums: `git merge -s ours --no-commit origin/beta && git read-tree --reset -u origin/beta` (vermeidet unnötige Konflikte durch `d508b2f` + die portierten Live-Hotfixes und setzt die Git-Merge-Base sauber auf `origin/beta`).
         5. Eventuelle später hinzugekommene reine Live-Fixes (die noch nicht in `beta` sind) gezielt übernehmen, diesen Sonderfall-Abschnitt in `GEMINI.md` bereinigen, `npm run test:all` ausführen, committen und den Release-PR gegen `main` per normalem **Merge-Commit** (nicht Squash!) mergen, damit alle künftigen `beta` → `main`-Releases konfliktfrei laufen.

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
- Prüfe jede geänderte JS-Datei (bzw. extrahierte `<script>`-Blöcke) vor jedem Commit zwingend mit `node --check` (bzw. `npm run check` / `npm run test:all`).

## 4. Lokale Auftragsdatei
- `feedback.txt`, `Feedback.txt` und `Feeedback.txt` im Projektordner sind lokale Aufträge an den Agenten. Niemals committen.
- Die Webanwendung darf diese Datei nicht lesen oder voraussetzen. Fehlt sie oder liegt sie woanders, bricht nichts: nach dem Pfad fragen und nur den genannten Auftrag umsetzen.
