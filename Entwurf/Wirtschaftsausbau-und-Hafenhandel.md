# Bibliothek, Wirtschaftsausbau und Hafenhandel

**Vorschlag für Plebus.** Ab 100 Einwohnern kann der Spieler eine Bibliothek bauen. Ihr Ausbau öffnet jeweils zwei weitere Level für gewöhnliche Gebäude. Stufe 2 bringt Bretter, Stufe 3 Nägel und Stufe 4 Dachziegel. Auf Stufe 5 fertigt die Fensterwerkstatt aus Glas und Eisen fertige Fenster. Der Hafen hat eine eigene Forschungsreihe mit fünf Stufen.

## Bibliothek und Forschung

Sobald ein Spieler zum ersten Mal **100 Einwohner** erreicht, wird die Bibliothek im Baumenü verfügbar. Pro Spieler ist eine Bibliothek auf einer bebaubaren Fläche von 2 × 2 Feldern vorgesehen. Der Bau und Ausbau der Bibliothek kostet Holz und Stein. Forschungen der Stufen 1–3 kosten ebenfalls Holz und Stein. Ab Stufe 4 kommen **Gold und Papier** dazu. Forschung ist mit der Bezahlung sofort abgeschlossen. Bau und Ausbau des erforschten Gebäudes werden separat bezahlt.

| Bibliotheksstufe | Bau oder Ausbau | Gewöhnliche Gebäude | Neue Forschung und Kosten |
| --- | --- | --- | --- |
| 1 | 65 Holz, 60 Stein | Level 1–2 | Küstenhandel |
| 2 | 80 Holz, 70 Stein | Level 3–4 | Sägewerk für 24 Holz, 16 Stein. Kaiausbau |
| 3 | 105 Holz, 85 Stein | Level 5–6 | Eisenmine für 32 Holz, 24 Stein. Schmiede für 36 Holz, 30 Stein nach Erforschung der Mine. Papiermühle für 26 Holz, 18 Stein. Lagerkai |
| 4 | 130 Holz, 105 Stein | Level 7–8 | Ziegelei für 42 Holz, 34 Stein, 18 Gold, 2 Papier. Handelskontor |
| 5 | 155 Holz, 125 Stein | Level 9–10 | Glashütte für 54 Holz, 44 Stein, 24 Gold, 3 Papier. Fensterwerkstatt für 48 Holz, 38 Stein, 28 Gold, 4 Papier nach Erforschung der Glashütte. Kaufmannsgilde |

Die sechs bisherigen Gebäudetypen stehen von Spielbeginn an für Level 1–2 zur Verfügung. Fünf vollständig belegte Wohnhäuser auf Level 2 reichen für die 100 Einwohner. Diese Einwohner brauchen im laufenden Betrieb 100 Einheiten Nahrung pro Minute. Insgesamt 15 Bauernhöfe und Fischereien auf Level 2 liefern diese Menge rechnerisch. Beim kleinen Start reicht ein Lagerhaus auf Level 2 für die Baustoffe der ersten Bibliothek. Zwei Lagerhäuser auf Level 2 reichen für ihren ersten Ausbau. Die Bibliotheksstufe erhöht die Levelgrenze für vorhandene und bereits erforschte gewöhnliche Gebäude sofort. Neue Gebäudetypen müssen jeweils erforscht werden. Die Hafenstufen haben eigene Forschungskosten und Voraussetzungen.

Erreichte Freischaltungen werden pro Spieler gespeichert. Ein Abriss lässt bereits erforschte Technologien und die erreichte Levelgrenze bestehen. Für weitere Forschungen ist eine vorhandene Bibliothek der erforderlichen Stufe nötig. Gebäude in bestehenden Spielständen behalten ihr erreichtes Level.

### Forschungsmenü

