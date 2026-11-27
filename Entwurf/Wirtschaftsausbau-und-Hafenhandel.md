# Wirtschaftsausbau und Hafenhandel

**Vorschlag für Plebus.** Das Sägewerk verarbeitet Holz zu Brettern. Die Eisenmine fördert Eisen und die Schmiede fertigt daraus Nägel. Bretter und Nägel ergänzen die Kosten höherer Gebäudelevel. Der Hafenmarkt gibt Spielern eine zweite Bezugsquelle und einen Absatz für Überschüsse.

## Gebäude und Produktionsketten

Die vier neuen Gebäude haben eine Grundfläche von 2 × 2 Feldern. Die Werte sind Startpunkte für einen Balancetest bei 1× Spielgeschwindigkeit.

| Gebäude | Standort | Baukosten auf Level 1 | Grundfunktion |
| --- | --- | --- | --- |
| Eisenmine | Die Baufläche teilt eine Kante mit mindestens einem Bergfeld | 18 Holz, 12 Stein, 15 Gold | 1 Eisen je 12 s |
| Sägewerk | Wiese oder Wald | 14 Holz, 10 Stein, 10 Gold | 2 Holz → 1 Brett je 8 s |
| Schmiede | Wiese oder Wald | 16 Holz, 18 Stein, 15 Gold | 1 Eisen → 2 Nägel je 10 s |
| Hafenmarkt | Zwei Strandfelder und zwei Flachwasserfelder mit Wasserweg zum Kartenrand | 20 Holz, 16 Stein, 20 Gold | Ermöglicht Händlerbesuche und Handel |

Die Mine liefert direkt verwendbares Eisen. Die Aufbereitung des Erzes ist in ihrer Produktion enthalten. Sägewerk und Schmiede entnehmen ihre Rohstoffe aus dem Lager. Sie warten, wenn die Zutaten fehlen oder die Ausgabe keinen Platz hat. Mit jedem Ausbau sinkt bei Mine, Sägewerk und Schmiede die Zeit pro Charge um 1 s bis auf mindestens 1 s. Bretter, Eisen und Nägel verwenden die vorhandene Lagerkapazität pro Ware. Die Bauten sind mit Startressourcen verfügbar, sodass die Produktionsketten vor den höheren Ausbaustufen aufgebaut werden können.

**Werkzeuge als zweite Ausbaustufe des Wirtschaftssystems.** Die Schmiede könnte zwischen Nägeln und Werkzeugen umschalten. Ein Werkzeug kostet 2 Eisen und 1 Brett und dauert auf Level 1 14 s. Ein Werkzeug könnte einmalig an Mine, Sägewerk oder Schmiede eingesetzt werden und deren Produktionszeit dauerhaft um 10 % verkürzen, bei mindestens 1 s pro Charge. Für den ersten Ausbau reichen Nägel als Schmiederezept. So lässt sich die Versorgung mit Baumaterial testen, bevor Werkzeuge mit ihr um Eisen konkurrieren.

## Ausbauten bis Level 10

Die folgenden Kosten kommen zu den normalen Ausbaukosten hinzu. Maßgeblich ist das **Ziellevel**. Die Staffel gilt für bestehende und neue Gebäude. Als Grundkosten pro Ausbau der vier neuen Gebäude bieten sich jeweils Ziellevel + 8 Holz und Stein sowie Ziellevel + 5 Gold an.

| Ziellevel | Bretter zusätzlich | Nägel zusätzlich |
| --- | ---: | ---: |
| 2–4 | 0 | 0 |
| 5 | 2 | 0 |
| 6 | 3 | 0 |
| 7 | 4 | 2 |
| 8 | 5 | 3 |
| 9 | 6 | 4 |
| 10 | 8 | 6 |

Damit beginnt der Bedarf an Brettern beim dritten Gebäudesprite und der Bedarf an Nägeln beim vierten. Die bestehenden Gebäudelevel eines geladenen Spielstands gelten weiter. Die neuen Kosten greifen beim jeweils nächsten Ausbau.

## Hafenmarkt

### Bauplatz und Zufahrt

Jeder Spieler kann höchstens **einen Hafenmarkt** gleichzeitig besitzen. Seine 2 × 2 Baufläche besteht aus zwei nebeneinanderliegenden Strandfeldern und den beiden Flachwasserfeldern direkt davor. Die Anordnung ist in allen vier Ausrichtungen möglich. Als Strandfelder gelten hier die bebaubaren Landfelder unmittelbar an der Kante zum vorgesehenen Kai.

Von der Wasserseite des Kais muss ein zusammenhängender Weg über Flach- oder Tiefwasser zu einem Wasserfeld am Kartenrand führen. Die Felder auf diesem Weg müssen eine Kante teilen. Damit eignen sich auch Buchten mit schmaler Zufahrt, während abgeschlossene Binnenseen keinen Bauplatz bieten.

