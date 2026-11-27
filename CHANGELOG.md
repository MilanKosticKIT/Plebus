# Changelog

Each release has a section `## <version> – <date>`; `package.json` carries the version. When a
new version reaches main, the pipeline tags it `v<version>` and creates the GitLab release with
this section (ci/release.ts). Minor and major releases (`x.y.0`) also get the encyclopedia as a
download. Patch releases (`x.y.z`) are for fixes.

## 1.1.0 – unreleased

Balancing: five building levels, every level is worth as much as a new building.

- Ordinary buildings go up to level 5 (was 10), with one picture per level.
- Level L produces L times as much as level 1 (level 5: 5×); before, each level was only 1 s faster.
- The first upgrade costs 5 of each resource (workshops a little more), every further level adds
  that again: upgrading is now about as good as building a second one.
- Upgrades to level 3 need boards (library 2), to 4 nails (library 3), to 5 roof tiles and
  windows (library 5).
- Saved games: buildings above level 5 become level 5.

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
