# CLAUDE.md — plebus

Aufbauspiel im Browser (Web-Remake des Schulprojekts): Node-WebSocket-Server, PixiJS-Client,
Spielstände als JSON. Läuft auf dem NUC unter https://plebus.milan-kostic.ch.

- Ursprung: github.com/MilanKosticKIT/Plebus (Remote `github`). GitLab `misc/plebus`
  (Remote `origin`) ist das Repo, aus dem deployt wird.
- Regeln für Deploy, Labels, Ports, Secrets: **infra/handbook** (`~/Projects/infra/handbook`).
- `compose.deploy.yml` + `deploy/deploy.sh` = was die Pipeline auf dem NUC startet.
  `compose.yaml` nur für lokal (`npm run up`).
- Port auf dem NUC: `127.0.0.1:8233` (im Handbuch in `docs/ports.md`).
- Daten: `/srv/plebus/data` (`current.json`, `saves/`), Snapshot vor jedem Deploy.
- `/api/health` muss ohne Login 200 liefern (Healthcheck, Homepage, Kuma).
- Nur `main`. Nie direkt auf `main` pushen; Merge nur nach Milans Freigabe.
- Test: `npm test`, `npm run typecheck`, nach `npm run build` auch `sh tests/smoke.sh`.
- Browser-Test (Handy + 1080p, Playwright in Docker): `APP_IMAGE=<image> sh tests/ui.sh`, läuft in CI als
  `ui-test`. Prüft Ergebnisse über den Spielzustand, nicht über Screenshots; Zoom steht in `canvas.dataset.zoom`.
- Code, Kommentare und README auf Englisch wie bisher; Commits und MRs in GitLab auf Deutsch.
