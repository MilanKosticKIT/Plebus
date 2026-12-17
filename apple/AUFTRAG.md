# Arbeitsaufträge für die iPhone-, iPad- und Mac-App

Stand 17.12.2026. Die App baut und läuft (Xcode 27.2, iPhone 17 Pro Max Simulator, Milans
iPhone). `app/iphone` enthält develop (2.0). Fortschritt: `apple/STATUS.md`.

Es arbeiten **drei Sessions** mit getrennten Rollen. Lies nur den Teil für deine Rolle.

| Rolle | Wo | Kann | Branch | Auftrag |
|---|---|---|---|---|
| **Schreib-Session** | Cloud (GitHub `MilanKosticKIT/Plebus`) | viel Code schreiben, Kern + PlebusKit testen (Node, Swift unter Linux), **kein Xcode** | `app/cloud` | [unten](#schreib-session-cloud) |
| **Prüf-Session** | Milans MacBook (Claude-App, Ordner `plebus-app`) | bauen, Simulator, iPhone, UI-Tests, Fehler beheben, **wenig neuer Code** | `app/iphone` | [`AUFTRAG-MAC.md`](AUFTRAG-MAC.md) |
| **NUC-Session** | Milans NUC | GitLab (Tickets, Pipeline), k3s, führt die Branches zusammen | — | — |

## Wie der Code fliesst

```
Schreib-Session ──push──► GitHub app/cloud
                                   │  NUC-Session: Pipeline grün? → merge nach app/iphone
                                   ▼
               GitLab app/iphone ◄─┴─► GitHub app/iphone (Spiegel)
                     ▲
Prüf-Session ──(Milan pusht)──┘   holt app/iphone, baut, prüft, behebt
```

- Die **Schreib-Session** arbeitet nur auf `app/cloud`. Vor jedem Arbeitsblock holt sie den
  neuesten Stand: `git fetch origin && git merge origin/app/iphone` (auf GitHub heisst das
  Remote meist `origin`). So bekommt sie die Korrekturen der Prüf-Session.
- Die **NUC-Session** führt `app/cloud` in `app/iphone` zusammen, wenn `npm test`,
  `npm run typecheck` und der Build in der GitLab-Pipeline grün sind, und spiegelt nach GitHub.
- Die **Prüf-Session** holt `app/iphone`, baut, probiert aus, behebt Kompilierfehler und
  kleine Fehler. Milan pusht ihre Commits nach GitLab.

---

## Schreib-Session (Cloud)

Du schreibst grosse Mengen Code, die du nicht kompilieren kannst. Das ist gewollt: Die
Prüf-Session baut sie danach auf dem Mac. Damit das gut geht:

1. `git switch app/cloud` (gibt es den Branch noch nicht: `git switch -c app/cloud
   origin/app/iphone`). Nur dort pushen. Nie `main`, `develop` oder `app/iphone`, keine PRs.
2. Lies `apple/CLAUDE.md` (Regeln), `apple/PLAN.md` (Architektur), `apple/STATUS.md` (was
   schon da ist und was die Prüf-Session gefunden hat).
3. Arbeite die Aufträge **in dieser Reihenfolge** ab:

   | # | Ticket | Auftrag |
   |---|---|---|
   | 21 | #98 | Tastatur, Maus und Hover (Kern + Eingabe-Schicht), Grundlage für iPad und Mac |
   | 20 | #96 | iPad-App: Layout nach Size Class, Split View, jede Fenstergrösse |
   | 19 | #95 | Mac-App (Mac Catalyst): Fenster, Menüleiste, Zeiger, Tastenkürzel |
   | 27 | #104 | Kern-Tests für 2.0 und Szenen-Deltas ausbauen |
   | 31 | #108 | Offline spielen: Spielserver lokal in der App, Einzelspieler gegen Computergegner |
   | 25 | #102 | Robustheit: Lebenszyklus, Netzwechsel, Speicherwarnungen |
   | 26 | #103 | Messwerkzeuge: Signposts, Zeiten je Teil, Kern-Aufrufe bündeln |
   | 23 | #100 | Barrierefreiheit: VoiceOver, Dynamic Type, Bewegung reduzieren |
   | 24 | #101 | App Store und TestFlight: Texte, Datenschutz, Screenshot-Plan |
   | 22 | #99 | 3D-Vorbereitung: Karten-Renderer austauschbar, RealityKit-Prototyp |
   | 32 | #109 | Nachrichten wie in Anno: Filter und Löschen – **erst, wenn der Browser es hat** (sonst überspringen) |
   | 33 | #37 | Ton an/aus und Ambient-Musik – **erst, wenn der Browser es hat** (MR !96) |
   | 34 | #110 | Knopf fürs Forschungsbuch in der oberen Leiste – **erst, wenn der Browser es hat** |
   | 35 | (neu) | Einstellungen im Hauptmenü und Pausenmenü, mit Grösse der Oberfläche |
   | 36 | (neu) | Tastenkürzel gehen verloren (Fehlerton am Mac) |
   | 37 | (neu) | Rechtsklick beendet den Baumodus |
   | 38 | (neu) | Neue Karte erst zeigen, wenn die Küste fertig ist, dann einblenden |

4. Je Auftrag: alles, was Logik ist, in den Kern (`apple/core`) mit Tests; Swift so einfach wie
   möglich. In `apple/STATUS.md` den Auftrag auf `[~]` setzen (geschrieben, nicht kompiliert)
   und aufschreiben, **was die Prüf-Session ausprobieren soll** (Abschnitt „Not verified /
   needs the Mac“, konkret: welcher Bildschirm, welche Geste, was zu sehen sein muss).
5. Commit je fertigem Stück auf Deutsch mit Ticketnummer, z. B. `iPad: Panel seitlich bei
   breitem Fenster (#96)`, dann pushen.
6. Vor jedem Commit: `npm test`, `npm run typecheck`, `npm run build:core`,
   `cd apple/PlebusKit && swift build && swift test`.

Regeln, die besonders wichtig sind, weil niemand deinen Swift-Code sofort sieht:
- Keine neuen Abhängigkeiten, keine exotischen APIs. Wenn du eine API nicht sicher kennst,
  schreib sie so, dass ein Fehler offensichtlich und leicht zu beheben ist, und notiere sie in
  STATUS.md.
- Grosse Umbauten bestehender Swift-Dateien vermeiden: lieber neue Dateien und kleine,
  klar markierte Änderungen. Die Prüf-Session muss Kompilierfehler schnell finden können.
- Plattform-Unterschiede mit `#if targetEnvironment(macCatalyst)` bzw. Size Classes, nicht
  mit eigenen Kopien von Views.
- Prod-Server nur lesen (`listGames`, `watch`), nie mitspielen.
