---
id: vorteile-und-nachteile
title: "Vorteile & Nachteile"
category: "Würfelsystem"
order: 20
status: published
betaVerified: true
source: "beta+obsidian"
summary: "1:1-Verrechnung, ±5-Deckelung (±10 bis ±30), getrennte Test- und Skalierungs-Vorteile sowie Inspiration & Vorbereitung."
tags: ["würfeln", "basiswissen", "beta-referenz"]
aliases: ["Test-Vorteile", "Skalierungs-Vorteile", "Inspiration", "Vorbereitung", "Überbrückung"]
---
## Verrechnung & ±5-Deckelung

Situative Begünstigungen und Erschwernisse werden als **Vorteile** oder **Nachteile** gezählt. Innerhalb derselben Art heben sie sich immer **1:1** auf. Die Netto-Differenz ist bei **±5** gedeckelt.

| Netto-Differenz | Bonus auf Testschwelle / Skalierung | Hinweis |
| --- | --- | --- |
| **±1** | **`±10`** | Basis-Stufe |
| **±2** | **`±15`** | `+5` zusätzlich |
| **±3** | **`±20`** | `+5` zusätzlich |
| **±4** | **`±25`** | `+5` zusätzlich |
| **±5+ (Max.)** | **`±30`** | Deckelung bei ±5 |

:::merksatz Rechenbeispiel Verrechnung
Ein Charakter hat `3 Vorteile` und `1 Nachteil` → Netto **`+2 Vorteile`** → **`+15`** auf die Testschwelle.
:::

## Strikte Trennung: Test- vs. Skalierungs-Vorteile

:::beta Beta-Wahrheit (Nicht stapelbar!)
**Test-Vorteile** und **Skalierungs-Vorteile** folgen derselben Staffelung (`±10` bis `±30`), sind aber systemisch getrennt und **stapeln sich nicht miteinander**.
:::

- **Test-Vorteile / -Nachteile:** Wirken auf deine [[Würfelsystem (W100)|W100-Testschwelle]] (z. B. durch Deckung, [[Trefferzonen & Schaden|Zielen]], [[Größe & Bewegung|Charaktergröße]] oder Zustände).
- **Skalierungs-Vorteile / -Nachteile:** Wirken ausschließlich auf dynamische Attribut-Skalierungen in Kräften, Augmenten, Ausrüstung, Kraft-Schaden (z. B. `ST/10`) und eigenen Statusformeln (`{{...}}`, Ergebnis mindestens `0`). Sie ändern **weder Basisattribute noch LP-Max, mLP-Max oder Initiative**.

:::beispiel Skalierungs-Vorteil in einer Kraft
Ein Charakter hat `WA 40` und **1 Skalierungs-Vorteil (`+10`)**. Für die dynamische Formel gilt vorübergehend `WA 50` → `{{WA/10}} = 5 m`. Die reguläre Testschwelle und die Initiative bleiben davon unberührt.
:::

## Inspiration & Vorbereitung

- **Inspiration:** Verbrauche vor einem Test **1 Stapel** für **`+1` Test-Vorteil** auf genau diesen Wurf (max. `1` Stapel pro Wurf).
- **Vorbereitung:**
  - Hauptattribut oder Basisaktion vorbereitet = **`+1` Vorteil**
  - Fertigkeit oder erlernte Aktion vorbereitet = **`Vorbereitet(2)` (`+2` Vorteile)**
  - Wirkt gleichzeitig auf **Tests UND Skalierungen** (max. `1` Instanz von *Vorbereitet* gleichzeitig).
- **Überbrückung:** Bei **Vorbereitung**, **Zielen** und **Plan schmieden** kann der Effekt per *Überbrückung* in die nächste Runde verschoben werden.

Die vier [[Evergreen-Statuseffekte]] (*Gestärkt/Geschwächt, Beweglich/Eingeschränkt, Konzentriert/Abgelenkt, Entschlossen/Verunsichert*) gewähren pro Stapel jeweils **`±1` Test- UND Skalierungs-Vorteil bzw. -Nachteil** für ihr Attributpaar.
