---
id: trefferwurf-und-trefferwert
title: "Trefferwurf & Trefferwert"
category: "Würfelsystem"
order: 40
status: published
betaVerified: true
source: "beta+obsidian"
summary: "Wie Angriffe über Trefferwert und Trefferwurf abgewickelt werden und wie sie sich von mentalen Effekten abgrenzen."
tags: ["würfeln", "kampf", "beta-referenz"]
aliases: ["Trefferwurf", "Trefferwert"]
---
## Berechnung des Trefferwerts

Der **Trefferwert** ist funktional die [[Würfelsystem (W100)|Testschwelle]] für einen Angriff im Kampf. Er verbindet deine offensive Kompetenz mit der Verteidigung des Gegners:

:::formula Trefferwert | = | Angriffswert | + 50 | − Schwierigkeit (Abwehr) | + Test-Vor-/Nachteile

- **Angriffswert:** Passendes [[Die acht Hauptattribute|Attribut]] (z. B. `PR`, `ST` oder `GW` je nach Waffe/Schadensart) + [[Fertigkeiten & Ränge|Fertigkeitsbonus]].
- **Schwierigkeit (Abwehr):** Gegnerische Verteidigung (z. B. `GW` beim Ausweichen, `PR` beim Parieren, `ST` beim [[Abwehr & Blocken|Blocken]] oder `40` ohne aktive Abwehr).
- **Wahrscheinlichkeit:** Ein Trefferwert von `65` entspricht exakt einer **65 %-Chance**, zu treffen (`1` immer kritisch, `100` immer Patzer).

## Ablauf

1. **Trefferwert ermitteln** (inklusive [[Vorteile & Nachteile|Test-Vor-/Nachteile]], [[Trefferzonen & Schaden|Zielen]] und [[Größe & Bewegung|Charaktergröße]]).
2. **W100 würfeln:** Bei `Wurf ≤ Trefferwert` (keine `100`) triffst du — die erzielten [[Erfolgsgrade & Krits|EG]] bestimmen den Grundschaden (+ `2` bei kritischem Erfolg).
3. **Sonderfall Blocken:** Bei [[Abwehr & Blocken|Blocken (1-Wurf-System)]] trifft ein *fehlgeschlagener* Angriff (außer `100`) statisch mit **3 EG ohne kritischen Treffer** in die vom Blocker gewählte Zone.

## Wichtige Abgrenzung: Trefferwurf vs. mentaler Effekt

Nicht jede offensive Aktion ist ein **Trefferwurf**:

- **Physischer / projektilbasierter Angriff (Trefferwurf):** Profitiert von Modifikatoren wie *Am Boden* (`+2V`), *Größenunterschied*, *Zielen* oder *Flink(X)*.
- **Direkter mentaler / magischer Effekt (kein Trefferwurf):** Wird zwar gegen die Schwierigkeit des Ziels gewürfelt, nutzt aber **keine** reinen Trefferwurf-Modifikatoren. Ein Ziel, das am Boden liegt, ist geistig nicht leichter anzugreifen.

## Häufige Kampfmodifikatoren

- **Zielen:** Große Zone `+1V`, normale Zone `±0`, kleine Zone `+1N` ([[Trefferzonen & Schaden]]).
- **Größe:** `Ziel-Stufe − Angreifer-Stufe` als Test-Vor-/Nachteile ([[Größe & Bewegung]]).
- **Waffenmerkmale:** z. B. `Schnell`, `Langsam`, `Massiv`, `Klobig` ([[Waffen-Eigenschaften (Tags)]]).
- **Position & Sicht:** `Am Boden` (`+2V` für Angreifer), Dunkelheit oder Nebel ([[Reichweiten & Positionierung]]).