### Händlerbesuche und Hafenlevel

Das Handelsschiff kommt von der Wasserseite zum Kai. Der erste Händler kommt 30 Spielsekunden nach dem Bau, bleibt **60 Sekunden** und ist nach der Abfahrt **5 Minuten** abwesend. Danach beginnt der nächste Besuch. Die Spielgeschwindigkeit bestimmt die Dauer in Echtzeit. Im Marktfenster steht, wann der Händler ankommt oder abfährt. Beim Speichern wird der aktuelle Besuch mit seiner Restdauer, dem Vorrat und dem Handelsbudget festgehalten.

Bei Ankunft hat der Händler einen begrenzten **Verkaufsvorrat pro Ware** und ein gemeinsames **Einkaufsbudget** für alle Waren. Ein Kauf nimmt Ware aus seiner Verkaufsliste. Ein Verkauf an den Händler verbraucht sein Einkaufsbudget. Die Marktansicht zeigt beide verbleibenden Limits und den verfügbaren Lagerplatz des Spielers.

Auf Level 1 beträgt das Einkaufsbudget **120 Gold**. Jedes Hafenlevel darüber bringt ab dem nächsten Besuch **15 Gold mehr Einkaufsbudget** und **eine zusätzliche Einheit je angebotener Ware**. Ein Hafen auf Level 5 bietet damit 180 Gold Budget und vier zusätzliche Einheiten je Ware. Auf Level 10 sind es 255 Gold und neun zusätzliche Einheiten je Ware.

### Feste Preise pro Einheit

| Ware | Spieler kauft für | Spieler verkauft für | Vorrat pro Besuch auf Level 1 |
| --- | ---: | ---: | ---: |
| Holz | 4 Gold | 2 Gold | 20 |
| Stein | 5 Gold | 3 Gold | 16 |
| Fisch | 5 Gold | 2 Gold | 12 |
| Brot | 6 Gold | 3 Gold | 12 |
| Bretter | 10 Gold | 5 Gold | 10 |
| Eisen | 12 Gold | 6 Gold | 8 |
| Nägel | 8 Gold | 4 Gold | 12 |
| Werkzeuge, falls eingeführt | 24 Gold | 12 Gold | 3 |

Der niedrigere Verkaufspreis verhindert einen Gewinn durch direkten Rückverkauf. Auch importiertes Holz oder Eisen lässt sich zu diesen Startpreisen durch Verarbeitung und anschließenden Verkauf nicht mit Gewinn umsetzen. Manuelle Käufe und Verkäufe sind während des Besuchs möglich. Der Kauf ist auf Vorrat, Geld und Lagerplatz begrenzt. Der Verkauf ist auf die eigene Ware und das verbleibende Einkaufsbudget begrenzt.

### Automatisch Überschüsse verkaufen

Pro Ware kann der Spieler **Automatisch verkaufen**, einen **Mindestbestand** und optional eine **Höchstmenge pro Besuch** einstellen. Bei Ankunft arbeitet der Markt die aktivierten Waren in der eingestellten Reihenfolge ab. Er verkauft ganze Einheiten oberhalb des Mindestbestands, begrenzt durch die Höchstmenge und das verbleibende Händlerbudget. Änderungen an den Regeln gelten ab dem nächsten Besuch. Während der aktuellen Liegezeit kann der Spieler zusätzlich manuell handeln.

Ein Beispiel für Hafenlevel 1 mit 120 Gold Budget und Brettern vor Nägeln in der Verkaufsliste. Von 23 Brettern bleiben bei einem Mindestbestand von 5 noch 18 zum Verkauf, also 90 Gold. Sind danach noch 10 Nägel freigegeben, kann der Händler für die übrigen 30 Gold sieben davon kaufen. Übrig bleiben zwei Gold Einkaufsbudget und drei der freigegebenen Nägel.

## Grafiken

- [Gebäudeatlas](Wirtschaftsgrafiken/gebaeude.webp) mit vier Zeilen von oben nach unten: Eisenmine, Sägewerk, Schmiede und Hafenmarkt. Die fünf Spalten entsprechen den Levelpaaren 1–2, 3–4, 5–6, 7–8 und 9–10. Jede transparente Zelle ist 192 × 192 Pixel groß und für die bestehende 2 × 2 Kartenfläche vorgesehen.
- [Waren und Handelsschiff](Wirtschaftsgrafiken/waren-und-handelsschiff.webp) im 3 × 2 Raster mit transparenten Zellen von 192 × 192 Pixeln. Oben liegen Bretter, Eisen und Nägel. Unten liegen Werkzeuge, das anfahrende Handelsschiff und das Schiff mit gerefftem Segel am Kai. Das Schiff kann während des Besuchs als eigener Sprite neben dem Markt auf dem Wasser stehen.
