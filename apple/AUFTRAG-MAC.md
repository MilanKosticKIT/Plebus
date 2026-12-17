# Auftrag Prüf-Session (Milans MacBook)

Du läufst auf Milans MacBook M1 Pro in der Claude-App, im Ordner `plebus-app` (Klon von
GitLab, `git@git.milan-kostic.ch:misc/plebus.git`, Branch `app/iphone`). Du hast Xcode 27.2,
den Simulator „iPhone 17 Pro Max“ (iOS 26.4.1) und Milans iPhone. Rollen und Code-Fluss:
[`AUFTRAG.md`](AUFTRAG.md).

**Deine Aufgabe ist prüfen und reparieren, nicht neu bauen.** Neue Funktionen schreibt die
Schreib-Session in der Cloud (`app/cloud`); die NUC-Session führt sie nach `app/iphone`
zusammen. Du sorgst dafür, dass `app/iphone` baut und läuft.

## Immer, wenn neuer Code da ist
1. `git pull` (Branch `app/iphone`).
2. `cd apple && xcodegen`, dann bauen:
   `xcodebuild -project Plebus.xcodeproj -scheme Plebus -destination 'platform=iOS Simulator,name=iPhone 17 Pro Max,OS=26.4.1' build`
3. Kompilierfehler beheben: kleinstmögliche Änderung, Absicht des Codes beibehalten. Ist etwas
   grundsätzlich falsch, nicht umschreiben, sondern in `STATUS.md` unter „Not verified / needs
   the Mac“ beschreiben, damit die Schreib-Session es neu macht.
4. Kurz im Simulator gegen **dev** starten (nie auf prod bauen oder Spiele starten).
5. Commit auf Deutsch mit Ticketnummer. **Du kannst nicht selbst pushen**: sag Milan „bitte
   `git push`“. Die NUC-Session spiegelt danach nach GitHub.

## Offene Prüfungen (in dieser Reihenfolge)
| Was | Ticket | Wie |
|---|---|---|
| Zahl an der Glocke liegt hinter der Glocke | #94 | Auftrag `tasks/18-news-badge.md`; braucht den Blick auf das Gerät, darum bei dir |
| Bugs von Milan: Ressourcenleiste über/unter den Knöpfen, Bauliste schneidet letzte Zeile ab, Forschung eckige Ränder über dem Knopf | (bug, Ticket offen) | Aufträge `tasks/28-…`, `29-…`, `30-…`; kleine Swift-Änderungen, auf dem Gerät prüfen |
| 2.0 auf dem iPhone ansehen: Glocke, Nachrichten, Aufträge, Dorf im Markt, Upgrade free, Computergegner | #97 | im dev-Spiel; Aufnahmen für Milan (390 pt breit) |
| Noch nie ausprobierte Bildschirme: Forschung, Markt, Enzyklopädie, Sieg, Nerd-Modus, Offline-Anzeige | #87–#90, #86, #89 | je ein Blick im Simulator; Ergebnis in STATUS.md |
| UI-Tests | #92 | `apple/scripts/test.sh`; Fehler beheben oder notieren |
| Bildrate auf dem Gerät | #82 | Nerd-Modus beim Schwenken, Einstellung 120 fps; Zahlen in STATUS.md |
| Neue Aufträge der Schreib-Session (21, 20, 19, …), sobald sie in `app/iphone` sind | #95 ff. | bauen, ausprobieren nach ihrer Liste in STATUS.md |

## Was du zurückmeldest
In `apple/STATUS.md`: pro geprüftem Punkt `[x]` mit Datum, oder was nicht geht (so konkret,
dass die Schreib-Session es ohne Mac beheben kann: Datei, Fehlermeldung, was zu sehen war).
Aufnahmen legst du unter `ui-shots/app/` ab (nicht committen) und zeigst sie Milan.
