# CLAUDE.md — plebus

Aufbauspiel im Browser (Web-Remake des Schulprojekts): Node-WebSocket-Server, PixiJS-Client,
Spielstände als JSON. Läuft im k3s-Cluster unter https://plebus.milan-kostic.ch.

- GitLab `misc/plebus` (Remote `origin`) ist die Quelle, aus der deployt wird. GitHub
  `MilanKosticKIT/Plebus` (Remote `github`) ist eine Kopie: GitLab spiegelt `main` und `develop`
  automatisch dorthin (Push-Mirror). Auf GitHub nur eigene Branches pushen, nie in `main`/`develop`;
  Arbeit von dort kommt per Merge in einen GitLab-Branch und MR nach `develop` (README).
- Regeln für Deploy, Labels, Ports, Secrets: **infra/handbook** (`~/Projects/infra/handbook`).
- Die Pipeline baut und testet nur (alle Jobs im k3s-Cluster) und meldet das Image Flux. Was im
  Cluster läuft (Deployment, Ingress, Speicher), steht in **infra/gitops** `apps/plebus/`.
  `compose.yaml` nur für lokal (`npm run up`).
- Daten: PVC `data` im Namespace `plebus` (`running/` je laufendes Spiel, `saves/`; altes `current.json` wird beim Start nach `running/` verschoben), Snapshot vor jedem Pod-Start.
- `/api/health` muss ohne Login 200 liefern (Healthcheck, Homepage, Kuma).
- Testseite `/tests/` + `/api/tests` (#73), nur dev-Builds, nur LAN/VPN: Jeder MR mit etwas zum Ausprobieren legt
  `tests/manual/<ticket>-<thema>.md` an (`# Titel (#ticket)`, darunter `- ` Schritte, auf Deutsch, konkret: was tun, was
  sehen). Haken liegen in `DATA_DIR/manual-tests.json`; ist ein Test 2 min ganz abgehakt, kommentiert der Server das Ticket
  (`GITLAB_TESTS_TOKEN`). Im Release-Branch die fertig getesteten Dateien löschen.
- Berichtsseite `/develop/` + `/api/reports` (#74), nur dev, nur LAN/VPN: Claude merged nach develop selbst (Pipeline grün)
  und legt zu jedem Merge einen Bericht an (Kachel: Titel, 1–2 Sätze; Text Markdown, Bilder per
  `POST /api/reports/<id>/img/<name>`). Milan kommentiert dort (#75): zu Beginn jeder Arbeit
  `GET https://plebus-dev.milan-kostic.ch/api/reports/unanswered` lesen und mit `by: claude` antworten. Gespeichert in `DATA_DIR/reports/`, nicht in GitLab. Releases x.y.0 nur mit
  Milans Freigabe, Patches darf Claude selbst.
- Admin-Sicht `/admin/` + `/api/admin/…` (#50): ohne Passwort, nur LAN/VPN; Anfragen über Cloudflare (Header `CF-Ray`/`CF-Connecting-IP`) bekommen 403. Aussehen nach Handbuch `templates/web-ui` (`client/admin/theme.css` unverändert übernommen).
- `develop` → dev (https://plebus-dev.milan-kostic.ch, gitops `apps/plebus-dev/`), `main` → prod
  (https://plebus.milan-kostic.ch). Feature-Branch → MR nach `develop` → MR `develop` → `main`.
  Nie direkt auf `develop` oder `main` pushen; Merge nur nach Milans Freigabe. MRs nach `main`
  laufen mit ui-test (Pre-Merge-Prüfung), sonst ist ui-test ein manueller Job.
- Test: `npm test`, `npm run typecheck`, nach `npm run build` auch `sh tests/smoke.sh`.
- Browser-Test (Handy + 1080p, Playwright): lokal `APP_IMAGE=<image> sh tests/ui.sh` (Docker), in CI als
  `ui-test` mit der App als Service (`UI_BASE_URL`). Prüft Ergebnisse über den Spielzustand, nicht über Screenshots; Zoom steht in `canvas.dataset.zoom`.
- Code, Kommentare und README auf Englisch wie bisher; Commits und MRs in GitLab auf Deutsch.
- Neue UI-Elemente und Grafiken: immer mit selbst gezeichnetem Fallback (Emoji, SVG, CSS, Pixi-Formen), im Code
  mit `ART-FALLBACK` markiert, und als Auftrag für ChatGPT in `art/areas/…` (Datei, Rastergrösse, Motiv, Fallback).
  Liegt das gemalte Bild in `client/src/assets/`, nimmt das Spiel es automatisch (z. B. `client/src/ui-art.ts`).
- Versionen: `package.json` + Abschnitt in `CHANGELOG.md`. Job `version` auf main legt Tag `vX.Y.Z` und
  GitLab-Release an (nur bei neuer Version), immer mit dem Handbuch als Download.
- Dev-Versionen: jeder Merge nach develop ist automatisch `X.Y.Z-dev.N` (`ci/version.ts`; X.Y.Z aus dem
  obersten CHANGELOG-Abschnitt `## X.Y.Z – unreleased`, N = Pipeline-Nummer). Spiel und Enzyklopädie auf
  dev zeigen das; Job `version-dev` legt Tag und GitLab-Release mit Handbuch an. Kein Release-MR dafür.
  Neue Einträge **nicht** in `CHANGELOG.md`, sondern je MR als eigene Datei
  `changelog/unreleased/<ticket>-<thema>.md` (Liste mit `- `, Englisch), damit Merges nach develop nicht
  kollidieren (#72). Dev-Releases zeigen die Fragmente mit.
- Release x.y.0: Branch `release/x.y.0` von develop, `node ci/changelog.ts release x.y.0` (Version,
  datierter Abschnitt, Fragmente hinein und gelöscht), eine Zusammenfassung unter die Überschrift, MR nach
  main. Dazu `release/x.y.0-develop` mit `node ci/changelog.ts next x.y+1.0`, MR nach develop.
- Grafiken: Anforderungen und Prompts in `art/` (Master-Prompt, je Bereich eine Datei mit Tabelle exists/missing/planned). Neue Bilder dort eintragen und beim Einbauen den Status auf exists setzen.
- Handbuch/Enzyklopädie: `manual/build.ts` erzeugt die Seiten beim `npm run build` aus `shared/src/config.ts`;
  im Spiel unter `/manual/` (Taste E, Pausenmenü, `?` im Gebäude-Panel).
- Balancing-Simulator: Bot `shared/src/bot.ts`, Lauf `sim/simulate.ts`, Bericht `node sim/cli.ts`
  (`--workers 4`), Vergleich `node sim/compare.ts`. Kurzer Check mit Zielbereichen `sim/targets.ts`:
  `npm run test:balance`, in CI nur in MRs nach main (`balance-check`); voller Bericht nachts um 01:00
  (`balance-nightly`, nur bei neuem develop-Commit). Nach gewollten Balance-Änderungen die Bereiche bewusst
  nachziehen. Eigene Simulationsläufe im k3s (Namespace `claude-sandbox`), nicht auf dem NUC.
- Native iPhone-App (Meilenstein „Apple App iPhone 17 Pro Max“, #77–#93): Branch `app/iphone`, alles unter `apple/`
  (Einstieg `apple/AUFTRAG.md`, Regeln `apple/CLAUDE.md`, Plan `apple/PLAN.md`, Fortschritt `apple/STATUS.md`).
  Die Client-Logik läuft dort als TypeScript-Kern (`apple/core`) in JavaScriptCore; Swift zeigt nur an.
