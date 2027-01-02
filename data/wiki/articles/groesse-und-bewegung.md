---
id: groesse-und-bewegung
title: "Größe & Bewegung"
category: "Attribute & Werte"
order: 40
status: published
betaVerified: true
source: "beta+obsidian"
summary: "Größenkategorien (Volumen-Regel & Beta-Trefferwurf-Modifikator), Grundbewegung, Bewegungsstufe (BSt) und Bewegungsarten."
tags: ["attribute", "kampf", "beta-referenz"]
aliases: ["Größenkategorie", "Größe", "Bewegung", "Grundbewegung", "Bewegungsstufe", "BSt", "Bewegungsarten"]
---
## Charaktergröße & Trefferwürfe

Als universelle Referenzgröße (`0`) dient ein durchschnittlicher Mensch (`1,50 m` bis `2,00 m`). Nach der **Volumen-Regel** steigt die Kategorie bei Verdopplung des Volumens um **`+1`** und sinkt bei Halbierung um **`−1`**.

| Stufe | Kategorie | Beispiele (Orientierung) |
| --- | --- | --- |
| `−4` | Winzig | Eichhörnchen, Amsel, Ratte |
| `−3` | Sehr klein (Tier) | Hauskatze, Ente, Hase |
| `−2` | Sehr klein | Hund (Retriever), Känguru |
| `−1` | Klein | Wolf, sehr kleine Menschen (`< 1,50 m`) |
| **`0`** | **Normal (Standard)** | **Mensch (`1,50–2,00 m`), Strauß, Lama** |
| `+1` | Groß | Esel, Gorilla, Kamel, sehr große Menschen (`> 2,00 m`) |
| `+2` | Sehr groß | Tiger, Krokodil, Braunbär, Bison |
| `+3` | Riesig | Nashorn, Giraffe, Nilpferd |
| `+4` | Kolossal | Elefant |

:::beta Beta-Regel für Trefferwürfe
Im Rollenspielassistenten sind die Größenstufen frei erweiterbar (`±3+`). Bei **Trefferwürfen** gilt relativ zum Ziel:
**Ziel-Stufe − Angreifer-Stufe = Test-Vorteile (`+`) bzw. Nachteile (`−`)** — ausschließlich auf Trefferwürfe.
:::

Größere Wesen besitzen meist höhere `ST`/`KO`-Volkswerte und mehr Reichweite, sind dafür aber leichter zu treffen und schwerer zu verbergen.

## Grundbewegung & Bewegungsstufe (BSt)

Jede Bewegungsart (z. B. *Gehen*, *Laufen*, *Schwimmen*, *Klettern*, *Fliegen*) startet mit einer volks- und größenabhängigen **Grundbewegung**. Neue Bewegungsarten werden über [[Fertigkeiten & Ränge]] oder Kräfte erschlossen.

:::formula 1 BSt | = | ⌊Grundbewegung / 5⌋

- **Meter pro Bewegen-Aktion:** `Basis + aktive BSt` (im Beta-Charakterbogen automatisch berechnet, manuell überschreibbar).
- **Modifikation über BSt:** Effekte wie [[Evergreen-Statuseffekte|Beweglich (`+1 BSt`)]] / *Eingeschränkt (`−1 BSt`)* oder [[Reichweiten & Positionierung|Am Boden (`−4 BSt`)]] verändern die Bewegungsstufe ohne lästiges Prozentrechnen.
