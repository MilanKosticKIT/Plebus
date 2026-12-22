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

- **Continue** – back to your game in this tab (shown while it runs).
- **Running games** – every game running on the server; pick one to watch and join it.
- **New game** – the configurator: starting resources (Little 50, Middle 75, Much 100 wood, stone
  and money), map type (Island, Coast, Lakes, Land), map size (Small 128×80 up to Huge 384×240)
  and seed, with a preview drawn to scale, and the victory goals: people (Off, 500, 1000, 1500)
  and gold (Off, 1000, 2000, 3000). The same seed, type and size always give the same map.
- **Load game** – a list of saved games.

Several games run at the same time (up to 8), each on its own: starting or loading a game adds
one to the list. Main menu leaves a game, which runs on; End game in the menu stops it for everyone
and keeps it as "Autosave" in Load game. A game without players and without anyone looking at it
ends after a minute. Each player picks a name and a colour (up to 4 players per game) in their own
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
| `1`–`9` | Pick a building directly (workshops through the build bar) |
| `B` / hammer button | Fold the build bar away or open it again |
| Right click / `Esc` / ✕ | Cancel placing / deselect; `Esc` closes the build menu, with nothing selected it opens the menu |
| Click a building | Show its details |
| `U` / `P` / `Del` | Upgrade / pause or resume / demolish (press twice) the selected building |
| Drag, mouse wheel, `+` `-` | Pan, zoom; `H` centres on your buildings |
| `S` | Statistics: production and use per resource, every player |
| `R` / `M` | Research book of your library / market of your harbor |
| `E`, Menu → Encyclopedia, `?` in a panel | Encyclopedia: every building, good and research with numbers and charts |
| Touch | Tap shows the spot, a second tap or Build places it; drag and pinch to pan and zoom |

## Rules

- Buildings cover 2×2 grassland or forest cells. Mountains and water cannot be built on.
- The first water cell that shares an edge with land is shallow. Shallow water is turquoise, and deep water is blue.
- A **quarry** must share an edge with mountains, a **fishery** with water (ocean, lake or pond).
- Woodcutter, quarry, fishery and farm make 1 unit every 10 s at level 1; level L works L times as fast (level 5: 2 s).
  Buildings go up to level 5. The first upgrade costs 5 of each resource (workshops a little more), every
  further level adds that again.
- **Forest:** every forest cell holds 8 wood. A woodcutter fells free forest cells up to two steps from its
  footprint (water and mountains block the way), nearest first. In sustainable mode it leaves 2 wood per cell, in
  full cut it clears them. Cells with 1–7 wood regrow 1 wood every 90 s. Without forest in reach it gathers
  1 wood every 30 s, at any level. *Plant trees* costs 1 wood: the woodcutter rests 60 s, then the cell is a
  young forest with 4 wood. A new building clears the forest under it without yield.
- **Reserves** per good (statistics) protect goods from auto-sell: the trader never buys them below the reserve.
  Workshops, planting, building and research use everything; selling by hand is still possible. Workshops with
  *priority* get shared ingredients first, the others take turns.
- Storage per resource is the starting amount (50, 75 or 100) plus 10 per warehouse level; money is unlimited.
- Start money is 150, 225 or 300. Every building except houses costs **upkeep** every 30 s: per minute and
  level 1 money (woodcutter, quarry, fishery, farm, warehouse), 2 (sawmill, mine, smithy, paper mill, caravan
  post), 3 (brickworks, glassworks, window workshop, harbor) or 5 (library). Without money a building is unpaid
  until the next time, and producers stand still meanwhile; paused producers cost nothing.
  A producer waits when storage is full, so at the start wood and stone only grow once you spend some.
- Every 30 s each resident of a house eats ½ fish or bread and pays ½ money, or ¾ if the house got both kinds
  (per minute: 1 food, 1 or 1.5 money). Halves are carried to the next meal, and an odd unit alternates between
  fish and bread. A fed house gains a resident per meal (up to 10 per level). If there is not enough food,
  nothing is eaten, paid or gained.
- The first player whose residents reach the people goal, or whose money reaches the gold goal, wins.
  Everyone is told, and the game goes on. With both goals off the game is endless.
