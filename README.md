# Plebus

A small real-time economy builder on a shared island. A web remake of the
school game; the original Java design is still in `Entwurf/`, `Spiel/` and
`Dokumentation/`.

## Play

```bash
npm install
npm run up      # builds the client, starts the server container on http://127.0.0.1:8080
npm run down    # stops it; the running game and all saves stay in the Docker volume "plebus-data"
```

Open http://127.0.0.1:8080. The main menu offers:

- **Continue** – join the running game (shown when one runs).
- **New game** – the configurator: starting resources (Little 50, Middle 75, Much 100 wood, stone
  and money), map type (Island, Coast, Lakes, Land), map size (Small 128×80 up to Huge 384×240)
  and seed, with a preview drawn to scale, and the victory goals: people (Off, 500, 1000, 1500)
  and gold (Off, 1000, 2000, 3000). The same seed, type and size always give the same map.
- **Load game** – a list of saved games.

Starting or loading a game replaces the running game for everyone; the running game is saved
as "Autosave" first. Each player then picks a name and a colour (up to 4 players) in their own
browser window. A tab remembers its player across reloads; the login screen offers "Continue as …"
for players of this browser who are in the game.

In game, the top bar shows your resources and residents (with the goals, if set), the other players
and their residents, and sets the game speed (1×, 2×, 5×) for everyone. The menu (`Esc` or the
Menu button) saves the game, loads another one or goes back to the main menu. Going back to the main
menu ends the game for everyone; it is kept as "Autosave" and can be loaded again.
To delete everything including saves: `docker compose down -v`.

### Controls

| Input | Action |
| --- | --- |
| Build bar | Open a category (raw materials, food, living, storage), pick a building; click on the map to place (stays active) |
| `1`–`6` | Pick a building directly |
| Right click / `Esc` / ✕ | Cancel placing / deselect; `Esc` closes the build menu, with nothing selected it opens the menu |
| Click a building | Show its details |
| `U` / `P` / `Del` | Upgrade / pause or resume / demolish (press twice) the selected building |
| Drag, mouse wheel, `+` `-` | Pan, zoom; `H` centres on your buildings |
| `S` | Statistics: production and use per resource, every player |
| Touch | Tap shows the spot, a second tap or Build places it; drag and pinch to pan and zoom |

## Rules

- Buildings cover 2×2 grassland or forest cells. Mountains and water cannot be built on.
- The first water cell that shares an edge with land is shallow. Shallow water is turquoise, and deep water is blue.
- A **quarry** must share an edge with mountains, a **fishery** with water (ocean, lake or pond).
- Woodcutter, quarry, fishery and farm make 1 unit every 10 s at level 1, 1 s faster per level (level 10: 1 s).
- Storage per resource is the starting amount (50, 75 or 100) plus 10 per warehouse level; money is unlimited.
  A producer waits when storage is full, so at the start wood and stone only grow once you spend some.
- Every 60 s each resident of a house eats 1 fish or bread and pays 1 money, or 1.5 if the house got both kinds.
  A fed house gains a resident (up to 10 per level). If there is not enough food, nothing is eaten, paid or gained.
- The first player whose residents reach the people goal, or whose money reaches the gold goal, wins.
  Everyone is told, and the game goes on. With both goals off the game is endless.
- Players share the map but do not interact yet.

Balance values are in `shared/src/config.ts` (from `Entwurf/Gebaeude_Tabellen.xlsx`).

## Homelab

Runs in the k3s cluster, LAN and WireGuard only, in two environments:

| | Branch | URL | infra/gitops | Data |
| --- | --- | --- | --- | --- |
| Prod | `main` | **https://plebus.milan-kostic.ch** | `apps/plebus/` | PVC `data` in namespace `plebus` |
| Dev | `develop` | **https://plebus-dev.milan-kostic.ch** | `apps/plebus-dev/` | PVC `data` in namespace `plebus-dev` |

