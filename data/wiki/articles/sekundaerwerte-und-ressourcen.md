---
id: sekundaerwerte-und-ressourcen
title: "Sekundärwerte, Ressourcen & Rast"
category: "Attribute & Werte"
order: 30
status: published
betaVerified: true
source: "beta+obsidian"
summary: "LP, mLP, Initiative, fixe & skalierende AP/mAP, Überzugs-Strafe (Erschöpfung/Ermüdung), Reservierung, Ausbrennen, Pause & Rast."
tags: ["attribute", "ressourcen", "status", "beta-referenz"]
aliases: ["Sekundärattribute", "LP", "mLP", "Initiative", "AP", "mAP", "AP-Überzug", "Regeneration", "Pause", "Rast", "VSchw", "TrSchw", "Ausbrennen", "Reservierung"]
---
## Standardformeln für Sekundärwerte

Im Beta-Charakterbogen sind alle Formeln pro Charakter frei anpassbar (inklusive Rundungsregel). Die Standardwerte sind:

| Wert | Standardformel | Hinweis |
| --- | --- | --- |
| **LP (Lebenspunkte)** | `⌊(KO + ST) / 5⌋` | Physische Belastbarkeit · Basis-Regen: **`5`** |
| **mLP (Mentale LP)** | `⌊(AU + WK) / 5⌋` | Mentale Belastbarkeit · Basis-Regen: **`5`** |
| **Initiative (Ini)** | `WA − IN` | Absteigende Zugreihenfolge im Kampf |
| **AP** | Fix **`3`** oder skalierend **`(ST + KO) / 2`** | Physische Aktionsressource |
| **mAP** | Fix **`3`** oder skalierend **`(AU + WK) / 2`** | Mentale Aktionsressource |
| **BSt (Bewegungsstufe)** | `⌊Basis-Bewegung / 5⌋` | Siehe [[Größe & Bewegung]] |

:::merksatz Verwundungs- & Traumaschwellen
Standardwerte: **`4` (leicht) / `7` (mittel) / `10` (schwer)**. Erreicht ein einzelner Treffer eine Schwelle, entsteht eine entsprechende [[Verwundungen & Traumata|Verwundung bzw. ein Trauma]]. Ein einzelner Treffer verursacht dabei **höchstens so viel LP-/mLP-Verlust wie die schwere Schwelle** (inkl. Eigenschaften/Kräften).
:::

## AP- & mAP-Überzug (skalierender Modus)

:::beta Aktueller Beta-Stand (PR #101)
Im **skalierenden AP-/mAP-Modus** dürfen Kräfte über deinen aktuellen Vorrat hinaus eingesetzt werden (mit Warnhinweis vor dem Auslösen). Im **fixen Modus** bleibt ein Einsatz ohne ausreichenden Vorrat gesperrt.
:::

Übersteigen die Einsatzkosten deinen aktuellen AP- oder mAP-Stand im skalierenden Modus:

- **Defizit:** `Kosten − verfügbarer Vorrat` (der AP-/mAP-Pool fällt höchstens auf `0`).
- **Strafe:** `max(1, ⌊Defizit / 2⌋)`
- **AP-Überzug:** Du verlierst die Strafe als **LP** und erhältst ebenso viele Stapel [[Erweiterte Statuseffekte|Erschöpfung]] (Max-LP sinken bis zur erholsamen Rast).
- **mAP-Überzug:** Du verlierst die Strafe als **mLP** und erhältst ebenso viele Stapel [[Erweiterte Statuseffekte|Ermüdung]] (Max-mLP sinken bis zur erholsamen Rast).

:::beispiel AP-Überzug durchgerechnet
Dein Charakter hat noch `1 AP` und nutzt eine Kraft mit `4 AP` Kosten. Defizit = `3`. Strafe = `max(1, ⌊3 / 2⌋) = 1`: AP fallen auf `0`, du verlierst **`1 LP`** und erhältst **`+1 Erschöpfung`** (Max-LP `−1` bis zur erholsamen Rast).
:::

## Reservierung & Ausbrennen

- **Gebundene Ressourcen (Reservierung):** Kräfte oder Augmente können LP, mLP, AP, mAP oder eigene Ressourcen dauerhaft reservieren. Das senkt das freie Maximum bei Pause und Rast, bis du die Reservierung aufhebst.
- **Ausgebrannte Ressourcen (Ausbrennen):** Als *Ausbrennen* markierte Einsatzkosten regenerieren bei einer kurzen Pause **nicht** — sie kehren erst nach einer **erholsamen Rast** zurück.

## Pause, Erholsame Rast, Pflege & Trost

| Maßnahme | Dauer / Kontext | Wirkung im Beta-System |
| --- | --- | --- |
| **Pause** | Kurze Verschnaufpause (1–2 Std. ohne Kampf) | Stellt **AP & mAP** bis zum freien Maximum wieder her (*keine* ausgebrannten Ressourcen). |
| **Erholsame Rast** | Ruhiger Schlaf & Versorgung (6–8 Std.) | Heilt **1× LP- & mLP-Regeneration**, stellt AP, mAP & **ausgebrannte Ressourcen** wieder her und gibt [[Erweiterte Statuseffekte|Erschöpfung / Ermüdung]] frei. |
| **Pflege (Einsatz)** | Außerhalb des Kampfes | Verleiht *Gepflegt* → nächste erholsame Rast (`−1 Stapel`): **2× LP-Regen & Verwundungsheilung**. |
| **Trost (Einsatz)** | Außerhalb des Kampfes | Verleiht *Getröstet* → nächste erholsame Rast (`−1 Stapel`): **2× mLP-Regen & Traumaheilung** *(bleibt bei Unruhe ungenutzt erhalten)*. |

:::warnung Unruhe bei der Rast
Ist der Zustand [[Erweiterte Statuseffekte|Unruhe]] aktiv, regenerierst du bei der erholsamen Rast **keine mLP**, sondern verlierst `2 mLP` und baust `1` Stapel Unruhe ab. Dein *Getröstet*-Stapel wird dabei geschont.
:::

Die Spielleitung entscheidet, ob die äußeren Bedingungen für eine Pause oder erholsame Rast ausreichen. *(Hinweis: Frühere Obsidian-Notizen erwähnten noch „Fokuspunkte (FP)“ — diese wurden im Beta-System durch **Inspiration** und **Wendung** ersetzt.)*