Ein Klick auf die Bibliothek öffnet ein **Forschungsbuch** mit Pergamentseiten, dunklem Holz und Messingkanten. Das Stufenregister oben zeigt die fünf Bibliotheksbilder, die freigeschalteten Gebäudelevel und den neuen Baustoff je Stufe. Darunter stehen links die Werkstätten und Hafentechnologien mit ihrem Status. Rechts zeigt der ausgewählte Eintrag die Voraussetzungen, Forschungskosten und den Effekt. Bei einem Hafenausbau stehen das künftige Einkaufsbudget und der zusätzliche Vorrat je Ware direkt bei der Freischaltung.

Verfügbare Einträge zeigen **Erforschen** und die Gesamtkosten. Bei späten Forschungen erscheinen Gold und Papier neben Holz und Stein. Gesperrte Einträge nennen die fehlende Bibliotheksstufe oder Vorforschung. Fehlen Ressourcen, zeigt die Ansicht den Fehlbetrag. Der eigene Ausbauknopf der Bibliothek zeigt Kosten und nächste Freischaltungen. Auf schmalen Bildschirmen folgt die Detailansicht unter der Liste. [Menüentwurf für Bibliotheksstufe 2](Wirtschaftsgrafiken/forschungsmenue.webp)

## Produktionsketten

Die Produktionsgebäude haben eine Grundfläche von 2 × 2 bebaubaren Feldern. Die Mine teilt zusätzlich eine Kante mit mindestens einem Bergfeld. Die Zeiten gelten für Gebäudelevel 1 und Spieltempo 1×.

| Bibliotheksstufe | Gebäude | Rezept | Zeit je Charge |
| --- | --- | --- | ---: |
| 2 | Sägewerk | 2 Holz → 1 Brett | 8 s |
| 3 | Eisenmine | 1 Eisen aus der Lagerstätte | 12 s |
| 3 | Schmiede | 1 Eisen → 2 Nägel | 10 s |
| 3 | Papiermühle | 2 Holz → 1 Papier | 12 s |
| 4 | Ziegelei | 2 Holz → 2 Dachziegel aus lokalem Ton | 12 s |
| 5 | Glashütte | 2 Holz und 1 Stein → 1 Glas | 15 s |
| 5 | Fensterwerkstatt | 1 Glas und 1 Eisen → 1 Fenster | 16 s |

Die Eisenaufbereitung ist in der Mine enthalten. Die Ziegelei gewinnt den Ton vor Ort und nutzt Holz als Brennstoff. In der Glashütte steht Stein für den quarzhaltigen Rohstoff. Holz liefert die Hitze. Die Fensterwerkstatt setzt die Glasscheiben in einen Eisenrahmen ein. Produktionen warten bei fehlenden Zutaten oder vollem Lager. Jedes Gebäudelevel verkürzt die Charge um 1 s bis auf mindestens 1 s. Die vorhandene Lagerkapazität gilt pro Ware auch für die neuen Ressourcen.

Die Papiermühle ist eine eigene Produktion, damit Sägewerk und Mühle parallel arbeiten können. Sie benötigt beim Erstbau Baustoffe, die auf Stufe 3 bereits verfügbar sind. Das Papier wird beim Kauf später Forschungen verbraucht. Der Forschungszweig für Ziegelei, Glashütte und Fensterwerkstatt sowie die letzten beiden Hafentechnologien benötigen zusammen 17 Papier.

Als spätere Erweiterung könnte die Schmiede auf Bibliotheksstufe 5 zusätzlich Werkzeuge aus 2 Eisen und 1 Brett fertigen, mit 14 s Grundzeit. Dafür wäre eine eigene Forschung für 40 Holz, 32 Stein, 20 Gold und 3 Papier vorgesehen. Ein Werkzeug könnte einmalig an Mine, Sägewerk oder Schmiede eingesetzt werden und deren Produktionszeit dauerhaft um 10 % verkürzen, bis auf mindestens 1 s. Werkzeuge sind für die Bau- und Ausbaukette nicht erforderlich.

## Baukosten und gewöhnliche Ausbauten

