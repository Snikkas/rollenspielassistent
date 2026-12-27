# Scherbensturm – Projektregeln für KI-Agenten

## 1. Git-, Live- & Beta-Schutz (STRIKT)
- Es gibt zwei langlebige Haupt-Branches:
  - `main` = **Live-Version** (`https://rollenspielassistent.de`)
  - `beta` = **Beta-Version** (`https://beta.rollenspielassistent.de`, eigene Netlify-Site mit getrennten Blobs)
- Arbeite NIEMALS direkt auf `main` oder `beta` und pushe/merge niemals direkt auf `main` oder `beta`.
- Prüfe vor jeder Änderung mit `git branch`, auf welchem Branch du bist.
- **Standard-Workflow für alle neuen Features, Fixes & Refactorings:**
  1. Erstelle einen neuen Feature-Branch auf Basis von `beta` (z. B. `git checkout -b feature/... beta`, `fix/...`, `refactor/...`).
  2. Mache pro logischem Teilschritt einen sauberen, verständlichen Commit auf Deutsch, damit jeder Schritt einzeln rückgängig gemacht werden kann.
  3. Pushe am Ende nur den Feature-Branch und erstelle/verlinke einen Pull Request gegen **`beta`** (niemals automatisch mergen).
- **Live-Freigabe (`main`):** Änderungen gelangen erst nach dem Test auf `beta.rollenspielassistent.de` per bewusstem Release-PR (`beta` → `main`) auf `main` (Ausnahme: der Nutzer fordert ausdrücklich einen direkten Hotfix-PR gegen `main` an).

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
