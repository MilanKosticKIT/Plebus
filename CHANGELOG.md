# Changelog

Each release has a section `## <version> – <date>`; `package.json` carries the version. When a
new version reaches main, the pipeline tags it `v<version>` and creates the GitLab release with
this section (ci/release.ts). Minor and major releases (`x.y.0`) also get the encyclopedia as a
download. Patch releases (`x.y.z`) are for fixes.

New entries do not go here: each merge request adds its own file to `changelog/unreleased/`
(`<ticket>-<topic>.md`, a Markdown list), and `node ci/changelog.ts release <x.y.z>` moves them
into the section when the version is released. That keeps merges into develop free of conflicts.

## 1.8.2 – 2026-12-21

The server tells its version (#101), and friends can play over Tailscale (#116).

- The server reports its version in `/api/health` (`"version": "1.8.2"`), taken from the client
  build (`client/dist/version.json`), so the iPhone app can show which version it talks to.
- The admin view, the test page and the reports stay closed on the hosts in
  `PLEBUS_OUTSIDE_HOSTS`, such as the Tailscale addresses shared with friends, who can play
  there (#116).

## 1.8.1 – 2026-12-16

Smoother map and a quieter computer (#76).

- Smoother map, quieter computer (#76): the progress bars no longer redraw every frame, and a
  state message that changed nothing redraws nothing. Before, either made the renderer rebuild
  and re-upload the whole map (thousands of trees and peaks) up to 60 times a second. Buildings
  and the camera are their own render groups, the painted art has mipmaps for zooming out, and
  the map draws at most 60 frames a second.

## 1.8.0 – 2026-12-10

Deep mining for empty ore veins (#61) and changelog fragments for development (#72).

- Deep mining (#61, library 5, after the iron mine): an iron mine whose ore veins are empty can
  dig one deeper with the new button in its panel. The vein gets as much iron as a new one
  (600–1000) for 1500 money the first time and 1500 more every further time at the same vein,
  whichever mine digs it. The map tooltip shows how often a vein was dug deeper.
- Development (#72): changelog entries are files in `changelog/unreleased/`, collected into this
  file at release (`ci/changelog.ts`), so merges no longer conflict over the changelog.

## 1.7.0 – 2026-12-10

Pause for everyone (#49), an admin page for the LAN (#50), a trader at each trade post (#52),
painted regrowing forest (#58) and five new library level 5 research projects.

- Pause (#49): player 1 pauses and resumes the game for everyone with the new button in the speed
  bar or the space bar; while player 1 is not online, the next player online may. Game time stands
  still, everybody can look around but not build, research or trade; the speed can still be set.
  A band shows who paused, the list of running games marks paused games, and the pause survives a
  server restart.
- Two traders (#52): the harbor market and the caravan post each have their own trader with its
  own rhythm, stock and budget, so with both posts both get visits; the route choice is gone. The
  market switches between the two posts and shows where a trader is. Budgets rise strongly with
  every level: harbor 120 / 180 / 270 / 400 / 600, caravan post 65 / 100 / 150 / 225 / 340 (were
  up to 255 and 165). Saves keep their trader at its post; the other post gets one of its own.
- The trade log says how long ago each trade was, in game time ("5 min ago"), instead of the game
  time since the start (#56).
- Admin view (#50) at `/admin/`, only from the LAN or VPN (refused through Cloudflare): every
  running game with players, who is online and who watches; pause and resume (players cannot resume
  an admin pause), speed, save, end; remove players (session ends, buildings stay); load and delete
  saves. Behind it a JSON API `/api/admin/…` for the coming MCP server (#48).
- Painted regrowth (#58): freshly planted, saplings, young forest, nearly grown, thinned old forest
  with stumps and clear-cut cells each have four painted variants instead of drawn shapes and
  shrunk trees.
- Fix (#68): the tooltip on the map follows the game: an ore vein's iron, a forest's wood or a
  building's level update while the pointer rests on it, not only after moving away and back.
- Fix (#71): a woodcutter that has thinned its forest to the sustainable limit no longer says
  "No forest in reach" while trees still stand around it: it says it fells what grows back and
  shows how many cells grow back and how much wood per minute that gives.
- New library level 5 research (costs like the other level 5 research):
  - Three-field rotation (#60): orchards and sheep farms work at full speed with 4 meadow cells in reach instead of 6.
  - Guild law (#64): the workshops (sawmill, mine, smithy, paper mill, brickworks, glassworks, window works) cost 20 % less upkeep.
  - Forestry (#62, after replanting): forest in your woodcutters' reach grows back twice as fast, plantings take half the time.
  - Town charter (#59): markets and chapels serve houses 2 cells further away (market 8, chapel 11).
  - Land survey (#69): warehouses extend the territory 11 cells around them instead of 8, harbor markets and caravan posts 8.

## 1.6.1 – 2026-12-10

- Replanting (#53) comes with library level 3 (was 5) and costs like the other research of that
  level. With it on, a woodcutter plants every cell in its reach it felled bare, as soon as it is
  bare, not only once nothing is left; with nothing left at all it also plants open meadow.
- Reconnecting after a lost connection waits 1, 2, 4 … at most 30 seconds (± 20 %) instead of
  trying every second, and a tab in the background waits until it is seen again (#51). When the
  server stops (a deploy), it tells every browser it restarts (close code 1012); they wait 3
  seconds before the first try. Many tabs behind one address no longer get it blocked.

## 1.6.0 – 2026-12-10

Painted wild patches with their own ground (#45), territories as a calm outline (#35) and
meadow for orchards and sheep farms (#42).

- Painted wild patches (#45): wild wheat, flowers and pasture grass from four seasonal sets, each
  area of the map in one season, and wild animals on pastures (roe deer, hares and foxes often,
  red deer and wild boar sometimes, wolves and bears seldom; roe deer, hares and foxes now and
  then in the other patches too). The tinted blobs under the patches are gone; a painted ground
  per kind (`ground-wheat/flowers/pasture.webp`) lies under the plants and animals and fades out
  towards the edges.
- Territory as an outline (#35): one calm, rounded line in the owner's colour with a soft glow
  instead of a border along every cell edge; no inner edges and no staircases. While placing a
  building, your own territory shows as a see-through carpet and other territories are dimmed.
- Orchards and sheep farms need meadow (#42): they work the free meadow within 2 cells (grass
  without buildings, forest or plantings), at full speed with 6 cells or more, proportionally
  slower with fewer, not at all without. Buildings that reach the same cells share them. Placing
  one shows its meadow and speed; the panel shows it too. The bot looks for spots with meadow.

## 1.5.1 – 2026-12-10

- Fix (#47): the research book lists orchards, markets, chapels, sheep farms, weaving mills,
  joineries and bookbinderies again, under "Needs". Since 1.3 only the bot could research them.

## 1.5.0 – 2026-12-10

Several games at once (#43), a version of its own for every merge into develop (#44) and wild
patches on the meadow (#45).

- Several games at once: starting or loading a game no longer ends the running one. The main menu
  lists every running game (players, map, play time) and anyone can watch and join any of them.
  Main menu leaves a game, which runs on; End game in the menu stops it for everyone (kept as
  "Autosave"). Up to 8 games; a game without players and without viewers ends after a minute.
  Running games are kept in `running/` (an old `current.json` moves there on start).
- Development versions: every merge into develop is a version of its own, `<next>-dev.<pipeline>`
  (e.g. `1.5.0-dev.412`, from this section's title). Dev shows it in the menus and the encyclopedia
  ("development build on the way to 1.5.0"), and the pipeline tags it and creates a GitLab release
  with this section and the encyclopedia of that build. Every release on main now gets its
  encyclopedia as a download too, patch releases included.
- Wild patches on the meadow, drawn only: wheat growing wild, flower meadows and pastures with
  deer and hares, the same on every visit of a map. The game treats them as plain meadow (free to
  build on); under a building they disappear like trees. With `client/src/assets/medieval-wilds.webp`
  (4 × 4 cells of 160 px) the patches use painted art, otherwise drawn shapes.

## 1.4.0 – 2026-12-10

Wool, cloth and the chapel for level 4 houses (#33), finite iron in ore veins (#31), a grouped
top bar (#32) and balancing of the wood chain (#36).

- Woodcutters: up to 3 + 5 per library level (28 at library 5, was 13). Quarries: 3 + 1 per
  library level (8 at library 5, was 13).
- Upgrades cost a third less stone (3 instead of 5 per upgrade) and half the wood when they take
  boards, which is every upgrade from level 2. Building costs stay.
- The bot plants trees around woodcutters running out of forest, and builds a woodcutter on open
  land to plant its own forest when no forest is in reach.
- Top bar (#32): a good appears once you have it or one of your buildings makes it, in groups
  (food, building materials, luxury goods). On a phone each group is one chip that opens on a tap
  and turns red when one of its goods is full.
- Ore veins (#31): iron is finite. Every map has a few ore veins on mountain cells next to land
  (by map size: on a medium map about 21 on land, 16 on coast and lakes, 8 on islands), 600–1000
  iron each, about four full games of iron on a medium land map. A mine must touch a vein with
  iron left and digs it out; once its veins are empty it stands still. Veins are drawn on the
  map, the tip shows the iron left, placing a mine says how much it reaches. Old saves get their
  veins, and every mine one beside it. Stone stays endless.
- Simulator: `--bots 2` plays two bots on each map and reports who holds the ore veins. The nightly
  run adds it (3 seeds, `sim-report/duel/`).
- Simulator: 500 residents after 98–113 min (1.3.0: 98–136), patricians after 143–163 (151–190),
  trade post back within its range. Money still runs ahead of the residents (#36).
- Fixes: on a phone an open goods group no longer slides under its neighbours in the top bar;
  long cost rows in the build menu wrap instead of running past the card. The iron mine moved
  to the raw materials.
- Bot fix: a market without a spot near its houses made the bot build another warehouse every
  time (70+ per game since 1.3), which used up its wood. Now about 10.
- Bot keeps room: while workshops or needs buildings are still missing, it keeps free spots for
  them, builds no more copies (upgrades instead) once room runs low, and extends its territory
  while a warehouse still fits. On a small island it no longer fills up before the glassworks.
- Simulator: `DEBUG_NEEDS=1` also prints the buildings per type at the end of each game.
- Wool, cloth and the chapel (#33): sheep farm (a wool every 8 s, library 3), weaving mill
  (2 wool → cloth, library 3), chapel (service with a reach of 9, the market's is 6, library 3).
  Level 4 houses now want cloth (0.25 per 10 residents a minute) and a chapel in reach on top of
  the level 3 needs.
  The bot builds them and upgrades houses to level 4 only once they stand.

## 1.3.0 – 2026-12-08

Citizens and patricians (#30): from level 3 houses have needs.

- Orchard (cider, library 2), market (service for citizens, library 2), joinery (2 boards +
  1 nail → furniture, library 3), bookbindery (2 paper → books, library 4), with their pictures in
  the build menu, on the map and in the encyclopedia.
- Needs: level 3–4 houses want fish and bread, a market in reach and cider (1 per 10 residents a
  minute); level 5 also books and furniture (0.25 each). Met in full, a house grows and pays 2,
  2.5 or 3.5 money per resident a minute. If something is missing it stops growing and pays the
  tax of the highest level met; nobody moves out. The house panel says what is missing.
- Placing a market shows its reach and the houses in it; a selected market shows its reach.
- The bot researches and builds orchards, markets, joineries and bookbinderies and upgrades a
  house only once the buildings behind its next needs stand. It buys wood, boards and paper from
  the trader with money above 3000, and builds new houses while others wait for a need.
- Simulator: milestones for the first orchard, market, joinery, bookbindery, citizens and
  patricians.

Balancing of the needs is still open (#36): the sim shows wood as the bottleneck and money piling
up; residents grow slower than in 1.2.

## 1.2.0 – 2026-12-08

Balancing: grow up instead of out. Copying the same buildings across the map was always the
cheapest way to grow, and the building materials piled up unused.

- Every upgrade costs the same raw goods and money at every level (5 of each for basic
  buildings); the building materials double and grow with the level (level 5: 10 boards, 8 nails,
  6 roof tiles, 4 windows). Upgrading is now cheaper in wood and stone than building a copy.
- Upkeep is cheaper per unit at higher levels: levels 1–5 cost 1 / 1.8 / 2.5 / 3.1 / 3.6 times
  level 1, so a level-5 building makes 5 times as much for 3.6 times the upkeep.
- The computer player upgrades whenever that costs fewer raw goods than a new building.
- Building limit per type, rising with the library: houses 8 + 6 per library level, fisheries
  and farms 6 + 5 (food follows the houses), every other producer 3 + 2 (13 at library 5). The
  build menu shows built / allowed (e.g. 4/7); at the limit it says when more are allowed.
  Library, harbor, caravan post and warehouses have no limit.
- Main base: every player starts with a free warehouse that cannot be demolished. The game
  suggests a spot whose area has forest and mountains (required) and water, and centres the view
  on it; build it there or pick another place (H returns to the suggestion).
- Territory, like in Anno: you build only inside your own area, a circle of 12 cells around your
  main base, and every warehouse adds a circle of 8 cells around itself. Placing a warehouse
  shows the land it adds. The borders of all players show on the map; nobody builds on another
  player's land. Saved games start the area at the player's first building; buildings outside it
  stay.
- Forest regrows faster: 1 wood per cell every 60 s instead of 90 s, since the territory limits
  the forest a town can reach.
- The computer player keeps the materials for its next library level, builds warehouses towards
  water, mountains or forest it lacks room for, and builds a woodcutter only where wood is in reach.
- Simulator reports the number of buildings and their average level.
- Gold goals 5,000 / 35,000 / 125,000 (were 1,000 / 2,000 / 3,000, reached within the first hour):
  each takes about as long as the people goal beside it (500 / 1000 / 1500), about 1½, 2½ and
  3½ hours for the computer player.

- The main menu and the pause menu show the game's version.
- Number keys work like in Anno: 1–6 open the categories of the build bar (also when it is
  folded), then 1, 2, … pick the buildings of the open one (1, 1 = woodcutter; 4, 1 = warehouse).
  Tabs and cards show their number.
- Placing a fishery or quarry marks the water or mountain cells next to it in green; when there
  are none, the ring where it looks turns red. Harbor market and caravan post do the same when their
  berth does not fit.
- Placing a woodcutter shows its reach before it is built, and how much wood it could fell there
  (and how much of it your other woodcutters already reach).
- Nerd mode (key N, or in the pause menu): frame rate, state updates from the server (rate, size,
  gaps), game timers (next meal, next upkeep, trader), the economy per minute with a measured
  column next to the estimate and when each stock runs full or empty, building problems, the cell
  under the pointer and the selected building's raw data.

## 1.1.0 – 2026-12-08

Balancing: five building levels, every level is worth as much as a new building, and every
library level brings something.

- Every building goes up to level 5: ordinary ones (was 10), library, harbor market and now also the
  caravan post (new research Caravan guild, library 5). The caravan research moved one library level
  down, parallel to the harbor.
- Level L produces L times as much as level 1 (level 5: 5×); before, each level was only 1 s faster.
- The first upgrade costs 5 of each resource (workshops a little more), every further level adds
  that again: upgrading is now about as good as building a second one.
- Without a library buildings stay at level 1. Library levels 1 to 4 each allow one more level
  and research the material it needs: level 2 boards (sawmill, library 1), level 3 nails
  (library 2), level 4 roof tiles (library 3), level 5 windows (library 4). The workshops'
  research moved one library level down accordingly.
- The library opens at 50 residents (was 100). Its levels cost money that grows steeply
  (200, 600, 1500, 3000, 6000) and, from level 2, the materials the levels before brought, a few
  minutes of workshop production each: level 2 40 boards, up to level 5 100 boards, 80 nails,
  60 roof tiles and 30 windows. That needs warehouses.
- Library level 5 brings improvements; the first is **Replanting**: a woodcutter can plant the
  clearings in its reach by itself once nothing is left to fell (switch in its panel).
- The encyclopedia moved from the top bar into the pause menu (key E and the panel's ? stay).
- The build bar folds away to a hammer button (click it or press B) and opens again, like in Anno.
- Money matters: start money 150 / 225 / 300, upkeep every 30 s for every building but houses
  (1 to 5 money per minute and level), and research costs money too (150 at library 1 up to 3500
  at library 5). A building without money for its upkeep stands still until paid.
- Reserves only protect goods from auto-sell; workshops and planting may use everything.
- Saved games: buildings above level 5 become level 5.
- Balancing simulator: a computer player plays the real rules at high speed; every pipeline checks
  that its milestones stay within target ranges, and a report over all maps can be started by hand.
- Fix: a click on a button in the building panel got lost when the panel changed at that
  moment (e.g. the status switched to "Storage full"). The panel now waits while a button is pressed.

## 1.0.0 – 2026-11-27

The first release of the web remake.

- Multiplayer economy game for up to 4 players on one map: island and other map types in four
  sizes, start resources, victory by residents or money, speed 1×, 2× and 5×, save and load.
- Painted medieval buildings with pictures by level, forests, meadows, mountains, coasts and
  shallow water.
- Houses eat fish and bread and pay money every 30 s and grow by one resident per meal;
  both kinds of food pay 1.5×.
- Library from 100 residents, five library levels with research: sawmill, iron mine, smithy,
  paper mill, brickworks, glassworks and window workshop; building materials for upgrades up
  to level 10.
- Harbor market (4×2, with a berth in open water) and caravan post (4×2, wagon space on land)
  with a travelling trader, route choice, auto-sell and a trade log.
- Forestry: woodcutters fell and the forest grows back, sustainable or clear-cut, planting trees.
- Storage reserves per good and priority for workshops.
- Encyclopedia in the game (book button, key E, ? in a building's panel): every building, good
  and research with tables, charts, production chains, research tree and an economy guide,
  generated from the balance values.
- Phone and desktop layouts, tested in WebKit, Firefox and Chromium.