Bei den bisherigen Gebäuden entsprechen Bau- und Grundkosten der heutigen Plebus-Balance. Für die neuen Produktionen gelten die vorgeschlagenen Werte unten. `L` bezeichnet das Ziellevel. Die Bibliothek und der Hafen verwenden ihre eigenen Tabellen.

| Gebäude | Bau auf Level 1 | Grundkosten pro Ausbau vor Baustoffzuschlägen |
| --- | --- | --- |
| Holzfäller | 12 Stein, 10 Gold | je L + 8 Stein und Gold |
| Steinbruch | 12 Holz, 10 Gold | je L + 8 Holz und Gold |
| Fischerei und Bauernhof, je Gebäude | 10 Holz, 10 Stein, 10 Gold | je L + 9 Holz, Stein und Gold |
| Wohnhaus | 10 Holz, 10 Stein | je L + 9 Holz und Stein |
| Lagerhaus | 10 Holz, 10 Stein, 10 Gold | je L + 3 Holz, Stein und Gold |
| Sägewerk | 14 Holz, 10 Stein, 10 Gold | L + 8 Holz, L + 6 Stein, L + 5 Gold |
| Eisenmine | 18 Holz, 12 Stein, 15 Gold, 2 Bretter | L + 10 Holz, L + 8 Stein, L + 7 Gold |
| Schmiede | 16 Holz, 18 Stein, 15 Gold, 3 Bretter | L + 8 Holz, L + 10 Stein, L + 7 Gold |
| Papiermühle | 18 Holz, 14 Stein, 16 Gold, 3 Bretter | L + 9 Holz, L + 8 Stein, L + 7 Gold |
| Ziegelei | 20 Holz, 22 Stein, 18 Gold, 4 Bretter, 2 Nägel | L + 10 Holz, L + 12 Stein, L + 8 Gold |
| Glashütte | 24 Holz, 28 Stein, 24 Gold, 5 Bretter, 3 Nägel, 2 Dachziegel | L + 12 Holz, L + 14 Stein, L + 10 Gold |
| Fensterwerkstatt | 26 Holz, 24 Stein, 26 Gold, 5 Bretter, 3 Nägel, 3 Dachziegel | L + 12 Holz, L + 12 Stein, L + 10 Gold |

Die folgenden Baustoffe kommen beim **Ausbau** zu den Grundkosten hinzu. Damit lässt sich jedes neue Produktionsgebäude mit Baustoffen der vorigen Stufen errichten und zuerst auf Level 1 betreiben.

| Ziellevel | Bibliothek | Bretter | Nägel | Dachziegel | Fenster |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 | ab Spielbeginn | 0 | 0 | 0 | 0 |
| 3 | 2 | 2 | 0 | 0 | 0 |
| 4 | 2 | 4 | 0 | 0 | 0 |
| 5 | 3 | 4 | 2 | 0 | 0 |
| 6 | 3 | 5 | 4 | 0 | 0 |
| 7 | 4 | 5 | 4 | 2 | 0 |
| 8 | 4 | 6 | 5 | 4 | 0 |
| 9 | 5 | 6 | 5 | 4 | 2 |
| 10 | 5 | 8 | 6 | 6 | 4 |

Ein Wohnhaus auf Ziellevel 5 kostet beispielsweise 14 Holz, 14 Stein, 4 Bretter und 2 Nägel. Der Ausbau setzt Bibliotheksstufe 3 voraus.

## Forstwirtschaft

Der Holzfäller bleibt von Beginn an verfügbar und kann wie bisher auf Wiese oder Wald gebaut werden. Jeder freie Waldabschnitt liefert Holz aus einem eigenen Vorrat. Damit beeinflusst die Lage des Holzfällers, wie lange er bei voller Leistung arbeiten kann.

### Fällen und Nachwuchs

