---
id: runden-und-aktionen
title: "Runden, Züge & Aktionsarten"
category: "Kampf & Aktionen"
order: 10
status: published
betaVerified: true
source: "beta"
summary: "Initiative, Zug-Budget 1.0, Haupt-/Schnell-/Voll-/Frei-/Übergreifende Aktion, Einsatz, Unterarten sowie Beschleunigt, Wendung & Risiko."
tags: ["kampf", "aktionen", "basiswissen", "beta-referenz"]
aliases: ["Runde", "Zug", "Züge", "Aktionen", "Aktionsarten", "Hauptaktion", "Schnellaktion", "Vollaktion", "Freiaktion", "Reaktion", "Sofortaktion", "Fokusaktion", "Eigenschaft", "Einsatz", "Beschleunigt", "Wendung", "Risiko", "Basisaktionen"]
---
## Runden, Initiative & Zug-Budget (`1.0`)

:::beta Beta-Wahrheit (Ersetzt altes Flut-/Ebbephasen-System)
Im aktuellen Rollenspielassistenten gilt das **Zug-Budget `1.0`**. Alte Begriffe wie *Flutphase*, *Ebbephase*, *Grundaktion* oder *Kraftaktion* sind überholt und werden durch diese klaren Aktionsarten ersetzt.
:::

Eine Kampfsituation verläuft in **Runden**. In absteigender [[Sekundärwerte, Ressourcen & Rast|Initiative-Reihenfolge]] erhält jeder Charakter einen **Zug**, der sich frei auf eine der drei Optionen verteilt:

| Option | Aufbau | Budget |
| --- | --- | --- |
| **Option A · Standard** | `1` Hauptaktion + `1` Schnellaktion | `0.6 + 0.4 = 1.0` |
| **Option B · Flink** | `2` Schnellaktionen (zweite belegt Hauptaktions-Slot) | `0.4 + 0.4` |
| **Option C · Voller Einsatz** | `1` Vollaktion | `1.0` |

Zusätzlich darfst du in deinem Zug **beliebig viele Freiaktionen (`0`)** einsetzen. Zu Beginn jeder neuen Runde wird das Budget automatisch zurückgesetzt.

## Übersicht aller Hauptaktionsarten

| Aktionsart | Gewicht | Bedeutung |
| --- | --- | --- |
| **Hauptaktion** | **`0.6`** | Deine hauptsächliche Handlung für diese Runde (z. B. Waffenangriff). |
| **Schnellaktion** | **`0.4`** | Eine schnelle Handlung zusätzlich zur Hauptaktion (z. B. Aufstehen). |
| **Vollaktion** | **`1.0`** | Eine langwierige Handlung, die deinen gesamten Zug verbraucht. |
| **Freiaktion** | **`0`** | Eine blitzschnelle Handlung ohne nennenswerten Zeitaufwand. |
| **Übergreifende Aktion** | **`> 1`** | Braucht mehrere Runden in einzelnen Teilaktionen. |
| **Einsatz** | *Zeit* | Zu aufwendig für Kämpfe; üblicherweise außerhalb von Kampfsituationen (z. B. [[Sekundärwerte, Ressourcen & Rast|Pflege & Trost]]). |

## Aktionsunterarten & Eigenschaften

- **Reaktion:** Kann außerhalb des eigenen Zuges eingesetzt werden, wenn ein Auslöser eintritt (siehe [[Abwehr & Blocken]]).
- **Sofortaktion:** Jederzeit einsetzbar — auch außerhalb des Zuges und sogar mitten in laufenden Aktionen.
- **Fokusaktion:** Erfordert vorangegangene Handlungen, bevor sie ausgelöst werden kann.
- **Eigenschaft (Tag · Passiv):** Passive Befähigung ohne „Einsetzen“-Knopf im Charakterbogen.

## Zentrale Kampf- & Zeitmanöver

- **Beschleunigt:** Senkt die benötigte Aktionsstufe im Zug-Budget um **1 Stufe**: `Vollaktion (1.0) → Hauptaktion (0.6) → Schnellaktion (0.4) → Freiaktion (0)`.
- **Wendung (`1× / Spielrunde`):** Freiaktion zur Wurfmanipulation — wiederholt einen Wurf unter gleichen Bedingungen *vor* den Konsequenzen (neues Ergebnis zählt; max. `1` Wurfmanipulation pro Wurf).
- **Risiko (`1× / Runde`):** Beschleunigt eine Schnellaktion, danach bist du bis zum Beginn deines nächsten Zuges [[Erweiterte Statuseffekte|Wehrlos]] (keine Aktionen einsetzbar).
- **Überbrückung:** Verschiebt **Vorbereitung**, **Zielen** oder **Plan schmieden** auf die nächste Runde.