Deployed from GitLab `misc/plebus` (this GitHub repo is the origin) following
[infra/handbook](https://git.milan-kostic.ch/infra/handbook). Flux rolls out every `main-*` image to
prod and every `develop-*` image to dev. Caddy on the NUC (infra/caddy) forwards both names to the
cluster's ingress (`plebus.cluster.milan-kostic.ch`, `plebus-dev.cluster.milan-kostic.ch`), the
WebSocket included. Homepage tile and Uptime Kuma monitor are entries in infra/homepage and
infra/monitoring.

Work goes feature branch → merge request into `develop` (dev shows it) → merge request `develop` into
`main`. Everything that goes into `main` gets the full run, the browser test included, before it can be
merged; keep "Pipelines must succeed" on and both branches protected.

| Trigger | Jobs (all in the k3s cluster) |
| --- | --- |
| Feature branch, merge request to `develop` | node (typecheck, tests, build, smoke), shellcheck, build; ui-test by hand |
| Merged into `develop` | plus `release-dev` (tag `develop-<pipeline>-<sha>`, Flux deploys it to dev) |
| Merge request to `main` | node, shellcheck, build, **ui-test** |
| Merged into `main` | plus `release` (tag `main-<pipeline>-<sha>`, Flux deploys it to prod) |

| | |
| --- | --- |
| Image | `$CI_REGISTRY_IMAGE:<commit>`, built with BuildKit from the node job's `client/dist` |
| Backups | same volume, `backups/`, before every start of the pod, the last 20 |
| Health | `/api/health` |

`ui-test` drives the built image in real browser engines (`tests/ui.sh`, about 1.5 min): iPhone 17 Pro Max
portrait and landscape in WebKit with touch, 1080p in Firefox and WebKit. Locally:
`npm run build && docker build -t plebus:local . && APP_IMAGE=plebus:local sh tests/ui.sh`, screenshots in `ui-shots/`.

Roll back: pin the old tag in infra/gitops `apps/plebus/deployment.yaml` (dev: `apps/plebus-dev/`). Anyone who
can reach the page may start, load and save games, so it stays off the internet.

### GitHub and GitLab

GitHub (`MilanKosticKIT/Plebus`, branch `master`) is where cloud sessions work; GitLab `misc/plebus`
tests and deploys (`develop` to dev, `main` to prod). Nothing syncs by itself, so changes go both ways by hand. In a clone
with `origin` = GitLab and `github` = GitHub
(`git remote add github https://github.com/MilanKosticKIT/Plebus.git`):

```sh
# 1. Fetch both sides
git fetch origin
git fetch github

# 2. Branch from GitLab develop and merge GitHub master into it
git switch -c feature/github-sync origin/develop
git merge github/master            # on conflicts: fix the files, git add, git commit

# 3. Optional: check locally
npm ci && npm run typecheck && npm test

# 4. Push to GitLab, open the merge request and merge it once the pipeline is green
git push origin HEAD:refs/heads/feature/github-sync \
  -o merge_request.create -o merge_request.target=develop \
  -o merge_request.merge_when_pipeline_succeeds \
  -o merge_request.remove_source_branch
```

There is no separate deploy step: the merge runs the `develop` pipeline, `release-dev` tags the image
and Flux rolls it out to dev. Instead of the push options, the merge request can also be merged in
GitLab. To bring it to prod, open the merge request `develop` → `main` in GitLab; it merges after the
full run.

Afterwards bring GitHub up to date with the merged state:

```sh
git fetch origin
git push github origin/main:master
```

That push needs a GitHub login: user name and a token as password, or an SSH key with write access
on the repository (*Settings → Deploy keys*) and `git@github.com:MilanKosticKIT/Plebus.git` as the
`github` remote. Never put the token into the remote URL, it would end up in `.git/config`.

## Develop

```bash
npm run dev:server   # game server on 127.0.0.1:8080 (restarts on change), data in ./data
npm run dev:client   # Vite on http://127.0.0.1:5173 with hot reload, proxies /ws to the server
npm test             # rules and server tests (Vitest)
npm run typecheck
```

- `shared/` – game rules, map generator and protocol (TypeScript, used by server and client)
- `server/` – Node WebSocket server; owns the running game, runs the simulation 5× per second, keeps the running
  game in `current.json` (every 10 s) and saves in `saves/`
- `client/` – PixiJS map and HTML/CSS interface