| Regel | Startwert für den Balancetest |
| --- | --- |
| Holzvorrat eines ausgewachsenen Waldfelds | 8 Holz |
| Arbeitsbereich | Freie Waldfelder in bis zu zwei Schritten ab der Kante der 2 × 2 Baufläche |
| Ertrag pro erfolgreichem Schlag | 1 Holz, direkt ins Lager |
| Dauer eines Schlags | Wie beim bestehenden Holzfäller, auf Level 1 alle 10 Spielsekunden |
| Natürlicher Nachwuchs | Ein verbleibender Wald gewinnt alle 90 Spielsekunden 1 Holz bis zur Obergrenze von 8 |
| Langsames Sammeln | Ohne nutzbaren Wald sammelt der Holzfäller 1 Holz alle 30 Spielsekunden |

Für die Reichweite zählen gemeinsame Feldkanten. Wasser und Berge unterbrechen den Arbeitsweg. Der Holzfäller nutzt zuerst das nächste geeignete Feld und bei gleicher Distanz den größeren Waldvorrat. Bei vollem Lager setzt er aus. Holz wird erst aus dem Wald entnommen, wenn eine Einheit ins Lager passt.

Der **nachhaltige Modus** ist voreingestellt. Der Holzfäller lässt dabei mindestens zwei Holz je Waldfeld stehen. Nachwuchs zählt, solange auf dem Feld ein bis sieben Holz stehen. Weiteres Fällen setzt die laufende Nachwuchszeit nicht zurück. Im **vollen Einschlag** darf der Holzfäller Felder bis auf null leeren. Ein leeres Feld bleibt als Lichtung mit Stümpfen sichtbar, bis es aufgeforstet wird. Das langsame Sammeln sichert auch auf waldarmen Karten den Zugang zu Bauholz. Es bleibt auf höheren Gebäudeleveln bei einer Einheit pro 30 Sekunden.

Ein Holzfäller auf Level 1 kann aus acht Waldfeldern kurzfristig sechs Holz pro Minute schlagen. Die acht Felder liefern zusammen im Mittel rund 5,3 Holz pro Minute nach. Bei dauerhaft voller Leistung sinkt der Vorrat daher auch mit acht Feldern langsam. Weitere erreichbare Waldfelder verlängern den Betrieb und können die gleiche Produktion dauerhaft tragen.

### Aufforsten und Bauen

Über **Aufforsten** wählt der Spieler eine freie Lichtung oder Wiese im Arbeitsbereich. Der Holzfäller verbraucht 1 Holz und setzt für 60 Spielsekunden mit dem Fällen aus. Die Pflanzung ist in dieser Zeit sichtbar. Danach entsteht ein junges Waldfeld mit 4 Holz Vorrat. Es wächst nach den üblichen Regeln weiter. Ein Feld kann nur eine laufende Pflanzung haben.

Wald bleibt bebaubar. Beim Bau werden die überdeckten Felder gerodet und eine laufende Pflanzung endet. Nach einem Abriss bleibt dort eine Lichtung für die Aufforstung. Das Roden beim Bau erzeugt keinen Lagerertrag. So lohnt sich das planmäßige Fällen als Holzquelle.

### Anzeige und gemeinsamer Wald

Die Holzfäller-Ansicht zeigt Reichweite, Betriebsart, erreichbaren Holzvorrat und den Grund für einen Stillstand. Auf der Karte unterscheiden sich dichter Wald, lichter Wald, Stümpfe und Setzlinge. Bei Auswahl eines Waldfelds sind Vorrat und Zeit bis zum nächsten Nachwuchs sichtbar.

Waldfelder werden auf der gemeinsamen Karte geteilt. Jeder Schlag verbraucht genau eine Einheit aus demselben Feldvorrat. Werden zwei Schläge zugleich fällig, verarbeitet der Server sie nacheinander in Gebäudereihenfolge und prüft den Vorrat für jeden Schlag erneut. Waldfelder ohne Änderungen können beim Laden aus dem Karten-Seed wiederhergestellt werden. Der Spielstand speichert Rodungen, Bestandsänderungen und laufende Pflanzungen.

## Lagerreserven