- Ordinary buildings stay at level 1 at first. Once a player had 50 residents, they can build one **library**
  (5 levels). Library levels 1 to 4 each allow one more building level (up to 5) and the research for the material
  it needs: upgrades from level 2 cost boards (sawmill, library 1), from 3 nails (library 2), from 4 roof tiles
  (library 3), level 5 windows (library 4). Research is paid at once in wood and stone, later also gold and paper.
  Library level 5 brings improvements: **Replanting** lets a woodcutter plant clearings in its reach by itself. Research and the level limit stay when the library is demolished.
- **Workshops** (researched in the library) turn goods into building materials: sawmill (2 wood → 1 board),
  iron mine (next to mountains), smithy (1 iron → 2 nails), paper mill (2 wood → 1 paper), brickworks
  (2 wood → 2 roof tiles), glassworks (2 wood + 1 stone → 1 glass), window workshop (1 glass + 1 iron → 1 window).
  A workshop waits while an ingredient is missing.
- One **harbor market** per player stands on two shore cells and the two shallow water cells in front. Beyond the
  quay it keeps a 2×2 berth of water, connected to the map edge, where the ship lies (4×2 in all). A trader ship docks for 60 s every 5 min, with goods and a budget that grow with the
  harbor level (5 levels, each researched). Prices are fixed and selling pays less than buying. Auto-sell sells
  surplus on arrival, keeping the higher of its minimum and your reserve. The market keeps a log of the last 100
  trades per player.
- The **caravan post** (researched from library level 1, 5 levels) keeps 2×2 free land beside it for the wagon
  (west if possible) and brings the same trader by land: half the goods,
  a smaller budget, and the goods of a harbor one level higher. With both built you choose the route; a change
  applies from the next visit and keeps the trader's times.
- Players share the map but do not interact yet.

