# Arbeitsauftrag: Plebus als iPhone-App (Branch `app/iphone`)

Für eine Claude-Session **ohne Mac und ohne Xcode** (z. B. Claude Code im Web mit diesem
GitHub-Repository). Milan baut und testet die App am Abend des 16.12.2026 zusammen mit einer
zweiten Session auf seinem MacBook M1 Pro.

## Was du tust
1. `git switch app/iphone` (der Branch existiert auf GitHub und GitLab). Nur auf diesem Branch
   arbeiten und pushen. Keine Pull/Merge Requests, nie `main` oder `develop`.
2. Lies in dieser Reihenfolge: `apple/CLAUDE.md` (Regeln), `apple/PLAN.md` (Architektur),
   dann die Aufträge `apple/tasks/01-…` bis `15-…` der Reihe nach.
3. Setze sie um:
   - **01–03 vollständig und getestet**: Gerüst, TypeScript-Kern (`apple/core`, mit Vitest),
     Swift-Paket `PlebusKit` (mit `swift test`, falls sich ein Swift-Toolchain installieren
     lässt).
   - **04–15 als Quellcode**: Die App-Dateien kannst du nicht kompilieren. Schreib sie
     einfach und sorgfältig; alles, was Logik ist, gehört in den Kern und wird dort getestet.
   - 16 (UI-Tests) als Quellcode, soweit Zeit bleibt. 17 ist für Milan und die Mac-Session.
4. Nach jedem fertigen Stück: `apple/STATUS.md` nachführen, committen (Deutsch, mit
   Ticketnummer, z. B. `Kern: Bauleiste als View-Modell (#84)`), pushen.

## Wichtigste Regeln (Details in `apple/CLAUDE.md`)
- Der Browser-Client (`client/src`, Stand `main` 1.8.1) ist die Vorgabe: gleiche Texte,
  gleiche Zahlen, gleiche Abläufe.
- Keine Spiellogik in Swift. Alles, was der Browser rechnet, rechnet der Kern.
- Server und `shared/src` nicht verändern. Mit dem Prod-Server nur lesen (`listGames`,
  `watch`), nie mitspielen oder bauen.
- `npm test`, `npm run typecheck` und `npm run build:core` vor jedem Commit.
- Wenn etwas unklar ist: sinnvoll entscheiden, in `apple/STATUS.md` unter „Questions for
  Milan“ notieren, weitermachen.

## Ziel für heute Abend
Auf dem Mac: `xcodegen`, bauen, im Simulator „iPhone 17 Pro Max“ und auf Milans iPhone
starten; Hauptmenü mit den laufenden Spielen, einem Spiel beitreten (dev), Karte sehen,
Holzfäller bauen. Je mehr von 04–15 bis dahin als Code dasteht, desto mehr können wir heute
Abend ausprobieren.