Im Lager kann der Spieler je Ware eine **automatische Reserve** einstellen. Automatische Verarbeitung, Aufforstung und automatischer Verkauf dürfen nur den Bestand oberhalb dieser Reserve verbrauchen. Ein Produktionsauftrag prüft alle Zutaten zusammen. Reicht eine davon nicht, wartet er und zeigt die Ursache an. Die Ernährung der Einwohner hat Vorrang. Wer selbst baut, forscht oder manuell verkauft, kann die Reserve verwenden und sieht vor dem Kauf den danach verbleibenden Bestand.

Die Marktregel behält ihren eigenen Mindestbestand. Beim automatischen Verkauf gilt der höhere Wert aus **Lagerreserve** und **Marktminimum**. Dadurch können Spieler beispielsweise 8 Eisen für die eigene Verarbeitung schützen und den automatischen Verkauf erst ab 11 Eisen erlauben.

Bei 12 Eisen im Lager, einer Reserve von 8 und einem Marktminimum von 10 kann eine Schmiede zuerst 1 Eisen verbrauchen. Danach ist höchstens 1 Eisen automatisch verkäuflich. Die restlichen 10 Eisen bleiben im Lager. Hat ein Spieler mehrere Betriebe für dieselbe Ware, kann er einem Betrieb Vorrang geben. Gleichrangige Betriebe kommen abwechselnd zum Zug.

## Hafenmarkt

### Bauplatz und Zufahrt

Jeder Spieler kann höchstens **einen Hafenmarkt** gleichzeitig besitzen. Seine 2 × 2 Baufläche besteht aus zwei nebeneinanderliegenden Strandfeldern und den beiden Flachwasserfeldern direkt davor. Die Anordnung ist in allen vier Ausrichtungen möglich. Als Strandfelder gelten hier die bebaubaren Landfelder unmittelbar an der Kante zum vorgesehenen Kai.

Von der Wasserseite des Kais muss ein zusammenhängender Weg über Flach- oder Tiefwasser zu einem Wasserfeld am Kartenrand führen. Die Felder auf diesem Weg müssen eine Kante teilen. Damit eignen sich auch Buchten mit schmaler Zufahrt, während abgeschlossene Binnenseen keinen Bauplatz bieten.

### Hafenforschung und Ausbauten

Der Hafen hat **fünf Stufen einschließlich des Erstbaus**. Jede Stufe braucht die gleich hohe Bibliothek und eine eigene Forschung. Die Hafentechnologien bauen aufeinander auf. Nach der Forschung bezahlt der Spieler den Bau oder Ausbau separat. Der nächste Händlerbesuch verwendet die erreichte Hafenstufe für seine Handelslimits.

| Hafenstufe | Forschung | Forschungskosten | Bau oder Ausbau | Händlerbudget | Zusätzliche Einheiten je freigegebener Ware |
| --- | --- | --- | --- | ---: | ---: |
| 1 | Küstenhandel | 30 Holz, 20 Stein | 20 Holz, 16 Stein, 20 Gold | 120 Gold | 0 |
| 2 | Kaiausbau | 36 Holz, 28 Stein | 18 Holz, 16 Stein, 12 Gold, 2 Bretter | 150 Gold | 2 |
| 3 | Lagerkai | 48 Holz, 36 Stein | 22 Holz, 20 Stein, 16 Gold, 4 Bretter, 2 Nägel | 180 Gold | 4 |
| 4 | Handelskontor | 60 Holz, 48 Stein, 22 Gold, 3 Papier | 26 Holz, 24 Stein, 20 Gold, 5 Bretter, 4 Nägel, 2 Dachziegel | 215 Gold | 6 |
| 5 | Kaufmannsgilde | 75 Holz, 60 Stein, 35 Gold, 5 Papier | 32 Holz, 28 Stein, 25 Gold, 6 Bretter, 5 Nägel, 4 Dachziegel, 2 Fenster | 255 Gold | 9 |

### Händlerbesuche

Das Handelsschiff kommt von der Wasserseite zum Kai. Der erste Händler kommt 30 Spielsekunden nach dem Bau, bleibt **60 Sekunden** und ist nach der Abfahrt **5 Minuten** abwesend. Die Spielgeschwindigkeit bestimmt die Dauer in Echtzeit. Das Marktfenster zeigt die Restzeit und beim Speichern werden Besuch, Restdauer, Vorräte und Budget festgehalten.

