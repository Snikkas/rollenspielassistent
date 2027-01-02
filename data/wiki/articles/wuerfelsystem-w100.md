---
id: wuerfelsystem-w100
title: "Würfelsystem (W100)"
category: "Grundlagen"
order: 20
status: published
betaVerified: true
source: "beta+obsidian"
summary: "Grundformel des W100-Gleich-oder-Unterbieten-Systems, Testschwellen, Schwierigkeitsstufen, Immersieg (01) und Patzer (100)."
tags: ["basiswissen", "würfeln", "beta-referenz"]
aliases: ["Tests & Würfeln", "Testschwellen", "Schwierigkeit", "Immersieg", "W100", "Grundformel"]
---
## Grundformel des W100-Systems

Jede herausfordernde Handlung in Scherbensturm wird über einen **W100-Test** (Gleich-oder-Unterbieten) entschieden. Du vergleichst deinen Wurf mit der berechneten **Testschwelle**.

:::formula Testschwelle | = | Charakterwert | + 50 | − Schwierigkeit | + Test-Vor-/Nachteils-Bonus

- **Charakterwert (Gebotener Wert):** Passendes [[Die acht Hauptattribute|Hauptattribut]] + Bonus der passenden [[Fertigkeiten & Ränge|Fertigkeit]] (z. B. `PR 30 + Schwertkampf 15 = 45`).
- **Schwierigkeit:** Fester Zielwert (Umwelt) oder gegnerischer Vergleichswert im direkten Duell.
- **Basis-Chance:** Bei Gleichstand (`Wert = Schwierigkeit`) liegt die Testschwelle exakt bei **50 (50 %)**.

## Ablauf eines W100-Tests

1. **Testschwelle berechnen:** Grundformel anwenden und [[Vorteile & Nachteile|Test-Vor-/Nachteile]] einrechnen. Die effektive Erfolgschance liegt stets zwischen **1 %** und **99 %**, da `01` immer gelingt und `100` immer patzt.
2. **W100 würfeln:** Ist der Wurf **≤ Testschwelle** (und keine `100`), ist der Test **bestanden**; liegt er darüber, ist er **gescheitert**.
3. **Qualität ablesen:** Je **höher** ein bestandener Wurf ausfällt (knapp unter der Schwelle), desto mehr [[Erfolgsgrade & Krits|Erfolgsgrade (EG)]] erzielst du.

## Richtwerte für statische Schwierigkeiten

Bei Aufgaben ohne aktiven Gegenspieler (z. B. Klettern, Schlösser knacken) unterscheidet die Spielleitung zwischen aktiver und statischer Schwierigkeit:

| Schwierigkeitsgrad | Wert | Bedeutung |
| --- | --- | --- |
| **Leicht** | `30` | Routineaufgabe für Fachleute; wenig Druck. |
| **Normal** | `40` | Übliche Schwierigkeit für Standardaktionen (z. B. Treffer ohne aktive Abwehr). |
| **Fordernd** | `50` | Echte Herausforderung (`50 %` Chance bei gleichem Attributswert). |
| **Anspruchsvoll** | `60` | Erfordert spürbare Erfahrung und Können. |
| **Schwer** | `70` | Harter Test, bei dem nur Profis eine reelle Chance haben. |
| **Extrem** | `80` | Nahezu unmöglich; nur für Meister unter Idealbedingungen. |

:::merksatz Der 50er-Rechentrick für Spielleiter
Verrechne die Schwierigkeit im Kopf direkt mit `50`: Schwierigkeit `30` ergibt `+20` auf den Spielerwert (`50 − 30`). Schwierigkeit `70` ergibt `−20` (`50 − 70`). Bei einem Gegner mit Ausweichen `84` sagst du direkt: *„Du hast −34 auf deinen Wert.“*
:::

## Immersieg (`01`) & Patzer (`100`)

- **Immersieg (`01`):** Eine gewürfelte **01** ist **immer** ein automatischer kritischer Erfolg — unabhängig von der berechneten Testschwelle oder negativen Modifikatoren. *(Seltene übernatürliche Effekte können explizit Ausnahmen definieren.)*
- **Patzer (`100`):** Eine gewürfelte **100** ist **immer** ein automatischer Misserfolg (`1 MEG`), selbst wenn deine Testschwelle über `100` liegt.

:::beispiel Durchgerechneter Test
- **Ausgangslage:** Wert `45` vs. Schwierigkeit `40` mit **1 Test-Vorteil (`+10`)**
- **Testschwelle:** `45 + 50 − 40 + 10 = 65` (`65 %` Erfolgschance)
- **W100-Wurf:** `51` → **Bestanden** (`51 ≤ 65`)
- **Qualität:** Endziffer `1` = **Kritisch** · aufgerundet `(51 / 10) = 6 EG` (siehe [[Erfolgsgrade & Krits]])
:::

## Weiterführende Regeln

- [[Erfolgsgrade & Krits]] — EG, MEG, Über-100-Regel & kritische Endziffer
- [[Vorteile & Nachteile]] — ±5-Deckelung & Test- vs. Skalierungs-Vorteile
- [[Kombinierte Tests]] — Gruppenproben mit Summe der EG vs. MEG
- [[Trefferwurf & Trefferwert]] — Anwendung des W100 im Kampf
