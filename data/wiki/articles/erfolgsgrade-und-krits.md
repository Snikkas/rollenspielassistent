---
id: erfolgsgrade-und-krits
title: "Erfolgsgrade & Krits"
category: "Würfelsystem"
order: 10
status: published
betaVerified: true
source: "beta+obsidian"
summary: "Berechnung von Erfolgsgraden (EG), Misserfolgsgraden (MEG), Über-100-Regel, kritischer Endziffer und Patzer."
tags: ["würfeln", "kampf", "beta-referenz"]
aliases: ["Erfolgsgrade (EG)", "Misserfolgsgrade (MEG)", "Kritischer Erfolg", "EG", "MEG", "Krit", "Patzer"]
---
## Erfolgsgrade (EG) & Misserfolgsgrade (MEG)

Während die [[Würfelsystem (W100)|Testschwelle]] entscheidet, *ob* eine Handlung gelingt, geben **EG** und **MEG** direkt die Qualität des Ergebnisses an — ohne Differenzen im Kopf auszurechnen.

:::beta Beta-Wahrheit (Verbindliche Formeln)
Es gilt exakt: **EG = aufrunden(Wurf / 10)** bei Erfolg und **MEG = aufrunden((101 − Wurf) / 10)** bei Misserfolg. Beide Skalen sind bei **10** gedeckelt.
:::

| W100 (Erfolg) | EG | W100 (Misserfolg) | MEG | Qualität |
| --- | --- | --- | --- | --- |
| `01–10` | **1 EG** | `100–91` | **1 MEG** | Knapper Erfolg / leichter Misserfolg |
| `11–20` | **2 EG** | `90–81` | **2 MEG** | Solide / deutlich verfehlt |
| `21–30` | **3 EG** | `80–71` | **3 MEG** | Gut / spürbar verfehlt |
| `31–40` | **4 EG** | `70–61` | **4 MEG** | Sehr gut / erheblich verfehlt |
| `41–50` | **5 EG** | `60–51` | **5 MEG** | Stark / schwer verfehlt |
| `51–60` | **6 EG** | `50–41` | **6 MEG** | Beeindruckend / gravierend verfehlt |
| `61–70` | **7 EG** | `40–31` | **7 MEG** | Hervorragend / desaströs verfehlt |
| `71–80` | **8 EG** | `30–21` | **8 MEG** | Meisterlich / verheerend verfehlt |
| `81–90` | **9 EG** | `20–11` | **9 MEG** | Außergewöhnlich / nahezu katastrophal |
| `91–99` | **10 EG** | `10–01` | **10 MEG** | Maximum (Hard Cap) |

:::merksatz Über-100-Regel
Eine Testschwelle **über 100** bringt **keinen** zusätzlichen EG-Bonus (keine doppelten oder dreifachen EG). Es zählen stets die einfachen Erfolgsgrade (`1–10 EG`), und eine gewürfelte `100` bleibt trotzdem immer ein Patzer.
:::

## Warum hohe Fehlwürfe unter der 100 glimpflicher sind

Verfehlte Tests zeigen elegant, wie knapp oder wie unmöglich eine Probe war:
- Bei einer **Testschwelle von 5** ist ein Wurf von `93` ein Fehlschlag mit nur **1 MEG** — die Aufgabe war schlicht zu schwer, der Charakter bricht den Versuch rechtzeitig ab.
- Ein Wurf von `06` bei derselben Schwelle liegt knapp daneben und liefert **10 MEG** — ein drastischer Fehler knapp vor dem Ziel.

## Kritische Erfolge

- Eine gewürfelte **`1`** ist **immer** ein kritischer Erfolg ([[Würfelsystem (W100)|Immersieg]]).
- Darüber hinaus ist jeder **bestandene** Wurf mit der **kritischen Endziffer** kritisch. Standardmäßig ist das die Endziffer **`1`** (`1, 11, 21, 31, 41, 51, 61, 71, 81, 91`).
- Bei einem **Trefferwurf** verursacht ein kritischer Erfolg **`+2` Extraschaden**.
- Effekte wie **`Tödlich (X)`** (siehe [[Waffen-Eigenschaften (Tags)]]) erweitern die kritische Endziffer Schritt für Schritt in dieser festen Reihe: `1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 0`.

## Patzer (`100`)

:::warnung Automatischer Misserfolg
Eine gewürfelte **`100`** ist **immer** ein Patzer (`1 MEG`) — völlig unabhängig davon, wie hoch die berechnete Testschwelle ist.
:::

## Nachträglich EG erhöhen: Leidenschaft

Mit dem Zustand [[Erweiterte Statuseffekte|Leidenschaft]] kannst du direkt *nach* einem bestandenen Test **1 Stapel** verbrauchen, um **+1 EG** zu erhalten (max. `1×` pro Test). Beim [[Abwehr & Blocken|Blocken]] mit statischen `3 EG` ist kein kritischer Treffer möglich.