Bei Ankunft hat der Händler einen begrenzten Verkaufsvorrat je Ware und ein gemeinsames Einkaufsbudget. Einkäufe des Spielers verringern den Vorrat. Verkäufe des Spielers verbrauchen das Händlerbudget. Beides wird pro Besuch neu angesetzt. Ein Hafen auf Stufe 3 bietet pro Besuch beispielsweise 14 Bretter und kann für insgesamt 180 Gold Waren ankaufen.

### Feste Preise pro Einheit

Eine Ware ist ab der angegebenen **tatsächlich gebauten Hafenstufe** handelbar. Das gilt für Kauf und Verkauf. Das Angebot des Besuchs besteht aus dem Grundvorrat und dem Zuschlag des erreichten Hafenlevels.

| Ware | Ab Hafenstufe | Spieler kauft für | Spieler verkauft für | Grundvorrat |
| --- | ---: | ---: | ---: | ---: |
| Holz | 1 | 4 Gold | 2 Gold | 20 |
| Stein | 1 | 5 Gold | 3 Gold | 16 |
| Fisch | 1 | 5 Gold | 2 Gold | 12 |
| Brot | 1 | 6 Gold | 3 Gold | 12 |
| Bretter | 2 | 10 Gold | 5 Gold | 10 |
| Eisen | 3 | 12 Gold | 6 Gold | 8 |
| Nägel | 3 | 8 Gold | 4 Gold | 12 |
| Papier | 3 | 10 Gold | 5 Gold | 8 |
| Dachziegel | 4 | 9 Gold | 4 Gold | 8 |
| Glas | 5 | 18 Gold | 9 Gold | 6 |
| Fenster | 5 | 32 Gold | 16 Gold | 4 |
| Werkzeuge, falls eingeführt | 5 | 24 Gold | 12 Gold | 3 |

Der niedrigere Verkaufspreis verhindert einen Gewinn durch direkten Rückverkauf. Auch die Verarbeitung importierter Rohstoffe bringt bei diesen Ansätzen keinen Handelsgewinn. Manuelle Käufe sind auf Vorrat, Gold und Lagerplatz begrenzt. Manuelle Verkäufe sind auf eigene Vorräte und das verbleibende Händlerbudget begrenzt.

### Automatisch Überschüsse verkaufen

Pro Ware kann der Spieler **Automatisch verkaufen**, einen **Mindestbestand** und optional eine **Höchstmenge pro Besuch** einstellen. Bei Ankunft arbeitet der Markt die aktivierten Waren in der eingestellten Reihenfolge ab. Er berücksichtigt Marktminimum, Lagerreserve, Höchstmenge und verbleibendes Budget. Geänderte Regeln gelten ab dem nächsten Besuch. Während der Liegezeit kann der Spieler zusätzlich manuell handeln.

Ein Beispiel für Hafenstufe 3 bei 180 Gold Händlerbudget. Die Lagerreserve für Bretter liegt bei 3, der Mindestbestand des Marktes bei 5. Von 33 Brettern verkauft der Markt also 28 für 140 Gold. Von 12 anschließend freigegebenen Nägeln kauft der Händler mit den restlichen 40 Gold noch 10.

## Karawanenhandel

Der **Karawanenposten** bietet einen Handelsweg für Siedlungen im Inland. Er steht auf 2 × 2 bebaubaren Landfeldern und empfängt Händler direkt am Posten. Pro Spieler ist ein Posten möglich. Hafen und Posten können gemeinsam gebaut werden. Der Spieler wählt jedoch jeweils eine aktive Handelsroute. Ein Routenwechsel gilt ab dem nächsten Besuch und behält den bestehenden Besuchstakt bei.