All balance values are in `shared/src/config.ts`, the only place for them. The values for the library,
the workshops and the harbor are first suggestions from `Entwurf/Wirtschaftsausbau-und-Hafenhandel.md`
and will be tuned with a simulator (GitLab #14).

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
| Merged into `develop` | plus `release-dev` (tag `develop-<pipeline>-<sha>`, Flux deploys it to dev), then `version-dev` |
| Merge request to `main` | node, shellcheck, build, **ui-test** |
| Merged into `main` | plus `release` (tag `main-<pipeline>-<sha>`, Flux deploys it to prod), then `version` |

| | |
| --- | --- |
| Image | `$CI_REGISTRY_IMAGE:<commit>`, built with BuildKit from the node job's `client/dist` |
| Backups | same volume, `backups/`, before every start of the pod, the last 20 |
| Health | `/api/health` |
| Admin | `/admin/` and `/api/admin/…`: LAN and VPN only, refused through Cloudflare and on the hosts in `PLEBUS_OUTSIDE_HOSTS` (comma list, e.g. the Tailscale addresses shared with friends, #116); `PLEBUS_ADMIN=off` switches it off |

The admin view (#50) lists every running game with its players (online, offline, removed) and viewers;
it pauses and resumes games (players cannot resume an admin pause), sets the speed, removes players
(their session ends, their buildings stay), saves and ends games, and loads and deletes saves. There is
no password: requests through the Cloudflare tunnel always carry Cloudflare's headers (`CF-Ray`,
`CF-Connecting-IP`), and the server refuses those (`server/src/admin.ts`). Writes need the header
`X-Plebus-Admin: 1`. The MCP server (#48) is to use the same API.

`ui-test` drives the built image in real browser engines (`tests/ui.sh`, about 1.5 min): iPhone 17 Pro Max
portrait and landscape in WebKit with touch, 1080p in Firefox and WebKit. Locally:
`npm run build && docker build -t plebus:local . && APP_IMAGE=plebus:local sh tests/ui.sh`, screenshots in `ui-shots/`.

### Manual tests on dev

Every merge request with something to try out adds `tests/manual/<ticket>-<topic>.md`: a title line
`# Title (#ticket)` and the steps as a Markdown list, each saying what to do and what to see. The build
(`ci/manual-tests.ts`, part of `npm run build`) turns them into `client/dist/tests/checks.json`, and dev
builds show them at `/tests/` (only from the LAN or VPN, like `/admin/`). Ticks are stored in
`DATA_DIR/manual-tests.json` with time and build; a changed step is open again. Once every step of a test
has stayed ticked for two minutes, the server comments on its ticket, if the pod has `GITLAB_TESTS_TOKEN`
(a GitLab token that may write notes on `misc/plebus`; `GITLAB_API_URL` and `GITLAB_PROJECT` default to
this GitLab). The release branch deletes the files of fully tested features.

### Merge reports on dev

Dev builds have a report page at `/develop/` (LAN and VPN only): one tile per merge into
`develop`, written by whoever merged it, with a short summary, the full text (Markdown) and
pictures; ticking it as read moves it to "Gelesen". The reports live as files in
`DATA_DIR/reports/<id>/`, not in GitLab. API (writes need `X-Plebus-Admin: 1`):

- `POST /api/reports` with `{id, mr, tickets, title, summary, body, mergedAt}` creates or replaces one
- `POST /api/reports/<id>/img/<name>.png` with the picture as body adds a picture; `![alt](<name>.png)` in the body shows it
- `GET /api/reports`, `GET /api/reports/<id>`, `POST /api/reports/<id>/read` with `{read}`
- `POST /api/reports/<id>/comments` with `{text, by}` (`milan` on the page, `claude` for answers); `GET /api/reports/unanswered` lists reports whose last comment is Milan's

### Versions and releases

`package.json` holds the version (`x.y.z`), `CHANGELOG.md` a section `## x.y.z – date` for it (the node job
checks that).

Changelog entries are fragments (`ci/changelog.ts`): every merge request adds its own file
`changelog/unreleased/<ticket>-<topic>.md` with a Markdown list (`- Fix (#71): …`) and leaves
`CHANGELOG.md` alone, so merges into `develop` do not conflict there. The node job checks them
(`ci/release.ts --check`). To release `x.y.0`, branch `release/x.y.0` from `develop` and run
`node ci/changelog.ts release x.y.0`: it sets the version in `package.json` and `package-lock.json`, dates the
`## x.y.0 – unreleased` section and moves the fragments into it. Merge that into `main`; a second branch
`release/x.y.0-develop` with `node ci/changelog.ts next x.(y+1).0` on top brings it back to `develop`.
When that reaches `main` and prod runs it, the `version` job (`ci/release.ts`) creates the tag `vx.y.z` and the GitLab release with the
changelog section, the encyclopedia as a zip (the job's artifact, kept for good) and a link to it in the
game. A merge into `main` without a new version releases nothing.

Every merge into `develop` is a development version `<next>-dev.<pipeline>`, e.g. `1.5.0-dev.412`
(`ci/version.ts`): `<next>` is the version of the first CHANGELOG section `## x.y.z – unreleased` (or the
next patch version when there is none), `<pipeline>` the pipeline number. The game and the encyclopedia on
dev show it, and the `version-dev` job tags it and creates a GitLab release with the unreleased section, the
fragments and the encyclopedia of that build. No release merge request is needed for that. Builds on `main` and in MRs
into `main` show `package.json`'s version; local builds `<next>-dev`.

### Balancing simulator

A computer player (`shared/src/bot.ts`) plays the real rules alone and fast: food before growth,
the library as soon as it opens, research and library levels, one of each workshop, raw materials for
them, a trade post, and more beds when few are free. Same seed, same game. `sim/simulate.ts` records when
it reached each milestone (residents, library levels, building levels, trade post, gold), what held it
back (hungry houses, blocked producers, starved workshops, saving up for a good) and a timeline per minute.

- Balance check: `npm run test:balance` (`sim/test/balance.test.ts`) plays island / little start with three
  seeds for 120 minutes; each milestone must stay within its range in `sim/targets.ts`. CI runs it only in
  MRs into main (job `balance-check`), not in develop's pipelines. After an intended balancing change, move
  the ranges on purpose.
- Report: `node sim/cli.ts [--seeds 1-5] [--maps …] [--starts …] [--minutes 120] [--workers 4] [--out sim-report]`
  writes `summary.md`, `medians.json`, `report.json` and a CSV per game; `node sim/compare.ts old.json new.json`
  lists what moved between two reports.
- Nightly: the pipeline schedule "nightly" (develop, 01:00 Europe/Zurich, variable `NIGHTLY=balance`) runs
  only `balance-nightly` (`ci/balance-nightly.sh`): every map and start, 5 seeds, three game hours, 4 threads,
  and `compare.md` against the night before. Without a new develop commit it skips the run and keeps the
  previous report (artifact `sim-report/`, 90 days).

### Encyclopedia

`manual/build.ts` writes static pages into `client/dist/manual/` as part of `npm run build`: buildings,
goods, production chains, residents and food, research tree, trade, forestry and an economy guide. Every
number, table and chart is computed from `shared/src/config.ts`, so the pages follow each balancing change.
The game shows them in an overlay (`/manual/`); pictures come from the same atlases (`client/src/atlas.ts`).

Roll back: pin the old tag in infra/gitops `apps/plebus/deployment.yaml` (dev: `apps/plebus-dev/`). Anyone who
can reach the page may start, load and save games, so it stays off the internet.

### Feedback from testers

Testers report bugs, features and improvements as [GitHub issues](https://github.com/MilanKosticKIT/Plebus/issues)
(forms in `.github/ISSUE_TEMPLATE/`, shown once they are on `main`; blank issues are off). GitHub is only the inbox: accepted
reports get a GitLab ticket that links the GitHub issue, and the GitHub issue is closed with the
version that contains the change.

### GitHub and GitLab

GitLab `misc/plebus` is the source: it tests and deploys (`develop` to dev, `main` to prod).
GitHub (`MilanKosticKIT/Plebus`) is a copy for cloud sessions: GitLab **push-mirrors** its protected
branches `main` and `develop` to GitHub after every push (*Settings → Repository → Mirroring
repositories*, "Mirror only protected branches" and "Keep divergent refs" on; the GitHub token there
is fine-grained, only this repository, *Contents: Read and write*, renew it before it expires).

Rules for work on GitHub:

- **Only push to your own branches** (e.g. `feature/…`, `claude/…`). Never commit to or merge into
  `main` or `develop` on GitHub: the mirror keeps such diverged branches and then stops updating them
  until someone cleans up by hand.
- Work comes into the game through GitLab: merge the GitHub branch into a GitLab branch and open a
  merge request into `develop`. In a clone with `origin` = GitLab and `github` = GitHub
  (`git remote add github https://github.com/MilanKosticKIT/Plebus.git`):

```sh
# 1. Fetch both sides
git fetch origin
git fetch github

# 2. Branch from GitLab develop and merge the GitHub branch into it
git switch -c feature/from-github origin/develop
git merge github/feature/…          # on conflicts: fix the files, git add, git commit

# 3. Optional: check locally
npm ci && npm run typecheck && npm test

# 4. Push to GitLab and open the merge request
git push origin HEAD:refs/heads/feature/from-github \
  -o merge_request.create -o merge_request.target=develop \
  -o merge_request.remove_source_branch
```

There is no separate deploy step: the merge runs the `develop` pipeline, `release-dev` tags the image
and Flux rolls it out to dev. To bring it to prod, open the merge request `develop` → `main` in
GitLab; it merges after the full run. The mirror then brings both branches to GitHub by itself.

Fetching from GitHub needs a login while the repository is private: a token as password, or an SSH
key. Never put a token into the remote URL, it would end up in `.git/config`.

### Art

The painted art lives in `client/src/assets/` as WebP atlases. What exists, what is missing and
the prompts to paint it are in [`art/`](art/README.md): a master prompt for the look of the
game and one file per area (buildings, goods, animals, ground, research).

## Develop

```bash
npm run dev:server   # game server on 127.0.0.1:8080 (restarts on change), data in ./data
npm run dev:client   # Vite on http://127.0.0.1:5173 with hot reload, proxies /ws to the server
npm test             # rules and server tests (Vitest)
npm run typecheck
```

- `shared/` – game rules, map generator and protocol (TypeScript, used by server and client)
- `server/` – Node WebSocket server; owns the running games (`lobby.ts`), runs the simulation 5× per second,
  keeps each running game in `running/<game id>.json` (every 10 s) and saves in `saves/`; a
  `current.json` from older versions moves to `running/` on start
- `client/` – PixiJS map and HTML/CSS interface
- `manual/` – the encyclopedia generator (`node manual/build.ts [out-dir]`)
- `ci/release.ts` – tag and GitLab release of a new version
- `sim/` – balancing simulator (bot in `shared/src/bot.ts`)
