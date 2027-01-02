---
id: obsidian-abgleich-protokoll
title: "Obsidian-Abgleichprotokoll (Admin)"
category: "Grundlagen"
order: 99
status: draft
betaVerified: true
source: "audit"
summary: "Interne Übersicht aller Konflikte zwischen dem alten Obsidian-Ordner und dem aktuellen Beta-Stand (nur für Admins sichtbar)."
tags: ["beta-referenz", "admin-audit"]
aliases: ["Abgleichprotokoll", "Obsidian-Audit"]
---
:::warnung Nur für Admins sichtbar (Entwurf)
Dieser Entwurf protokolliert den Abgleich zwischen deinem hochgeladenen Obsidian-Ordner (`Scherbensturm - KISLOP`, 176 Markdown-Dateien) und dem verbindlichen Beta-Stand (`origin/beta`, PR #101). Er kann jederzeit bearbeitet oder gelöscht werden.
:::

## Aufgelöste Widersprüche (Beta hat gewonnen)

| Thema | Alter Obsidian-Stand | Übernommener Beta-Stand | Artikel |
| --- | --- | --- | --- |
| **Kampfstruktur / Aktionsarten** | Flut- & Ebbephasen, Grundaktion, Kraftaktion, „erste Schnellaktion = Freiaktion“ | **Zug-Budget `1.0`**: Haupt `0.6`, Schnell `0.4`, Voll `1.0`, Frei `0`, Übergreifend `>1`, Einsatz + Unterarten (`Reaktion`, `Sofortaktion`, `Fokusaktion`, `Eigenschaft`), `Beschleunigt`, `Risiko`/`Wehrlos` | [[Runden, Züge & Aktionsarten]] |
| **Fokuspunkte (FP)** | Eigene Ressource (max. 3) zum Neuwürfeln | Ersetzt durch **Inspiration** (`+1V`) & **Wendung** (`1×/Spielrunde` neu würfeln) | [[Sekundärwerte, Ressourcen & Rast]], [[Vorteile & Nachteile]] |
| **Blocken** | Klassischer Block-Verweis ohne 1-Wurf-Deckelung | **1-Wurf-System**: 1 Trefferwurf gegen Blocker; Fehlschlag (außer `100`) = statisch **`3 EG` ohne Krit**, Verteidiger wählt Zone | [[Abwehr & Blocken]] |
| **EG / MEG** | EG-Differenztabelle / MEG ab `100–90` | **`EG = ⌈Wurf / 10⌉`** & **`MEG = ⌈(101 − Wurf) / 10⌉`**, Über-100-Regel, `1` immer Krit, `100` immer Patzer | [[Erfolgsgrade & Krits]] |
| **Vor-/Nachteile** | `+10/+5` ohne Deckelung, ohne Skal.-Trennung | **±5-Deckelung (`±10..±30`)** + strikte Trennung **Test- vs. Skalierungs-Vorteile** | [[Vorteile & Nachteile]] |
| **AP / mAP & Überzug** | Nur fix `3` | Fix `3` **oder** skalierend `(ST+KO)/2` bzw. `(AU+WK)/2`; Überzug = `max(1, ⌊Defizit/2⌋)` → LP + *Erschöpfung* / mLP + *Ermüdung* *(auch alter `GLOSSARY`-Satz „×2“ wurde bereinigt!)* | [[Sekundärwerte, Ressourcen & Rast]] |
| **Regeneration & Rast** | Einfache `1×`, Erholsame `4×` (inkl. FP) | **Pause** (AP/mAP, nicht ausgebrannt) vs. **Erholsame Rast** (`1×` LP/mLP-Regen + AP/mAP + Ausgebranntes + Erschöpfung/Ermüdung frei) + **Pflege** (`2×` LP) & **Trost** (`2×` mLP) | [[Sekundärwerte, Ressourcen & Rast]] |
| **Waffentag `Tödlich (X)`** | `>4 EG → +X Schaden` (Duplikat von *Verheerend*) | **Erweitert kritische Endziffer** (`1 → 2 → … → 0`); `Verheerend (X)` = `+X` Schaden ab `5 EG` | [[Waffen-Eigenschaften (Tags)]] |
| **Waffentag `Durchschlag`** | Voller Waffenschaden bei Block/Parade | **`Durchschlag (X)`**: trotz vollständig negiertem Block noch `X` Schaden | [[Waffen-Eigenschaften (Tags)]] |
| **Zustand `Schmerz`** | `Schmerz (X)` gliedmaßengebunden | **`Schmerz`**: nicht stapelbar, `−1N` auf alle Tests | [[Erweiterte Statuseffekte]] |
| **Zustand `Blenden`** | `−10` Schwierigkeit je Fehlschlag | Beta-Vorlage: **`+1` Vorteil** je Fehlschlag auf `WK` vs. `50` | [[Weitere Statuseffekte & Vorlagen]] |
| **Evergreen-Liste** | Enthielt *Vorsicht* & *Arroganz* | Exakt die **4 Attributpaare** (`ST/KO`, `PR/GW`, `WA/IN`, `AU/WK`); *Vorsicht*/*Arroganz* unter *Weitere Statuseffekte* | [[Evergreen-Statuseffekte]] |
| **Fertigkeitskategorie** | „Trivial“ / „Außergewöhnlich“ | Beta: **`Marginal` / `Fundamental` / `Grandios`**, inkl. `Ungelernt (+0)` | [[Fertigkeiten & Ränge]] |
| **Kräfte-Kosten** | `Marginal 2 / Fundamental 3 / Grandios 3+1` (Augmente `1 / 2 / 2+1`) | Beta `PW_TIERS`: `Basis 0`, `Tier 1 Options 1`, `Tier 2 Core 2`, `Tier 3 Ace 3`, `Game Changer 3+1` | [[Kräfte-Tiers & Augmente]] |

## Bewusst ausgelassene Dateien (Nicht im Wiki)

- **`RELEASE-NOTES.md`** aus Obsidian → Patchnotes liegen in der App jetzt im **Glockensymbol**.
- **`.obsidian/*`** → interne Obsidian-Konfiguration.
- **`SRC Img/Abweichung.png` (5 MB)** → nicht ins Repo kopiert; die W8-Richtungen sind als kompakte Text-/Regelangabe in [[Flächeneffekte (AoE)]] beschrieben.
- **Externe Google-Docs-Links** aus den Ausrüstungs-/Fertigkeits-Platzhaltern → sauber als Hinweis vermerkt.

## Widerspruchsfrei übernommene Obsidian-Inhalte

- [[Willkommen bei Scherbensturm]], [[Kombinierte Tests]], [[Trefferwurf & Trefferwert]], [[Die acht Hauptattribute]], [[Grundwerte, Potenzial & Training]] (Potenzial-Varianten & Volkswert), [[Größe & Bewegung]] (Volumen-Regel), [[Nahkampf, Fernkampf & Werfen]], [[Reichweiten & Positionierung]], [[Flächeneffekte (AoE)]], [[Verwundungen & Traumata]], [[Handwerk & Qualitätspunkte]], [[Time Slots & Zufalls-Events]] sowie alle widerspruchsfreien [[Waffen-Eigenschaften (Tags)|Waffen-]] und [[Rüstungs-Eigenschaften (Tags)|Rüstungs-Tags]].