Der Posten wird auf Bibliotheksstufe 2 erforschbar. Die folgenden Ausbauten setzen jeweils die vorherige Postenstufe und ihre eigene Forschung voraus. Die Karawane bleibt wie das Schiff 60 Spielsekunden und ist dann 5 Minuten unterwegs. Preise und automatische Handelsregeln gelten für beide Routen.

| Bibliothek | Karawanenposten | Forschungskosten | Bau oder Ausbau | Händlerbudget | Vorrat je Ware |
| --- | --- | --- | --- | ---: | --- |
| 2 | 1 | 32 Holz, 24 Stein | 22 Holz, 18 Stein, 15 Gold, 2 Bretter | 65 Gold | Halber Grundvorrat |
| 3 | 2 | 42 Holz, 32 Stein | 20 Holz, 18 Stein, 12 Gold, 3 Bretter, 2 Nägel | 90 Gold | Halber Grundvorrat + 1 |
| 4 | 3 | 54 Holz, 42 Stein, 18 Gold, 2 Papier | 24 Holz, 22 Stein, 16 Gold, 4 Bretter, 3 Nägel, 2 Dachziegel | 115 Gold | Halber Grundvorrat + 2 |
| 5 | 4 | 66 Holz, 52 Stein, 26 Gold, 3 Papier | 28 Holz, 26 Stein, 20 Gold, 5 Bretter, 4 Nägel, 3 Dachziegel, 2 Fenster | 140 Gold | Halber Grundvorrat + 3 |

Der halbe Grundvorrat wird auf ganze Einheiten abgerundet. Das Sortiment öffnet sich wie beim Hafen passend zur erforderlichen Bibliotheksstufe. Die erste Karawane handelt also bereits mit Brettern und führt pro Besuch fünf Einheiten mit. Ihre Ausbauten machen nach und nach auch Papier, Dachziegel und Fenster handelbar. Der Hafen hat bei gleichem Fortschritt mehr Ware und ein höheres Budget.

## Grafiken

- [Bibliotheksatlas](Wirtschaftsgrafiken/bibliothek.webp) mit fünf individuellen Ausbaustufen von links nach rechts.
- [Gebäudeatlas](Wirtschaftsgrafiken/gebaeude.webp) mit Eisenmine, Sägewerk, Schmiede und Hafenmarkt von oben nach unten. Für die ersten drei Gebäude entsprechen die Spalten den Levelpaaren 1–2, 3–4, 5–6, 7–8 und 9–10. Beim Hafen steht jede Spalte für eine eigene Hafenstufe von 1 bis 5.
- [Ziegelei und Glashütte](Wirtschaftsgrafiken/ziegelei-und-glashuette.webp) mit fünf Grafiken je Gebäude für dieselben Levelpaare.
- [Fensterwerkstatt](Wirtschaftsgrafiken/fensterwerkstatt.webp) mit fünf Ausbausprites für dieselben Levelpaare.
- [Papiermühle](Wirtschaftsgrafiken/papiermuehle.webp) mit fünf Ausbausprites für dieselben Levelpaare.
- [Karawanenposten](Wirtschaftsgrafiken/karawanenposten.webp) mit vier Sprites für die Postenstufen 1–4 von links nach rechts.
- [Händlerwagen](Wirtschaftsgrafiken/karawanenwagen.webp) mit je einem Sprite für die Ankunft und den geöffneten Wagen während des Besuchs.
- [Waren und Handelsschiff](Wirtschaftsgrafiken/waren-und-handelsschiff.webp) mit Brettern, Eisen, Nägeln, Werkzeugen und dem Handelsschiff unter Segel oder am Kai.
- [Dachziegel und Glas](Wirtschaftsgrafiken/dachziegel-und-glas.webp) und [Fenster](Wirtschaftsgrafiken/fenster.webp) als Warensymbole.
- [Papier](Wirtschaftsgrafiken/papier.webp) als Warensymbol für Lager, Handel und Forschung.

Alle Atlanten verwenden transparente 192 × 192-Pixel-Zellen. Die Gebäudesprites sind für eine Baufläche von 2 × 2 Feldern ausgelegt.
