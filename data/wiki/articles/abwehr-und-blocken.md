---
id: abwehr-und-blocken
title: "Abwehr & Blocken"
category: "Kampf & Aktionen"
order: 20
status: published
betaVerified: true
source: "beta"
summary: "Maximal 1 Abwehrreaktion pro Trefferversuch: Ausweichen (GW), Parieren (PR) und Blocken (ST) im verbindlichen 1-Wurf-System."
tags: ["kampf", "aktionen", "beta-referenz"]
aliases: ["Abwehrreaktion", "Ausweichen", "Parieren", "Blocken"]
---
## Grundregel: 1× Abwehrreaktion pro Trefferversuch

Gegen einen eingehenden [[Trefferwurf & Trefferwert|Trefferwurf]] darf ein Charakter **höchstens eine Abwehrreaktion** einsetzen. Sie zählt als [[Runden, Züge & Aktionsarten|Reaktion]] außerhalb des eigenen Zuges.

| Abwehrart | Attribut | Reichweite | Besonderheit |
| --- | --- | --- | --- |
| **Ausweichen** | **`GW`** | Alle Angriffe | Bewegt den Körper aus der Angriffsbahn. |
| **Parieren** | **`PR`** | Nahkampf | Leitet einen Angriff ab; **Kritischer Erfolg entwaffnet den Angreifer**. |
| **Blocken** | **`ST`** | Nahbereich | Lenkt den Angriff auf dich um · **1-Wurf-System**. |

## Blocken (verbindliches 1-Wurf-System)

:::beta Beta-Wahrheit (Nur 1 Trefferwurf!)
Beim Blocken gibt es **nur noch einen einzigen Trefferwurf** gegen den Blocker. Es folgt kein separater zweiter Block-Wurf.
:::

1. **Angreifer schafft den Wurf:** Der Angriff durchbricht den Block — es zählen die normalen [[Erfolgsgrade & Krits|EG]] sowie ein eventueller kritischer Treffer (`+2` Extraschaden).
2. **Angreifer scheitert am Block (außer Patzer `100`):** Der Angriff gilt statisch als **`3 EG` ohne kritischen Treffer**. Der Verteidiger wählt die geblockte [[Trefferzonen & Schaden|Trefferzone]] (mit Schild oder blockfähiger Waffe + dahinterliegender Rüstung).
3. **Angreifer würfelt `100`:** Automatischer Patzer — kein Treffer, kein Block-Schaden.

:::beispiel Blocken mit Schild
Ein Verbündeter wird im Nahbereich angegriffen. Du springst mit **Blocken (`ST`)** dazwischen. Der Angreifer verfehlt deinen Block-Wert mit einer `78`. Ergebnis: **statisch `3 EG`, kein Krit**, und du entscheidest, mit deinem Schild (plus der dahinterliegenden Rüstung) den Schlag abzufangen.
:::

## Relevante Eigenschaften & Wechselwirkungen

- **`Blockfähig (X)`** — erlaubt Blocken mit einer Waffe (`X` Nachteile).
- **`Durchschlag (X)`** — verursacht trotz vollständig negiertem Block noch `X` Schaden.
- **`Nicht parierbar`** — erfolgreiches Parieren wird wie Blocken behandelt.
- **`Ausbalanciert (X)` / `Unhandlich (X)` / `Schnell (X)` / `Langsam (X)`** — modifizieren Abwehr- & Paradeversuche ([[Waffen-Eigenschaften (Tags)]]).
- **Flächeneffekte:** [[Flächeneffekte (AoE)|Bereichseffekte]] sind abwehrbar, *konkrete Flächeneffekte* üblicherweise nicht.
