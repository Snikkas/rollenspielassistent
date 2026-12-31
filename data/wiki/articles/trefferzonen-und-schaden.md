---
id: trefferzonen-und-schaden
title: "Trefferzonen & Schaden"
category: "Kampf & Aktionen"
order: 60
status: published
betaVerified: true
source: "beta+obsidian"
summary: "W100-Trefferzonentabelle, Zielen (+1V / ±0 / +1N), Rüstungsschutz, Schadensarten und kombinierter Schaden."
tags: ["kampf", "beta-referenz"]
aliases: ["Trefferzonen", "Zielen", "Schaden", "Schadensarten", "Schnittschaden", "Stichschaden", "Schlagschaden", "Kombinierter Schaden", "gRP", "mRP"]
---
## Trefferzonentabelle (W100) & Zielen

Wird ein Treffer nicht [[Abwehr & Blocken|geblockt]] und nicht gezielt angesagt, bestimmt ein **W100** die getroffene Körperzone. Beim **Zielen** wählst du die Zone selbst (Standard-Größen im Beta-System pro Zone anpassbar):

| W100 | Trefferzone | Zonengröße | Modifikator beim Zielen |
| --- | --- | --- | --- |
| `01–10` | **Kopf** | klein | **`+1` Nachteil** |
| `11–50` | **Rumpf** | groß | **`+1` Vorteil** |
| `51–62` | **Arm links** | normal | `±0` |
| `63–74` | **Arm rechts** | normal | `±0` |
| `75–87` | **Bein links** | normal | `±0` |
| `88–100` | **Bein rechts** | normal | `±0` |

## Grundschaden & Rüstungsschutz

Ein erfolgreicher [[Trefferwurf & Trefferwert|Trefferwurf]] verursacht Grundschaden in Höhe der erzielten [[Erfolgsgrade & Krits|EG]] zuzüglich Waffenschaden und Krit-Bonus (`+2` bei kritischem Treffer).

Jede Trefferzone kann eigenen Schutz besitzen gegen:
- **gRP** — generelle Rüstungspunkte (wirken gegen alle physischen Schadensarten)
- **Schnitt**, **Durchstoß (Stich)** und **Einschlag (Schlag)** — spezifischer Schutz
- **mRP** — mentale Rüstungspunkte

## Physische Schadensarten

| Schadensart | Typische Waffen | Übliches Angriffsattribut |
| --- | --- | --- |
| **Schnittschaden** | Klingen, Säbel, Schwerter (ziehend/hauend) | **`GW`** (Gewandtheit) |
| **Stichschaden** | Speere, Degen, Pfeile, Dolche (punktuell) | **`PR`** (Präzision) |
| **Schlagschaden** | Keulen, Hämmer, Morgensterne (stumpf/wuchtig) | **`ST`** (Stärke) |

## Kombinierter Schaden

Besitzt eine Waffe kombinierten Schaden (z. B. durch **`Wuchtklinge`** = Einschlag-Schnitt oder **`Wuchtpieke`** = Einschlag-Stich), wird gegen die getroffene Rüstung **automatisch die vorteilhaftere Schadensart** angewendet — also diejenige, gegen die der Gegner den **niedrigeren** Rüstungsschutz hat.
